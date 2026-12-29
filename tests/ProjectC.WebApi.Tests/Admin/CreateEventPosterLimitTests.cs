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
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Admin;

// poster-rehosting PIH-LIMIT-001、002。
public class CreateEventPosterLimitTests
{
    private const string ExternalUrl = "https://example.com/poster.png";
    private const string CapMessage = "存到本站的海報已達上限，請不填海報建立活動，或聯絡平台管理員。";

    private sealed class SmallLimitFactory(string key, string value) : CustomWebApplicationFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);

            builder.ConfigureAppConfiguration((_, configBuilder) => configBuilder.AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    [key] = value,
                    // 視窗放長，避免測試途中重置。
                    ["CreateEventRateLimiting:WindowSeconds"] = "300",
                }));
        }
    }

    private static async Task WithFactoryAsync(string key, string value, Func<CustomWebApplicationFactory, Task> test)
    {
        var factory = new SmallLimitFactory(key, value);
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

    private static Task<HttpResponseMessage> CreateEventAsync(HttpClient client, (Guid VenueId, Guid SeatMapId) seatMap, string? posterUrl)
        => client.PostAsJsonAsync(
            "/api/admin/events",
            new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), seatMap.VenueId, seatMap.SeatMapId, PosterUrl: posterUrl));

    private static async Task<HttpClient> CreateSecondMemberClientAsync(CustomWebApplicationFactory factory, Guid organizerId)
    {
        var email = AuthTestHelper.NewEmail();
        var tokens = await AuthTestHelper.RegisterAndLoginAsync(factory.CreateClient(), email);
        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var member = await dbContext.Members.SingleAsync(m => m.Email == email);
            dbContext.OrganizerMembers.Add(new OrganizerMember(Guid.NewGuid(), organizerId, member.Id, OrganizerMemberRole.Owner));
            await dbContext.SaveChangesAsync();
        }

        var switchClient = factory.CreateClient();
        switchClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        var switchResponse = await switchClient.PostAsJsonAsync(
            $"/api/organizers/{organizerId}/switch-context", new SwitchOrganizerContextRequest(tokens.RefreshToken));
        switchResponse.EnsureSuccessStatusCode();
        var switchResult = (await switchResponse.Content.ReadFromJsonAsync<SwitchOrganizerContextResultDto>())!;

        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", switchResult.AccessToken);
        return client;
    }

    private static async Task<int> CountEventsAsync(CustomWebApplicationFactory factory)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Events.CountAsync();
    }

    // PIH-LIMIT-001
    [Fact]
    public Task CreateEvent_WhenOrganizerMembersExceedLimit_Returns429WithoutDownloadingAndLeavesOthersAlone()
        => WithFactoryAsync("CreateEventRateLimiting:PermitLimit", "2", async factory =>
        {
            var downloader = factory.Services.GetRequiredService<FakePosterImageDownloader>();
            var (first, organizerId) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
            var seatMap = await CreateSeatMapAsync(first);
            var second = await CreateSecondMemberClientAsync(factory, organizerId);
            (await CreateEventAsync(first, seatMap, ExternalUrl)).StatusCode.Should().Be(HttpStatusCode.Created);
            (await CreateEventAsync(second, seatMap, ExternalUrl)).StatusCode.Should().Be(HttpStatusCode.Created);

            using var rejected = await CreateEventAsync(second, seatMap, ExternalUrl);

            rejected.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
            rejected.Headers.Contains("Retry-After").Should().BeTrue();
            downloader.Calls.Should().HaveCount(2);
            (await CountEventsAsync(factory)).Should().Be(2);
            // 建立活動的額度用完不影響建立座位圖。
            await CreateSeatMapAsync(first);
            var (other, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
            var otherSeatMap = await CreateSeatMapAsync(other);
            (await CreateEventAsync(other, otherSeatMap, ExternalUrl)).StatusCode.Should().Be(HttpStatusCode.Created);
        });

    // PIH-LIMIT-002
    [Fact]
    public Task CreateEvent_WhenOrganizerReachedImageCap_RejectsExternalPosterBeforeDownloading()
        => WithFactoryAsync("PosterImageStorage:MaxImagesPerOrganizer", "1", async factory =>
        {
            var downloader = factory.Services.GetRequiredService<FakePosterImageDownloader>();
            var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
            var seatMap = await CreateSeatMapAsync(client);
            (await CreateEventAsync(client, seatMap, ExternalUrl)).StatusCode.Should().Be(HttpStatusCode.Created);

            using var rejected = await CreateEventAsync(client, seatMap, ExternalUrl);

            rejected.StatusCode.Should().Be(HttpStatusCode.Conflict);
            var problem = await rejected.Content.ReadFromJsonAsync<JsonElement>();
            problem.GetProperty("title").GetString().Should().Be("Conflict");
            problem.GetProperty("detail").GetString().Should().Be(CapMessage);
            downloader.Calls.Should().HaveCount(1);
            (await CountEventsAsync(factory)).Should().Be(1);
            (await CreateEventAsync(client, seatMap, "/posters/a.jpg")).StatusCode.Should().Be(HttpStatusCode.Created);
            (await CreateEventAsync(client, seatMap, null)).StatusCode.Should().Be(HttpStatusCode.Created);
            var (other, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
            var otherSeatMap = await CreateSeatMapAsync(other);
            (await CreateEventAsync(other, otherSeatMap, ExternalUrl)).StatusCode.Should().Be(HttpStatusCode.Created);
        });
}
