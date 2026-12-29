using System.Collections.Concurrent;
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
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Domain.Events;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.WebApi.BackgroundServices;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Posters;

// poster-rehosting PIH-BACKFILL-001～006、PIH-LIMIT-003。
public class PosterImageBackfillTests
{
    private static byte[] Png(byte marker) => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, marker];

    private sealed class ScriptedDownloader : IPosterImageDownloader
    {
        private volatile Func<Uri, CancellationToken, Task<PosterImageDownload>> _respond =
            (_, _) => Task.FromResult(new PosterImageDownload(Png(1), null));

        public ConcurrentQueue<Uri> Calls { get; } = new();

        public Func<Uri, CancellationToken, Task<PosterImageDownload>> Respond
        {
            set => _respond = value;
        }

        public Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken)
        {
            Calls.Enqueue(url);
            return _respond(url, cancellationToken);
        }
    }

    private sealed class Faults
    {
        public byte? FailAddForMarker { get; set; }

        public bool FailPendingQuery { get; set; }
    }

    private sealed class FaultingRepository(IPosterImageRepository inner, Faults faults) : IPosterImageRepository
    {
        public void Add(PosterImage image)
        {
            if (image.Content[^1] == faults.FailAddForMarker)
            {
                throw new InvalidOperationException("模擬儲存失敗");
            }

            inner.Add(image);
        }

        public Task<PosterImageMetadata?> GetPublicMetadataAsync(Guid imageId, CancellationToken cancellationToken)
            => inner.GetPublicMetadataAsync(imageId, cancellationToken);

        public Task<PosterImage?> GetPublicByIdAsync(Guid imageId, CancellationToken cancellationToken)
            => inner.GetPublicByIdAsync(imageId, cancellationToken);

        public Task<PosterImage?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
            => inner.GetByEventIdAsync(eventId, cancellationToken);

        public Task<int> CountByOrganizerIdAsync(Guid organizerId, CancellationToken cancellationToken)
            => inner.CountByOrganizerIdAsync(organizerId, cancellationToken);

        public Task<IReadOnlyList<PendingPosterImage>> GetPendingPosterImagesAsync(CancellationToken cancellationToken)
            => faults.FailPendingQuery
                ? throw new InvalidOperationException("模擬查詢失敗")
                : inner.GetPendingPosterImagesAsync(cancellationToken);
    }

    private sealed class BackfillFactory(Dictionary<string, string?>? settings = null) : CustomWebApplicationFactory
    {
        public ScriptedDownloader Downloader { get; } = new();

        public Faults Faults { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            if (settings is not null)
            {
                builder.ConfigureAppConfiguration((_, configBuilder) => configBuilder.AddInMemoryCollection(settings));
            }

            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IPosterImageDownloader>();
                services.AddSingleton<IPosterImageDownloader>(Downloader);
                services.RemoveAll<IPosterImageRepository>();
                services.AddScoped<IPosterImageRepository>(sp =>
                    new FaultingRepository(new PosterImageRepository(sp.GetRequiredService<ApplicationDbContext>()), Faults));
            });
        }
    }

    private sealed record Seeder(BackfillFactory Factory, HttpClient Organizer, Guid VenueId, Guid SeatMapId)
    {
        public async Task<Guid> CreateEventAsync(string? posterUrl)
        {
            var response = await Organizer.PostAsJsonAsync("/api/admin/events",
                new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), VenueId, SeatMapId, PosterUrl: posterUrl));
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        }

        // 既有資料：建立時沒有海報，再直接寫入網址，模擬本功能上線前留下的資料列。
        public async Task<Guid> CreateLegacyEventAsync(string? posterUrl, int ageInDays = 0)
        {
            var eventId = await CreateEventAsync(null);
            var createdAtUtc = DateTime.UtcNow.AddDays(-ageInDays);
            await Factory.QueryAsync(db => db.Database.ExecuteSqlInterpolatedAsync(
                $"""UPDATE "Events" SET "PosterUrl" = {posterUrl}, "CreatedAtUtc" = {createdAtUtc} WHERE "Id" = {eventId}"""));
            return eventId;
        }
    }

    private static async Task<Seeder> CreateSeederAsync(BackfillFactory factory)
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var venueResponse = await client.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Poster Venue"));
        var venueId = (await venueResponse.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        var seatMapResponse = await client.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")]));
        var seatMapId = (await seatMapResponse.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        return new Seeder(factory, client, venueId, seatMapId);
    }

    private static async Task WithFactoryAsync(Func<BackfillFactory, Seeder, Task> test, Dictionary<string, string?>? settings = null)
    {
        var factory = new BackfillFactory(settings);
        await factory.InitializeAsync();
        try
        {
            await test(factory, await CreateSeederAsync(factory));
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    private static PosterImageBackfillService CreateService(BackfillFactory factory, ILogger<PosterImageBackfillService> logger)
        => new(factory.Services.GetRequiredService<IServiceScopeFactory>(), logger);

    private static async Task<RecordingLogger<PosterImageBackfillService>> RunBackfillAsync(BackfillFactory factory)
    {
        var logger = new RecordingLogger<PosterImageBackfillService>();
        using var service = CreateService(factory, logger);
        await service.StartAsync(CancellationToken.None);
        await service.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(60));
        return logger;
    }

    private static Task<List<Event>> ReadEventsAsync(BackfillFactory factory)
        => factory.QueryAsync(db => db.Events.AsNoTracking().ToListAsync());

    private static async Task<Guid?> ReadImageIdAsync(BackfillFactory factory, Guid eventId)
        => (await ReadEventsAsync(factory)).Single(e => e.Id == eventId).PosterImageId;

    private static Task<int> CountImagesAsync(BackfillFactory factory)
        => factory.QueryAsync(db => db.PosterImages.CountAsync());

    private static object? Property(RecordedLogEntry entry, string name)
        => entry.Properties.FirstOrDefault(p => p.Key == name).Value;

    private static (object?, object?, object?) ReadCompletionCounts(RecordingLogger<PosterImageBackfillService> logger)
    {
        var completion = logger.Entries.Should().ContainSingle(e => Property(e, "SucceededCount") != null).Which;
        return (Property(completion, "PendingCount"), Property(completion, "SucceededCount"), Property(completion, "FailedCount"));
    }

    private static void AssertStartLogged(RecordingLogger<PosterImageBackfillService> logger)
        => logger.Entries.Should().Contain(e => e.Level == LogLevel.Information && e.Message.Contains("started"));

    private static async Task<PosterImageDownload> NeverCompletesAsync(CancellationToken cancellationToken)
    {
        await Task.Delay(Timeout.Infinite, cancellationToken);
        throw new InvalidOperationException("unreachable");
    }

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        var deadline = DateTime.UtcNow.AddSeconds(20);
        while (!condition())
        {
            (DateTime.UtcNow < deadline).Should().BeTrue("等待同步點逾時");
            await Task.Delay(20);
        }
    }

    // PIH-BACKFILL-001
    [Fact]
    public Task Backfill_StoresOnlyUnstoredExternalPostersAndChangesNothingElse() => WithFactoryAsync(async (factory, seeder) =>
    {
        var shown = await seeder.CreateLegacyEventAsync("https://example.com/shown.png");
        var takenDown = await seeder.CreateLegacyEventAsync("https://example.com/taken-down.png");
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await admin.PatchAsJsonAsync($"/api/admin/posters/{takenDown}/take-down", new { reason = "圖片侵權" })).EnsureSuccessStatusCode();
        await seeder.CreateEventAsync("https://example.com/already-stored.png");
        await seeder.CreateLegacyEventAsync("/posters/a.jpg");
        await seeder.CreateLegacyEventAsync("http://example.com/plain.png");
        await seeder.CreateLegacyEventAsync(null);
        var before = await ReadEventsAsync(factory);
        factory.Downloader.Calls.Clear();

        await RunBackfillAsync(factory);

        factory.Downloader.Calls.Select(u => u.AbsoluteUri).Should().BeEquivalentTo(
            "https://example.com/shown.png", "https://example.com/taken-down.png");
        var after = await ReadEventsAsync(factory);
        after.Should().BeEquivalentTo(before, options => options.Excluding(e => e.PosterImageId));
        foreach (var original in before)
        {
            var current = after.Single(e => e.Id == original.Id);
            if (original.Id == shown || original.Id == takenDown)
            {
                current.PosterImageId.Should().NotBeNull();
            }
            else
            {
                current.PosterImageId.Should().Be(original.PosterImageId);
            }
        }

        (await CountImagesAsync(factory)).Should().Be(3);
    });

    // PIH-BACKFILL-002
    [Fact]
    public Task Backfill_WhenSomeEventsFail_ContinuesLogsEachAndRetriesNextTime() => WithFactoryAsync(async (factory, seeder) =>
    {
        // 依建立時間新到舊處理：下載失敗者最新、成功者最舊。
        var succeeding = await seeder.CreateLegacyEventAsync("https://example.com/ok-secret.png", ageInDays: 3);
        var saveFailing = await seeder.CreateLegacyEventAsync("https://example.com/save-secret.png", ageInDays: 2);
        var downloadFailing = await seeder.CreateLegacyEventAsync("https://example.com/download-secret.png", ageInDays: 1);
        factory.Downloader.Respond = (url, _) => Task.FromResult(url.AbsolutePath switch
        {
            "/download-secret.png" => new PosterImageDownload(null, PosterImageDownloadFailure.Unavailable),
            "/save-secret.png" => new PosterImageDownload(Png(2), null),
            _ => new PosterImageDownload(Png(1), null),
        });
        factory.Faults.FailAddForMarker = 2;

        var logger = await RunBackfillAsync(factory);

        factory.Downloader.Calls.Select(u => u.AbsolutePath).Should()
            .Equal("/download-secret.png", "/save-secret.png", "/ok-secret.png");
        (await ReadImageIdAsync(factory, succeeding)).Should().NotBeNull();
        (await ReadImageIdAsync(factory, saveFailing)).Should().BeNull();
        (await ReadImageIdAsync(factory, downloadFailing)).Should().BeNull();
        (await CountImagesAsync(factory)).Should().Be(1);
        var failures = logger.Entries.Where(e => e.Level >= LogLevel.Warning).ToList();
        failures.Select(e => (Property(e, "EventId"), Property(e, "FailureCategory")?.ToString())).Should()
            .Equal((downloadFailing, "Unavailable"), (saveFailing, "UnexpectedError"));
        logger.Entries.Should().NotContain(e =>
            e.Message.Contains("secret") || (e.Exception != null && e.Exception.ToString().Contains("secret")));
        AssertStartLogged(logger);
        ReadCompletionCounts(logger).Should().Be(((object?)3, (object?)1, (object?)2));

        factory.Downloader.Calls.Clear();
        var secondLogger = await RunBackfillAsync(factory);

        factory.Downloader.Calls.Select(u => u.AbsolutePath).Should().Equal("/download-secret.png", "/save-secret.png");
        ReadCompletionCounts(secondLogger).Should().Be(((object?)2, (object?)0, (object?)2));
    });

    // PIH-BACKFILL-002：沒有待處理者。
    [Fact]
    public Task Backfill_WhenNothingIsPending_StillLogsStartAndCompletion() => WithFactoryAsync(async (factory, _) =>
    {
        var logger = await RunBackfillAsync(factory);

        AssertStartLogged(logger);
        ReadCompletionCounts(logger).Should().Be(((object?)0, (object?)0, (object?)0));
    });

    // PIH-BACKFILL-003
    [Fact]
    public Task Backfill_WhenTwoInstancesRunTogether_StoresOneImage() => WithFactoryAsync(async (factory, seeder) =>
    {
        var eventId = await seeder.CreateLegacyEventAsync("https://example.com/a.png");
        var bothDownloading = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var downloads = 0;
        factory.Downloader.Respond = async (_, cancellationToken) =>
        {
            if (Interlocked.Increment(ref downloads) == 2)
            {
                bothDownloading.SetResult();
            }

            await bothDownloading.Task.WaitAsync(TimeSpan.FromSeconds(30), cancellationToken);
            return new PosterImageDownload(Png(1), null);
        };

        var loggers = await Task.WhenAll(RunBackfillAsync(factory), RunBackfillAsync(factory));

        downloads.Should().Be(2);
        (await ReadImageIdAsync(factory, eventId)).Should().NotBeNull();
        (await CountImagesAsync(factory)).Should().Be(1);
        foreach (var logger in loggers)
        {
            logger.Entries.Should().NotContain(e => e.Level >= LogLevel.Warning);
            ReadCompletionCounts(logger).Should().Be(((object?)1, (object?)1, (object?)0));
        }
    });

    // PIH-BACKFILL-004
    [Fact]
    public Task Backfill_WhenPendingQueryFails_StartsAndLogsError() => WithFactoryAsync(async (factory, _) =>
    {
        factory.Faults.FailPendingQuery = true;

        var logger = await RunBackfillAsync(factory);

        logger.Entries.Should().ContainSingle(e => e.Level == LogLevel.Error).Which.Exception.Should().NotBeNull();
        (await factory.CreateClient().GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.OK);
    });

    // PIH-BACKFILL-004（下載仍在進行）、005
    [Fact]
    public Task Backfill_WhenStoppedDuringDownload_StopsWithoutRecordingFailure() => WithFactoryAsync(async (factory, seeder) =>
    {
        var eventId = await seeder.CreateLegacyEventAsync("https://example.com/slow.png");
        factory.Downloader.Calls.Clear();
        factory.Downloader.Respond = (_, cancellationToken) => NeverCompletesAsync(cancellationToken);
        var logger = new RecordingLogger<PosterImageBackfillService>();
        using var service = CreateService(factory, logger);

        await service.StartAsync(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(5));
        await WaitUntilAsync(() => factory.Downloader.Calls.Count == 1);
        service.ExecuteTask!.IsCompleted.Should().BeFalse();
        (await factory.CreateClient().GetAsync("/api/events")).StatusCode.Should().Be(HttpStatusCode.OK);
        await service.StopAsync(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(10));

        service.ExecuteTask.IsCompleted.Should().BeTrue();
        service.ExecuteTask.IsFaulted.Should().BeFalse();
        logger.Entries.Should().NotContain(e => e.Level >= LogLevel.Warning);
        (await ReadImageIdAsync(factory, eventId)).Should().BeNull();
    });

    // PIH-BACKFILL-007：下載的是舊網址的圖，存下來會讓買家一直看到錯的海報，之後也不會重新下載。
    [Theory]
    [InlineData("https://example.com/new.png")]
    [InlineData(null)]
    public Task Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage(string? changedPosterUrl) => WithFactoryAsync(async (factory, seeder) =>
    {
        var eventId = await seeder.CreateLegacyEventAsync("https://example.com/old.png");
        factory.Downloader.Respond = async (_, _) =>
        {
            await factory.QueryAsync(db => db.Database.ExecuteSqlInterpolatedAsync(
                $"""UPDATE "Events" SET "PosterUrl" = {changedPosterUrl} WHERE "Id" = {eventId}"""));
            return new PosterImageDownload(Png(1), null);
        };

        var logger = await RunBackfillAsync(factory);

        (await ReadImageIdAsync(factory, eventId)).Should().BeNull();
        (await CountImagesAsync(factory)).Should().Be(0);
        var failure = logger.Entries.Should().ContainSingle(e => e.Level >= LogLevel.Warning).Which;
        Property(failure, "FailureCategory")?.ToString().Should().Be("PosterUrlChanged");
        ReadCompletionCounts(logger).Should().Be(((object?)1, (object?)0, (object?)1));
    });

    private static async Task<JsonElement> ReadPosterUrlAsync(HttpClient client, Guid eventId)
    {
        var page = await client.GetFromJsonAsync<JsonElement>("/api/events");
        return page.GetProperty("items").EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == eventId).GetProperty("posterUrl");
    }

    // PIH-BACKFILL-006
    [Fact]
    public Task Backfill_AfterListCacheExpires_BuyerSeesSiteHostedPoster() => WithFactoryAsync(async (factory, seeder) =>
    {
        var eventId = await seeder.CreateLegacyEventAsync("https://example.com/a.png");
        var anonymous = factory.CreateClient();
        (await ReadPosterUrlAsync(anonymous, eventId)).ValueKind.Should().Be(JsonValueKind.Null);

        await RunBackfillAsync(factory);
        // 補存不清除快取；移除快取項目等同 30 秒到期。
        await factory.Services.GetRequiredService<IQueryCache>().RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);

        var posterUrl = (await ReadPosterUrlAsync(anonymous, eventId)).GetString();
        posterUrl.Should().Be($"/api/posters/{await ReadImageIdAsync(factory, eventId)}");
        using var image = await anonymous.GetAsync(posterUrl);
        image.StatusCode.Should().Be(HttpStatusCode.OK);
        (await image.Content.ReadAsByteArrayAsync()).Should().Equal(Png(1));
    });

    // PIH-LIMIT-003
    [Fact]
    public Task Backfill_WhenOrganizerReachedImageCap_StillStoresExistingPoster() => WithFactoryAsync(
        async (factory, seeder) =>
        {
            await seeder.CreateEventAsync("https://example.com/stored.png");
            var legacy = await seeder.CreateLegacyEventAsync("https://example.com/legacy.png");

            await RunBackfillAsync(factory);

            (await ReadImageIdAsync(factory, legacy)).Should().NotBeNull();
            (await CountImagesAsync(factory)).Should().Be(2);
        },
        new Dictionary<string, string?> { ["PosterImageStorage:MaxImagesPerOrganizer"] = "1" });
}

file static class BackfillFactoryExtensions
{
    public static async Task<T> QueryAsync<T>(this CustomWebApplicationFactory factory, Func<ApplicationDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }
}
