using ProjectC.Domain.Tickets;
using ProjectC.Domain.Venues;

namespace ProjectC.Domain.Events;

public sealed class Event
{
    public Guid Id { get; }
    public string Title { get; }
    public DateTime StartAtUtc { get; }
    public Guid VenueId { get; }
    public Guid SeatMapId { get; }
    public Guid OrganizerId { get; }
    public string? Description { get; }
    public string? PosterUrl { get; }
    public int? MaxTicketsPerOrder { get; }
    public Guid? CreatedByMemberId { get; }
    public DateTime? CreatedAtUtc { get; }
    public bool IsQueueModeEnabled { get; private set; }

    /// <summary>建構時指定、之後不可變（不變量 I1）；下單閘門依此只在交易外讀一次，
    /// 若未來新增變更方法，須改以交易內鎖定讀取為權威（real-name-verification design.md 決策 3）。</summary>
    public bool IsRealNameRequired { get; }

    /// <summary>開賣時間；null 表示不設開賣下界。建構時指定、之後不可變（event-sales-window design.md 決策 1）。</summary>
    public DateTime? SalesStartAtUtc { get; }

    /// <summary>停售時間；null 表示停售時間沿用 <see cref="StartAtUtc"/>。建構時指定、之後不可變。</summary>
    public DateTime? SalesEndAtUtc { get; }

    /// <summary>存到本站的海報圖片；只有外站海報會有。</summary>
    public Guid? PosterImageId { get; private set; }

    public DateTime? PosterTakenDownAtUtc { get; private set; }

    public Guid? PosterTakenDownByMemberId { get; private set; }

    public string? PosterTakedownReason { get; private set; }

    public bool IsPosterTakenDown => PosterTakenDownAtUtc is not null;

    public Event(
        Guid id,
        string title,
        DateTime startAtUtc,
        Guid venueId,
        Guid seatMapId,
        Guid organizerId,
        string? description = null,
        string? posterUrl = null,
        int? maxTicketsPerOrder = null,
        Guid? createdByMemberId = null,
        DateTime? createdAtUtc = null,
        bool isRealNameRequired = false,
        DateTime? salesStartAtUtc = null,
        DateTime? salesEndAtUtc = null)
    {
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Event title is required.", nameof(title));
        if (startAtUtc == default)
            throw new ArgumentException("Event start time is required.", nameof(startAtUtc));
        if (startAtUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("Event start time must be UTC.", nameof(startAtUtc));
        if (venueId == Guid.Empty)
            throw new ArgumentException("Venue is required.", nameof(venueId));
        if (seatMapId == Guid.Empty)
            throw new ArgumentException("Seat map is required.", nameof(seatMapId));
        if (organizerId == Guid.Empty)
            throw new ArgumentException("Organizer is required.", nameof(organizerId));
        if (maxTicketsPerOrder is <= 0)
            throw new ArgumentException("Max tickets per order must be positive when set.", nameof(maxTicketsPerOrder));
        if (salesStartAtUtc is { Kind: not DateTimeKind.Utc })
            throw new ArgumentException("Sales start time must be UTC.", nameof(salesStartAtUtc));
        if (salesEndAtUtc is { Kind: not DateTimeKind.Utc })
            throw new ArgumentException("Sales end time must be UTC.", nameof(salesEndAtUtc));
        if (salesEndAtUtc > startAtUtc)
            throw new ArgumentException("Sales end time must not be after event start time.", nameof(salesEndAtUtc));
        if (salesStartAtUtc >= (salesEndAtUtc ?? startAtUtc))
            throw new ArgumentException("Sales start time must be before the effective sales end time.", nameof(salesStartAtUtc));

        Id = id;
        Title = title;
        StartAtUtc = startAtUtc;
        VenueId = venueId;
        SeatMapId = seatMapId;
        OrganizerId = organizerId;
        Description = description;
        PosterUrl = posterUrl;
        MaxTicketsPerOrder = maxTicketsPerOrder;
        CreatedByMemberId = createdByMemberId;
        CreatedAtUtc = createdAtUtc;
        IsRealNameRequired = isRealNameRequired;
        SalesStartAtUtc = salesStartAtUtc;
        SalesEndAtUtc = salesEndAtUtc;
    }

    /// <summary>依左閉右開區間 [SalesStartAtUtc ?? -∞, SalesEndAtUtc ?? StartAtUtc) 判斷 nowUtc 的販售狀態。</summary>
    public EventSalesStatus GetSalesStatus(DateTime nowUtc) =>
        CalculateSalesStatus(StartAtUtc, SalesStartAtUtc, SalesEndAtUtc, nowUtc);

    /// <summary>與 <see cref="GetSalesStatus"/> 相同的規則，供只有活動時間欄位、沒有 Event 實體的呼叫端（例如快取內的活動列表）使用。</summary>
    public static EventSalesStatus CalculateSalesStatus(DateTime startAtUtc, DateTime? salesStartAtUtc, DateTime? salesEndAtUtc, DateTime nowUtc)
    {
        if (nowUtc < salesStartAtUtc)
            return EventSalesStatus.NotOpen;
        if (nowUtc >= (salesEndAtUtc ?? startAtUtc))
            return EventSalesStatus.Closed;
        return EventSalesStatus.Open;
    }

    /// <summary>為此活動的座位圖建立專屬 EventSeat 庫存；不會被儲存在 Event 上，呼叫端自行保存回傳結果。</summary>
    public IReadOnlyList<EventSeat> CreateEventSeats(SeatMap seatMap)
    {
        if (seatMap.Id != SeatMapId)
            throw new ArgumentException("Seat map does not belong to this event.", nameof(seatMap));

        return seatMap.Seats
            .Select(seat => new EventSeat(Guid.NewGuid(), Id, seat.Id))
            .ToList();
    }

    /// <summary>建立綁座位票種前核對 seatMap 確實是此活動使用的座位圖，避免用別的活動的座位圖建立票種。</summary>
    public TicketType CreateTicketType(string zoneCode, decimal price, SeatMap seatMap)
    {
        if (seatMap.Id != SeatMapId)
            throw new ArgumentException("Seat map does not belong to this event.", nameof(seatMap));

        return new TicketType(Guid.NewGuid(), Id, zoneCode, price, seatMap);
    }

    /// <summary>建立純計數（不綁座位）票種，不需要座位圖，庫存以 availableQuantity 為初始可售總量。</summary>
    public TicketType CreateCountBasedTicketType(string zoneCode, decimal price, int availableQuantity)
        => new(Guid.NewGuid(), Id, zoneCode, price, availableQuantity);

    public void EnableQueueMode() => IsQueueModeEnabled = true;

    public void DisableQueueMode() => IsQueueModeEnabled = false;

    public void AttachPosterImage(Guid posterImageId)
    {
        if (posterImageId == Guid.Empty)
            throw new ArgumentException("Poster image is required.", nameof(posterImageId));
        if (PosterUrl is null || !PosterUrlRule.TryParseExternal(PosterUrl, out _))
            throw new InvalidOperationException("Only an external poster can be stored on this site.");
        if (PosterImageId is not null)
            throw new InvalidOperationException("Event poster image is already attached.");

        PosterImageId = posterImageId;
    }

    /// <summary>狀態檢查由呼叫端先做並回傳業務錯誤；這裡丟例外只是防止任何路徑覆蓋掉既有的下架紀錄。</summary>
    public PosterTakedownRecord TakeDownPoster(Guid takenDownByMemberId, DateTime takenDownAtUtc, string reason)
    {
        if (takenDownByMemberId == Guid.Empty)
            throw new ArgumentException("Operator is required.", nameof(takenDownByMemberId));
        if (takenDownAtUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("Takedown time must be UTC.", nameof(takenDownAtUtc));
        if (string.IsNullOrWhiteSpace(reason))
            throw new ArgumentException("Takedown reason is required.", nameof(reason));
        if (string.IsNullOrEmpty(PosterUrl))
            throw new InvalidOperationException("Event has no poster to take down.");
        if (IsPosterTakenDown)
            throw new InvalidOperationException("Event poster is already taken down.");

        PosterTakenDownByMemberId = takenDownByMemberId;
        PosterTakenDownAtUtc = takenDownAtUtc;
        PosterTakedownReason = reason;
        return CreatePosterTakedownRecord(PosterTakedownAction.TakenDown, reason, takenDownByMemberId, takenDownAtUtc);
    }

    public PosterTakedownRecord RestorePoster(Guid restoredByMemberId, DateTime restoredAtUtc)
    {
        if (restoredByMemberId == Guid.Empty)
            throw new ArgumentException("Operator is required.", nameof(restoredByMemberId));
        if (restoredAtUtc.Kind != DateTimeKind.Utc)
            throw new ArgumentException("Restore time must be UTC.", nameof(restoredAtUtc));
        if (!IsPosterTakenDown)
            throw new InvalidOperationException("Event poster is not taken down.");

        PosterTakenDownByMemberId = null;
        PosterTakenDownAtUtc = null;
        PosterTakedownReason = null;
        return CreatePosterTakedownRecord(PosterTakedownAction.Restored, null, restoredByMemberId, restoredAtUtc);
    }

    private PosterTakedownRecord CreatePosterTakedownRecord(PosterTakedownAction action, string? reason, Guid operatorMemberId, DateTime occurredAtUtc) =>
        new(Guid.NewGuid(), Id, action, reason, operatorMemberId, occurredAtUtc);
}
