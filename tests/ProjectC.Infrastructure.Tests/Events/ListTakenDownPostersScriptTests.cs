using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Events;

/// <summary>
/// poster-takedown-history EPT-ROLLBACK-001：在 migration 建立的資料庫執行回滾檢查的查詢檔本身，欄位改名時會失敗。
/// 查詢列出整個資料庫的活動，因此每個測試建立自己的資料庫。
/// </summary>
[Collection(PostgresCollection.Name)]
public class ListTakenDownPostersScriptTests
{
    private const string ScriptName = "list-taken-down-posters.sql";

    private static readonly DateTime TakenDownAtUtc = new DateTime(2030, 1, 2, 3, 4, 5, DateTimeKind.Utc).AddTicks(1234560);

    private readonly PostgresFixture _fixture;

    public ListTakenDownPostersScriptTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record ScriptResult(List<string[]> Rows, List<string[]> CompletionRows);

    private sealed record Seed(Guid OrganizerId, Guid VenueId, Guid SeatMapId, Guid AdminMemberId);

    private sealed record EventPosterRow(Guid Id, string Title, string? PosterUrl, DateTime? PosterTakenDownAtUtc, Guid? PosterTakenDownByMemberId, string? PosterTakedownReason);

    private async Task<ApplicationDbContext> CreateMigratedDatabaseAsync()
    {
        var databaseName = $"script_{Guid.NewGuid():N}";
        await using (var serverContext = _fixture.CreateDbContext())
        {
            // 資料庫名稱是測試自己產生的 GUID，不含外部輸入；CREATE DATABASE 不支援參數化識別字。
            #pragma warning disable EF1002 // 理由同上方註解
            await serverContext.Database.ExecuteSqlRawAsync($"CREATE DATABASE \"{databaseName}\"");
            #pragma warning restore EF1002
        }

        var connectionString = new NpgsqlConnectionStringBuilder(_fixture.ConnectionString) { Database = databaseName }.ConnectionString;
        var dbContext = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql(connectionString).Options);
        await dbContext.Database.MigrateAsync();
        return dbContext;
    }

    private static async Task<Seed> SeedAsync(ApplicationDbContext dbContext)
    {
        var admin = Member.Register($"admin-{Guid.NewGuid():N}@example.com", "Admin", "hash");
        var venue = new Venue(Guid.NewGuid(), "Script Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        dbContext.Members.Add(admin);
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        return new Seed(organizerId, venue.Id, seatMap.Id, admin.Id);
    }

    private static Event AddEvent(ApplicationDbContext dbContext, Seed seed, string name, string? posterUrl, bool isTakenDown)
    {
        var @event = new Event(Guid.NewGuid(), name, TakenDownAtUtc.AddYears(1), seed.VenueId, seed.SeatMapId, seed.OrganizerId, posterUrl: "https://example.com/poster.png");
        if (isTakenDown)
            @event.TakeDownPoster(seed.AdminMemberId, TakenDownAtUtc, "不可輸出的下架原因");

        dbContext.Events.Add(@event);
        // 直接指定欄位值，模擬資料庫內任意的既有網址（含 null 與空字串）。
        dbContext.Entry(@event).Property(e => e.PosterUrl).CurrentValue = posterUrl;
        return @event;
    }

    private static Task<List<EventPosterRow>> ReadEventRowsAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<EventPosterRow>($"""
            SELECT "Id", "Title", "PosterUrl", "PosterTakenDownAtUtc", "PosterTakenDownByMemberId", "PosterTakedownReason"
            FROM "Events" ORDER BY "Id"
            """).ToListAsync();

    private static async Task<ScriptResult> ReadResultsAsync(NpgsqlConnection connection, string script)
    {
        await using var command = new NpgsqlCommand(script, connection);
        await using var reader = await command.ExecuteReaderAsync();
        var resultSets = new List<List<string[]>>();
        do
        {
            var rows = new List<string[]>();
            while (await reader.ReadAsync())
                rows.Add(Enumerable.Range(0, reader.FieldCount).Select(i => Convert.ToString(reader.GetValue(i))!).ToArray());

            resultSets.Add(rows);
        }
        while (await reader.NextResultAsync());

        resultSets.Should().HaveCount(2);
        return new ScriptResult(resultSets[0], resultSets[1]);
    }

    private static async Task<ScriptResult> RunScriptAsync(ApplicationDbContext dbContext)
    {
        await using var connection = new NpgsqlConnection(dbContext.Database.GetConnectionString());
        await connection.OpenAsync();
        return await ReadResultsAsync(connection, RepositoryScripts.ReadSql(ScriptName));
    }

    [Fact]
    public async Task ListScript_WhenPostersAreInDifferentStates_ListsOnlyTakenDownPostersWithUrlOnOneLine()
    {
        await using var dbContext = await CreateMigratedDatabaseAsync();
        var seed = await SeedAsync(dbContext);
        AddEvent(dbContext, seed, "Shown", "https://example.com/shown.png", isTakenDown: false);
        var listed = AddEvent(
            dbContext,
            seed,
            "甲\n乙\r丙\u001b丁\u009b戊\u2028己\u202e庚",
            "https://example.com/a\nb\rc\u001b[31md.png",
            isTakenDown: true);
        AddEvent(dbContext, seed, "Cleared", null, isTakenDown: true);
        AddEvent(dbContext, seed, "Empty", string.Empty, isTakenDown: true);
        await dbContext.SaveChangesAsync();
        var before = await ReadEventRowsAsync(dbContext);

        var result = await RunScriptAsync(dbContext);

        result.Rows.Should().ContainSingle().Which.Should().Equal(
            listed.Id.ToString(),
            "甲 乙 丙 丁 戊 己 庚",
            "2030-01-02T03:04:05.123456Z",
            "https://example.com/a b c [31md.png");
        result.CompletionRows.Should().ContainSingle().Which.Should().Equal("#END", "1");
        (await ReadEventRowsAsync(dbContext)).Should().Equal(before);
    }

    [Fact]
    public async Task ListScript_WhenNoPosterIsTakenDown_ReturnsEmptyListAndZeroCount()
    {
        await using var dbContext = await CreateMigratedDatabaseAsync();
        var seed = await SeedAsync(dbContext);
        AddEvent(dbContext, seed, "Shown", "https://example.com/shown.png", isTakenDown: false);
        await dbContext.SaveChangesAsync();

        var result = await RunScriptAsync(dbContext);

        result.Rows.Should().BeEmpty();
        result.CompletionRows.Should().ContainSingle().Which.Should().Equal("#END", "0");
    }

    // 兩個敘述必須看到同一份快照，否則清單與筆數可能不一致。移除結尾的 COMMIT，才能在同一交易內讀取交易設定。
    [Fact]
    public async Task ListScript_RunsInReadOnlyRepeatableReadTransaction()
    {
        await using var dbContext = await CreateMigratedDatabaseAsync();
        await using var connection = new NpgsqlConnection(dbContext.Database.GetConnectionString());
        await connection.OpenAsync();
        var script = RepositoryScripts.ReadSql(ScriptName).TrimEnd();
        script.Should().EndWith("COMMIT;");

        await ReadResultsAsync(connection, script[..^"COMMIT;".Length]);

        await using var command = new NpgsqlCommand(
            "SELECT current_setting('transaction_isolation') || '/' || current_setting('transaction_read_only')", connection);
        (await command.ExecuteScalarAsync()).Should().Be("repeatable read/on");
    }
}
