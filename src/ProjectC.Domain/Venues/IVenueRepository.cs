namespace ProjectC.Domain.Venues;

public interface IVenueRepository
{
    Task<Venue?> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>唯讀批次查詢（no-tracking）；找不到的 Id 不補空值也不拋例外，<paramref name="ids"/> 為空清單時直接回傳空清單、不查資料庫。</summary>
    Task<IReadOnlyList<Venue>> GetByIdsAsync(IReadOnlyList<Guid> ids, CancellationToken cancellationToken);

    Task<IReadOnlyList<VenueOverview>> GetOverviewsAsync(Guid organizerId, CancellationToken cancellationToken);

    void Add(Venue venue);
}
