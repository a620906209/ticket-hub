using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using ProjectC.Application.Common;
using ProjectC.Infrastructure.Tickets;

namespace ProjectC.WebApi.Tests.Startup;

// api-rate-limiting spec PWRL-010、PWRL-011。刻意不用 TestHostConfiguration，避免它放寬的額度蓋掉預設值。
public class PasswordResetRateLimitingOptionsStartupTests
{
    private static WebApplicationFactory<Program> CreateFactory(string? key = null, string? value = null)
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
                if (key is not null)
                {
                    configuration[key] = value;
                }

                configBuilder.AddInMemoryCollection(configuration);
            });
        });

    [Theory]
    [InlineData("PermitLimit", "0")]
    [InlineData("PermitLimit", "-1")]
    [InlineData("WindowSeconds", "0")]
    [InlineData("WindowSeconds", "-1")]
    public void CreatingHost_WithNonPositivePasswordResetRateLimit_FailsToStartNamingTheSetting(string name, string value)
    {
        using var factory = CreateFactory($"PasswordResetRateLimiting:{name}", value);

        var act = () => factory.Server;

        var exception = act.Should().Throw<Exception>().Which;
        var message = Unwrap(exception).Should().ContainSingle().Which.Message;
        message.Should().Contain(nameof(PasswordResetRateLimitingOptions)).And.Contain(name);
    }

    [Fact]
    public void CreatingHost_WithoutPasswordResetRateLimitSettings_UsesDefaults()
    {
        using var factory = CreateFactory();

        var options = factory.Services.GetRequiredService<PasswordResetRateLimitingOptions>();

        (options.PermitLimit, options.WindowSeconds).Should().Be((5, 300));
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
