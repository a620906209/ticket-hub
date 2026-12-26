using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Authentication.Login;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Members.Register;
using ProjectC.Application.Members.UpdateMyProfile;
using ProjectC.Application.Organizers.ApplyForOrganizer;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Common;

/// <summary>
/// PostgreSQL 的 text 無法存放空字元，這類輸入只有接上真實資料庫才看得出會不會變成 500。
/// </summary>
public class NullCharacterRejectionTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public NullCharacterRejectionTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Register_WhenDisplayNameContainsNullCharacter_Returns400WithoutCreatingMember()
    {
        var countBefore = await QueryDatabaseAsync(db => db.Members.CountAsync());

        var response = await _client.PostAsJsonAsync("/api/auth/register", new RegisterMemberRequest(
            AuthTestHelper.NewEmail(), AuthTestHelper.DefaultPassword, "Ali\0ce", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer));

        await AssertNullCharacterRejectedAsync(response, "displayName");
        (await QueryDatabaseAsync(db => db.Members.CountAsync())).Should().Be(countBefore);
    }

    [Fact]
    public async Task Login_WhenEmailContainsNullCharacter_Returns400WithoutIssuingToken()
    {
        var countBefore = await QueryDatabaseAsync(db => db.RefreshTokens.CountAsync());

        var response = await _client.PostAsJsonAsync("/api/auth/login", new LoginRequest(
            "user\0@example.com", AuthTestHelper.DefaultPassword, FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer));

        await AssertNullCharacterRejectedAsync(response, "email");
        (await QueryDatabaseAsync(db => db.RefreshTokens.CountAsync())).Should().Be(countBefore);
    }

    [Fact]
    public async Task UpdateMyProfile_WhenDisplayNameContainsNullCharacter_Returns400AndKeepsDisplayName()
    {
        var email = AuthTestHelper.NewEmail();
        var client = await CreateAuthenticatedMemberClientAsync(email);

        var response = await client.PutAsJsonAsync("/api/members/me", new UpdateMyProfileRequest("New\0Name"));

        await AssertNullCharacterRejectedAsync(response, "displayName");
        (await QueryDatabaseAsync(db => db.Members.Where(m => m.Email == email).Select(m => m.DisplayName).SingleAsync()))
            .Should().Be("Test User");
    }

    [Fact]
    public async Task ApplyForOrganizer_WhenNameContainsNullCharacter_Returns400WithoutCreatingOrganizer()
    {
        var client = await CreateAuthenticatedMemberClientAsync(AuthTestHelper.NewEmail());
        var countBefore = await QueryDatabaseAsync(db => db.Organizers.CountAsync());

        var response = await client.PostAsJsonAsync("/api/organizers", new ApplyForOrganizerRequest("Live\0House"));

        await AssertNullCharacterRejectedAsync(response, "name");
        (await QueryDatabaseAsync(db => db.Organizers.CountAsync())).Should().Be(countBefore);
    }

    [Fact]
    public async Task CreateVenue_WhenNameContainsNullCharacter_Returns400WithoutCreatingVenue()
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var countBefore = await QueryDatabaseAsync(db => db.Venues.CountAsync());

        var response = await client.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Main\0Hall"));

        await AssertNullCharacterRejectedAsync(response, "name");
        (await QueryDatabaseAsync(db => db.Venues.CountAsync())).Should().Be(countBefore);
    }

    [Theory]
    [InlineData("A\0", "2", "R1", "seats[1].zoneCode")]
    [InlineData("A", "2\0", "R1", "seats[1].seatNumber")]
    [InlineData("A", "2", "R\01", "seats[1].rowLabel")]
    public async Task CreateSeatMap_WhenSeatFieldContainsNullCharacter_Returns400WithoutCreatingSeats(
        string zoneCode, string seatNumber, string rowLabel, string expectedErrorKey)
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var venueId = await CreateAsync(client, "/api/admin/venues", new CreateVenueRequest("Main Hall"));
        var seatMapCountBefore = await QueryDatabaseAsync(db => db.SeatMaps.CountAsync());
        var seatCountBefore = await QueryDatabaseAsync(db => db.Seats.CountAsync());

        var response = await client.PostAsJsonAsync($"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest(
        [
            new SeatRequest("A", "1", "R1"),
            new SeatRequest(zoneCode, seatNumber, rowLabel),
        ]));

        await AssertNullCharacterRejectedAsync(response, expectedErrorKey);
        (await QueryDatabaseAsync(db => db.SeatMaps.CountAsync())).Should().Be(seatMapCountBefore);
        (await QueryDatabaseAsync(db => db.Seats.CountAsync())).Should().Be(seatCountBefore);
    }

    [Theory]
    [InlineData("Con\0cert", null, null, "title")]
    [InlineData("Concert", "Line\0one", null, "description")]
    [InlineData("Concert", null, "https://example.com/\0.png", "posterUrl")]
    public async Task CreateEvent_WhenTextFieldContainsNullCharacter_Returns400WithoutCreatingEvent(
        string title, string? description, string? posterUrl, string expectedErrorKey)
    {
        var (client, venueId, seatMapId) = await CreateOrganizerWithSeatMapAsync();
        var countBefore = await QueryDatabaseAsync(db => db.Events.CountAsync());

        var response = await client.PostAsJsonAsync(
            "/api/admin/events", NewEventRequest(venueId, seatMapId, title, description, posterUrl));

        await AssertNullCharacterRejectedAsync(response, expectedErrorKey);
        (await QueryDatabaseAsync(db => db.Events.CountAsync())).Should().Be(countBefore);
    }

    [Fact]
    public async Task CreateEvent_WhenDescriptionContainsNewLine_CreatesEventAndReadsBackVerbatim()
    {
        const string description = "第一行\n第二行\t結尾";
        var (client, venueId, seatMapId) = await CreateOrganizerWithSeatMapAsync();

        var eventId = await CreateAsync(client, "/api/admin/events", NewEventRequest(venueId, seatMapId, "Concert", description));

        var saved = await _client.GetFromJsonAsync<JsonElement>($"/api/events/{eventId}");
        saved.GetProperty("description").GetString().Should().Be(description);
    }

    [Fact]
    public async Task CreateTicketType_WhenZoneCodeContainsNullCharacter_Returns400WithoutCreatingTicketType()
    {
        var (client, venueId, seatMapId) = await CreateOrganizerWithSeatMapAsync();
        var eventId = await CreateAsync(client, "/api/admin/events", NewEventRequest(venueId, seatMapId, "Concert"));
        var countBefore = await QueryDatabaseAsync(db => db.TicketTypes.CountAsync());

        var response = await client.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types",
            new CreateTicketTypeRequest("A\0", 100m, RequiresSeat: false, AvailableQuantity: 10));

        await AssertNullCharacterRejectedAsync(response, "zoneCode");
        (await QueryDatabaseAsync(db => db.TicketTypes.CountAsync())).Should().Be(countBefore);
    }

    private static CreateEventRequest NewEventRequest(
        Guid venueId, Guid seatMapId, string title, string? description = null, string? posterUrl = null) =>
        new(title, DateTime.UtcNow.AddDays(30), venueId, seatMapId, Description: description, PosterUrl: posterUrl);

    private static async Task AssertNullCharacterRejectedAsync(HttpResponseMessage response, string expectedErrorKey)
    {
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be("Validation");
        problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).Should().Equal(expectedErrorKey);
    }

    private static async Task<Guid> CreateAsync<TRequest>(HttpClient client, string url, TRequest request)
    {
        var response = await client.PostAsJsonAsync(url, request);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private async Task<(HttpClient Client, Guid VenueId, Guid SeatMapId)> CreateOrganizerWithSeatMapAsync()
    {
        var (client, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(_factory);
        var venueId = await CreateAsync(client, "/api/admin/venues", new CreateVenueRequest("Main Hall"));
        var seatMapId = await CreateAsync(
            client, $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")]));
        return (client, venueId, seatMapId);
    }

    private async Task<HttpClient> CreateAuthenticatedMemberClientAsync(string email)
    {
        var client = _factory.CreateClient();
        var tokens = await AuthTestHelper.RegisterAndLoginAsync(client, email);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        return client;
    }

    private async Task<T> QueryDatabaseAsync<T>(Func<ApplicationDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }
}
