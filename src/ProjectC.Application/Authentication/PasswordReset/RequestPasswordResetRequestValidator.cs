using FluentValidation;
using ProjectC.Application.Common.Validation;

namespace ProjectC.Application.Authentication.PasswordReset;

public sealed class RequestPasswordResetRequestValidator : AbstractValidator<RequestPasswordResetRequest>
{
    public RequestPasswordResetRequestValidator()
    {
        // 只擋空字元：加上必填或格式檢查會讓不同輸入得到不同回應，破壞防帳號枚舉。
        RuleFor(x => x.Email).MustNotContainNullCharacter();
    }
}
