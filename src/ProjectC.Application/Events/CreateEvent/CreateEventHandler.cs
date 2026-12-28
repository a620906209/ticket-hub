using System.Diagnostics.CodeAnalysis;
using FluentValidation;
using ProjectC.Application.Common.Validation;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Events.CreateEvent;

[SuppressMessage("Naming", "CA1711", Justification = "Event 是業務名詞「活動」，CreateEventHandler 是建立活動的 use case handler，不是 .NET 事件處理委派。")]
public sealed class CreateEventHandler
{
    private readonly IVenueRepository _venueRepository;
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IEventSeatRepository _eventSeatRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<CreateEventRequest> _validator;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IQueryCache _queryCache;

    public CreateEventHandler(
        IVenueRepository venueRepository,
        ISeatMapRepository seatMapRepository,
        IEventRepository eventRepository,
        IEventSeatRepository eventSeatRepository,
        IUnitOfWork unitOfWork,
        IValidator<CreateEventRequest> validator,
        IDateTimeProvider dateTimeProvider,
        IQueryCache queryCache)
    {
        _venueRepository = venueRepository;
        _seatMapRepository = seatMapRepository;
        _eventRepository = eventRepository;
        _eventSeatRepository = eventSeatRepository;
        _unitOfWork = unitOfWork;
        _validator = validator;
        _dateTimeProvider = dateTimeProvider;
        _queryCache = queryCache;
    }

    public async Task<Result<Guid>> HandleAsync(Guid createdByMemberId, Guid organizerId, CreateEventRequest request, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return Result<Guid>.Failure(validation.ToValidationError());
        }

        var venue = await _venueRepository.GetByIdAsync(request.VenueId, cancellationToken);
        if (venue is null)
        {
            return Result<Guid>.Failure(Error.NotFound($"Venue '{request.VenueId}' was not found."));
        }

        var seatMap = await _seatMapRepository.GetByIdAsync(request.SeatMapId, cancellationToken);
        if (seatMap is null || seatMap.VenueId != request.VenueId)
        {
            return Result<Guid>.Failure(Error.NotFound($"Seat map '{request.SeatMapId}' was not found."));
        }

        var @event = new Event(
            Guid.NewGuid(),
            request.Title,
            request.StartAtUtc,
            request.VenueId,
            request.SeatMapId,
            organizerId,
            request.Description,
            request.PosterUrl,
            request.MaxTicketsPerOrder,
            createdByMemberId,
            _dateTimeProvider.UtcNow,
            request.IsRealNameRequired ?? false,
            request.SalesStartAtUtc,
            request.SalesEndAtUtc);
        var eventSeats = @event.CreateEventSeats(seatMap);

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);
        // 活動座位是依交易外讀到的座位圖建立的；以共享列鎖重讀版本，讓座位圖編輯等到本交易結束，
        // 期間若已被修改就放棄，避免活動的座位與座位圖對不起來。
        var currentVersion = await _seatMapRepository.GetVersionForShareAsync(seatMap.Id, cancellationToken);
        if (currentVersion != seatMap.Version)
        {
            return Result<Guid>.Failure(Error.Conflict("座位圖已被修改，請重新載入後再建立活動。"));
        }

        _eventRepository.Add(@event);
        _eventSeatRepository.AddRange(eventSeats);
        await transaction.CommitAsync(cancellationToken);

        // 資料已提交，請求取消不得讓快取停留在舊資料，因此不沿用請求的 Token。
        await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);
        return Result<Guid>.Success(@event.Id);
    }
}
