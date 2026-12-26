using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Posters.GetPosters;
using ProjectC.Application.Posters.RestorePoster;
using ProjectC.Application.Posters.TakeDownPoster;
using ProjectC.WebApi.Common;

namespace ProjectC.WebApi.Controllers;

[Authorize(Policy = AuthorizationPolicies.AdminOnly)]
[ApiController]
[Route("api/admin/posters")]
public class PostersController : ControllerBase
{
    private readonly GetPostersHandler _getPostersHandler;
    private readonly TakeDownPosterHandler _takeDownPosterHandler;
    private readonly RestorePosterHandler _restorePosterHandler;

    public PostersController(
        GetPostersHandler getPostersHandler,
        TakeDownPosterHandler takeDownPosterHandler,
        RestorePosterHandler restorePosterHandler)
    {
        _getPostersHandler = getPostersHandler;
        _takeDownPosterHandler = takeDownPosterHandler;
        _restorePosterHandler = restorePosterHandler;
    }

    [HttpGet]
    public async Task<IActionResult> GetPage(
        CancellationToken cancellationToken,
        [FromQuery] int page = PageRequest.DefaultPage,
        [FromQuery] int pageSize = PageRequest.DefaultPageSize)
    {
        var result = await _getPostersHandler.HandleAsync(new PageRequest(page, pageSize), cancellationToken);
        return result.ToActionResult(Ok);
    }

    [HttpPatch("{eventId:guid}/take-down")]
    public async Task<IActionResult> TakeDown(Guid eventId, TakeDownPosterRequest request, CancellationToken cancellationToken)
    {
        var result = await _takeDownPosterHandler.HandleAsync(eventId, User.GetMemberId(), request, cancellationToken);
        return result.ToActionResult();
    }

    [HttpPatch("{eventId:guid}/restore")]
    public async Task<IActionResult> Restore(Guid eventId, CancellationToken cancellationToken)
    {
        var result = await _restorePosterHandler.HandleAsync(eventId, User.GetMemberId(), cancellationToken);
        return result.ToActionResult();
    }
}
