using ProjectC.Domain.Events;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakePosterImageRepository : IPosterImageRepository
{
    public List<PosterImage> Added { get; } = new();

    public int OrganizerImageCount { get; set; }

    public List<(Guid OrganizerId, CancellationToken Token)> CountCalls { get; } = new();

    public void Add(PosterImage image) => Added.Add(image);

    public Task<PosterImageMetadata?> GetPublicMetadataAsync(Guid imageId, CancellationToken cancellationToken)
        => throw new NotSupportedException();

    public Task<PosterImage?> GetPublicByIdAsync(Guid imageId, CancellationToken cancellationToken)
        => throw new NotSupportedException();

    public Task<PosterImage?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken)
        => throw new NotSupportedException();

    public Task<int> CountByOrganizerIdAsync(Guid organizerId, CancellationToken cancellationToken)
    {
        CountCalls.Add((organizerId, cancellationToken));
        return Task.FromResult(OrganizerImageCount);
    }

    public Task<IReadOnlyList<PendingPosterImage>> GetPendingPosterImagesAsync(CancellationToken cancellationToken)
        => throw new NotSupportedException();
}
