using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Tickets.GetTicketTypes;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Tickets.CreateTicketType;

public class CreateTicketTypeHandlerTests
{
    // 以字面值鎖定契約，不引用 GetEventsHandler.CacheKey。
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";

    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeTicketTypeRepository _ticketTypeRepository = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly FakeQueryCache _queryCache = new();
    private readonly CreateTicketTypeHandler _handler;
    private static readonly Guid OrganizerId = Guid.NewGuid();

    public CreateTicketTypeHandlerTests()
    {
        _handler = new CreateTicketTypeHandler(
            _eventRepository, _seatMapRepository, _ticketTypeRepository, _unitOfWork, new CreateTicketTypeRequestValidator(), _queryCache);
    }

    private Guid SeedEventWithZone(string zoneCode, Guid? organizerId = null)
    {
        var venueId = Guid.NewGuid();
        var seatMap = new SeatMap(Guid.NewGuid(), venueId);
        seatMap.AddSeat(zoneCode, "1");
        _seatMapRepository.Data.Add(seatMap);

        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(30), venueId, seatMap.Id, organizerId ?? OrganizerId);
        _eventRepository.Data.Add(@event);

        return @event.Id;
    }

    [Fact]
    public async Task HandleAsync_WithExistingZoneAndValidPrice_CreatesTicketType()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 500m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        _ticketTypeRepository.Data.Should().ContainSingle(t => t.Id == result.Value && t.Price == 500m);
    }

    [Fact]
    public async Task HandleAsync_WithZeroPrice_ReturnsValidationError()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 0m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WithZoneNotInSeatMap_ReturnsValidationError()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("B", 500m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WithNonExistentEvent_ReturnsNotFound()
    {
        var request = new CreateTicketTypeRequest("A", 500m);

        var result = await _handler.HandleAsync(Guid.NewGuid(), OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.NotFound);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    // [EVT-TICKET-004] 活動屬於其他 Organizer 時視同不存在，避免 IDOR，不得回傳 403。
    [Fact]
    public async Task HandleAsync_WithEventBelongingToAnotherOrganizer_ReturnsNotFoundAndDoesNotCreateTicketType()
    {
        var otherOrganizerId = Guid.NewGuid();
        var eventId = SeedEventWithZone("A", organizerId: otherOrganizerId);
        var request = new CreateTicketTypeRequest("A", 500m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.NotFound);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WithRequiresSeatFalseAndPositiveQuantity_CreatesCountBasedTicketType()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("站票", 500m, RequiresSeat: false, AvailableQuantity: 100);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        var ticketType = _ticketTypeRepository.Data.Single(t => t.Id == result.Value);
        ticketType.RequiresSeat.Should().BeFalse();
        ticketType.AvailableQuantity.Should().Be(100);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task HandleAsync_WithRequiresSeatFalseAndInvalidQuantity_ReturnsValidationError(int? quantity)
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("站票", 500m, RequiresSeat: false, AvailableQuantity: quantity);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WithRequiresSeatTrueAndAvailableQuantityProvided_ReturnsValidationError()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 500m, RequiresSeat: true, AvailableQuantity: 10);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        _ticketTypeRepository.Data.Should().BeEmpty();
    }

    // query-caching tasks.md 5.1：交易提交成功後才呼叫該活動票種列表快取的失效。
    [Fact]
    public async Task HandleAsync_WithExistingZoneAndValidPrice_InvalidatesTicketTypesCacheForThatEvent()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 500m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().ContainSingle(key => key == GetTicketTypesHandler.BuildCacheKey(eventId));
    }

    [Fact]
    public async Task HandleAsync_WithZeroPrice_DoesNotInvalidateTicketTypesCache()
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 0m);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        _queryCache.RemoveCalls.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenValidationFails_ReturnsFieldErrors()
    {
        var eventId = SeedEventWithZone("A");

        var result = await _handler.HandleAsync(eventId, OrganizerId, new CreateTicketTypeRequest("A", 0m), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().NotBeNullOrEmpty();
    }

    // QC-EVT-INV-003：票價區間在活動列表快取內，只清票種快取會讓買家列表仍顯示「票價尚未公布」。
    [Theory]
    [InlineData(true, null)]
    [InlineData(false, 10)]
    public async Task HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache(bool requiresSeat, int? availableQuantity)
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest("A", 500m, RequiresSeat: requiresSeat, AvailableQuantity: availableQuantity);

        var result = await _handler.HandleAsync(eventId, OrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().BeEquivalentTo([GetTicketTypesHandler.BuildCacheKey(eventId), EventListCacheKeyV4]);
    }

    public enum Rejection { InvalidPrice, UnknownZone, OtherOrganizer }

    // QC-EVT-INV-004
    [Theory]
    [InlineData(Rejection.InvalidPrice)]
    [InlineData(Rejection.UnknownZone)]
    [InlineData(Rejection.OtherOrganizer)]
    public async Task HandleAsync_WhenRejected_KeepsEventListCache(Rejection rejection)
    {
        var eventId = SeedEventWithZone("A");
        var request = new CreateTicketTypeRequest(rejection == Rejection.UnknownZone ? "B" : "A", rejection == Rejection.InvalidPrice ? 0m : 500m);
        var callerOrganizerId = rejection == Rejection.OtherOrganizer ? Guid.NewGuid() : OrganizerId;

        var result = await _handler.HandleAsync(eventId, callerOrganizerId, request, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        _queryCache.RemoveCalls.Should().BeEmpty();
    }
}
