using ProjectC.Application.Common.Interfaces;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakePosterImageDownloader : IPosterImageDownloader
{
    public static byte[] Png => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01];

    public List<(Uri Url, int MaxSizeInBytes, CancellationToken Token)> Calls { get; } = new();

    public PosterImageDownload Result { get; set; } = new(Png, null);

    /// <summary>下載進行中執行，供觀察當下狀態或模擬取消。</summary>
    public Action? OnDownload { get; set; }

    public Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
    {
        Calls.Add((url, maxSizeInBytes, cancellationToken));
        OnDownload?.Invoke();
        cancellationToken.ThrowIfCancellationRequested();
        return Task.FromResult(Result);
    }
}
