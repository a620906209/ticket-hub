using Microsoft.EntityFrameworkCore;
using ProjectC.Domain.Tickets;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public class TicketTypeRepository : ITicketTypeRepository
{
    private readonly ApplicationDbContext _dbContext;

    public TicketTypeRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // AsNoTracking：這是 OrderService.PlaceOrderAsync 交易前存在性檢查的唯一呼叫端，若改成 tracking，
    // 交易內 GetForUpdateAsync 對同一主鍵的查詢會被 EF Core identity resolution 擋下、回傳鎖前的舊快照
    // （design.md 決策 3）。
    public async Task<IReadOnlyList<TicketType>> GetByIdsAsync(IReadOnlyList<Guid> ticketTypeIds, CancellationToken cancellationToken)
    {
        if (ticketTypeIds.Count == 0)
            return [];

        return await _dbContext.TicketTypes.AsNoTracking().Where(t => ticketTypeIds.Contains(t.Id)).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<TicketType>> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
        => await _dbContext.TicketTypes.Where(t => t.EventId == eventId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<TicketPriceRange>> GetPriceRangesByEventIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken)
        => eventIds.Count == 0
            ? []
            : await _dbContext.TicketTypes
                .Where(t => eventIds.Contains(t.EventId))
                .GroupBy(t => t.EventId)
                .Select(g => new TicketPriceRange(g.Key, g.Min(t => t.Price), g.Max(t => t.Price)))
                .ToListAsync(cancellationToken);

    public void Add(TicketType ticketType) => _dbContext.TicketTypes.Add(ticketType);

    public async Task<IReadOnlyList<TicketType>> GetForUpdateAsync(IReadOnlyList<Guid> ticketTypeIds, CancellationToken cancellationToken)
    {
        if (ticketTypeIds.Count == 0)
            throw new ArgumentException("At least one ticket type id must be provided.", nameof(ticketTypeIds));

        _dbContext.EnsureActiveTransaction(nameof(GetForUpdateAsync));

        // 去重是這個方法自己的責任，不信任呼叫端一定會先去重。
        var distinctIds = ticketTypeIds.Distinct().ToArray();

        // EF Core 沒有對應 SELECT ... FOR UPDATE 的 LINQ API，這裡改用 Raw SQL（CLAUDE.md 允許的例外情況）。
        // 一次查詢鎖定所有列，不逐筆迴圈；鎖定順序由資料庫的 ORDER BY 保證，不靠 .NET 端排序，
        // 確保所有交易走同一條鎖定順序、避免死鎖——一筆訂單可能同時涉及多個不同的計數票種（design.md 決策 3）。
        return await _dbContext.TicketTypes
            .FromSqlInterpolated($"""
                SELECT * FROM "TicketTypes"
                WHERE "Id" = ANY({distinctIds})
                ORDER BY "Id"
                FOR UPDATE
                """)
            .ToListAsync(cancellationToken);
    }
}
