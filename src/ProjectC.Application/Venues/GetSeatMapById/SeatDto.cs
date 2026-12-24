namespace ProjectC.Application.Venues.GetSeatMapById;

public sealed record SeatDto(Guid Id, string ZoneCode, string SeatNumber, string? RowLabel);
