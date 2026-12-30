using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Admin;

// seat-map-edit-rate-limiting：整張修改與設定排共用以管理員會員 Id 分區的額度。
// 每個測試使用各自的管理員帳號，避免互相消耗額度。
public class SeatMapEditRateLimitingTests : IClassFixture<SeatMapEditRateLimitedWebApplicationFactory>
{
    private const string SeatMapsPath = "/api/admin/seatmaps";

    private readonly SeatMapEditRateLimitedWebApplicationFactory _factory;

    public SeatMapEditRateLimitingTests(SeatMapEditRateLimitedWebApplicationFactory factory)
    {
        _factory = factory;
    }

    // SRL-006
    [Fact]
    public async Task ReplaceSeats_WhenAdminExceedsLimit_Returns429AndKeepsSeatMap()
    {
        var seatMapId = await SeedSeatMapAsync();
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        (await ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReplaceAsync(admin, seatMapId, version: 1, "1", "3")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var before = await ReadSeatMapAsync(seatMapId);

        using var rejected = await ReplaceAsync(admin, seatMapId, version: 2, "1", "4");

        await AssertTooManyRequestsAsync(rejected);
        (await ReadSeatMapAsync(seatMapId)).Should().BeEquivalentTo(before);
        // 語法錯誤的本文仍得到 429 而非模型繫結的 400：限流早於本文讀取。
        using var malformed = await admin.PutAsync($"{SeatMapsPath}/{seatMapId}/seats", MalformedBody());
        malformed.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }

    // SRL-006
    [Fact]
    public async Task UpdateRows_WhenAdminExceedsLimit_Returns429AndKeepsSeatMapAndRowChanges()
    {
        var seatMapId = await SeedSeatMapAsync();
        var seatId = (await ReadSeatMapAsync(seatMapId)).Seats[0].Id;
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        (await UpdateRowsAsync(admin, seatMapId, version: 0, seatId, "1")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await UpdateRowsAsync(admin, seatMapId, version: 1, seatId, "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var before = await ReadSeatMapAsync(seatMapId);
        var rowChangeCountBefore = await CountRowChangesAsync();

        using var rejected = await UpdateRowsAsync(admin, seatMapId, version: 2, seatId, "3");

        await AssertTooManyRequestsAsync(rejected);
        (await ReadSeatMapAsync(seatMapId)).Should().BeEquivalentTo(before);
        (await CountRowChangesAsync()).Should().Be(rowChangeCountBefore);
        using var malformed = await admin.PatchAsync($"{SeatMapsPath}/{seatMapId}/rows", MalformedBody());
        malformed.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }

    // SRL-007
    [Fact]
    public async Task EditSeatMaps_WhenTwoEndpointsOnDifferentSeatMaps_ShareOneQuota()
    {
        var firstSeatMapId = await SeedSeatMapAsync();
        var secondSeatMapId = await SeedSeatMapAsync();
        var secondSeatId = (await ReadSeatMapAsync(secondSeatMapId)).Seats[0].Id;
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        (await ReplaceAsync(admin, firstSeatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await UpdateRowsAsync(admin, secondSeatMapId, version: 0, secondSeatId, "1")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        using var rejected = await ReplaceAsync(admin, secondSeatMapId, version: 1, "1", "2");

        rejected.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }

    // SRL-008
    [Fact]
    public async Task ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds()
    {
        var seatMapId = await SeedSeatMapAsync();
        var firstAdmin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        (await ReplaceAsync(firstAdmin, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReplaceAsync(firstAdmin, seatMapId, version: 1, "1", "3")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReplaceAsync(firstAdmin, seatMapId, version: 2, "1", "4")).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        var secondAdmin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);

        using var response = await ReplaceAsync(secondAdmin, seatMapId, version: 2, "1", "4");

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    // SRL-009
    [Fact]
    public async Task ReplaceSeats_WhenEarlierRequestsFailed_CountsThemAgainstLimit()
    {
        var seatMapId = await SeedSeatMapAsync();
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        var before = await ReadSeatMapAsync(seatMapId);
        (await ReplaceAsync(admin, seatMapId, version: 0)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ReplaceAsync(admin, seatMapId, version: 9, "1")).StatusCode.Should().Be(HttpStatusCode.Conflict);

        using var rejected = await ReplaceAsync(admin, seatMapId, version: 0, "1", "2");

        rejected.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        (await ReadSeatMapAsync(seatMapId)).Should().BeEquivalentTo(before);
    }

    // SRL-010
    [Fact]
    public async Task ReplaceSeats_WhenEarlierRequestsWereUnauthorized_DoesNotConsumeLimit()
    {
        var seatMapId = await SeedSeatMapAsync();
        var email = AuthTestHelper.NewEmail();
        await AuthTestHelper.RegisterAsync(_factory.CreateClient(), email);
        var member = await CreateClientAsync(email);
        for (var i = 0; i <= SeatMapEditRateLimitedWebApplicationFactory.PermitLimit; i++)
        {
            (await ReplaceAsync(member, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        }
        var anonymous = _factory.CreateClient();
        for (var i = 0; i <= SeatMapEditRateLimitedWebApplicationFactory.PermitLimit; i++)
        {
            (await ReplaceAsync(anonymous, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        }
        // 同一會員升為 Admin 後重新登入，分區鍵與先前被拒的請求相同。
        await AuthTestHelper.PromoteToAdminAsync(_factory.Services, email);
        var admin = await CreateClientAsync(email);

        (await ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReplaceAsync(admin, seatMapId, version: 1, "1", "3")).StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    // SRL-011
    [Fact]
    public async Task QueryAndCreateSeatMap_WhenEditLimitExhausted_StillSucceed()
    {
        var seatMapId = await SeedSeatMapAsync();
        var admin = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);
        (await ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReplaceAsync(admin, seatMapId, version: 1, "1", "3")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await admin.GetAsync(SeatMapsPath)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.GetAsync($"{SeatMapsPath}/{seatMapId}")).StatusCode.Should().Be(HttpStatusCode.OK);
        var venueResponse = await admin.PostAsJsonAsync(
            "/api/admin/venues", new CreateVenueRequest($"Edit Rate Limit Venue {Guid.NewGuid():N}"));
        venueResponse.EnsureSuccessStatusCode();
        var venueId = (await venueResponse.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        var created = await admin.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")]));
        created.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    private async Task<HttpClient> CreateClientAsync(string email)
    {
        var client = _factory.CreateClient();
        var tokens = await AuthTestHelper.LoginAsync(client, email);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        return client;
    }

    private static Task<HttpResponseMessage> ReplaceAsync(HttpClient client, Guid seatMapId, int version, params string[] seatNumbers) =>
        client.PutAsJsonAsync(
            $"{SeatMapsPath}/{seatMapId}/seats",
            new { version, seats = seatNumbers.Select(number => new { zoneCode = "A", seatNumber = number }).ToArray() });

    private static Task<HttpResponseMessage> UpdateRowsAsync(HttpClient client, Guid seatMapId, int version, Guid seatId, string rowLabel) =>
        client.PatchAsJsonAsync(
            $"{SeatMapsPath}/{seatMapId}/rows", new { version, seats = new[] { new { seatId, rowLabel } } });

    private static StringContent MalformedBody() => new("""{"seats":""", Encoding.UTF8, "application/json");

    private static async Task AssertTooManyRequestsAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        response.Headers.Contains("Retry-After").Should().BeTrue();
        response.Content.Headers.ContentType!.ToString().Should().Be("application/problem+json");
        using var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        problem.RootElement.GetProperty("status").GetInt32().Should().Be(429);
        problem.RootElement.GetProperty("title").GetString().Should().NotBeNullOrWhiteSpace();
        problem.RootElement.GetProperty("traceId").GetString().Should().NotBeNullOrWhiteSpace();
    }

    // 直接寫入資料庫：本檔要驗證的是編輯端點，不經過有限流的建立端點。
    private async Task<Guid> SeedSeatMapAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var venue = new Venue(Guid.NewGuid(), $"Edit Rate Limit Venue {Guid.NewGuid():N}");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        seatMap.AddSeat("A", "1", null);
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        await dbContext.SaveChangesAsync();
        return seatMap.Id;
    }

    private async Task<(int Version, List<(Guid Id, string Zone, string Number, string? Row)> Seats)> ReadSeatMapAsync(Guid seatMapId)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var seatMap = await dbContext.SeatMaps.AsNoTracking().Include(m => m.Seats).SingleAsync(m => m.Id == seatMapId);
        var seats = seatMap.Seats
            .OrderBy(s => s.SeatNumber, StringComparer.Ordinal)
            .Select(s => (s.Id, s.ZoneCode, s.SeatNumber, s.RowLabel))
            .ToList();
        return (seatMap.Version, seats);
    }

    private async Task<int> CountRowChangesAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await dbContext.SeatMapRowChanges.CountAsync();
    }
}
