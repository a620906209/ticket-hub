using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Venues.UpdateSeatMapRows;
using ProjectC.Application.Venues.GetAdminSeatMapDetail;
using ProjectC.Application.Venues.GetAdminSeatMaps;
using ProjectC.Application.Venues.ReplaceSeatMapSeats;
using ProjectC.WebApi.Common;

namespace ProjectC.WebApi.Controllers;

// 與 AdminVenuesController 分開：座位圖是平台共用資源，編輯只限平台管理員且不要求已切換 Organizer。
[Authorize(Policy = AuthorizationPolicies.AdminOnly)]
[ApiController]
[Route("api/admin/seatmaps")]
public class SeatMapsController : ControllerBase
{
    private readonly GetAdminSeatMapsHandler _getAdminSeatMapsHandler;
    private readonly GetAdminSeatMapDetailHandler _getAdminSeatMapDetailHandler;
    private readonly ReplaceSeatMapSeatsHandler _replaceSeatMapSeatsHandler;
    private readonly UpdateSeatMapRowsHandler _updateSeatMapRowsHandler;

    public SeatMapsController(
        GetAdminSeatMapsHandler getAdminSeatMapsHandler,
        GetAdminSeatMapDetailHandler getAdminSeatMapDetailHandler,
        ReplaceSeatMapSeatsHandler replaceSeatMapSeatsHandler,
        UpdateSeatMapRowsHandler updateSeatMapRowsHandler)
    {
        _getAdminSeatMapsHandler = getAdminSeatMapsHandler;
        _getAdminSeatMapDetailHandler = getAdminSeatMapDetailHandler;
        _replaceSeatMapSeatsHandler = replaceSeatMapSeatsHandler;
        _updateSeatMapRowsHandler = updateSeatMapRowsHandler;
    }

    [HttpGet]
    public async Task<IActionResult> GetPage(
        CancellationToken cancellationToken,
        [FromQuery] int page = PageRequest.DefaultPage,
        [FromQuery] int pageSize = PageRequest.DefaultPageSize)
    {
        var result = await _getAdminSeatMapsHandler.HandleAsync(new PageRequest(page, pageSize), cancellationToken);
        return result.ToActionResult(Ok);
    }

    [HttpGet("{seatMapId:guid}")]
    public async Task<IActionResult> GetDetail(Guid seatMapId, CancellationToken cancellationToken)
    {
        var result = await _getAdminSeatMapDetailHandler.HandleAsync(seatMapId, cancellationToken);
        return result.ToActionResult(Ok);
    }

    // 整張座位清單與建立座位圖同量級，沿用相同的本文上限。
    [HttpPut("{seatMapId:guid}/seats")]
    [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)]
    [EnableRateLimiting("edit-seat-map")]
    public async Task<IActionResult> ReplaceSeats(Guid seatMapId, ReplaceSeatMapSeatsRequest request, CancellationToken cancellationToken)
    {
        var result = await _replaceSeatMapSeatsHandler.HandleAsync(seatMapId, User.GetMemberId(), request, cancellationToken);
        return result.ToActionResult();
    }

    [HttpPatch("{seatMapId:guid}/rows")]
    [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)]
    [EnableRateLimiting("edit-seat-map")]
    public async Task<IActionResult> UpdateRows(Guid seatMapId, UpdateSeatMapRowsRequest request, CancellationToken cancellationToken)
    {
        var result = await _updateSeatMapRowsHandler.HandleAsync(seatMapId, User.GetMemberId(), request, cancellationToken);
        return result.ToActionResult();
    }
}
