using FluentAssertions;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.ReplaceSeatMapSeats;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Venues;

public class ReplaceSeatMapSeatsHandlerTests
{
    private const string VersionMessage = "座位圖已被修改，請重新載入。";
    private const string InUseMessage = "座位圖已有活動使用，只能補上空白的排，或另建新座位圖。";
    private const string DuplicateMessage = "座位清單中有重複的分區代碼與座位編號。";

    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly CapturingLogger<ReplaceSeatMapSeatsHandler> _logger = new();
    private readonly SeatMap _seatMap = new(Guid.NewGuid(), Guid.NewGuid());
    private readonly Guid _operatorId = Guid.NewGuid();

    public ReplaceSeatMapSeatsHandlerTests()
    {
        _seatMap.AddSeat("A", "1");
        _seatMap.AddSeat("A", "2");
        _seatMapRepository.Data.Add(_seatMap);
        _eventRepository.LockCallLog = _seatMapRepository.CallLog;
    }

    private Task<Result> HandleAsync(ReplaceSeatMapSeatsRequest request, Guid? seatMapId = null, CancellationToken cancellationToken = default)
        => new ReplaceSeatMapSeatsHandler(
                _seatMapRepository, _eventRepository, _unitOfWork, new ReplaceSeatMapSeatsRequestValidator(), _logger)
            .HandleAsync(seatMapId ?? _seatMap.Id, _operatorId, request, cancellationToken);

    private static ReplaceSeatMapSeatsRequest Request(int? version, params SeatRequest[] seats) => new(version, seats);

    private void UseSeatMapInEvent() => _eventRepository.Data.Add(new Event(
        Guid.NewGuid(), "演唱會", new DateTime(2030, 1, 1, 0, 0, 0, DateTimeKind.Utc),
        _seatMap.VenueId, _seatMap.Id, Guid.NewGuid()));

    private void AssertRejected(Result result, ErrorType type)
    {
        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(type);
        _seatMap.Seats.Select(s => s.SeatNumber).Should().BeEquivalentTo("1", "2");
        _seatMap.Version.Should().Be(0);
        _unitOfWork.LastTransaction?.Committed.Should().NotBe(true);
        _logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenNotUsed_ReplacesSeatsAndCommits()
    {
        var keptId = _seatMap.Seats.Single(s => s.SeatNumber == "1").Id;

        var result = await HandleAsync(Request(0, new("A", "1", "1"), new("B", "2", "2"), new("A", "4")));

        result.IsSuccess.Should().BeTrue();
        _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))
            .Should().BeEquivalentTo([("A", "1", "1"), ("B", "2", "2"), ("A", "4", (string?)null)]);
        _seatMap.Seats.Single(s => s.SeatNumber == "1").Id.Should().Be(keptId);
        _seatMap.Version.Should().Be(1);
        _unitOfWork.LastTransaction!.Committed.Should().BeTrue();
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_LocksBeforeCheckingUsageAndLoading()
    {
        await HandleAsync(Request(0, new SeatRequest("A", "1")));

        _seatMapRepository.CallLog.Should().Equal("LockForUpdate", "SeatMapInUse", "Load");
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery()
    {
        using var source = new CancellationTokenSource();

        await HandleAsync(Request(0, new SeatRequest("A", "1")), cancellationToken: source.Token);

        _seatMapRepository.LastGetVersionToken.Should().Be(source.Token);
        _eventRepository.LastGetSeatMapIdsInUseToken.Should().Be(source.Token);
        _seatMapRepository.LastGetByIdToken.Should().Be(source.Token);
    }

    [Fact]
    public async Task HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging()
    {
        using var source = new CancellationTokenSource();
        _unitOfWork.OnCommitStarting = source.Cancel;

        var act = () => HandleAsync(Request(0, new SeatRequest("A", "1")), cancellationToken: source.Token);

        await act.Should().ThrowAsync<OperationCanceledException>();
        _logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount()
    {
        await HandleAsync(Request(0, new("A", "1"), new("A", "2"), new("A", "3")));

        var entry = _logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Information);
        entry.Properties["SeatMapId"].Should().Be(_seatMap.Id);
        entry.Properties["OperatorMemberId"].Should().Be(_operatorId);
        entry.Properties["Operation"].Should().Be("ReplaceSeats");
        entry.Properties["SeatCount"].Should().Be(3);
    }

    public static TheoryData<string, ReplaceSeatMapSeatsRequest, string> InvalidRequests => new()
    {
        { "空清單", Request(0), "Seats" },
        { "缺少清單", new ReplaceSeatMapSeatsRequest(0, null), "Seats" },
        { "缺少版本", Request(null, new SeatRequest("A", "1")), "Version" },
        { "null 元素", Request(0, [null!]), "Seats[0]" },
        { "分區空白", Request(0, new SeatRequest(" ", "1")), "Seats[0].ZoneCode" },
        { "分區缺少", Request(0, new SeatRequest(null, "1")), "Seats[0].ZoneCode" },
        { "座號 51 字", Request(0, new SeatRequest("A", new string('1', 51))), "Seats[0].SeatNumber" },
        { "排 11 字", Request(0, new SeatRequest("A", "1", new string('1', 11))), "Seats[0].RowLabel" },
        { "排只有空白", Request(0, new SeatRequest("A", "1", " ")), "Seats[0].RowLabel" },
        { "分區含空字元", Request(0, new SeatRequest("A\0", "1")), "Seats[0].ZoneCode" },
        { "排含空字元", Request(0, new SeatRequest("A", "1", "1\0")), "Seats[0].RowLabel" },
    };

    [Theory]
    [MemberData(nameof(InvalidRequests))]
    public async Task HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(string reason, ReplaceSeatMapSeatsRequest request, string field)
    {
        // 座位圖不存在時仍回 Validation：內容驗證排在最前面。
        var result = await HandleAsync(request, seatMapId: Guid.NewGuid());

        AssertRejected(result, ErrorType.Validation);
        result.Error!.FieldErrors.Should().ContainKey(field, reason);
        _unitOfWork.BeginTransactionCallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_WhenOverSeatLimit_ReturnsSingleError()
    {
        // 每一席都不合法：超過上限時仍只有上限這一項，代表沒有逐筆驗證。
        var seats = Enumerable.Repeat(new SeatRequest("", ""), SeatMapLimits.MaxSeats + 1).ToArray();

        var result = await HandleAsync(Request(0, seats));

        AssertRejected(result, ErrorType.Validation);
        result.Error!.FieldErrors.Should().ContainSingle().Which.Value.Should().ContainSingle();
    }

    [Fact]
    public async Task HandleAsync_WhenSeatMapMissing_ReturnsNotFoundBeforeSeatChecks()
    {
        var result = await HandleAsync(Request(5, new("A", "1"), new("A", "1")), seatMapId: Guid.NewGuid());

        AssertRejected(result, ErrorType.NotFound);
    }

    [Fact]
    public async Task HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeUsageAndDuplicate()
    {
        UseSeatMapInEvent();

        var result = await HandleAsync(Request(1, new("A", "1"), new("A", "1")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be(VersionMessage);
    }

    [Fact]
    public async Task HandleAsync_WhenUsedByEvent_ReturnsInUseConflictBeforeDuplicate()
    {
        UseSeatMapInEvent();

        var result = await HandleAsync(Request(0, new("A", "1"), new("A", "1")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be(InUseMessage);
    }

    [Fact]
    public async Task HandleAsync_WhenSeatsDuplicated_ReturnsDuplicateConflict()
    {
        var result = await HandleAsync(Request(0, new("A", "1"), new("A", "1", "2")));

        AssertRejected(result, ErrorType.Conflict);
        result.Error!.Message.Should().Be(DuplicateMessage);
    }
}
