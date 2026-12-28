using FluentValidation;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Common.Validation;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues.ReplaceSeatMapSeats;

public sealed class ReplaceSeatMapSeatsHandler
{
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<ReplaceSeatMapSeatsRequest> _validator;
    private readonly ILogger<ReplaceSeatMapSeatsHandler> _logger;

    public ReplaceSeatMapSeatsHandler(
        ISeatMapRepository seatMapRepository,
        IEventRepository eventRepository,
        IUnitOfWork unitOfWork,
        IValidator<ReplaceSeatMapSeatsRequest> validator,
        ILogger<ReplaceSeatMapSeatsHandler> logger)
    {
        _seatMapRepository = seatMapRepository;
        _eventRepository = eventRepository;
        _unitOfWork = unitOfWork;
        _validator = validator;
        _logger = logger;
    }

    public async Task<Result> HandleAsync(Guid seatMapId, Guid operatorMemberId, ReplaceSeatMapSeatsRequest request, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return Result.Failure(validation.ToValidationError());
        }

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);

        // 先鎖住座位圖列再查是否有活動：建立活動以同一列的共享鎖等待，兩者不會交錯。
        var version = await _seatMapRepository.GetVersionForUpdateAsync(seatMapId, cancellationToken);
        if (version is null)
        {
            return Result.Failure(SeatMapEditErrors.NotFound(seatMapId));
        }

        if (version != request.Version)
        {
            return Result.Failure(SeatMapEditErrors.VersionMismatch());
        }

        var seatMapIdsInUse = await _eventRepository.GetSeatMapIdsInUseAsync([seatMapId], cancellationToken);
        if (seatMapIdsInUse.Count > 0)
        {
            return Result.Failure(Error.Conflict("座位圖已有活動使用，只能補上空白的排，或另建新座位圖。"));
        }

        // Validator 已拒絕 null 元素與 null 欄位。
        var seats = request.Seats!.Select(s => new SeatDefinition(s.ZoneCode!, s.SeatNumber!, s.RowLabel)).ToList();
        if (seats.DistinctBy(s => (s.ZoneCode, s.SeatNumber)).Count() != seats.Count)
        {
            return Result.Failure(Error.Conflict("座位清單中有重複的分區代碼與座位編號。"));
        }

        var seatMap = await _seatMapRepository.GetByIdAsync(seatMapId, cancellationToken);
        if (seatMap is null)
        {
            return Result.Failure(SeatMapEditErrors.NotFound(seatMapId));
        }

        seatMap.ReplaceSeats(seats);
        await transaction.CommitAsync(cancellationToken);

        _logger.LogInformation(
            "Seat map {SeatMapId} was edited by member {OperatorMemberId}: {Operation} affected {SeatCount} seats",
            seatMapId, operatorMemberId, "ReplaceSeats", seats.Count);

        return Result.Success();
    }
}
