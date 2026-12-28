namespace ProjectC.Application.Venues.GetAdminSeatMapDetail;

/// <summary>平台管理的座位圖明細。<paramref name="Version"/> 須在編輯請求中原樣帶回。</summary>
public sealed record AdminSeatMapDetailDto(
    Guid Id,
    Guid VenueId,
    string VenueName,
    int Ordinal,
    int SeatCount,
    int SeatsWithoutRowCount,
    bool IsUsedByEvents,
    int Version,
    IReadOnlyList<AdminSeatDto> Seats);

/// <summary><paramref name="IsRowLocked"/> 只供顯示，儲存時後端重新判斷。</summary>
public sealed record AdminSeatDto(Guid Id, string ZoneCode, string SeatNumber, string? RowLabel, bool IsRowLocked);
