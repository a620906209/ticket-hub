using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public class EventRepository : IEventRepository
{
    private readonly ApplicationDbContext _dbContext;

    public EventRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // AsNoTracking：次要防護（belt-and-suspenders），比照 TicketTypeRepository.GetByIdsAsync 相同理由——
    // 若交易前的讀取讓這筆 Event 被 identity map 追蹤住，交易內 GetForUpdateAsync 對同一主鍵的查詢會被
    // EF Core identity resolution 擋下、回傳鎖前的舊快照（rate-limiting-queue design.md 決策 4）。
    public Task<Event?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
        => _dbContext.Events.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Event>> GetAllAsync(CancellationToken cancellationToken)
        => await _dbContext.Events.ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Event>> GetByIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken)
    {
        if (eventIds.Count == 0)
            return [];

        return await _dbContext.Events.AsNoTracking().Where(e => eventIds.Contains(e.Id)).ToListAsync(cancellationToken);
    }

    public Task<EventPage> GetPageByOrganizerIdAsync(Guid organizerId, int skip, int take, CancellationToken cancellationToken)
        => ToPageAsync(_dbContext.Events.AsNoTracking().Where(e => e.OrganizerId == organizerId), skip, take, cancellationToken);

    public Task<EventPage> GetPageWithPosterAsync(int skip, int take, CancellationToken cancellationToken)
        => ToPageAsync(_dbContext.Events.AsNoTracking().Where(e => e.PosterUrl != null && e.PosterUrl != ""), skip, take, cancellationToken);

    private static async Task<EventPage> ToPageAsync(IQueryable<Event> scopedEvents, int skip, int take, CancellationToken cancellationToken)
    {
        var totalCount = await scopedEvents.CountAsync(cancellationToken);
        var items = await scopedEvents
            .OrderBy(e => e.CreatedAtUtc == null)
            .ThenByDescending(e => e.CreatedAtUtc)
            .ThenBy(e => e.Id)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        return new EventPage(items, totalCount);
    }

    public async Task<IReadOnlyList<Guid>> GetSeatMapIdsInUseAsync(IReadOnlyList<Guid> seatMapIds, CancellationToken cancellationToken)
        => seatMapIds.Count == 0
            ? []
            : await _dbContext.Events
                .Where(e => seatMapIds.Contains(e.SeatMapId))
                .Select(e => e.SeatMapId)
                .Distinct()
                .ToListAsync(cancellationToken);

    // NO KEY UPDATE 與下單的 FOR SHARE 互斥，但不擋外鍵檢查（例如建立票種）。依 Id 排序取鎖，順序固定。
    public async Task<bool> TryLockBySeatMapIdAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        _dbContext.EnsureActiveTransaction(nameof(TryLockBySeatMapIdAsync));

        try
        {
            await _dbContext.Database
                .SqlQuery<Guid>($"""
                    SELECT "Id" AS "Value" FROM "Events"
                    WHERE "SeatMapId" = {seatMapId}
                    ORDER BY "Id"
                    FOR NO KEY UPDATE NOWAIT
                    """)
                .ToListAsync(cancellationToken);
            return true;
        }
        catch (Exception exception) when (IsLockNotAvailable(exception))
        {
            return false;
        }
    }

    // EF Core 可能把暫時性的資料庫錯誤包在 InvalidOperationException 內，所以沿例外鏈找。
    private static bool IsLockNotAvailable(Exception? exception)
    {
        for (; exception is not null; exception = exception.InnerException)
        {
            if (exception is PostgresException { SqlState: PostgresErrorCodes.LockNotAvailable })
                return true;
        }

        return false;
    }

    public void Add(Event @event) => _dbContext.Events.Add(@event);

    // GetByIdAsync 是 no-tracking，這裡用 DbSet.Update() 明確附加並標記為 Modified，
    // 讓一般欄位更新（例如 SetEventQueueModeHandler）能正常走 SaveChangesAsync（rate-limiting-queue design.md 決策 4）。
    public void Update(Event @event) => _dbContext.Events.Update(@event);

    // 主要防線：MUST 為 no-tracking，理由同上，且是本次「Queue Mode 切換線性化」正確性的充分條件
    // （design.md 決策 4）。EF Core 沒有對應 SELECT ... FOR UPDATE 的 LINQ API，改用 Raw SQL。
    public Task<Event?> GetForUpdateAsync(Guid eventId, CancellationToken cancellationToken)
    {
        _dbContext.EnsureActiveTransaction(nameof(GetForUpdateAsync));

        return _dbContext.Events
            .FromSqlInterpolated($"""
                SELECT * FROM "Events"
                WHERE "Id" = {eventId}
                FOR UPDATE
                """)
            .AsNoTracking()
            .SingleOrDefaultAsync(cancellationToken);
    }

    // no-tracking 與 Raw SQL 的理由同 GetForUpdateAsync；{eventId} 由 EF 轉成 Npgsql 參數，不是字串拼接。
    public Task<Event?> GetForShareAsync(Guid eventId, CancellationToken cancellationToken)
    {
        _dbContext.EnsureActiveTransaction(nameof(GetForShareAsync));

        return _dbContext.Events
            .FromSqlInterpolated($"""
                SELECT * FROM "Events"
                WHERE "Id" = {eventId}
                FOR SHARE
                """)
            .AsNoTracking()
            .SingleOrDefaultAsync(cancellationToken);
    }
}
