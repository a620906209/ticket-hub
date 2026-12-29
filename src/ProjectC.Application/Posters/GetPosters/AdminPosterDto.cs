namespace ProjectC.Application.Posters.GetPosters;

/// <summary>平台海報管理清單的一列。<see cref="PosterUrl"/> 一律是原始網址，下架中的活動也不隱藏；<see cref="ImageUrl"/> 是未下架時公開查詢會回傳的網址。</summary>
public sealed record AdminPosterDto(
    Guid EventId,
    string Title,
    DateTime StartAtUtc,
    string OrganizerName,
    string PosterUrl,
    string? ImageUrl,
    bool IsTakenDown,
    DateTime? TakenDownAtUtc,
    string? TakenDownByDisplayName,
    string? TakedownReason);
