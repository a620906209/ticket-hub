using FluentValidation;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Common.Validation;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues.FillSeatMapRows;

public sealed class FillSeatMapRowsHandler
{
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<FillSeatMapRowsRequest> _validator;
    private readonly ILogger<FillSeatMapRowsHandler> _logger;

    public FillSeatMapRowsHandler(
        ISeatMapRepository seatMapRepository,
        IUnitOfWork unitOfWork,
        IValidator<FillSeatMapRowsRequest> validator,
        ILogger<FillSeatMapRowsHandler> logger)
    {
        _seatMapRepository = seatMapRepository;
        _unitOfWork = unitOfWork;
        _validator = validator;
        _logger = logger;
    }

    public async Task<Result> HandleAsync(Guid seatMapId, Guid operatorMemberId, FillSeatMapRowsRequest request, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(request, cancellationToken);
        if (!validation.IsValid)
        {
            return Result.Failure(validation.ToValidationError());
        }

        await using var transaction = await _unitOfWork.BeginTransactionAsync(cancellationToken);

        // 鎖住座位圖列，版本比對到提交之間不會有其他編輯插入。
        var version = await _seatMapRepository.GetVersionForUpdateAsync(seatMapId, cancellationToken);
        if (version is null)
        {
            return Result.Failure(SeatMapEditErrors.NotFound(seatMapId));
        }

        if (version != request.Version)
        {
            return Result.Failure(SeatMapEditErrors.VersionMismatch());
        }

        var seatMap = await _seatMapRepository.GetByIdAsync(seatMapId, cancellationToken);
        if (seatMap is null)
        {
            return Result.Failure(SeatMapEditErrors.NotFound(seatMapId));
        }

        // Validator 已拒絕 null 元素、null 欄位與重複的座位。
        var assignments = request.Seats!.Select(s => new SeatRowAssignment(s.SeatId!.Value, s.RowLabel!)).ToList();
        var seatsById = seatMap.Seats.ToDictionary(s => s.Id);

        // 不屬於本座位圖的檢查要在「已有排」之前做完整批，兩種情況並存時回 404。
        if (assignments.Any(a => !seatsById.ContainsKey(a.SeatId)))
        {
            return Result.Failure(Error.NotFound($"Seat map '{seatMapId}' does not contain all of the requested seats."));
        }

        if (assignments.Any(a => seatsById[a.SeatId].RowLabel is not null))
        {
            return Result.Failure(Error.Conflict("部分座位已經有排，只能補上空白的排。"));
        }

        seatMap.FillRows(assignments);
        await transaction.CommitAsync(cancellationToken);

        _logger.LogInformation(
            "Seat map {SeatMapId} was edited by member {OperatorMemberId}: {Operation} affected {SeatCount} seats",
            seatMapId, operatorMemberId, "FillRows", assignments.Count);

        return Result.Success();
    }
}
