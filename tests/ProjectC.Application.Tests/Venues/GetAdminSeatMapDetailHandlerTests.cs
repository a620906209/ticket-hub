using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Venues.GetAdminSeatMapDetail;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Venues;

public class GetAdminSeatMapDetailHandlerTests
{
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeVenueRepository _venueRepository = new();
    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeOrderRepository _orderRepository = new();

    private Task<Result<AdminSeatMapDetailDto>> HandleAsync(Guid seatMapId, CancellationToken cancellationToken = default)
        => new GetAdminSeatMapDetailHandler(_seatMapRepository, _venueRepository, _eventRepository, _orderRepository)
            .HandleAsync(seatMapId, cancellationToken);

    private SeatMap SeedSeatMap()
    {
        var venue = new Venue(Guid.NewGuid(), "場館甲");
        _venueRepository.Data.Add(venue);
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        seatMap.AddSeat("A", "1", "3");
        seatMap.AddSeat("A", "2");
        seatMap.ReplaceSeats([new SeatDefinition("A", "1", "3"), new SeatDefinition("A", "2", null)]);
        _seatMapRepository.Data.Add(seatMap);
        return seatMap;
    }

    private SeatMap SeedSeatMap(params (string Zone, string Number, string? Row)[] seats)
    {
        var venue = new Venue(Guid.NewGuid(), "場館甲");
        _venueRepository.Data.Add(venue);
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        foreach (var (zone, number, row) in seats)
        {
            seatMap.AddSeat(zone, number, row);
        }

        _seatMapRepository.Data.Add(seatMap);
        return seatMap;
    }

    private void AddOrderedSeats(SeatMap seatMap, params (string Zone, string Number)[] seats)
    {
        foreach (var (zone, number) in seats)
        {
            _orderRepository.SeatIdsWithOrders.Add(seatMap.Seats.Single(s => s.ZoneCode == zone && s.SeatNumber == number).Id);
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task HandleAsync_WhenSeatMapExists_ReturnsVersionUsageAndSeats(bool isUsed)
    {
        var seatMap = SeedSeatMap();
        if (isUsed)
        {
            _eventRepository.Data.Add(new Event(
                Guid.NewGuid(), "演唱會", new DateTime(2030, 1, 1, 0, 0, 0, DateTimeKind.Utc), seatMap.VenueId, seatMap.Id, Guid.NewGuid()));
        }

        var result = await HandleAsync(seatMap.Id);

        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEquivalentTo(new AdminSeatMapDetailDto(
            seatMap.Id, seatMap.VenueId, "場館甲", 1, 2, 1, isUsed, 1,
            seatMap.Seats.Select(s => new AdminSeatDto(s.Id, s.ZoneCode, s.SeatNumber, s.RowLabel, false)).ToList()));
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery()
    {
        var seatMap = SeedSeatMap();
        using var source = new CancellationTokenSource();

        await HandleAsync(seatMap.Id, source.Token);

        _seatMapRepository.LastGetByIdToken.Should().Be(source.Token);
        _seatMapRepository.LastGetOrdinalToken.Should().Be(source.Token);
        _eventRepository.LastGetSeatMapIdsInUseToken.Should().Be(source.Token);
        _orderRepository.LastGetSeatIdsWithOrdersToken.Should().Be(source.Token);
    }

    // SME-QUERY-006
    [Fact]
    public async Task HandleAsync_WhenSomeSeatsHaveOrders_MarksOnlySeatsOfThoseRowsAsLocked()
    {
        var seatMap = SeedSeatMap(("A", "1", "1"), ("A", "2", "1"), ("A", "3", "2"), ("B", "1", "1"), ("A", "4", null), ("A", "5", null));
        AddOrderedSeats(seatMap, ("A", "1"), ("A", "4"));

        var result = await HandleAsync(seatMap.Id);

        result.Value.Seats.Where(s => s.IsRowLocked).Select(s => (s.ZoneCode, s.SeatNumber))
            .Should().BeEquivalentTo(new[] { ("A", "1"), ("A", "2") });
        _orderRepository.LastGetSeatIdsWithOrdersSeatMapId.Should().Be(seatMap.Id);
    }

    // SME-ROW-010
    [Fact]
    public async Task HandleAsync_WhenRowLabelsDifferOnlyInCase_MarksOnlyTheOrderedRowAsLocked()
    {
        var seatMap = SeedSeatMap(("A", "1", "a"), ("A", "2", "A"));
        AddOrderedSeats(seatMap, ("A", "1"));

        var result = await HandleAsync(seatMap.Id);

        result.Value.Seats.Where(s => s.IsRowLocked).Select(s => s.RowLabel).Should().Equal("a");
    }

    [Fact]
    public async Task HandleAsync_WhenSeatMapMissing_ReturnsNotFound()
    {
        SeedSeatMap();

        var result = await HandleAsync(Guid.NewGuid());

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.NotFound);
    }
}
