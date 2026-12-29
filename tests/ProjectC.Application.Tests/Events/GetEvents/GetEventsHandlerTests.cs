using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Events;
using ProjectC.Domain.Tickets;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Events.GetEvents;

// query-caching spec QC-EVT-001～004、QC-EVT-VER-005；event-catalog spec EVT-LIST-001～005、EVT-LIST-ORDER-001～005、EVT-INFO-001／002／005。
public class GetEventsHandlerTests
{
    // 以字面值鎖定 v4 契約，不引用 GetEventsHandler.CacheKey：常數被改回舊值時測試必須失敗。
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";
    private const string LegacyEventListCacheKey = "query-cache:events:list";
    private const string LegacyEventListCacheKeyV2 = "query-cache:events:list:v2";
    private const string LegacyEventListCacheKeyV3 = "query-cache:events:list:v3";

    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeVenueRepository _venueRepository = new() { FillMissingVenues = true };
    private readonly FakeTicketTypeRepository _ticketTypeRepository = new();
    private readonly FakeQueryCache _queryCache = new();
    private readonly FakeDateTimeProvider _clock = new();
    private readonly QueryCacheOptions _options = new() { EventListTtlSeconds = 30, TicketTypesTtlSeconds = 10 };
    private readonly GetEventsHandler _handler;

    public GetEventsHandlerTests()
    {
        _handler = new GetEventsHandler(_eventRepository, _venueRepository, _ticketTypeRepository, _queryCache, _options, new PageRequestValidator(), _clock);
    }

    private static Event NewEvent(DateTime? createdAtUtc = null, Guid? id = null, string title = "Concert") =>
        new(id ?? Guid.NewGuid(), title, DateTime.UtcNow.AddDays(1), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), createdAtUtc: createdAtUtc);

    private static readonly DateTime BaseTime = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private void AddEventsWithDistinctCreatedAt(int count)
    {
        for (var i = 0; i < count; i++)
        {
            _eventRepository.Data.Add(NewEvent(BaseTime.AddMinutes(i)));
        }
    }

    private async Task<PagedResultDto<EventDto>> GetPageAsync(int page, int pageSize)
    {
        var result = await _handler.HandleAsync(new PageRequest(page, pageSize), CancellationToken.None);
        result.IsSuccess.Should().BeTrue();
        return result.Value!;
    }

    public enum Sales { Open, NotOpen, Closed }

    private Event NewEventWithSales(Sales sales, DateTime startAtUtc, DateTime? createdAtUtc = null, Guid? id = null)
    {
        var now = _clock.UtcNow;
        (DateTime? Start, DateTime? End) window = sales switch
        {
            Sales.Open => (now.AddDays(-1), null),
            Sales.NotOpen => (now.AddHours(1), null),
            _ => (now.AddDays(-30), now.AddDays(-20)),
        };
        return new Event(id ?? Guid.NewGuid(), $"{sales} {startAtUtc:O}", startAtUtc, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            salesStartAtUtc: window.Start, salesEndAtUtc: window.End, createdAtUtc: createdAtUtc);
    }

    // EPT-PUBLIC-001、002、004：公開查詢只回傳本站網址，外站與不符規則的舊值一律視同沒有海報。
    [Theory]
    [InlineData("https://example.com/a.jpg", true, false, "local")]
    [InlineData("https://example.com/a.jpg", true, true, null)]
    [InlineData("/posters/a.jpg", false, false, "/posters/a.jpg")]
    [InlineData("/posters/a.jpg", false, true, null)]
    [InlineData("https://example.com/a.jpg", false, false, null)]
    [InlineData("http://example.com/a.jpg", false, false, null)]
    [InlineData("//example.com/a.jpg", false, false, null)]
    [InlineData("/\\example.com/a.jpg", false, false, null)]
    [InlineData(null, false, false, null)]
    public async Task HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(string? posterUrl, bool isStored, bool isTakenDown, string? expected)
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(1), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), posterUrl: posterUrl);
        var imageId = Guid.NewGuid();
        if (isStored)
        {
            @event.AttachPosterImage(imageId);
        }

        if (isTakenDown)
        {
            @event.TakeDownPoster(Guid.NewGuid(), BaseTime, "原因");
        }

        _eventRepository.Data.Add(@event);

        var page = await GetPageAsync(1, 20);

        page.Items.Single().PosterUrl.Should().Be(expected == "local" ? $"/api/posters/{imageId}" : expected);
    }

    // EVT-LIST-ORDER-001
    [Fact]
    public async Task HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed()
    {
        var now = _clock.UtcNow;
        var closed = NewEventWithSales(Sales.Closed, now.AddDays(5), createdAtUtc: now.AddDays(-1));
        var notOpen = NewEventWithSales(Sales.NotOpen, now.AddDays(1), createdAtUtc: now.AddDays(-2));
        var open = NewEventWithSales(Sales.Open, now.AddDays(9), createdAtUtc: now.AddDays(-3));
        _eventRepository.Data.AddRange([closed, notOpen, open]);

        var page = await GetPageAsync(1, 20);

        page.Items.Select(e => e.Id).Should().Equal(open.Id, notOpen.Id, closed.Id);
    }

    // EVT-LIST-ORDER-002
    [Fact]
    public async Task HandleAsync_WithinSameSalesStatus_OrdersByStartTime()
    {
        var t1 = _clock.UtcNow.AddDays(1);
        var t2 = t1.AddDays(1);
        var t3 = t2.AddDays(1);
        // 建立時間與開始時間的順序交錯，沿用建立時間排序時三組都會錯。
        Event[] Group(Sales sales) =>
        [
            NewEventWithSales(sales, t1, BaseTime.AddHours(-1)),
            NewEventWithSales(sales, t2, BaseTime.AddHours(-3)),
            NewEventWithSales(sales, t3, BaseTime.AddHours(-2)),
        ];
        var open = Group(Sales.Open);
        var notOpen = Group(Sales.NotOpen);
        var closed = Group(Sales.Closed);
        _eventRepository.Data.AddRange([.. closed, .. notOpen, .. open]);

        var page = await GetPageAsync(1, 20);

        page.Items.Select(e => e.Title).Should().Equal(open.Concat(notOpen).Concat(closed.Reverse()).Select(e => e.Title));
    }

    // EVT-LIST-ORDER-003：三個分組各有自己的次要鍵，須逐一驗證。
    [Theory]
    [InlineData(Sales.Open)]
    [InlineData(Sales.NotOpen)]
    [InlineData(Sales.Closed)]
    public async Task HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt(Sales sales)
    {
        static Guid IdOf(int number) => new($"00000000-0000-0000-0000-{number:D12}");
        var startAt = _clock.UtcNow.AddDays(1);
        // 建立時間愈新 Id 愈大、null 者 Id 最小，與快取內的順序（新到舊、null 最後）完全相反。
        _eventRepository.Data.AddRange([
            NewEventWithSales(sales, startAt, BaseTime.AddHours(2), IdOf(3)),
            NewEventWithSales(sales, startAt, null, IdOf(1)),
            NewEventWithSales(sales, startAt, BaseTime.AddHours(1), IdOf(2)),
        ]);

        var first = await GetPageAsync(1, 20);
        var second = await GetPageAsync(1, 20);

        first.Items.Select(e => e.Id).Should().Equal(IdOf(1), IdOf(2), IdOf(3));
        second.Items.Select(e => e.Id).Should().Equal(IdOf(1), IdOf(2), IdOf(3));
    }

    // EVT-LIST-ORDER-005：開賣當下屬於販售中；停售當下（含未設定停售時間、以活動開始為準）屬於已停售。
    [Fact]
    public async Task HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime()
    {
        var now = _clock.UtcNow;
        Event WithWindow(string title, DateTime startAt, DateTime? salesStart, DateTime? salesEnd) =>
            new(Guid.NewGuid(), title, startAt, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), salesStartAtUtc: salesStart, salesEndAtUtc: salesEnd);
        _eventRepository.Data.AddRange([
            WithWindow("C 活動開始當下", now, null, null),
            WithWindow("B 停售當下", now.AddDays(1), null, now),
            WithWindow("尚未開賣", now.AddDays(2), now.AddTicks(1), null),
            WithWindow("A 開賣當下", now.AddDays(3), now, null),
        ]);

        var page = await GetPageAsync(1, 20);

        page.Items.Select(e => e.Title).Should().Equal("A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下");
    }

    // QC-EVT-004
    [Fact]
    public async Task HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase()
    {
        var now = _clock.UtcNow;
        var closingSoon = new Event(Guid.NewGuid(), "A", now.AddDays(1), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), salesEndAtUtc: now.AddSeconds(10));
        var stillOpen = new Event(Guid.NewGuid(), "B", now.AddDays(2), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        _eventRepository.Data.AddRange([stillOpen, closingSoon]);

        var before = await GetPageAsync(1, 20);
        _clock.UtcNow = now.AddSeconds(10);
        var after = await GetPageAsync(1, 20);

        before.Items.Select(e => e.Title).Should().Equal("A", "B");
        after.Items.Select(e => e.Title).Should().Equal("B", "A");
        _eventRepository.GetAllCallCount.Should().Be(1);
        _queryCache.SetCalls.Should().ContainSingle();
    }

    // EVT-LIST-001
    [Fact]
    public async Task HandleAsync_WithDefaultPaging_ReturnsFirstTwentyAndTotalCount()
    {
        AddEventsWithDistinctCreatedAt(45);

        var page = await GetPageAsync(PageRequest.DefaultPage, PageRequest.DefaultPageSize);

        page.Page.Should().Be(1);
        page.PageSize.Should().Be(20);
        page.TotalCount.Should().Be(45);
        page.Items.Should().HaveCount(20);
    }

    // EVT-LIST-002
    [Fact]
    public async Task HandleAsync_OnLastPartialPage_ReturnsRemainingItems()
    {
        AddEventsWithDistinctCreatedAt(45);

        var page = await GetPageAsync(3, 20);

        page.Items.Should().HaveCount(5);
        page.TotalCount.Should().Be(45);
        var allOrdered = (await GetPageAsync(1, 100)).Items;
        page.Items.Select(e => e.Id).Should().Equal(allOrdered.Skip(40).Select(e => e.Id));
    }

    // EVT-LIST-003
    [Fact]
    public async Task HandleAsync_WhenPageBeyondLastPage_ReturnsEmptyItemsWithUnchangedTotalCount()
    {
        AddEventsWithDistinctCreatedAt(45);

        var page = await GetPageAsync(4, 20);

        page.Items.Should().BeEmpty();
        page.TotalCount.Should().Be(45);
        page.Page.Should().Be(4);
    }

    // EVT-LIST-004
    [Fact]
    public async Task HandleAsync_WhenNoEventsExist_ReturnsEmptyPageWithZeroTotalCount()
    {
        var page = await GetPageAsync(1, 20);

        page.Items.Should().BeEmpty();
        page.TotalCount.Should().Be(0);
    }

    // EVT-LIST-ORDER-004
    [Fact]
    public async Task HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder()
    {
        var startAt = _clock.UtcNow.AddDays(1);
        var open = Enumerable.Range(0, 3).Select(i => NewEventWithSales(Sales.Open, startAt.AddDays(i), BaseTime.AddHours(i))).ToList();
        var notOpen = Enumerable.Range(0, 2).Select(i => NewEventWithSales(Sales.NotOpen, startAt.AddDays(i), null)).ToList();
        var closed = Enumerable.Range(0, 2).Select(i => NewEventWithSales(Sales.Closed, startAt.AddDays(i), BaseTime.AddDays(i))).ToList();
        _eventRepository.Data.AddRange([.. closed, .. open, .. notOpen]);
        var expected = open.Concat(notOpen).Concat(Enumerable.Reverse(closed)).Select(e => e.Title);

        var walked = new List<string>();
        for (var page = 1; page <= 4; page++)
        {
            walked.AddRange((await GetPageAsync(page, 2)).Items.Select(e => e.Title));
        }

        walked.Should().Equal(expected);
    }

    // EVT-LIST-005（handler 層）：驗證須在碰快取與 Repository 之前
    [Theory]
    [InlineData(0, 20, "Page")]
    [InlineData(10001, 20, "Page")]
    [InlineData(1, 0, "PageSize")]
    [InlineData(1, 101, "PageSize")]
    public async Task HandleAsync_WhenPagingOutOfRange_ReturnsValidationErrorWithoutTouchingCacheOrRepository(int page, int pageSize, string expectedField)
    {
        AddEventsWithDistinctCreatedAt(3);

        var result = await _handler.HandleAsync(new PageRequest(page, pageSize), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors!.Keys.Should().BeEquivalentTo([expectedField]);
        _eventRepository.GetAllCallCount.Should().Be(0);
        _venueRepository.GetByIdsCallCount.Should().Be(0);
        _ticketTypeRepository.GetPriceRangesCallCount.Should().Be(0);
        _queryCache.GetCalls.Should().BeEmpty();
        _queryCache.SetCalls.Should().BeEmpty();
    }

    // QC-EVT-001；QC-TTL-001；QC-EVT-VER-005：單元面
    [Fact]
    public async Task HandleAsync_WhenCacheMisses_WritesWholeOrderedListToV4KeyWithConfiguredTtl()
    {
        AddEventsWithDistinctCreatedAt(12);
        _eventRepository.Data.Add(NewEvent(null));

        var page = await GetPageAsync(2, 5);

        page.Items.Should().HaveCount(5);
        _eventRepository.GetAllCallCount.Should().Be(1);
        _queryCache.SetCalls.Should().ContainSingle();
        var setCall = _queryCache.SetCalls[0];
        setCall.Key.Should().Be(EventListCacheKeyV4);
        setCall.Ttl.Should().Be(TimeSpan.FromSeconds(_options.EventListTtlSeconds));
        var cachedValue = setCall.Value.Should().BeAssignableTo<IReadOnlyList<EventDto>>().Subject;
        cachedValue.Should().HaveCount(13, "快取存整份列表，不是請求的那一頁");
        var expectedOrder = _eventRepository.Data
            .OrderBy(e => e.CreatedAtUtc == null).ThenByDescending(e => e.CreatedAtUtc).ThenBy(e => e.Id)
            .Select(e => e.Id);
        cachedValue.Select(e => e.Id).Should().Equal(expectedOrder);
        _queryCache.GetCalls.Should().NotContain(LegacyEventListCacheKey);
        _queryCache.GetCalls.Should().NotContain(LegacyEventListCacheKeyV2).And.NotContain(LegacyEventListCacheKeyV3);
        _queryCache.SetCalls.Should().NotContain(call => call.Key == LegacyEventListCacheKey || call.Key == LegacyEventListCacheKeyV2 || call.Key == LegacyEventListCacheKeyV3);
    }

    // QC-EVT-002：單元面
    [Fact]
    public async Task HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase()
    {
        // 快取內愈後面的活動愈早開始，回應順序須與快取順序相反。
        var cached = Enumerable.Range(0, 7)
            .Select(i => new EventDto(Guid.NewGuid(), $"Cached {i}", _clock.UtcNow.AddDays(10 - i), Guid.NewGuid(), Guid.NewGuid(), null, null, null, false, false, null, null, "Cached Venue", null, null))
            .ToList();
        _queryCache.Seed(EventListCacheKeyV4, (IReadOnlyList<EventDto>)cached);

        var page = await GetPageAsync(2, 3);

        page.Items.Select(e => e.Id).Should().Equal(cached[3].Id, cached[2].Id, cached[1].Id);
        page.TotalCount.Should().Be(7);
        _eventRepository.GetAllCallCount.Should().Be(0);
        _venueRepository.GetByIdsCallCount.Should().Be(0);
        _ticketTypeRepository.GetPriceRangesCallCount.Should().Be(0);
        _queryCache.SetCalls.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_CacheMissThenHit_ReturnsIdenticalPageBothTimes()
    {
        AddEventsWithDistinctCreatedAt(8);
        _eventRepository.Data.Add(NewEvent(null));

        var missResult = await GetPageAsync(2, 4);
        var hitResult = await GetPageAsync(2, 4);

        _eventRepository.GetAllCallCount.Should().Be(1);
        hitResult.Should().BeEquivalentTo(missResult, options => options.WithStrictOrdering());
    }

    // QC-EVT-003
    [Fact]
    public async Task HandleAsync_WhenNoEventsExist_StillWritesEmptyListToCache()
    {
        await GetPageAsync(1, 20);
        await GetPageAsync(1, 20);

        _eventRepository.GetAllCallCount.Should().Be(1, "第二次應命中快取的空列表，不再查詢資料庫");
        _queryCache.SetCalls.Should().ContainSingle("第二次命中快取，不再寫入");
        _queryCache.SetCalls[0].Key.Should().Be(EventListCacheKeyV4);
        _queryCache.SetCalls[0].Value.Should().BeAssignableTo<IReadOnlyList<EventDto>>().Subject.Should().BeEmpty();
    }

    [Fact]
    public async Task GetAllOrderedAsync_WhenCacheMisses_ReturnsWholeOrderedListAndCachesIt()
    {
        var older = NewEvent(BaseTime);
        var newer = NewEvent(BaseTime.AddHours(1));
        var legacy = NewEvent(null);
        _eventRepository.Data.AddRange([legacy, older, newer]);

        var all = await _handler.GetAllOrderedAsync(CancellationToken.None);

        all.Select(e => e.Id).Should().Equal(newer.Id, older.Id, legacy.Id);
        _queryCache.SetCalls.Should().ContainSingle().Which.Key.Should().Be(EventListCacheKeyV4);
    }

    [Fact]
    public async Task GetAllOrderedAsync_WhenCacheHits_ReturnsCachedListWithoutQueryingDatabase()
    {
        var cachedDto = new EventDto(Guid.NewGuid(), "Cached", DateTime.UtcNow.AddDays(2), Guid.NewGuid(), Guid.NewGuid(), null, null, null, false, false, null, null, "Cached Venue", null, null);
        _queryCache.Seed(EventListCacheKeyV4, (IReadOnlyList<EventDto>)[cachedDto]);

        var all = await _handler.GetAllOrderedAsync(CancellationToken.None);

        all.Should().ContainSingle(e => e.Id == cachedDto.Id);
        _eventRepository.GetAllCallCount.Should().Be(0);
        _venueRepository.GetByIdsCallCount.Should().Be(0);
        _ticketTypeRepository.GetPriceRangesCallCount.Should().Be(0);
    }

    // hardener：CancellationToken 原樣傳到快取讀、快取寫與 Repository
    [Fact]
    public async Task HandleAsync_PassesCancellationTokenToCacheAndRepository()
    {
        AddEventsWithDistinctCreatedAt(2);
        using var cts = new CancellationTokenSource();

        await _handler.HandleAsync(new PageRequest(1, 20), cts.Token);

        _venueRepository.LastGetByIdsToken.Should().Be(cts.Token);
        _ticketTypeRepository.LastGetPriceRangesToken.Should().Be(cts.Token);
        _queryCache.LastGetToken.Should().Be(cts.Token);
        _queryCache.LastSetToken.Should().Be(cts.Token);
        _eventRepository.LastGetAllToken.Should().Be(cts.Token);
    }

    // TP-BROWSE-SALES-001：Application 面，DTO 帶原始值（null 不展開成 StartAtUtc）
    [Fact]
    public async Task HandleAsync_WithAndWithoutSalesWindow_MapsRawSalesWindowToDto()
    {
        var startAt = DateTime.UtcNow.AddDays(10);
        var salesStart = startAt.AddDays(-9);
        var salesEnd = startAt.AddDays(-1);
        var withWindow = new Event(Guid.NewGuid(), "With Window", startAt, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            salesStartAtUtc: salesStart, salesEndAtUtc: salesEnd);
        var withoutWindow = NewEvent();
        _eventRepository.Data.Add(withWindow);
        _eventRepository.Data.Add(withoutWindow);

        var result = (await GetPageAsync(1, 20)).Items;

        var withWindowDto = result.Single(e => e.Id == withWindow.Id);
        withWindowDto.SalesStartAtUtc.Should().Be(salesStart);
        withWindowDto.SalesEndAtUtc.Should().Be(salesEnd);
        var withoutWindowDto = result.Single(e => e.Id == withoutWindow.Id);
        withoutWindowDto.SalesStartAtUtc.Should().BeNull();
        withoutWindowDto.SalesEndAtUtc.Should().BeNull();
    }

    private Event AddEventAtVenue(string title, Venue venue)
    {
        var @event = new Event(Guid.NewGuid(), title, DateTime.UtcNow.AddDays(1), venue.Id, Guid.NewGuid(), Guid.NewGuid());
        _eventRepository.Data.Add(@event);
        return @event;
    }

    private Venue AddVenue(string name)
    {
        var venue = new Venue(Guid.NewGuid(), name);
        _venueRepository.Data.Add(venue);
        return venue;
    }

    // EVT-INFO-001
    [Fact]
    public async Task GetAllOrderedAsync_WithVenuesAndTicketTypes_ReturnsVenueNameAndPriceRangePerEvent()
    {
        var firstVenue = AddVenue("場館甲");
        var eventA = AddEventAtVenue("A", firstVenue);
        var eventB = AddEventAtVenue("B", AddVenue("場館乙"));
        var eventC = AddEventAtVenue("C", firstVenue);
        _ticketTypeRepository.Data.Add(eventA.CreateCountBasedTicketType("搖滾區", 2000m, 10));
        _ticketTypeRepository.Data.Add(eventA.CreateCountBasedTicketType("站票", 1500m, 10));
        _ticketTypeRepository.Data.Add(eventB.CreateCountBasedTicketType("站票", 800m, 10));

        var all = await _handler.GetAllOrderedAsync(CancellationToken.None);

        all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice)).Should().BeEquivalentTo(new (string, string, decimal?, decimal?)[]
        {
            ("A", "場館甲", 1500m, 2000m),
            ("B", "場館乙", 800m, 800m),
            ("C", "場館甲", null, null),
        });
        _venueRepository.GetByIdsCallCount.Should().Be(1);
        _venueRepository.LastGetByIdsIds.Should().OnlyHaveUniqueItems("同一場館的多場活動只需查一次");
        _ticketTypeRepository.GetPriceRangesCallCount.Should().Be(1);
        _ticketTypeRepository.LastGetPriceRangesEventIds.Should().BeEquivalentTo([eventA.Id, eventB.Id, eventC.Id]);
    }

    // EVT-INFO-002：null 與 0 對買家是不同意思（尚未公布／免費），不得以 0 表示。
    [Fact]
    public async Task GetAllOrderedAsync_WhenEventHasNoTicketType_ReturnsNullPrices()
    {
        AddEventAtVenue("A", AddVenue("場館甲"));

        var all = await _handler.GetAllOrderedAsync(CancellationToken.None);

        var dto = all.Should().ContainSingle().Subject;
        (dto.VenueName, dto.MinTicketPrice, dto.MaxTicketPrice).Should().Be(("場館甲", (decimal?)null, (decimal?)null));
    }

    // EVT-INFO-005：損毀資料不得寫入快取，否則 TTL 內每個買家都會看到空白場館。
    [Fact]
    public async Task GetAllOrderedAsync_WhenVenueIsMissing_ThrowsAndDoesNotCache()
    {
        _venueRepository.FillMissingVenues = false;
        AddEventAtVenue("正常", AddVenue("場館甲"));
        var orphan = NewEvent();
        _eventRepository.Data.Add(orphan);

        var act = () => _handler.GetAllOrderedAsync(CancellationToken.None);

        (await act.Should().ThrowAsync<InvalidOperationException>())
            .Which.Message.Should().Contain(orphan.Id.ToString()).And.Contain(orphan.VenueId.ToString());
        _queryCache.SetCalls.Should().BeEmpty();
    }

    [Fact]
    public async Task GetAllOrderedAsync_WhenNoEvents_DoesNotQueryVenuesOrTicketTypes()
    {
        await _handler.GetAllOrderedAsync(CancellationToken.None);

        _eventRepository.GetAllCallCount.Should().Be(1);
        _venueRepository.GetByIdsCallCount.Should().Be(0);
        _ticketTypeRepository.GetPriceRangesCallCount.Should().Be(0);
    }
}
