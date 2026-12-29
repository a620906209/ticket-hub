using ProjectC.Application.Common;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.GetPosterImage;

/// <summary>管理端讀取海報圖片，下架或主辦方停權時仍可讀取。</summary>
public sealed class GetAdminPosterImageHandler
{
    private readonly IPosterImageRepository _posterImageRepository;

    public GetAdminPosterImageHandler(IPosterImageRepository posterImageRepository)
    {
        _posterImageRepository = posterImageRepository;
    }

    public async Task<Result<PosterImage>> HandleAsync(Guid eventId, CancellationToken cancellationToken)
    {
        var image = await _posterImageRepository.GetByEventIdAsync(eventId, cancellationToken);
        return image is null
            ? Result<PosterImage>.Failure(Error.NotFound("找不到這個活動的海報圖片。"))
            : Result<PosterImage>.Success(image);
    }
}
