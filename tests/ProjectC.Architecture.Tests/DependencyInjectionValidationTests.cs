using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Infrastructure.Tickets;

namespace ProjectC.Architecture.Tests;

// CLAUDE.md「DI 生命週期原則」：禁止將 DbContext 或持有它的物件註冊為 Singleton。
// 以 ValidateOnBuild + ValidateScopes 在建置 host 時就驗證整張 DI 圖，不必等到執行期才踩到。
// 反向控制測試證明驗證真的生效：沒有它，正向測試可能永遠是綠的。
// 已知盲點：ValidateOnBuild 只驗證可靜態解析建構子的註冊，工廠 lambda（sp => ...GetRequiredService）與 open generic 檢查不到。
public class DependencyInjectionValidationTests
{
    [Fact]
    public void ServiceProvider_WhenBuiltWithValidation_Succeeds()
    {
        using var factory = new ValidatingFactory();

        var act = () => factory.Services;

        act.Should().NotThrow("整張 DI 圖應能在 ValidateScopes／ValidateOnBuild 下完整建置");
    }

    [Fact]
    public void ServiceProvider_WhenSingletonDependsOnScopedService_ThrowsAtBuild()
    {
        using var factory = new ValidatingFactory(
            services => services.AddSingleton<SingletonDependingOnScopedService>());

        var act = () => factory.Services;

        act.Should().Throw<Exception>()
            .Which.ToString().Should().Contain(
                "Cannot consume scoped service",
                "ValidateOnBuild 必須在建置時抓到 Singleton 依賴 Scoped 的錯誤；若這條失敗，代表驗證沒有生效");
    }

    private sealed class SingletonDependingOnScopedService(IApplicationDbContext dbContext)
    {
        public IApplicationDbContext DbContext { get; } = dbContext;
    }

    private sealed class ValidatingFactory(Action<IServiceCollection>? configureExtraServices = null)
        : WebApplicationFactory<Program>
    {
        protected override IHost CreateHost(IHostBuilder builder)
        {
            builder.UseDefaultServiceProvider(options =>
            {
                options.ValidateScopes = true;
                options.ValidateOnBuild = true;
            });

            return base.CreateHost(builder);
        }

        // 以反射掃描而非手抄清單：新增的 hosted service 自動納入驗證。
        private static IEnumerable<Type> FindHostedServiceTypes()
            => new[] { LayerAssemblies.WebApi, LayerAssemblies.Infrastructure }
                .SelectMany(assembly => assembly.GetTypes())
                .Where(type => type is { IsClass: true, IsAbstract: false } && typeof(IHostedService).IsAssignableFrom(type));

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            // 組態沿用 ServiceRegistrationSnapshotTests：Testing 環境不啟動背景服務、不跑 migration、不連 DB。
            builder.UseEnvironment("Testing");
            builder.ConfigureAppConfiguration((_, configBuilder) =>
            {
                configBuilder.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Jwt:Issuer"] = "ProjectC.Tests",
                    ["Jwt:Audience"] = "ProjectC.Tests.Client",
                    ["Jwt:SigningKey"] = "integration-test-signing-key-not-for-prod-32+",
                    [$"{TicketSigningOptions.SectionName}:{nameof(TicketSigningOptions.SigningKey)}"] = new string('x', 32),
                });
            });

            // Testing 環境不註冊背景服務（避免連 DB），但它們是 Singleton，最容易注入 Scoped 服務；
            // 以一般 Singleton 註冊（不會被 host 啟動）讓 ValidateOnBuild 檢查它們的建構子相依。
            builder.ConfigureTestServices(services =>
            {
                foreach (var hostedServiceType in FindHostedServiceTypes())
                {
                    services.AddSingleton(hostedServiceType);
                }
            });

            if (configureExtraServices is not null)
            {
                builder.ConfigureTestServices(configureExtraServices);
            }
        }
    }
}
