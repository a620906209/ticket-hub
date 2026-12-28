using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Events;

/// <summary>
/// event-poster-takedown：下架欄位的對映與跨主辦方的海報分頁查詢。查詢不帶主辦方條件，總數會被同一資料庫內其他測試的活動影響，
/// 因此每個測試方法各自啟動獨立的 Postgres，不加入共用的 collection。
/// </summary>
public class EventPosterTakedownRepositoryTests : IAsyncLifetime
{
    private const string PosterUrl = "https://example.com/poster.png";

    private static readonly DateTime BaseTime = new(2030, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly PostgresFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();

    public Task DisposeAsync() => _fixture.DisposeAsync();

    private sealed record Seed(Guid OrganizerId, Guid VenueId, Guid SeatMapId, Guid AdminMemberId);

    private static async Task<Seed> SeedAsync(ApplicationDbContext dbContext)
    {
        var venue = new Venue(Guid.NewGuid(), $"Poster Venue {Guid.NewGuid():N}");
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        var admin = Member.Register($"admin-{Guid.NewGuid():N}@example.com", "Admin", "hash");
        dbContext.Venues.Add(venue);
        dbContext.SeatMaps.Add(seatMap);
        dbContext.Members.Add(admin);
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        return new Seed(organizerId, venue.Id, seatMap.Id, admin.Id);
    }

    private static Event NewEvent(Seed seed, Guid id, string? posterUrl, DateTime? createdAtUtc = null, Guid? organizerId = null)
        => new(id, "Event", BaseTime.AddYears(1), seed.VenueId, seed.SeatMapId, organizerId ?? seed.OrganizerId,
            posterUrl: posterUrl, createdAtUtc: createdAtUtc);

    private async Task UpdateLockedAsync(Guid eventId, Action<Event> change)
    {
        await using var dbContext = _fixture.CreateDbContext();
        await using var transaction = await dbContext.Database.BeginTransactionAsync();
        var repository = new EventRepository(dbContext);
        var @event = (await repository.GetForUpdateAsync(eventId, CancellationToken.None))!;
        change(@event);
        repository.Update(@event);
        await dbContext.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    private async Task<Event> ReloadAsync(Guid eventId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        return (await new EventRepository(dbContext).GetByIdAsync(eventId, CancellationToken.None))!;
    }

    [Fact]
    public async Task TakeDownAndRestorePoster_WhenSaved_PersistsFieldsAndKeepsOriginalUrl()
    {
        var eventId = Guid.NewGuid();
        Guid adminMemberId;
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            var seed = await SeedAsync(seedDbContext);
            adminMemberId = seed.AdminMemberId;
            seedDbContext.Events.Add(NewEvent(seed, eventId, PosterUrl));
            await seedDbContext.SaveChangesAsync();
        }

        var takenDownAtUtc = BaseTime.AddDays(1);
        await UpdateLockedAsync(eventId, e => e.TakeDownPoster(adminMemberId, takenDownAtUtc, "圖片侵權"));

        var takenDown = await ReloadAsync(eventId);
        takenDown.PosterTakenDownAtUtc.Should().Be(takenDownAtUtc);
        takenDown.PosterTakenDownByMemberId.Should().Be(adminMemberId);
        takenDown.PosterTakedownReason.Should().Be("圖片侵權");
        takenDown.PosterUrl.Should().Be(PosterUrl);
        takenDown.PublicPosterUrl.Should().BeNull();

        await UpdateLockedAsync(eventId, e => e.RestorePoster(adminMemberId, takenDownAtUtc.AddHours(1)));

        var restored = await ReloadAsync(eventId);
        restored.PosterTakenDownAtUtc.Should().BeNull();
        restored.PosterTakenDownByMemberId.Should().BeNull();
        restored.PosterTakedownReason.Should().BeNull();
        restored.PublicPosterUrl.Should().Be(PosterUrl);
    }

    // 下架紀錄是稽核資料：操作者必須是真實會員。
    [Fact]
    public async Task TakeDownPoster_WhenOperatorIsNotAMember_ViolatesForeignKey()
    {
        var eventId = Guid.NewGuid();
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            var seed = await SeedAsync(seedDbContext);
            seedDbContext.Events.Add(NewEvent(seed, eventId, PosterUrl));
            await seedDbContext.SaveChangesAsync();
        }

        var act = () => UpdateLockedAsync(eventId, e => e.TakeDownPoster(Guid.NewGuid(), BaseTime, "原因"));

        (await act.Should().ThrowAsync<DbUpdateException>())
            .Which.InnerException!.Message.Should().Contain("FK_Events_Members_PosterTakenDownByMemberId");
    }

    private async Task ChangeAndRecordAsync(Guid eventId, Func<Event, PosterTakedownRecord> change)
    {
        await using var dbContext = _fixture.CreateDbContext();
        await using var transaction = await dbContext.Database.BeginTransactionAsync();
        var repository = new EventRepository(dbContext);
        var @event = (await repository.GetForUpdateAsync(eventId, CancellationToken.None))!;
        new PosterTakedownRecordRepository(dbContext).Add(change(@event));
        repository.Update(@event);
        await dbContext.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    private async Task AddRecordAsync(PosterTakedownRecord record)
    {
        await using var dbContext = _fixture.CreateDbContext();
        new PosterTakedownRecordRepository(dbContext).Add(record);
        await dbContext.SaveChangesAsync();
    }

    private async Task<(Guid EventId, Guid AdminMemberId)> SeedEventWithPosterAsync()
    {
        var eventId = Guid.NewGuid();
        await using var dbContext = _fixture.CreateDbContext();
        var seed = await SeedAsync(dbContext);
        dbContext.Events.Add(NewEvent(seed, eventId, PosterUrl));
        await dbContext.SaveChangesAsync();
        return (eventId, seed.AdminMemberId);
    }

    // EPT-HISTORY-001
    [Fact]
    public async Task PosterTakedownRecords_WhenTakenDownRestoredAndTakenDownAgain_KeepsAllThreeRecords()
    {
        var (eventId, adminMemberId) = await SeedEventWithPosterAsync();

        await ChangeAndRecordAsync(eventId, e => e.TakeDownPoster(adminMemberId, BaseTime, "原因 A"));
        await ChangeAndRecordAsync(eventId, e => e.RestorePoster(adminMemberId, BaseTime.AddHours(1)));
        await ChangeAndRecordAsync(eventId, e => e.TakeDownPoster(adminMemberId, BaseTime.AddHours(2), "原因 B"));

        await using var readDbContext = _fixture.CreateDbContext();
        var records = await readDbContext.PosterTakedownRecords.AsNoTracking()
            .Where(r => r.EventId == eventId).OrderBy(r => r.OccurredAtUtc).ToListAsync();
        records.Select(r => (r.Action, r.Reason, r.OperatorMemberId, r.OccurredAtUtc)).Should().Equal(
            (PosterTakedownAction.TakenDown, "原因 A", adminMemberId, BaseTime),
            (PosterTakedownAction.Restored, null, adminMemberId, BaseTime.AddHours(1)),
            (PosterTakedownAction.TakenDown, "原因 B", adminMemberId, BaseTime.AddHours(2)));
        var storedActions = await readDbContext.Database.SqlQuery<string>(
            $"""SELECT "Action" AS "Value" FROM "PosterTakedownRecords" WHERE "EventId" = {eventId} ORDER BY "OccurredAtUtc" """).ToListAsync();
        storedActions.Should().Equal("TakenDown", "Restored", "TakenDown");
    }

    [Theory]
    [InlineData(true, "FK_PosterTakedownRecords_Members_OperatorMemberId")]
    [InlineData(false, "FK_PosterTakedownRecords_Events_EventId")]
    public async Task AddRecord_WhenOperatorOrEventDoesNotExist_ViolatesForeignKey(bool isOperatorMissing, string constraintName)
    {
        var (eventId, adminMemberId) = await SeedEventWithPosterAsync();
        var record = new PosterTakedownRecord(
            Guid.NewGuid(),
            isOperatorMissing ? eventId : Guid.NewGuid(),
            PosterTakedownAction.TakenDown,
            "原因",
            isOperatorMissing ? Guid.NewGuid() : adminMemberId,
            BaseTime);

        var act = () => AddRecordAsync(record);

        (await act.Should().ThrowAsync<DbUpdateException>()).Which.InnerException!.Message.Should().Contain(constraintName);
    }

    // EPT-HISTORY-001：下架紀錄必有原因，恢復紀錄沒有原因。
    [Theory]
    [InlineData(PosterTakedownAction.TakenDown, null)]
    [InlineData(PosterTakedownAction.Restored, "原因")]
    public async Task AddRecord_WhenReasonDoesNotMatchAction_ViolatesCheckConstraint(PosterTakedownAction action, string? reason)
    {
        var (eventId, adminMemberId) = await SeedEventWithPosterAsync();

        var act = () => AddRecordAsync(new PosterTakedownRecord(Guid.NewGuid(), eventId, action, reason, adminMemberId, BaseTime));

        (await act.Should().ThrowAsync<DbUpdateException>())
            .Which.InnerException!.Message.Should().Contain("CK_PosterTakedownRecords_Reason");
    }

    // EPT-LIST-001
    [Fact]
    public async Task GetPageWithPosterAsync_WhenPostersAreNullOrEmpty_ReturnsOnlyEventsWithPosterAcrossOrganizers()
    {
        var withPoster = Guid.NewGuid();
        var takenDown = Guid.NewGuid();
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            var seed = await SeedAsync(seedDbContext);
            var otherOrganizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(seedDbContext);
            var takenDownEvent = NewEvent(seed, takenDown, PosterUrl, organizerId: otherOrganizerId);
            takenDownEvent.TakeDownPoster(seed.AdminMemberId, BaseTime, "原因");
            seedDbContext.Events.AddRange(
                NewEvent(seed, withPoster, PosterUrl),
                takenDownEvent,
                NewEvent(seed, Guid.NewGuid(), null),
                NewEvent(seed, Guid.NewGuid(), ""));
            await seedDbContext.SaveChangesAsync();
        }

        await using var readDbContext = _fixture.CreateDbContext();
        var page = await new EventRepository(readDbContext).GetPageWithPosterAsync(0, 20, CancellationToken.None);

        page.TotalCount.Should().Be(2);
        page.Items.Select(e => e.Id).Should().BeEquivalentTo(new[] { withPoster, takenDown });
    }

    // EPT-LIST-003
    [Fact]
    public async Task GetPageWithPosterAsync_WhenPagedThrough_ReturnsEachEventOnceInCreatedAtThenIdOrderWithNullLast()
    {
        static Guid Id(int sequence) => Guid.Parse($"00000000-0000-0000-0000-{sequence:x12}");

        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            var seed = await SeedAsync(seedDbContext);
            seedDbContext.Events.AddRange(
                NewEvent(seed, Id(1), PosterUrl, createdAtUtc: null),
                NewEvent(seed, Id(2), PosterUrl, BaseTime),
                NewEvent(seed, Id(4), PosterUrl, BaseTime.AddMinutes(5)),
                NewEvent(seed, Id(3), PosterUrl, BaseTime.AddMinutes(5)),
                NewEvent(seed, Id(5), PosterUrl, BaseTime.AddMinutes(10)));
            await seedDbContext.SaveChangesAsync();
        }

        var collected = new List<Guid>();
        for (var skip = 0; skip < 5; skip += 2)
        {
            await using var readDbContext = _fixture.CreateDbContext();
            var page = await new EventRepository(readDbContext).GetPageWithPosterAsync(skip, 2, CancellationToken.None);
            page.TotalCount.Should().Be(5);
            collected.AddRange(page.Items.Select(e => e.Id));
        }

        collected.Should().Equal(Id(5), Id(3), Id(4), Id(2), Id(1));
    }
}
