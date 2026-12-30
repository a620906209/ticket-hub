using ProjectC.Application.Common;
using ProjectC.Domain.Notifications;
using ProjectC.Domain.Payments;
using Microsoft.Extensions.Options;
using ProjectC.Infrastructure.Persistence.Seeding;

namespace ProjectC.WebApi.Extensions;

public static class EagerOptionsValidationExtensions
{
    public static WebApplication ResolveEagerlyValidatedOptions(this WebApplication app)
    {
        // RateLimitingOptions 沒有 ValidateOnStart()，這裡強制在啟動時觸發一次 IOptions<T>.Value 解析，
        // 讓 DataAnnotations 驗證確實在應用程式啟動過程中執行，不延遲到第一個進入端點的 HTTP 請求
        // （rate-limiting-queue design.md 決策 1）。MUST 解析 unwrap 後的 RateLimitingOptions（而不只是
        // IOptions<RateLimitingOptions> 這個 wrapper 本身）——只取得 wrapper 不會觸發 .Value 存取，
        // 驗證就不會真的執行；RateLimitingServiceCollectionExtensions 註冊的 Singleton 工廠內部才會呼叫 .Value。
        app.Services.GetRequiredService<RateLimitingOptions>();

        // LoginRateLimitingOptions 同樣沒有 ValidateOnStart()，理由與上面的 RateLimitingOptions 相同
        // （login-rate-limiting design.md 決策 3）。
        app.Services.GetRequiredService<LoginRateLimitingOptions>();

        // PasswordResetRateLimitingOptions 同樣沒有 ValidateOnStart()，理由與上面相同。
        app.Services.GetRequiredService<PasswordResetRateLimitingOptions>();

        // CaptchaOptions／CaptchaRateLimitingOptions 同樣沒有 ValidateOnStart()，理由與上面相同
        // （captcha-verification design.md 決策 14、6）。
        var captchaOptions = app.Services.GetRequiredService<CaptchaOptions>();
        app.Services.GetRequiredService<CaptchaRateLimitingOptions>();

        // AcceptAny 讓驗證碼核對恆通過，啟動時留下明確記錄，避免被誤用卻無人察覺
        // （captcha-test-mode design.md 決策 3）。
        if (captchaOptions.VerificationMode == CaptchaVerificationMode.AcceptAny)
        {
            app.Services.GetRequiredService<ILoggerFactory>()
                .CreateLogger("ProjectC.Captcha")
                .LogWarning("驗證碼核對已停用（Captcha:VerificationMode = AcceptAny），任何答案都會通過；僅限非 Production 環境使用。");
        }

        // MockServicesOptions 同樣沒有 ValidateOnStart()，強制在啟動時解析讓 Production 守門確實執行；
        // 明示放行時留下 Warning，避免 Mock 被帶進收費環境卻無人察覺（mock-service-production-guard design.md 決策 2、6）。
        var mockServicesOptions = app.Services.GetRequiredService<MockServicesOptions>();
        if (app.Environment.IsProduction() && mockServicesOptions.AllowInProduction)
        {
            var mockServiceNames = MockServicesOptionsValidator.FindMockServiceNames(
                app.Services.GetRequiredService<IPaymentGateway>(),
                app.Services.GetRequiredService<IEmailNotificationService>());
            if (mockServiceNames.Count > 0)
            {
                app.Services.GetRequiredService<ILoggerFactory>()
                    .CreateLogger("ProjectC.MockServices")
                    .LogWarning(
                        "Production 以 Mock 實作運行（Mocks:AllowInProduction = true）：{MockServices}；僅限展示／驗證，不得用於收費。",
                        string.Join("、", mockServiceNames));
            }
        }

        // AdminBootstrapOptions 只有在兩項皆設定時才需要驗證，同樣沒有 ValidateOnStart()，強制在啟動時解析
        // （production-admin-bootstrap design.md 決策 5）。
        _ = app.Services.GetRequiredService<IOptions<AdminBootstrapOptions>>().Value;

        // SeatMapRateLimitingOptions 同樣沒有 ValidateOnStart()，理由與上面相同（request-body-size-limits design.md 決策 8）。
        app.Services.GetRequiredService<SeatMapRateLimitingOptions>();
        app.Services.GetRequiredService<SeatMapEditRateLimitingOptions>();

        // PublicReadRateLimitingOptions 同樣沒有 ValidateOnStart()，理由與上面相同（reverse-proxy-forwarded-headers design.md 決策 6）。
        app.Services.GetRequiredService<PublicReadRateLimitingOptions>();

        // 建立活動限流與海報張數上限同樣沒有 ValidateOnStart()，理由與上面相同（poster-rehosting design.md 決策 14）。
        app.Services.GetRequiredService<CreateEventRateLimitingOptions>();
        app.Services.GetRequiredService<PosterImageStorageOptions>();
        app.Services.GetRequiredService<PosterImageRateLimitingOptions>();

        // DatabaseOptions 同樣沒有 ValidateOnStart()，理由與上面相同（db-timeout-pool-tuning design.md 決策 1）。
        app.Services.GetRequiredService<DatabaseOptions>();

        // 信任網段設定錯誤（非法 CIDR、空陣列）須在啟動時失敗，不延遲到第一個請求
        // （reverse-proxy-forwarded-headers design.md 決策 1）。
        app.Services.ResolveForwardedHeadersOptions();

        return app;
    }
}
