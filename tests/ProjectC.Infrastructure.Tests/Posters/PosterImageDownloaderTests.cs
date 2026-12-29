using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Infrastructure.Posters;
using ProjectC.WebApi.Extensions;

namespace ProjectC.Infrastructure.Tests.Posters;

// poster-image-hosting PIH-FETCH-003～008。
public class PosterImageDownloaderTests
{
    private const int MaxSize = 100_000;

    private static readonly Uri PosterUri = new("https://images.example.com/secret-path/poster.png?token=secret-query");

    private static readonly byte[] Image = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01];

    private readonly ControllableTimeProvider _time = new();
    private readonly CapturingLogger _logger = new();

    private PosterImageDownloader CreateDownloader(FakeHandler handler) => new(handler, _time, _logger);

    private static Task<PosterImageDownload> DownloadAsync(
        PosterImageDownloader downloader, CancellationToken cancellationToken = default)
        => downloader.DownloadAsync(PosterUri, MaxSize, cancellationToken);

    private static HttpResponseMessage Ok(byte[] content) => new(HttpStatusCode.OK) { Content = new ByteArrayContent(content) };

    private static HttpResponseMessage Redirect(string location, HttpStatusCode status = HttpStatusCode.Found)
    {
        var response = new HttpResponseMessage(status);
        response.Headers.Location = new Uri(location, UriKind.RelativeOrAbsolute);
        return response;
    }

    // 測試端的保險絲：實作沒有逾時或沒有放行名額時，測試應失敗而不是卡住。
    private static Task<T> WithinGuard<T>(Task<T> task) => task.WaitAsync(TimeSpan.FromSeconds(5));

    [Theory]
    [InlineData(HttpStatusCode.MovedPermanently)]
    [InlineData(HttpStatusCode.Found)]
    [InlineData(HttpStatusCode.SeeOther)]
    [InlineData(HttpStatusCode.TemporaryRedirect)]
    [InlineData(HttpStatusCode.PermanentRedirect)]
    public async Task DownloadAsync_WhenRedirectedThreeTimes_ReturnsImage(HttpStatusCode status)
    {
        var handler = new FakeHandler((request, _) => Task.FromResult(request.RequestUri!.AbsolutePath switch
        {
            "/secret-path/poster.png" => Redirect("https://a.example.com/one", status),
            "/one" => Redirect("/two", status),
            "/two" => Redirect("three", status),
            _ => Ok(Image),
        }));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Failure.Should().BeNull();
        download.Content.Should().Equal(Image);
        handler.Requests.Select(uri => uri.AbsoluteUri).Should().Equal(
            PosterUri.AbsoluteUri,
            "https://a.example.com/one",
            "https://a.example.com/two",
            "https://a.example.com/three");
    }

    [Fact]
    public async Task DownloadAsync_WhenRedirectedFourTimes_IsUnavailableWithoutFifthRequest()
    {
        var count = 0;
        var handler = new FakeHandler((_, _) => Task.FromResult(++count <= 4 ? Redirect($"/hop{count}") : Ok(Image)));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Should().Be(new PosterImageDownload(null, PosterImageDownloadFailure.Unavailable));
        handler.Requests.Should().HaveCount(4);
    }

    [Theory]
    [InlineData("http://images.example.com/a.png")]
    [InlineData("https://user@images.example.com/a.png")]
    [InlineData("//user@images.example.com/a.png")]
    [InlineData("https://images.example.com:8443/a.png")]
    [InlineData("ftp://images.example.com/a.png")]
    [InlineData("https://\u200D.com/x.jpg")]
    [InlineData("https://\u200B/a.jpg")]
    [InlineData("https://\u00AD.com/x")]
    [InlineData("https://example.com\u3000/a.png")]
    [InlineData("https://example\u00A0.com/a.png")]
    [InlineData("https://\u2474.com/a.png")]
    public async Task DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(string location)
    {
        var handler = new FakeHandler((request, _) => Task.FromResult(
            request.RequestUri == PosterUri ? Redirect(location) : Ok(Image)));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Failure.Should().Be(PosterImageDownloadFailure.Unavailable);
        handler.Requests.Should().Equal(PosterUri);
    }

    [Fact]
    public async Task DownloadAsync_WhenDeclaredLengthExceedsLimit_IsTooLargeWithoutReadingContent()
    {
        var content = new EndlessStream(declaredLength: MaxSize + 1);
        var handler = new FakeHandler((_, _) => Task.FromResult(content.ToResponse()));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Should().Be(new PosterImageDownload(null, PosterImageDownloadFailure.TooLarge));
        content.BytesRead.Should().Be(0);
    }

    [Fact]
    public async Task DownloadAsync_WhenUndeclaredContentExceedsLimit_StopsWithinOneBuffer()
    {
        var content = new EndlessStream(declaredLength: null, totalLength: MaxSize * 10);
        var handler = new FakeHandler((_, _) => Task.FromResult(content.ToResponse()));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Failure.Should().Be(PosterImageDownloadFailure.TooLarge);
        content.BytesRead.Should().BeGreaterThan(MaxSize).And.BeLessThanOrEqualTo(MaxSize + content.LargestReadBuffer);
        content.LargestReadBuffer.Should().BeLessThanOrEqualTo(81920);
    }

    [Theory]
    [InlineData(MaxSize, null)]
    [InlineData(MaxSize + 1, PosterImageDownloadFailure.TooLarge)]
    public async Task DownloadAsync_AtSizeLimitWithoutDeclaredLength_AcceptsOnlyUpToLimit(int length, PosterImageDownloadFailure? failure)
    {
        var content = new EndlessStream(declaredLength: null, totalLength: length);
        var handler = new FakeHandler((_, _) => Task.FromResult(content.ToResponse()));

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Failure.Should().Be(failure);
        download.Content?.Length.Should().Be(length);
    }

    [Fact]
    public async Task DownloadAsync_WhenResponseDoesNotArriveInTenSeconds_IsUnavailable()
    {
        var handler = new FakeHandler(NeverRespondAsync);
        var downloading = DownloadAsync(CreateDownloader(handler));
        await handler.WaitForRequestsAsync(1);

        _time.Advance(TimeSpan.FromSeconds(10) - TimeSpan.FromMilliseconds(1));
        downloading.IsCompleted.Should().BeFalse();
        _time.Advance(TimeSpan.FromSeconds(10));

        (await WithinGuard(downloading)).Failure.Should().Be(PosterImageDownloadFailure.Unavailable);
    }

    [Fact]
    public async Task DownloadAsync_WhenContentStallsPastTimeout_IsUnavailable()
    {
        var content = new StalledStream();
        var handler = new FakeHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(content) }));
        var downloading = DownloadAsync(CreateDownloader(handler));
        await content.ReadStarted.WaitAsync(TimeSpan.FromSeconds(5));

        _time.Advance(TimeSpan.FromSeconds(10));

        (await WithinGuard(downloading)).Failure.Should().Be(PosterImageDownloadFailure.Unavailable);
    }

    [Fact]
    public async Task DownloadAsync_WhenCallerCancels_ThrowsOperationCanceled()
    {
        var handler = new FakeHandler(NeverRespondAsync);
        using var cancellation = new CancellationTokenSource();
        var downloading = DownloadAsync(CreateDownloader(handler), cancellation.Token);
        await handler.WaitForRequestsAsync(1);

        await cancellation.CancelAsync();

        var act = () => WithinGuard(downloading);
        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    [Fact]
    public async Task DownloadAsync_WhenFourDownloadsAreRunning_FifthWaitsForASlot()
    {
        var gates = new List<TaskCompletionSource<HttpResponseMessage>>();
        var handler = new FakeHandler((_, cancellationToken) =>
        {
            var gate = new TaskCompletionSource<HttpResponseMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
            lock (gates)
            {
                gates.Add(gate);
            }

            return gate.Task.WaitAsync(cancellationToken);
        });
        var downloader = CreateDownloader(handler);
        var downloads = Enumerable.Range(0, 5).Select(_ => DownloadAsync(downloader)).ToList();
        await handler.WaitForRequestsAsync(4);
        await Task.Delay(200);
        handler.Requests.Should().HaveCount(4);

        gates[0].SetResult(Ok(Image));

        await handler.WaitForRequestsAsync(5);
        foreach (var gate in gates.Skip(1))
        {
            gate.SetResult(Ok(Image));
        }

        var results = await WithinGuard(Task.WhenAll(downloads));
        results.Should().OnlyContain(result => result.Failure == null);
    }

    [Fact]
    public async Task DownloadAsync_WhenWaitingForSlotPastTimeout_IsUnavailableWithoutRequest()
    {
        var handler = new FakeHandler(NeverRespondAsync);
        var downloader = CreateDownloader(handler);
        using var cancellation = new CancellationTokenSource();
        var running = Enumerable.Range(0, 4).Select(_ => DownloadAsync(downloader, cancellation.Token)).ToList();
        await handler.WaitForRequestsAsync(4);
        var waiting = DownloadAsync(downloader);

        // 只讓第 5 個的逾時到期：全部一起推進時，前 4 個釋放的名額可能讓第 5 個先送出。
        _time.FireLatestTimer();

        (await WithinGuard(waiting)).Failure.Should().Be(PosterImageDownloadFailure.Unavailable);
        handler.Requests.Should().HaveCount(4);
        await cancellation.CancelAsync();
        var act = () => Task.WhenAll(running).WaitAsync(TimeSpan.FromSeconds(5));
        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    public static TheoryData<string, Func<Task<HttpResponseMessage>>, string> Failures => new()
    {
        { "status", () => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound)), "HttpStatus" },
        { "redirect", () => Task.FromResult(Redirect("http://images.example.com/secret-path")), "RedirectNotAllowed" },
        { "request", () => throw new HttpRequestException($"cannot reach {PosterUri}"), "HttpRequestException" },
        { "io", () => throw new IOException($"broken {PosterUri}"), "IOException" },
        { "uri", () => throw new UriFormatException($"bad host {PosterUri}"), "UriFormatException" },
        { "size", () => Task.FromResult(Ok(new byte[MaxSize + 1])), "TooLarge" },
    };

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(
        string caseName, Func<Task<HttpResponseMessage>> respond, string category)
    {
        var handler = new FakeHandler((_, _) => respond());

        var download = await WithinGuard(DownloadAsync(CreateDownloader(handler)));

        download.Content.Should().BeNull(caseName);
        _logger.Messages.Should().ContainSingle(caseName).Which.Should().Contain(category)
            .And.NotContain("secret-path").And.NotContain("secret-query");
    }

    // PIH-FETCH-006：正式 handler 的設定逐項斷言。
    [Fact]
    public void ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression()
    {
        using var handler = PosterDownloadHandlerFactory.Create();

        handler.UseProxy.Should().BeFalse();
        handler.UseCookies.Should().BeFalse();
        handler.AllowAutoRedirect.Should().BeFalse();
        handler.ActivityHeadersPropagator.Should().BeNull();
        handler.AutomaticDecompression.Should().Be(DecompressionMethods.None);
        handler.MaxResponseDrainSize.Should().Be(0);
    }

    // PIH-FETCH-006：以正式 handler 實際送到線路上的標頭為準；追蹤標頭是在 handler 內部加上的，假的 handler 看不到。
    [Fact]
    public async Task ProductionHandler_WhenActivityIsRunningAndCookieWasSet_SendsNoIdentifyingHeaders()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        var connector = new PublicAddressConnector(
            (_, _) => Task.FromResult(new[] { IPAddress.Parse("93.184.216.34") }),
            async (_, cancellationToken) =>
            {
                var client = new TcpClient();
                await client.ConnectAsync(IPAddress.Loopback, port, cancellationToken);
                return client.GetStream();
            });
        var serving = ServeAsync(listener, requestCount: 2);
        var downloader = new PosterImageDownloader(PosterDownloadHandlerFactory.Create(connector), TimeProvider.System, _logger);
        using var activity = new Activity("poster-test").Start();

        for (var request = 0; request < 2; request++)
        {
            var download = await WithinGuard(downloader.DownloadAsync(new Uri("http://images.example.com/poster.png"), MaxSize, default));
            download.Failure.Should().BeNull();
        }

        var requests = await serving.WaitAsync(TimeSpan.FromSeconds(5));
        foreach (var headers in requests)
        {
            var names = headers.Split("\r\n").Skip(1).Where(line => line.Contains(':'))
                .Select(line => line[..line.IndexOf(':')].ToLowerInvariant()).ToList();
            names.Should().NotContain(["cookie", "authorization", "referer", "traceparent", "tracestate", "request-id", "baggage"]);
            headers.Should().Contain("Accept-Encoding: identity").And.Contain("User-Agent: ");
        }
    }

    // PIH-FETCH-005：正式 DI 接線必須帶位址防護。直接呼叫下載器可繞過只允許 443 的網址規則，
    // 讓本機監聽端在沒有防護時確實收得到請求。
    [Fact]
    public async Task AddPosterImageStorage_WhenTargetIsLoopback_DownloaderDoesNotConnect()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        var serving = ServeAsync(listener, requestCount: 1);
        await using var services = new ServiceCollection()
            .AddLogging()
            .AddPosterImageStorage(new ConfigurationBuilder().Build())
            .BuildServiceProvider();
        var downloader = services.GetRequiredService<IPosterImageDownloader>();

        var download = await WithinGuard(downloader.DownloadAsync(new Uri($"http://127.0.0.1:{port}/poster.png"), MaxSize, default));

        download.Failure.Should().Be(PosterImageDownloadFailure.Unavailable);
        serving.IsCompleted.Should().BeFalse("防護生效時不會有任何請求送到監聽端");
    }

    private static async Task<List<string>> ServeAsync(TcpListener listener, int requestCount)
    {
        var requests = new List<string>();
        while (requests.Count < requestCount)
        {
            using var client = await listener.AcceptTcpClientAsync();
            var stream = client.GetStream();
            var buffer = new byte[8192];
            var received = new StringBuilder();
            while (!received.ToString().Contains("\r\n\r\n"))
            {
                var read = await stream.ReadAsync(buffer);
                if (read == 0)
                {
                    break;
                }

                received.Append(Encoding.ASCII.GetString(buffer, 0, read));
            }

            requests.Add(received.ToString());
            await stream.WriteAsync(Encoding.ASCII.GetBytes(
                "HTTP/1.1 200 OK\r\nSet-Cookie: id=1; Path=/\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok"));
        }

        return requests;
    }

    private static async Task<HttpResponseMessage> NeverRespondAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
        throw new UnreachableException();
    }

    private sealed class FakeHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond) : HttpMessageHandler
    {
        public List<Uri> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            lock (Requests)
            {
                Requests.Add(request.RequestUri!);
            }

            return respond(request, cancellationToken);
        }

        public async Task WaitForRequestsAsync(int count)
        {
            var deadline = Stopwatch.StartNew();
            while (Requests.Count < count)
            {
                if (deadline.Elapsed > TimeSpan.FromSeconds(5))
                {
                    throw new TimeoutException($"只收到 {Requests.Count} 個請求，預期 {count} 個。");
                }

                await Task.Delay(10);
            }
        }
    }

    private sealed class EndlessStream(long? declaredLength, long totalLength = long.MaxValue) : Stream
    {
        public long BytesRead { get; private set; }
        public int LargestReadBuffer { get; private set; }

        public HttpResponseMessage ToResponse()
        {
            var content = new StreamContent(this);
            content.Headers.ContentLength = declaredLength;
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
        }

        public override int Read(byte[] buffer, int offset, int count)
        {
            LargestReadBuffer = Math.Max(LargestReadBuffer, count);
            var read = (int)Math.Min(count, totalLength - BytesRead);
            BytesRead += read;
            return read;
        }

        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }

    private sealed class StalledStream : MemoryStream
    {
        private readonly TaskCompletionSource _readStarted = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public Task ReadStarted => _readStarted.Task;

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            _readStarted.TrySetResult();
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return 0;
        }

        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken)
            => ReadAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();
    }

    private sealed class ControllableTimeProvider : TimeProvider
    {
        private readonly List<ControllableTimer> _timers = [];

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
        {
            var timer = new ControllableTimer(callback, state, dueTime);
            lock (_timers)
            {
                _timers.Add(timer);
            }

            return timer;
        }

        // 以各計時器的到期長度比對，不累加時間：Advance(n) 代表「距離建立已過 n」。
        public void Advance(TimeSpan elapsed)
        {
            foreach (var timer in Snapshot().Where(timer => timer.DueTime <= elapsed))
            {
                timer.Fire();
            }
        }

        public void FireLatestTimer() => Snapshot()[^1].Fire();

        private List<ControllableTimer> Snapshot()
        {
            lock (_timers)
            {
                return [.. _timers];
            }
        }

        private sealed class ControllableTimer(TimerCallback callback, object? state, TimeSpan dueTime) : ITimer
        {
            private bool _isDisposed;

            public TimeSpan DueTime { get; private set; } = dueTime;

            public void Fire()
            {
                if (!_isDisposed)
                {
                    callback(state);
                }
            }

            public bool Change(TimeSpan dueTime, TimeSpan period)
            {
                DueTime = dueTime;
                return true;
            }

            public void Dispose() => _isDisposed = true;

            public ValueTask DisposeAsync()
            {
                Dispose();
                return ValueTask.CompletedTask;
            }
        }
    }

    private sealed class CapturingLogger : ILogger<PosterImageDownloader>
    {
        public List<string> Messages { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            => Messages.Add(formatter(state, exception) + exception);
    }
}
