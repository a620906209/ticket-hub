namespace ProjectC.Domain.Events;

public interface IEventRepository
{
    Task<Event?> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    Task<IReadOnlyList<Event>> GetAllAsync(CancellationToken cancellationToken);

    /// <summary>唯讀批次查詢（no-tracking），供訂單列表取活動名稱，單次查詢、不隨筆數成長。
    /// 查不到的 Id 不回傳也不拋例外，比對缺失是呼叫端的責任；<paramref name="eventIds"/> 為空清單時
    /// MUST 直接回傳空清單，不得執行任何資料庫查詢。</summary>
    Task<IReadOnlyList<Event>> GetByIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken);

    /// <summary>分頁查詢指定 Organizer 名下的活動：依 CreatedAtUtc 新到舊、null 最後、Id 升冪；<c>TotalCount</c> 與 <c>Items</c> 使用同一個範圍條件，
    /// 分頁、排序、總數 MUST 在資料庫端完成（list-pagination）。</summary>
    Task<EventPage> GetPageByOrganizerIdAsync(Guid organizerId, int skip, int take, CancellationToken cancellationToken);

    /// <summary>跨所有主辦方分頁查詢有海報的活動（<c>PosterUrl</c> 不為 null 且不為空字串，含已下架者）；排序與 <see cref="GetPageByOrganizerIdAsync"/> 相同。</summary>
    Task<EventPage> GetPageWithPosterAsync(int skip, int take, CancellationToken cancellationToken);

    /// <summary>回傳 <paramref name="seatMapIds"/> 中已有活動使用者（任一主辦方、不論活動是否結束），單次查詢；
    /// 空清單直接回傳空清單。</summary>
    Task<IReadOnlyList<Guid>> GetSeatMapIdsInUseAsync(IReadOnlyList<Guid> seatMapIds, CancellationToken cancellationToken);

    /// <summary>以 FOR NO KEY UPDATE NOWAIT 鎖住使用該座位圖的全部活動，MUST 在進行中的交易內呼叫。
    /// 任一列已被其他交易鎖定時不等待、回傳 false，此時交易已失敗，呼叫端只能回滾。</summary>
    Task<bool> TryLockBySeatMapIdAsync(Guid seatMapId, CancellationToken cancellationToken);

    void Add(Event @event);

    /// <summary>將既有活動標記為已修改，供 <c>SetEventQueueModeHandler</c> 之類的一般欄位更新使用。</summary>
    void Update(Event @event);

    /// <summary>以 FOR UPDATE 鎖定並讀取活動，MUST 為 no-tracking（見 rate-limiting-queue design.md 決策 4）。</summary>
    Task<Event?> GetForUpdateAsync(Guid eventId, CancellationToken cancellationToken);

    /// <summary>以 FOR SHARE 鎖定並讀取活動，MUST 為 no-tracking，MUST 在進行中的交易內呼叫。
    /// 供只讀 <c>IsQueueModeEnabled</c> 的建立訂單使用：共享鎖彼此相容，同一活動的下單不再逐筆通過；
    /// 與 <see cref="GetForUpdateAsync"/>（切換排隊模式的寫入者）互斥，因此下單與切換的線性化不變
    /// （order-placement-p95-phase2 design.md 決策 1）。<see cref="GetForUpdateAsync"/> 不改：切換排隊模式、
    /// 加入排隊、入場推進仍需要與下單互斥的排他鎖。</summary>
    Task<Event?> GetForShareAsync(Guid eventId, CancellationToken cancellationToken);
}
