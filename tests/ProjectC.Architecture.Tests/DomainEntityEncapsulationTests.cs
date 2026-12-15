using System.Reflection;
using System.Runtime.CompilerServices;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ProjectC.Infrastructure.Persistence;

namespace ProjectC.Architecture.Tests;

// CLAUDE.md「架構強制規則」：Domain Entity 內部狀態一律 private set，外部只能透過方法修改（Rich Domain Model）。
// 「Entity」以 ApplicationDbContext 的 EF 模型為準：新 Entity 一進 DbContext 就自動納入，
// 而 positional record（編譯後有 public init setter）因為不在 EF 模型中，不會被誤判。
public class DomainEntityEncapsulationTests
{
    private const BindingFlags AllDeclaredInstance =
        BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;

    // 現存違規白名單（只能縮小）：key 為「型別全名.屬性名」。目前無現存違規。
    private static readonly IReadOnlySet<string> KnownSetterViolations = new HashSet<string>();

    // 有 Id 屬性的非 record class 卻不在 EF 模型中：key 為型別全名。目前無現存例外。
    private static readonly IReadOnlySet<string> KnownUnmappedIdTypes = new HashSet<string>();

    [Fact]
    public void DomainEntities_WhenSetterIsPublicOrInternal_Fail()
    {
        var violations = GetDomainEntityTypes()
            .SelectMany(GetExposedSetters)
            .Order(StringComparer.Ordinal)
            .ToList();

        AssertAgainstAllowList(violations, KnownSetterViolations, nameof(KnownSetterViolations),
            "Domain Entity 的屬性 setter 一律 private（public／internal／protected 皆違規）。"
            + "修法：改成 private set，並新增表達業務意圖的方法（Rich Domain Model）；"
            + "EF Core 透過 private setter／建構子繫結即可運作（本專案 EF ctor-binding 需在設定中明確 Property()）。");
    }

    [Fact]
    public void DomainTypes_WhenHavingIdButNotInEfModel_Fail()
    {
        var mappedTypes = GetDomainEntityTypes().ToHashSet();

        var violations = LayerAssemblies.Domain.GetTypes()
            .Where(type => type.IsClass && !type.IsAbstract && !IsCompilerGenerated(type) && !IsRecord(type))
            .Where(type => type.GetProperties().Any(property => property.Name == "Id"))
            .Where(type => !mappedTypes.Contains(type))
            .Select(type => type.FullName!)
            .Order(StringComparer.Ordinal)
            .ToList();

        AssertAgainstAllowList(violations, KnownUnmappedIdTypes, nameof(KnownUnmappedIdTypes),
            "Domain 中有 Id 屬性的 class 不在 ApplicationDbContext 的 EF 模型中，Entity 封裝規則不會檢查它。"
            + "修法：若它是 Entity，在 ApplicationDbContext 註冊（DbSet 或 IEntityTypeConfiguration）；"
            + "若不是，改成 record／移除 Id，或在白名單附理由（需使用者確認）。");
    }

    private static List<Type> GetDomainEntityTypes()
    {
        // UseNpgsql 只建立選項，建模型不會連線。
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=unused;Database=unused")
            .Options;
        using var context = new ApplicationDbContext(options);

        var entityTypes = context.Model.GetEntityTypes()
            .Select(entityType => entityType.ClrType)
            .Where(type => type.Assembly == LayerAssemblies.Domain)
            .Distinct()
            .ToList();

        // 模型讀不到 Domain 型別時規則會空轉成永遠綠燈，必須失敗。
        entityTypes.Should().NotBeEmpty("EF 模型應包含 Domain Entity，否則封裝規則沒有檢查任何東西");
        return entityTypes;
    }

    private static IEnumerable<string> GetExposedSetters(Type entityType)
    {
        for (var current = entityType;
             current is not null && current.Assembly == LayerAssemblies.Domain;
             current = current.BaseType)
        {
            foreach (var field in current.GetFields(AllDeclaredInstance))
            {
                if (!field.IsPrivate && !field.IsFamily && !field.IsFamilyAndAssembly && !field.IsInitOnly
                    && !field.IsDefined(typeof(CompilerGeneratedAttribute), false))
                {
                    yield return $"{current.FullName}.{field.Name}（欄位）";
                }
            }

            foreach (var property in current.GetProperties(AllDeclaredInstance))
            {
                var setter = property.SetMethod;
                if (setter is not null && !setter.IsPrivate)
                {
                    yield return $"{current.FullName}.{property.Name}";
                }
            }
        }
    }

    private static bool IsRecord(Type type) => type.GetMethod("<Clone>$", AllDeclaredInstance) is not null;

    private static bool IsCompilerGenerated(Type type) => type.IsDefined(typeof(CompilerGeneratedAttribute), false);

    internal static void AssertAgainstAllowList(
        IReadOnlyCollection<string> violations,
        IReadOnlySet<string> allowList,
        string allowListName,
        string fixHint)
    {
        var unexpected = violations.Where(violation => !allowList.Contains(violation)).ToList();
        var stale = allowList.Where(entry => !violations.Contains(entry)).Order(StringComparer.Ordinal).ToList();

        unexpected.Should().BeEmpty(
            "發現新違規：\n{0}\n{1}",
            string.Join("\n", unexpected),
            fixHint);
        stale.Should().BeEmpty(
            "白名單 {0} 中的下列項目已不再違規，請從白名單刪除（白名單只能縮小）：\n{1}",
            allowListName,
            string.Join("\n", stale));
    }
}
