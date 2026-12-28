using FluentValidation;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Common.Validation;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues.GetAdminSeatMaps;

public sealed class GetAdminSeatMapsHandler
{
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IValidator<PageRequest> _validator;

    public GetAdminSeatMapsHandler(
        ISeatMapRepository seatMapRepository,
        IEventRepository eventRepository,
        IValidator<PageRequest> validator)
    {
        _seatMapRepository = seatMapRepository;
        _eventRepository = eventRepository;
        _validator = validator;
    }

    public async Task<Result<PagedResultDto<AdminSeatMapSummaryDto>>> HandleAsync(PageRequest pageRequest, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(pageRequest, cancellationToken);
        if (!validation.IsValid)
        {
            return Result<PagedResultDto<AdminSeatMapSummaryDto>>.Failure(validation.ToValidationError());
        }

        var skip = (pageRequest.Page - 1) * pageRequest.PageSize;
        var seatMapPage = await _seatMapRepository.GetPageAsync(skip, pageRequest.PageSize, cancellationToken);
        var seatMapIdsInUse = await _eventRepository.GetSeatMapIdsInUseAsync(
            seatMapPage.Items.Select(m => m.Id).ToList(), cancellationToken);
        var usedIds = seatMapIdsInUse.ToHashSet();

        var items = seatMapPage.Items
            .Select(m => new AdminSeatMapSummaryDto(
                m.Id, m.VenueId, m.VenueName, m.Ordinal, m.SeatCount, m.SeatsWithoutRowCount, usedIds.Contains(m.Id)))
            .ToList();

        return Result<PagedResultDto<AdminSeatMapSummaryDto>>.Success(
            new PagedResultDto<AdminSeatMapSummaryDto>(items, pageRequest.Page, pageRequest.PageSize, seatMapPage.TotalCount));
    }
}
