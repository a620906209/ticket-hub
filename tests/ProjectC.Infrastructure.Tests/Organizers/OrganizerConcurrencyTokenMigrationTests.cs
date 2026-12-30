using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Organizers;

/// <summary>
/// xmin 是 PostgreSQL 的系統欄位，migration 只為了讓 model snapshot 一致，MUST NOT 變更資料表
/// （organizer-review-concurrency design.md 決策 5）。
/// </summary>
[Collection(PostgresCollection.Name)]
public class OrganizerConcurrencyTokenMigrationTests
{
    private const string MigrationBeforeToken = "20261229092353_AddRefreshTokenUsedAtUtc";
    private const string AddTokenMigration = "AddOrganizerConcurrencyToken";

    private static readonly DateTime AppliedAt = new(2026, 11, 20, 3, 4, 5, DateTimeKind.Utc);

    private readonly PostgresFixture _fixture;

    public OrganizerConcurrencyTokenMigrationTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Theory]
    [InlineData(MigrationBeforeToken, AddTokenMigration)]
    [InlineData(AddTokenMigration, MigrationBeforeToken)]
    public void GenerateScript_ForTokenMigration_DoesNotAlterAnyTable(string fromMigration, string toMigration)
    {
        using var dbContext = _fixture.CreateDbContext();

        var script = dbContext.GetService<IMigrator>().GenerateScript(fromMigration, toMigration);

        script.Should().Contain("__EFMigrationsHistory", "否則可能產生空腳本而誤通過");
        script.Should().NotContain("ALTER TABLE");
    }

    [Fact]
    public async Task UpThenDown_WhenOrganizerExists_KeepsData()
    {
        await using var dbContext = await CreateDatabaseAsync();
        var migrator = dbContext.GetService<IMigrator>();
        await migrator.MigrateAsync(MigrationBeforeToken);
        var member = Member.Register($"legacy-{Guid.NewGuid():N}@example.com", "Legacy Member", "hash");
        var organizer = Organizer.Apply(Guid.NewGuid(), "Legacy Organizer", member.Id, AppliedAt);
        organizer.Approve(member.Id, AppliedAt);
        dbContext.Members.Add(member);
        dbContext.Organizers.Add(organizer);
        await dbContext.SaveChangesAsync();

        await migrator.MigrateAsync(AddTokenMigration);
        var afterUp = await dbContext.Organizers.AsNoTracking().SingleAsync();
        await migrator.MigrateAsync(MigrationBeforeToken);
        var afterDown = await dbContext.Organizers.AsNoTracking().SingleAsync();

        afterUp.Should().BeEquivalentTo(organizer);
        afterDown.Should().BeEquivalentTo(organizer);
    }

    private async Task<ApplicationDbContext> CreateDatabaseAsync()
    {
        var databaseName = $"migration_{Guid.NewGuid():N}";
        await using (var serverContext = _fixture.CreateDbContext())
        {
            // 資料庫名稱是測試自己產生的 GUID，不含外部輸入；CREATE DATABASE 不支援參數化識別字。
            #pragma warning disable EF1002 // 理由同上方註解
            await serverContext.Database.ExecuteSqlRawAsync($"CREATE DATABASE \"{databaseName}\"");
            #pragma warning restore EF1002
        }

        var connectionString = new NpgsqlConnectionStringBuilder(_fixture.ConnectionString) { Database = databaseName }.ConnectionString;
        return new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql(connectionString).Options);
    }
}
