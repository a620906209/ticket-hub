using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using ProjectC.Application.Authentication;
using ProjectC.Application.Authentication.PasswordReset;
using ProjectC.Application.Authentication.Refresh;
using ProjectC.Application.Common;
using ProjectC.Application.Members.Deactivate;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Authentication;
using ProjectC.Domain.Members;

namespace ProjectC.Application.Tests.Authentication;

// 寬限期內的舊 Token 不得讓「重設密碼」或「停用帳號」的撤銷失效，因此以真實 Handler 依序執行。
public class RefreshTokenGraceRevocationTests
{
    private readonly FakeApplicationDbContext _dbContext = new();
    private readonly FakePasswordHasher _passwordHasher = new();
    private readonly FakeTokenService _tokenService = new();
    private readonly FakeDateTimeProvider _dateTimeProvider = new();

    private async Task<(Member Member, string OldPlainText)> RotateOnceAsync()
    {
        var member = Member.Register("user@example.com", "Alice", _passwordHasher.HashPassword("OldPassword1"));
        _dbContext.MemberData.Add(member);
        var plainText = _tokenService.GenerateOpaqueToken();
        _dbContext.RefreshTokenData.Add(RefreshToken.Issue(member.Id, _tokenService.HashOpaqueToken(plainText), _dateTimeProvider.UtcNow.AddDays(14)));

        (await RefreshAsync(plainText)).IsSuccess.Should().BeTrue();

        return (member, plainText);
    }

    private Task<Result<AuthTokensDto>> RefreshAsync(string plainText)
    {
        var handler = new RefreshTokenHandler(_dbContext, _tokenService, _dateTimeProvider, new AuthOptions(), NullLogger<RefreshTokenHandler>.Instance);
        return handler.HandleAsync(new RefreshTokenRequest(plainText), CancellationToken.None);
    }

    private async Task AssertOldTokenIsRejectedAsync(string oldPlainText)
    {
        var result = await RefreshAsync(oldPlainText);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        _dbContext.RefreshTokenData.Should().NotContain(t => t.Status == RefreshTokenStatus.Active);
    }

    // GRACE-007
    [Fact]
    public async Task RefreshWithJustRotatedToken_AfterPasswordReset_ReturnsUnauthorized()
    {
        var (member, oldPlainText) = await RotateOnceAsync();
        var resetPlainText = _tokenService.GenerateOpaqueToken();
        _dbContext.PasswordResetTokenData.Add(PasswordResetToken.Issue(member.Id, _tokenService.HashOpaqueToken(resetPlainText), _dateTimeProvider.UtcNow.AddMinutes(15)));
        var resetHandler = new ResetPasswordHandler(_dbContext, _passwordHasher, _tokenService, _dateTimeProvider, new ResetPasswordRequestValidator());

        var reset = await resetHandler.HandleAsync(new ResetPasswordRequest(resetPlainText, "NewPassword1"), CancellationToken.None);

        reset.IsSuccess.Should().BeTrue();
        await AssertOldTokenIsRejectedAsync(oldPlainText);
    }

    // GRACE-007
    [Fact]
    public async Task RefreshWithJustRotatedToken_AfterDeactivationAndReactivation_ReturnsUnauthorized()
    {
        var (member, oldPlainText) = await RotateOnceAsync();

        var deactivation = await new DeactivateMemberHandler(_dbContext).HandleAsync(member.Id, CancellationToken.None);

        deactivation.IsSuccess.Should().BeTrue();
        // 重新啟用後才能確認擋下舊 Token 的是撤銷，而不是會員狀態檢查。
        member.Activate();
        await AssertOldTokenIsRejectedAsync(oldPlainText);
    }
}
