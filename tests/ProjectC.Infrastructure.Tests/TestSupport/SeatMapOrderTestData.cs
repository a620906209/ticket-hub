using Microsoft.EntityFrameworkCore;
using ProjectC.Application.Orders.PlaceOrder;
using ProjectC.Application.Venues.UpdateSeatMapRows;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Orders;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Tests.TestSupport;

/// <summary>一張指定內容的座位圖、使用它的多個活動，以及直接寫入資料庫的訂單。</summary>
public sealed class SeatMapOrderTestData
{
    private readonly PostgresFixture _fixture;
    private readonly IReadOnlyDictionary<(string Zone, string Number), Guid> _seatIds;
    private readonly List<(Guid EventId, Guid TicketTypeId)> _events = [];

    private SeatMapOrderTestData(PostgresFixture fixture, Guid seatMapId, Guid operatorId, IReadOnlyDictionary<(string, string), Guid> seatIds)
    {
        _fixture = fixture;
        _seatIds = seatIds;
        SeatMapId = seatMapId;
        OperatorId = operatorId;
    }

    public Guid SeatMapId { get; }

    /// <summary>真實存在的會員：修改紀錄以外鍵指向操作者。</summary>
    public Guid OperatorId { get; }

    public IReadOnlyList<Guid> EventIds => _events.Select(e => e.EventId).ToList();

    public static async Task<SeatMapOrderTestData> SeedAsync(
        PostgresFixture fixture, int eventCount, params (string Zone, string Number, string? Row)[] seats)
    {
        await using var dbContext = fixture.CreateDbContext();
        var venue = new Venue(Guid.NewGuid(), "Row Update Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        foreach (var (zone, number, row) in seats)
        {
            seatMap.AddSeat(zone, number, row);
        }

        var operatorMember = Member.Register($"row-operator-{Guid.NewGuid():N}@example.com", "Row Operator", "hash");
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        dbContext.Members.Add(operatorMember);
        await dbContext.SaveChangesAsync();

        var data = new SeatMapOrderTestData(
            fixture, seatMap.Id, operatorMember.Id, seatMap.Seats.ToDictionary(s => (s.ZoneCode, s.SeatNumber), s => s.Id));
        for (var i = 0; i < eventCount; i++)
        {
            var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
            var @event = new Event(Guid.NewGuid(), "Row Update Event", DateTime.UtcNow.AddDays(30), venue.Id, seatMap.Id, organizerId);
            var ticketType = @event.CreateTicketType(seats[0].Zone, 500m, seatMap);
            dbContext.Events.Add(@event);
            dbContext.EventSeats.AddRange(@event.CreateEventSeats(seatMap));
            dbContext.TicketTypes.Add(ticketType);
            await dbContext.SaveChangesAsync();
            data._events.Add((@event.Id, ticketType.Id));
        }

        return data;
    }

    public Guid SeatId(string zone, string number) => _seatIds[(zone, number)];

    public SeatRowRequest Row(string zone, string number, string rowLabel) => new(SeatId(zone, number), rowLabel);

    /// <summary>經由 <c>OrderService</c> 下單用的請求。</summary>
    public async Task<PlaceOrderRequest> SeatOrderRequestAsync(int eventIndex, string zone, string number)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var (eventId, ticketTypeId) = _events[eventIndex];
        var seatId = SeatId(zone, number);
        var eventSeatId = await dbContext.EventSeats.Where(s => s.EventId == eventId && s.SeatId == seatId).Select(s => s.Id).SingleAsync();
        return new PlaceOrderRequest([new PlaceOrderSelectionRequest(eventSeatId, ticketTypeId)]);
    }

    public async Task EnableQueueModeAsync(int eventIndex)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var eventId = _events[eventIndex].EventId;
        var @event = await dbContext.Events.SingleAsync(e => e.Id == eventId);
        @event.EnableQueueMode();
        await dbContext.SaveChangesAsync();
    }

    public async Task PlaceOrderAsync(int eventIndex, string zone, string number, OrderStatus status)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var (eventId, ticketTypeId) = _events[eventIndex];
        var seatId = SeatId(zone, number);
        var eventSeatId = await dbContext.EventSeats.Where(s => s.EventId == eventId && s.SeatId == seatId).Select(s => s.Id).SingleAsync();
        var order = new Order(
            Guid.NewGuid(), eventId, OperatorId, DateTime.UtcNow, DateTime.UtcNow.AddMinutes(10),
            [new OrderItem(Guid.NewGuid(), ticketTypeId, eventSeatId, 1, 500m)]);
        if (status == OrderStatus.Paid)
        {
            order.Confirm();
        }
        else if (status == OrderStatus.Cancelled)
        {
            order.Cancel();
        }

        dbContext.Orders.Add(order);
        await dbContext.SaveChangesAsync();
    }

    public async Task<int> ReadVersionAsync()
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await dbContext.SeatMaps.Where(m => m.Id == SeatMapId).Select(m => m.Version).SingleAsync();
    }

    public async Task SetVersionAsync(int version)
    {
        await using var dbContext = _fixture.CreateDbContext();
        await dbContext.SeatMaps.Where(m => m.Id == SeatMapId)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.Version, version));
    }

    public async Task<List<(string Zone, string Number, string? Row)>> ReadRowsAsync()
    {
        await using var dbContext = _fixture.CreateDbContext();
        var seats = await dbContext.Seats.AsNoTracking().Where(s => s.SeatMapId == SeatMapId).ToListAsync();
        return seats
            .OrderBy(s => s.ZoneCode, StringComparer.Ordinal).ThenBy(s => s.SeatNumber, StringComparer.Ordinal)
            .Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))
            .ToList();
    }

    public async Task<List<SeatMapRowChange>> ReadChangesAsync()
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await dbContext.SeatMapRowChanges.AsNoTracking().Where(c => c.SeatMapId == SeatMapId).ToListAsync();
    }
}
