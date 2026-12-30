using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;

namespace ProjectC.WebApi.Tests.TestSupport;

// 覆寫 SeatMapEditRateLimitingOptions 為小額度，讓 edit-seat-map policy 測試能快速觸發 429；視窗刻意放長，
// 避免測試途中視窗重置讓超額請求意外通過（比照 SeatMapRateLimitedWebApplicationFactory）。
public sealed class SeatMapEditRateLimitedWebApplicationFactory : CustomWebApplicationFactory
{
    public const int PermitLimit = 2;
    public const int WindowSeconds = 300;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);

        builder.ConfigureAppConfiguration((_, configBuilder) =>
        {
            configBuilder.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["SeatMapEditRateLimiting:PermitLimit"] = PermitLimit.ToString(),
                ["SeatMapEditRateLimiting:WindowSeconds"] = WindowSeconds.ToString(),
            });
        });
    }
}
