using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;
using StackExchange.Redis;

namespace ProjectC.WebApi.Tests.Events;

/// <summary>活動列表與單一活動附帶場館名稱與票價區間（event-catalog EVT-INFO-*）。</summary>
public class EventCardInfoTests : IClassFixture<QueryCountingWebApplicationFactory>
{
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";

    private readonly QueryCountingWebApplicationFactory _factory;

    public EventCardInfoTests(QueryCountingWebApplicationFactory factory)
    {
        _factory = factory;
    }

    // EVT-INFO-001
    [Fact]
    public async Task GetEvents_WithSeatAndCountTicketTypes_ReturnsVenueNameAndPriceRangeInJson()
    {
        var eventId = await SeedEventAsync("場館甲", seatPrice: 1500m, countPrice: 2000m);

        var listItem = await GetListItemAsync(eventId);
        var single = await GetJsonAsync($"/api/events/{eventId}");

        listItem.GetProperty("venueName").GetString().Should().Be("場館甲");
        listItem.GetProperty("minTicketPrice").GetDecimal().Should().Be(1500m);
        listItem.GetProperty("maxTicketPrice").GetDecimal().Should().Be(2000m);
        single.GetRawText().Should().Be(listItem.GetRawText());
    }

    // EVT-INFO-002
    [Fact]
    public async Task GetEvents_WhenEventHasNoTicketType_WritesNullPriceProperties()
    {
        var eventId = await SeedEventAsync("場館乙", seatPrice: null, countPrice: null);

        var listItem = await GetListItemAsync(eventId);

        listItem.GetProperty("venueName").GetString().Should().Be("場館乙");
        listItem.GetProperty("minTicketPrice").ValueKind.Should().Be(JsonValueKind.Null);
        listItem.GetProperty("maxTicketPrice").ValueKind.Should().Be(JsonValueKind.Null);
    }

    // EVT-INFO-004：以實際送到資料庫的查詢驗證，Fake 只數得到方法呼叫，看不出 Repository 內部是否逐筆查詢。
    [Fact]
    public async Task GetEvents_WithOneVersusThreeEvents_IssuesSameQueriesPerTable()
    {
        await RemoveAllEventsAsync();
        await SeedEventAsync("場館一", seatPrice: 500m, countPrice: 300m);
        await MeasureUncachedListAsync(expectedEventCount: 1);
        var singleEventCounts = await MeasureUncachedListAsync(expectedEventCount: 1);
        await SeedEventAsync("場館二", seatPrice: 600m, countPrice: 400m);
        await SeedEventAsync("場館三", seatPrice: 700m, countPrice: 500m);

        var threeEventCounts = await MeasureUncachedListAsync(expectedEventCount: 3);

        threeEventCounts.Should().BeEquivalentTo(singleEventCounts);
        threeEventCounts.Should().BeEquivalentTo(new Dictionary<string, int> { ["Events"] = 1, ["Venues"] = 1, ["TicketTypes"] = 1 });
    }

    private async Task<IReadOnlyDictionary<string, int>> MeasureUncachedListAsync(int expectedEventCount)
    {
        await _factory.Services.GetRequiredService<IConnectionMultiplexer>().GetDatabase().KeyDeleteAsync(EventListCacheKeyV4);
        var tag = Guid.NewGuid().ToString("N");
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/events");
        request.Headers.Add(QueryCountingInterceptor.TagHeaderName, tag);

        var response = await _factory.CreateClient().SendAsync(request);

        response.EnsureSuccessStatusCode();
        (await response.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())!.TotalCount.Should().Be(expectedEventCount);
        return _factory.QueryCounter.GetQueryCountsByTable(tag);
    }

    // 本類別共用一個資料庫，其他測試建立的活動會讓「1 場」的前提不成立。
    private async Task RemoveAllEventsAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await dbContext.TicketTypes.ExecuteDeleteAsync();
        await dbContext.EventSeats.ExecuteDeleteAsync();
        await dbContext.Events.ExecuteDeleteAsync();
    }

    private async Task<Guid> SeedEventAsync(string venueName, decimal? seatPrice, decimal? countPrice)
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var venueId = await CreateAsync(client, "/api/admin/venues", new CreateVenueRequest(venueName));
        var seatMapId = await CreateAsync(client, $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")]));
        var eventId = await CreateAsync(client, "/api/admin/events", new CreateEventRequest("Card Info Event", DateTime.UtcNow.AddDays(30), venueId, seatMapId));
        if (seatPrice is { } seat)
        {
            await CreateAsync(client, $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", seat));
        }

        if (countPrice is { } count)
        {
            await CreateAsync(client, $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("站票", count, RequiresSeat: false, AvailableQuantity: 10));
        }

        return eventId;
    }

    private static async Task<Guid> CreateAsync<TRequest>(HttpClient client, string url, TRequest body)
    {
        var response = await client.PostAsJsonAsync(url, body);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
    }

    private async Task<JsonElement> GetListItemAsync(Guid eventId)
        => (await GetJsonAsync("/api/events?pageSize=100")).GetProperty("items").EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == eventId);

    private async Task<JsonElement> GetJsonAsync(string url)
    {
        using var document = JsonDocument.Parse(await _factory.CreateClient().GetStringAsync(url));
        return document.RootElement.Clone();
    }
}
