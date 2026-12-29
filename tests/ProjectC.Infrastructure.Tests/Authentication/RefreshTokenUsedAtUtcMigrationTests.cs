using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Authentication;
using ProjectC.Domain.Members;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Authentication;

/// <summary>
/// refresh-token-grace-period tasks.md 1.3：實際執行新增 UsedAtUtc 欄位的 migration。結構比照 ExpiresAtUtcRenameMigrationTests：
/// 每個測試建立自己的獨立資料庫；停在前一支 migration 時目前的 EF model 已有新欄位，所以 Token 表只能以參數化原生 SQL 讀寫。
/// </summary>
[Collection(PostgresCollection.Name)]
public class RefreshTokenUsedAtUtcMigrationTests
{
    private const string MigrationBeforeColumn = "20261228165507_AddPosterImages";
    private const string AddColumnMigration = "AddRefreshTokenUsedAtUtc";
    private const int UsedStatus = 1;

    private static readonly DateTime Expiry = new(2026, 12, 1, 8, 30, 0, DateTimeKind.Utc);
    // PostgreSQL 只保留到微秒，用整秒值避免精度造成的假失敗。
    private static readonly DateTime UsedAt = new(2026, 11, 20, 3, 4, 5, DateTimeKind.Utc);

    private readonly PostgresFixture _fixture;

    public RefreshTokenUsedAtUtcMigrationTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    // 升版前已使用的 Token 不回填時間，因此一律沒有寬限期。
    [Fact]
    public async Task Up_WhenUsedTokenExists_KeepsRowWithoutUsedTime()
    {
        await using var dbContext = await CreateDatabaseAsync();
        await MigrateToAsync(dbContext, MigrationBeforeColumn);
        var seeded = await SeedUsedTokenAsync(dbContext);

        await MigrateToAsync(dbContext, AddColumnMigration);

        (await ReadTokenAsync(dbContext)).Should().Be(seeded);
        var usedAtValues = await dbContext.Database
            .SqlQuery<DateTime?>($"""SELECT "UsedAtUtc" AS "Value" FROM "RefreshTokens" """)
            .ToListAsync();
        usedAtValues.Should().Equal((DateTime?)null);
    }

    [Fact]
    public async Task Down_AfterUp_DropsColumnAndKeepsOtherFields()
    {
        await using var dbContext = await CreateDatabaseAsync();
        await MigrateToAsync(dbContext, MigrationBeforeColumn);
        var seeded = await SeedUsedTokenAsync(dbContext);
        await MigrateToAsync(dbContext, AddColumnMigration);

        await MigrateToAsync(dbContext, MigrationBeforeColumn);

        (await ReadTokenAsync(dbContext)).Should().Be(seeded);
        (await dbContext.Database.SqlQuery<string>($"""
            SELECT column_name AS "Value" FROM information_schema.columns
            WHERE table_name = 'RefreshTokens' AND column_name = 'UsedAtUtc'
            """).ToListAsync()).Should().BeEmpty();
    }

    [Fact]
    public async Task UsedAtUtc_AfterSavingToPostgres_ReadsBackAsSameUtcValue()
    {
        await using var dbContext = await CreateDatabaseAsync();
        await MigrateToAsync(dbContext);
        var member = await AddMemberAsync(dbContext);
        var token = RefreshToken.Issue(member.Id, "used-hash", Expiry);
        token.MarkAsUsed(UsedAt);
        dbContext.RefreshTokens.Add(token);
        await dbContext.SaveChangesAsync();
        dbContext.ChangeTracker.Clear();

        var stored = await dbContext.RefreshTokens.SingleAsync(t => t.Id == token.Id);

        stored.UsedAtUtc.Should().Be(UsedAt);
        stored.UsedAtUtc!.Value.Kind.Should().Be(DateTimeKind.Utc);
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

    private static Task MigrateToAsync(ApplicationDbContext dbContext, string? targetMigration = null)
        => dbContext.GetService<IMigrator>().MigrateAsync(targetMigration);

    private static async Task<Member> AddMemberAsync(ApplicationDbContext dbContext)
    {
        var member = Member.Register($"legacy-{Guid.NewGuid():N}@example.com", "Legacy Member", "hash");
        dbContext.Members.Add(member);
        await dbContext.SaveChangesAsync();
        return member;
    }

    private static async Task<SeededToken> SeedUsedTokenAsync(ApplicationDbContext dbContext)
    {
        var member = await AddMemberAsync(dbContext);
        var token = new SeededToken(Guid.NewGuid(), member.Id, "used-hash", UsedStatus, Expiry, Guid.NewGuid());

        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"""INSERT INTO "RefreshTokens" ("Id", "MemberId", "TokenHash", "Status", "ExpiresAtUtc", "PreviousTokenId") VALUES ({token.Id}, {token.MemberId}, {token.TokenHash}, {token.Status}, {token.ExpiresAtUtc}, {token.PreviousTokenId})""");

        return token;
    }

    private static Task<SeededToken> ReadTokenAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<SeededToken>($"""
            SELECT "Id", "MemberId", "TokenHash", "Status", "ExpiresAtUtc", "PreviousTokenId" FROM "RefreshTokens"
            """).SingleAsync();

    private sealed record SeededToken(Guid Id, Guid MemberId, string TokenHash, int Status, DateTime ExpiresAtUtc, Guid? PreviousTokenId);
}
