using FluentValidation;
using ProjectC.Application.Common.Validation;

namespace ProjectC.Application.Members.Register;

public sealed class RegisterMemberRequestValidator : AbstractValidator<RegisterMemberRequest>
{
    public RegisterMemberRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MustNotContainNullCharacter();
        RuleFor(x => x.Password).NotEmpty().MustBeStrongPassword();
        RuleFor(x => x.DisplayName).NotEmpty().MaximumLength(100).MustNotContainNullCharacter();
        this.ApplyCaptchaValidation(x => x.CaptchaToken, x => x.CaptchaAnswer);
    }
}
