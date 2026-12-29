using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

public sealed class AuthOptions
{
    public int RefreshTokenExpirationDays { get; set; } = 14;
    public int PasswordResetTokenExpirationMinutes { get; set; } = 15;

    // 上限避免誤設成很長的時間，讓被竊的舊 Token 長期可用（ADR 0034）。
    [Range(0, 600)]
    public int RefreshTokenReuseGraceSeconds { get; set; } = 120;
}
