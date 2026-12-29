using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using ProjectC.Application.Common;
using ProjectC.Infrastructure.Tickets;

namespace ProjectC.WebApi.Tests.Startup;

// authentication spec AUTH-REFRESH-GRACE-012。刻意不用 TestHostConfiguration，避免它提供的設定蓋掉預設值。
public class AuthOptionsStartupTests
{
    private const string SettingName = nameof(AuthOptions.RefreshTokenReuseGraceSeconds);

    private static WebApplicationFactory<Program> CreateFactory(string? graceSeconds)
        => new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
            {
                var configuration = new Dictionary<string, string?>
                {
                    ["Jwt:Issuer"] = "ProjectC.Tests",
                    ["Jwt:Audience"] = "ProjectC.Tests.Client",
                    ["Jwt:SigningKey"] = "integration-test-signing-key-not-for-prod-32+",
                    ["Jwt:AccessTokenExpirationMinutes"] = "30",
                    [$"{TicketSigningOptions.SectionName}:{nameof(TicketSigningOptions.SigningKey)}"] = new string('x', 32),
                };
                if (graceSeconds is not null)
                {
                    configuration[$"Auth:{SettingName}"] = graceSeconds;
                }

                configBuilder.AddInMemoryCollection(configuration);
            });
        });

    [Theory]
    [InlineData("-1")]
    [InlineData("601")]
    public void CreatingHost_WithGraceSecondsOutOfRange_FailsToStartNamingTheSetting(string graceSeconds)
    {
        using var factory = CreateFactory(graceSeconds);

        var act = () => factory.Server;

        var exception = act.Should().Throw<Exception>().Which;
        var message = Unwrap(exception).Should().ContainSingle().Which.Message;
        message.Should().Contain(SettingName);
    }

    [Theory]
    [InlineData("0", 0)]
    [InlineData("600", 600)]
    public void CreatingHost_WithGraceSecondsAtBoundary_StartsWithThatValue(string graceSeconds, int expected)
    {
        using var factory = CreateFactory(graceSeconds);

        var options = factory.Services.GetRequiredService<AuthOptions>();

        options.RefreshTokenReuseGraceSeconds.Should().Be(expected);
    }

    // 直接檢查型別的預設值：appsettings.json 也寫了同一個值，從 host 讀不出「未提供設定」時的行為。
    [Fact]
    public void NewAuthOptions_WithoutConfiguration_UsesOneHundredTwentyGraceSeconds()
    {
        new AuthOptions().RefreshTokenReuseGraceSeconds.Should().Be(120);
    }

    private static IEnumerable<OptionsValidationException> Unwrap(Exception? exception)
    {
        for (; exception is not null; exception = exception.InnerException)
        {
            if (exception is OptionsValidationException validation)
            {
                yield return validation;
            }
        }
    }
}
