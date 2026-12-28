using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Events.GetEventSeats;
using ProjectC.Application.Orders.GetMyOrderDetail;
using ProjectC.Application.Orders.PlaceOrder;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Venues.GetAdminSeatMapDetail;
using ProjectC.Application.Venues.GetAdminSeatMaps;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Venues;

// seat-map-editing tasks.md 2.1：HTTP＋真實資料庫。清單涵蓋全部場館，每個測試各自建立 factory 才能斷言完整內容。
public class SeatMapAdminEndpointTests
{
    private const string SeatMapsPath = "/api/admin/seatmaps";

    private static async Task WithFactoryAsync<TFactory>(Func<TFactory, Task> test) where TFactory : CustomWebApplicationFactory, new()
    {
        var factory = new TFactory();
        await factory.InitializeAsync();
        try
        {
            await test(factory);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    private static Task WithFactoryAsync(Func<CustomWebApplicationFactory, Task> test) => WithFactoryAsync<CustomWebApplicationFactory>(test);

    private static async Task<T> QueryDatabaseAsync<T>(CustomWebApplicationFactory factory, Func<ApplicationDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    private static Task<Guid> SeedVenueAsync(CustomWebApplicationFactory factory, string name)
        => QueryDatabaseAsync(factory, async db =>
        {
            var venue = new Venue(Guid.NewGuid(), name);
            db.Venues.Add(venue);
            await db.SaveChangesAsync();
            return venue.Id;
        });

    // 直接寫入資料庫：建立座位圖的 API 有限流，本檔要驗證的是查詢與編輯端點。
    private static Task<Guid> SeedSeatMapAsync(
        CustomWebApplicationFactory factory, Guid venueId, params (string Zone, string Number, string? Row)[] seats)
        => QueryDatabaseAsync(factory, async db =>
        {
            var seatMap = new SeatMap(Guid.NewGuid(), venueId);
            foreach (var (zone, number, row) in seats)
            {
                seatMap.AddSeat(zone, number, row);
            }

            db.SeatMaps.Add(seatMap);
            await db.SaveChangesAsync();
            return seatMap.Id;
        });

    private static Task<(int Version, List<(Guid Id, string Zone, string Number, string? Row)> Seats)> ReadSeatMapAsync(
        CustomWebApplicationFactory factory, Guid seatMapId)
        => QueryDatabaseAsync(factory, async db =>
        {
            var seatMap = await db.SeatMaps.AsNoTracking().Include(m => m.Seats).SingleAsync(m => m.Id == seatMapId);
            var seats = seatMap.Seats
                .OrderBy(s => s.ZoneCode, StringComparer.Ordinal).ThenBy(s => s.SeatNumber, StringComparer.Ordinal)
                .Select(s => (s.Id, s.ZoneCode, s.SeatNumber, s.RowLabel))
                .ToList();
            return (seatMap.Version, seats);
        });

    private static async Task<Guid> ReadCreatedIdAsync(HttpResponseMessage response)
    {
        response.IsSuccessStatusCode.Should().BeTrue(await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
    }

    private static async Task<Guid> CreateEventAsync(HttpClient organizerClient, Guid venueId, Guid seatMapId)
        => await ReadCreatedIdAsync(await organizerClient.PostAsJsonAsync(
            "/api/admin/events", new CreateEventRequest("Seat Map Edit Concert", DateTime.UtcNow.AddDays(30), venueId, seatMapId)));

    private static async Task<string?> AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string title)
    {
        response.StatusCode.Should().Be(status, await response.Content.ReadAsStringAsync());
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be(title);
        return problem.TryGetProperty("detail", out var detail) ? detail.GetString() : null;
    }

    private static Task<HttpResponseMessage> ReplaceAsync(HttpClient client, Guid seatMapId, object body)
        => client.PutAsJsonAsync($"{SeatMapsPath}/{seatMapId}/seats", body);

    private static Task<HttpResponseMessage> FillRowsAsync(HttpClient client, Guid seatMapId, object body)
        => client.PatchAsJsonAsync($"{SeatMapsPath}/{seatMapId}/rows", body);

    private static object Seat(string? zoneCode, string? seatNumber, string? rowLabel = null)
        => new { zoneCode, seatNumber, rowLabel };

    private static object Row(Guid? seatId, string? rowLabel) => new { seatId, rowLabel };

    // SME-AUTHZ-001
    [Fact]
    public Task SeatMapEndpoints_WhenCallerIsNotPlatformAdmin_Return401Or403AndChangeNothing() => WithFactoryAsync(async factory =>
    {
        var seatMapId = await SeedSeatMapAsync(factory, await SeedVenueAsync(factory, "Authz Venue"), ("A", "1", null));
        var before = await ReadSeatMapAsync(factory, seatMapId);
        var seatId = before.Seats[0].Id;
        var anonymous = factory.CreateClient();
        var (member, _) = await OrderDisplayTestData.CreateBuyerClientAsync(factory);
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);

        foreach (var (client, expected) in new[]
        {
            (anonymous, HttpStatusCode.Unauthorized),
            (member, HttpStatusCode.Forbidden),
            (organizer, HttpStatusCode.Forbidden),
        })
        {
            (await client.GetAsync(SeatMapsPath)).StatusCode.Should().Be(expected);
            (await client.GetAsync($"{SeatMapsPath}/{seatMapId}")).StatusCode.Should().Be(expected);
            (await ReplaceAsync(client, seatMapId, new { version = 0, seats = new[] { Seat("B", "1") } })).StatusCode.Should().Be(expected);
            (await FillRowsAsync(client, seatMapId, new { version = 0, seats = new[] { Row(seatId, "1") } })).StatusCode.Should().Be(expected);
        }

        (await ReadSeatMapAsync(factory, seatMapId)).Should().BeEquivalentTo(before);
    });

    // SME-QUERY-001、003、004
    [Fact]
    public Task GetPageAndDetail_WhenAdminQueries_ReturnOverviewAndSeats() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Query Venue");
        var usedId = await SeedSeatMapAsync(factory, venueId, ("A", "1", "1"), ("A", "2", null), ("A", "3", null));
        var unusedId = await SeedSeatMapAsync(factory, venueId, ("B", "1", null));
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var eventId = await CreateEventAsync(organizer, venueId, usedId);
        // 建立活動不接受過去時間，直接改資料庫模擬已結束的活動。
        await QueryDatabaseAsync(factory, db => db.Events.Where(e => e.Id == eventId)
            .ExecuteUpdateAsync(s => s.SetProperty(e => e.StartAtUtc, DateTime.UtcNow.AddDays(-1))));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var orderedIds = await QueryDatabaseAsync(factory, db => db.SeatMaps.OrderBy(m => m.Id).Select(m => m.Id).ToListAsync());

        var listResponse = await admin.GetAsync(SeatMapsPath);

        listResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var page = (await listResponse.Content.ReadFromJsonAsync<PagedResultDto<AdminSeatMapSummaryDto>>())!;
        page.TotalCount.Should().Be(2);
        page.Items.Select(i => i.Id).Should().Equal(orderedIds);
        page.Items.Select(i => i.Ordinal).Should().Equal(1, 2);
        page.Items.Single(i => i.Id == usedId).Should().BeEquivalentTo(
            new { VenueId = venueId, VenueName = "Query Venue", SeatCount = 3, SeatsWithoutRowCount = 2, IsUsedByEvents = true });
        page.Items.Single(i => i.Id == unusedId).IsUsedByEvents.Should().BeFalse();

        var detailResponse = await admin.GetAsync($"{SeatMapsPath}/{usedId}");

        detailResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = (await detailResponse.Content.ReadFromJsonAsync<AdminSeatMapDetailDto>())!;
        detail.Should().BeEquivalentTo(
            new { Id = usedId, VenueId = venueId, Version = 0, IsUsedByEvents = true, SeatCount = 3, SeatsWithoutRowCount = 2 },
            options => options.ExcludingMissingMembers());
        detail.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should()
            .BeEquivalentTo(new[] { ("A", "1", "1"), ("A", "2", (string?)null), ("A", "3", null) });

        await AssertProblemAsync(await admin.GetAsync($"{SeatMapsPath}/{Guid.NewGuid()}"), HttpStatusCode.NotFound, "NotFound");
        foreach (var (query, field) in new[] { ("page=0", "page"), ("pageSize=101", "pageSize") })
        {
            var invalid = await admin.GetAsync($"{SeatMapsPath}?{query}");
            invalid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            var problem = await invalid.Content.ReadFromJsonAsync<JsonElement>();
            problem.GetProperty("title").GetString().Should().Be("Validation");
            problem.GetProperty("errors").EnumerateObject().Select(p => p.Name).Should().Equal(field);
        }
    });

    // SME-QUERY-006
    [Fact]
    public Task GetDetail_WhenRowHasOrder_MarksOnlySeatsOfThatRowAsLocked() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Locked Flag Venue");
        var seatMapId = await SeedSeatMapAsync(
            factory, venueId, ("A", "1", "1"), ("A", "2", "1"), ("A", "3", "2"), ("A", "4", null), ("A", "5", null), ("B", "1", "1"));
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var eventId = await CreateEventAsync(organizer, venueId, seatMapId);
        var ticketTypeId = await ReadCreatedIdAsync(await organizer.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m)));
        var anonymous = factory.CreateClient();
        var eventSeats = (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!;
        var (buyer, _) = await OrderDisplayTestData.CreateBuyerClientAsync(factory);
        await ReadCreatedIdAsync(await buyer.PostAsJsonAsync("/api/orders", new PlaceOrderRequest(eventSeats
            .Where(s => s.ZoneCode == "A" && s.SeatNumber is "1" or "4")
            .Select(s => new PlaceOrderSelectionRequest(s.EventSeatId, ticketTypeId))
            .ToList())));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        var response = await admin.GetAsync($"{SeatMapsPath}/{seatMapId}");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = await response.Content.ReadFromJsonAsync<JsonElement>();
        detail.GetProperty("seats").EnumerateArray()
            .Where(s => s.GetProperty("isRowLocked").GetBoolean())
            .Select(s => $"{s.GetProperty("zoneCode").GetString()}-{s.GetProperty("seatNumber").GetString()}")
            .Should().BeEquivalentTo("A-1", "A-2");
    });

    // SME-QUERY-002
    [Fact]
    public Task GetPage_WhenPagedAcrossSameNamedVenues_KeepsOrderAndOrdinals() => WithFactoryAsync(async factory =>
    {
        var firstVenueId = await SeedVenueAsync(factory, "Same Name");
        var secondVenueId = await SeedVenueAsync(factory, "Same Name");
        foreach (var venueId in new[] { firstVenueId, secondVenueId, firstVenueId, secondVenueId, firstVenueId })
        {
            await SeedSeatMapAsync(factory, venueId, ("A", "1", null));
        }

        var expectedIds = await QueryDatabaseAsync(factory, db => db.SeatMaps.OrderBy(m => m.VenueId).ThenBy(m => m.Id).Select(m => m.Id).ToListAsync());
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var all = (await admin.GetFromJsonAsync<PagedResultDto<AdminSeatMapSummaryDto>>($"{SeatMapsPath}?pageSize=100"))!;

        var paged = new List<AdminSeatMapSummaryDto>();
        for (var pageNumber = 1; pageNumber <= 3; pageNumber++)
        {
            var page = (await admin.GetFromJsonAsync<PagedResultDto<AdminSeatMapSummaryDto>>($"{SeatMapsPath}?page={pageNumber}&pageSize=2"))!;
            page.TotalCount.Should().Be(5);
            paged.AddRange(page.Items);
        }

        all.Items.Select(i => i.Id).Should().Equal(expectedIds);
        paged.Should().Equal(all.Items);
    });

    // SME-QUERY-005
    [Fact]
    public Task GetPage_WithOneOrThreeSeatMaps_IssuesSameAggregatedQueries() => WithFactoryAsync<QueryCountingWebApplicationFactory>(async factory =>
    {
        await SeedSeatMapAsync(factory, await SeedVenueAsync(factory, "Count Venue 1"), ("A", "1", null), ("A", "2", null));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        async Task<IReadOnlyList<string>> CountQueriesAsync(string tag)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, SeatMapsPath);
            request.Headers.Add(QueryCountingInterceptor.TagHeaderName, tag);
            using var response = await admin.SendAsync(request);
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            return factory.QueryCounter.GetCommandTexts(tag);
        }

        var single = await CountQueriesAsync("one-seat-map");
        await SeedSeatMapAsync(factory, await SeedVenueAsync(factory, "Count Venue 2"), ("A", "1", null));
        await SeedSeatMapAsync(factory, await SeedVenueAsync(factory, "Count Venue 3"), ("A", "1", null));
        var triple = await CountQueriesAsync("three-seat-maps");

        single.Should().NotBeEmpty();
        triple.Should().HaveCount(single.Count);
        var seatQueries = triple.Where(text => text.Contains("\"Seats\"", StringComparison.Ordinal)).ToList();
        seatQueries.Should().NotBeEmpty().And.OnlyContain(text => text.Contains("count(*)", StringComparison.OrdinalIgnoreCase));
    });

    // SME-REPLACE-001、002
    [Fact]
    public Task Replace_WhenSeatMapUnused_AppliesAddedRemovedAndClearedRows() => WithFactoryAsync(async factory =>
    {
        var seatMapId = await SeedSeatMapAsync(
            factory, await SeedVenueAsync(factory, "Replace Venue"), ("A", "1", null), ("A", "2", null), ("A", "3", null));
        var originalFirstId = (await ReadSeatMapAsync(factory, seatMapId)).Seats[0].Id;
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        var response = await ReplaceAsync(
            admin, seatMapId, new { version = 0, seats = new[] { Seat("A", "1", "1"), Seat("B", "2", "2"), Seat("A", "4") } });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent, await response.Content.ReadAsStringAsync());
        var (version, seats) = await ReadSeatMapAsync(factory, seatMapId);
        version.Should().Be(1);
        seats.Select(s => (s.Zone, s.Number, s.Row)).Should().Equal(("A", "1", "1"), ("A", "4", null), ("B", "2", "2"));
        seats[0].Id.Should().Be(originalFirstId);

        (await ReplaceAsync(admin, seatMapId, new { version = 1, seats = new[] { Seat("A", "1") } }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReadSeatMapAsync(factory, seatMapId)).Seats.Should().ContainSingle()
            .Which.Should().Be((originalFirstId, "A", "1", (string?)null));
    });

    // SME-REPLACE-003、004、005；SME-CONCURRENCY-005
    [Fact]
    public Task Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Replace Rejected Venue");
        var seatMapId = await SeedSeatMapAsync(factory, venueId, ("A", "1", null));
        var usedId = await SeedSeatMapAsync(factory, venueId, ("A", "1", null));
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        await CreateEventAsync(organizer, venueId, usedId);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var before = await ReadSeatMapAsync(factory, seatMapId);
        var usedBefore = await ReadSeatMapAsync(factory, usedId);

        var invalidBodies = new object[]
        {
            new { version = 0, seats = Array.Empty<object>() },
            new { version = 0, seats = Enumerable.Range(1, 50_001).Select(i => Seat("A", $"{i}")).ToArray() },
            new { version = 0, seats = new object?[] { null } },
            new { version = 0, seats = new[] { Seat(" ", "1") } },
            new { version = 0, seats = new[] { Seat("A", new string('1', 51)) } },
            new { version = 0, seats = new[] { Seat("A", "1", new string('1', 11)) } },
            new { version = 0, seats = new[] { Seat("A\0", "1") } },
            new { seats = new[] { Seat("A", "1") } },
        };
        foreach (var body in invalidBodies)
        {
            await AssertProblemAsync(await ReplaceAsync(admin, seatMapId, body), HttpStatusCode.BadRequest, "Validation");
        }

        await AssertProblemAsync(
            await ReplaceAsync(admin, seatMapId, new { version = 0, seats = new[] { Seat("A", "1"), Seat("A", "1") } }),
            HttpStatusCode.Conflict, "Conflict");
        var replaceUsed = await ReplaceAsync(admin, usedId, new { version = 0, seats = new[] { Seat("B", "1") } });
        (await AssertProblemAsync(replaceUsed, HttpStatusCode.Conflict, "Conflict")).Should().Be("座位圖已有活動使用，只能設定排，或另建新座位圖。");
        await AssertProblemAsync(
            await ReplaceAsync(admin, Guid.NewGuid(), new { version = 0, seats = new[] { Seat("B", "1") } }),
            HttpStatusCode.NotFound, "NotFound");

        (await ReadSeatMapAsync(factory, seatMapId)).Should().BeEquivalentTo(before);
        (await ReadSeatMapAsync(factory, usedId)).Should().BeEquivalentTo(usedBefore);
    });

    // SME-ROW-001
    [Fact]
    public Task FillRows_WhenSeatMapHasSoldOrder_ShowsRowInEventSeatsAndKeepsOrder() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Sold Venue");
        var seatMapId = await SeedSeatMapAsync(factory, venueId, ("A", "1", null), ("A", "2", null));
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var eventId = await CreateEventAsync(organizer, venueId, seatMapId);
        var ticketTypeId = await ReadCreatedIdAsync(await organizer.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m)));
        var anonymous = factory.CreateClient();
        var eventSeats = (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!;
        var (buyer, _) = await OrderDisplayTestData.CreateBuyerClientAsync(factory);
        var orderId = await ReadCreatedIdAsync(await buyer.PostAsJsonAsync(
            "/api/orders",
            new PlaceOrderRequest(eventSeats.Select(s => new PlaceOrderSelectionRequest(s.EventSeatId, ticketTypeId)).ToList())));
        var confirm = await buyer.PostAsync($"/api/orders/{orderId}/confirm", null);
        confirm.IsSuccessStatusCode.Should().BeTrue(await confirm.Content.ReadAsStringAsync());
        var orderBefore = (await buyer.GetFromJsonAsync<MyOrderDetailDto>($"/api/orders/{orderId}"))!;
        orderBefore.Items.Should().HaveCount(2).And.OnlyContain(i => i.Tickets.Count == 1);
        var seatsBefore = (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!;
        seatsBefore.Should().OnlyContain(s => s.RowLabel == null);
        var mapBefore = await ReadSeatMapAsync(factory, seatMapId);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        var response = await FillRowsAsync(
            admin, seatMapId, new { version = 0, seats = mapBefore.Seats.Select(s => Row(s.Id, "1")).ToArray() });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent, await response.Content.ReadAsStringAsync());
        var mapAfter = await ReadSeatMapAsync(factory, seatMapId);
        mapAfter.Version.Should().Be(1);
        mapAfter.Seats.Should().Equal(mapBefore.Seats.Select(s => (s.Id, s.Zone, s.Number, (string?)"1")));
        var seatsAfter = (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!;
        seatsAfter.Should().BeEquivalentTo(seatsBefore.Select(s => s with { RowLabel = "1" }));
        var orderAfter = (await buyer.GetFromJsonAsync<MyOrderDetailDto>($"/api/orders/{orderId}"))!;
        orderAfter.Should().BeEquivalentTo(orderBefore);
    });

    // SME-ROW-002、003、004、005；SME-CONCURRENCY-005
    [Fact]
    public Task FillRows_WhenRejectedOrUnused_ReturnsExpectedStatus() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Rows Venue");
        var seatMapId = await SeedSeatMapAsync(factory, venueId, ("A", "1", null), ("A", "2", "2"));
        var otherId = await SeedSeatMapAsync(factory, venueId, ("B", "1", null));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var before = await ReadSeatMapAsync(factory, seatMapId);
        var otherBefore = await ReadSeatMapAsync(factory, otherId);
        var emptyRowSeatId = before.Seats[0].Id;
        var filledSeatId = before.Seats[1].Id;

        await AssertProblemAsync(
            await FillRowsAsync(admin, seatMapId, new { version = 0, seats = new[] { Row(emptyRowSeatId, "1"), Row(otherBefore.Seats[0].Id, "1") } }),
            HttpStatusCode.NotFound, "NotFound");
        var invalidBodies = new object[]
        {
            new { version = 0, seats = Array.Empty<object>() },
            new { version = 0, seats = new object?[] { null } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, null) } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, "") } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, " ") } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, new string('1', 11)) } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, "1\0") } },
            new { version = 0, seats = new[] { Row(emptyRowSeatId, "1"), Row(emptyRowSeatId, "1") } },
            new { seats = new[] { Row(emptyRowSeatId, "1") } },
        };
        foreach (var body in invalidBodies)
        {
            await AssertProblemAsync(await FillRowsAsync(admin, seatMapId, body), HttpStatusCode.BadRequest, "Validation");
        }

        await AssertProblemAsync(
            await FillRowsAsync(admin, Guid.NewGuid(), new { version = 0, seats = new[] { Row(emptyRowSeatId, "1") } }),
            HttpStatusCode.NotFound, "NotFound");
        (await ReadSeatMapAsync(factory, seatMapId)).Should().BeEquivalentTo(before);
        (await ReadSeatMapAsync(factory, otherId)).Should().BeEquivalentTo(otherBefore);

        (await FillRowsAsync(admin, seatMapId, new { version = 0, seats = new[] { Row(emptyRowSeatId, "1") } }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        var after = await ReadSeatMapAsync(factory, seatMapId);
        after.Version.Should().Be(1);
        after.Seats.Select(s => s.Row).Should().Equal("1", "2");

        // 沒有訂單的排可以改；版本過期時回 409（SME-CONCURRENCY-001）。
        await AssertProblemAsync(
            await FillRowsAsync(admin, seatMapId, new { version = 0, seats = new[] { Row(filledSeatId, "3") } }),
            HttpStatusCode.Conflict, "Conflict");
        await AssertProblemAsync(
            await ReplaceAsync(admin, seatMapId, new { version = 0, seats = new[] { Seat("B", "1") } }),
            HttpStatusCode.Conflict, "Conflict");
        (await FillRowsAsync(admin, seatMapId, new { version = 1, seats = new[] { Row(filledSeatId, "3") } }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReadSeatMapAsync(factory, seatMapId)).Seats.Select(s => s.Row).Should().Equal("1", "3");
    });

    // SME-ROW-002、006；SME-AUDIT-002
    [Fact]
    public Task FillRows_WhenRowHasOrder_Returns409NamingRowAndKeepsOtherRowsEditable() => WithFactoryAsync(async factory =>
    {
        var venueId = await SeedVenueAsync(factory, "Locked Row Venue");
        var seatMapId = await SeedSeatMapAsync(factory, venueId, ("A", "1", "1"), ("A", "2", "2"), ("A", "3", null));
        var (organizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var eventId = await CreateEventAsync(organizer, venueId, seatMapId);
        var ticketTypeId = await ReadCreatedIdAsync(await organizer.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m)));
        var anonymous = factory.CreateClient();
        var soldSeat = (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!
            .Single(s => s.SeatNumber == "1");
        var (buyer, _) = await OrderDisplayTestData.CreateBuyerClientAsync(factory);
        await ReadCreatedIdAsync(await buyer.PostAsJsonAsync(
            "/api/orders", new PlaceOrderRequest([new PlaceOrderSelectionRequest(soldSeat.EventSeatId, ticketTypeId)])));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var before = await ReadSeatMapAsync(factory, seatMapId);

        var rejected = await FillRowsAsync(
            admin, seatMapId, new { version = 0, seats = new[] { Row(before.Seats[0].Id, "5"), Row(before.Seats[2].Id, "5") } });

        (await AssertProblemAsync(rejected, HttpStatusCode.Conflict, "Conflict")).Should().Be("A 區第 1 排已有訂單，不能修改。");
        (await ReadSeatMapAsync(factory, seatMapId)).Should().BeEquivalentTo(before);
        (await QueryDatabaseAsync(factory, db => db.SeatMapRowChanges.CountAsync())).Should().Be(0);

        var accepted = await FillRowsAsync(admin, seatMapId, new { version = 0, seats = new[] { Row(before.Seats[1].Id, "3") } });

        accepted.StatusCode.Should().Be(HttpStatusCode.NoContent, await accepted.Content.ReadAsStringAsync());
        (await anonymous.GetFromJsonAsync<List<EventSeatDto>>($"/api/events/{eventId}/seats"))!
            .OrderBy(s => s.SeatNumber).Select(s => s.RowLabel).Should().Equal("1", "3", null);
        (await QueryDatabaseAsync(factory, db => db.SeatMapRowChanges.CountAsync())).Should().Be(1);
    });
}
