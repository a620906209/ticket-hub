using FluentAssertions;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.UpdateSeatMapRows;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Venues;

public class UpdateSeatMapRowsHandlerTests
{
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeOrderRepository _orderRepository = new();
    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly FakeDateTimeProvider _dateTimeProvider = new();
    private readonly CapturingLogger<UpdateSeatMapRowsHandler> _logger = new();
    private readonly SeatMap _seatMap = new(Guid.NewGuid(), Guid.NewGuid());
    private readonly Guid _operatorId = Guid.NewGuid();
    private readonly Guid _emptySeatId;
    private readonly Guid _otherEmptySeatId;
    private readonly Guid _filledSeatId;

    public UpdateSeatMapRowsHandlerTests()
    {
        _seatMap.AddSeat("A", "1");
        _seatMap.AddSeat("A", "2");
        _seatMap.AddSeat("A", "3", "9");
        _seatMapRepository.Data.Add(_seatMap);
        _emptySeatId = SeatId("1");
        _otherEmptySeatId = SeatId("2");
        _filledSeatId = SeatId("3");
    }

    private Guid SeatId(string seatNumber) => _seatMap.Seats.Single(s => s.SeatNumber == seatNumber).Id;

    private Task<Result> HandleAsync(UpdateSeatMapRowsRequest request, Guid? seatMapId = null, CancellationToken cancellationToken = default)
        => new UpdateSeatMapRowsHandler(_seatMapRepository, _orderRepository, _eventRepository, _unitOfWork, _dateTimeProvider, new UpdateSeatMapRowsRequestValidator(), _logger)
            .HandleAsync(seatMapId ?? _seatMap.Id, _operatorId, request, cancellationToken);

    private static UpdateSeatMapRowsRequest Request(int? version, params SeatRowRequest[] seats) => new(version, seats);

    private void AssertRejected(Result result, ErrorType type)
    {
        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(type);
        _seatMap.Seats.OrderBy(s => s.SeatNumber).Select(s => s.RowLabel).Should().Equal(null, null, "9");
        _seatMap.Version.Should().Be(0);
        _unitOfWork.LastTransaction?.Committed.Should().NotBe(true);
        _seatMapRepository.AddedRowChanges.Should().BeEmpty();
        _logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenSeatsHaveNoRow_FillsRowsAndCommits()
    {
        var result = await HandleAsync(Request(0, new(_emptySeatId, "1"), new(_otherEmptySeatId, "2")));

        result.IsSuccess.Should().BeTrue();
        _seatMap.Seats.OrderBy(s => s.SeatNumber).Select(s => s.RowLabel).Should().Equal("1", "2", "9");
        _seatMap.Version.Should().Be(1);
        _unitOfWork.LastTransaction!.Committed.Should().BeTrue();
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_LocksBeforeLoadingAndPassesCancellationToken()
    {
        using var source = new CancellationTokenSource();

        await HandleAsync(Request(0, new SeatRowRequest(_emptySeatId, "1")), cancellationToken: source.Token);

        _seatMapRepository.CallLog.Should().Equal("LockForUpdate", "Load");
        _seatMapRepository.LastGetVersionToken.Should().Be(source.Token);
        _seatMapRepository.LastGetByIdToken.Should().Be(source.Token);
    }

    [Fact]
    public async Task HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging()
    {
        using var source = new CancellationTokenSource();
        _unitOfWork.OnCommitStarting = source.Cancel;

        var act = () => HandleAsync(Request(0, new SeatRowRequest(_emptySeatId, "1")), cancellationToken: source.Token);

        await act.Should().ThrowAsync<OperationCanceledException>();
        _logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount()
    {
        await HandleAsync(Request(0, new(_emptySeatId, "1"), new(_otherEmptySeatId, "1")));

        var entry = _logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Information);
        entry.Properties["SeatMapId"].Should().Be(_seatMap.Id);
        entry.Properties["OperatorMemberId"].Should().Be(_operatorId);
        entry.Properties["Operation"].Should().Be("UpdateRows");
        entry.Properties["SeatCount"].Should().Be(2);
    }

    public static TheoryData<string, UpdateSeatMapRowsRequest, string> InvalidRequests
    {
        get
        {
            var seatId = Guid.NewGuid();
            return new()
            {
                { "空清單", Request(0), "Seats" },
                { "缺少清單", new UpdateSeatMapRowsRequest(0, null), "Seats" },
                { "缺少版本", Request(null, new SeatRowRequest(seatId, "1")), "Version" },
                { "null 元素", Request(0, [null!]), "Seats[0]" },
                { "缺少座位 Id", Request(0, new SeatRowRequest(null, "1")), "Seats[0].SeatId" },
                { "排為 null", Request(0, new SeatRowRequest(seatId, null)), "Seats[0].RowLabel" },
                { "排為空字串", Request(0, new SeatRowRequest(seatId, "")), "Seats[0].RowLabel" },
                { "排只有空白", Request(0, new SeatRowRequest(seatId, " ")), "Seats[0].RowLabel" },
                { "排 11 字", Request(0, new SeatRowRequest(seatId, new string('1', 11))), "Seats[0].RowLabel" },
                { "排含空字元", Request(0, new SeatRowRequest(seatId, "1\0")), "Seats[0].RowLabel" },
                { "同一座位兩次", Request(0, new(seatId, "1"), new(seatId, "2")), "Seats" },
            };
        }
    }

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public async Task HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(string reason, UpdateSeatMapRowsRequest request, string field)
    {
        var result = await HandleAsync(request, seatMapId: Guid.NewGuid());

        AssertRejected(result, ErrorType.Validation);
        result.Error!.FieldErrors.Should().ContainKey(field, reason);
        _unitOfWork.BeginTransactionCallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_WhenOverSeatLimit_ReturnsSingleError()
    {
        var seats = Enumerable.Repeat(new SeatRowRequest(null, ""), SeatMapLimits.MaxSeats + 1).ToArray();

        var result = await HandleAsync(Request(0, seats));

        AssertRejected(result, ErrorType.Validation);
        result.Error!.FieldErrors.Should().ContainSingle().Which.Value.Should().ContainSingle();
    }

    [Fact]
    public async Task HandleAsync_WhenSeatMapMissing_ReturnsNotFound()
    {
        var result = await HandleAsync(Request(5, new SeatRowRequest(_emptySeatId, "1")), seatMapId: Guid.NewGuid());

        AssertRejected(result, ErrorType.NotFound);
    }

    [Fact]
    public async Task HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeSeatChecks()
    {
        var result = await HandleAsync(Request(1, new SeatRowRequest(Guid.NewGuid(), "1")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be("座位圖已被修改，請重新載入。");
    }

    // SME-ROW-002：任一席的排鎖住時整批不變。
    [Fact]
    public async Task HandleAsync_WhenAnySeatRowHasOrder_ReturnsConflictNamingRowAndChangesNothing()
    {
        _orderRepository.SeatIdsWithOrders.Add(_filledSeatId);

        var result = await HandleAsync(Request(0, new(_emptySeatId, "1"), new(_filledSeatId, "1")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be("A 區第 9 排已有訂單，不能修改。");
    }

    [Fact]
    public async Task HandleAsync_WhenSeatHasRowWithoutOrder_ChangesRowAndRecordsIt()
    {
        var result = await HandleAsync(Request(0, new SeatRowRequest(_filledSeatId, "1")));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
        SeatRow("3").Should().Be("1");
        _seatMap.Version.Should().Be(1);
        _unitOfWork.LastTransaction!.Committed.Should().BeTrue();
        _seatMapRepository.AddedRowChanges.Should().ContainSingle().Which.Should().BeEquivalentTo(new
        {
            SeatMapId = _seatMap.Id,
            SeatMapVersion = 1,
            ZoneCode = "A",
            PreviousRowLabel = "9",
            NewRowLabel = "1",
            SeatNumbers = new[] { "3" },
            ChangedByMemberId = _operatorId,
            ChangedAtUtc = _dateTimeProvider.UtcNow,
        });
    }

    [Fact]
    public async Task HandleAsync_WhenAnotherSeatOfTheRowHasOrder_ReturnsConflict()
    {
        _seatMap.AddSeat("A", "4", "9");
        _orderRepository.SeatIdsWithOrders.Add(SeatId("4"));

        var result = await HandleAsync(Request(0, new SeatRowRequest(_filledSeatId, "1")));

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        SeatRow("3").Should().Be("9");
    }

    // SME-ROW-009：送出與目前相同的排同樣受鎖定限制。
    [Fact]
    public async Task HandleAsync_WhenSendingCurrentRowOfLockedRow_ReturnsConflict()
    {
        _orderRepository.SeatIdsWithOrders.Add(_filledSeatId);

        var result = await HandleAsync(Request(0, new SeatRowRequest(_filledSeatId, "9")));

        AssertRejected(result, ErrorType.Conflict);
    }

    [Fact]
    public async Task HandleAsync_WhenSeatWithoutRowHasOrder_FillsIt()
    {
        _orderRepository.SeatIdsWithOrders.Add(_emptySeatId);

        var result = await HandleAsync(Request(0, new SeatRowRequest(_emptySeatId, "1")));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
    }

    // SME-ROW-006、010：以分區＋排（區分大小寫）識別一排。
    [Theory]
    [InlineData("B", "r")]
    [InlineData("A", "R")]
    public async Task HandleAsync_WhenOnlyOtherZoneOrOtherCaseRowHasOrder_ChangesRow(string lockedZone, string lockedRow)
    {
        _seatMap.AddSeat("A", "4", "r");
        _seatMap.AddSeat(lockedZone, "5", lockedRow);
        _orderRepository.SeatIdsWithOrders.Add(SeatId("5"));

        var result = await HandleAsync(Request(0, new SeatRowRequest(SeatId("4"), "1")));

        result.IsSuccess.Should().BeTrue(result.Error?.Message);
        SeatRow("4").Should().Be("1");
    }

    [Fact]
    public async Task HandleAsync_WhenChangingExistingRow_QueriesOrdersOfSeatMapWithCancellationToken()
    {
        using var source = new CancellationTokenSource();

        await HandleAsync(Request(0, new SeatRowRequest(_filledSeatId, "1")), cancellationToken: source.Token);

        _orderRepository.LastGetSeatIdsWithOrdersSeatMapId.Should().Be(_seatMap.Id);
        _orderRepository.LastGetSeatIdsWithOrdersToken.Should().Be(source.Token);
    }

    [Fact]
    public async Task HandleAsync_WhenOnlyFillingEmptyRows_DoesNotLockEventsOrQueryOrders()
    {
        await HandleAsync(Request(0, new SeatRowRequest(_emptySeatId, "1")));

        _eventRepository.TryLockBySeatMapIdCallCount.Should().Be(0);
        _orderRepository.GetSeatIdsWithOrdersCallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_WhenChangingExistingRow_LocksEventsOfSeatMapWithCancellationToken()
    {
        using var source = new CancellationTokenSource();

        await HandleAsync(Request(0, new SeatRowRequest(_filledSeatId, "1")), cancellationToken: source.Token);

        _eventRepository.LastTryLockSeatMapId.Should().Be(_seatMap.Id);
        _eventRepository.LastTryLockToken.Should().Be(source.Token);
    }

    [Fact]
    public async Task HandleAsync_WhenEventsCannotBeLocked_ReturnsBusyConflictWithoutQueryingOrders()
    {
        _eventRepository.TryLockBySeatMapIdResult = false;

        var result = await HandleAsync(Request(0, new(_emptySeatId, "1"), new(_filledSeatId, "1")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be("目前有其他操作進行中，請稍後再試。");
        _orderRepository.GetSeatIdsWithOrdersCallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_WhenSeatNotInSeatMapAndAnotherRowIsLocked_ReturnsNotFound()
    {
        _orderRepository.SeatIdsWithOrders.Add(_filledSeatId);

        var result = await HandleAsync(Request(0, new(_filledSeatId, "1"), new(_emptySeatId, "1"), new(Guid.NewGuid(), "1")));

        AssertRejected(result, ErrorType.NotFound);
        _eventRepository.TryLockBySeatMapIdCallCount.Should().Be(0);
        _orderRepository.GetSeatIdsWithOrdersCallCount.Should().Be(0);
    }

    private string? SeatRow(string seatNumber) => _seatMap.Seats.Single(s => s.SeatNumber == seatNumber).RowLabel;
}
