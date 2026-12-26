using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Authentication.PasswordReset;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Auth;

public class PasswordResetRequestValidationTests : IClassFixture<CustomWebApplicationFactory>
{
    private const string RequestUrl = "/api/auth/password-reset/request";

    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public PasswordResetRequestValidationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task RequestPasswordReset_WhenEmailContainsNullCharacter_Returns400WithoutIssuingToken()
    {
        var tokenCountBefore = await CountResetTokensAsync();

        var response = await _client.PostAsJsonAsync(RequestUrl, new RequestPasswordResetRequest("user\0@example.com"));

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be("Validation");
        problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).Should().Equal("email");
        (await CountResetTokensAsync()).Should().Be(tokenCountBefore);
    }

    [Fact]
    public async Task RequestPasswordReset_ForRegisteredUnknownAndMalformedEmail_ReturnsIdenticalResponse()
    {
        var registeredEmail = AuthTestHelper.NewEmail();
        await AuthTestHelper.RegisterAsync(_client, registeredEmail);

        var responses = new List<(HttpStatusCode Status, string Body)>();
        foreach (var email in new[] { registeredEmail, AuthTestHelper.NewEmail(), "not-an-email" })
        {
            var response = await _client.PostAsJsonAsync(RequestUrl, new RequestPasswordResetRequest(email));
            responses.Add((response.StatusCode, await response.Content.ReadAsStringAsync()));
        }

        responses[0].Status.Should().Be(HttpStatusCode.OK);
        responses.Should().AllBeEquivalentTo(responses[0]);
    }

    private async Task<int> CountResetTokensAsync()
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().PasswordResetTokens.CountAsync();
    }
}
