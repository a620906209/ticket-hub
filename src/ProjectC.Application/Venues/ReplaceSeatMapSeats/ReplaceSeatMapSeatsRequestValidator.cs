using FluentValidation;
using ProjectC.Application.Venues.CreateSeatMap;

namespace ProjectC.Application.Venues.ReplaceSeatMapSeats;

public sealed class ReplaceSeatMapSeatsRequestValidator : AbstractValidator<ReplaceSeatMapSeatsRequest>
{
    public ReplaceSeatMapSeatsRequestValidator()
    {
        RuleFor(x => x.Version).NotNull();
        RuleFor(x => x.Seats).NotEmpty();
        RuleFor(x => x.Seats!.Count)
            .LessThanOrEqualTo(SeatMapLimits.MaxSeats)
            .When(x => x.Seats is not null)
            .OverridePropertyName(nameof(ReplaceSeatMapSeatsRequest.Seats))
            .WithMessage($"Seats must not contain more than {SeatMapLimits.MaxSeats} items.");
        // 超過上限時不逐筆驗證，理由同 CreateSeatMapRequestValidator。
        RuleForEach(x => x.Seats)
            .NotNull()
            .WithMessage("Seats must not contain null items.")
            .SetValidator(new SeatRequestValidator())
            .When(x => x.Seats is null || x.Seats.Count <= SeatMapLimits.MaxSeats);
    }
}
