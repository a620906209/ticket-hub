namespace ProjectC.Domain.Venues;

/// <summary>替一席座位指定排。</summary>
public sealed record SeatRowAssignment(Guid SeatId, string RowLabel);
