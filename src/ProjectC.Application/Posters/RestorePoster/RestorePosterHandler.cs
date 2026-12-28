using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.RestorePoster;

public sealed class RestorePosterHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IQueryCache _queryCache;
    private readonly ILogger<RestorePosterHandler> _logger;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IPosterTakedownRecordRepository _posterTakedownRecordRepository;

    public RestorePosterHandler(
        IEventRepository eventRepository,
        IUnitOfWork unitOfWork,
        IQueryCache queryCache,
        ILogger<RestorePosterHandler> logger,
        IDateTimeProvider dateTimeProvider,
        IPosterTakedownRecordRepository posterTakedownRecordRepository)
    {
        _eventRepository = eventRepository;
        _unitOfWork = unitOfWork;
        _queryCache = queryCache;
        _logger = logger;
        _dateTimeProvider = dateTimeProvider;
        _posterTakedownRecordRepository = posterTakedownRecordRepository;
    }

    public async Task<Result> HandleAsync(Guid eventId, Guid operatorMemberId, CancellationToken cancellationToken)
    {
        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);

        // 鎖住活動列，同一活動的並行請求才會依先完成者的結果判定。
        var @event = await _eventRepository.GetForUpdateAsync(eventId, cancellationToken);
        if (@event is null)
        {
            return Result.Failure(Error.NotFound("找不到這個活動。"));
        }

        if (!@event.IsPosterTakenDown)
        {
            return Result.Failure(Error.Conflict("這個活動的海報目前沒有下架。"));
        }

        var record = @event.RestorePoster(operatorMemberId, _dateTimeProvider.UtcNow);
        _eventRepository.Update(@event);
        _posterTakedownRecordRepository.Add(record);
        await transaction.CommitAsync(cancellationToken);

        // 資料已提交，請求取消不得讓快取停留在舊資料，因此不沿用請求的 Token。
        await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);

        _logger.LogInformation("Poster of event {EventId} was restored by member {OperatorMemberId}", eventId, operatorMemberId);

        return Result.Success();
    }
}
