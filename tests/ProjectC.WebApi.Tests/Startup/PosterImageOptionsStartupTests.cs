using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using ProjectC.Application.Common;
using ProjectC.Infrastructure.Tickets;

namespace ProjectC.WebApi.Tests.Startup;

// poster-rehosting PIH-LIMIT-004。
public class PosterImageOptionsStartupTests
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
    [InlineData("CreateEventRateLimiting:PermitLimit", "0")]
    [InlineData("CreateEventRateLimiting:PermitLimit", "-1")]
    [InlineData("CreateEventRateLimiting:WindowSeconds", "0")]
    [InlineData("CreateEventRateLimiting:WindowSeconds", "-1")]
    [InlineData("PosterImageStorage:MaxImagesPerOrganizer", "0")]
    [InlineData("PosterImageStorage:MaxImagesPerOrganizer", "-1")]
    public void CreatingHost_WithNonPositivePosterLimit_FailsToStart(string key, string value)
    {
        using var factory = CreateFactory(key, value);

        var act = () => factory.Server;

        var exception = act.Should().Throw<Exception>().Which;
        Unwrap(exception).Should().ContainItemsAssignableTo<OptionsValidationException>();
    }

    // PIH-SERVE-009
    [Theory]
    [InlineData("PermitLimit", "0")]
    [InlineData("PermitLimit", "-1")]
    [InlineData("WindowSeconds", "0")]
    [InlineData("WindowSeconds", "-1")]
    public void CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(string name, string value)
    {
        using var factory = CreateFactory($"PosterImageRateLimiting:{name}", value);

        var act = () => factory.Server;

        var exception = act.Should().Throw<Exception>().Which;
        var message = Unwrap(exception).Should().ContainSingle().Which.Message;
        message.Should().Contain(nameof(PosterImageRateLimitingOptions)).And.Contain(name);
    }

    [Fact]
    public void CreatingHost_WithoutPosterImageRateLimitSettings_UsesDefaults()
    {
        using var factory = CreateFactory();

        var options = factory.Services.GetRequiredService<PosterImageRateLimitingOptions>();

        (options.PermitLimit, options.WindowSeconds).Should().Be((600, 60));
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

    [Fact]
    public void CreatingHost_WithoutPosterLimitSettings_UsesDefaults()
    {
        using var factory = CreateFactory();

        var rateLimiting = factory.Services.GetRequiredService<CreateEventRateLimitingOptions>();
        var storage = factory.Services.GetRequiredService<PosterImageStorageOptions>();

        (rateLimiting.PermitLimit, rateLimiting.WindowSeconds, storage.MaxImagesPerOrganizer).Should().Be((10, 60, 100));
    }
}
