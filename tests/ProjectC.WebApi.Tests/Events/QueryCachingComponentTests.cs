using ProjectC.Domain.Events;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Tickets.GetTicketTypes;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;
using StackExchange.Redis;

namespace ProjectC.WebApi.Tests.Events;

// query-caching tasks.md 2.6／3.7：HTTP 層補充，真實 Redis／真實資料庫，驗證快取命中時
// Repository 未被重複查詢。每個測試方法各自建立獨立的 factory（獨立的 Postgres／Redis 容器），
// 不透過 IClassFixture 共用——固定的快取 key（如 query-cache:events:list）若跨測試方法共用同一個
// Redis，會被其他測試方法的殘留快取內容污染（見 CustomWebApplicationFactory 的 Redis 隔離註解）。
public class QueryCachingComponentTests
{
    // 以字面值鎖定 v4 契約，不引用 GetEventsHandler.CacheKey：常數被改回舊值時測試必須失敗。
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";
    private const string LegacyEventListCacheKey = "query-cache:events:list";
    private const string PreviousEventListCacheKeyV2 = "query-cache:events:list:v2";
    private const string PreviousEventListCacheKeyV3 = "query-cache:events:list:v3";

    private static async Task<Guid> ReadCreatedIdAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        var created = await response.Content.ReadFromJsonAsync<CreatedResponse>();
        return created!.Id;
    }

    // 回傳建立活動的同一個 client：建立票種會核對活動是否屬於呼叫端目前 Organizer（EVT-TICKET-004），
    // 換成另一個 client 會被視同活動不存在。
    private static async Task<(Guid EventId, Guid VenueId, HttpClient AdminClient)> SeedEventAsync(
        CachingComponentTestWebApplicationFactory factory, string zoneCode = "A", DateTime? salesStartAtUtc = null, DateTime? salesEndAtUtc = null, DateTime? startAtUtc = null)
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminWithOrganizerContextClientAsync(factory);

        var venueResponse = await adminClient.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Test Venue"));
        var venueId = await ReadCreatedIdAsync(venueResponse);

        var seatMapResponse = await adminClient.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps",
            new CreateSeatMapRequest([new SeatRequest(zoneCode, "1")]));
        var seatMapId = await ReadCreatedIdAsync(seatMapResponse);

        var eventResponse = await adminClient.PostAsJsonAsync(
            "/api/admin/events",
            new CreateEventRequest("Concert", startAtUtc ?? DateTime.UtcNow.Date.AddDays(30), venueId, seatMapId, SalesStartAtUtc: salesStartAtUtc, SalesEndAtUtc: salesEndAtUtc));
        var eventId = await ReadCreatedIdAsync(eventResponse);

        return (eventId, venueId, adminClient);
    }

    // QC-EVT-001／002（tasks.md 2.6）。
    [Fact]
    public async Task GetEvents_CalledTwice_SecondCallHitsCacheAndDoesNotQueryDatabaseAgain()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, _) = await SeedEventAsync(factory);
            var client = factory.CreateClient();

            var firstResponse = await client.GetAsync("/api/events");
            firstResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var firstEvents = (await firstResponse.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())?.Items;
            firstEvents.Should().Contain(e => e.Id == eventId);
            (await GetRedisDatabase(factory).KeyExistsAsync(EventListCacheKeyV4)).Should().BeTrue();

            var secondResponse = await client.GetAsync("/api/events");
            secondResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var secondEvents = (await secondResponse.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())?.Items;

            secondEvents.Should().BeEquivalentTo(firstEvents, options => options.WithStrictOrdering());
            factory.EventRepositoryCallCounter.GetAllAsyncCallCount.Should().Be(1, "第二次呼叫應該命中快取，不再查詢資料庫");
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-TT-001／002（tasks.md 3.7）。
    [Fact]
    public async Task GetTicketTypes_CalledTwiceForSameEvent_SecondCallHitsCacheAndDoesNotQueryDatabaseAgain()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, adminClient) = await SeedEventAsync(factory, zoneCode: "A");
            await adminClient.PostAsJsonAsync($"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m));
            var client = factory.CreateClient();

            var firstResponse = await client.GetAsync($"/api/events/{eventId}/ticket-types");
            firstResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var firstTicketTypes = await firstResponse.Content.ReadFromJsonAsync<List<TicketTypeDto>>();
            firstTicketTypes.Should().ContainSingle(t => t.ZoneCode == "A" && t.Price == 500m);

            var secondResponse = await client.GetAsync($"/api/events/{eventId}/ticket-types");
            secondResponse.StatusCode.Should().Be(HttpStatusCode.OK);
            var secondTicketTypes = await secondResponse.Content.ReadFromJsonAsync<List<TicketTypeDto>>();

            secondTicketTypes.Should().BeEquivalentTo(firstTicketTypes, options => options.WithStrictOrdering());
            factory.TicketTypeRepositoryCallCounter.GetByEventIdAsyncCallCount.Should().Be(1, "第二次呼叫應該命中快取，不再查詢資料庫");
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    private static IDatabase GetRedisDatabase(CachingComponentTestWebApplicationFactory factory)
        => factory.Services.GetRequiredService<IConnectionMultiplexer>().GetDatabase();

    private static Task<bool> EventListCacheKeyExistsAsync(CachingComponentTestWebApplicationFactory factory)
        => GetRedisDatabase(factory).KeyExistsAsync(EventListCacheKeyV4);

    private static async Task<bool> ReadIsQueueModeEnabledFromDatabaseAsync(CachingComponentTestWebApplicationFactory factory, Guid eventId)
    {
        using var scope = factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return (await dbContext.Events.AsNoTracking().SingleAsync(e => e.Id == eventId)).IsQueueModeEnabled;
    }

    // QC-EVT-INV-002（purchase-queue-organizer-scoping tasks.md 4.14a）：經 HTTP 授權與歸屬核對的合法切換會清除活動列表快取。
    [Fact]
    public async Task SetQueueMode_ByOwningOrganizer_InvalidatesEventListCache()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, ownerClient) = await SeedEventAsync(factory);
            var anonymousClient = factory.CreateClient();
            var cachedEvents = (await anonymousClient.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events"))?.Items;
            cachedEvents!.Single(e => e.Id == eventId).IsQueueModeEnabled.Should().BeFalse();
            (await EventListCacheKeyExistsAsync(factory)).Should().BeTrue();

            var response = await ownerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = true });

            response.StatusCode.Should().Be(HttpStatusCode.NoContent);
            (await EventListCacheKeyExistsAsync(factory)).Should().BeFalse();
            var refreshedEvents = (await anonymousClient.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events"))?.Items;
            refreshedEvents!.Single(e => e.Id == eventId).IsQueueModeEnabled.Should().BeTrue();
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-INV-002（tasks.md 4.14b）：跨 Organizer 的 404 早退不得清除快取，也不得變更 DB。
    [Fact]
    public async Task SetQueueMode_ByOtherOrganizer_ReturnsNotFoundAndDoesNotInvalidateCache()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, _) = await SeedEventAsync(factory);
            var anonymousClient = factory.CreateClient();
            var cachedEvents = (await anonymousClient.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events"))?.Items;
            cachedEvents!.Single(e => e.Id == eventId).IsQueueModeEnabled.Should().BeFalse();
            (await EventListCacheKeyExistsAsync(factory)).Should().BeTrue();
            var (otherOrganizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);

            var response = await otherOrganizerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = true });

            response.StatusCode.Should().Be(HttpStatusCode.NotFound);
            (await EventListCacheKeyExistsAsync(factory)).Should().BeTrue("不一致時不 commit，也不清除快取");
            (await ReadIsQueueModeEnabledFromDatabaseAsync(factory, eventId)).Should().BeFalse();
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // ---- 活動列表快取 key 版本化（event-sales-window QC-EVT-VER-*）----

    // QC-EVT-VER-001：滾動部署期間舊版本寫入的舊 key（list、list:v2、list:v3）缺少新欄位，新版本若讀到會回傳空白場館與「票價尚未公布」。
    [Fact]
    public async Task GetEvents_WhenOnlyOlderKeysExist_IgnoresThemAndWritesSortedV4()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var salesStartAtUtc = DateTime.UtcNow.Date.AddDays(1);
            var salesEndAtUtc = DateTime.UtcNow.Date.AddDays(20);
            // 較早建立的活動較早開始：回應順序（依開始時間）與快取內順序（依建立時間）相反。
            var (olderEventId, venueId, _) = await SeedEventAsync(factory, salesStartAtUtc: salesStartAtUtc, salesEndAtUtc: salesEndAtUtc, startAtUtc: DateTime.UtcNow.Date.AddDays(25));
            var (newerEventId, _, _) = await SeedEventAsync(factory, salesStartAtUtc: salesStartAtUtc, salesEndAtUtc: salesEndAtUtc);
            var redis = GetRedisDatabase(factory);
            string BuildUnsortedOlderValue() => JsonSerializer.Serialize(new[] { olderEventId, newerEventId }.Select(id => new
            {
                Id = id, Title = "Concert", StartAtUtc = DateTime.UtcNow.AddDays(30), VenueId = venueId, SeatMapId = Guid.NewGuid(),
                Description = (string?)null, PosterUrl = (string?)null, MaxTicketsPerOrder = (int?)null, IsQueueModeEnabled = false, IsRealNameRequired = false,
            }));
            var legacyValue = BuildUnsortedOlderValue();
            var previousV2Value = BuildUnsortedOlderValue();
            var previousV3Value = BuildUnsortedOlderValue();
            await redis.StringSetAsync(LegacyEventListCacheKey, legacyValue);
            await redis.StringSetAsync(PreviousEventListCacheKeyV2, previousV2Value);
            await redis.StringSetAsync(PreviousEventListCacheKeyV3, previousV3Value);
            (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();

            var response = await factory.CreateClient().GetAsync("/api/events");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var events = (await response.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>())?.Items;
            events!.Select(e => e.Id).Should().Equal(olderEventId, newerEventId);
            events.Should().OnlyContain(e => e.SalesStartAtUtc == salesStartAtUtc && e.SalesEndAtUtc == salesEndAtUtc && e.VenueName == "Test Venue");
            using var document = JsonDocument.Parse((string)(await redis.StringGetAsync(EventListCacheKeyV4))!);
            document.RootElement.EnumerateArray().Select(e => e.GetProperty("Id").GetGuid()).Should().Equal(newerEventId, olderEventId);
            ((string?)await redis.StringGetAsync(LegacyEventListCacheKey)).Should().Be(legacyValue);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV2)).Should().Be(previousV2Value);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV3)).Should().Be(previousV3Value);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-004：v4 讀取時不檢查形狀，正確性依賴「寫入一定是完整形狀」；序列化設定若改成省略 null 屬性，本測試失敗。
    [Fact]
    public async Task GetEvents_OnCacheMiss_WritesV4WithAllPropertiesEvenWhenNull()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var salesStartAtUtc = DateTime.UtcNow.Date.AddDays(1);
            var salesEndAtUtc = DateTime.UtcNow.Date.AddDays(20);
            var (eventXId, _, eventXClient) = await SeedEventAsync(factory, salesStartAtUtc: salesStartAtUtc, salesEndAtUtc: salesEndAtUtc);
            (await eventXClient.PostAsJsonAsync($"/api/admin/events/{eventXId}/ticket-types", new CreateTicketTypeRequest("A", 500m))).EnsureSuccessStatusCode();
            var (eventYId, _, _) = await SeedEventAsync(factory, salesStartAtUtc: salesStartAtUtc, salesEndAtUtc: salesEndAtUtc);
            using (var scope = factory.Services.CreateScope())
            {
                // 模擬遷移前的舊活動（兩欄位 NULL）；EF ExecuteUpdate 是參數化 UPDATE，不經過 Domain 建構子。
                var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await dbContext.Events.Where(e => e.Id == eventYId).ExecuteUpdateAsync(setters => setters
                    .SetProperty(e => e.SalesStartAtUtc, (DateTime?)null)
                    .SetProperty(e => e.SalesEndAtUtc, (DateTime?)null));
            }
            var redis = GetRedisDatabase(factory);
            await redis.KeyDeleteAsync(EventListCacheKeyV4);

            var response = await factory.CreateClient().GetAsync("/api/events");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var rawValue = (string?)await redis.StringGetAsync(EventListCacheKeyV4);
            rawValue.Should().NotBeNull();
            using var document = JsonDocument.Parse(rawValue!);
            var elements = document.RootElement.EnumerateArray().ToList();
            var eventX = elements.Single(e => e.GetProperty("Id").GetGuid() == eventXId);
            var eventY = elements.Single(e => e.GetProperty("Id").GetGuid() == eventYId);
            foreach (var element in new[] { eventX, eventY })
            {
                element.TryGetProperty("SalesStartAtUtc", out _).Should().BeTrue();
                element.TryGetProperty("SalesEndAtUtc", out _).Should().BeTrue();
                element.GetProperty("VenueName").GetString().Should().Be("Test Venue");
                element.TryGetProperty("MinTicketPrice", out _).Should().BeTrue();
                element.TryGetProperty("MaxTicketPrice", out _).Should().BeTrue();
            }
            eventX.GetProperty("SalesStartAtUtc").GetDateTime().Should().Be(salesStartAtUtc);
            eventX.GetProperty("SalesEndAtUtc").GetDateTime().Should().Be(salesEndAtUtc);
            eventY.GetProperty("SalesStartAtUtc").ValueKind.Should().Be(JsonValueKind.Null);
            eventY.GetProperty("SalesEndAtUtc").ValueKind.Should().Be(JsonValueKind.Null);
            eventX.GetProperty("MinTicketPrice").GetDecimal().Should().Be(500m);
            eventX.GetProperty("MaxTicketPrice").GetDecimal().Should().Be(500m);
            eventY.GetProperty("MinTicketPrice").ValueKind.Should().Be(JsonValueKind.Null);
            eventY.GetProperty("MaxTicketPrice").ValueKind.Should().Be(JsonValueKind.Null);
            (await redis.KeyExistsAsync(LegacyEventListCacheKey)).Should().BeFalse();
            (await redis.KeyExistsAsync(PreviousEventListCacheKeyV2)).Should().BeFalse();
            (await redis.KeyExistsAsync(PreviousEventListCacheKeyV3)).Should().BeFalse();
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-006：前一版與本版共用 v4；前一版寫入的外站海報網址在快取到期後不再出現。到期以移除快取項目模擬。
    [Fact]
    public async Task GetEvents_WhenV4HoldsExternalPosterUrl_ReturnsSiteUrlAfterExpiry()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            const string externalUrl = "https://example.com/poster.png";
            var (eventId, venueId, _) = await SeedEventAsync(factory);
            var imageId = Guid.NewGuid();
            using (var scope = factory.Services.CreateScope())
            {
                var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                PosterImage.TryCreate(imageId, FakePosterImageDownloader.Png, DateTime.UtcNow, out var image).Should().BeNull();
                dbContext.PosterImages.Add(image!);
                await dbContext.SaveChangesAsync();
                await dbContext.Events.Where(e => e.Id == eventId).ExecuteUpdateAsync(setters => setters
                    .SetProperty(e => e.PosterUrl, externalUrl)
                    .SetProperty(e => e.PosterImageId, (Guid?)imageId));
            }
            var redis = GetRedisDatabase(factory);
            var previousVersionValue = JsonSerializer.Serialize(new[]
            {
                new
                {
                    Id = eventId, Title = "Concert", StartAtUtc = DateTime.UtcNow.AddDays(30), VenueId = venueId, SeatMapId = Guid.NewGuid(),
                    Description = (string?)null, PosterUrl = externalUrl, MaxTicketsPerOrder = (int?)null, IsQueueModeEnabled = false,
                    IsRealNameRequired = false, SalesStartAtUtc = (DateTime?)null, SalesEndAtUtc = (DateTime?)null,
                    VenueName = "Test Venue", MinTicketPrice = (decimal?)null, MaxTicketPrice = (decimal?)null,
                },
            });
            await redis.StringSetAsync(EventListCacheKeyV4, previousVersionValue);
            var client = factory.CreateClient();
            async Task<string?> ReadPosterUrlAsync()
                => (await client.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events"))!.Items.Single(e => e.Id == eventId).PosterUrl;

            (await ReadPosterUrlAsync()).Should().Be(externalUrl);
            await redis.KeyDeleteAsync(EventListCacheKeyV4);
            (await ReadPosterUrlAsync()).Should().Be($"/api/posters/{imageId}");

            ((string?)await redis.StringGetAsync(EventListCacheKeyV4)).Should().NotContain("example.com");
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-002：新版本只清除 v4；舊 key（list、list:v2、list:v3）屬於仍在執行的舊版本，由舊版本自行失效或 TTL 到期。
    [Fact]
    public async Task CreateEvent_WhenOlderKeysExist_RemovesOnlyV4Key()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var redis = GetRedisDatabase(factory);
            var legacyValue = $"legacy-{Guid.NewGuid():N}";
            var previousV2Value = $"v2-{Guid.NewGuid():N}";
            var previousV3Value = $"v3-{Guid.NewGuid():N}";
            await redis.StringSetAsync(LegacyEventListCacheKey, legacyValue);
            await redis.StringSetAsync(PreviousEventListCacheKeyV2, previousV2Value);
            await redis.StringSetAsync(PreviousEventListCacheKeyV3, previousV3Value);
            await redis.StringSetAsync(EventListCacheKeyV4, $"v4-{Guid.NewGuid():N}");

            await SeedEventAsync(factory);

            (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();
            ((string?)await redis.StringGetAsync(LegacyEventListCacheKey)).Should().Be(legacyValue);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV2)).Should().Be(previousV2Value);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV3)).Should().Be(previousV3Value);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-002
    [Fact]
    public async Task SetEventQueueMode_WhenOlderKeysExist_RemovesOnlyV4Key()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, ownerClient) = await SeedEventAsync(factory);
            var redis = GetRedisDatabase(factory);
            var legacyValue = $"legacy-{Guid.NewGuid():N}";
            var previousV2Value = $"v2-{Guid.NewGuid():N}";
            var previousV3Value = $"v3-{Guid.NewGuid():N}";
            await redis.StringSetAsync(LegacyEventListCacheKey, legacyValue);
            await redis.StringSetAsync(PreviousEventListCacheKeyV2, previousV2Value);
            await redis.StringSetAsync(PreviousEventListCacheKeyV3, previousV3Value);
            await redis.StringSetAsync(EventListCacheKeyV4, $"v4-{Guid.NewGuid():N}");
            (await redis.KeyExistsAsync(LegacyEventListCacheKey)).Should().BeTrue();
            (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeTrue();

            var response = await ownerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = true });

            response.IsSuccessStatusCode.Should().BeTrue();
            (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();
            (await redis.KeyExistsAsync(LegacyEventListCacheKey)).Should().BeTrue();
            ((string?)await redis.StringGetAsync(LegacyEventListCacheKey)).Should().Be(legacyValue);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV2)).Should().Be(previousV2Value);
            ((string?)await redis.StringGetAsync(PreviousEventListCacheKeyV3)).Should().Be(previousV3Value);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-002
    [Fact]
    public async Task CreateTicketType_WhenOlderKeysExist_RemovesOnlyV4Key()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, ownerClient) = await SeedEventAsync(factory);
            var redis = GetRedisDatabase(factory);
            string[] olderKeys = [LegacyEventListCacheKey, PreviousEventListCacheKeyV2, PreviousEventListCacheKeyV3];
            foreach (var key in olderKeys)
            {
                await redis.StringSetAsync(key, $"old-{key}");
            }
            await redis.StringSetAsync(EventListCacheKeyV4, $"v4-{Guid.NewGuid():N}");

            var response = await ownerClient.PostAsJsonAsync($"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m));

            response.IsSuccessStatusCode.Should().BeTrue();
            (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();
            foreach (var key in olderKeys)
            {
                ((string?)await redis.StringGetAsync(key)).Should().Be($"old-{key}");
            }
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-002、003（event-poster-takedown）：下架與恢復只清除 v4；舊 key 預先存在時內容不變，未預先存在時不得被建立。
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task TakeDownAndRestorePoster_RemoveOnlyV4Key(bool preloadOlderKeys)
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, _) = await SeedEventAsync(factory);
            var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
            using (var scope = factory.Services.CreateScope())
            {
                // 共用的種子不帶海報；以 EF ExecuteUpdate 補上。
                var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await dbContext.Events.Where(e => e.Id == eventId)
                    .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.PosterUrl, "https://example.com/poster.png"));
            }
            var redis = GetRedisDatabase(factory);
            string[] olderKeys = [LegacyEventListCacheKey, PreviousEventListCacheKeyV2, PreviousEventListCacheKeyV3];
            foreach (var key in olderKeys)
            {
                await redis.KeyDeleteAsync(key);
                if (preloadOlderKeys)
                {
                    await redis.StringSetAsync(key, $"old-{key}");
                }
            }

            foreach (var action in new[] { "take-down", "restore" })
            {
                await redis.StringSetAsync(EventListCacheKeyV4, $"v4-{Guid.NewGuid():N}");

                var response = await admin.PatchAsJsonAsync($"/api/admin/posters/{eventId}/{action}", new { reason = "原因" });

                response.StatusCode.Should().Be(HttpStatusCode.NoContent);
                (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();
                foreach (var key in olderKeys)
                {
                    ((string?)await redis.StringGetAsync(key)).Should().Be(preloadOlderKeys ? $"old-{key}" : null);
                }
            }
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-INV-003：建立票種後，下一次列表請求立即反映新的票價區間，不等 TTL。
    [Fact]
    public async Task CreateTicketType_WhenEventListIsCached_NextRequestReturnsNewPriceRange()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var (eventId, _, ownerClient) = await SeedEventAsync(factory);
            var anonymousClient = factory.CreateClient();
            async Task<(decimal? Min, decimal? Max)> GetPriceRangeAsync()
            {
                var page = await anonymousClient.GetFromJsonAsync<PagedResultDto<EventDto>>("/api/events");
                var item = page!.Items.Single(e => e.Id == eventId);
                return (item.MinTicketPrice, item.MaxTicketPrice);
            }
            (await GetPriceRangeAsync()).Should().Be(((decimal?)null, (decimal?)null));
            (await EventListCacheKeyExistsAsync(factory)).Should().BeTrue();

            (await ownerClient.PostAsJsonAsync($"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m))).EnsureSuccessStatusCode();
            (await GetPriceRangeAsync()).Should().Be(((decimal?)500m, (decimal?)500m));
            (await ownerClient.PostAsJsonAsync($"/api/admin/events/{eventId}/ticket-types",
                new CreateTicketTypeRequest("站票", 300m, RequiresSeat: false, AvailableQuantity: 10))).EnsureSuccessStatusCode();
            (await GetPriceRangeAsync()).Should().Be(((decimal?)300m, (decimal?)500m));
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-003：新版本在任何讀取、寫入、失效路徑上都不得碰觸舊 key（list、list:v2、list:v3），否則回滾後舊版本會讀到新形狀或被意外清除。
    [Fact]
    public async Task NewVersion_SequenceNeverReadsOrWritesOlderEventListKeys()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            var redis = GetRedisDatabase(factory);
            var anonymousClient = factory.CreateClient();
            async Task AssertLegacyKeyAbsentAsync(string step)
            {
                (await redis.KeyExistsAsync(LegacyEventListCacheKey)).Should().BeFalse($"步驟「{step}」之後舊 key 不得存在");
                (await redis.KeyExistsAsync(PreviousEventListCacheKeyV2)).Should().BeFalse($"步驟「{step}」之後 v2 key 不得存在");
                (await redis.KeyExistsAsync(PreviousEventListCacheKeyV3)).Should().BeFalse($"步驟「{step}」之後 v3 key 不得存在");
            }

            await AssertLegacyKeyAbsentAsync("初始");
            (await anonymousClient.GetAsync("/api/events")).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("GET 未命中");
            (await anonymousClient.GetAsync("/api/events")).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("GET 命中");
            var (eventId, _, ownerClient) = await SeedEventAsync(factory);
            await AssertLegacyKeyAbsentAsync("建立活動");
            (await ownerClient.PostAsJsonAsync($"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("A", 500m))).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("建立票種");
            (await ownerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = true })).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("開啟熱門搶購模式");
            (await ownerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = false })).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("關閉熱門搶購模式");
            (await anonymousClient.GetAsync("/api/events")).EnsureSuccessStatusCode();
            await AssertLegacyKeyAbsentAsync("再次 GET");
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // QC-EVT-VER-005：只請求第 2 頁（pageSize=1）後，v4 仍存放全部活動且已排序，快取內容與請求的分頁無關。
    [Fact]
    public async Task GetEvents_WhenRequestingSecondPage_StoresWholeSortedListInV4()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            // 較早建立的活動較早開始：第 2 頁（依開始時間）是較新建立的活動，快取內仍是新到舊。
            var (olderEventId, _, _) = await SeedEventAsync(factory, startAtUtc: DateTime.UtcNow.Date.AddDays(25));
            var (newerEventId, _, _) = await SeedEventAsync(factory);
            var redis = GetRedisDatabase(factory);

            var response = await factory.CreateClient().GetAsync("/api/events?page=2&pageSize=1");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var page = await response.Content.ReadFromJsonAsync<PagedResultDto<EventDto>>();
            page!.Items.Select(e => e.Id).Should().Equal(newerEventId);
            using var document = JsonDocument.Parse((string)(await redis.StringGetAsync(EventListCacheKeyV4))!);
            document.RootElement.EnumerateArray().Select(e => e.GetProperty("Id").GetGuid()).Should().Equal(newerEventId, olderEventId);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    // 不同 page／pageSize 共用同一個 v4 key：之後的請求（不同分頁參數）命中快取，不再查詢資料庫。
    [Fact]
    public async Task GetEvents_WithDifferentPagingParameters_SharesSingleCacheEntry()
    {
        var factory = new CachingComponentTestWebApplicationFactory();
        await factory.InitializeAsync();
        try
        {
            await SeedEventAsync(factory);
            await SeedEventAsync(factory);
            var client = factory.CreateClient();
            var callCountBefore = factory.EventRepositoryCallCounter.GetAllAsyncCallCount;

            (await client.GetAsync("/api/events?page=1&pageSize=1")).EnsureSuccessStatusCode();
            (await client.GetAsync("/api/events?page=2&pageSize=1")).EnsureSuccessStatusCode();
            (await client.GetAsync("/api/events?page=1&pageSize=100")).EnsureSuccessStatusCode();

            factory.EventRepositoryCallCounter.GetAllAsyncCallCount.Should().Be(callCountBefore + 1, "三種分頁參數共用同一份快取，只有第一次查詢資料庫");
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }
}
