using FluentValidation;
using ProjectC.Application.Common.Validation;
using ProjectC.Application.Venues.CreateSeatMap;

namespace ProjectC.Application.Venues.UpdateSeatMapRows;

public sealed class UpdateSeatMapRowsRequestValidator : AbstractValidator<UpdateSeatMapRowsRequest>
{
    public UpdateSeatMapRowsRequestValidator()
    {
        RuleFor(x => x.Version).NotNull();
        RuleFor(x => x.Seats).NotEmpty();
        RuleFor(x => x.Seats!.Count)
            .LessThanOrEqualTo(SeatMapLimits.MaxSeats)
            .When(x => x.Seats is not null)
            .OverridePropertyName(nameof(UpdateSeatMapRowsRequest.Seats))
            .WithMessage($"Seats must not contain more than {SeatMapLimits.MaxSeats} items.");
        // 超過上限時不逐筆驗證，理由同 CreateSeatMapRequestValidator。
        RuleForEach(x => x.Seats)
            .NotNull()
            .WithMessage("Seats must not contain null items.")
            .SetValidator(new SeatRowRequestValidator())
            .When(x => x.Seats is null || x.Seats.Count <= SeatMapLimits.MaxSeats);
        RuleFor(x => x.Seats)
            .Must(HaveDistinctSeatIds)
            .WithMessage("Seats must not contain the same seat more than once.")
            .When(x => x.Seats is not null && x.Seats.Count <= SeatMapLimits.MaxSeats);
    }

    private static bool HaveDistinctSeatIds(IReadOnlyList<SeatRowRequest>? seats)
    {
        var seenIds = new HashSet<Guid>();
        return seats!.All(seat => seat?.SeatId is not { } seatId || seenIds.Add(seatId));
    }
}

public sealed class SeatRowRequestValidator : AbstractValidator<SeatRowRequest>
{
    public SeatRowRequestValidator()
    {
        RuleFor(x => x.SeatId).NotNull();
        RuleFor(x => x.RowLabel).NotEmpty().MaximumLength(10).MustNotContainNullCharacter();
    }
}
