namespace ProjectC.Application.Venues.FillSeatMapRows;

// 欄位宣告為 nullable 的理由同 ReplaceSeatMapSeatsRequest。
public sealed record FillSeatMapRowsRequest(int? Version, IReadOnlyList<SeatRowRequest>? Seats);

public sealed record SeatRowRequest(Guid? SeatId, string? RowLabel);
