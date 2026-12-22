using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakeVenueRepository : IVenueRepository
{
    public List<Venue> Data { get; } = new();

    public int GetByIdCallCount { get; private set; }

    public Task<Venue?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        GetByIdCallCount++;
        return Task.FromResult(Data.FirstOrDefault(v => v.Id == id));
    }

    /// <summary>各場館的統計；未列出的場館視為 0。</summary>
    public Dictionary<Guid, (int EventCount, int SeatCount)> Counts { get; } = new();

    public Guid? RequestedOrganizerId { get; private set; }

    public CancellationToken RequestedCancellationToken { get; private set; }

    public Task<IReadOnlyList<VenueOverview>> GetOverviewsAsync(Guid organizerId, CancellationToken cancellationToken)
    {
        RequestedOrganizerId = organizerId;
        RequestedCancellationToken = cancellationToken;
        return Task.FromResult<IReadOnlyList<VenueOverview>>(Data
            .Select(v => new VenueOverview(v.Id, v.Name, Counts.GetValueOrDefault(v.Id).EventCount, Counts.GetValueOrDefault(v.Id).SeatCount))
            .ToList());
    }

    public void Add(Venue venue) => Data.Add(venue);
}
