namespace ProjectC.Domain.Venues;

public interface ISeatMapRepository
{
    /// <summary>實作 MUST 一併載入 <see cref="SeatMap.Seats"/>；Domain 邏輯（如 <c>Event.CreateEventSeats</c>）假設這個集合已完整。</summary>
    Task<SeatMap?> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>實作 MUST 一併載入 <see cref="SeatMap.Seats"/>，供 Admin 場地明細組出座位圖摘要（座位總數）使用；不保證回傳順序。</summary>
    Task<IReadOnlyList<SeatMap>> GetByVenueIdAsync(Guid venueId, CancellationToken cancellationToken);

    /// <summary>唯讀批次查詢（no-tracking）座位範本，只讀取指定的座位、不載入 <see cref="SeatMap"/>——
    /// 供訂單明細取分區與號碼，資料量只與訂單大小有關、不隨場館座位數成長（order-display-enrichment design.md 決策 1）。
    /// 查不到的 Id 不回傳也不拋例外，比對缺失是呼叫端的責任；<paramref name="seatIds"/> 為空清單時
    /// MUST 直接回傳空清單，不得執行任何資料庫查詢。</summary>
    Task<IReadOnlyList<Seat>> GetSeatsByIdsAsync(IReadOnlyList<Guid> seatIds, CancellationToken cancellationToken);

    /// <summary>唯讀分頁查詢全部場館的座位圖，依場館名稱、場館 Id、座位圖 Id 升冪；座位數在資料庫彙總、不載入座位，
    /// 查詢次數不隨筆數成長。</summary>
    Task<SeatMapPage> GetPageAsync(int skip, int take, CancellationToken cancellationToken);

    /// <summary>座位圖在所屬場館內的序號（依 Id 升冪由 1 起）。</summary>
    Task<int> GetOrdinalAsync(Guid venueId, Guid seatMapId, CancellationToken cancellationToken);

    /// <summary>以 FOR UPDATE 鎖定座位圖並讀取版本，供編輯使用；座位圖不存在回 null。MUST 在進行中的交易內呼叫。
    /// 只回傳版本數值：回傳實體會拿到同一個 DbContext 已追蹤的舊版本（seat-map-editing design.md 決策 4）。</summary>
    Task<int?> GetVersionForUpdateAsync(Guid seatMapId, CancellationToken cancellationToken);

    /// <summary>以 FOR SHARE 鎖定座位圖並讀取版本，供建立活動確認座位圖未被同時修改；共享鎖彼此相容。
    /// 其餘約定同 <see cref="GetVersionForUpdateAsync"/>。</summary>
    Task<int?> GetVersionForShareAsync(Guid seatMapId, CancellationToken cancellationToken);

    void Add(SeatMap seatMap);

    /// <summary>加入排的修改紀錄，與座位圖的修改在同一交易提交；不提供修改或刪除。</summary>
    void AddRowChanges(IReadOnlyCollection<SeatMapRowChange> changes);
}
