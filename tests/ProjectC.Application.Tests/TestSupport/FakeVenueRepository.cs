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

    /// <summary>為 true 時，未列在 <see cref="Data"/> 的場館以「場館 {Id}」補上，供不關心場館的測試使用。</summary>
    public bool FillMissingVenues { get; set; }

    public int GetByIdsCallCount { get; private set; }

    public IReadOnlyList<Guid>? LastGetByIdsIds { get; private set; }

    public CancellationToken? LastGetByIdsToken { get; private set; }

    public Task<IReadOnlyList<Venue>> GetByIdsAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
    {
        GetByIdsCallCount++;
        LastGetByIdsIds = ids;
        LastGetByIdsToken = cancellationToken;
        var found = Data.Where(v => ids.Contains(v.Id)).ToList();
        if (FillMissingVenues)
        {
            found.AddRange(ids.Distinct().Except(found.Select(v => v.Id)).Select(id => new Venue(id, $"場館 {id}")));
        }

        return Task.FromResult<IReadOnlyList<Venue>>(found);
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
