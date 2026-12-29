using Microsoft.EntityFrameworkCore;
using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public class PosterImageRepository : IPosterImageRepository
{
    private readonly ApplicationDbContext _dbContext;

    public PosterImageRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public void Add(PosterImage image) => _dbContext.PosterImages.Add(image);

    public Task<PosterImageMetadata?> GetPublicMetadataAsync(Guid imageId, CancellationToken cancellationToken)
        => PublicImages(imageId)
            .Select(p => new PosterImageMetadata(p.Id, p.ContentType))
            .SingleOrDefaultAsync(cancellationToken);

    public Task<PosterImage?> GetPublicByIdAsync(Guid imageId, CancellationToken cancellationToken)
        => PublicImages(imageId).SingleOrDefaultAsync(cancellationToken);

    public Task<PosterImage?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
        => _dbContext.PosterImages.AsNoTracking()
            .Where(p => _dbContext.Events.Any(e => e.Id == eventId && e.PosterImageId == p.Id))
            .SingleOrDefaultAsync(cancellationToken);

    public Task<int> CountByOrganizerIdAsync(Guid organizerId, CancellationToken cancellationToken)
        => _dbContext.Events.CountAsync(e => e.OrganizerId == organizerId && e.PosterImageId != null, cancellationToken);

    public async Task<IReadOnlyList<PendingPosterImage>> GetPendingPosterImagesAsync(CancellationToken cancellationToken)
    {
        var candidates = await _dbContext.Events.AsNoTracking()
            .Where(e => e.PosterImageId == null && e.PosterUrl != null && EF.Functions.ILike(e.PosterUrl, "https://%"))
            .OrderBy(e => e.CreatedAtUtc == null)
            .ThenByDescending(e => e.CreatedAtUtc)
            .ThenBy(e => e.Id)
            .Select(e => new PendingPosterImage(e.Id, e.PosterUrl!))
            .ToListAsync(cancellationToken);

        // SQL 只能粗篩開頭；帳號資訊與連接埠等規則以網址規則的單一定義判斷。
        return candidates.Where(c => PosterUrlRule.TryParseExternal(c.PosterUrl, out _)).ToList();
    }

    private IQueryable<PosterImage> PublicImages(Guid imageId)
        => _dbContext.PosterImages.AsNoTracking()
            .Where(p => p.Id == imageId
                && _dbContext.Events.Any(e => e.PosterImageId == imageId && e.PosterTakenDownAtUtc == null));
}
