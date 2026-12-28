using ProjectC.Application.Venues.CreateSeatMap;

namespace ProjectC.Application.Venues.ReplaceSeatMapSeats;

// 欄位宣告為 nullable 是為了避開 MVC 的隱含 [Required]（理由同 SeatRequest）；
// Version 若用 int，缺值會變成 0，正好等於既有座位圖的版本。
public sealed record ReplaceSeatMapSeatsRequest(int? Version, IReadOnlyList<SeatRequest>? Seats);
