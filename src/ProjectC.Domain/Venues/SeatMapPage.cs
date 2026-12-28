namespace ProjectC.Domain.Venues;

/// <summary>座位圖清單的一筆彙總。<paramref name="Ordinal"/> 是同一場館全部座位圖依 Id 升冪由 1 起的序號。</summary>
public sealed record SeatMapOverview(Guid Id, Guid VenueId, string VenueName, int Ordinal, int SeatCount, int SeatsWithoutRowCount);

public sealed record SeatMapPage(IReadOnlyList<SeatMapOverview> Items, int TotalCount);
