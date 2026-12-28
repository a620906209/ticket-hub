namespace ProjectC.Domain.Venues;

public sealed class Seat
{
    public Guid Id { get; }
    public Guid SeatMapId { get; }
    public string ZoneCode { get; }
    public string SeatNumber { get; }

    /// <summary>排只描述座位位置，不參與唯一性判斷；null 代表沒有排。</summary>
    public string? RowLabel { get; private set; }

    internal Seat(Guid id, Guid seatMapId, string zoneCode, string seatNumber, string? rowLabel)
    {
        Id = id;
        SeatMapId = seatMapId;
        ZoneCode = zoneCode;
        SeatNumber = seatNumber;
        RowLabel = rowLabel;
    }

    internal void SetRowLabel(string? rowLabel) => RowLabel = rowLabel;
}
