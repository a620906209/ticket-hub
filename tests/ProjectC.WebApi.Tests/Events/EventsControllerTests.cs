using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.GetEventSeats;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Tickets.GetTicketTypes;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Events;

public class EventsControllerTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public EventsControllerTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private static async Task<Guid> ReadCreatedIdAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        var created = await response.Content.ReadFromJsonAsync<CreatedResponse>();
        return created!.Id;
    }

    private async Task<Guid> SeedEventWithSeatAndTicketTypeAsync(string zoneCode = "A")
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);

        var venueResponse = await adminClient.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Test Venue"));
        var venueId = await ReadCreatedIdAsync(venueResponse);

        var seatMapResponse = await adminClient.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps",
            new CreateSeatMapRequest([new SeatRequest(zoneCode, "1")]));
        var seatMapId = await ReadCreatedIdAsync(seatMapResponse);

        var eventResponse = await adminClient.PostAsJsonAsync(
            "/api/admin/events",
            new CreateEventRequest("Concert", DateTime.UtcNow.AddDays(30), venueId, seatMapId));
        var eventId = await ReadCreatedIdAsync(eventResponse);

        await adminClient.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types",
            new CreateTicketTypeRequest(zoneCode, 500m));

        return eventId;
    }

    [Fact]
    public async Task GetEvents_ReturnsCreatedEvent()
    {
        var eventId = await SeedEventWithSeatAndTicketTypeAsync();
        var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/events?pageSize=100");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var events = (await response.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())!.Items;
        events.Should().Contain(e => e.Id == eventId);
        // TP-BROWSE-001：每筆活動附帶 IsQueueModeEnabled，新建立的活動預設關閉。
        events!.Single(e => e.Id == eventId).IsQueueModeEnabled.Should().BeFalse();
    }

    // EVT-DETAIL-001
    [Fact]
    public async Task GetEventById_WhenEventExists_Returns200WithSameFieldsAsListEntry()
    {
        var eventId = await SeedEventWithSeatAndTicketTypeAsync();
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{eventId}");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var detail = await response.Content.ReadFromJsonAsync<EventDto>();
        var listEntry = (await client.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events?pageSize=100"))!.Items.Single(e => e.Id == eventId);
        detail.Should().Be(listEntry);
        detail!.Title.Should().Be("Concert");
    }

    // EVT-DETAIL-002
    [Fact]
    public async Task GetEventById_WhenEventDoesNotExist_Returns404ProblemDetails()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{Guid.NewGuid()}");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        body.RootElement.GetProperty("title").GetString().Should().Be("NotFound");
    }

    // EVT-DETAIL-007：公開端點不依身份而異，且不洩漏後台專用欄位。
    [Fact]
    public async Task GetEventById_AsAnonymousBuyerAndAdmin_ReturnsIdenticalPublicContent()
    {
        var eventId = await SeedEventWithSeatAndTicketTypeAsync();
        var anonymousClient = _factory.CreateClient();
        var buyerClient = _factory.CreateClient();
        var tokens = await AuthTestHelper.RegisterAndLoginAsync(buyerClient);
        buyerClient.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);

        var anonymousResponse = await anonymousClient.GetAsync($"/api/events/{eventId}");
        var buyerResponse = await buyerClient.GetAsync($"/api/events/{eventId}");
        var adminResponse = await adminClient.GetAsync($"/api/events/{eventId}");

        anonymousResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        buyerResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        adminResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        var anonymousBody = await anonymousResponse.Content.ReadAsStringAsync();
        (await buyerResponse.Content.ReadAsStringAsync()).Should().Be(anonymousBody);
        (await adminResponse.Content.ReadAsStringAsync()).Should().Be(anonymousBody);
        using var document = JsonDocument.Parse(anonymousBody);
        foreach (var field in new[] { "createdByMemberId", "createdByDisplayName", "createdAtUtc", "availableSeatCount", "heldSeatCount", "soldSeatCount", "organizerId" })
        {
            document.RootElement.TryGetProperty(field, out _).Should().BeFalse($"公開的 GET /api/events/{{id}} 不應該回傳 Admin 專用欄位 '{field}'");
        }
    }

    [Fact]
    public async Task GetEventSeats_ReturnsSeatsWithZoneCodeAndAvailableStatus()
    {
        var eventId = await SeedEventWithSeatAndTicketTypeAsync(zoneCode: "A");
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{eventId}/seats");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var seats = await response.Content.ReadFromJsonAsync<List<EventSeatDto>>();
        seats.Should().ContainSingle(s => s.ZoneCode == "A" && s.Status == "Available");
    }

    // 直接讀原始 JSON：反序列化成 DTO 看不出欄位名稱，也分不出 null 與缺欄位。
    [Fact]
    public async Task GetEventSeats_WithAndWithoutRowLabel_ReturnsRowLabelInJson()
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);
        var venueId = await ReadCreatedIdAsync(
            await adminClient.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Row Label Venue")));
        var seatMapId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps",
            new CreateSeatMapRequest([new SeatRequest("A", "1", "2"), new SeatRequest("A", "2")])));
        var eventId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync(
            "/api/admin/events", new CreateEventRequest("Concert", DateTime.UtcNow.AddDays(30), venueId, seatMapId)));

        using var body = JsonDocument.Parse(await _factory.CreateClient().GetStringAsync($"/api/events/{eventId}/seats"));

        body.RootElement.EnumerateArray()
            .OrderBy(seat => seat.GetProperty("seatNumber").GetString())
            .Select(seat => seat.GetProperty("rowLabel").GetString())
            .Should().Equal("2", null);
    }

    [Fact]
    public async Task GetTicketTypes_ReturnsCreatedTicketType()
    {
        var eventId = await SeedEventWithSeatAndTicketTypeAsync(zoneCode: "A");
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{eventId}/ticket-types");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var ticketTypes = await response.Content.ReadFromJsonAsync<List<TicketTypeDto>>();
        ticketTypes.Should().ContainSingle(t => t.ZoneCode == "A" && t.Price == 500m);
    }

    [Fact]
    public async Task GetEventSeats_WithNonExistentEvent_Returns404()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{Guid.NewGuid()}/seats");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task GetTicketTypes_WithNonExistentEvent_Returns404()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync($"/api/events/{Guid.NewGuid()}/ticket-types");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    // [AER-006][AER-008] 業務錯誤回應帶非空 traceId，且每個請求不同，使用者才能憑它對照 log。
    [Fact]
    public async Task GetTicketTypes_WithNonExistentEvent_ReturnsDistinctTraceIdPerRequest()
    {
        var client = _factory.CreateClient();

        var traceIds = new List<string?>();
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var response = await client.GetAsync($"/api/events/{Guid.NewGuid()}/ticket-types");
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            body.RootElement.GetProperty("title").GetString().Should().Be("NotFound");
            traceIds.Add(body.RootElement.GetProperty("traceId").GetString());
        }

        traceIds.Should().OnlyContain(traceId => !string.IsNullOrEmpty(traceId));
        traceIds[0].Should().NotBe(traceIds[1]);
    }

    // ---- 安全回歸測試：公開端點不得洩漏 Admin 專用的稽核/售票統計欄位（見 admin-event-audit-and-
    // sales-status design.md 決策 8）----

    // [EVT-LIST-005] event-management-organizer-scoping 起 organizerId 也屬後台專用欄位，公開端點同樣不得回傳。
    [Fact]
    public async Task GetEvents_AsAnonymous_DoesNotExposeAdminOnlyFields()
    {
        await SeedEventWithSeatAndTicketTypeAsync();
        await SeedEventWithSeatAndTicketTypeAsync();
        var anonymousClient = _factory.CreateClient();

        var response = await anonymousClient.GetAsync("/api/events?pageSize=100");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var events = document.RootElement.GetProperty("items").EnumerateArray().ToList();
        events.Should().HaveCountGreaterThanOrEqualTo(2);

        string[] adminOnlyFields =
        [
            "createdByMemberId", "createdByDisplayName", "createdAtUtc",
            "availableSeatCount", "heldSeatCount", "soldSeatCount",
            "organizerId",
        ];
        foreach (var eventElement in events)
        {
            foreach (var field in adminOnlyFields)
            {
                eventElement.TryGetProperty(field, out _).Should().BeFalse(
                    $"公開的 GET /api/events 不應該回傳 Admin 專用欄位 '{field}'");
            }
        }
    }

    // [TP-BROWSE-RN-001] 未登入的瀏覽者也要能在下單前得知活動需實名。
    [Fact]
    public async Task GetEvents_AsAnonymous_ReturnsIsRealNameRequiredPerEvent()
    {
        var organizerClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);
        var realNameEvent = await RealNameTestData.SeedEventAsync(_factory, organizerClient, isRealNameRequired: true);
        var plainEvent = await RealNameTestData.SeedEventAsync(_factory, organizerClient, isRealNameRequired: false);

        var events = (await _factory.CreateClient().GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events?pageSize=100"))!.Items;

        events!.Single(e => e.Id == realNameEvent.EventId).IsRealNameRequired.Should().BeTrue();
        events!.Single(e => e.Id == plainEvent.EventId).IsRealNameRequired.Should().BeFalse();
    }

    public static TheoryData<string, string[]> InvalidPagingQueries => PaginationTestSupport.InvalidPagingQueries;

    // EVT-LIST-005：越界、非整數、int 溢位一律 400 Validation，errors 鍵為小寫 page／pageSize；匿名即可呼叫。
    [Theory]
    [MemberData(nameof(InvalidPagingQueries))]
    public async Task GetEvents_WithInvalidPagingParameters_Returns400ValidationWithFieldErrors(string query, string[] expectedErrorKeys)
    {
        var response = await _factory.CreateClient().GetAsync($"/api/events{query}");

        await PaginationTestSupport.AssertValidationErrorAsync(response, expectedErrorKeys);
    }

    // EVT-LIST-005 邊界：pageSize=100、page=10000 合法（LP-VALID 上界），空頁回 200。
    [Fact]
    public async Task GetEvents_WithUpperBoundPagingParameters_Returns200WithEnvelope()
    {
        var client = _factory.CreateClient();

        var maxPageSize = await client.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events?pageSize=100");
        var maxPage = await client.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events?page=10000");

        maxPageSize!.PageSize.Should().Be(100);
        maxPage!.Page.Should().Be(10000);
        maxPage.Items.Should().BeEmpty();
    }

    // EVT-LIST-001：回應固定為 { items, page, pageSize, totalCount }，不再是陣列。
    [Fact]
    public async Task GetEvents_WithoutPagingParameters_ReturnsEnvelopeWithDefaults()
    {
        await SeedEventWithSeatAndTicketTypeAsync();

        var response = await _factory.CreateClient().GetAsync("/api/events");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        document.RootElement.ValueKind.Should().Be(JsonValueKind.Object);
        document.RootElement.EnumerateObject().Select(property => property.Name)
            .Should().BeEquivalentTo(["items", "page", "pageSize", "totalCount"]);
        document.RootElement.GetProperty("page").GetInt32().Should().Be(1);
        document.RootElement.GetProperty("pageSize").GetInt32().Should().Be(20);
        document.RootElement.GetProperty("totalCount").GetInt32().Should().BeGreaterThanOrEqualTo(1);
    }

    // TP-BROWSE-SALES-001：前台只帶原始值，販售狀態由前端依時間自行推導；屬性名集合鎖定，避免伺服器端推導的狀態欄位
    // 被快取 TTL 凍結而與實際可否購買不一致（event-sales-window design.md 決策 6）。
    [Fact]
    public async Task GetEvents_WithAndWithoutSalesWindow_ReturnsRawValuesWithoutSalesStatusField()
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(_factory);
        var venueId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Test Venue")));
        var seatMapId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")])));
        var startAtUtc = DateTime.UtcNow.Date.AddDays(30);
        var salesStartAtUtc = DateTime.UtcNow.Date.AddDays(1);
        var salesEndAtUtc = DateTime.UtcNow.Date.AddDays(20);
        var withWindowId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync("/api/admin/events",
            new CreateEventRequest("With Window", startAtUtc, venueId, seatMapId, SalesStartAtUtc: salesStartAtUtc, SalesEndAtUtc: salesEndAtUtc)));
        var withoutWindowId = await ReadCreatedIdAsync(await adminClient.PostAsJsonAsync("/api/admin/events",
            new CreateEventRequest("Without Window", startAtUtc, venueId, seatMapId)));

        var response = await _factory.CreateClient().GetAsync("/api/events?pageSize=100");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var events = (await response.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())!.Items;
        var withWindow = events!.Single(e => e.Id == withWindowId);
        (withWindow.SalesStartAtUtc, withWindow.SalesEndAtUtc).Should().Be((salesStartAtUtc, salesEndAtUtc));
        var withoutWindow = events!.Single(e => e.Id == withoutWindowId);
        (withoutWindow.SalesStartAtUtc, withoutWindow.SalesEndAtUtc).Should().Be(((DateTime?)null, (DateTime?)null));

        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        string[] expectedPropertyNames =
        [
            "id", "title", "startAtUtc", "venueId", "seatMapId", "description", "posterUrl",
            "maxTicketsPerOrder", "isQueueModeEnabled", "isRealNameRequired", "salesStartAtUtc", "salesEndAtUtc",
            "venueName", "minTicketPrice", "maxTicketPrice",
        ];
        foreach (var element in document.RootElement.GetProperty("items").EnumerateArray())
        {
            element.EnumerateObject().Select(property => property.Name).Should().BeEquivalentTo(expectedPropertyNames);
        }
    }
}
