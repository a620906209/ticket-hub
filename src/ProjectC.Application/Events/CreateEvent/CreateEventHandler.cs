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
    private const string PosterUnavailableMessage = "無法下載海報，請確認網址可公開開啟，或稍後再試。";
    private const string PosterTooLargeMessage = "海報檔案不可超過 2 MB。";
    private const string PosterUnsupportedMessage = "海報必須是 JPEG、PNG 或 WebP 圖片。";
    private const string PosterCapReachedMessage = "存到本站的海報已達上限，請不填海報建立活動，或聯絡平台管理員。";

    private readonly IVenueRepository _venueRepository;
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IEventSeatRepository _eventSeatRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<CreateEventRequest> _validator;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IQueryCache _queryCache;
    private readonly IPosterImageDownloader _posterImageDownloader;
    private readonly IPosterImageRepository _posterImageRepository;
    private readonly PosterImageStorageOptions _posterImageStorageOptions;

    public CreateEventHandler(
        IVenueRepository venueRepository,
        ISeatMapRepository seatMapRepository,
        IEventRepository eventRepository,
        IEventSeatRepository eventSeatRepository,
        IUnitOfWork unitOfWork,
        IValidator<CreateEventRequest> validator,
        IDateTimeProvider dateTimeProvider,
        IQueryCache queryCache,
        IPosterImageDownloader posterImageDownloader,
        IPosterImageRepository posterImageRepository,
        PosterImageStorageOptions posterImageStorageOptions)
    {
        _venueRepository = venueRepository;
        _seatMapRepository = seatMapRepository;
        _eventRepository = eventRepository;
        _eventSeatRepository = eventSeatRepository;
        _unitOfWork = unitOfWork;
        _validator = validator;
        _dateTimeProvider = dateTimeProvider;
        _queryCache = queryCache;
        _posterImageDownloader = posterImageDownloader;
        _posterImageRepository = posterImageRepository;
        _posterImageStorageOptions = posterImageStorageOptions;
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

        var posterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? null : request.PosterUrl.Trim();
        // 下載放在交易開始前：最長可達 10 秒，不能在這段時間持有連線上的交易與列鎖。
        var (posterImage, posterError) = await DownloadPosterAsync(organizerId, posterUrl, cancellationToken);
        if (posterError is not null)
        {
            return Result<Guid>.Failure(posterError);
        }

        var @event = new Event(
            Guid.NewGuid(),
            request.Title,
            request.StartAtUtc,
            request.VenueId,
            request.SeatMapId,
            organizerId,
            request.Description,
            posterUrl,
            request.MaxTicketsPerOrder,
            createdByMemberId,
            _dateTimeProvider.UtcNow,
            request.IsRealNameRequired ?? false,
            request.SalesStartAtUtc,
            request.SalesEndAtUtc);
        if (posterImage is not null)
        {
            @event.AttachPosterImage(posterImage.Id);
        }

        var eventSeats = @event.CreateEventSeats(seatMap);

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);
        // 活動座位是依交易外讀到的座位圖建立的；以共享列鎖重讀版本，讓座位圖編輯等到本交易結束，
        // 期間若已被修改就放棄，避免活動的座位與座位圖對不起來。
        var currentVersion = await _seatMapRepository.GetVersionForShareAsync(seatMap.Id, cancellationToken);
        if (currentVersion != seatMap.Version)
        {
            return Result<Guid>.Failure(Error.Conflict("座位圖已被修改，請重新載入後再建立活動。"));
        }

        if (posterImage is not null)
        {
            _posterImageRepository.Add(posterImage);
        }

        _eventRepository.Add(@event);
        _eventSeatRepository.AddRange(eventSeats);
        await transaction.CommitAsync(cancellationToken);

        // 資料已提交，請求取消不得讓快取停留在舊資料，因此不沿用請求的 Token。
        await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);
        return Result<Guid>.Success(@event.Id);
    }

    // 站內路徑與沒有海報時兩者皆為 null。
    private async Task<(PosterImage? Image, Error? Error)> DownloadPosterAsync(Guid organizerId, string? posterUrl, CancellationToken cancellationToken)
    {
        if (posterUrl is null || !PosterUrlRule.TryParseExternal(posterUrl, out var uri))
        {
            return (null, null);
        }

        // 不加鎖：同時送出的請求可能略為超過上限，超出的數量受建立活動限流限制。
        var storedCount = await _posterImageRepository.CountByOrganizerIdAsync(organizerId, cancellationToken);
        if (storedCount >= _posterImageStorageOptions.MaxImagesPerOrganizer)
        {
            return (null, Error.Conflict(PosterCapReachedMessage));
        }

        var download = await _posterImageDownloader.DownloadAsync(uri!, PosterImage.MaxSizeInBytes, cancellationToken);
        if (download.Content is null)
        {
            return (null, Error.Validation(
                download.Failure == PosterImageDownloadFailure.TooLarge ? PosterTooLargeMessage : PosterUnavailableMessage));
        }

        var rejection = PosterImage.TryCreate(Guid.NewGuid(), download.Content, _dateTimeProvider.UtcNow, out var image);
        if (rejection is not null)
        {
            return (null, Error.Validation(
                rejection == PosterImageRejection.TooLarge ? PosterTooLargeMessage : PosterUnsupportedMessage));
        }

        return (image, null);
    }
}
