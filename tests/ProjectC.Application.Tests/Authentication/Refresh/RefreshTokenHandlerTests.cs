using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ProjectC.Application.Authentication;
using ProjectC.Application.Authentication.Refresh;
using ProjectC.Application.Common;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Authentication;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;

namespace ProjectC.Application.Tests.Authentication.Refresh;

public class RefreshTokenHandlerTests
{
    private readonly FakeApplicationDbContext _dbContext = new();
    private readonly FakeTokenService _tokenService = new();
    private readonly FakeDateTimeProvider _dateTimeProvider = new();
    private readonly CapturingLogger<RefreshTokenHandler> _logger = new();
    private readonly RefreshTokenHandler _handler;

    public RefreshTokenHandlerTests()
    {
        _handler = CreateHandler(new AuthOptions());
    }

    private RefreshTokenHandler CreateHandler(AuthOptions authOptions)
        => new(_dbContext, _tokenService, _dateTimeProvider, authOptions, _logger);

    private (Member Member, RefreshToken Token, string PlainTextToken) SeedActiveRefreshToken()
    {
        var member = Member.Register("user@example.com", "Alice", "hashed:secret");
        _dbContext.MemberData.Add(member);

        var plainTextToken = _tokenService.GenerateOpaqueToken();
        var token = RefreshToken.Issue(member.Id, _tokenService.HashOpaqueToken(plainTextToken), _dateTimeProvider.UtcNow.AddDays(14));
        _dbContext.RefreshTokenData.Add(token);

        return (member, token, plainTextToken);
    }

    [Fact]
    public async Task HandleAsync_WithActiveUnexpiredToken_RotatesAndReturnsNewTokens()
    {
        var (_, token, plainTextToken) = SeedActiveRefreshToken();

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        token.Status.Should().Be(RefreshTokenStatus.Used);
        _dbContext.RefreshTokenData.Should().HaveCount(2);
        _dbContext.RefreshTokenData.Should().Contain(t => t.PreviousTokenId == token.Id);
    }

    [Fact]
    public async Task HandleAsync_WithExpiredToken_ReturnsUnauthorizedWithoutRevokingOtherTokens()
    {
        var member = Member.Register("user@example.com", "Alice", "hashed:secret");
        _dbContext.MemberData.Add(member);
        var plainTextToken = _tokenService.GenerateOpaqueToken();
        var expiredToken = RefreshToken.Issue(member.Id, _tokenService.HashOpaqueToken(plainTextToken), _dateTimeProvider.UtcNow.AddMinutes(-1));
        _dbContext.RefreshTokenData.Add(expiredToken);

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        expiredToken.Status.Should().Be(RefreshTokenStatus.Active);
    }

    [Fact]
    public async Task HandleAsync_WithAlreadyUsedToken_RevokesAllTokensForThatMember()
    {
        var (member, token, plainTextToken) = SeedActiveRefreshToken();
        token.MarkAsUsed(_dateTimeProvider.UtcNow.AddHours(-1));

        var otherActiveToken = RefreshToken.Issue(member.Id, "hash-other", _dateTimeProvider.UtcNow.AddDays(14));
        _dbContext.RefreshTokenData.Add(otherActiveToken);

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Revoked);
    }

    [Fact]
    public async Task HandleAsync_WithDeactivatedMember_ReturnsUnauthorized()
    {
        var (member, _, plainTextToken) = SeedActiveRefreshToken();
        member.Deactivate();

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
    }

    [Fact]
    public async Task HandleAsync_WhenConcurrentRequestAlreadyConsumedToken_ReturnsUnauthorizedWithoutTriggeringReuseDetection()
    {
        var (member, token, plainTextToken) = SeedActiveRefreshToken();
        var otherActiveToken = RefreshToken.Issue(member.Id, "hash-other", _dateTimeProvider.UtcNow.AddDays(14));
        _dbContext.RefreshTokenData.Add(otherActiveToken);

        _dbContext.ExceptionToThrowOnNextSaveChanges = new DbUpdateConcurrencyException("並發衝突：Token 已被其他請求消費。");

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        otherActiveToken.Status.Should().Be(RefreshTokenStatus.Active);
    }

    private (Member Member, Domain.Organizers.Organizer Organizer, RefreshToken Token, string PlainTextToken) SeedActiveTokenWithOrganizerContext(
        bool addOrganizerMembership = true)
    {
        var member = Member.Register("user@example.com", "Alice", "hashed:secret");
        _dbContext.MemberData.Add(member);

        var organizer = Domain.Organizers.Organizer.Apply(Guid.NewGuid(), "Org", member.Id, _dateTimeProvider.UtcNow);
        organizer.Approve(member.Id, _dateTimeProvider.UtcNow);
        _dbContext.OrganizerData.Add(organizer);
        if (addOrganizerMembership)
        {
            _dbContext.OrganizerMemberData.Add(new OrganizerMember(Guid.NewGuid(), organizer.Id, member.Id, OrganizerMemberRole.Owner));
        }

        var plainTextToken = _tokenService.GenerateOpaqueToken();
        var token = RefreshToken.Issue(member.Id, _tokenService.HashOpaqueToken(plainTextToken), _dateTimeProvider.UtcNow.AddDays(14), organizerId: organizer.Id);
        _dbContext.RefreshTokenData.Add(token);

        return (member, organizer, token, plainTextToken);
    }

    // ORG-REFRESH-002
    [Fact]
    public async Task HandleAsync_WhenCurrentTokenHasOrganizerIdAndStillEligible_NewAccessTokenAndRefreshTokenKeepSameOrganizerId()
    {
        var (_, organizer, _, plainTextToken) = SeedActiveTokenWithOrganizerContext();

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value!.AccessToken.Should().Contain($"org:{organizer.Id}");
        var newToken = _dbContext.RefreshTokenData.Should().ContainSingle(t => t.PreviousTokenId != null).Subject;
        newToken.OrganizerId.Should().Be(organizer.Id);
    }

    // ORG-REFRESH-003
    [Fact]
    public async Task HandleAsync_WhenCurrentTokenOrganizerHasBeenSuspended_NewAccessTokenAndRefreshTokenHaveNoOrganizerId()
    {
        var (_, organizer, _, plainTextToken) = SeedActiveTokenWithOrganizerContext();
        organizer.Suspend();

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value!.AccessToken.Should().NotContain("org:");
        var newToken = _dbContext.RefreshTokenData.Should().ContainSingle(t => t.PreviousTokenId != null).Subject;
        newToken.OrganizerId.Should().BeNull();
    }

    // ORG-REFRESH-004
    [Fact]
    public async Task HandleAsync_WhenCallerNoLongerHasOrganizerMembership_NewAccessTokenAndRefreshTokenHaveNoOrganizerId()
    {
        var (_, _, _, plainTextToken) = SeedActiveTokenWithOrganizerContext(addOrganizerMembership: false);

        var result = await _handler.HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value!.AccessToken.Should().NotContain("org:");
        var newToken = _dbContext.RefreshTokenData.Should().ContainSingle(t => t.PreviousTokenId != null).Subject;
        newToken.OrganizerId.Should().BeNull();
    }

    // ---- refresh-token-grace-period：剛輪替的 Token 在寬限期內可換發 ----

    private Task<Result<AuthTokensDto>> RefreshAsync(string plainTextToken, RefreshTokenHandler? handler = null)
        => (handler ?? _handler).HandleAsync(new RefreshTokenRequest(plainTextToken), CancellationToken.None);

    private sealed record RotatedToken(Member Member, RefreshToken Old, string OldPlainText, RefreshToken Successor, string SuccessorPlainText, RefreshToken Bystander);

    // 經由 Handler 做第一次輪替，輪替時間由正式程式碼寫入；Bystander 代表同一會員在另一個裝置上的 Token。
    private async Task<RotatedToken> RotateOnceAsync()
    {
        var (member, old, oldPlainText) = SeedActiveRefreshToken();
        var bystander = RefreshToken.Issue(member.Id, "hash-bystander", _dateTimeProvider.UtcNow.AddDays(14));
        _dbContext.RefreshTokenData.Add(bystander);

        var result = await RefreshAsync(oldPlainText);
        result.IsSuccess.Should().BeTrue();

        return new RotatedToken(member, old, oldPlainText, FindActiveSuccessor(old), result.Value!.RefreshToken, bystander);
    }

    private RefreshToken FindActiveSuccessor(RefreshToken old)
        => _dbContext.RefreshTokenData.Single(t => t.PreviousTokenId == old.Id && t.Status == RefreshTokenStatus.Active);

    private void Advance(double seconds) => _dateTimeProvider.UtcNow = _dateTimeProvider.UtcNow.AddSeconds(seconds);

    private void AssertEverythingRevoked(Result<AuthTokensDto> result, int expectedTokenCount)
    {
        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        _dbContext.RefreshTokenData.Should().HaveCount(expectedTokenCount);
        _dbContext.RefreshTokenData.Should().OnlyContain(t => t.Status == RefreshTokenStatus.Revoked);
    }

    [Fact]
    public async Task HandleAsync_WithActiveToken_RecordsUsedTime()
    {
        var (_, token, plainTextToken) = SeedActiveRefreshToken();

        await RefreshAsync(plainTextToken);

        token.Status.Should().Be(RefreshTokenStatus.Used);
        token.UsedAtUtc.Should().Be(_dateTimeProvider.UtcNow);
    }

    // AUTH-REFRESH-GRACE-001
    [Fact]
    public async Task HandleAsync_WithJustRotatedToken_ReplacesUnusedSuccessor()
    {
        var rotated = await RotateOnceAsync();
        var usedAtUtc = rotated.Old.UsedAtUtc;
        Advance(30);

        var result = await RefreshAsync(rotated.OldPlainText);

        result.IsSuccess.Should().BeTrue();
        result.Value!.RefreshToken.Should().NotBe(rotated.SuccessorPlainText);
        rotated.Successor.Status.Should().Be(RefreshTokenStatus.Revoked);
        rotated.Old.Status.Should().Be(RefreshTokenStatus.Used);
        rotated.Old.UsedAtUtc.Should().Be(usedAtUtc);
        var newToken = FindActiveSuccessor(rotated.Old);
        newToken.TokenHash.Should().Be(_tokenService.HashOpaqueToken(result.Value.RefreshToken));
        rotated.Bystander.Status.Should().Be(RefreshTokenStatus.Active);
    }

    // AUTH-REFRESH-GRACE-002
    [Theory]
    [InlineData(120)]
    [InlineData(121)]
    public async Task HandleAsync_WhenGracePeriodElapsed_RevokesAllTokens(int elapsedSeconds)
    {
        var rotated = await RotateOnceAsync();
        Advance(elapsedSeconds);

        var result = await RefreshAsync(rotated.OldPlainText);

        AssertEverythingRevoked(result, expectedTokenCount: 3);
    }

    // AUTH-REFRESH-GRACE-003
    [Fact]
    public async Task HandleAsync_WhenSuccessorAlreadyUsed_RevokesAllTokens()
    {
        var rotated = await RotateOnceAsync();
        (await RefreshAsync(rotated.SuccessorPlainText)).IsSuccess.Should().BeTrue();

        var result = await RefreshAsync(rotated.OldPlainText);

        AssertEverythingRevoked(result, expectedTokenCount: 4);
    }

    // AUTH-REFRESH-GRACE-004
    [Fact]
    public async Task HandleAsync_WhenSuccessorRevoked_RevokesAllTokens()
    {
        var rotated = await RotateOnceAsync();
        rotated.Successor.Revoke();

        var result = await RefreshAsync(rotated.OldPlainText);

        AssertEverythingRevoked(result, expectedTokenCount: 3);
    }

    // AUTH-REFRESH-GRACE-005
    [Fact]
    public async Task HandleAsync_WhenReusedRepeatedly_KeepsOnlyLatestAndDoesNotExtendGracePeriod()
    {
        var rotated = await RotateOnceAsync();
        Advance(40);
        var first = await RefreshAsync(rotated.OldPlainText);
        Advance(40);
        var second = await RefreshAsync(rotated.OldPlainText);

        first.IsSuccess.Should().BeTrue();
        second.IsSuccess.Should().BeTrue();
        second.Value!.RefreshToken.Should().NotBe(first.Value!.RefreshToken);
        _dbContext.RefreshTokenData.Where(t => t.Status == RefreshTokenStatus.Active && t != rotated.Bystander)
            .Should().ContainSingle()
            .Which.TokenHash.Should().Be(_tokenService.HashOpaqueToken(second.Value.RefreshToken));

        // 距第一次輪替剛好 120 秒，距最近一次寬限期換發只有 40 秒。
        Advance(40);
        var third = await RefreshAsync(rotated.OldPlainText);

        AssertEverythingRevoked(third, expectedTokenCount: 5);
    }

    // AUTH-REFRESH-GRACE-006
    [Fact]
    public async Task HandleAsync_WithReplacedSuccessor_RevokesAllTokens()
    {
        var rotated = await RotateOnceAsync();
        (await RefreshAsync(rotated.OldPlainText)).IsSuccess.Should().BeTrue();

        var result = await RefreshAsync(rotated.SuccessorPlainText);

        AssertEverythingRevoked(result, expectedTokenCount: 4);
    }

    // AUTH-REFRESH-GRACE-009
    [Theory]
    [InlineData(true, false, true)]
    [InlineData(true, true, false)]
    [InlineData(false, false, false)]
    public async Task HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(
        bool isMember, bool isSuspended, bool expectsOrganizer)
    {
        var rotated = await RotateOnceAsync();
        var organizer = Domain.Organizers.Organizer.Apply(Guid.NewGuid(), "Org", rotated.Member.Id, _dateTimeProvider.UtcNow);
        organizer.Approve(rotated.Member.Id, _dateTimeProvider.UtcNow);
        if (isSuspended)
        {
            organizer.Suspend();
        }

        _dbContext.OrganizerData.Add(organizer);
        if (isMember)
        {
            _dbContext.OrganizerMemberData.Add(new OrganizerMember(Guid.NewGuid(), organizer.Id, rotated.Member.Id, OrganizerMemberRole.Owner));
        }

        rotated.Successor.UpdateOrganizerContext(organizer.Id);

        var result = await RefreshAsync(rotated.OldPlainText);

        result.IsSuccess.Should().BeTrue();
        FindActiveSuccessor(rotated.Old).OrganizerId.Should().Be(expectsOrganizer ? organizer.Id : null);
        result.Value!.AccessToken.Contains($"org:{organizer.Id}", StringComparison.Ordinal).Should().Be(expectsOrganizer);
    }

    // AUTH-REFRESH-GRACE-010
    [Fact]
    public async Task HandleAsync_WhenUsedTimeIsMissing_RevokesAllTokens()
    {
        var rotated = await RotateOnceAsync();
        // 升版前已使用的資料列沒有輪替時間，只能以反射重現。
        typeof(RefreshToken).GetProperty(nameof(RefreshToken.UsedAtUtc))!.SetValue(rotated.Old, null);

        var result = await RefreshAsync(rotated.OldPlainText);

        AssertEverythingRevoked(result, expectedTokenCount: 3);
    }

    // AUTH-REFRESH-GRACE-011
    [Theory]
    [InlineData(1)]
    [InlineData(-1)]
    public async Task HandleAsync_WhenGraceIsDisabled_RevokesAllTokens(int elapsedSeconds)
    {
        var rotated = await RotateOnceAsync();
        Advance(elapsedSeconds);

        var result = await RefreshAsync(rotated.OldPlainText, CreateHandler(new AuthOptions { RefreshTokenReuseGraceSeconds = 0 }));

        AssertEverythingRevoked(result, expectedTokenCount: 3);
    }

    // AUTH-REFRESH-GRACE-015
    [Fact]
    public async Task HandleAsync_WhenRefreshedWithinGracePeriod_LogsIdentifiersOnlyOnce()
    {
        var rotated = await RotateOnceAsync();
        _logger.Entries.Should().BeEmpty("一般換發不記這筆 log");

        (await RefreshAsync(rotated.OldPlainText)).IsSuccess.Should().BeTrue();

        var entry = _logger.Entries.Should().ContainSingle().Subject;
        entry.Level.Should().Be(LogLevel.Information);
        entry.Properties.Values.Should().Contain(rotated.Old.Id).And.Contain(rotated.Member.Id);
        var everything = string.Join('|', entry.Properties.Values.Append(entry.Message));
        everything.Should().NotContain("opaque-token").And.NotContain("hash:");
    }

    [Fact]
    public async Task HandleAsync_WhenReuseRevokesAllTokens_DoesNotLogGraceRefresh()
    {
        var rotated = await RotateOnceAsync();
        Advance(121);

        await RefreshAsync(rotated.OldPlainText);

        _logger.Entries.Should().BeEmpty();
    }

    // AUTH-REFRESH-GRACE-016
    [Fact]
    public async Task HandleAsync_WhenRotatedTokenHasSinceExpired_StillRefreshesWithinGracePeriod()
    {
        var (_, old, oldPlainText) = SeedActiveRefreshToken();
        Advance(TimeSpan.FromDays(14).TotalSeconds - 10);
        (await RefreshAsync(oldPlainText)).IsSuccess.Should().BeTrue();
        Advance(60);
        old.ExpiresAtUtc.Should().BeBefore(_dateTimeProvider.UtcNow);

        var result = await RefreshAsync(oldPlainText);

        result.IsSuccess.Should().BeTrue();
        FindActiveSuccessor(old).TokenHash.Should().Be(_tokenService.HashOpaqueToken(result.Value!.RefreshToken));
    }

    [Fact]
    public async Task HandleAsync_WithinGracePeriodForDeactivatedMember_ReturnsUnauthorizedWithoutIssuing()
    {
        var rotated = await RotateOnceAsync();
        rotated.Member.Deactivate();

        var result = await RefreshAsync(rotated.OldPlainText);

        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        _dbContext.RefreshTokenData.Should().HaveCount(3);
    }

    [Fact]
    public async Task HandleAsync_WhenGraceRefreshLosesConcurrencyRace_ReturnsUnauthorizedWithoutRevokingAll()
    {
        var rotated = await RotateOnceAsync();
        var saveCountBefore = _dbContext.SaveChangesCallCount;
        _dbContext.ExceptionToThrowOnNextSaveChanges = new DbUpdateConcurrencyException("並發衝突：接替者已被其他請求改寫。");

        var result = await RefreshAsync(rotated.OldPlainText);

        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        _dbContext.SaveChangesCallCount.Should().Be(saveCountBefore + 1);
        rotated.Bystander.Status.Should().Be(RefreshTokenStatus.Active);
        _logger.Entries.Should().BeEmpty();
    }

    [Fact]
    public async Task HandleAsync_WhenGraceRefreshIsCanceled_PropagatesCancellation()
    {
        var rotated = await RotateOnceAsync();
        _dbContext.ExceptionToThrowOnNextSaveChanges = new OperationCanceledException();

        var act = () => RefreshAsync(rotated.OldPlainText);

        await act.Should().ThrowAsync<OperationCanceledException>();
    }
}
