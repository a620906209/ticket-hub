using FluentValidation;

namespace ProjectC.Application.Common.Validation;

public static class TextValidationRules
{
    // PostgreSQL 的 text 無法存放空字元，不在這裡擋下會在寫入或查詢時丟例外變成 500。
    // null 視為通過：是否必填由各欄位自己的規則決定。
    public static IRuleBuilderOptions<T, string?> MustNotContainNullCharacter<T>(this IRuleBuilder<T, string?> ruleBuilder)
    {
        return ruleBuilder
            .Must(value => value is null || !value.Contains('\0'))
            .WithMessage("{PropertyName} must not contain null characters.");
    }
}
