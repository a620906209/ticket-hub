using FluentAssertions;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Domain.Tests.Events;

public class EventTests
{
    private static SeatMap CreateSeatMap(int seatCount)
    {
        var seatMap = new SeatMap(Guid.NewGuid(), Guid.NewGuid());
        for (var i = 1; i <= seatCount; i++)
            seatMap.AddSeat("A", i.ToString());

        return seatMap;
    }

    [Fact]
    public void Constructor_WhenAllRequiredFieldsProvided_CreatesEvent()
    {
        var seatMap = CreateSeatMap(1);

        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());

        @event.Title.Should().Be("Concert");
    }

    // 既有呼叫端不帶參數時不得意外變成需實名（EVT-REALNAME-002 的 Domain 部分）。
    [Fact]
    public void Constructor_WhenIsRealNameRequiredNotSpecified_DefaultsToFalse()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        @event.IsRealNameRequired.Should().BeFalse();
    }

    [Fact]
    public void Constructor_WhenIsRealNameRequiredTrue_RecordsTrue()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), isRealNameRequired: true);

        @event.IsRealNameRequired.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    public void Constructor_WhenTitleIsMissing_ThrowsArgumentException(string title)
    {
        var act = () => new Event(Guid.NewGuid(), title, DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Constructor_WhenStartTimeIsMissing_ThrowsArgumentException()
    {
        var act = () => new Event(Guid.NewGuid(), "Concert", default, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        act.Should().Throw<ArgumentException>();
    }

    // event-start-time-validation design.md 決策 2：販售狀態以 UTC 比較，Event 自己保證開始時間為 UTC，不依賴呼叫端先過 Validator
    [Fact]
    public void Constructor_WhenStartKindIsUnspecified_ThrowsArgumentException()
    {
        var startAt = DateTime.SpecifyKind(DateTime.UtcNow.AddDays(30), DateTimeKind.Unspecified);

        var act = () => new Event(Guid.NewGuid(), "Concert", startAt, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        act.Should().Throw<ArgumentException>().WithParameterName("startAtUtc");
    }

    [Fact]
    public void Constructor_WhenStartKindIsLocal_ThrowsArgumentException()
    {
        var startAt = DateTime.SpecifyKind(DateTime.UtcNow.AddDays(30), DateTimeKind.Local);

        var act = () => new Event(Guid.NewGuid(), "Concert", startAt, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        act.Should().Throw<ArgumentException>().WithParameterName("startAtUtc");
    }

    // event-management-organizer-scoping tasks.md 1.1：Event 必定歸屬某個 Organizer，
    // 空 Guid 代表呼叫端沒有取得有效的 Organizer context，必須在 Domain 層擋下，不能寫入一筆無主活動。
    [Fact]
    public void Constructor_WhenOrganizerIdIsEmpty_ThrowsArgumentException()
    {
        var act = () => new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.Empty);

        act.Should().Throw<ArgumentException>().WithParameterName("organizerId");
    }

    [Fact]
    public void Constructor_WhenOrganizerIdProvided_RecordsOrganizerId()
    {
        var organizerId = Guid.NewGuid();

        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), organizerId);

        @event.OrganizerId.Should().Be(organizerId);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Constructor_WhenMaxTicketsPerOrderIsNotPositive_ThrowsArgumentException(int maxTicketsPerOrder)
    {
        var act = () => new Event(
            Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            maxTicketsPerOrder: maxTicketsPerOrder);

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Constructor_WhenMaxTicketsPerOrderIsNull_AllowsUnlimitedTicketsPerOrder()
    {
        var @event = new Event(
            Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            maxTicketsPerOrder: null);

        @event.MaxTicketsPerOrder.Should().BeNull();
    }

    [Fact]
    public void CreateEventSeats_WhenSeatMapHasNSeats_CreatesNAvailableEventSeats()
    {
        var seatMap = CreateSeatMap(3);
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());

        var eventSeats = @event.CreateEventSeats(seatMap);

        eventSeats.Should().HaveCount(3);
        eventSeats.Should().OnlyContain(seat => seat.GetStatus(DateTime.UtcNow) == EventSeatStatus.Available);
        eventSeats.Select(s => s.SeatId).Should().BeEquivalentTo(seatMap.Seats.Select(s => s.Id));
    }

    [Fact]
    public void CreateEventSeats_ForTwoEventsSharingSameSeatMap_ProducesIndependentInventory()
    {
        var seatMap = CreateSeatMap(1);
        var eventA = new Event(Guid.NewGuid(), "Show A", DateTime.UtcNow.AddDays(10), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());
        var eventB = new Event(Guid.NewGuid(), "Show B", DateTime.UtcNow.AddDays(20), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());

        var seatsA = eventA.CreateEventSeats(seatMap);
        var seatsB = eventB.CreateEventSeats(seatMap);

        var now = DateTime.UtcNow;
        var orderId = Guid.NewGuid();
        seatsA[0].Hold(orderId, now.AddMinutes(10), now);
        seatsA[0].ConfirmSold(orderId, now);

        seatsA[0].GetStatus(now).Should().Be(EventSeatStatus.Sold);
        seatsB[0].GetStatus(now).Should().Be(EventSeatStatus.Available);
        seatsA[0].Id.Should().NotBe(seatsB[0].Id);
    }

    [Fact]
    public void CreateEventSeats_EachSeatTemplateMapsToExactlyOneEventSeat()
    {
        var seatMap = CreateSeatMap(5);
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());

        var eventSeats = @event.CreateEventSeats(seatMap);

        eventSeats.Select(s => s.SeatId).Should().OnlyHaveUniqueItems();
    }

    [Fact]
    public void CreateEventSeats_WhenSeatMapDoesNotBelongToEvent_ThrowsArgumentException()
    {
        var seatMap = CreateSeatMap(1);
        var otherSeatMap = CreateSeatMap(1);
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), seatMap.Id, Guid.NewGuid());

        var act = () => @event.CreateEventSeats(otherSeatMap);

        act.Should().Throw<ArgumentException>();
    }

    // ---- 熱門搶購模式開關（rate-limiting-queue design.md 決策 2） ----

    [Fact]
    public void Constructor_DefaultsIsQueueModeEnabledToFalse()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        @event.IsQueueModeEnabled.Should().BeFalse();
    }

    [Fact]
    public void EnableQueueMode_SetsIsQueueModeEnabledToTrue()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        @event.EnableQueueMode();

        @event.IsQueueModeEnabled.Should().BeTrue();
    }

    [Fact]
    public void DisableQueueMode_AfterEnabled_SetsIsQueueModeEnabledToFalse()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        @event.EnableQueueMode();

        @event.DisableQueueMode();

        @event.IsQueueModeEnabled.Should().BeFalse();
    }

    private static readonly DateTime SalesBaseUtc = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private static Event CreateEventWithSalesWindow(DateTime startAtUtc, DateTime? salesStartAtUtc, DateTime? salesEndAtUtc)
        => new(Guid.NewGuid(), "Concert", startAtUtc, Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
            salesStartAtUtc: salesStartAtUtc, salesEndAtUtc: salesEndAtUtc);

    // EVT-SALES-001
    [Fact]
    public void Constructor_WithValidSalesWindow_SetsBothProperties()
    {
        var salesStart = SalesBaseUtc.AddDays(1);
        var salesEnd = SalesBaseUtc.AddDays(9);

        var @event = CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesStart, salesEnd);

        @event.SalesStartAtUtc.Should().Be(salesStart);
        @event.SalesEndAtUtc.Should().Be(salesEnd);
    }

    // EVT-SALES-002：既有呼叫端不帶參數時不得意外出現販售期間
    [Fact]
    public void Constructor_WithoutSalesWindow_LeavesBothPropertiesNull()
    {
        var @event = new Event(Guid.NewGuid(), "Concert", SalesBaseUtc.AddDays(10), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        @event.SalesStartAtUtc.Should().BeNull();
        @event.SalesEndAtUtc.Should().BeNull();
    }

    // EVT-SALES-003
    [Fact]
    public void Constructor_WithOnlySalesStart_LeavesSalesEndNull()
    {
        var @event = CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), SalesBaseUtc.AddDays(1), null);

        @event.SalesStartAtUtc.Should().Be(SalesBaseUtc.AddDays(1));
        @event.SalesEndAtUtc.Should().BeNull();
    }

    // EVT-SALES-004
    [Fact]
    public void Constructor_WhenSalesEndIsAfterStartAt_ThrowsArgumentException()
    {
        var startAt = SalesBaseUtc.AddDays(10);

        var act = () => CreateEventWithSalesWindow(startAt, null, startAt.AddTicks(1));

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-004：邊界，停售時間等於活動開始時間合法
    [Fact]
    public void Constructor_WhenSalesEndEqualsStartAt_Succeeds()
    {
        var startAt = SalesBaseUtc.AddDays(10);

        var @event = CreateEventWithSalesWindow(startAt, null, startAt);

        @event.SalesEndAtUtc.Should().Be(startAt);
    }

    // EVT-SALES-005
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public void Constructor_WhenSalesStartIsNotBeforeSalesEnd_ThrowsArgumentException(int salesStartOffsetFromSalesEndTicks)
    {
        var salesEnd = SalesBaseUtc.AddDays(9);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesEnd.AddTicks(salesStartOffsetFromSalesEndTicks), salesEnd);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-006
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public void Constructor_WhenSalesEndIsNullAndSalesStartIsNotBeforeStartAt_ThrowsArgumentException(int salesStartOffsetFromStartAtTicks)
    {
        var startAt = SalesBaseUtc.AddDays(10);

        var act = () => CreateEventWithSalesWindow(startAt, startAt.AddTicks(salesStartOffsetFromStartAtTicks), null);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-007：Domain 不依當下時間驗證，過去的開賣時間合法
    [Fact]
    public void Constructor_WhenSalesStartIsInPast_Succeeds()
    {
        var pastSalesStart = SalesBaseUtc.AddYears(-1);

        var @event = CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), pastSalesStart, null);

        @event.SalesStartAtUtc.Should().Be(pastSalesStart);
    }

    // EVT-SALES-008
    [Fact]
    public void Constructor_WhenSalesStartKindIsUnspecified_ThrowsArgumentException()
    {
        var salesStart = DateTime.SpecifyKind(SalesBaseUtc.AddDays(1), DateTimeKind.Unspecified);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesStart, null);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-013
    [Fact]
    public void Constructor_WhenSalesEndKindIsUnspecified_ThrowsArgumentException()
    {
        var salesEnd = DateTime.SpecifyKind(SalesBaseUtc.AddDays(9), DateTimeKind.Unspecified);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), null, salesEnd);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-014
    [Fact]
    public void Constructor_WhenSalesStartKindIsLocal_ThrowsArgumentException()
    {
        var salesStart = DateTime.SpecifyKind(SalesBaseUtc.AddDays(1), DateTimeKind.Local);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesStart, null);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-016
    [Fact]
    public void Constructor_WhenSalesEndKindIsLocal_ThrowsArgumentException()
    {
        var salesEnd = DateTime.SpecifyKind(SalesBaseUtc.AddDays(9), DateTimeKind.Local);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), null, salesEnd);

        act.Should().Throw<ArgumentException>();
    }

    // EVT-SALES-015：兩欄位各自檢查 Kind，不因另一欄位為 Utc 而放行
    [Fact]
    public void Constructor_WhenOnlySalesEndKindIsNotUtc_ThrowsArgumentException()
    {
        var salesStart = SalesBaseUtc.AddDays(1);
        var salesEnd = DateTime.SpecifyKind(SalesBaseUtc.AddDays(9), DateTimeKind.Unspecified);

        var act = () => CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesStart, salesEnd);

        act.Should().Throw<ArgumentException>();
    }

    // 決策 1 的左閉右開區間；支撐 TP-SALES-ORDER-001…005、PQ-SALES-JOIN-010／011 的 Domain 面
    public static TheoryData<string, DateTime?, DateTime?, DateTime, EventSalesStatus> SalesStatusBoundaryCases()
    {
        var startAt = SalesBaseUtc.AddDays(10);
        var salesStart = SalesBaseUtc.AddDays(1);
        var salesEnd = SalesBaseUtc.AddDays(9);

        return new TheoryData<string, DateTime?, DateTime?, DateTime, EventSalesStatus>
        {
            { "開賣前 1 tick", salesStart, salesEnd, salesStart.AddTicks(-1), EventSalesStatus.NotOpen },
            { "開賣當下（左閉）", salesStart, salesEnd, salesStart, EventSalesStatus.Open },
            { "停售前 1 tick", salesStart, salesEnd, salesEnd.AddTicks(-1), EventSalesStatus.Open },
            { "停售當下（右開）", salesStart, salesEnd, salesEnd, EventSalesStatus.Closed },
            { "未設停售，活動開始當下", salesStart, null, startAt, EventSalesStatus.Closed },
            { "未設停售，活動開始前 1 tick", salesStart, null, startAt.AddTicks(-1), EventSalesStatus.Open },
            { "皆未設定，活動開始前", null, null, SalesBaseUtc, EventSalesStatus.Open },
        };
    }

    // TP-SALES-ORDER-001…005、PQ-SALES-JOIN-010／011：Domain 面（販售區間 [SalesStart ?? -∞, SalesEnd ?? StartAt) 的邊界）。
    [Theory]
    [MemberData(nameof(SalesStatusBoundaryCases))]
    public void GetSalesStatus_AtEachBoundary_ReturnsExpectedStatus(
        string caseName, DateTime? salesStartAtUtc, DateTime? salesEndAtUtc, DateTime nowUtc, EventSalesStatus expected)
    {
        var @event = CreateEventWithSalesWindow(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc);

        @event.GetSalesStatus(nowUtc).Should().Be(expected, caseName);
    }

    // EVT-LIST-ORDER-005：列表只有 DTO 沒有 Event，邊界規則須與 GetSalesStatus 相同。
    [Theory]
    [MemberData(nameof(SalesStatusBoundaryCases))]
    public void CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(
        string caseName, DateTime? salesStartAtUtc, DateTime? salesEndAtUtc, DateTime nowUtc, EventSalesStatus expected)
    {
        Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc).Should().Be(expected, caseName);
    }

    private const string PosterUrlForTakedown = "https://example.com/poster.png";

    private static readonly DateTime TakedownAtUtc = new(2027, 1, 2, 3, 4, 5, DateTimeKind.Utc);

    private static Event CreateEventWithPoster(string? posterUrl = PosterUrlForTakedown) =>
        new(Guid.NewGuid(), "Concert", new DateTime(2027, 6, 1, 0, 0, 0, DateTimeKind.Utc), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), posterUrl: posterUrl);

    // poster-image-hosting：只有外站海報能附加本站圖片，且不改動原始網址與下架狀態。
    [Fact]
    public void AttachPosterImage_WhenExternalPosterHasNoImage_SetsImageIdAndKeepsUrlAndTakedown()
    {
        var @event = CreateEventWithPoster();
        @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "圖片侵權");
        var imageId = Guid.NewGuid();

        @event.AttachPosterImage(imageId);

        @event.PosterImageId.Should().Be(imageId);
        @event.PosterUrl.Should().Be(PosterUrlForTakedown);
        @event.PosterTakenDownAtUtc.Should().Be(TakedownAtUtc);
        @event.PosterTakedownReason.Should().Be("圖片侵權");
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("/posters/a.jpg")]
    [InlineData("http://example.com/a.jpg")]
    public void AttachPosterImage_WhenPosterIsNotExternal_Throws(string? posterUrl)
    {
        var @event = CreateEventWithPoster(posterUrl);

        var act = () => @event.AttachPosterImage(Guid.NewGuid());

        act.Should().Throw<InvalidOperationException>();
        @event.PosterImageId.Should().BeNull();
    }

    [Fact]
    public void AttachPosterImage_WhenImageAlreadyAttached_ThrowsAndKeepsFirstImage()
    {
        var @event = CreateEventWithPoster();
        var firstImageId = Guid.NewGuid();
        @event.AttachPosterImage(firstImageId);

        var act = () => @event.AttachPosterImage(Guid.NewGuid());

        act.Should().Throw<InvalidOperationException>();
        @event.PosterImageId.Should().Be(firstImageId);
    }

    [Fact]
    public void AttachPosterImage_WhenImageIdIsEmpty_Throws()
    {
        var @event = CreateEventWithPoster();

        var act = () => @event.AttachPosterImage(Guid.Empty);

        act.Should().Throw<ArgumentException>();
        @event.PosterImageId.Should().BeNull();
    }

    // EPT-TAKEDOWN-001：下架保留原網址供恢復。
    [Fact]
    public void TakeDownPoster_WhenPosterExists_RecordsTakedownAndKeepsOriginalUrl()
    {
        var @event = CreateEventWithPoster();
        var memberId = Guid.NewGuid();

        @event.TakeDownPoster(memberId, TakedownAtUtc, "圖片侵權");

        @event.IsPosterTakenDown.Should().BeTrue();
        @event.PosterUrl.Should().Be(PosterUrlForTakedown);
        @event.PosterTakenDownAtUtc.Should().Be(TakedownAtUtc);
        @event.PosterTakenDownByMemberId.Should().Be(memberId);
        @event.PosterTakedownReason.Should().Be("圖片侵權");
    }

    // EPT-TAKEDOWN-002
    [Fact]
    public void RestorePoster_WhenTakenDown_ClearsRecordsAndKeepsOriginalUrl()
    {
        var @event = CreateEventWithPoster();
        @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "圖片侵權");

        @event.RestorePoster(Guid.NewGuid(), TakedownAtUtc.AddHours(1));

        @event.IsPosterTakenDown.Should().BeFalse();
        @event.PosterTakenDownAtUtc.Should().BeNull();
        @event.PosterTakenDownByMemberId.Should().BeNull();
        @event.PosterTakedownReason.Should().BeNull();
        @event.PosterUrl.Should().Be(PosterUrlForTakedown);
    }

    // EPT-TAKEDOWN-003：重複下架不得覆蓋第一位操作者的紀錄。
    [Fact]
    public void TakeDownPoster_WhenAlreadyTakenDown_ThrowsAndKeepsOriginalRecord()
    {
        var @event = CreateEventWithPoster();
        var firstMemberId = Guid.NewGuid();
        @event.TakeDownPoster(firstMemberId, TakedownAtUtc, "原因 A");

        var act = () => @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc.AddHours(1), "原因 B");

        act.Should().Throw<InvalidOperationException>();
        @event.PosterTakenDownByMemberId.Should().Be(firstMemberId);
        @event.PosterTakenDownAtUtc.Should().Be(TakedownAtUtc);
        @event.PosterTakedownReason.Should().Be("原因 A");
    }

    // EPT-TAKEDOWN-004
    [Fact]
    public void RestorePoster_WhenNotTakenDown_Throws()
    {
        var @event = CreateEventWithPoster();

        var act = () => @event.RestorePoster(Guid.NewGuid(), TakedownAtUtc);

        act.Should().Throw<InvalidOperationException>();
        @event.IsPosterTakenDown.Should().BeFalse();
    }

    // EPT-HISTORY-001、EPT-TAKEDOWN-001
    [Fact]
    public void TakeDownPoster_WhenPosterExists_ReturnsHistoryRecordOfThisTakedown()
    {
        var @event = CreateEventWithPoster();
        var memberId = Guid.NewGuid();

        var record = @event.TakeDownPoster(memberId, TakedownAtUtc, "圖片侵權");

        record.Id.Should().NotBeEmpty();
        record.EventId.Should().Be(@event.Id);
        record.Action.Should().Be(PosterTakedownAction.TakenDown);
        record.OperatorMemberId.Should().Be(memberId);
        record.OccurredAtUtc.Should().Be(TakedownAtUtc);
        record.Reason.Should().Be("圖片侵權");
    }

    // EPT-HISTORY-001、EPT-TAKEDOWN-002
    [Fact]
    public void RestorePoster_WhenTakenDown_ReturnsHistoryRecordWithoutReasonAndClearsCurrentFields()
    {
        var @event = CreateEventWithPoster();
        @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "圖片侵權");
        var memberId = Guid.NewGuid();

        var record = @event.RestorePoster(memberId, TakedownAtUtc.AddHours(1));

        record.Id.Should().NotBeEmpty();
        record.EventId.Should().Be(@event.Id);
        record.Action.Should().Be(PosterTakedownAction.Restored);
        record.OperatorMemberId.Should().Be(memberId);
        record.OccurredAtUtc.Should().Be(TakedownAtUtc.AddHours(1));
        record.Reason.Should().BeNull();
        @event.PosterTakenDownAtUtc.Should().BeNull();
        @event.PosterTakenDownByMemberId.Should().BeNull();
        @event.PosterTakedownReason.Should().BeNull();
    }

    [Fact]
    public void RestorePoster_WhenOperatorIsEmpty_ThrowsAndStaysTakenDown()
    {
        var @event = CreateEventWithPoster();
        @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "圖片侵權");

        var act = () => @event.RestorePoster(Guid.Empty, TakedownAtUtc);

        act.Should().Throw<ArgumentException>();
        @event.IsPosterTakenDown.Should().BeTrue();
        @event.PosterTakedownReason.Should().Be("圖片侵權");
    }

    [Theory]
    [InlineData(DateTimeKind.Local)]
    [InlineData(DateTimeKind.Unspecified)]
    public void RestorePoster_WhenTimeIsNotUtc_ThrowsAndStaysTakenDown(DateTimeKind kind)
    {
        var @event = CreateEventWithPoster();
        @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "圖片侵權");

        var act = () => @event.RestorePoster(Guid.NewGuid(), DateTime.SpecifyKind(TakedownAtUtc, kind));

        act.Should().Throw<ArgumentException>();
        @event.IsPosterTakenDown.Should().BeTrue();
    }

    // EPT-TAKEDOWN-005
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void TakeDownPoster_WhenEventHasNoPoster_ThrowsAndRecordsNothing(string? posterUrl)
    {
        var @event = CreateEventWithPoster(posterUrl);

        var act = () => @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, "原因");

        act.Should().Throw<InvalidOperationException>();
        @event.IsPosterTakenDown.Should().BeFalse();
        @event.PosterTakenDownByMemberId.Should().BeNull();
        @event.PosterTakedownReason.Should().BeNull();
    }

    [Theory]
    [InlineData(DateTimeKind.Local)]
    [InlineData(DateTimeKind.Unspecified)]
    public void TakeDownPoster_WhenTimeIsNotUtc_ThrowsArgumentException(DateTimeKind kind)
    {
        var @event = CreateEventWithPoster();

        var act = () => @event.TakeDownPoster(Guid.NewGuid(), DateTime.SpecifyKind(TakedownAtUtc, kind), "原因");

        act.Should().Throw<ArgumentException>();
        @event.IsPosterTakenDown.Should().BeFalse();
    }

    [Fact]
    public void TakeDownPoster_WhenOperatorIsEmpty_ThrowsArgumentException()
    {
        var @event = CreateEventWithPoster();

        var act = () => @event.TakeDownPoster(Guid.Empty, TakedownAtUtc, "原因");

        act.Should().Throw<ArgumentException>();
        @event.IsPosterTakenDown.Should().BeFalse();
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void TakeDownPoster_WhenReasonIsBlank_ThrowsArgumentException(string? reason)
    {
        var @event = CreateEventWithPoster();

        var act = () => @event.TakeDownPoster(Guid.NewGuid(), TakedownAtUtc, reason!);

        act.Should().Throw<ArgumentException>();
        @event.IsPosterTakenDown.Should().BeFalse();
    }
}
