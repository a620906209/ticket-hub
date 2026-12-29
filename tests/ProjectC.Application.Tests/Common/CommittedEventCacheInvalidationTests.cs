using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Events.SetEventQueueMode;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Tickets.GetTicketTypes;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Common;

/// <summary>
/// 資料一旦提交，快取就必須清除，否則舊資料會一直回給呼叫端直到 TTL 到期；請求取消不能讓這一步被略過。
/// </summary>
public class CommittedEventCacheInvalidationTests
{
    // 以字面值鎖定契約，不引用 GetEventsHandler.CacheKey。
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";

    private readonly FakeVenueRepository _venueRepository = new();
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeEventSeatRepository _eventSeatRepository = new();
    private readonly FakeTicketTypeRepository _ticketTypeRepository = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly FakeQueryCache _queryCache = new();
    private readonly CancellationTokenSource _cancellation = new();
    private readonly Guid _organizerId = Guid.NewGuid();

    [Fact]
    public async Task CreateEvent_WhenCanceledAfterCommit_StillRemovesEventListCache()
    {
        var (venueId, seatMap) = SeedVenueAndSeatMap();
        _unitOfWork.OnCommitted = _cancellation.Cancel;

        var result = await CreateEventAsync(venueId, seatMap.Id);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKeyV4);
    }

    [Fact]
    public async Task CreateEvent_WhenCanceledBeforeCommit_NeitherCommitsNorRemovesCache()
    {
        var (venueId, seatMap) = SeedVenueAndSeatMap();
        _unitOfWork.OnCommitStarting = _cancellation.Cancel;

        var act = () => CreateEventAsync(venueId, seatMap.Id);

        await act.Should().ThrowAsync<OperationCanceledException>();
        _unitOfWork.LastTransaction!.Committed.Should().BeFalse();
        _queryCache.RemoveCalls.Should().BeEmpty();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task SetEventQueueMode_WhenCanceledAfterCommit_StillRemovesEventListCache(bool enabled)
    {
        var @event = SeedEvent();
        var handler = new SetEventQueueModeHandler(
            _eventRepository, _unitOfWork, new SetEventQueueModeRequestValidator(), _queryCache);
        _unitOfWork.OnCommitted = _cancellation.Cancel;

        var result = await handler.HandleAsync(
            @event.Id, _organizerId, new SetEventQueueModeRequest(enabled), _cancellation.Token);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKeyV4);
    }

    [Fact]
    public async Task CreateTicketType_WhenCanceledAfterCommit_StillRemovesBothCaches()
    {
        var @event = SeedEvent();
        var handler = new CreateTicketTypeHandler(
            _eventRepository, _seatMapRepository, _ticketTypeRepository, _unitOfWork, new CreateTicketTypeRequestValidator(), _queryCache);
        _unitOfWork.OnCommitted = _cancellation.Cancel;

        var result = await handler.HandleAsync(
            @event.Id, _organizerId, new CreateTicketTypeRequest("A", 500m), _cancellation.Token);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().BeEquivalentTo(GetTicketTypesHandler.BuildCacheKey(@event.Id), EventListCacheKeyV4);
    }

    private Task<Result<Guid>> CreateEventAsync(Guid venueId, Guid seatMapId)
    {
        var handler = new CreateEventHandler(
            _venueRepository, _seatMapRepository, _eventRepository, _eventSeatRepository, _unitOfWork,
            new CreateEventRequestValidator(), new FakeDateTimeProvider(), _queryCache,
            new FakePosterImageDownloader(), new FakePosterImageRepository(), new PosterImageStorageOptions());
        var request = new CreateEventRequest("Concert", DateTime.UtcNow.AddDays(30), venueId, seatMapId);

        return handler.HandleAsync(Guid.NewGuid(), _organizerId, request, _cancellation.Token);
    }

    private (Guid VenueId, SeatMap SeatMap) SeedVenueAndSeatMap()
    {
        var venue = new Venue(Guid.NewGuid(), "Test Venue");
        _venueRepository.Data.Add(venue);

        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        seatMap.AddSeat("A", "1");
        _seatMapRepository.Data.Add(seatMap);

        return (venue.Id, seatMap);
    }

    private Event SeedEvent()
    {
        var (venueId, seatMap) = SeedVenueAndSeatMap();
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), venueId, seatMap.Id, _organizerId);
        _eventRepository.Data.Add(@event);

        return @event;
    }
}
