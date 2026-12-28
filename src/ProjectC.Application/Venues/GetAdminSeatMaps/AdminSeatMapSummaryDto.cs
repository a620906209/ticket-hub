namespace ProjectC.Application.Venues.GetAdminSeatMaps;

/// <summary>平台管理的座位圖清單項目。<paramref name="Ordinal"/> 為同一場館內依座位圖 Id 升冪由 1 起的序號。</summary>
public sealed record AdminSeatMapSummaryDto(
    Guid Id,
    Guid VenueId,
    string VenueName,
    int Ordinal,
    int SeatCount,
    int SeatsWithoutRowCount,
    bool IsUsedByEvents);
