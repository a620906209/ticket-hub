namespace ProjectC.Domain.Events;

/// <summary>不含內容的圖片資訊，供只需確認「可否提供」的查詢使用。</summary>
public sealed record PosterImageMetadata(Guid Id, string ContentType);

public sealed record PendingPosterImage(Guid EventId, string PosterUrl);

public interface IPosterImageRepository
{
    void Add(PosterImage image);

    /// <summary>公開讀取：沒有活動使用或活動海報已下架時回傳 null；查詢不讀取圖片內容。</summary>
    Task<PosterImageMetadata?> GetPublicMetadataAsync(Guid imageId, CancellationToken cancellationToken);

    /// <summary>公開讀取內容，條件與 <see cref="GetPublicMetadataAsync"/> 相同。</summary>
    Task<PosterImage?> GetPublicByIdAsync(Guid imageId, CancellationToken cancellationToken);

    /// <summary>管理端讀取：不排除已下架；活動不存在或沒有圖片時回傳 null。</summary>
    Task<PosterImage?> GetByEventIdAsync(Guid eventId, CancellationToken cancellationToken);

    Task<int> CountByOrganizerIdAsync(Guid organizerId, CancellationToken cancellationToken);

    /// <summary>尚未把圖片存到本站、且海報為合規外站網址的活動：依 CreatedAtUtc 新到舊、null 最後。</summary>
    Task<IReadOnlyList<PendingPosterImage>> GetPendingPosterImagesAsync(CancellationToken cancellationToken);
}
