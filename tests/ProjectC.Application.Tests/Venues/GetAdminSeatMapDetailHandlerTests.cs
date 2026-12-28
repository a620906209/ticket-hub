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

    private Task<Result<AdminSeatMapDetailDto>> HandleAsync(Guid seatMapId, CancellationToken cancellationToken = default)
        => new GetAdminSeatMapDetailHandler(_seatMapRepository, _venueRepository, _eventRepository)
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
            seatMap.Seats.Select(s => new AdminSeatDto(s.Id, s.ZoneCode, s.SeatNumber, s.RowLabel)).ToList()));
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
