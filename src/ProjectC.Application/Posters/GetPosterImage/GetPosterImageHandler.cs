using ProjectC.Application.Common;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.GetPosterImage;

/// <summary>匿名讀取海報圖片。中繼資料與內容分成兩個方法，內容未變（304）時才能不讀取圖片內容。</summary>
public sealed class GetPosterImageHandler
{
    private const string NotFoundMessage = "找不到這張海報。";

    private readonly IPosterImageRepository _posterImageRepository;

    public GetPosterImageHandler(IPosterImageRepository posterImageRepository)
    {
        _posterImageRepository = posterImageRepository;
    }

    public async Task<Result<PosterImageMetadata>> GetMetadataAsync(Guid imageId, CancellationToken cancellationToken)
    {
        var metadata = await _posterImageRepository.GetPublicMetadataAsync(imageId, cancellationToken);
        return metadata is null
            ? Result<PosterImageMetadata>.Failure(Error.NotFound(NotFoundMessage))
            : Result<PosterImageMetadata>.Success(metadata);
    }

    public async Task<Result<PosterImage>> GetContentAsync(Guid imageId, CancellationToken cancellationToken)
    {
        // 兩次查詢之間海報可能剛被下架，內容查詢套用相同條件。
        var image = await _posterImageRepository.GetPublicByIdAsync(imageId, cancellationToken);
        return image is null
            ? Result<PosterImage>.Failure(Error.NotFound(NotFoundMessage))
            : Result<PosterImage>.Success(image);
    }
}
