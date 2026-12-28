using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Venues;

// seat-map-editing tasks.md 2.2。交錯一律強制：測試的獨立交易先持有座位圖列的 FOR UPDATE，依序送出請求，
// 確認前一個已在資料庫等待鎖後才送下一個，全部等待後才釋放。
public class SeatMapConcurrencyTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public SeatMapConcurrencyTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    // SME-CONCURRENCY-003
    [Fact]
    public async Task Replace_WhileEventCreationIsInProgress_ReturnsConflictAndEventSeatsMatchSeatMap()
    {
        var (venueId, seatMapId) = await SeedSeatMapAsync();
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);

        var responses = await SendWhileSeatMapLockedAsync(
            seatMapId,
            () => CreateEventAsync(organizer, venueId, seatMapId),
            () => ReplaceAsync(admin, seatMapId, "1", "2", "3"));

        responses[0].StatusCode.Should().Be(HttpStatusCode.Created, await responses[0].Content.ReadAsStringAsync());
        responses[1].StatusCode.Should().Be(HttpStatusCode.Conflict, await responses[1].Content.ReadAsStringAsync());
        await AssertEventSeatsMatchSeatMapAsync(seatMapId, expectedEventCount: 1);
    }

    // EVT-CREATE-010
    [Fact]
    public async Task CreateEvent_WhileSeatMapEditIsInProgress_ReturnsConflictAndCreatesNothing()
    {
        var (venueId, seatMapId) = await SeedSeatMapAsync();
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);

        var responses = await SendWhileSeatMapLockedAsync(
            seatMapId,
            () => ReplaceAsync(admin, seatMapId, "1", "2", "3"),
            () => CreateEventAsync(organizer, venueId, seatMapId));

        responses[0].StatusCode.Should().Be(HttpStatusCode.NoContent, await responses[0].Content.ReadAsStringAsync());
        responses[1].StatusCode.Should().Be(HttpStatusCode.Conflict, await responses[1].Content.ReadAsStringAsync());
        (await responses[1].Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString().Should().Be("Conflict");
        await AssertEventSeatsMatchSeatMapAsync(seatMapId, expectedEventCount: 0);
    }

    // SME-CONCURRENCY-002
    [Fact]
    public async Task Replace_WhenTwoEditsUseSameVersion_ExactlyOneSucceeds()
    {
        var (_, seatMapId) = await SeedSeatMapAsync();
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);

        var responses = await SendWhileSeatMapLockedAsync(
            seatMapId,
            () => ReplaceAsync(admin, seatMapId, "10"),
            () => ReplaceAsync(admin, seatMapId, "20"));

        responses.Select(r => r.StatusCode).Should().Equal(HttpStatusCode.NoContent, HttpStatusCode.Conflict);
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var seatMap = await dbContext.SeatMaps.AsNoTracking().Include(m => m.Seats).SingleAsync(m => m.Id == seatMapId);
        seatMap.Version.Should().Be(1);
        seatMap.Seats.Select(s => s.SeatNumber).Should().Equal("10");
    }

    // SME-REPLACE-007
    [Fact]
    public async Task CreateEvent_AfterSeatMapEdit_UsesEditedSeats()
    {
        var (venueId, seatMapId) = await SeedSeatMapAsync();
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);

        (await ReplaceAsync(admin, seatMapId, "2", "3", "4")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var response = await CreateEventAsync(organizer, venueId, seatMapId);

        response.StatusCode.Should().Be(HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        await AssertEventSeatsMatchSeatMapAsync(seatMapId, expectedEventCount: 1);
    }

    private async Task<(Guid VenueId, Guid SeatMapId)> SeedSeatMapAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var venue = new Venue(Guid.NewGuid(), "Concurrency Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        seatMap.AddSeat("A", "1");
        seatMap.AddSeat("A", "2");
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        await dbContext.SaveChangesAsync();
        return (venue.Id, seatMap.Id);
    }

    private static Task<HttpResponseMessage> CreateEventAsync(HttpClient organizer, Guid venueId, Guid seatMapId)
        => organizer.PostAsJsonAsync(
            "/api/admin/events", new CreateEventRequest("Concurrency Concert", DateTime.UtcNow.AddDays(30), venueId, seatMapId));

    private static Task<HttpResponseMessage> ReplaceAsync(HttpClient admin, Guid seatMapId, params string[] seatNumbers)
        => admin.PutAsJsonAsync(
            $"/api/admin/seatmaps/{seatMapId}/seats",
            new { version = 0, seats = seatNumbers.Select(number => new { zoneCode = "A", seatNumber = number }).ToArray() });

    private async Task<IReadOnlyList<HttpResponseMessage>> SendWhileSeatMapLockedAsync(
        Guid seatMapId, params Func<Task<HttpResponseMessage>>[] requests)
    {
        using var scope = _factory.Services.CreateScope();
        var lockContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var sent = new List<Task<HttpResponseMessage>>();
        await using (var transaction = await lockContext.Database.BeginTransactionAsync())
        {
            await lockContext.Database
                .SqlQuery<int>($"""SELECT "Version" AS "Value" FROM "SeatMaps" WHERE "Id" = {seatMapId} FOR UPDATE""")
                .ToListAsync();
            foreach (var request in requests)
            {
                sent.Add(request());
                await WaitForLockWaitersAsync(sent);
            }

            await transaction.RollbackAsync();
        }

        return await Task.WhenAll(sent);
    }

    // 不以查詢文字篩選：拿掉列鎖時，請求仍可能停在寫入時的外鍵鎖上，一樣算在等待。
    private async Task WaitForLockWaitersAsync(List<Task<HttpResponseMessage>> sent)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var deadline = DateTime.UtcNow.AddSeconds(30);
        while (DateTime.UtcNow < deadline)
        {
            var waiting = await dbContext.Database
                .SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'""")
                .SingleAsync();
            if (waiting >= sent.Count)
            {
                return;
            }

            sent[^1].IsCompleted.Should().BeFalse("請求應在座位圖列鎖上等待，而不是直接完成");
            await Task.Delay(50);
        }

        throw new TimeoutException($"等不到第 {sent.Count} 個請求進入鎖等待。");
    }

    private async Task AssertEventSeatsMatchSeatMapAsync(Guid seatMapId, int expectedEventCount)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var eventIds = await dbContext.Events.Where(e => e.SeatMapId == seatMapId).Select(e => e.Id).ToListAsync();
        eventIds.Should().HaveCount(expectedEventCount);
        var seatIds = await dbContext.Seats.Where(s => s.SeatMapId == seatMapId).Select(s => s.Id).ToListAsync();
        foreach (var eventId in eventIds)
        {
            var eventSeatIds = await dbContext.EventSeats.Where(es => es.EventId == eventId).Select(es => es.SeatId).ToListAsync();
            eventSeatIds.Should().BeEquivalentTo(seatIds);
        }
    }
}
