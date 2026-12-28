using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Venues.GetAdminSeatMaps;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Venues;

public class GetAdminSeatMapsHandlerTests
{
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeEventRepository _eventRepository = new();

    private Task<Result<PagedResultDto<AdminSeatMapSummaryDto>>> HandleAsync(
        int page = 1, int pageSize = 20, CancellationToken cancellationToken = default)
        => new GetAdminSeatMapsHandler(_seatMapRepository, _eventRepository, new PageRequestValidator())
            .HandleAsync(new PageRequest(page, pageSize), cancellationToken);

    [Fact]
    public async Task HandleAsync_WhenPageHasSeatMaps_MapsEveryFieldAndMarksUsedOnes()
    {
        var venueId = Guid.NewGuid();
        var used = new SeatMapOverview(Guid.NewGuid(), venueId, "場館甲", 1, 3, 2);
        var unused = new SeatMapOverview(Guid.NewGuid(), venueId, "場館甲", 2, 5, 0);
        _seatMapRepository.Page = new SeatMapPage([used, unused], 7);
        _eventRepository.Data.Add(new Event(
            Guid.NewGuid(), "已結束", new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc), venueId, used.Id, Guid.NewGuid()));

        var result = await HandleAsync(page: 3, pageSize: 2);

        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEquivalentTo(new PagedResultDto<AdminSeatMapSummaryDto>(
            [
                new(used.Id, venueId, "場館甲", 1, 3, 2, true),
                new(unused.Id, venueId, "場館甲", 2, 5, 0, false),
            ],
            3, 2, 7), options => options.WithStrictOrdering());
        _seatMapRepository.LastGetPageRange.Should().Be((4, 2));
        // 使用狀態整頁批次查一次，不隨筆數增加。
        _eventRepository.GetSeatMapIdsInUseCallCount.Should().Be(1);
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery()
    {
        using var source = new CancellationTokenSource();

        await HandleAsync(cancellationToken: source.Token);

        _seatMapRepository.LastGetPageToken.Should().Be(source.Token);
        _eventRepository.LastGetSeatMapIdsInUseToken.Should().Be(source.Token);
    }

    [Theory]
    [InlineData(0, 20, "Page")]
    [InlineData(10001, 20, "Page")]
    [InlineData(1, 0, "PageSize")]
    [InlineData(1, 101, "PageSize")]
    public async Task HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(int page, int pageSize, string field)
    {
        var result = await HandleAsync(page, pageSize);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().ContainKey(field);
        _seatMapRepository.LastGetPageRange.Should().BeNull();
    }
}
