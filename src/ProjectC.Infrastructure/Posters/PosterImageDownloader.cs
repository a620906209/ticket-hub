using System.Net;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Posters;

/// <summary>
/// 下載外部海報。不經 IHttpClientFactory，因為它的預設記錄會寫出完整網址；
/// 所有失敗只記分類，網址的路徑與查詢字串可能含存取權杖。
/// </summary>
public sealed class PosterImageDownloader : IPosterImageDownloader, IDisposable
{
    private const int MaxRedirects = 3;
    private const int MaxConcurrentDownloads = 4;
    private const int ReadBufferSize = 16 * 1024;

    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    private readonly HttpClient _client;
    private readonly SemaphoreSlim _slots = new(MaxConcurrentDownloads);
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<PosterImageDownloader> _logger;

    public PosterImageDownloader(HttpMessageHandler handler, TimeProvider timeProvider, ILogger<PosterImageDownloader> logger)
    {
        _timeProvider = timeProvider;
        _logger = logger;
        // 逾時只由下面的 CancellationTokenSource 控制，涵蓋等名額、轉址與讀取內容。
        _client = new HttpClient(handler) { Timeout = System.Threading.Timeout.InfiniteTimeSpan };
        _client.DefaultRequestHeaders.UserAgent.ParseAdd("PosterImageFetcher/1.0");
        // 要求不壓縮，大小上限才是針對實際存下的位元組。
        _client.DefaultRequestHeaders.AcceptEncoding.ParseAdd("identity");
    }

    public async Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
    {
        using var timeout = new CancellationTokenSource(Timeout, _timeProvider);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, timeout.Token);
        try
        {
            await _slots.WaitAsync(linked.Token);
            try
            {
                return await FetchAsync(url, maxSizeInBytes, linked.Token);
            }
            finally
            {
                _slots.Release();
            }
        }
        catch (OperationCanceledException)
        {
            cancellationToken.ThrowIfCancellationRequested();
            return Fail(PosterImageDownloadFailure.Unavailable, "Timeout");
        }
        catch (HttpRequestException)
        {
            return Fail(PosterImageDownloadFailure.Unavailable, nameof(HttpRequestException));
        }
        catch (IOException)
        {
            return Fail(PosterImageDownloadFailure.Unavailable, nameof(IOException));
        }
        catch (UriFormatException)
        {
            // 網址規則已先擋下無法使用的主機名稱；HttpClient 的判斷若更嚴格，仍應視為下載失敗而不是 500。
            return Fail(PosterImageDownloadFailure.Unavailable, nameof(UriFormatException));
        }
    }

    public void Dispose()
    {
        _client.Dispose();
        _slots.Dispose();
    }

    private async Task<PosterImageDownload> FetchAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
    {
        var current = url;
        for (var redirects = 0; ; redirects++)
        {
            using var response = await _client.GetAsync(current, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (!IsRedirect(response.StatusCode) || response.Headers.Location is not { } location)
            {
                return response.IsSuccessStatusCode
                    ? await ReadContentAsync(response.Content, maxSizeInBytes, cancellationToken)
                    : Fail(PosterImageDownloadFailure.Unavailable, "HttpStatus");
            }

            if (redirects == MaxRedirects)
            {
                return Fail(PosterImageDownloadFailure.Unavailable, "TooManyRedirects");
            }

            // 每一段轉址都重新套用網址規則，不合規則的目標不送出請求。
            if (!Uri.TryCreate(current, location, out var next)
                || !PosterUrlRule.TryParseExternal(next.AbsoluteUri, out var allowed))
            {
                return Fail(PosterImageDownloadFailure.Unavailable, "RedirectNotAllowed");
            }

            current = allowed;
        }
    }

    private async Task<PosterImageDownload> ReadContentAsync(HttpContent content, int maxSizeInBytes, CancellationToken cancellationToken)
    {
        if (content.Headers.ContentLength > maxSizeInBytes)
        {
            return Fail(PosterImageDownloadFailure.TooLarge, nameof(PosterImageDownloadFailure.TooLarge));
        }

        await using var stream = await content.ReadAsStreamAsync(cancellationToken);
        using var received = new MemoryStream();
        var buffer = new byte[ReadBufferSize];
        int read;
        while ((read = await stream.ReadAsync(buffer, cancellationToken)) > 0)
        {
            if (received.Length + read > maxSizeInBytes)
            {
                return Fail(PosterImageDownloadFailure.TooLarge, nameof(PosterImageDownloadFailure.TooLarge));
            }

            received.Write(buffer, 0, read);
        }

        return new PosterImageDownload(received.ToArray(), null);
    }

    private PosterImageDownload Fail(PosterImageDownloadFailure failure, string category)
    {
        _logger.LogWarning("海報下載失敗：{FailureCategory}", category);
        return new PosterImageDownload(null, failure);
    }

    private static bool IsRedirect(HttpStatusCode statusCode) => statusCode is
        HttpStatusCode.MovedPermanently or HttpStatusCode.Found or HttpStatusCode.SeeOther
        or HttpStatusCode.TemporaryRedirect or HttpStatusCode.PermanentRedirect;
}
