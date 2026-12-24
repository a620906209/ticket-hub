using Microsoft.EntityFrameworkCore;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public class VenueRepository : IVenueRepository
{
    private readonly ApplicationDbContext _dbContext;

    public VenueRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public Task<Venue?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
        => _dbContext.Venues.FirstOrDefaultAsync(v => v.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Venue>> GetByIdsAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
        => ids.Count == 0
            ? []
            : await _dbContext.Venues.AsNoTracking().Where(v => ids.Contains(v.Id)).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<VenueOverview>> GetOverviewsAsync(Guid organizerId, CancellationToken cancellationToken)
        // 兩個數字各用一個相關子查詢：JOIN 後再 Count 會讓座位數乘上活動數
        => await _dbContext.Venues
            .AsNoTracking()
            .Select(v => new VenueOverview(
                v.Id,
                v.Name,
                _dbContext.Events.Count(e => e.VenueId == v.Id && e.OrganizerId == organizerId),
                _dbContext.SeatMaps.Where(m => m.VenueId == v.Id).SelectMany(m => m.Seats).Count()))
            .ToListAsync(cancellationToken);

    public void Add(Venue venue) => _dbContext.Venues.Add(venue);
}
