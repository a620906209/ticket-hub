using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Venues;

/// <summary>座位的排：欄位寫入與長度上限，以及升級時既有座位保留且沒有排。</summary>
[Collection(PostgresCollection.Name)]
public class SeatRowLabelPersistenceTests
{
    private const string MigrationBeforeRowLabel = "20261108081752_RenameTokenExpiresAtToExpiresAtUtc";

    private readonly PostgresFixture _fixture;

    public SeatRowLabelPersistenceTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    private sealed record SeatRow(string ZoneCode, string SeatNumber, string? RowLabel);

    [Fact]
    public async Task Migration_FromPreviousVersion_KeepsExistingSeatsWithNullRowLabel()
    {
        await using var dbContext = await CreateDatabaseAsync();
        await dbContext.GetService<IMigrator>().MigrateAsync(MigrationBeforeRowLabel);
        await InsertLegacySeatsAsync(dbContext);

        await dbContext.GetService<IMigrator>().MigrateAsync();

        (await RowLabelColumnExistsAsync(dbContext)).Should().BeTrue();
        var seats = await dbContext.Database
            .SqlQuery<SeatRow>($"""SELECT "ZoneCode", "SeatNumber", "RowLabel" FROM "Seats" ORDER BY "SeatNumber" """)
            .ToListAsync();
        seats.Should().Equal(new SeatRow("A", "1", null), new SeatRow("A", "2", null));
    }

    [Fact]
    public async Task SeatMap_WithAndWithoutRowLabel_RoundTrips()
    {
        var seatMap = await CreateSeatMapWithVenueAsync();
        seatMap.AddSeat("A", "1", "VIP");
        seatMap.AddSeat("A", "2");

        await SaveAsync(seatMap);

        await using var readContext = _fixture.CreateDbContext();
        var seats = await readContext.Seats.Where(s => s.SeatMapId == seatMap.Id).OrderBy(s => s.SeatNumber).ToListAsync();
        seats.Select(s => s.RowLabel).Should().Equal("VIP", null);
    }

    [Fact]
    public async Task SeatMap_WithRowLabelOverTenCharacters_IsRejectedByDatabase()
    {
        var seatMap = await CreateSeatMapWithVenueAsync();
        seatMap.AddSeat("A", "1", new string('1', 11));

        var act = () => SaveAsync(seatMap);

        (await act.Should().ThrowAsync<DbUpdateException>())
            .WithInnerException<PostgresException>()
            .Which.SqlState.Should().Be(PostgresErrorCodes.StringDataRightTruncation);
    }

    private async Task<SeatMap> CreateSeatMapWithVenueAsync()
    {
        await using var dbContext = _fixture.CreateDbContext();
        var venue = new Venue(Guid.NewGuid(), "Row Label Venue");
        dbContext.Venues.Add(venue);
        await dbContext.SaveChangesAsync();
        return new SeatMap(Guid.NewGuid(), venue.Id);
    }

    private async Task SaveAsync(SeatMap seatMap)
    {
        await using var dbContext = _fixture.CreateDbContext();
        dbContext.SeatMaps.Add(seatMap);
        await dbContext.SaveChangesAsync();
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

    // 停在前一支 migration 時目前的 EF model 已含 RowLabel，所以座位只能以參數化 SQL 寫入。
    private static async Task InsertLegacySeatsAsync(ApplicationDbContext dbContext)
    {
        var venue = new Venue(Guid.NewGuid(), "Legacy Venue");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        dbContext.Venues.Add(venue);
        await dbContext.SaveChangesAsync();
        // 舊版 schema 沒有 SeatMaps.Version，以目前的 EF model 寫入會失敗。
        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"""INSERT INTO "SeatMaps" ("Id", "VenueId") VALUES ({seatMap.Id}, {venue.Id})""");
        foreach (var seatNumber in new[] { "1", "2" })
        {
            await dbContext.Database.ExecuteSqlInterpolatedAsync(
                $"""INSERT INTO "Seats" ("Id", "SeatMapId", "ZoneCode", "SeatNumber") VALUES ({Guid.NewGuid()}, {seatMap.Id}, {"A"}, {seatNumber})""");
        }
    }

    private static Task<bool> RowLabelColumnExistsAsync(ApplicationDbContext dbContext)
        => dbContext.Database.SqlQuery<int>($"""
            SELECT 1 AS "Value" FROM information_schema.columns
            WHERE table_name = 'Seats' AND column_name = 'RowLabel'
            """).AnyAsync();
}
