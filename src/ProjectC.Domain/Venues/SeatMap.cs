namespace ProjectC.Domain.Venues;

public sealed class SeatMap
{
    private const int MaxRowLabelLength = 10;

    private readonly List<Seat> _seats = [];

    public Guid Id { get; }
    public Guid VenueId { get; }
    public int Version { get; private set; }
    public IReadOnlyList<Seat> Seats => _seats;

    public SeatMap(Guid id, Guid venueId)
    {
        Id = id;
        VenueId = venueId;
    }

    public Seat AddSeat(string zoneCode, string seatNumber, string? rowLabel = null)
    {
        if (string.IsNullOrWhiteSpace(zoneCode))
            throw new ArgumentException("Zone code is required.", nameof(zoneCode));
        if (string.IsNullOrWhiteSpace(seatNumber))
            throw new ArgumentException("Seat number is required.", nameof(seatNumber));
        if (rowLabel is not null && string.IsNullOrWhiteSpace(rowLabel))
            throw new ArgumentException("Row label must be null or non-blank.", nameof(rowLabel));

        if (_seats.Any(s => s.ZoneCode == zoneCode && s.SeatNumber == seatNumber))
            throw new InvalidOperationException($"Seat '{zoneCode}-{seatNumber}' already exists in this seat map.");

        var seat = new Seat(Guid.NewGuid(), Id, zoneCode, seatNumber, rowLabel);
        _seats.Add(seat);
        return seat;
    }

    /// <summary>以完整座位清單取代內容；分區與座號相同的座位保留原 Id（已建立的活動座位以 Id 參照）。</summary>
    public void ReplaceSeats(IReadOnlyCollection<SeatDefinition> seats)
    {
        // 全部檢查完才動座位，任何一項不合法時內容維持原狀。
        var requestedRows = new Dictionary<(string ZoneCode, string SeatNumber), string?>(seats.Count);
        foreach (var seat in seats)
        {
            if (string.IsNullOrWhiteSpace(seat.ZoneCode))
                throw new ArgumentException("Zone code is required.", nameof(seats));
            if (string.IsNullOrWhiteSpace(seat.SeatNumber))
                throw new ArgumentException("Seat number is required.", nameof(seats));
            if (seat.RowLabel is not null)
                EnsureValidRowLabel(seat.RowLabel, nameof(seats));
            if (!requestedRows.TryAdd((seat.ZoneCode, seat.SeatNumber), seat.RowLabel))
                throw new InvalidOperationException($"Seat '{seat.ZoneCode}-{seat.SeatNumber}' is duplicated.");
        }

        // 座位數上限 50,000，逐筆掃描清單比對會是平方時間，因此以字典對應。
        _seats.RemoveAll(s => !requestedRows.ContainsKey((s.ZoneCode, s.SeatNumber)));
        foreach (var seat in _seats)
        {
            requestedRows.Remove((seat.ZoneCode, seat.SeatNumber), out var rowLabel);
            seat.SetRowLabel(rowLabel);
        }

        foreach (var ((zoneCode, seatNumber), rowLabel) in requestedRows)
        {
            _seats.Add(new Seat(Guid.NewGuid(), Id, zoneCode, seatNumber, rowLabel));
        }

        Version++;
    }

    /// <summary>
    /// 設定座位的排（補上或改掉），回傳修改紀錄。只改排，已有活動使用的座位圖也可呼叫；
    /// 該排是否已有訂單需跨 Entity 查詢，由呼叫端判斷。
    /// </summary>
    public IReadOnlyList<SeatMapRowChange> UpdateRows(
        IReadOnlyCollection<SeatRowAssignment> assignments, Guid changedByMemberId, DateTime changedAtUtc)
    {
        var seatsById = _seats.ToDictionary(s => s.Id);
        var rowsBySeat = new Dictionary<Seat, string>(assignments.Count);
        foreach (var assignment in assignments)
        {
            EnsureValidRowLabel(assignment.RowLabel, nameof(assignments));
            if (!seatsById.TryGetValue(assignment.SeatId, out var seat))
                throw new InvalidOperationException($"Seat '{assignment.SeatId}' does not belong to this seat map.");
            if (!rowsBySeat.TryAdd(seat, assignment.RowLabel))
                throw new InvalidOperationException($"Seat '{assignment.SeatId}' is duplicated.");
        }

        var version = Version + 1;
        // 分組須在改排之前：修改前的排取自座位目前的值。
        var changes = rowsBySeat
            .GroupBy(pair => (pair.Key.ZoneCode, PreviousRowLabel: pair.Key.RowLabel, NewRowLabel: pair.Value))
            .Select(group => new SeatMapRowChange(
                Guid.NewGuid(),
                Id,
                version,
                group.Key.ZoneCode,
                group.Key.PreviousRowLabel,
                group.Key.NewRowLabel,
                group.Select(pair => pair.Key.SeatNumber).Order(StringComparer.Ordinal).ToArray(),
                changedByMemberId,
                changedAtUtc))
            .ToList();

        foreach (var (seat, rowLabel) in rowsBySeat)
        {
            seat.SetRowLabel(rowLabel);
        }

        Version = version;
        return changes;
    }

    private static void EnsureValidRowLabel(string rowLabel, string parameterName)
    {
        if (string.IsNullOrWhiteSpace(rowLabel) || rowLabel.Length > MaxRowLabelLength)
            throw new ArgumentException($"Row label must be 1 to {MaxRowLabelLength} characters and non-blank.", parameterName);
    }
}
