using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues;

internal static class SeatMapRowLocks
{
    /// <summary>任一座位有訂單即整排鎖住。一排以分區代碼與排識別、區分大小寫；沒有排的座位不屬於任何一排。</summary>
    public static HashSet<(string ZoneCode, string RowLabel)> FindLockedRows(SeatMap seatMap, IReadOnlyCollection<Guid> seatIdsWithOrders)
    {
        var orderedSeatIds = seatIdsWithOrders.ToHashSet();
        return seatMap.Seats
            .Where(s => s.RowLabel is not null && orderedSeatIds.Contains(s.Id))
            .Select(s => (s.ZoneCode, s.RowLabel!))
            .ToHashSet();
    }
}
