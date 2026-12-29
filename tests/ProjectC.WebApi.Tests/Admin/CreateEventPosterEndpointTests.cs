using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Organizers.SwitchOrganizerContext;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Domain.Events;
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Admin;

// poster-rehosting PIH-CREATE：HTTP＋真實資料庫＋真正的下載器（只換掉對外連線）。
public class CreateEventPosterEndpointTests
{
    private const string ExternalUrl = "https://example.com/poster.png";
    private const int MaxSizeInBytes = 2 * 1024 * 1024;

    private static async Task WithFactoryAsync(Func<StubPosterSourceWebApplicationFactory, Task> test)
    {
        var factory = new StubPosterSourceWebApplicationFactory();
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

    private static async Task<T> QueryDatabaseAsync<T>(CustomWebApplicationFactory factory, Func<ApplicationDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    private static Task<(int Events, int Images)> CountAsync(CustomWebApplicationFactory factory)
        => QueryDatabaseAsync(factory, async db => (await db.Events.CountAsync(), await db.PosterImages.CountAsync()));

    private static byte[] PngOfSize(int size)
    {
        var content = new byte[size];
        FakePosterImageDownloader.Png.CopyTo(content, 0);
        content[^1] = 0x7F;
        return content;
    }

    private static async Task<(HttpClient Client, Guid VenueId, Guid SeatMapId)> CreateOrganizerAsync(CustomWebApplicationFactory factory)
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (venueId, seatMapId) = await CreateSeatMapAsync(client);
        return (client, venueId, seatMapId);
    }

    private static async Task<(Guid VenueId, Guid SeatMapId)> CreateSeatMapAsync(HttpClient client)
    {
        var venueResponse = await client.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Poster Venue"));
        venueResponse.EnsureSuccessStatusCode();
        var venueId = (await venueResponse.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        var seatMapResponse = await client.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")]));
        seatMapResponse.EnsureSuccessStatusCode();
        return (venueId, (await seatMapResponse.Content.ReadFromJsonAsync<CreatedResponse>())!.Id);
    }

    private static Task<HttpResponseMessage> CreateEventAsync(HttpClient client, Guid venueId, Guid seatMapId, string? posterUrl)
        => client.PostAsJsonAsync(
            "/api/admin/events",
            new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), venueId, seatMapId, PosterUrl: posterUrl));

    private static async Task<(Event Event, PosterImage? Image)> ReadCreatedAsync(CustomWebApplicationFactory factory, HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
        return await QueryDatabaseAsync(factory, async db =>
        {
            var @event = await db.Events.AsNoTracking().SingleAsync(e => e.Id == id);
            var image = await db.PosterImages.AsNoTracking().SingleOrDefaultAsync(i => i.Id == @event.PosterImageId);
            return (@event, image);
        });
    }

    private static async Task<JsonElement> ReadProblemAsync(HttpResponseMessage response, HttpStatusCode status, string title)
    {
        response.StatusCode.Should().Be(status);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be(title);
        return problem;
    }

    // PIH-CREATE-001
    [Fact]
    public Task CreateEvent_WithExternalPosterDeclaredAsText_StoresIdenticalBytesAsPng() => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);
        var content = PngOfSize(4096);
        factory.Source.Respond = _ => Task.FromResult(StubPosterSource.Image(content, "text/plain"));

        using var response = await CreateEventAsync(client, venueId, seatMapId, $"  {ExternalUrl}  ");

        var (@event, image) = await ReadCreatedAsync(factory, response);
        @event.PosterUrl.Should().Be(ExternalUrl);
        image.Should().NotBeNull();
        image!.ContentType.Should().Be("image/png");
        image.Content.Should().Equal(content);
        factory.Source.Requests.Should().Equal(new Uri(ExternalUrl));
    });

    // PIH-CREATE-003
    [Fact]
    public Task CreateEvent_WithPosterAtAndOverTwoMegabytes_AcceptsOnlyTheLimit() => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);
        factory.Source.Respond = _ => Task.FromResult(StubPosterSource.Image(PngOfSize(MaxSizeInBytes)));
        using var accepted = await CreateEventAsync(client, venueId, seatMapId, ExternalUrl);
        var (_, image) = await ReadCreatedAsync(factory, accepted);
        image!.Content.Should().HaveCount(MaxSizeInBytes);

        factory.Source.Respond = _ => Task.FromResult(StubPosterSource.Image(PngOfSize(MaxSizeInBytes + 1)));
        using var rejected = await CreateEventAsync(client, venueId, seatMapId, ExternalUrl);

        var problem = await ReadProblemAsync(rejected, HttpStatusCode.BadRequest, "Validation");
        problem.GetProperty("detail").GetString().Should().Be("海報檔案不可超過 2 MB。");
        (await CountAsync(factory)).Should().Be((1, 1));
    });

    // PIH-CREATE-004
    [Theory]
    [InlineData("connect")]
    [InlineData("status")]
    public Task CreateEvent_WhenPosterCannotBeFetched_ReturnsDetailOnlyAndCreatesNothing(string failure) => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);
        factory.Source.Respond = failure == "connect"
            ? _ => throw new HttpRequestException("connection refused")
            : _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));

        using var response = await CreateEventAsync(client, venueId, seatMapId, ExternalUrl);

        var problem = await ReadProblemAsync(response, HttpStatusCode.BadRequest, "Validation");
        problem.GetProperty("detail").GetString().Should().Be("無法下載海報，請確認網址可公開開啟，或稍後再試。");
        problem.TryGetProperty("errors", out _).Should().BeFalse();
        (await CountAsync(factory)).Should().Be((0, 0));
    });

    // PIH-CREATE-005
    [Theory]
    [InlineData("https://example.com:8443/a.jpg")]
    [InlineData("https://\u200D.com/x.jpg")]
    [InlineData("https://example.com\u3000/a.jpg")]
    [InlineData("/\t/evil.com/a.jpg")]
    public Task CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(string posterUrl) => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);

        using var response = await CreateEventAsync(client, venueId, seatMapId, posterUrl);

        var problem = await ReadProblemAsync(response, HttpStatusCode.BadRequest, "Validation");
        problem.GetProperty("errors").TryGetProperty("posterUrl", out _).Should().BeTrue();
        factory.Source.Requests.Should().BeEmpty();
        (await CountAsync(factory)).Should().Be((0, 0));
    });

    // PIH-CREATE-006
    [Theory]
    [InlineData("/posters/a.jpg", "/posters/a.jpg")]
    [InlineData("   ", null)]
    [InlineData(null, null)]
    public Task CreateEvent_WithSitePathOrNoPoster_DoesNotDownload(string? posterUrl, string? expected) => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);

        using var response = await CreateEventAsync(client, venueId, seatMapId, posterUrl);

        var (@event, image) = await ReadCreatedAsync(factory, response);
        @event.PosterUrl.Should().Be(expected);
        image.Should().BeNull();
        factory.Source.Requests.Should().BeEmpty();
    });

    // PIH-CREATE-008：下載途中座位圖被修改，下載成功的圖片不可留下。
    [Fact]
    public Task CreateEvent_WhenSeatMapChangesDuringDownload_ReturnsConflictAndKeepsNothing() => WithFactoryAsync(async factory =>
    {
        var (client, venueId, seatMapId) = await CreateOrganizerAsync(factory);
        factory.Source.Respond = async cancellationToken =>
        {
            await QueryDatabaseAsync(factory, db => db.Database.ExecuteSqlAsync(
                $"""UPDATE "SeatMaps" SET "Version" = "Version" + 1 WHERE "Id" = {seatMapId}""", cancellationToken));
            return StubPosterSource.Image(FakePosterImageDownloader.Png);
        };

        using var response = await CreateEventAsync(client, venueId, seatMapId, ExternalUrl);

        await ReadProblemAsync(response, HttpStatusCode.Conflict, "Conflict");
        factory.Source.Requests.Should().ContainSingle();
        (await CountAsync(factory)).Should().Be((0, 0));
    });
}
