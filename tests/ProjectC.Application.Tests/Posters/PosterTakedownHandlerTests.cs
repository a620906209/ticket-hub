using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Posters.RestorePoster;
using ProjectC.Application.Posters.TakeDownPoster;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Tests.Posters;

public class PosterTakedownHandlerTests
{
    private const string PosterUrl = "https://example.com/poster.png";
    // 以字面值鎖定快取 key 契約。
    private const string EventListCacheKey = "query-cache:events:list:v4";

    private readonly FakeEventRepository _events = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly FakeQueryCache _queryCache = new();
    private readonly FakeDateTimeProvider _dateTimeProvider = new();
    private readonly CapturingLogger<TakeDownPosterHandler> _takeDownLogger = new();
    private readonly CapturingLogger<RestorePosterHandler> _restoreLogger = new();

    private TakeDownPosterHandler CreateTakeDownHandler()
        => new(_events, _unitOfWork, new TakeDownPosterRequestValidator(), _queryCache, _dateTimeProvider, _takeDownLogger);

    private RestorePosterHandler CreateRestoreHandler()
        => new(_events, _unitOfWork, _queryCache, _restoreLogger);

    private Event AddEvent(string? posterUrl = PosterUrl)
    {
        var @event = new Event(Guid.NewGuid(), "Concert", new DateTime(2027, 6, 1, 0, 0, 0, DateTimeKind.Utc), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), posterUrl: posterUrl);
        _events.Add(@event);
        return @event;
    }

    private Task<Result> TakeDownAsync(Guid eventId, string? reason = "圖片侵權", Guid? operatorId = null, CancellationToken cancellationToken = default)
        => CreateTakeDownHandler().HandleAsync(eventId, operatorId ?? Guid.NewGuid(), new TakeDownPosterRequest(reason), cancellationToken);

    private Task<Result> RestoreAsync(Guid eventId, CancellationToken cancellationToken = default)
        => CreateRestoreHandler().HandleAsync(eventId, Guid.NewGuid(), cancellationToken);

    private void AssertNothingWritten()
    {
        _events.UpdatedEvents.Should().BeEmpty();
        _unitOfWork.LastTransaction?.Committed.Should().BeFalse();
        _queryCache.RemoveCalls.Should().BeEmpty();
    }

    // EPT-TAKEDOWN-001、QC-EVT-INV-005
    [Fact]
    public async Task TakeDown_WhenPosterExists_SavesTrimmedReasonAndRemovesEventListCacheOnce()
    {
        var @event = AddEvent();
        var operatorId = Guid.NewGuid();

        var result = await TakeDownAsync(@event.Id, "  圖片侵權  ", operatorId);

        result.IsSuccess.Should().BeTrue();
        _events.UpdatedEvents.Should().ContainSingle().Which.Should().BeSameAs(@event);
        @event.PosterTakenDownAtUtc.Should().Be(_dateTimeProvider.UtcNow);
        @event.PosterTakenDownByMemberId.Should().Be(operatorId);
        @event.PosterTakedownReason.Should().Be("圖片侵權");
        @event.PosterUrl.Should().Be(PosterUrl);
        _unitOfWork.LastTransaction!.Committed.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKey);
    }

    // EPT-TAKEDOWN-002、QC-EVT-INV-006
    [Fact]
    public async Task Restore_WhenTakenDown_ClearsRecordAndRemovesEventListCacheOnce()
    {
        var @event = AddEvent();
        @event.TakeDownPoster(Guid.NewGuid(), _dateTimeProvider.UtcNow, "原因");

        var result = await RestoreAsync(@event.Id);

        result.IsSuccess.Should().BeTrue();
        _events.UpdatedEvents.Should().ContainSingle().Which.Should().BeSameAs(@event);
        @event.IsPosterTakenDown.Should().BeFalse();
        @event.PosterTakedownReason.Should().BeNull();
        _unitOfWork.LastTransaction!.Committed.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKey);
    }

    // EPT-TAKEDOWN-003、QC-INV-CANCEL-007（被拒絕的操作不清除快取）
    [Fact]
    public async Task TakeDown_WhenAlreadyTakenDown_ReturnsConflictAndKeepsOriginalRecord()
    {
        var @event = AddEvent();
        var firstOperatorId = Guid.NewGuid();
        @event.TakeDownPoster(firstOperatorId, _dateTimeProvider.UtcNow, "原因 A");

        var result = await TakeDownAsync(@event.Id, "原因 B");

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be("這個活動的海報已經下架。");
        @event.PosterTakenDownByMemberId.Should().Be(firstOperatorId);
        @event.PosterTakedownReason.Should().Be("原因 A");
        AssertNothingWritten();
    }

    // EPT-TAKEDOWN-004
    [Fact]
    public async Task Restore_WhenNotTakenDown_ReturnsConflict()
    {
        var @event = AddEvent();

        var result = await RestoreAsync(@event.Id);

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be("這個活動的海報目前沒有下架。");
        AssertNothingWritten();
    }

    // EPT-TAKEDOWN-005
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public async Task TakeDown_WhenEventHasNoPoster_ReturnsConflict(string? posterUrl)
    {
        var @event = AddEvent(posterUrl);

        var result = await TakeDownAsync(@event.Id);

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be("這個活動沒有海報，無法下架。");
        @event.IsPosterTakenDown.Should().BeFalse();
        AssertNothingWritten();
    }

    // EPT-TAKEDOWN-006
    [Fact]
    public async Task TakeDownAndRestore_WhenEventDoesNotExist_ReturnNotFound()
    {
        (await TakeDownAsync(Guid.NewGuid())).Error!.Type.Should().Be(ErrorType.NotFound);
        (await RestoreAsync(Guid.NewGuid())).Error!.Type.Should().Be(ErrorType.NotFound);
        AssertNothingWritten();
    }

    // EPT-TAKEDOWN-007：驗證失敗不得開交易。
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("原因\0")]
    public async Task TakeDown_WhenReasonIsInvalid_ReturnsValidationErrorOnReasonWithoutTransaction(string? reason)
    {
        var @event = AddEvent();

        var result = await TakeDownAsync(@event.Id, reason);

        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().ContainKey(nameof(TakeDownPosterRequest.Reason));
        _unitOfWork.BeginTransactionCallCount.Should().Be(0);
        @event.IsPosterTakenDown.Should().BeFalse();
        AssertNothingWritten();
    }

    [Fact]
    public async Task TakeDown_WhenTrimmedReasonHas501Characters_ReturnsValidationError()
    {
        var @event = AddEvent();

        var result = await TakeDownAsync(@event.Id, new string('a', 501));

        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().ContainKey(nameof(TakeDownPosterRequest.Reason));
        @event.IsPosterTakenDown.Should().BeFalse();
    }

    // EPT-TAKEDOWN-008：上限以去除空白後的長度計算。
    [Fact]
    public async Task TakeDown_WhenTrimmedReasonHas500Characters_Succeeds()
    {
        var @event = AddEvent();

        var result = await TakeDownAsync(@event.Id, "  " + new string('a', 500) + "  ");

        result.IsSuccess.Should().BeTrue();
        @event.PosterTakedownReason.Should().Be(new string('a', 500));
    }

    // QC-EVT-INV-005：清除快取必須在提交之後，否則並行查詢會把舊網址寫回快取。
    [Fact]
    public async Task TakeDown_RemovesCacheOnlyAfterCommit()
    {
        var @event = AddEvent();
        var calls = RecordCommitAndRemove();

        await TakeDownAsync(@event.Id);

        calls.Should().Equal("commit", "remove");
    }

    // QC-EVT-INV-006
    [Fact]
    public async Task Restore_RemovesCacheOnlyAfterCommit()
    {
        var @event = AddEvent();
        @event.TakeDownPoster(Guid.NewGuid(), _dateTimeProvider.UtcNow, "原因");
        var calls = RecordCommitAndRemove();

        await RestoreAsync(@event.Id);

        calls.Should().Equal("commit", "remove");
    }

    private List<string> RecordCommitAndRemove()
    {
        var calls = new List<string>();
        _unitOfWork.OnCommitted = () => calls.Add("commit");
        _queryCache.OnRemoveAsync = _ =>
        {
            calls.Add("remove");
            return Task.CompletedTask;
        };
        return calls;
    }

    [Fact]
    public async Task TakeDown_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds()
    {
        var @event = AddEvent();
        using var cancellation = new CancellationTokenSource();
        _unitOfWork.OnCommitted = cancellation.Cancel;

        var result = await TakeDownAsync(@event.Id, cancellationToken: cancellation.Token);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKey);
    }

    [Fact]
    public async Task Restore_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds()
    {
        var @event = AddEvent();
        @event.TakeDownPoster(Guid.NewGuid(), _dateTimeProvider.UtcNow, "原因");
        using var cancellation = new CancellationTokenSource();
        _unitOfWork.OnCommitted = cancellation.Cancel;

        var result = await RestoreAsync(@event.Id, cancellation.Token);

        result.IsSuccess.Should().BeTrue();
        _queryCache.RemoveCalls.Should().Equal(EventListCacheKey);
    }

    // EPT-TAKEDOWN-012：原因可能含個資，只記錄活動與操作者。
    [Fact]
    public async Task TakeDownAndRestore_WhenSucceed_LogEventAndOperatorIdsWithoutReason()
    {
        const string reason = "含個資的原因";
        var @event = AddEvent();
        var takeDownOperatorId = Guid.NewGuid();
        var restoreOperatorId = Guid.NewGuid();

        await TakeDownAsync(@event.Id, reason, takeDownOperatorId);
        await CreateRestoreHandler().HandleAsync(@event.Id, restoreOperatorId, CancellationToken.None);

        AssertLog(_takeDownLogger.Entries, @event.Id, takeDownOperatorId, reason);
        AssertLog(_restoreLogger.Entries, @event.Id, restoreOperatorId, reason);
    }

    private static void AssertLog(List<CapturedLogEntry> entries, Guid eventId, Guid operatorId, string reason)
    {
        var entry = entries.Should().ContainSingle().Subject;
        entry.Properties.Values.Should().Contain(eventId).And.Contain(operatorId);
        entry.Message.Should().NotContain(reason);
        entry.Properties.Values.Select(value => value?.ToString()).Should().NotContain(value => value!.Contains(reason));
    }
}
