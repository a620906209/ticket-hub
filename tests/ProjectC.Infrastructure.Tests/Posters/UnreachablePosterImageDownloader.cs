using ProjectC.Application.Common.Interfaces;

namespace ProjectC.Infrastructure.Tests.Posters;

// 供不涉及海報的建立活動測試使用：被呼叫就代表測試前提錯了。
internal sealed class UnreachablePosterImageDownloader : IPosterImageDownloader
{
    public Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
        => throw new InvalidOperationException("這個測試不應下載海報。");
}
