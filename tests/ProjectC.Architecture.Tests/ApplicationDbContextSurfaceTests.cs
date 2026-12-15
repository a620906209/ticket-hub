using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ProjectC.Application.Common.Interfaces;

namespace ProjectC.Architecture.Tests;

// CLAUDE.md「架構強制規則．資料存取」：IApplicationDbContext 的 DbSet 範圍已凍結在會員／主辦方 Entity，
// 其餘 Entity 一律走 Repository。白名單雙向相等：多出與缺少都失敗。
public class ApplicationDbContextSurfaceTests
{
    private static readonly IReadOnlySet<string> AllowedDbSets = new HashSet<string>
    {
        "Members:ProjectC.Domain.Members.Member",
        "RefreshTokens:ProjectC.Domain.Authentication.RefreshToken",
        "PasswordResetTokens:ProjectC.Domain.Authentication.PasswordResetToken",
        "Organizers:ProjectC.Domain.Organizers.Organizer",
        "OrganizerMembers:ProjectC.Domain.Organizers.OrganizerMember",
    };

    // DbSet 以外允許的成員；Set<T>()、IQueryable、Database 等會成為繞過 Repository 的後門，一律不允許。
    private static readonly IReadOnlySet<string> AllowedNonDbSetMembers = new HashSet<string> { "SaveChangesAsync" };

    [Fact]
    public void ApplicationDbContextInterface_WhenExposingMembersOtherThanDbSets_Fails()
    {
        var contracts = typeof(IApplicationDbContext).GetInterfaces().Prepend(typeof(IApplicationDbContext)).ToList();
        var members = contracts.SelectMany(contract => contract.GetProperties()
                .Where(property => !(property.PropertyType.IsGenericType
                                     && property.PropertyType.GetGenericTypeDefinition() == typeof(DbSet<>)))
                .Select(property => property.Name)
            .Concat(contract.GetMethods().Where(method => !method.IsSpecialName).Select(method => method.Name)))
            .Where(name => !AllowedNonDbSetMembers.Contains(name))
            .Order(StringComparer.Ordinal)
            .ToList();

        members.Should().BeEmpty(
            "IApplicationDbContext 出現 DbSet 與 SaveChangesAsync 以外的成員：{0}。這類成員（Set<T>()、IQueryable、Database 等）"
            + "等同讓 Handler 直接查詢任意 Entity，繞過「新增 Entity 一律走 Repository」的決議，修改需使用者核准。",
            string.Join(", ", members));
    }

    [Fact]
    public void ApplicationDbContextInterface_WhenDbSetsDifferFromFrozenList_Fails()
    {
        var actual = typeof(IApplicationDbContext).GetInterfaces().Prepend(typeof(IApplicationDbContext))
            .SelectMany(contract => contract.GetProperties())
            .Where(property => property.PropertyType.IsGenericType
                               && property.PropertyType.GetGenericTypeDefinition() == typeof(DbSet<>))
            .Select(property => $"{property.Name}:{property.PropertyType.GetGenericArguments()[0].FullName}")
            .ToHashSet();

        var added = actual.Except(AllowedDbSets).Order(StringComparer.Ordinal).ToList();
        var removed = AllowedDbSets.Except(actual).Order(StringComparer.Ordinal).ToList();

        (added.Count + removed.Count).Should().Be(
            0,
            "IApplicationDbContext 的 DbSet 與凍結白名單不一致。\n多出（不允許新增）：{0}\n缺少（不允許移除）：{1}\n"
            + "新增 Entity 一律走 Repository：在 Domain 定義 I<Entity>Repository，在 Infrastructure 實作；"
            + "DbSet 只加在 ApplicationDbContext 本身。白名單是 2026-10-16 決議凍結的既有範圍"
            + "（docs/archive/2026-10-16-project-review.md 3.1），修改需使用者核准，不是讓測試通過的手段。",
            string.Join(", ", added),
            string.Join(", ", removed));
    }
}
