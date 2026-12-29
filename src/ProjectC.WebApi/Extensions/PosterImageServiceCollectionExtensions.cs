using Microsoft.Extensions.Options;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Infrastructure.Posters;

namespace ProjectC.WebApi.Extensions;

public static class PosterImageServiceCollectionExtensions
{
    public static IServiceCollection AddPosterImageStorage(this IServiceCollection services, IConfiguration configuration)
    {
        services
            .AddOptions<PosterImageStorageOptions>()
            .Bind(configuration.GetSection(PosterImageStorageOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<PosterImageStorageOptions>>().Value);

        // 下載器內含同時下載數的號誌與連線池，整個實例只能有一份（poster-rehosting design.md 決策 5）。
        services.AddSingleton<IPosterImageDownloader>(sp => new PosterImageDownloader(
            PosterDownloadHandlerFactory.Create(),
            TimeProvider.System,
            sp.GetRequiredService<ILogger<PosterImageDownloader>>()));

        return services;
    }
}
