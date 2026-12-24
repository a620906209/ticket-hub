namespace ProjectC.Domain.Tickets;

/// <summary>一場活動所有票種的最低與最高票價。</summary>
public sealed record TicketPriceRange(Guid EventId, decimal MinPrice, decimal MaxPrice);
