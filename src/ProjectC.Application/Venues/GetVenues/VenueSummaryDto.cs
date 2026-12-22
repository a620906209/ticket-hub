namespace ProjectC.Application.Venues.GetVenues;

public sealed record VenueSummaryDto(Guid Id, string Name, int EventCount, int SeatCount);
