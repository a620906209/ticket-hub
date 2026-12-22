using FluentAssertions;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Venues;

// 場館是全平台共用、容器又由整個 collection 共用，因此只斷言自己建立的場館，不斷言總筆數。
[Collection(PostgresCollection.Name)]
public class VenueRepositoryOverviewTests
{
    private readonly PostgresFixture _fixture;

    public VenueRepositoryOverviewTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task GetOverviewsAsync_WhenTwoOrganizersUseSameVenue_CountsOnlyGivenOrganizersEventsIncludingEnded()
    {
        await using var dbContext = _fixture.CreateDbContext();
        var organizerA = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        var organizerB = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        var (venue, seatMaps) = await SeedVenueAsync(dbContext, 1);
        AddEvent(dbContext, venue, seatMaps[0], organizerA, DateTime.UtcNow.AddDays(30));
        AddEvent(dbContext, venue, seatMaps[0], organizerA, DateTime.UtcNow.AddDays(-30));
        for (var i = 0; i < 3; i++)
            AddEvent(dbContext, venue, seatMaps[0], organizerB, DateTime.UtcNow.AddDays(30));
        await dbContext.SaveChangesAsync();

        var overview = await GetOverviewAsync(organizerA, venue.Id);

        overview.EventCount.Should().Be(2);
        overview.Name.Should().Be(venue.Name);
    }

    [Fact]
    public async Task GetOverviewsAsync_WhenVenueHasTwoSeatMapsAndEvents_SumsSeatsWithoutMultiplyingByEvents()
    {
        await using var dbContext = _fixture.CreateDbContext();
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        var (venue, seatMaps) = await SeedVenueAsync(dbContext, 100, 50);
        AddEvent(dbContext, venue, seatMaps[0], organizerId, DateTime.UtcNow.AddDays(30));
        AddEvent(dbContext, venue, seatMaps[1], organizerId, DateTime.UtcNow.AddDays(31));
        await dbContext.SaveChangesAsync();

        var overview = await GetOverviewAsync(organizerId, venue.Id);

        overview.SeatCount.Should().Be(150);
        overview.EventCount.Should().Be(2);
    }

    [Fact]
    public async Task GetOverviewsAsync_WhenVenueHasNoSeatMapOrEvent_ReturnsZeroCounts()
    {
        await using var dbContext = _fixture.CreateDbContext();
        var organizerId = await OrganizerTestData.SeedApprovedOrganizerAsync(dbContext);
        var (venue, _) = await SeedVenueAsync(dbContext);

        var overview = await GetOverviewAsync(organizerId, venue.Id);

        overview.Should().Be(new VenueOverview(venue.Id, venue.Name, 0, 0));
    }

    [Fact]
    public async Task GetOverviewsAsync_WhenCancellationRequested_ThrowsOperationCanceledException()
    {
        await using var dbContext = _fixture.CreateDbContext();
        using var cancellation = new CancellationTokenSource();
        await cancellation.CancelAsync();

        var act = () => new VenueRepository(dbContext).GetOverviewsAsync(Guid.NewGuid(), cancellation.Token);

        await act.Should().ThrowAsync<OperationCanceledException>();
    }

    // 用另一個 context 查詢，避免 change tracker 的內容讓投影看起來正確
    private async Task<VenueOverview> GetOverviewAsync(Guid organizerId, Guid venueId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var overviews = await new VenueRepository(dbContext).GetOverviewsAsync(organizerId, CancellationToken.None);

        return overviews.Should().ContainSingle(o => o.Id == venueId).Which;
    }

    private static async Task<(Venue Venue, IReadOnlyList<SeatMap> SeatMaps)> SeedVenueAsync(
        ApplicationDbContext dbContext, params int[] seatCounts)
    {
        var venue = new Venue(Guid.NewGuid(), $"Venue {Guid.NewGuid():N}");
        dbContext.Venues.Add(venue);

        var seatMaps = new List<SeatMap>();
        foreach (var seatCount in seatCounts)
        {
            var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
            for (var number = 1; number <= seatCount; number++)
                seatMap.AddSeat("A", number.ToString());
            dbContext.SeatMaps.Add(seatMap);
            seatMaps.Add(seatMap);
        }

        await dbContext.SaveChangesAsync();

        return (venue, seatMaps);
    }

    private static void AddEvent(
        ApplicationDbContext dbContext, Venue venue, SeatMap seatMap, Guid organizerId, DateTime startAtUtc)
        => dbContext.Events.Add(new Event(Guid.NewGuid(), "Concert", startAtUtc, venue.Id, seatMap.Id, organizerId));
}
