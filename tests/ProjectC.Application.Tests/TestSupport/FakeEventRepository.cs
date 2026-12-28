using ProjectC.Domain.Events;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakeEventRepository : IEventRepository
{
    public List<Event> Data { get; } = new();

    // 呼叫次數與收到的 token／Id 供「查詢次數不隨筆數成長」與「token 原樣傳遞」的斷言使用
    // （order-display-enrichment tasks.md 1.1／1.2c）。
    public int GetByIdCallCount { get; private set; }
    public CancellationToken? LastGetByIdToken { get; private set; }
    public int GetByIdsCallCount { get; private set; }
    public int GetAllCallCount { get; private set; }
    public CancellationToken? LastGetAllToken { get; private set; }
    public IReadOnlyList<Guid>? LastGetByIdsIds { get; private set; }
    public CancellationToken? LastGetByIdsToken { get; private set; }

    // 分別覆寫交易外 GetByIdAsync 與交易內 GetForUpdateAsync／GetForShareAsync 的回傳，模擬兩次讀取結果不同
    // （real-name-verification TP-RN-ORDER-007～009、PQ-RN-JOIN-007／008）。
    public Func<Guid, Event?>? GetByIdOverride { get; set; }
    public Func<Guid, Event?>? GetForUpdateOverride { get; set; }
    public Func<Guid, Event?>? GetForShareOverride { get; set; }

    public Task<Event?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        GetByIdCallCount++;
        LastGetByIdToken = cancellationToken;
        return Task.FromResult(GetByIdOverride is null ? Data.FirstOrDefault(e => e.Id == id) : GetByIdOverride(id));
    }

    public Task<IReadOnlyList<Event>> GetAllAsync(CancellationToken cancellationToken)
    {
        GetAllCallCount++;
        LastGetAllToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<Event>>(Data.ToList());
    }

    public Task<IReadOnlyList<Event>> GetByIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken)
    {
        GetByIdsCallCount++;
        LastGetByIdsIds = eventIds.ToList();
        LastGetByIdsToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<Event>>(Data.Where(e => eventIds.Contains(e.Id)).ToList());
    }

    public Task<EventPage> GetPageByOrganizerIdAsync(Guid organizerId, int skip, int take, CancellationToken cancellationToken)
    {
        var scoped = Data.Where(e => e.OrganizerId == organizerId).ToList();
        var items = scoped
            .OrderBy(e => e.CreatedAtUtc == null)
            .ThenByDescending(e => e.CreatedAtUtc)
            .ThenBy(e => e.Id)
            .Skip(skip)
            .Take(take)
            .ToList();
        LastGetPageToken = cancellationToken;
        GetPageCallCount++;
        return Task.FromResult(new EventPage(items, scoped.Count));
    }

    public Task<EventPage> GetPageWithPosterAsync(int skip, int take, CancellationToken cancellationToken)
    {
        GetPageWithPosterCallCount++;
        LastGetPageWithPosterToken = cancellationToken;
        var withPoster = Data.Where(e => !string.IsNullOrEmpty(e.PosterUrl)).ToList();
        var items = withPoster
            .OrderBy(e => e.CreatedAtUtc == null)
            .ThenByDescending(e => e.CreatedAtUtc)
            .ThenBy(e => e.Id)
            .Skip(skip)
            .Take(take)
            .ToList();
        return Task.FromResult(new EventPage(items, withPoster.Count));
    }

    public int GetPageWithPosterCallCount { get; private set; }
    public CancellationToken? LastGetPageWithPosterToken { get; private set; }

    public int GetPageCallCount { get; private set; }
    public CancellationToken? LastGetPageToken { get; private set; }

    public int GetSeatMapIdsInUseCallCount { get; private set; }
    public CancellationToken? LastGetSeatMapIdsInUseToken { get; private set; }

    public Task<IReadOnlyList<Guid>> GetSeatMapIdsInUseAsync(IReadOnlyList<Guid> seatMapIds, CancellationToken cancellationToken)
    {
        GetSeatMapIdsInUseCallCount++;
        LastGetSeatMapIdsInUseToken = cancellationToken;
        LockCallLog?.Add("SeatMapInUse");
        return Task.FromResult<IReadOnlyList<Guid>>(Data.Select(e => e.SeatMapId).Where(seatMapIds.Contains).Distinct().ToList());
    }

    public bool TryLockBySeatMapIdResult { get; set; } = true;
    public int TryLockBySeatMapIdCallCount { get; private set; }
    public Guid? LastTryLockSeatMapId { get; private set; }
    public CancellationToken? LastTryLockToken { get; private set; }

    public Task<bool> TryLockBySeatMapIdAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        TryLockBySeatMapIdCallCount++;
        LastTryLockSeatMapId = seatMapId;
        LastTryLockToken = cancellationToken;
        return Task.FromResult(TryLockBySeatMapIdResult);
    }

    public void Add(Event @event) => Data.Add(@event);

    // 比照 FakeTicketTypeRepository：Fake 不需要真的模擬鎖定，只回傳實際存在的實體。
    public Task<Event?> GetForUpdateAsync(Guid eventId, CancellationToken cancellationToken)
        => Task.FromResult(GetForUpdateOverride is null ? Data.FirstOrDefault(e => e.Id == eventId) : GetForUpdateOverride(eventId));

    // 鎖定呼叫順序紀錄與延遲掛點：預設不啟用，只供 place-order-core-complexity 的特徵化測試使用。
    public List<string>? LockCallLog { get; set; }
    public TimeSpan? GetForShareDelay { get; set; }
    public CancellationToken? LastGetForShareToken { get; private set; }

    public async Task<Event?> GetForShareAsync(Guid eventId, CancellationToken cancellationToken)
    {
        LockCallLog?.Add("Event");
        LastGetForShareToken = cancellationToken;
        if (GetForShareDelay is { } delay)
        {
            await Task.Delay(delay, cancellationToken);
        }

        return GetForShareOverride is null ? Data.FirstOrDefault(e => e.Id == eventId) : GetForShareOverride(eventId);
    }

    // Event 是 reference type，Data 已持有同一實例，呼叫端對取得的實體所做的修改本來就反映在 Data 中；
    // 這裡不需要另外做任何事（比照 in-memory fake 對「標記為已修改」語意的既定簡化）。
    public List<Event> UpdatedEvents { get; } = new();

    public void Update(Event @event) => UpdatedEvents.Add(@event);
}
