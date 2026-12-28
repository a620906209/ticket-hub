namespace ProjectC.Domain.Venues;

/// <summary>整張取代座位圖時，一席座位的目標內容。</summary>
public sealed record SeatDefinition(string ZoneCode, string SeatNumber, string? RowLabel);
