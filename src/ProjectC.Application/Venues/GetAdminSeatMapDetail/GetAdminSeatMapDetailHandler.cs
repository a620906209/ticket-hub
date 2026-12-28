using ProjectC.Application.Common;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues.GetAdminSeatMapDetail;

public sealed class GetAdminSeatMapDetailHandler
{
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IVenueRepository _venueRepository;
    private readonly IEventRepository _eventRepository;

    public GetAdminSeatMapDetailHandler(
        ISeatMapRepository seatMapRepository,
        IVenueRepository venueRepository,
        IEventRepository eventRepository)
    {
        _seatMapRepository = seatMapRepository;
        _venueRepository = venueRepository;
        _eventRepository = eventRepository;
    }

    public async Task<Result<AdminSeatMapDetailDto>> HandleAsync(Guid seatMapId, CancellationToken cancellationToken)
    {
        var seatMap = await _seatMapRepository.GetByIdAsync(seatMapId, cancellationToken);
        if (seatMap is null)
        {
            return Result<AdminSeatMapDetailDto>.Failure(SeatMapEditErrors.NotFound(seatMapId));
        }

        var venue = await _venueRepository.GetByIdAsync(seatMap.VenueId, cancellationToken);
        var ordinal = await _seatMapRepository.GetOrdinalAsync(seatMap.VenueId, seatMapId, cancellationToken);
        var seatMapIdsInUse = await _eventRepository.GetSeatMapIdsInUseAsync([seatMapId], cancellationToken);
        var seats = seatMap.Seats.Select(s => new AdminSeatDto(s.Id, s.ZoneCode, s.SeatNumber, s.RowLabel)).ToList();

        return Result<AdminSeatMapDetailDto>.Success(new AdminSeatMapDetailDto(
            seatMap.Id,
            seatMap.VenueId,
            // 外鍵保證場館存在；沿用清單類查詢找不到名稱時回空字串的作法。
            venue?.Name ?? string.Empty,
            ordinal,
            seats.Count,
            seats.Count(s => s.RowLabel is null),
            seatMapIdsInUse.Count > 0,
            seatMap.Version,
            seats));
    }
}
