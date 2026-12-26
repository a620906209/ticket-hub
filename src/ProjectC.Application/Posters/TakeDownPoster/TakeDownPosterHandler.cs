using FluentValidation;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Common.Validation;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.TakeDownPoster;

public sealed class TakeDownPosterHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<TakeDownPosterRequest> _validator;
    private readonly IQueryCache _queryCache;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<TakeDownPosterHandler> _logger;

    public TakeDownPosterHandler(
        IEventRepository eventRepository,
        IUnitOfWork unitOfWork,
        IValidator<TakeDownPosterRequest> validator,
        IQueryCache queryCache,
        IDateTimeProvider dateTimeProvider,
        ILogger<TakeDownPosterHandler> logger)
    {
        _eventRepository = eventRepository;
        _unitOfWork = unitOfWork;
        _validator = validator;
        _queryCache = queryCache;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<Result> HandleAsync(Guid eventId, Guid operatorMemberId, TakeDownPosterRequest request, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return Result.Failure(validation.ToValidationError());
        }

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);

        // 鎖住活動列，同一活動的並行請求才會依先完成者的結果判定。
        var @event = await _eventRepository.GetForUpdateAsync(eventId, cancellationToken);
        if (@event is null)
        {
            return Result.Failure(Error.NotFound($"Event '{eventId}' was not found."));
        }

        if (string.IsNullOrEmpty(@event.PosterUrl))
        {
            return Result.Failure(Error.Conflict("這個活動沒有海報，無法下架。"));
        }

        if (@event.IsPosterTakenDown)
        {
            return Result.Failure(Error.Conflict("這個活動的海報已經下架。"));
        }

        @event.TakeDownPoster(operatorMemberId, _dateTimeProvider.UtcNow, request.Reason!.Trim());
        _eventRepository.Update(@event);
        await transaction.CommitAsync(cancellationToken);

        // 資料已提交，請求取消不得讓快取停留在舊資料，因此不沿用請求的 Token。
        await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);

        // 下架原因可能含個資，不寫入日誌。
        _logger.LogInformation("Poster of event {EventId} was taken down by member {OperatorMemberId}", eventId, operatorMemberId);

        return Result.Success();
    }
}
