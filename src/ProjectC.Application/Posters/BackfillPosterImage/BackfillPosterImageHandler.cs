using ProjectC.Application.Common.Interfaces;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.BackfillPosterImage;

public enum PosterBackfillFailure
{
    Unavailable,
    TooLarge,
    UnsupportedFormat,
    PosterUrlChanged,
    UnexpectedError,
}

/// <summary>把一個既有活動的外站海報存到本站。不受主辦方張數上限限制。</summary>
public sealed class BackfillPosterImageHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IPosterImageRepository _posterImageRepository;
    private readonly IPosterImageDownloader _posterImageDownloader;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _dateTimeProvider;

    public BackfillPosterImageHandler(
        IEventRepository eventRepository,
        IPosterImageRepository posterImageRepository,
        IPosterImageDownloader posterImageDownloader,
        IUnitOfWork unitOfWork,
        IDateTimeProvider dateTimeProvider)
    {
        _eventRepository = eventRepository;
        _posterImageRepository = posterImageRepository;
        _posterImageDownloader = posterImageDownloader;
        _unitOfWork = unitOfWork;
        _dateTimeProvider = dateTimeProvider;
    }

    /// <summary>成功或已由其他實例存好時回傳 null。</summary>
    public async Task<PosterBackfillFailure?> HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken)
    {
        if (!PosterUrlRule.TryParseExternal(pending.PosterUrl, out var uri))
        {
            return PosterBackfillFailure.Unavailable;
        }

        // 下載放在交易開始前，不能在等待外站時持有活動列鎖。
        var download = await _posterImageDownloader.DownloadAsync(uri!, PosterImage.MaxSizeInBytes, cancellationToken);
        if (download.Content is null)
        {
            return download.Failure == PosterImageDownloadFailure.TooLarge
                ? PosterBackfillFailure.TooLarge
                : PosterBackfillFailure.Unavailable;
        }

        var rejection = PosterImage.TryCreate(Guid.NewGuid(), download.Content, _dateTimeProvider.UtcNow, out var image);
        if (rejection is not null)
        {
            return rejection == PosterImageRejection.TooLarge
                ? PosterBackfillFailure.TooLarge
                : PosterBackfillFailure.UnsupportedFormat;
        }

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);
        // 鎖住活動列後再確認，多個實例同時補存時每個活動只存一份。
        var @event = await _eventRepository.GetForUpdateAsync(pending.EventId, cancellationToken);
        if (@event is null || @event.PosterImageId is not null)
        {
            return null;
        }

        // 下載期間網址可能已被維運人員更換，此時手上的是舊網址的圖。
        if (@event.PosterUrl != pending.PosterUrl)
        {
            return PosterBackfillFailure.PosterUrlChanged;
        }

        @event.AttachPosterImage(image!.Id);
        _posterImageRepository.Add(image);
        _eventRepository.Update(@event);
        await transaction.CommitAsync(cancellationToken);
        return null;
    }
}
