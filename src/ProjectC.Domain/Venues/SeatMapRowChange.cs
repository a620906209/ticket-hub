namespace ProjectC.Domain.Venues;

/// <summary>一次設定排的稽核紀錄：同一分區、同一前後排的座位合併為一筆。只新增，不修改也不刪除。</summary>
public sealed class SeatMapRowChange
{
    public Guid Id { get; }
    public Guid SeatMapId { get; }

    /// <summary>修改後的座位圖版本。</summary>
    public int SeatMapVersion { get; }

    public string ZoneCode { get; }

    /// <summary>原本沒有排時為 null。</summary>
    public string? PreviousRowLabel { get; }

    public string NewRowLabel { get; }

    /// <summary>保存座位編號而非座位 Id：座位日後被整張修改移除時紀錄仍可閱讀。</summary>
    public IReadOnlyList<string> SeatNumbers { get; }

    public Guid ChangedByMemberId { get; }
    public DateTime ChangedAtUtc { get; }

    public SeatMapRowChange(
        Guid id,
        Guid seatMapId,
        int seatMapVersion,
        string zoneCode,
        string? previousRowLabel,
        string newRowLabel,
        IReadOnlyList<string> seatNumbers,
        Guid changedByMemberId,
        DateTime changedAtUtc)
    {
        Id = id;
        SeatMapId = seatMapId;
        SeatMapVersion = seatMapVersion;
        ZoneCode = zoneCode;
        PreviousRowLabel = previousRowLabel;
        NewRowLabel = newRowLabel;
        SeatNumbers = seatNumbers;
        ChangedByMemberId = changedByMemberId;
        ChangedAtUtc = changedAtUtc;
    }
}
