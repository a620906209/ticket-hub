using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ProjectC.Infrastructure.Tickets;

namespace ProjectC.WebApi.Tests.Startup;

// api-rate-limiting spec「限流設定值須為正數，缺漏時採用明確預設值」RL-009：RateLimitingOptions 沒有
// ValidateOnStart()，但 Program.cs 在 app.Build() 後強制解析一次 IOptions&lt;RateLimitingOptions&gt;，
// 讓 DataAnnotations 驗證確實在應用程式啟動過程中執行（design.md 決策 1）。RL-008（缺漏時採用預設值）
// 見 RateLimitingOptionsTests（Application.Tests，直接驗證 C# 層級預設值）。
public class RateLimitingOptionsFailFastTests
{
    private static Dictionary<string, string?> BaseConfiguration(int permitLimit, int windowSeconds) => new()
    {
        ["Jwt:Issuer"] = "ProjectC.Tests",
        ["Jwt:Audience"] = "ProjectC.Tests.Client",
        ["Jwt:SigningKey"] = "integration-test-signing-key-not-for-prod-32+",
        ["Jwt:AccessTokenExpirationMinutes"] = "30",
        [$"{TicketSigningOptions.SectionName}:{nameof(TicketSigningOptions.SigningKey)}"] = new string('x', 32),
        ["RateLimiting:PermitLimit"] = permitLimit.ToString(),
        ["RateLimiting:WindowSeconds"] = windowSeconds.ToString(),
    };

    private static Dictionary<string, string?> BaseConfigurationWithLoginRateLimiting(int loginPermitLimit, int loginWindowSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["LoginRateLimiting:PermitLimit"] = loginPermitLimit.ToString();
        configuration["LoginRateLimiting:WindowSeconds"] = loginWindowSeconds.ToString();
        return configuration;
    }

    private static Dictionary<string, string?> BaseConfigurationWithCaptcha(int ttlSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["Captcha:TtlSeconds"] = ttlSeconds.ToString();
        return configuration;
    }

    private static Dictionary<string, string?> BaseConfigurationWithCaptchaRateLimiting(int permitLimit, int windowSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["CaptchaRateLimiting:PermitLimit"] = permitLimit.ToString();
        configuration["CaptchaRateLimiting:WindowSeconds"] = windowSeconds.ToString();
        return configuration;
    }

    private static Dictionary<string, string?> BaseConfigurationWithSeatMapRateLimiting(int permitLimit, int windowSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["SeatMapRateLimiting:PermitLimit"] = permitLimit.ToString();
        configuration["SeatMapRateLimiting:WindowSeconds"] = windowSeconds.ToString();
        return configuration;
    }

    private static Dictionary<string, string?> BaseConfigurationWithSeatMapEditRateLimiting(int permitLimit, int windowSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["SeatMapEditRateLimiting:PermitLimit"] = permitLimit.ToString();
        configuration["SeatMapEditRateLimiting:WindowSeconds"] = windowSeconds.ToString();
        return configuration;
    }

    private static Dictionary<string, string?> BaseConfigurationWithPublicReadRateLimiting(int permitLimit, int windowSeconds)
    {
        var configuration = BaseConfiguration(permitLimit: 20, windowSeconds: 60);
        configuration["PublicReadRateLimiting:PermitLimit"] = permitLimit.ToString();
        configuration["PublicReadRateLimiting:WindowSeconds"] = windowSeconds.ToString();
        return configuration;
    }

    private static bool ContainsOptionsValidationException(Exception exception)
    {
        var current = exception;
        while (current is not null)
        {
            if (current is OptionsValidationException)
            {
                return true;
            }

            current = current.InnerException;
        }

        return false;
    }

    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(20, 0)]
    [InlineData(20, -1)]
    public void CreatingHost_WithNonPositiveRateLimitingValues_ThrowsOptionsValidationException(int permitLimit, int windowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfiguration(permitLimit, windowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // login-rate-limiting spec LRL-008：LoginRateLimitingOptions 同樣沒有 ValidateOnStart()，Program.cs
    // 在 app.Build() 後強制解析一次 IOptions<LoginRateLimitingOptions>，理由與上面的 RateLimitingOptions
    // 完全相同（見 login-rate-limiting design.md 決策 3）。LRL-007（缺漏時採用預設值）見
    // LoginRateLimitingOptionsTests（Application.Tests，直接驗證 C# 層級預設值）。
    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(5, 0)]
    [InlineData(5, -1)]
    public void CreatingHost_WithNonPositiveLoginRateLimitingValues_ThrowsOptionsValidationException(int loginPermitLimit, int loginWindowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithLoginRateLimiting(loginPermitLimit, loginWindowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // captcha-verification spec CAPTCHA-STORE-004：CaptchaOptions 同樣沒有 ValidateOnStart()，Program.cs
    // 在 app.Build() 後強制解析一次 IOptions<CaptchaOptions>，理由與上面的 RateLimitingOptions 相同
    // （design.md 決策 14）。CAPTCHA-STORE-003（缺漏時採用預設值）見 CaptchaOptionsTests
    // （Application.Tests，直接驗證 C# 層級預設值）。
    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void CreatingHost_WithNonPositiveCaptchaValues_ThrowsOptionsValidationException(int ttlSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithCaptcha(ttlSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // captcha-verification spec CAPTCHA-RATE-003：CaptchaRateLimitingOptions 同樣沒有 ValidateOnStart()，
    // Program.cs 在 app.Build() 後強制解析一次 IOptions<CaptchaRateLimitingOptions>，理由與上面相同
    // （design.md 決策 6）。CAPTCHA-RATE-002（缺漏時採用預設值）見 CaptchaRateLimitingOptionsTests
    // （Application.Tests，直接驗證 C# 層級預設值）。
    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(10, 0)]
    [InlineData(10, -1)]
    public void CreatingHost_WithNonPositiveCaptchaRateLimitingValues_ThrowsOptionsValidationException(int permitLimit, int windowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithCaptchaRateLimiting(permitLimit, windowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // request-body-size-limits SRL-004：SeatMapRateLimitingOptions 同樣沒有 ValidateOnStart()，Program.cs
    // 在 app.Build() 後強制解析一次，理由與上面相同（request-body-size-limits design.md 決策 8）。SRL-003
    // （缺漏時採用預設值）見 SeatMapRateLimitingOptionsTests（Application.Tests）。
    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(10, 0)]
    [InlineData(10, -1)]
    public void CreatingHost_WithNonPositiveSeatMapRateLimitingValues_ThrowsOptionsValidationException(int permitLimit, int windowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithSeatMapRateLimiting(permitLimit, windowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // seat-map-edit-rate-limiting SRL-013：SRL-012（缺漏時採用預設值）見 SeatMapEditRateLimitingOptionsTests
    // （Application.Tests）。
    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(10, 0)]
    [InlineData(10, -1)]
    public void CreatingHost_WithNonPositiveSeatMapEditRateLimitingValues_ThrowsOptionsValidationException(int permitLimit, int windowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithSeatMapEditRateLimiting(permitLimit, windowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }

    // api-rate-limiting spec PRL-006：PublicReadRateLimitingOptions 同樣沒有 ValidateOnStart()，
    // Program.cs 在 app.Build() 後強制解析一次，理由與上面相同（reverse-proxy-forwarded-headers design.md 決策 6）。
    // PRL-005（缺漏時採用預設值）見 PublicReadRateLimitingOptionsTests（Application.Tests）。
    [Theory]
    [InlineData(0, 60)]
    [InlineData(-1, 60)]
    [InlineData(120, 0)]
    [InlineData(120, -1)]
    public void CreatingHost_WithNonPositivePublicReadRateLimitingValues_ThrowsOptionsValidationException(int permitLimit, int windowSeconds)
    {
        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
                configBuilder.AddInMemoryCollection(BaseConfigurationWithPublicReadRateLimiting(permitLimit, windowSeconds)));
        });

        var act = () => factory.Server;

        act.Should().Throw<Exception>()
            .Where(e => e is OptionsValidationException || ContainsOptionsValidationException(e));
    }
}
