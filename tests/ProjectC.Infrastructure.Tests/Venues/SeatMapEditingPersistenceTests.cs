using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Venues;

/// <summary>座位圖編輯的寫入、分頁查詢、版本鎖定讀取與「已有活動使用」（seat-map-editing tasks.md 1.2）。</summary>
[Collection(PostgresCollection.Name)]
public class SeatMapEditingPersistenceTests
{
    private const string MigrationBeforeSeatMapVersion = "20261226171028_AddEventPosterTakedown";

    private readonly PostgresFixture _fixture;

    public SeatMapEditingPersistenceTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task Migration_FromPreviousVersion_SetsExistingSeatMapVersionToZero()
    {
        var connectionString = await CreateDatabaseAsync();
        await using var dbContext = CreateContext(connectionString);
        await dbContext.GetService<IMigrator>().MigrateAsync(MigrationBeforeSeatMapVersion);
        var venue = new Venue(Guid.NewGuid(), "Legacy Venue");
        dbContext.Venues.Add(venue);
        await dbContext.SaveChangesAsync();
        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"""INSERT INTO "SeatMaps" ("Id", "VenueId") VALUES ({Guid.NewGuid()}, {venue.Id})""");

        await dbContext.GetService<IMigrator>().MigrateAsync();

        (await dbContext.SeatMaps.AsNoTracking().SingleAsync()).Version.Should().Be(0);
        dbContext.Database.HasPendingModelChanges().Should().BeFalse();
    }

    // 對應 AC: SME-REPLACE-001
    [Fact]
    public async Task ReplaceSeats_WhenSaved_ReloadsWithKeptIdNewSeatsAndVersion()
    {
        var seatMapId = await SeedSeatMapAsync(("A", "1", null), ("A", "2", null), ("A", "3", null));
        var keptId = (await ReadSeatMapAsync(seatMapId)).Seats.Single(s => s.SeatNumber == "1").Id;

        await EditAsync(seatMapId, m => m.ReplaceSeats([new("A", "1", "1"), new("B", "2", "2"), new("A", "4", null)]));

        var reloaded = await ReadSeatMapAsync(seatMapId);
        reloaded.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)).Should()
            .BeEquivalentTo([("A", "1", (string?)"1"), ("B", "2", "2"), ("A", "4", null)]);
        reloaded.Seats.Single(s => s.SeatNumber == "1").Id.Should().Be(keptId);
        reloaded.Version.Should().Be(1);
    }

    // 對應 AC: SME-ROW-001
    [Fact]
    public async Task UpdateRows_WhenSaved_ReloadsWithRowsAndUnchangedSeats()
    {
        var seatMapId = await SeedSeatMapAsync(("A", "1", null), ("A", "2", null));
        var before = (await ReadSeatMapAsync(seatMapId)).Seats.OrderBy(s => s.SeatNumber).ToList();

        await EditAsync(seatMapId, m => m.UpdateRows([new(before[0].Id, "1")], Guid.NewGuid(), DateTime.UtcNow));

        var reloaded = await ReadSeatMapAsync(seatMapId);
        var after = reloaded.Seats.OrderBy(s => s.SeatNumber).ToList();
        after.Select(s => (s.Id, s.ZoneCode, s.SeatNumber)).Should().Equal(before.Select(s => (s.Id, s.ZoneCode, s.SeatNumber)));
        after.Select(s => s.RowLabel).Should().Equal("1", null);
        reloaded.Version.Should().Be(1);
    }

    // 對應 AC: SME-REPLACE-006
    [Fact]
    public async Task ReplaceSeats_WithFiftyThousandDifferentSeats_ReplacesAll()
    {
        const int seatCount = 50_000;
        var seatMapId = await SeedSeatMapAsync();
        await EditAsync(seatMapId, m => m.ReplaceSeats(CreateSeats("A", seatCount)));

        await EditAsync(seatMapId, m => m.ReplaceSeats(CreateSeats("B", seatCount)));

        await using var readContext = _fixture.CreateDbContext();
        (await readContext.Seats.CountAsync(s => s.SeatMapId == seatMapId)).Should().Be(seatCount);
        (await readContext.Seats.CountAsync(s => s.SeatMapId == seatMapId && s.ZoneCode == "B")).Should().Be(seatCount);
    }

    // 對應 AC: SME-QUERY-001、SME-QUERY-002
    [Fact]
    public async Task GetPageAsync_WhenPaged_ReturnsEveryMapOnceInOrderWithCountsAndStableOrdinals()
    {
        var connectionString = await CreateDatabaseAsync();
        var venues = new[] { new Venue(Guid.NewGuid(), "同名場館"), new Venue(Guid.NewGuid(), "同名場館") };
        var seatMaps = Enumerable.Range(0, 5).Select(i => new SeatMap(Guid.NewGuid(), venues[i % 2].Id)).ToList();
        seatMaps[0].AddSeat("A", "1", "1");
        seatMaps[0].AddSeat("A", "2");
        seatMaps[0].AddSeat("A", "3");
        await using (var seedContext = CreateContext(connectionString))
        {
            await seedContext.Database.MigrateAsync();
            seedContext.Venues.AddRange(venues);
            seedContext.SeatMaps.AddRange(seatMaps);
            await seedContext.SaveChangesAsync();
        }

        await using var readContext = CreateContext(connectionString);
        var repository = new SeatMapRepository(readContext);
        var all = await repository.GetPageAsync(0, 100, CancellationToken.None);
        var paged = new List<SeatMapOverview>();
        for (var skip = 0; skip < 5; skip += 2)
        {
            var page = await repository.GetPageAsync(skip, 2, CancellationToken.None);
            page.TotalCount.Should().Be(5);
            paged.AddRange(page.Items);
        }

        var expectedOrder = seatMaps.OrderBy(m => m.VenueId).ThenBy(m => m.Id).Select(m => m.Id).ToList();
        all.Items.Select(i => i.Id).Should().Equal(expectedOrder);
        paged.Should().Equal(all.Items);
        foreach (var venue in venues)
        {
            all.Items.Where(i => i.VenueId == venue.Id).Select(i => i.Ordinal)
                .Should().Equal(Enumerable.Range(1, seatMaps.Count(m => m.VenueId == venue.Id)));
        }

        var withSeats = all.Items.Single(i => i.Id == seatMaps[0].Id);
        withSeats.Should().BeEquivalentTo(new { VenueName = "同名場館", SeatCount = 3, SeatsWithoutRowCount = 2 });
        (await repository.GetOrdinalAsync(withSeats.VenueId, withSeats.Id, CancellationToken.None)).Should().Be(withSeats.Ordinal);
        var last = all.Items[^1];
        (await repository.GetOrdinalAsync(last.VenueId, last.Id, CancellationToken.None)).Should().Be(last.Ordinal);
    }

    [Fact]
    public async Task GetPageAsync_WhenCancelled_Throws()
    {
        await using var dbContext = _fixture.CreateDbContext();

        var act = () => new SeatMapRepository(dbContext).GetPageAsync(0, 10, new CancellationToken(canceled: true));

        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task GetVersionLocked_WithoutTransaction_Throws(bool isForUpdate)
    {
        var seatMapId = await SeedSeatMapAsync();
        await using var dbContext = _fixture.CreateDbContext();

        var act = () => ReadLockedVersionAsync(new SeatMapRepository(dbContext), seatMapId, isForUpdate);

        await act.Should().ThrowAsync<InvalidOperationException>();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task GetVersionLocked_InTransaction_ReturnsDatabaseVersionNotTrackedOne(bool isForUpdate)
    {
        var seatMapId = await SeedSeatMapAsync(("A", "1", null));
        await using var dbContext = _fixture.CreateDbContext();
        var repository = new SeatMapRepository(dbContext);
        var tracked = await repository.GetByIdAsync(seatMapId, CancellationToken.None);
        await EditAsync(seatMapId, m => m.ReplaceSeats([new("A", "2", null)]));
        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        var version = await ReadLockedVersionAsync(repository, seatMapId, isForUpdate);
        var missing = await ReadLockedVersionAsync(repository, Guid.NewGuid(), isForUpdate);

        tracked!.Version.Should().Be(0);
        version.Should().Be(1);
        missing.Should().BeNull();
    }

    // FOR UPDATE 與任何鎖互斥；FOR SHARE 彼此相容、但擋住編輯。
    [Theory]
    [InlineData(true, "FOR SHARE", true)]
    [InlineData(false, "FOR SHARE", false)]
    [InlineData(false, "FOR UPDATE", true)]
    public async Task GetVersionLocked_HoldsExpectedRowLock(bool isForUpdate, string otherLockClause, bool isOtherBlocked)
    {
        var seatMapId = await SeedSeatMapAsync();
        await using var dbContext = _fixture.CreateDbContext();
        await using var transaction = await dbContext.Database.BeginTransactionAsync();
        await ReadLockedVersionAsync(new SeatMapRepository(dbContext), seatMapId, isForUpdate);

        await using var connection = new NpgsqlConnection(_fixture.ConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"""SELECT "Id" FROM "SeatMaps" WHERE "Id" = @id {otherLockClause} NOWAIT""";
        command.Parameters.AddWithValue("id", seatMapId);
        var act = () => command.ExecuteScalarAsync();

        if (isOtherBlocked)
        {
            (await act.Should().ThrowAsync<PostgresException>()).Which.SqlState.Should().Be(PostgresErrorCodes.LockNotAvailable);
        }
        else
        {
            (await act()).Should().Be(seatMapId);
        }
    }

    // 「已有活動使用」不分主辦方，也不論活動是否已結束。
    [Fact]
    public async Task GetSeatMapIdsInUseAsync_ReturnsDistinctMapsUsedByAnyOrganizerEvent()
    {
        var usedId = await SeedSeatMapAsync();
        var unusedId = await SeedSeatMapAsync();
        var otherUsedId = await SeedSeatMapAsync();
        await using (var seedContext = _fixture.CreateDbContext())
        {
            foreach (var (seatMapId, startAtUtc) in new[]
                     {
                         (usedId, DateTime.UtcNow.AddDays(-30)), (usedId, DateTime.UtcNow.AddDays(30)), (otherUsedId, DateTime.UtcNow.AddDays(30)),
                     })
            {
                var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(seedContext);
                var venueId = await seedContext.SeatMaps.Where(m => m.Id == seatMapId).Select(m => m.VenueId).SingleAsync();
                seedContext.Events.Add(new Event(Guid.NewGuid(), "In Use", startAtUtc, venueId, seatMapId, organizerId));
                await seedContext.SaveChangesAsync();
            }
        }

        await using var readContext = _fixture.CreateDbContext();
        var repository = new EventRepository(readContext);
        var inUse = await repository.GetSeatMapIdsInUseAsync([usedId, unusedId, otherUsedId], CancellationToken.None);
        var none = await repository.GetSeatMapIdsInUseAsync([], CancellationToken.None);

        inUse.Should().BeEquivalentTo([usedId, otherUsedId]);
        none.Should().BeEmpty();
    }

    private static Task<int?> ReadLockedVersionAsync(SeatMapRepository repository, Guid seatMapId, bool isForUpdate)
        => isForUpdate
            ? repository.GetVersionForUpdateAsync(seatMapId, CancellationToken.None)
            : repository.GetVersionForShareAsync(seatMapId, CancellationToken.None);

    private static List<SeatDefinition> CreateSeats(string zoneCode, int count)
        => Enumerable.Range(1, count).Select(i => new SeatDefinition(zoneCode, i.ToString(), null)).ToList();

    private async Task<Guid> SeedSeatMapAsync(params (string Zone, string Number, string? Row)[] seats)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var venue = new Venue(Guid.NewGuid(), "Editing Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        foreach (var (zone, number, row) in seats)
        {
            seatMap.AddSeat(zone, number, row);
        }

        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        await dbContext.SaveChangesAsync();
        return seatMap.Id;
    }

    // 比照正式路徑：以 Repository 載入已追蹤的座位圖，修改後存檔。
    private async Task EditAsync(Guid seatMapId, Action<SeatMap> edit)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var seatMap = await new SeatMapRepository(dbContext).GetByIdAsync(seatMapId, CancellationToken.None);
        edit(seatMap!);
        await dbContext.SaveChangesAsync();
    }

    private async Task<SeatMap> ReadSeatMapAsync(Guid seatMapId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await dbContext.SeatMaps.AsNoTracking().Include(m => m.Seats).SingleAsync(m => m.Id == seatMapId);
    }

    private async Task<string> CreateDatabaseAsync()
    {
        var databaseName = $"seatmap_{Guid.NewGuid():N}";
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
}
