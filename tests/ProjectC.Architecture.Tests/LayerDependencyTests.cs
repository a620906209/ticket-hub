using System.Xml.Linq;
using FluentAssertions;
using NetArchTest.Rules;

namespace ProjectC.Architecture.Tests;

// CLAUDE.md「架構強制規則」：依賴方向由外向內單向 WebApi → Infrastructure → Application → Domain，
// 且 Domain.csproj 禁止任何 ProjectReference。
// NetArchTest 看型別實際使用，assembly 參考看編譯期連結，csproj 檢查則抓「宣告了但還沒用到」的參考，三者互補。
public class LayerDependencyTests
{
    private const string FixHint =
        "修法：把需要的『介面』放在內層（Domain／Application），實作放在 Infrastructure，透過 DI 反轉依賴；"
        + "不得為了讓編譯通過而新增反向 ProjectReference 或 using 外層命名空間。";

    public static TheoryData<string, string[]> ForbiddenNamespaces => new()
    {
        { "Domain", ["ProjectC.Application", "ProjectC.Infrastructure", "ProjectC.WebApi"] },
        { "Application", ["ProjectC.Infrastructure", "ProjectC.WebApi"] },
        { "Infrastructure", ["ProjectC.WebApi"] },
    };

    public static TheoryData<string, string[]> ForbiddenAssemblies => new()
    {
        { "Domain", ["ProjectC.Application", "ProjectC.Infrastructure", "ProjectC.WebApi"] },
        { "Application", ["ProjectC.Infrastructure", "ProjectC.WebApi"] },
        { "Infrastructure", ["ProjectC.WebApi"] },
    };

    [Theory]
    [MemberData(nameof(ForbiddenNamespaces))]
    public void LayerTypes_WhenUsingOuterLayerTypes_Fail(string layerName, string[] forbiddenNamespaces)
    {
        var assembly = LayerAssemblies.All.Single(candidate => candidate.GetName().Name == $"ProjectC.{layerName}");
        var violations = new List<string>();

        foreach (var forbiddenNamespace in forbiddenNamespaces)
        {
            var result = Types.InAssembly(assembly)
                .ShouldNot().HaveDependencyOn(forbiddenNamespace)
                .GetResult();

            violations.AddRange((result.FailingTypes ?? [])
                .Select(type => $"{type.FullName} → 依賴 {forbiddenNamespace}.*"));
        }

        violations.Should().BeEmpty(
            "{0} 層不得依賴外層，違規如下：\n{1}\n{2}",
            layerName,
            string.Join("\n", violations),
            FixHint);
    }

    [Theory]
    [MemberData(nameof(ForbiddenAssemblies))]
    public void LayerAssemblies_WhenReferencingOuterLayerAssemblies_Fail(string layerName, string[] forbiddenAssemblies)
    {
        var assembly = LayerAssemblies.All.Single(candidate => candidate.GetName().Name == $"ProjectC.{layerName}");

        var violations = assembly.GetReferencedAssemblies()
            .Select(reference => reference.Name)
            .Where(name => name is not null && forbiddenAssemblies.Contains(name))
            .ToList();

        violations.Should().BeEmpty(
            "ProjectC.{0} 編譯後參考了外層 assembly：{1}。\n{2}",
            layerName,
            string.Join(", ", violations),
            FixHint);
    }

    // 正向控制：反向依賴在編譯期不可能植入（會循環參考），無法用 mutation 證明兩種偵測器有效，
    // 改以「已知存在的合法依賴必須被偵測到」證明它們不會永遠空轉成綠燈。
    [Fact]
    public void DependencyDetectors_WhenGivenKnownInwardDependency_DetectIt()
    {
        var namespaceDetected = Types.InAssembly(LayerAssemblies.Infrastructure)
            .That().HaveDependencyOn("ProjectC.Application")
            .GetTypes();
        var assemblyDetected = LayerAssemblies.Infrastructure.GetReferencedAssemblies()
            .Any(reference => reference.Name == "ProjectC.Application");

        namespaceDetected.Should().NotBeEmpty("NetArchTest 必須偵測得到 Infrastructure 對 Application 的合法依賴，否則型別依賴規則形同虛設");
        assemblyDetected.Should().BeTrue("GetReferencedAssemblies 必須偵測得到 Infrastructure 對 Application 的參考，否則 assembly 參考規則形同虛設");
    }

    [Fact]
    public void DomainCsproj_WhenDeclaringProjectReference_Fails()
    {
        var csprojPath = Path.Combine(
            LayerAssemblies.RepositoryRoot, "src", "ProjectC.Domain", "ProjectC.Domain.csproj");

        var references = XDocument.Load(csprojPath)
            .Descendants("ProjectReference")
            .Select(element => (string?)element.Attribute("Include") ?? "(無 Include)")
            .ToList();

        references.Should().BeEmpty(
            "ProjectC.Domain.csproj 不得有任何 <ProjectReference>，目前宣告了：{0}。"
            + "未被使用的參考不會出現在編譯後的 assembly 參考，只有讀 csproj 才擋得住。{1}",
            string.Join(", ", references),
            FixHint);
    }
}
