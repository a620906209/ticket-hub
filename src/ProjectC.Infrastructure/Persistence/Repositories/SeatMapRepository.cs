using Microsoft.EntityFrameworkCore;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public class SeatMapRepository : ISeatMapRepository
{
    private readonly ApplicationDbContext _dbContext;

    public SeatMapRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public Task<SeatMap?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
        => _dbContext.SeatMaps.Include(m => m.Seats).FirstOrDefaultAsync(m => m.Id == id, cancellationToken);

    public async Task<IReadOnlyList<SeatMap>> GetByVenueIdAsync(Guid venueId, CancellationToken cancellationToken)
        => await _dbContext.SeatMaps.Include(m => m.Seats).Where(m => m.VenueId == venueId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Seat>> GetSeatsByIdsAsync(IReadOnlyList<Guid> seatIds, CancellationToken cancellationToken)
    {
        if (seatIds.Count == 0)
            return [];

        return await _dbContext.Seats.AsNoTracking().Where(s => seatIds.Contains(s.Id)).ToListAsync(cancellationToken);
    }

    public async Task<SeatMapPage> GetPageAsync(int skip, int take, CancellationToken cancellationToken)
    {
        var totalCount = await _dbContext.SeatMaps.CountAsync(cancellationToken);
        // 座位數以子查詢在資料庫彙總：單張座位圖可達 50,000 席，不載入座位。
        var rows = await (
                from seatMap in _dbContext.SeatMaps
                join venue in _dbContext.Venues on seatMap.VenueId equals venue.Id
                orderby venue.Name, venue.Id, seatMap.Id
                select new
                {
                    seatMap.Id,
                    seatMap.VenueId,
                    VenueName = venue.Name,
                    SeatCount = _dbContext.Seats.Count(s => s.SeatMapId == seatMap.Id),
                    SeatsWithoutRowCount = _dbContext.Seats.Count(s => s.SeatMapId == seatMap.Id && s.RowLabel == null),
                })
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        // 序號以整個場館的座位圖計算、不受分頁影響；一次查回本頁所有場館的 Id，查詢次數不隨筆數成長。
        var venueIds = rows.Select(r => r.VenueId).Distinct().ToList();
        var siblings = await _dbContext.SeatMaps
            .Where(m => venueIds.Contains(m.VenueId))
            .OrderBy(m => m.Id)
            .Select(m => new { m.Id, m.VenueId })
            .ToListAsync(cancellationToken);
        var ordinals = siblings
            .GroupBy(m => m.VenueId)
            .SelectMany(group => group.Select((m, index) => (m.Id, Ordinal: index + 1)))
            .ToDictionary(x => x.Id, x => x.Ordinal);

        var items = rows
            .Select(r => new SeatMapOverview(r.Id, r.VenueId, r.VenueName, ordinals[r.Id], r.SeatCount, r.SeatsWithoutRowCount))
            .ToList();
        return new SeatMapPage(items, totalCount);
    }

    public async Task<int> GetOrdinalAsync(Guid venueId, Guid seatMapId, CancellationToken cancellationToken)
    {
        // 與清單一樣由資料庫依 Id 排序，避免兩邊的 Guid 排序規則不一致。
        var ids = await _dbContext.SeatMaps
            .Where(m => m.VenueId == venueId)
            .OrderBy(m => m.Id)
            .Select(m => m.Id)
            .ToListAsync(cancellationToken);
        return ids.IndexOf(seatMapId) + 1;
    }

    public Task<int?> GetVersionForUpdateAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        _dbContext.EnsureActiveTransaction(nameof(GetVersionForUpdateAsync));

        return ReadVersionAsync(
            $"""SELECT "Version" AS "Value" FROM "SeatMaps" WHERE "Id" = {seatMapId} FOR UPDATE""",
            cancellationToken);
    }

    public Task<int?> GetVersionForShareAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        _dbContext.EnsureActiveTransaction(nameof(GetVersionForShareAsync));

        return ReadVersionAsync(
            $"""SELECT "Version" AS "Value" FROM "SeatMaps" WHERE "Id" = {seatMapId} FOR SHARE""",
            cancellationToken);
    }

    // 列鎖沒有對應的 LINQ API；內插值由 SqlQuery 轉為參數。只取版本數值，不回傳會被追蹤的實體。
    private async Task<int?> ReadVersionAsync(FormattableString sql, CancellationToken cancellationToken)
    {
        var versions = await _dbContext.Database.SqlQuery<int>(sql).ToListAsync(cancellationToken);
        return versions.Count == 0 ? null : versions[0];
    }

    public void Add(SeatMap seatMap) => _dbContext.SeatMaps.Add(seatMap);

    public void AddRowChanges(IReadOnlyCollection<SeatMapRowChange> changes) => _dbContext.SeatMapRowChanges.AddRange(changes);
}
