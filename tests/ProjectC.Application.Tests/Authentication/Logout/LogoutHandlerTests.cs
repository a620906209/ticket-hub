using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using ProjectC.Application.Authentication.Logout;
using ProjectC.Application.Authentication.Refresh;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Authentication;
using ProjectC.Domain.Members;

namespace ProjectC.Application.Tests.Authentication.Logout;

/// <summary>
/// logout-revoke-by-refresh-token：登出只憑 Refresh Token 撤銷（AUTH-LOGOUT-001～004、007）。
/// 併發衝突（AUTH-LOGOUT-005）需要真實 Postgres xmin，見 Infrastructure.Tests 的 LogoutConcurrencyTests。
/// </summary>
public class LogoutHandlerTests
{
    private readonly FakeApplicationDbContext _dbContext = new();
    private readonly FakeTokenService _tokenService = new();
    private readonly LogoutHandler _handler;

    public LogoutHandlerTests()
    {
        _handler = new LogoutHandler(_dbContext, _tokenService, NullLogger<LogoutHandler>.Instance);
    }

    private (RefreshToken Token, string PlainText) AddToken(Guid memberId, DateTime? expiresAt = null)
    {
        var plainTextToken = _tokenService.GenerateOpaqueToken();
        var token = RefreshToken.Issue(memberId, _tokenService.HashOpaqueToken(plainTextToken), expiresAt ?? DateTime.UtcNow.AddDays(14));
        _dbContext.RefreshTokenData.Add(token);
        return (token, plainTextToken);
    }

    private Guid AddMember()
    {
        var member = Member.Register($"user-{Guid.NewGuid():N}@example.com", "Alice", "hashed:secret");
        _dbContext.MemberData.Add(member);
        return member.Id;
    }

    // Handler 不再接收 memberId：Access Token 過期時前端沒有登入身分可帶，撤銷只能依 Token 本身（AUTH-LOGOUT-001／002）。
    [Fact]
    public async Task HandleAsync_WithActiveToken_RevokesTokenWithoutMemberContext()
    {
        var (token, plainText) = AddToken(AddMember());

        var result = await _handler.HandleAsync(new LogoutRequest(plainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        token.Status.Should().Be(RefreshTokenStatus.Revoked);
        _dbContext.SaveChangesCallCount.Should().Be(1);
    }

    // 查無 Token 時回應必須與成功相同，且不寫入，避免成為「Token 是否存在」的探測管道（AUTH-LOGOUT-003）。
    [Fact]
    public async Task HandleAsync_WithUnknownToken_SucceedsWithoutSaving()
    {
        AddToken(AddMember());

        var result = await _handler.HandleAsync(new LogoutRequest("does-not-exist"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        _dbContext.SaveChangesCallCount.Should().Be(0);
    }

    // 登出是「放棄」Token 而非「使用」Token：Used Token 不得被改成 Revoked，也不得觸發換發端點那套全面撤銷（AUTH-LOGOUT-004）。
    [Fact]
    public async Task HandleAsync_WithUsedToken_SucceedsWithoutChangingAnyToken()
    {
        var memberId = AddMember();
        var (usedToken, usedPlainText) = AddToken(memberId);
        usedToken.MarkAsUsed(DateTime.UtcNow);
        var (otherActiveToken, _) = AddToken(memberId);

        var result = await _handler.HandleAsync(new LogoutRequest(usedPlainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        usedToken.Status.Should().Be(RefreshTokenStatus.Used);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Active);
        _dbContext.SaveChangesCallCount.Should().Be(0);
    }

    [Fact]
    public async Task HandleAsync_WithRevokedToken_SucceedsWithoutSaving()
    {
        var memberId = AddMember();
        var (revokedToken, revokedPlainText) = AddToken(memberId);
        revokedToken.Revoke();
        var (otherActiveToken, _) = AddToken(memberId);

        var result = await _handler.HandleAsync(new LogoutRequest(revokedPlainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        revokedToken.Status.Should().Be(RefreshTokenStatus.Revoked);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Active);
        _dbContext.SaveChangesCallCount.Should().Be(0);
    }

    // 撤銷條件只看 Status，不看有效期限；若實作改以「未過期」作為條件，這個測試會失敗（AUTH-LOGOUT-007）。
    [Fact]
    public async Task HandleAsync_WithActiveButExpiredToken_RevokesToken()
    {
        var (token, plainText) = AddToken(AddMember(), expiresAt: DateTime.UtcNow.AddDays(-1));

        var result = await _handler.HandleAsync(new LogoutRequest(plainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        token.Status.Should().Be(RefreshTokenStatus.Revoked);
        _dbContext.SaveChangesCallCount.Should().Be(1);
    }

    // ---- refresh-token-grace-period：以剛輪替掉的 Token 登出（用戶端沒收到接替者）----

    private RefreshToken AddSuccessor(RefreshToken used)
    {
        var successor = RefreshToken.Issue(
            used.MemberId, _tokenService.HashOpaqueToken(_tokenService.GenerateOpaqueToken()), DateTime.UtcNow.AddDays(14), used.Id);
        _dbContext.RefreshTokenData.Add(successor);
        return successor;
    }

    // AUTH-LOGOUT-008：第二組資料的輪替時間遠超過寬限期，登出不因此留下仍可使用的接替者。
    [Theory]
    [InlineData(-5)]
    [InlineData(-3600)]
    public async Task HandleAsync_WithRotatedTokenHavingActiveSuccessor_RevokesSuccessorOnly(int usedSecondsAgo)
    {
        var memberId = AddMember();
        var (usedToken, usedPlainText) = AddToken(memberId);
        usedToken.MarkAsUsed(DateTime.UtcNow.AddSeconds(usedSecondsAgo));
        var successor = AddSuccessor(usedToken);
        var (otherActiveToken, _) = AddToken(memberId);

        var result = await _handler.HandleAsync(new LogoutRequest(usedPlainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        successor.Status.Should().Be(RefreshTokenStatus.Revoked);
        usedToken.Status.Should().Be(RefreshTokenStatus.Used);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Active);
        _dbContext.SaveChangesCallCount.Should().Be(1);
    }

    // AUTH-LOGOUT-004：接替者已不是 Active 時沒有可撤銷的對象，且不觸發換發端點那套全面撤銷。
    [Theory]
    [InlineData(RefreshTokenStatus.Used)]
    [InlineData(RefreshTokenStatus.Revoked)]
    public async Task HandleAsync_WithRotatedTokenWhoseSuccessorIsNotActive_SucceedsWithoutSaving(RefreshTokenStatus successorStatus)
    {
        var memberId = AddMember();
        var (usedToken, usedPlainText) = AddToken(memberId);
        usedToken.MarkAsUsed(DateTime.UtcNow);
        var successor = AddSuccessor(usedToken);
        if (successorStatus == RefreshTokenStatus.Used)
        {
            successor.MarkAsUsed(DateTime.UtcNow);
        }
        else
        {
            successor.Revoke();
        }

        var (otherActiveToken, _) = AddToken(memberId);

        var result = await _handler.HandleAsync(new LogoutRequest(usedPlainText), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        successor.Status.Should().Be(successorStatus);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Active);
        _dbContext.SaveChangesCallCount.Should().Be(0);
    }

    // GRACE-004：登出之後，同一個舊 Token 即使仍在寬限期內也不能再換發。
    [Fact]
    public async Task HandleAsync_AfterLogoutWithRotatedToken_RefreshWithSameTokenIsUnauthorized()
    {
        var dateTimeProvider = new FakeDateTimeProvider();
        var memberId = AddMember();
        var (_, plainText) = AddToken(memberId, expiresAt: dateTimeProvider.UtcNow.AddDays(14));
        var refreshHandler = new RefreshTokenHandler(
            _dbContext, _tokenService, dateTimeProvider, new AuthOptions(), NullLogger<RefreshTokenHandler>.Instance);
        (await refreshHandler.HandleAsync(new RefreshTokenRequest(plainText), CancellationToken.None)).IsSuccess.Should().BeTrue();

        await _handler.HandleAsync(new LogoutRequest(plainText), CancellationToken.None);
        var result = await refreshHandler.HandleAsync(new RefreshTokenRequest(plainText), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        _dbContext.RefreshTokenData.Should().NotContain(t => t.Status == RefreshTokenStatus.Active);
    }

    // 衝突時的 Warning 要指向實際沒撤銷到的那一筆（接替者），否則調查時會查錯資料列。
    [Fact]
    public async Task HandleAsync_WhenRevokingSuccessorLosesConcurrencyRace_ReturnsConflictAndLogsSuccessorId()
    {
        var logger = new CapturingLogger<LogoutHandler>();
        var handler = new LogoutHandler(_dbContext, _tokenService, logger);
        var (usedToken, usedPlainText) = AddToken(AddMember());
        usedToken.MarkAsUsed(DateTime.UtcNow);
        var successor = AddSuccessor(usedToken);
        _dbContext.ExceptionToThrowOnNextSaveChanges = new DbUpdateConcurrencyException("並發衝突：接替者已被其他請求改寫。");

        var result = await handler.HandleAsync(new LogoutRequest(usedPlainText), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Conflict);
        var entry = logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Warning);
        entry.Properties["RefreshTokenId"].Should().Be(successor.Id);
    }
}
