using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Infrastructure.Posters;

namespace ProjectC.WebApi.Tests.TestSupport;

// 假的圖片來源：保留真正的下載器，只把對外的 HTTP 連線換掉。
public sealed class StubPosterSource : HttpMessageHandler
{
    public ConcurrentQueue<Uri> Requests { get; } = new();

    public Func<CancellationToken, Task<HttpResponseMessage>> Respond { get; set; } =
        _ => Task.FromResult(Image(FakePosterImageDownloader.Png));

    public static HttpResponseMessage Image(byte[] content, string declaredContentType = "image/png")
    {
        var response = new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(content) };
        response.Content.Headers.ContentType = new MediaTypeHeaderValue(declaredContentType);
        return response;
    }

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Requests.Enqueue(request.RequestUri!);
        return Respond(cancellationToken);
    }
}

public sealed class StubPosterSourceWebApplicationFactory : CustomWebApplicationFactory
{
    public StubPosterSource Source { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);

        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<IPosterImageDownloader>();
            services.AddSingleton<IPosterImageDownloader>(sp => new PosterImageDownloader(
                Source, TimeProvider.System, sp.GetRequiredService<ILogger<PosterImageDownloader>>()));
        });
    }
}
