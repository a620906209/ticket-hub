using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using ProjectC.Application.Common;
using ProjectC.WebApi.Common;

namespace ProjectC.WebApi.Extensions;

public static class RateLimitingServiceCollectionExtensions
{
    public static IServiceCollection AddRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        // RateLimitingOptions 有安全的預設值，不像 PurchaseQueueOptions 缺值就無法運作，不需要 ValidateOnStart；
        // 只能用 AddOptions<T>().Bind(...).ValidateDataAnnotations()——Configure<T>() 回傳 IServiceCollection，
        // 無法直接串接 ValidateDataAnnotations()（見 rate-limiting-queue design.md 決策 1）。
        services
            .AddOptions<RateLimitingOptions>()
            .Bind(configuration.GetSection(RateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<RateLimitingOptions>>().Value);

        // LoginRateLimitingOptions：與 RateLimitingOptions 分開的獨立設定類別，分區鍵語意不同（來源 IP vs
        // 已登入會員 Id），數值也刻意設得更嚴格（login-rate-limiting design.md 決策 2）；同樣有安全預設值，
        // 不需要 ValidateOnStart，寫法逐行比照上面的 RateLimitingOptions。
        services
            .AddOptions<LoginRateLimitingOptions>()
            .Bind(configuration.GetSection(LoginRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<LoginRateLimitingOptions>>().Value);

        services
            .AddOptions<PasswordResetRateLimitingOptions>()
            .Bind(configuration.GetSection(PasswordResetRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<PasswordResetRateLimitingOptions>>().Value);

        // CaptchaRateLimitingOptions：獨立於 RateLimitingOptions／LoginRateLimitingOptions，比照同一種
        // 有安全預設值、不需要 ValidateOnStart 的模式（captcha-verification design.md 決策 6）。
        services
            .AddOptions<CaptchaRateLimitingOptions>()
            .Bind(configuration.GetSection(CaptchaRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<CaptchaRateLimitingOptions>>().Value);

        // SeatMapRateLimitingOptions：比照 CaptchaRateLimitingOptions 同一種有安全預設值、不需要 ValidateOnStart
        // 的模式（request-body-size-limits design.md 決策 8）。
        services
            .AddOptions<SeatMapRateLimitingOptions>()
            .Bind(configuration.GetSection(SeatMapRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<SeatMapRateLimitingOptions>>().Value);

        services
            .AddOptions<SeatMapEditRateLimitingOptions>()
            .Bind(configuration.GetSection(SeatMapEditRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<SeatMapEditRateLimitingOptions>>().Value);

        // PublicReadRateLimitingOptions：公開活動讀取端點的獨立額度，同樣有安全預設值、不需要 ValidateOnStart
        // （reverse-proxy-forwarded-headers design.md 決策 6）。
        services
            .AddOptions<PublicReadRateLimitingOptions>()
            .Bind(configuration.GetSection(PublicReadRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<PublicReadRateLimitingOptions>>().Value);

        services
            .AddOptions<CreateEventRateLimitingOptions>()
            .Bind(configuration.GetSection(CreateEventRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<CreateEventRateLimitingOptions>>().Value);

        services
            .AddOptions<PosterImageRateLimitingOptions>()
            .Bind(configuration.GetSection(PosterImageRateLimitingOptions.SectionName))
            .ValidateDataAnnotations();
        services.AddSingleton(sp => sp.GetRequiredService<IOptions<PosterImageRateLimitingOptions>>().Value);

        // place-order/confirm-order 是分區鍵為會員 Id 的獨立命名 Fixed Window policy，各自累計、不共用計數
        // （rate-limiting-queue design.md 決策 1）；login 呼叫當下使用者尚未通過驗證，改以來源 IP 分區
        // （login-rate-limiting design.md 決策 1）。三個 policy 各自獨立計數，皆共用下方同一個 OnRejected。
        services.AddRateLimiter(rateLimiterOptions =>
        {
            rateLimiterOptions.AddPolicy("place-order", httpContext => CreateMemberPartition(httpContext));
            rateLimiterOptions.AddPolicy("confirm-order", httpContext => CreateMemberPartition(httpContext));
            rateLimiterOptions.AddPolicy("login", httpContext => CreateIpPartition(httpContext));
            // 與 login 分開計數：登入失敗多次的使用者正是最需要申請重設密碼的人。
            rateLimiterOptions.AddPolicy("password-reset-request", httpContext => CreatePasswordResetRequestPartition(httpContext));
            // 獨立命名的 captcha policy，MUST NOT 沿用 "login"——共用 policy 名稱會共用同一個
            // PartitionedRateLimiter 計數器（captcha-verification design.md 決策 6）。
            rateLimiterOptions.AddPolicy("captcha", httpContext => CreateCaptchaPartition(httpContext));
            // 公開活動讀取端點（EventsController 四個匿名 GET）共用一個獨立命名的 policy，以來源 IP 分區；
            // 重用 GetPartitionKey 但計數器與 login／captcha 獨立（reverse-proxy-forwarded-headers design.md 決策 6）。
            rateLimiterOptions.AddPolicy("public-read", httpContext => CreatePublicReadPartition(httpContext));
            // 建立座位圖放寬到 10MB 本文，以 Organizer 分區限制單一 Organizer 的頻率
            // （request-body-size-limits design.md 決策 8）。
            rateLimiterOptions.AddPolicy("create-seat-map", httpContext => CreateOrganizerPartition(httpContext));
            // 編輯座位圖可能鎖住使用中的活動到提交為止，以管理員會員 Id 分區限制頻率；兩個修改端點共用
            // （seat-map-edit-rate-limiting design.md 決策 1～3）。
            rateLimiterOptions.AddPolicy("edit-seat-map", httpContext => CreateSeatMapEditPartition(httpContext));
            // 建立活動會觸發對外下載並寫入圖片，以 Organizer 分區、與座位圖各自計數。
            rateLimiterOptions.AddPolicy("create-event", httpContext => CreateEventPartition(httpContext));

            // 海報圖片以來源 IP 分區，一頁列表就讀 20 張，不與 public-read 共用額度。
            rateLimiterOptions.AddPolicy(PosterImageRateLimiting.PolicyName, httpContext => CreatePosterImagePartition(httpContext));
            // 並行上限只套用在帶標記的圖片端點（兩個端點合計），其他端點不受限制。
            rateLimiterOptions.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(CreatePosterImageConcurrencyPartition);

            rateLimiterOptions.OnRejected = async (context, cancellationToken) =>
            {
                int? retryAfterSeconds = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                    ? (int)retryAfter.TotalSeconds
                    : null;

                if (retryAfterSeconds is { } seconds)
                {
                    context.HttpContext.Response.Headers["Retry-After"] = seconds.ToString();
                }

                var problemDetails = new ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "TooManyRequests",
                    Extensions = { ["traceId"] = context.HttpContext.TraceIdentifier },
                };

                context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                await ProblemDetailsResponseWriter.WriteAsync(context.HttpContext, problemDetails, cancellationToken);
            };

            static RateLimitPartition<string> CreateMemberPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<RateLimitingOptions>();
                var partitionKey = httpContext.User.GetMemberId().ToString();

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            // 登入端點呼叫當下使用者尚未通過驗證，沒有會員 Id 可用，改以來源 IP 分區
            // （login-rate-limiting design.md 決策 1、3）。
            static RateLimitPartition<string> CreateIpPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<LoginRateLimitingOptions>();
                var partitionKey = LoginRateLimiterPartitioning.GetPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            static RateLimitPartition<string> CreatePasswordResetRequestPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<PasswordResetRateLimitingOptions>();
                var partitionKey = LoginRateLimiterPartitioning.GetPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            // GET /api/captcha 同樣匿名可呼叫、沒有會員 Id，重用既有的 IP 分區鍵推導邏輯，但改讀取
            // 獨立的 CaptchaRateLimitingOptions——這只是共用「怎麼從 HttpContext 算出 IP 字串」的
            // 靜態方法，不代表共用 login policy 本身或其計數狀態（captcha-verification design.md 決策 6）。
            static RateLimitPartition<string> CreateCaptchaPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<CaptchaRateLimitingOptions>();
                var partitionKey = LoginRateLimiterPartitioning.GetPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            static RateLimitPartition<string> CreatePublicReadPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<PublicReadRateLimitingOptions>();
                var partitionKey = LoginRateLimiterPartitioning.GetPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            // 同一 Organizer 的多個成員共用額度，擋多帳號聚合。授權早於 UseRateLimiter，正常情況 claim
            // 一定合法；若仍取不到則共用固定鍵，fail-closed，不會因取不到分區鍵而不限流。
            static RateLimitPartition<string> CreateOrganizerPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<SeatMapRateLimitingOptions>();
                return CreateOrganizerFixedWindow(httpContext, options.PermitLimit, options.WindowSeconds);
            }

            // 編輯端點只要求平台管理員、不要求切換 Organizer，不能沿用建立座位圖的 Organizer 分區。
            static RateLimitPartition<string> CreateSeatMapEditPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<SeatMapEditRateLimitingOptions>();
                var partitionKey = httpContext.User.GetMemberId().ToString();

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            static RateLimitPartition<string> CreateEventPartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<CreateEventRateLimitingOptions>();
                return CreateOrganizerFixedWindow(httpContext, options.PermitLimit, options.WindowSeconds);
            }

            static RateLimitPartition<string> CreatePosterImagePartition(HttpContext httpContext)
            {
                var options = httpContext.RequestServices.GetRequiredService<PosterImageRateLimitingOptions>();
                var partitionKey = LoginRateLimiterPartitioning.GetPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = options.PermitLimit,
                    Window = TimeSpan.FromSeconds(options.WindowSeconds),
                    QueueLimit = 0,
                });
            }

            static RateLimitPartition<string> CreatePosterImageConcurrencyPartition(HttpContext httpContext)
            {
                if (httpContext.GetEndpoint()?.Metadata.GetMetadata<PosterImageConcurrencyAttribute>() is null)
                {
                    return RateLimitPartition.GetNoLimiter(string.Empty);
                }

                return RateLimitPartition.GetConcurrencyLimiter(PosterImageRateLimiting.PolicyName, _ => new ConcurrencyLimiterOptions
                {
                    PermitLimit = PosterImageRateLimiting.ConcurrentRequestLimit,
                    QueueLimit = PosterImageRateLimiting.QueuedRequestLimit,
                    QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                });
            }

            static RateLimitPartition<string> CreateOrganizerFixedWindow(HttpContext httpContext, int permitLimit, int windowSeconds)
            {
                var partitionKey = httpContext.User.TryGetOrganizerId(out var organizerId)
                    ? organizerId.ToString()
                    : "no-organizer";

                return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = permitLimit,
                    Window = TimeSpan.FromSeconds(windowSeconds),
                    QueueLimit = 0,
                });
            }
        });

        return services;
    }
}
