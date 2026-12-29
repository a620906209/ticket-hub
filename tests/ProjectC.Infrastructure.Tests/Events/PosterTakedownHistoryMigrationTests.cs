using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Events;

/// <summary>
/// poster-takedown-history：實際執行 AddPosterTakedownRecords 與補登查詢檔。每個測試建立自己的資料庫。
/// 目前的 EF 模型比前一支 migration 的 schema 多了欄位，在舊 schema 寫入活動時以 SQL 進行。
/// </summary>
[Collection(PostgresCollection.Name)]
public class PosterTakedownHistoryMigrationTests
{
    private const string MigrationBeforeHistory = "20261228140339_AddSeatMapRowChanges";
    private const string HistoryMigrationSuffix = "_AddPosterTakedownRecords";
    private const string PosterUrl = "https://example.com/poster.png";

    private static readonly DateTime BaseTime = new(2030, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly PostgresFixture _fixture;

    public PosterTakedownHistoryMigrationTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record Seed(Guid OrganizerId, Guid VenueId, Guid SeatMapId, Guid AdminMemberId);

    private sealed record EventPosterRow(Guid Id, string? PosterUrl, DateTime? PosterTakenDownAtUtc, Guid? PosterTakenDownByMemberId, string? PosterTakedownReason);

    private async Task<string> CreateDatabaseAsync()
    {
        var databaseName = $"migration_{Guid.NewGuid():N}";
        await using (var serverContext = _fixture.CreateDbContext())
        {
            // 資料庫名稱是測試自己產生的 GUID，不含外部輸入；CREATE DATABASE 不支援參數化識別字。
            #pragma warning disable EF1002 // 理由同上方註解
            await serverContext.Database.ExecuteSqlRawAsync($"CREATE DATABASE \"{databaseName}\"");
            #pragma warning restore EF1002
        }

        return new NpgsqlConnectionStringBuilder(_fixture.ConnectionString) { Database = databaseName }.ConnectionString;
    }

    private static ApplicationDbContext CreateContext(string connectionString)
        => new(new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql(connectionString).Options);

    private static Task MigrateToAsync(ApplicationDbContext dbContext, string? targetMigration = null)
        => dbContext.GetService<IMigrator>().MigrateAsync(targetMigration);

    private static async Task<Seed> SeedAsync(ApplicationDbContext dbContext)
    {
        var admin = Member.Register($"admin-{Guid.NewGuid():N}@example.com", "Admin", "hash");
        var venue = new Venue(Guid.NewGuid(), "History Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        dbContext.Members.Add(admin);
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        return new Seed(organizerId, venue.Id, seatMap.Id, admin.Id);
    }

    private static Event AddEvent(ApplicationDbContext dbContext, Seed seed)
    {
        var @event = new Event(Guid.NewGuid(), "Event", BaseTime.AddYears(1), seed.VenueId, seed.SeatMapId, seed.OrganizerId, posterUrl: PosterUrl);
        dbContext.Events.Add(@event);
        return @event;
    }

    // 舊 schema 沒有後續 migration 加上的欄位，不能用目前的 EF 模型寫入；下架狀態仍由 Domain 方法產生。
    private static async Task<Event> InsertEventAtPreviousSchemaAsync(ApplicationDbContext dbContext, Seed seed, string? takedownReason = null)
    {
        var @event = new Event(Guid.NewGuid(), "Event", BaseTime.AddYears(1), seed.VenueId, seed.SeatMapId, seed.OrganizerId, posterUrl: PosterUrl);
        if (takedownReason is not null)
        {
            @event.TakeDownPoster(seed.AdminMemberId, BaseTime.AddDays(1), takedownReason);
        }

        await dbContext.Database.ExecuteSqlAsync($"""
            INSERT INTO "Events" ("Id", "Title", "StartAtUtc", "VenueId", "SeatMapId", "OrganizerId", "PosterUrl",
                "PosterTakenDownAtUtc", "PosterTakenDownByMemberId", "PosterTakedownReason")
            VALUES ({@event.Id}, {@event.Title}, {@event.StartAtUtc}, {@event.VenueId}, {@event.SeatMapId}, {@event.OrganizerId}, {@event.PosterUrl},
                {@event.PosterTakenDownAtUtc}, {@event.PosterTakenDownByMemberId}, {@event.PosterTakedownReason})
            """);
        return @event;
    }

    private static Task<List<EventPosterRow>> ReadEventRowsAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<EventPosterRow>($"""
            SELECT "Id", "PosterUrl", "PosterTakenDownAtUtc", "PosterTakenDownByMemberId", "PosterTakedownReason"
            FROM "Events" ORDER BY "Id"
            """).ToListAsync();

    private static Task<List<PosterTakedownRecord>> ReadRecordsAsync(ApplicationDbContext dbContext)
        => dbContext.PosterTakedownRecords.AsNoTracking().OrderBy(r => r.OccurredAtUtc).ToListAsync();

    private static Task<bool> HistoryTableExistsAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<int>($"""
            SELECT 1 AS "Value" FROM information_schema.tables WHERE table_name = 'PosterTakedownRecords'
            """).AnyAsync();

    private static Task<bool> IsHistoryMigrationAppliedAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<int>($"""
            SELECT 1 AS "Value" FROM "__EFMigrationsHistory" WHERE "MigrationId" LIKE {"%" + HistoryMigrationSuffix}
            """).AnyAsync();

    // EPT-HISTORY-005
    [Fact]
    public async Task Up_WhenPostersAreTakenDown_BackfillsOnlyThoseAndKeepsEventsUnchanged()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var dbContext = CreateContext(connectionString);
        await MigrateToAsync(dbContext, MigrationBeforeHistory);
        var seed = await SeedAsync(dbContext);
        await dbContext.SaveChangesAsync();
        var takenDown = await InsertEventAtPreviousSchemaAsync(dbContext, seed, "圖片侵權");
        await InsertEventAtPreviousSchemaAsync(dbContext, seed);
        var before = await ReadEventRowsAsync(dbContext);

        await MigrateToAsync(dbContext);

        var record = (await ReadRecordsAsync(dbContext)).Should().ContainSingle().Subject;
        record.Id.Should().NotBeEmpty();
        record.EventId.Should().Be(takenDown.Id);
        record.Action.Should().Be(PosterTakedownAction.TakenDown);
        record.OperatorMemberId.Should().Be(seed.AdminMemberId);
        record.OccurredAtUtc.Should().Be(BaseTime.AddDays(1));
        record.Reason.Should().Be("圖片侵權");
        (await ReadEventRowsAsync(dbContext)).Should().Equal(before);
    }

    // EPT-HISTORY-006：資料不完整時整支 migration 回復，不產生不完整的紀錄。
    [Theory]
    [InlineData("PosterTakedownReason")]
    [InlineData("PosterTakenDownByMemberId")]
    public async Task Up_WhenTakedownDataIsIncomplete_FailsAndKeepsPreviousState(string missingColumn)
    {
        var connectionString = await CreateDatabaseAsync();
        await using var dbContext = CreateContext(connectionString);
        await MigrateToAsync(dbContext, MigrationBeforeHistory);
        var seed = await SeedAsync(dbContext);
        await dbContext.SaveChangesAsync();
        await InsertEventAtPreviousSchemaAsync(dbContext, seed, "圖片侵權");
        // 欄位名稱來自上方 InlineData 的固定字串；識別字不支援參數化。
        #pragma warning disable EF1002 // 理由同上方註解
        await dbContext.Database.ExecuteSqlRawAsync($"UPDATE \"Events\" SET \"{missingColumn}\" = NULL");
        #pragma warning restore EF1002
        var before = await ReadEventRowsAsync(dbContext);

        var act = () => MigrateToAsync(dbContext);

        await act.Should().ThrowAsync<PostgresException>();
        (await HistoryTableExistsAsync(dbContext)).Should().BeFalse();
        (await IsHistoryMigrationAppliedAsync(dbContext)).Should().BeFalse();
        (await ReadEventRowsAsync(dbContext)).Should().Equal(before);
    }

    [Fact]
    public async Task Down_WhenApplied_DropsHistoryTableAndKeepsEvents()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var dbContext = CreateContext(connectionString);
        await MigrateToAsync(dbContext);
        var seed = await SeedAsync(dbContext);
        AddEvent(dbContext, seed).TakeDownPoster(seed.AdminMemberId, BaseTime, "圖片侵權");
        await dbContext.SaveChangesAsync();
        var before = await ReadEventRowsAsync(dbContext);

        await MigrateToAsync(dbContext, MigrationBeforeHistory);

        (await HistoryTableExistsAsync(dbContext)).Should().BeFalse();
        (await IsHistoryMigrationAppliedAsync(dbContext)).Should().BeFalse();
        (await ReadEventRowsAsync(dbContext)).Should().Equal(before);
    }

    // EPT-HISTORY-007
    [Fact]
    public async Task BackfillScript_WhenRunTwice_AddsOnlyTheMissingTakedownOnce()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var dbContext = CreateContext(connectionString);
        await MigrateToAsync(dbContext);
        var seed = await SeedAsync(dbContext);
        // 甲：有「下架、恢復」兩筆紀錄後，由不寫紀錄的舊版再次下架。
        var redoneByOldVersion = AddEvent(dbContext, seed);
        dbContext.PosterTakedownRecords.Add(redoneByOldVersion.TakeDownPoster(seed.AdminMemberId, BaseTime, "原因 A"));
        dbContext.PosterTakedownRecords.Add(redoneByOldVersion.RestorePoster(seed.AdminMemberId, BaseTime.AddHours(1)));
        redoneByOldVersion.TakeDownPoster(seed.AdminMemberId, BaseTime.AddHours(2), "原因 B");
        // 乙：目前下架已有紀錄。丙：未下架。
        var alreadyRecorded = AddEvent(dbContext, seed);
        dbContext.PosterTakedownRecords.Add(alreadyRecorded.TakeDownPoster(seed.AdminMemberId, BaseTime.AddHours(3), "原因 C"));
        AddEvent(dbContext, seed);
        await dbContext.SaveChangesAsync();
        var eventsBefore = await ReadEventRowsAsync(dbContext);
        var recordIdsBefore = (await ReadRecordsAsync(dbContext)).Select(r => r.Id).ToList();
        var script = RepositoryScripts.ReadSql("backfill-poster-takedown-records.sql");

        await dbContext.Database.ExecuteSqlRawAsync(script);

        var added = (await ReadRecordsAsync(dbContext)).Where(r => !recordIdsBefore.Contains(r.Id)).Should().ContainSingle().Subject;
        added.EventId.Should().Be(redoneByOldVersion.Id);
        added.Action.Should().Be(PosterTakedownAction.TakenDown);
        added.OperatorMemberId.Should().Be(seed.AdminMemberId);
        added.OccurredAtUtc.Should().Be(BaseTime.AddHours(2));
        added.Reason.Should().Be("原因 B");

        await dbContext.Database.ExecuteSqlRawAsync(script);

        (await ReadRecordsAsync(dbContext)).Should().HaveCount(recordIdsBefore.Count + 1);
        (await ReadEventRowsAsync(dbContext)).Should().Equal(eventsBefore);
    }
}
