using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;

namespace ProjectC.WebApi.Tests.TestSupport;

// 登入、驗證碼與申請重設密碼額度覆寫為小額度、長視窗（測試期間不會重置），搭配 ForwardedHeadersWebApplicationFactory 模擬
// 受信任代理／非信任來源。整個測試類別共用一個實例，各測試以互不重複的來源 IP 落入獨立分區
// （reverse-proxy-forwarded-headers design.md 決策 7）。
public sealed class ClientIpRateLimitedWebApplicationFactory : ForwardedHeadersWebApplicationFactory
{
    public const int PermitLimit = 3;
    public const int WindowSeconds = 600;
    // 額度與時間窗刻意都與登入不同，新政策誤讀登入設定時測試會失敗。
    public const int PasswordResetPermitLimit = 2;
    public const int PasswordResetWindowSeconds = 1200;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);

        builder.ConfigureAppConfiguration((_, configBuilder) =>
        {
            configBuilder.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["LoginRateLimiting:PermitLimit"] = PermitLimit.ToString(),
                ["LoginRateLimiting:WindowSeconds"] = WindowSeconds.ToString(),
                ["CaptchaRateLimiting:PermitLimit"] = PermitLimit.ToString(),
                ["CaptchaRateLimiting:WindowSeconds"] = WindowSeconds.ToString(),
                ["PasswordResetRateLimiting:PermitLimit"] = PasswordResetPermitLimit.ToString(),
                ["PasswordResetRateLimiting:WindowSeconds"] = PasswordResetWindowSeconds.ToString(),
            });
        });
    }
}
