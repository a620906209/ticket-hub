using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

// 與登入分開設定：申請重設密碼每次成功都會新增一筆 Token，正常使用者又很少連續申請，可以比登入嚴格。
public sealed class PasswordResetRateLimitingOptions
{
    public const string SectionName = "PasswordResetRateLimiting";

    [Range(1, int.MaxValue)]
    public int PermitLimit { get; set; } = 5;

    [Range(1, int.MaxValue)]
    public int WindowSeconds { get; set; } = 300;
}
