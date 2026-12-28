using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Tests.TestSupport;

/// <summary>
/// 包住真正的 <see cref="IEventRepository"/>，讓測試能在「已取得 FOR UPDATE 列鎖、尚未 commit」這個確定的時間點
/// 注入取消或例外，不依賴計時（purchase-queue-organizer-scoping tasks.md 4.15b／4.15c）。
/// </summary>
public sealed class InterceptingEventRepository : IEventRepository
{
    public Task<IReadOnlyList<Guid>> GetSeatMapIdsInUseAsync(IReadOnlyList<Guid> seatMapIds, CancellationToken cancellationToken)
        => _inner.GetSeatMapIdsInUseAsync(seatMapIds, cancellationToken);

    private readonly IEventRepository _inner;

    /// <summary>取座位圖的活動鎖之前執行，用來讓另一個交易恰好在此時提交（seat-map-row-correction SME-CONCURRENCY-006）。</summary>
    public Func<Task>? BeforeTryLockAsync { get; init; }

    public async Task<bool> TryLockBySeatMapIdAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        if (BeforeTryLockAsync is not null)
        {
            await BeforeTryLockAsync();
        }

        return await _inner.TryLockBySeatMapIdAsync(seatMapId, cancellationToken);
    }

    public InterceptingEventRepository(IEventRepository inner)
    {
        _inner = inner;
    }

    public Action? AfterGetForUpdate { get; init; }

    /// <summary>非同步版本：持有列鎖期間等待測試放行，不必阻塞執行緒（order-placement-p95-optimization TP-ORDER-023）。</summary>
    public Func<Task>? AfterGetForUpdateAsync { get; init; }

    public Action? OnUpdate { get; init; }

    public Task<Event?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
        => _inner.GetByIdAsync(id, cancellationToken);

    public Task<IReadOnlyList<Event>> GetAllAsync(CancellationToken cancellationToken)
        => _inner.GetAllAsync(cancellationToken);

    public Task<EventPage> GetPageByOrganizerIdAsync(Guid organizerId, int skip, int take, CancellationToken cancellationToken)
        => _inner.GetPageByOrganizerIdAsync(organizerId, skip, take, cancellationToken);

    public Task<EventPage> GetPageWithPosterAsync(int skip, int take, CancellationToken cancellationToken)
        => _inner.GetPageWithPosterAsync(skip, take, cancellationToken);

    public Task<IReadOnlyList<Event>> GetByIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken)
        => _inner.GetByIdsAsync(eventIds, cancellationToken);

    public void Add(Event @event) => _inner.Add(@event);

    public void Update(Event @event)
    {
        OnUpdate?.Invoke();
        _inner.Update(@event);
    }

    public async Task<Event?> GetForUpdateAsync(Guid eventId, CancellationToken cancellationToken)
    {
        var @event = await _inner.GetForUpdateAsync(eventId, cancellationToken);
        AfterGetForUpdate?.Invoke();
        if (AfterGetForUpdateAsync is not null)
        {
            await AfterGetForUpdateAsync();
        }

        return @event;
    }

    /// <summary>持有共享鎖期間等待測試放行（order-placement-p95-phase2 TP-ORDER-034～036）。</summary>
    public Func<Task>? AfterGetForShareAsync { get; init; }

    public async Task<Event?> GetForShareAsync(Guid eventId, CancellationToken cancellationToken)
    {
        var @event = await _inner.GetForShareAsync(eventId, cancellationToken);
        if (AfterGetForShareAsync is not null)
        {
            await AfterGetForShareAsync();
        }

        return @event;
    }
}
