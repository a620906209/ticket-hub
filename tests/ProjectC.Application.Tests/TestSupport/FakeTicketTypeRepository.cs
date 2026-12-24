using ProjectC.Domain.Tickets;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakeTicketTypeRepository : ITicketTypeRepository
{
    public List<TicketType> Data { get; } = new();

    // 供「票種只批次查詢一次」與「被擋下的請求不得查詢票種」的斷言使用（place-order-request-limits 3.1）。
    public int GetByIdsCallCount { get; private set; }

    public Task<IReadOnlyList<TicketType>> GetByIdsAsync(IReadOnlyList<Guid> ticketTypeIds, CancellationToken cancellationToken)
    {
        GetByIdsCallCount++;
        return Task.FromResult<IReadOnlyList<TicketType>>(Data.Where(t => ticketTypeIds.Contains(t.Id)).ToList());
    }

    public int GetByEventIdCallCount { get; private set; }
    public CancellationToken? LastGetByEventIdToken { get; private set; }

    public Task<IReadOnlyList<TicketType>> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
    {
        GetByEventIdCallCount++;
        LastGetByEventIdToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<TicketType>>(Data.Where(t => t.EventId == eventId).ToList());
    }

    public int GetPriceRangesCallCount { get; private set; }
    public IReadOnlyList<Guid>? LastGetPriceRangesEventIds { get; private set; }
    public CancellationToken? LastGetPriceRangesToken { get; private set; }

    public Task<IReadOnlyList<TicketPriceRange>> GetPriceRangesByEventIdsAsync(IReadOnlyList<Guid> eventIds, CancellationToken cancellationToken)
    {
        GetPriceRangesCallCount++;
        LastGetPriceRangesEventIds = eventIds;
        LastGetPriceRangesToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<TicketPriceRange>>(Data
            .Where(t => eventIds.Contains(t.EventId))
            .GroupBy(t => t.EventId)
            .Select(g => new TicketPriceRange(g.Key, g.Min(t => t.Price), g.Max(t => t.Price)))
            .ToList());
    }

    public void Add(TicketType ticketType) => Data.Add(ticketType);

    // 比照真正的 GetForUpdateAsync 契約：不驗證交易、找不到的不補，只回傳實際存在的實體
    // （見 ITicketTypeRepository.cs 的說明；Fake 不需要真的模擬鎖定，OrderService 的測試只關心數量比對邏輯）。
    // 供「被擋下的請求不得鎖定任何庫存」的斷言使用（real-name-verification TP-RN-ORDER-001／007～009）。
    public int GetForUpdateCallCount { get; private set; }

    public List<string>? LockCallLog { get; set; }
    public CancellationToken? LastGetForUpdateToken { get; private set; }

    public Task<IReadOnlyList<TicketType>> GetForUpdateAsync(IReadOnlyList<Guid> ticketTypeIds, CancellationToken cancellationToken)
    {
        GetForUpdateCallCount++;
        LockCallLog?.Add("TicketType");
        LastGetForUpdateToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<TicketType>>(Data.Where(t => ticketTypeIds.Contains(t.Id)).ToList());
    }
}
