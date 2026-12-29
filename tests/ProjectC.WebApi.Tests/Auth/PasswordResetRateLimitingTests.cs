using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Authentication.Login;
using ProjectC.Application.Authentication.PasswordReset;
using ProjectC.Application.Authentication.Refresh;
using ProjectC.Application.Members.Register;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;
using static ProjectC.WebApi.Tests.TestSupport.ForwardedHeadersWebApplicationFactory;

namespace ProjectC.WebApi.Tests.Auth;

// api-rate-limiting spec PWRL-001～005、008、009、012。匿名呼叫即可新增 Token，限流要擋在寫入之前，
// 且不能透露帳號是否存在、也不能連帶擋掉其他驗證端點。各測試用不同來源 IP，落入獨立分區。
public class PasswordResetRateLimitingTests : IClassFixture<ClientIpRateLimitedWebApplicationFactory>
{
    private const string RequestUrl = "/api/auth/password-reset/request";
    private const string SuccessMessage = "如果該 Email 已註冊，密碼重設說明已經產生。";
    private const int PermitLimit = ClientIpRateLimitedWebApplicationFactory.PasswordResetPermitLimit;

    private static int _nextAddressSuffix = 10;

    private readonly ClientIpRateLimitedWebApplicationFactory _factory;

    public PasswordResetRateLimitingTests(ClientIpRateLimitedWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task RequestPasswordReset_UpToThePermitLimit_SucceedsAndIssuesOneTokenEach()
    {
        using var client = CreateClientFromNewIp(_factory);
        var email = await RegisterMemberAsync(client);

        for (var i = 0; i < PermitLimit; i++)
        {
            using var response = await RequestResetAsync(client, email);

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            body.GetProperty("message").GetString().Should().Be(SuccessMessage);
        }

        (await CountResetTokensAsync(email)).Should().Be(PermitLimit);
    }

    [Fact]
    public async Task RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken()
    {
        using var client = CreateClientFromNewIp(_factory);
        var email = await RegisterMemberAsync(client);
        await ExhaustResetQuotaAsync(client, email);

        using var response = await RequestResetAsync(client, email);

        response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        (await CountResetTokensAsync(email)).Should().Be(PermitLimit);
    }

    [Fact]
    public async Task RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail()
    {
        using var client = CreateClientFromNewIp(_factory);
        var email = await RegisterMemberAsync(client);
        await ExhaustResetQuotaAsync(client, email);

        using var registered = await RequestResetAsync(client, email);
        using var unknown = await RequestResetAsync(client, AuthTestHelper.NewEmail());

        registered.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        unknown.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        (await ReadBodyWithoutTraceIdAsync(unknown)).Should().Be(await ReadBodyWithoutTraceIdAsync(registered));
    }

    [Fact]
    public async Task RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter()
    {
        using var client = CreateClientFromNewIp(_factory);
        await ExhaustResetQuotaAsync(client, AuthTestHelper.NewEmail());

        using var response = await RequestResetAsync(client, AuthTestHelper.NewEmail());

        response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        response.Content.Headers.ContentType!.ToString().Should().Be("application/problem+json");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("status").GetInt32().Should().Be(429);
        problem.GetProperty("title").GetString().Should().Be("TooManyRequests");
        problem.GetProperty("traceId").GetString().Should().NotBeNullOrEmpty();
        response.Headers.RetryAfter!.Delta.Should().Be(
            TimeSpan.FromSeconds(ClientIpRateLimitedWebApplicationFactory.PasswordResetWindowSeconds));
    }

    [Fact]
    public async Task RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429()
    {
        using var client = CreateClientFromNewIp(_factory);
        for (var i = 0; i < PermitLimit; i++)
        {
            using var invalid = await RequestResetAsync(client, "user\0@example.com");
            invalid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        using var response = await RequestResetAsync(client, AuthTestHelper.NewEmail());

        response.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
    }

    [Fact]
    public async Task Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited()
    {
        using var client = CreateClientFromNewIp(_factory);
        await ExhaustResetQuotaAsync(client, AuthTestHelper.NewEmail());
        using var exhausted = await RequestResetAsync(client, AuthTestHelper.NewEmail());
        exhausted.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);

        using var response = await LoginWithWrongPasswordAsync(client);

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task RequestPasswordReset_AfterLoginQuotaIsExhausted_IsNotRateLimited()
    {
        using var client = CreateClientFromNewIp(_factory);
        for (var i = 0; i < ClientIpRateLimitedWebApplicationFactory.PermitLimit; i++)
        {
            using var attempt = await LoginWithWrongPasswordAsync(client);
            attempt.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        }

        using var exhausted = await LoginWithWrongPasswordAsync(client);
        exhausted.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);

        using var response = await RequestResetAsync(client, AuthTestHelper.NewEmail());

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited()
    {
        using var client = CreateClientFromNewIp(_factory);
        await ExhaustResetQuotaAsync(client, AuthTestHelper.NewEmail());
        using var exhausted = await RequestResetAsync(client, AuthTestHelper.NewEmail());
        exhausted.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);

        using var confirm = await client.PostAsJsonAsync(
            "/api/auth/password-reset/confirm", new ResetPasswordRequest("not-a-real-token", "NewPassword1"));
        using var register = await client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterMemberRequest(AuthTestHelper.NewEmail(), AuthTestHelper.DefaultPassword, "Test User", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer));
        using var refresh = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest("not-a-real-token"));

        confirm.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        register.StatusCode.Should().Be(HttpStatusCode.Created);
        refresh.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain()
    {
        // 上限短於登入的時間窗，新政策誤讀登入設定時會在期限內等不到恢復。
        using var factory = _factory.WithWebHostBuilder(builder => builder.ConfigureAppConfiguration((_, configBuilder) =>
            configBuilder.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["PasswordResetRateLimiting:PermitLimit"] = "1",
                ["PasswordResetRateLimiting:WindowSeconds"] = "10",
            })));
        using var client = CreateClientFromNewIp(factory);
        var responses = await Task.WhenAll(
            RequestResetAsync(client, AuthTestHelper.NewEmail()),
            RequestResetAsync(client, AuthTestHelper.NewEmail()));
        responses.Select(response => response.StatusCode).Should().BeEquivalentTo(
            [HttpStatusCode.OK, HttpStatusCode.TooManyRequests]);

        var deadline = DateTime.UtcNow.AddSeconds(30);
        HttpStatusCode status;
        do
        {
            await Task.Delay(TimeSpan.FromMilliseconds(500));
            using var response = await RequestResetAsync(client, AuthTestHelper.NewEmail());
            status = response.StatusCode;
        }
        while (status == HttpStatusCode.TooManyRequests && DateTime.UtcNow < deadline);

        status.Should().Be(HttpStatusCode.OK);
    }

    private static HttpClient CreateClientFromNewIp(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> factory)
    {
        var client = CreateNonRedirectingClient(factory);
        client.DefaultRequestHeaders.Add(ConnectionIpHeader, $"198.51.100.{Interlocked.Increment(ref _nextAddressSuffix)}");
        return client;
    }

    private static async Task<string> RegisterMemberAsync(HttpClient client)
    {
        var email = AuthTestHelper.NewEmail();
        await AuthTestHelper.RegisterAsync(client, email);
        return email;
    }

    private static Task<HttpResponseMessage> RequestResetAsync(HttpClient client, string email)
        => client.PostAsJsonAsync(RequestUrl, new RequestPasswordResetRequest(email));

    private static async Task ExhaustResetQuotaAsync(HttpClient client, string email)
    {
        for (var i = 0; i < PermitLimit; i++)
        {
            using var response = await RequestResetAsync(client, email);
            response.StatusCode.Should().Be(HttpStatusCode.OK);
        }
    }

    private static Task<HttpResponseMessage> LoginWithWrongPasswordAsync(HttpClient client)
        => client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(AuthTestHelper.NewEmail(), "WrongPassword1", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer));

    private static async Task<string> ReadBodyWithoutTraceIdAsync(HttpResponseMessage response)
    {
        var body = JsonNode.Parse(await response.Content.ReadAsStringAsync())!.AsObject();
        body.Remove("traceId").Should().BeTrue();
        return body.ToJsonString();
    }

    private async Task<int> CountResetTokensAsync(string email)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var member = await dbContext.Members.SingleAsync(m => m.Email == email);
        return await dbContext.PasswordResetTokens.CountAsync(token => token.MemberId == member.Id);
    }
}
