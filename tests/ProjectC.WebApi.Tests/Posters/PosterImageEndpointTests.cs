using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Domain.Events;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Posters;

// poster-rehosting PIH-SERVE-001～008。
public class PosterImageEndpointTests
{
    private const string ExternalUrl = "https://example.com/poster.png";

    private sealed class SettingsFactory(Dictionary<string, string?> settings) : CustomWebApplicationFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureAppConfiguration((_, configBuilder) => configBuilder.AddInMemoryCollection(settings));
        }
    }

    // 以圖片讀取的查詢當同步點：進入後停住，直到測試放行。
    private sealed class ImageReadGate
    {
        private int _entered;

        public SemaphoreSlim Release { get; } = new(0);

        public int Entered => Volatile.Read(ref _entered);

        public async Task WaitAsync(CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _entered);
            await Release.WaitAsync(cancellationToken);
        }
    }

    private sealed class GatedPosterImageRepository(IPosterImageRepository inner, ImageReadGate gate) : IPosterImageRepository
    {
        public void Add(PosterImage image) => inner.Add(image);

        public async Task<PosterImageMetadata?> GetPublicMetadataAsync(Guid imageId, CancellationToken cancellationToken)
        {
            await gate.WaitAsync(cancellationToken);
            return await inner.GetPublicMetadataAsync(imageId, cancellationToken);
        }

        public Task<PosterImage?> GetPublicByIdAsync(Guid imageId, CancellationToken cancellationToken)
            => inner.GetPublicByIdAsync(imageId, cancellationToken);

        public async Task<PosterImage?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
        {
            await gate.WaitAsync(cancellationToken);
            return await inner.GetByEventIdAsync(eventId, cancellationToken);
        }

        public Task<int> CountByOrganizerIdAsync(Guid organizerId, CancellationToken cancellationToken)
            => inner.CountByOrganizerIdAsync(organizerId, cancellationToken);

        public Task<IReadOnlyList<PendingPosterImage>> GetPendingPosterImagesAsync(CancellationToken cancellationToken)
            => inner.GetPendingPosterImagesAsync(cancellationToken);
    }

    private sealed class GatedFactory : CustomWebApplicationFactory
    {
        public ImageReadGate Gate { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPosterImageRepository>();
                services.AddScoped<IPosterImageRepository>(sp =>
                    new GatedPosterImageRepository(new PosterImageRepository(sp.GetRequiredService<ApplicationDbContext>()), Gate));
            });
        }
    }

    private static async Task WithFactoryAsync<TFactory>(TFactory factory, Func<TFactory, Task> test) where TFactory : CustomWebApplicationFactory
    {
        await factory.InitializeAsync();
        try
        {
            await test(factory);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    private static Task WithFactoryAsync(Func<CustomWebApplicationFactory, Task> test) => WithFactoryAsync(new CustomWebApplicationFactory(), test);

    private sealed record Poster(Guid EventId, Guid ImageId, Guid OrganizerId)
    {
        public string PublicPath => $"/api/posters/{ImageId}";

        public string AdminPath => $"/api/admin/posters/{EventId}/image";
    }

    private static async Task<Guid> ReadCreatedIdAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
    }

    private static async Task<Poster> SeedPosterAsync(CustomWebApplicationFactory factory, string? posterUrl = ExternalUrl)
    {
        var (client, organizerId) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var venueId = await ReadCreatedIdAsync(await client.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Poster Venue")));
        var seatMapId = await ReadCreatedIdAsync(await client.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")])));
        var eventId = await ReadCreatedIdAsync(await client.PostAsJsonAsync(
            "/api/admin/events", new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), venueId, seatMapId, PosterUrl: posterUrl)));
        using var scope = factory.Services.CreateScope();
        var imageId = await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Events
            .Where(e => e.Id == eventId).Select(e => e.PosterImageId).SingleAsync();
        return new Poster(eventId, imageId ?? Guid.Empty, organizerId);
    }

    private static async Task<HttpResponseMessage> GetAsync(HttpClient client, string path, string? ifNoneMatch = null, string? tag = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (ifNoneMatch is not null)
        {
            request.Headers.TryAddWithoutValidation("If-None-Match", ifNoneMatch);
        }

        if (tag is not null)
        {
            request.Headers.Add(QueryCountingInterceptor.TagHeaderName, tag);
        }

        return await client.SendAsync(request);
    }

    private static async Task<Dictionary<string, string>> ReadProblemShapeAsync(HttpResponseMessage response)
    {
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        return problem.EnumerateObject().Where(p => p.Name != "traceId").ToDictionary(p => p.Name, p => p.Value.GetRawText());
    }

    private static async Task AssertImageAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.Should().Be("image/png");
        (await response.Content.ReadAsByteArrayAsync()).Should().Equal(FakePosterImageDownloader.Png);
    }

    private static void AssertNoStore(HttpResponseMessage response)
        => response.Headers.CacheControl!.NoStore.Should().BeTrue();

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(20);
        while (!condition())
        {
            (DateTime.UtcNow < deadline).Should().BeTrue("等待同步點逾時");
            await Task.Delay(20);
        }
    }

    // PIH-SERVE-001
    [Fact]
    public Task GetPoster_WhenShown_ReturnsStoredBytesWithCacheHeaders() => WithFactoryAsync(async factory =>
    {
        var poster = await SeedPosterAsync(factory);

        using var response = await factory.CreateClient().GetAsync(poster.PublicPath);

        await AssertImageAsync(response);
        response.Headers.ETag.Should().NotBeNull();
        response.Headers.CacheControl!.Private.Should().BeTrue();
        response.Headers.CacheControl.MaxAge.Should().Be(TimeSpan.FromSeconds(300));
    });

    // PIH-SERVE-002
    [Fact]
    public Task GetPoster_WhenETagMatches_Returns304WithoutReadingContent()
        => WithFactoryAsync(new QueryCountingWebApplicationFactory(), async factory =>
        {
            var poster = await SeedPosterAsync(factory);
            var anonymous = factory.CreateClient();
            var firstTag = Guid.NewGuid().ToString("N");
            using var first = await GetAsync(anonymous, poster.PublicPath, tag: firstTag);
            await AssertImageAsync(first);
            var secondTag = Guid.NewGuid().ToString("N");

            using var second = await GetAsync(anonymous, poster.PublicPath, first.Headers.ETag!.ToString(), secondTag);

            second.StatusCode.Should().Be(HttpStatusCode.NotModified);
            (await second.Content.ReadAsByteArrayAsync()).Should().BeEmpty();
            second.Headers.ETag.Should().Be(first.Headers.ETag);
            factory.QueryCounter.GetCommandTexts(firstTag).Should().Contain(sql => sql.Contains("\"Content\""));
            factory.QueryCounter.GetCommandTexts(secondTag).Should().NotBeEmpty()
                .And.NotContain(sql => sql.Contains("\"Content\""));
        });

    // PIH-SERVE-003、004
    [Fact]
    public Task GetPoster_WhenTakenDownOrMissing_Returns404NoStoreUntilRestored() => WithFactoryAsync(async factory =>
    {
        var poster = await SeedPosterAsync(factory);
        var anonymous = factory.CreateClient();
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        using var before = await anonymous.GetAsync(poster.PublicPath);
        await AssertImageAsync(before);
        (await admin.PatchAsJsonAsync($"/api/admin/posters/{poster.EventId}/take-down", new { reason = "圖片侵權" }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        using var plain = await anonymous.GetAsync(poster.PublicPath);
        using var conditional = await GetAsync(anonymous, poster.PublicPath, before.Headers.ETag!.ToString());
        using var missing = await anonymous.GetAsync($"/api/posters/{Guid.NewGuid()}");

        var shapes = new List<Dictionary<string, string>>();
        foreach (var response in new[] { plain, conditional, missing })
        {
            response.StatusCode.Should().Be(HttpStatusCode.NotFound);
            AssertNoStore(response);
            shapes.Add(await ReadProblemShapeAsync(response));
        }

        shapes[0]["title"].Should().Be("\"NotFound\"");
        shapes[1].Should().BeEquivalentTo(shapes[0]);
        shapes[2].Should().BeEquivalentTo(shapes[0]);

        (await admin.PatchAsync($"/api/admin/posters/{poster.EventId}/restore", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var restored = await anonymous.GetAsync(poster.PublicPath);
        await AssertImageAsync(restored);
    });

    // PIH-SERVE-005
    [Fact]
    public Task GetAdminImage_WhenTakenDownAndOrganizerSuspended_ReturnsImageNoStore() => WithFactoryAsync(async factory =>
    {
        var poster = await SeedPosterAsync(factory);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await admin.PatchAsJsonAsync($"/api/admin/posters/{poster.EventId}/take-down", new { reason = "圖片侵權" }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        using var takenDown = await admin.GetAsync(poster.AdminPath);
        (await admin.PatchAsync($"/api/admin/organizers/{poster.OrganizerId}/suspend", null)).EnsureSuccessStatusCode();
        using var suspended = await admin.GetAsync(poster.AdminPath);

        foreach (var response in new[] { takenDown, suspended })
        {
            await AssertImageAsync(response);
            AssertNoStore(response);
        }
    });

    // PIH-SERVE-006
    [Fact]
    public Task GetAdminImage_WhenNotAdminOrNothingStored_IsRejected() => WithFactoryAsync(async factory =>
    {
        var poster = await SeedPosterAsync(factory);
        var unstored = await SeedPosterAsync(factory, "/posters/a.jpg");
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var member = await OrganizerScopedTestData.CreateAuthenticatedMemberClientAsync(factory);

        (await factory.CreateClient().GetAsync(poster.AdminPath)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await member.GetAsync(poster.AdminPath)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        using var missingEvent = await admin.GetAsync($"/api/admin/posters/{Guid.NewGuid()}/image");
        using var missingImage = await admin.GetAsync(unstored.AdminPath);
        foreach (var response in new[] { missingEvent, missingImage })
        {
            response.StatusCode.Should().Be(HttpStatusCode.NotFound);
            (await ReadProblemShapeAsync(response))["title"].Should().Be("\"NotFound\"");
        }
    });

    private static Dictionary<string, string?> SmallLimit(string section) => new()
    {
        [$"{section}:PermitLimit"] = "2",
        // 視窗放長，避免測試途中重置。
        [$"{section}:WindowSeconds"] = "300",
    };

    // PIH-SERVE-007
    [Fact]
    public Task GetPoster_WhenImageQuotaIsExhausted_EventListStillResponds()
        => WithFactoryAsync(new SettingsFactory(SmallLimit("PosterImageRateLimiting")), async factory =>
        {
            var poster = await SeedPosterAsync(factory);
            var anonymous = factory.CreateClient();
            (await anonymous.GetAsync(poster.PublicPath)).StatusCode.Should().Be(HttpStatusCode.OK);
            (await anonymous.GetAsync(poster.PublicPath)).StatusCode.Should().Be(HttpStatusCode.OK);

            using var rejected = await anonymous.GetAsync(poster.PublicPath);

            rejected.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
            (await anonymous.GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.OK);
        });

    // PIH-SERVE-007 的反向。
    [Fact]
    public Task GetPoster_WhenPublicReadQuotaIsExhausted_ImageStillResponds()
        => WithFactoryAsync(new SettingsFactory(SmallLimit("PublicReadRateLimiting")), async factory =>
        {
            var poster = await SeedPosterAsync(factory);
            var anonymous = factory.CreateClient();
            (await anonymous.GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await anonymous.GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await anonymous.GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);

            (await anonymous.GetAsync(poster.PublicPath)).StatusCode.Should().Be(HttpStatusCode.OK);
        });

    // PIH-SERVE-008：兩個圖片端點合計 8 個。
    [Fact]
    public Task GetPoster_WhenEightImageRequestsAreInFlight_NinthWaitsAndOtherEndpointsRespond()
        => WithFactoryAsync(new GatedFactory(), async factory =>
        {
            var poster = await SeedPosterAsync(factory);
            var anonymous = factory.CreateClient();
            var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
            var gate = factory.Gate;
            var inFlight = Enumerable.Range(0, 4).Select(_ => anonymous.GetAsync(poster.PublicPath))
                .Concat(Enumerable.Range(0, 4).Select(_ => admin.GetAsync(poster.AdminPath)))
                .ToList();
            try
            {
                await WaitUntilAsync(() => gate.Entered == 8);
                var ninth = anonymous.GetAsync(poster.PublicPath);
                using var list = await anonymous.GetAsync("/api/events").WaitAsync(TimeSpan.FromSeconds(20));
                await Task.Delay(500);

                list.StatusCode.Should().Be(HttpStatusCode.OK);
                gate.Entered.Should().Be(8);
                ninth.IsCompleted.Should().BeFalse();

                gate.Release.Release(1);
                await WaitUntilAsync(() => gate.Entered == 9);
                gate.Release.Release(100);
                (await ninth.WaitAsync(TimeSpan.FromSeconds(20))).StatusCode.Should().Be(HttpStatusCode.OK);
            }
            finally
            {
                gate.Release.Release(100);
            }

            (await Task.WhenAll(inFlight)).Should().OnlyContain(r => r.StatusCode == HttpStatusCode.OK);
        });

    // PIH-SERVE-008：排隊上限 200。
    [Fact]
    public Task GetPoster_WhenQueueIsFull_Returns429WithoutRetryAfter()
        => WithFactoryAsync(new GatedFactory(), async factory =>
        {
            var poster = await SeedPosterAsync(factory);
            var anonymous = factory.CreateClient();
            var gate = factory.Gate;
            var inFlight = Enumerable.Range(0, 8).Select(_ => anonymous.GetAsync(poster.PublicPath)).ToList();
            List<Task<HttpResponseMessage>> waiting = [];
            try
            {
                await WaitUntilAsync(() => gate.Entered == 8);
                waiting = Enumerable.Range(0, 201).Select(_ => anonymous.GetAsync(poster.PublicPath)).ToList();

                var rejected = await Task.WhenAny(waiting).WaitAsync(TimeSpan.FromSeconds(20));
                await Task.Delay(500);

                (await rejected).StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
                (await rejected).Headers.Contains("Retry-After").Should().BeFalse();
                waiting.Count(task => task.IsCompleted).Should().Be(1);
                gate.Entered.Should().Be(8);
            }
            finally
            {
                gate.Release.Release(1000);
            }

            var statuses = (await Task.WhenAll(inFlight.Concat(waiting))).Select(r => r.StatusCode).ToList();
            statuses.Count(status => status == HttpStatusCode.OK).Should().Be(208);
        });
}
