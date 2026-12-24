using System.Data.Common;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using ProjectC.Domain.Tickets;
using ProjectC.Domain.Venues;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Persistence.Repositories;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Events;

/// <summary>活動卡片資訊的批次查詢（event-catalog EVT-INFO-*）：分組與最小／最大值由資料庫計算，須以真實 PostgreSQL 驗證。</summary>
[Collection(PostgresCollection.Name)]
public class EventCardInfoRepositoryTests
{
    private readonly PostgresFixture _fixture;

    public EventCardInfoRepositoryTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    private async Task<Guid> SeedEventWithPricesAsync(params decimal[] prices)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var (eventId, _) = await TicketingTestData.SeedEventWithSeatsAsync(dbContext, seatCount: 1);
        foreach (var price in prices)
        {
            await TicketingTestData.SeedCountBasedTicketTypeAsync(dbContext, eventId, price);
        }

        return eventId;
    }

    [Fact]
    public async Task GetPriceRangesByEventIdsAsync_WithSeveralEvents_ReturnsMinAndMaxPerRequestedEvent()
    {
        var eventA = await SeedEventWithPricesAsync(1500m, 2000.5m, 1800m);
        var eventB = await SeedEventWithPricesAsync(800m);
        var withoutTicketType = await SeedEventWithPricesAsync();
        await SeedEventWithPricesAsync(1m);

        await using var dbContext = _fixture.CreateDbContext();
        var ranges = await new TicketTypeRepository(dbContext).GetPriceRangesByEventIdsAsync([eventA, eventB, withoutTicketType], CancellationToken.None);

        ranges.Should().BeEquivalentTo([new TicketPriceRange(eventA, 1500m, 2000.5m), new TicketPriceRange(eventB, 800m, 800m)]);
    }

    // 座位票種與計數票種都算在同一個區間
    [Fact]
    public async Task GetPriceRangesByEventIdsAsync_WithSeatAndCountTicketTypes_IncludesBoth()
    {
        var eventId = await SeedEventWithPricesAsync(700m);
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            await TicketingTestData.SeedTicketTypeAsync(seedDbContext, eventId, 1200m);
        }

        await using var dbContext = _fixture.CreateDbContext();
        var ranges = await new TicketTypeRepository(dbContext).GetPriceRangesByEventIdsAsync([eventId], CancellationToken.None);

        ranges.Should().Equal(new TicketPriceRange(eventId, 700m, 1200m));
    }

    // EVT-INFO-003：區間代表票價而非庫存；依庫存計算的話，每次下單都得清除列表快取。
    [Fact]
    public async Task GetPriceRangesByEventIdsAsync_WithSoldOutTicketType_IncludesItsPrice()
    {
        var eventId = await SeedEventWithPricesAsync(500m, 900m);
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            var updated = await seedDbContext.TicketTypes.Where(t => t.EventId == eventId && t.Price == 500m)
                .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.AvailableQuantity, (int?)0));
            updated.Should().Be(1);
        }

        await using var dbContext = _fixture.CreateDbContext();
        var ranges = await new TicketTypeRepository(dbContext).GetPriceRangesByEventIdsAsync([eventId], CancellationToken.None);

        ranges.Should().Equal(new TicketPriceRange(eventId, 500m, 900m));
    }

    [Fact]
    public async Task VenueGetByIdsAsync_WhenSomeIdsMissingOrUnrequested_ReturnsOnlyExistingRequestedVenuesUntracked()
    {
        var requested = new Venue(Guid.NewGuid(), "要查的場館");
        var unrequested = new Venue(Guid.NewGuid(), "沒要查的場館");
        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            seedDbContext.Venues.AddRange(requested, unrequested);
            await seedDbContext.SaveChangesAsync();
        }

        await using var dbContext = _fixture.CreateDbContext();
        var venues = await new VenueRepository(dbContext).GetByIdsAsync([requested.Id, Guid.NewGuid()], CancellationToken.None);

        venues.Should().ContainSingle().Which.Name.Should().Be("要查的場館");
        dbContext.ChangeTracker.Entries<Venue>().Should().BeEmpty();
    }

    [Fact]
    public async Task BatchQueries_WithEmptyIds_ReturnEmptyWithoutQuery()
    {
        var counter = new CommandCounter();
        await using var dbContext = CreateDbContext(counter);
        var venueRepository = new VenueRepository(dbContext);
        var ticketTypeRepository = new TicketTypeRepository(dbContext);

        (await venueRepository.GetByIdsAsync([], CancellationToken.None)).Should().BeEmpty();
        (await ticketTypeRepository.GetPriceRangesByEventIdsAsync([], CancellationToken.None)).Should().BeEmpty();
        counter.Count.Should().Be(0);

        // 正向對照：非空清單各計到一次，證明 0 不是因為 interceptor 沒掛上，也證明不是逐筆查詢。
        await venueRepository.GetByIdsAsync([Guid.NewGuid(), Guid.NewGuid()], CancellationToken.None);
        await ticketTypeRepository.GetPriceRangesByEventIdsAsync([Guid.NewGuid(), Guid.NewGuid()], CancellationToken.None);
        counter.Count.Should().Be(2);
    }

    [Fact]
    public async Task BatchQueries_WhenTokenIsCanceled_Throw()
    {
        var canceled = new CancellationToken(canceled: true);
        await using var dbContext = _fixture.CreateDbContext();

        var getVenues = () => new VenueRepository(dbContext).GetByIdsAsync([Guid.NewGuid()], canceled);
        var getPriceRanges = () => new TicketTypeRepository(dbContext).GetPriceRangesByEventIdsAsync([Guid.NewGuid()], canceled);

        await getVenues.Should().ThrowAsync<OperationCanceledException>();
        await getPriceRanges.Should().ThrowAsync<OperationCanceledException>();
    }

    private ApplicationDbContext CreateDbContext(CommandCounter counter)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(_fixture.ConnectionString)
            .AddInterceptors(counter)
            .Options;
        return new ApplicationDbContext(options);
    }

    private sealed class CommandCounter : DbCommandInterceptor
    {
        private int _count;

        public int Count => _count;

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _count);
            return ValueTask.FromResult(result);
        }
    }
}
