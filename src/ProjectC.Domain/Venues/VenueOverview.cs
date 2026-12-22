namespace ProjectC.Domain.Venues;

/// <summary>場館列表用的唯讀投影。<paramref name="EventCount"/> 只計查詢當下指定主辦方的活動。</summary>
public sealed record VenueOverview(Guid Id, string Name, int EventCount, int SeatCount);
