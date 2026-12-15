using System.Reflection;
using System.Runtime.CompilerServices;
using FluentAssertions;

namespace ProjectC.Architecture.Tests;

// CLAUDE.md「架構強制規則」：介面與實作不得放在同一專案，實作一律放 Infrastructure。
// 掃描範圍含 internal 與巢狀型別（例如 Infrastructure 內的 internal sealed UnitOfWorkConnection）；
// 只掃 src assembly，測試專案的 Fake 不在範圍內。
public class InterfaceImplementationPlacementTests
{
    // 現存違規白名單（只能縮小）：格式「介面 → 實作型別（assembly）」。目前無現存違規。
    private static readonly IReadOnlySet<string> KnownMisplacedImplementations = new HashSet<string>();

    [Fact]
    public void DomainAndApplicationInterfaces_WhenImplementedOutsideInfrastructure_Fail()
    {
        var interfaces = new[] { LayerAssemblies.Domain, LayerAssemblies.Application }
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type.IsInterface && !IsCompilerGenerated(type))
            .ToList();

        interfaces.Should().NotBeEmpty("掃不到任何介面時規則會空轉成永遠綠燈");

        var violations = new List<string>();
        foreach (var implementation in LayerAssemblies.All.SelectMany(assembly => assembly.GetTypes()))
        {
            if (implementation.IsInterface
                || IsCompilerGenerated(implementation)
                || implementation.Assembly == LayerAssemblies.Infrastructure)
            {
                continue;
            }

            foreach (var implemented in implementation.GetInterfaces().Select(Normalize))
            {
                if (interfaces.Contains(implemented))
                {
                    violations.Add(
                        $"{implemented.FullName} → {implementation.FullName}（{implementation.Assembly.GetName().Name}）");
                }
            }
        }

        violations.Sort(StringComparer.Ordinal);
        DomainEntityEncapsulationTests.AssertAgainstAllowList(
            violations, KnownMisplacedImplementations, nameof(KnownMisplacedImplementations),
            "Domain／Application 定義的介面，實作只能在 ProjectC.Infrastructure。"
            + "修法：把實作移到 Infrastructure，並在 Infrastructure／WebApi 的 DI 擴充方法註冊；"
            + "若只是想在 Application 共用邏輯，改用不實作該介面的一般類別。");
    }

    private static Type Normalize(Type type) => type.IsGenericType ? type.GetGenericTypeDefinition() : type;

    private static bool IsCompilerGenerated(MemberInfo type) => type.IsDefined(typeof(CompilerGeneratedAttribute), false);
}
