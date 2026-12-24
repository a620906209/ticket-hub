namespace ProjectC.Application.Orders.GetMyOrders;

public sealed record MyOrderSummaryDto(
    Guid Id,
    Guid EventId,
    string EventTitle,
    DateTime EventStartAtUtc,
    int TicketCount,
    decimal TotalAmount,
    string Status,
    DateTime CreatedAtUtc,
    DateTime HeldUntilUtc);
