using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakeSeatMapRepository : ISeatMapRepository
{
    public List<SeatMap> Data { get; } = new();

    public int GetByIdCallCount { get; private set; }
    public CancellationToken? LastGetByIdToken { get; private set; }
    public int GetSeatsByIdsCallCount { get; private set; }
    public IReadOnlyList<Guid>? LastGetSeatsByIdsIds { get; private set; }
    public CancellationToken? LastGetSeatsByIdsToken { get; private set; }

    public Task<SeatMap?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        GetByIdCallCount++;
        CallLog.Add("Load");
        LastGetByIdToken = cancellationToken;
        return Task.FromResult(Data.FirstOrDefault(m => m.Id == id));
    }

    public Task<IReadOnlyList<SeatMap>> GetByVenueIdAsync(Guid venueId, CancellationToken cancellationToken)
        => Task.FromResult<IReadOnlyList<SeatMap>>(Data.Where(m => m.VenueId == venueId).ToList());

    public Task<IReadOnlyList<Seat>> GetSeatsByIdsAsync(IReadOnlyList<Guid> seatIds, CancellationToken cancellationToken)
    {
        GetSeatsByIdsCallCount++;
        LastGetSeatsByIdsIds = seatIds.ToList();
        LastGetSeatsByIdsToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<Seat>>(Data.SelectMany(m => m.Seats).Where(s => seatIds.Contains(s.Id)).ToList());
    }

    /// <summary>鎖定與載入的呼叫順序。</summary>
    public List<string> CallLog { get; } = new();

    public SeatMapPage Page { get; set; } = new([], 0);
    public (int Skip, int Take)? LastGetPageRange { get; private set; }
    public CancellationToken? LastGetPageToken { get; private set; }
    public CancellationToken? LastGetOrdinalToken { get; private set; }
    public CancellationToken? LastGetVersionToken { get; private set; }

    public Task<SeatMapPage> GetPageAsync(int skip, int take, CancellationToken cancellationToken)
    {
        LastGetPageRange = (skip, take);
        LastGetPageToken = cancellationToken;
        return Task.FromResult(Page);
    }

    public Task<int> GetOrdinalAsync(Guid venueId, Guid seatMapId, CancellationToken cancellationToken)
    {
        LastGetOrdinalToken = cancellationToken;
        var ids = Data.Where(m => m.VenueId == venueId).Select(m => m.Id).Order().ToList();
        return Task.FromResult(ids.IndexOf(seatMapId) + 1);
    }

    public Task<int?> GetVersionForUpdateAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        CallLog.Add("LockForUpdate");
        LastGetVersionToken = cancellationToken;
        return Task.FromResult(Data.FirstOrDefault(m => m.Id == seatMapId)?.Version);
    }

    /// <summary>覆寫交易內重讀的版本，模擬座位圖在讀取後被修改。</summary>
    public int? VersionForShareOverride { get; set; }

    public Task<int?> GetVersionForShareAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        CallLog.Add("LockForShare");
        LastGetVersionToken = cancellationToken;
        return Task.FromResult(VersionForShareOverride ?? Data.FirstOrDefault(m => m.Id == seatMapId)?.Version);
    }

    public void Add(SeatMap seatMap) => Data.Add(seatMap);

    public List<SeatMapRowChange> AddedRowChanges { get; } = new();

    public void AddRowChanges(IReadOnlyCollection<SeatMapRowChange> changes) => AddedRowChanges.AddRange(changes);
}
