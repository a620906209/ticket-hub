using System.Collections.Concurrent;
using ProjectC.Application.Common.Interfaces;

namespace ProjectC.WebApi.Tests.TestSupport;

// 測試不得連外部網路：所有走 TestHostConfiguration 的 host 一律用這個替身取代真正的下載器。
public sealed class FakePosterImageDownloader : IPosterImageDownloader
{
    public static byte[] Png => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01];

    public ConcurrentQueue<Uri> Calls { get; } = new();

    public Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
    {
        Calls.Enqueue(url);
        return Task.FromResult(new PosterImageDownload(Png, null));
    }
}
