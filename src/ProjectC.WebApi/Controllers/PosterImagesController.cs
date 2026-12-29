using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Net.Http.Headers;
using ProjectC.Application.Common;
using ProjectC.Application.Posters.GetPosterImage;
using ProjectC.WebApi.Common;

namespace ProjectC.WebApi.Controllers;

[ApiController]
[Route("api/posters")]
public class PosterImagesController : ControllerBase
{
    private readonly GetPosterImageHandler _getPosterImageHandler;

    public PosterImagesController(GetPosterImageHandler getPosterImageHandler)
    {
        _getPosterImageHandler = getPosterImageHandler;
    }

    [HttpGet("{imageId:guid}")]
    [EnableRateLimiting(PosterImageRateLimiting.PolicyName)]
    [PosterImageConcurrency]
    public async Task<IActionResult> Get(Guid imageId, CancellationToken cancellationToken)
    {
        var metadata = await _getPosterImageHandler.GetMetadataAsync(imageId, cancellationToken);
        if (!metadata.IsSuccess)
        {
            return ToUncachedProblem(metadata);
        }

        // 圖片內容不可變，以 Id 作為 ETag。
        var entityTag = new EntityTagHeaderValue($"\"{imageId:N}\"");
        if (Request.GetTypedHeaders().IfNoneMatch.Any(candidate => candidate.Compare(entityTag, useStrongComparison: false)))
        {
            SetCacheHeaders(entityTag);
            return StatusCode(StatusCodes.Status304NotModified);
        }

        var image = await _getPosterImageHandler.GetContentAsync(imageId, cancellationToken);
        if (!image.IsSuccess)
        {
            return ToUncachedProblem(image);
        }

        SetCacheHeaders(entityTag);
        return File(image.Value!.Content, image.Value.ContentType);
    }

    // 恢復海報後同一網址要立刻可讀，404 不得被快取。
    private IActionResult ToUncachedProblem<T>(Result<T> failure)
    {
        Response.Headers.CacheControl = "no-store";
        return failure.ToActionResult(value => Ok(value));
    }

    private void SetCacheHeaders(EntityTagHeaderValue entityTag)
    {
        // private：避免共用代理留存之後被下架的圖。
        Response.Headers.CacheControl = "private, max-age=300";
        Response.Headers.ETag = entityTag.ToString();
    }
}
