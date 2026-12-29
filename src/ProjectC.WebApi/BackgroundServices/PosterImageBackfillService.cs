using ProjectC.Application.Posters.BackfillPosterImage;
using ProjectC.Domain.Events;

namespace ProjectC.WebApi.BackgroundServices;

/// <summary>啟動後執行一次，把尚未存到本站的既有外站海報補存下來；失敗者下次啟動再試。</summary>
public sealed class PosterImageBackfillService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<PosterImageBackfillService> _logger;

    public PosterImageBackfillService(IServiceScopeFactory scopeFactory, ILogger<PosterImageBackfillService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await BackfillAsync(stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // 停止系統造成的中止不是失敗。
        }
        catch (Exception exception)
        {
            // 背景服務拋出例外會讓整個 host 停止，補存失敗不得影響系統運作。
            _logger.LogError(exception, "Poster image backfill could not run; will retry on next startup.");
        }
    }

    private async Task BackfillAsync(CancellationToken cancellationToken)
    {
        _logger.LogInformation("Poster image backfill started.");

        IReadOnlyList<PendingPosterImage> pendingPosters;
        using (var scope = _scopeFactory.CreateScope())
        {
            var repository = scope.ServiceProvider.GetRequiredService<IPosterImageRepository>();
            pendingPosters = await repository.GetPendingPosterImagesAsync(cancellationToken);
        }

        var succeededCount = 0;
        var failedCount = 0;
        foreach (var pending in pendingPosters)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (await TryBackfillAsync(pending, cancellationToken))
            {
                succeededCount++;
            }
            else
            {
                failedCount++;
            }
        }

        _logger.LogInformation(
            "Poster image backfill completed: {PendingCount} pending, {SucceededCount} succeeded, {FailedCount} failed.",
            pendingPosters.Count, succeededCount, failedCount);
    }

    // 日誌只記活動 Id 與失敗類別，不記海報網址（可能帶有存取用的查詢參數）。
    private async Task<bool> TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken)
    {
        try
        {
            // 每個活動用獨立 scope，前一個失敗殘留的追蹤狀態不會帶到下一個。
            using var scope = _scopeFactory.CreateScope();
            var handler = scope.ServiceProvider.GetRequiredService<BackfillPosterImageHandler>();
            var failure = await handler.HandleAsync(pending, cancellationToken);
            if (failure is null)
            {
                return true;
            }

            _logger.LogWarning(
                "Poster image backfill failed for event {EventId}: {FailureCategory}.", pending.EventId, failure);
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogError(
                exception, "Poster image backfill failed for event {EventId}: {FailureCategory}.",
                pending.EventId, PosterBackfillFailure.UnexpectedError);
        }

        return false;
    }
}
