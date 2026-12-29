using System.Data.Common;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Events;

/// <summary>
/// poster-rehosting：圖片資料表與查詢。待補存查詢不帶任何範圍條件，因此每個測試方法各自啟動獨立的 Postgres。
/// </summary>
public class PosterImageRepositoryTests : IAsyncLifetime
{
    private const string MigrationBeforeImages = "20261228152907_AddPosterTakedownRecords";
    private const string PosterUrl = "https://example.com/poster.png";

    private static readonly DateTime BaseTime = new(2030, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly byte[] Content = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0xFF, 0x10];

    private readonly PostgresFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();

    public Task DisposeAsync() => _fixture.DisposeAsync();

    private sealed record Seed(Guid OrganizerId, Guid VenueId, Guid SeatMapId, Guid AdminMemberId);

    private static async Task<Seed> SeedAsync(ApplicationDbContext dbContext)
    {
        var venue = new Venue(Guid.NewGuid(), $"Image Venue {Guid.NewGuid():N}");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        var admin = Member.Register($"admin-{Guid.NewGuid():N}@example.com", "Admin", "hash");
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        dbContext.Members.Add(admin);
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        await dbContext.SaveChangesAsync();
        return new Seed(organizerId, venue.Id, seatMap.Id, admin.Id);
    }

    private static Event NewEvent(Seed seed, string? posterUrl = PosterUrl, DateTime? createdAtUtc = null, Guid? organizerId = null)
        => new(Guid.NewGuid(), "Event", BaseTime.AddYears(1), seed.VenueId, seed.SeatMapId, organizerId ?? seed.OrganizerId,
            posterUrl: posterUrl, createdAtUtc: createdAtUtc);

    private static PosterImage NewImage()
    {
        PosterImage.TryCreate(Guid.NewGuid(), Content, BaseTime, out var image).Should().BeNull();
        return image!;
    }

    private async Task<(Event Event, PosterImage Image)> SaveWithImageAsync(Seed seed, Guid? organizerId = null)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var image = NewImage();
        var @event = NewEvent(seed, organizerId: organizerId);
        @event.AttachPosterImage(image.Id);
        new PosterImageRepository(dbContext).Add(image);
        dbContext.Events.Add(@event);
        await dbContext.SaveChangesAsync();
        return (@event, image);
    }

    private async Task<T> ReadAsync<T>(Func<PosterImageRepository, Task<T>> read)
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await read(new PosterImageRepository(dbContext));
    }

    private async Task<Seed> SeedNewAsync()
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await SeedAsync(dbContext);
    }

    [Fact]
    public async Task Add_WhenSavedWithEvent_StoresIdenticalBytesAndLinksEvent()
    {
        var seed = await SeedNewAsync();

        var (@event, image) = await SaveWithImageAsync(seed);

        var byId = await ReadAsync(repository => repository.GetPublicByIdAsync(image.Id, default));
        byId.Should().NotBeNull();
        byId!.Content.Should().Equal(Content);
        byId.ContentType.Should().Be("image/png");
        byId.CreatedAtUtc.Should().Be(BaseTime);
        var byEvent = await ReadAsync(repository => repository.GetByEventIdAsync(@event.Id, default));
        byEvent!.Id.Should().Be(image.Id);
        byEvent.Content.Should().Equal(Content);
        await using var dbContext = _fixture.CreateDbContext();
        (await new EventRepository(dbContext).GetByIdAsync(@event.Id, default))!.PosterImageId.Should().Be(image.Id);
    }

    [Fact]
    public async Task GetPublicMetadataAsync_WhenImageIsPublic_DoesNotSelectContent()
    {
        var seed = await SeedNewAsync();
        var (_, image) = await SaveWithImageAsync(seed);
        var recorder = new CommandRecorder();
        await using var dbContext = _fixture.CreateDbContext(recorder);

        var metadata = await new PosterImageRepository(dbContext).GetPublicMetadataAsync(image.Id, default);

        metadata.Should().Be(new PosterImageMetadata(image.Id, "image/png"));
        recorder.Commands.Should().ContainSingle().Which.Should().Contain("\"ContentType\"").And.NotContain("\"Content\"");
    }

    [Fact]
    public async Task GetPublic_WhenTakenDownOrUnused_ReturnsNullWhileEventReadStillReturnsImage()
    {
        var seed = await SeedNewAsync();
        var (@event, image) = await SaveWithImageAsync(seed);
        var unused = NewImage();
        await using (var dbContext = _fixture.CreateDbContext())
        {
            dbContext.Add(unused);
            var stored = await dbContext.Events.SingleAsync(e => e.Id == @event.Id);
            stored.TakeDownPoster(seed.AdminMemberId, BaseTime, "原因");
            await dbContext.SaveChangesAsync();
        }

        (await ReadAsync(repository => repository.GetPublicMetadataAsync(image.Id, default))).Should().BeNull();
        (await ReadAsync(repository => repository.GetPublicByIdAsync(image.Id, default))).Should().BeNull();
        (await ReadAsync(repository => repository.GetPublicMetadataAsync(unused.Id, default))).Should().BeNull();
        (await ReadAsync(repository => repository.GetPublicByIdAsync(unused.Id, default))).Should().BeNull();
        (await ReadAsync(repository => repository.GetByEventIdAsync(@event.Id, default)))!.Content.Should().Equal(Content);
    }

    [Fact]
    public async Task GetByEventIdAsync_WhenEventOrImageIsMissing_ReturnsNull()
    {
        var seed = await SeedNewAsync();
        await SaveWithImageAsync(seed);
        var withoutImage = NewEvent(seed);
        await using (var dbContext = _fixture.CreateDbContext())
        {
            dbContext.Events.Add(withoutImage);
            await dbContext.SaveChangesAsync();
        }

        (await ReadAsync(repository => repository.GetByEventIdAsync(withoutImage.Id, default))).Should().BeNull();
        (await ReadAsync(repository => repository.GetByEventIdAsync(Guid.NewGuid(), default))).Should().BeNull();
    }

    [Fact]
    public async Task CountByOrganizerIdAsync_CountsOnlyThatOrganizersStoredImages()
    {
        var seed = await SeedNewAsync();
        Guid otherOrganizerId;
        await using (var dbContext = _fixture.CreateDbContext())
        {
            otherOrganizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
            dbContext.Events.AddRange(NewEvent(seed), NewEvent(seed, "/posters/a.jpg"));
            await dbContext.SaveChangesAsync();
        }

        await SaveWithImageAsync(seed);
        await SaveWithImageAsync(seed);
        await SaveWithImageAsync(seed, otherOrganizerId);

        (await ReadAsync(repository => repository.CountByOrganizerIdAsync(seed.OrganizerId, default))).Should().Be(2);
        (await ReadAsync(repository => repository.CountByOrganizerIdAsync(otherOrganizerId, default))).Should().Be(1);
        (await ReadAsync(repository => repository.CountByOrganizerIdAsync(Guid.NewGuid(), default))).Should().Be(0);
    }

    [Fact]
    public async Task GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst()
    {
        var seed = await SeedNewAsync();
        await SaveWithImageAsync(seed);
        var withoutCreatedAt = NewEvent(seed, "https://example.com/legacy.png");
        var older = NewEvent(seed, "https://example.com/older.png", BaseTime);
        var newer = NewEvent(seed, "HTTPS://example.com/newer.png", BaseTime.AddMinutes(1));
        await using (var dbContext = _fixture.CreateDbContext())
        {
            dbContext.Events.AddRange(
                older, withoutCreatedAt, newer,
                NewEvent(seed, null, BaseTime),
                NewEvent(seed, "", BaseTime),
                NewEvent(seed, "/posters/a.jpg", BaseTime),
                NewEvent(seed, "http://example.com/a.png", BaseTime),
                NewEvent(seed, "//example.com/a.png", BaseTime),
                NewEvent(seed, "https://user@example.com/a.png", BaseTime),
                NewEvent(seed, "https://example.com:8443/a.png", BaseTime));
            await dbContext.SaveChangesAsync();
        }

        await using var readDbContext = _fixture.CreateDbContext();
        var pending = await new PosterImageRepository(readDbContext).GetPendingPosterImagesAsync(default);

        pending.Should().Equal(
            new PendingPosterImage(newer.Id, "HTTPS://example.com/newer.png"),
            new PendingPosterImage(older.Id, "https://example.com/older.png"),
            new PendingPosterImage(withoutCreatedAt.Id, "https://example.com/legacy.png"));
    }

    [Fact]
    public async Task SaveChanges_WhenTwoEventsUseTheSameImage_ViolatesUniqueIndexAndSavesNeither()
    {
        var seed = await SeedNewAsync();
        var image = NewImage();
        await using (var dbContext = _fixture.CreateDbContext())
        {
            var first = NewEvent(seed);
            first.AttachPosterImage(image.Id);
            var second = NewEvent(seed);
            second.AttachPosterImage(image.Id);
            new PosterImageRepository(dbContext).Add(image);
            dbContext.Events.AddRange(first, second);

            var act = () => dbContext.SaveChangesAsync();

            (await act.Should().ThrowAsync<DbUpdateException>())
                .Which.InnerException!.Message.Should().Contain("IX_Events_PosterImageId");
        }

        await using var readDbContext = _fixture.CreateDbContext();
        (await readDbContext.Database.SqlQuery<int>($"""SELECT COUNT(*)::int AS "Value" FROM "PosterImages" """).SingleAsync())
            .Should().Be(0);
    }

    [Fact]
    public async Task Migration_WhenUpgradingFromPreviousSchema_KeepsExistingEventData()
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
        await using var dbContext = new ApplicationDbContext(
            new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql(connectionString).Options);
        var migrator = dbContext.GetService<IMigrator>();
        await migrator.MigrateAsync(MigrationBeforeImages);
        var seed = await SeedAsync(dbContext);
        var eventId = Guid.NewGuid();
        // 舊 schema 沒有圖片欄位，不能用目前的 EF 模型寫入。
        await dbContext.Database.ExecuteSqlAsync($"""
            INSERT INTO "Events" ("Id", "Title", "StartAtUtc", "VenueId", "SeatMapId", "OrganizerId", "PosterUrl")
            VALUES ({eventId}, 'Existing', {BaseTime}, {seed.VenueId}, {seed.SeatMapId}, {seed.OrganizerId}, {PosterUrl})
            """);
        const string columns = """SELECT row_to_json(e)::jsonb - 'PosterImageId' AS "Value" FROM "Events" e""";
        var before = await dbContext.Database.SqlQueryRaw<string>($"SELECT \"Value\"::text AS \"Value\" FROM ({columns}) t").ToListAsync();

        await migrator.MigrateAsync();

        (await dbContext.Database.SqlQueryRaw<string>($"SELECT \"Value\"::text AS \"Value\" FROM ({columns}) t").ToListAsync())
            .Should().ContainSingle().And.Equal(before);
        (await dbContext.Database.SqlQuery<int>(
            $"""SELECT COUNT(*)::int AS "Value" FROM "Events" WHERE "PosterImageId" IS NULL""").SingleAsync()).Should().Be(1);
    }

    private sealed class CommandRecorder : DbCommandInterceptor
    {
        public List<string> Commands { get; } = [];

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Commands.Add(command.CommandText);
            return ValueTask.FromResult(result);
        }
    }
}
