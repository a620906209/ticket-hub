using FluentValidation;
using ProjectC.Application.Common.Validation;

namespace ProjectC.Application.Posters.TakeDownPoster;

public sealed class TakeDownPosterRequestValidator : AbstractValidator<TakeDownPosterRequest>
{
    private const int ReasonMaxLength = 500;

    public TakeDownPosterRequestValidator()
    {
        // 儲存的是去除前後空白後的值，長度上限因此也以去除後計算。
        RuleFor(x => x.Reason)
            .Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("下架原因為必填。")
            .Must(reason => reason!.Trim().Length <= ReasonMaxLength).WithMessage($"下架原因不得超過 {ReasonMaxLength} 字。")
            .MustNotContainNullCharacter();
    }
}
