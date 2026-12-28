using FluentValidation;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Common.Validation;
using ProjectC.Domain.Events;
using ProjectC.Domain.Orders;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Venues.UpdateSeatMapRows;

public sealed class UpdateSeatMapRowsHandler
{
    private readonly ISeatMapRepository _seatMapRepository;
    private readonly IOrderRepository _orderRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IValidator<UpdateSeatMapRowsRequest> _validator;
    private readonly ILogger<UpdateSeatMapRowsHandler> _logger;

    public UpdateSeatMapRowsHandler(
        ISeatMapRepository seatMapRepository,
        IOrderRepository orderRepository,
        IEventRepository eventRepository,
        IUnitOfWork unitOfWork,
        IDateTimeProvider dateTimeProvider,
        IValidator<UpdateSeatMapRowsRequest> validator,
        ILogger<UpdateSeatMapRowsHandler> logger)
    {
        _seatMapRepository = seatMapRepository;
        _orderRepository = orderRepository;
        _eventRepository = eventRepository;
        _unitOfWork = unitOfWork;
        _dateTimeProvider = dateTimeProvider;
        _validator = validator;
        _logger = logger;
    }

    public async Task<Result> HandleAsync(Guid seatMapId, Guid operatorMemberId, UpdateSeatMapRowsRequest request, CancellationToken cancellationToken)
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

        // 不屬於本座位圖的檢查要在鎖住的排之前做完整批，兩種情況並存時回 404。
        if (assignments.Any(a => !seatsById.ContainsKey(a.SeatId)))
        {
            return Result.Failure(Error.NotFound($"Seat map '{seatMapId}' does not contain all of the requested seats."));
        }

        // 只補上空白的排不受訂單限制，不必鎖活動，也不必查詢訂單。
        var seatsWithRow = assignments.Select(a => seatsById[a.SeatId]).Where(s => s.RowLabel is not null).ToList();
        if (seatsWithRow.Count > 0)
        {
            // 下單的第一個鎖是活動列（FOR SHARE）：先鎖住全部活動再查訂單，查到的結果到提交前不會再變。
            // 取不到就拒絕而不等待：等其中一個熱賣活動時會一直鎖住其他活動，那些活動的下單各占一條連線。
            if (!await _eventRepository.TryLockBySeatMapIdAsync(seatMapId, cancellationToken))
            {
                return Result.Failure(Error.Conflict("目前有其他操作進行中，請稍後再試。"));
            }

            var seatIdsWithOrders = await _orderRepository.GetSeatIdsWithOrdersAsync(seatMapId, cancellationToken);
            var lockedRows = SeatMapRowLocks.FindLockedRows(seatMap, seatIdsWithOrders);
            var lockedSeat = seatsWithRow.FirstOrDefault(s => lockedRows.Contains((s.ZoneCode, s.RowLabel!)));
            if (lockedSeat is not null)
            {
                return Result.Failure(Error.Conflict($"{lockedSeat.ZoneCode} 區第 {lockedSeat.RowLabel} 排已有訂單，不能修改。"));
            }
        }

        var changes = seatMap.UpdateRows(assignments, operatorMemberId, _dateTimeProvider.UtcNow);
        _seatMapRepository.AddRowChanges(changes);
        await transaction.CommitAsync(cancellationToken);

        _logger.LogInformation(
            "Seat map {SeatMapId} was edited by member {OperatorMemberId}: {Operation} affected {SeatCount} seats",
            seatMapId, operatorMemberId, "UpdateRows", assignments.Count);

        return Result.Success();
    }
}
