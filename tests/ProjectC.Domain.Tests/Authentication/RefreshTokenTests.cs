using FluentAssertions;
using ProjectC.Domain.Authentication;

namespace ProjectC.Domain.Tests.Authentication;

public class RefreshTokenTests
{
    private static readonly DateTime Now = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Issue_WhenCalled_CreatesActiveToken()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));

        token.Status.Should().Be(RefreshTokenStatus.Active);
        token.IsActive(Now).Should().BeTrue();
    }

    [Fact]
    public void MarkAsUsed_WhenActive_TransitionsToUsed()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));

        token.MarkAsUsed(Now);

        token.Status.Should().Be(RefreshTokenStatus.Used);
    }

    [Fact]
    public void MarkAsUsed_WhenActive_RecordsUsedTime()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));

        token.MarkAsUsed(Now);

        token.UsedAtUtc.Should().Be(Now);
    }

    [Theory]
    [InlineData(0L)]
    [InlineData(120L * TimeSpan.TicksPerSecond - 1)]
    public void IsReusableWithinGrace_WhenWithinGracePeriod_ReturnsTrue(long elapsedTicks)
    {
        var token = IssueUsedToken(Now);

        token.IsReusableWithinGrace(Now.AddTicks(elapsedTicks), 120).Should().BeTrue();
    }

    [Theory]
    [InlineData(120L * TimeSpan.TicksPerSecond)]
    [InlineData(120L * TimeSpan.TicksPerSecond + 1)]
    public void IsReusableWithinGrace_WhenGracePeriodElapsed_ReturnsFalse(long elapsedTicks)
    {
        var token = IssueUsedToken(Now);

        token.IsReusableWithinGrace(Now.AddTicks(elapsedTicks), 120).Should().BeFalse();
    }

    [Fact]
    public void IsReusableWithinGrace_WhenNowIsBeforeUsedTime_ReturnsTrue()
    {
        var token = IssueUsedToken(Now);

        token.IsReusableWithinGrace(Now.AddSeconds(-1), 120).Should().BeTrue();
    }

    [Theory]
    [InlineData(1)]
    [InlineData(0)]
    [InlineData(-1)]
    public void IsReusableWithinGrace_WhenGraceIsDisabled_ReturnsFalse(int elapsedSeconds)
    {
        var token = IssueUsedToken(Now);

        token.IsReusableWithinGrace(Now.AddSeconds(elapsedSeconds), 0).Should().BeFalse();
    }

    [Fact]
    public void IsReusableWithinGrace_WhenUsedTimeIsMissing_ReturnsFalse()
    {
        var token = IssueUsedToken(Now);
        // 升版前已使用的資料列沒有輪替時間，只能以反射重現。
        typeof(RefreshToken).GetProperty(nameof(RefreshToken.UsedAtUtc))!.SetValue(token, null);

        token.IsReusableWithinGrace(Now, 120).Should().BeFalse();
    }

    [Fact]
    public void IsReusableWithinGrace_WhenActive_ReturnsFalse()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));

        token.IsReusableWithinGrace(Now, 120).Should().BeFalse();
    }

    [Fact]
    public void IsReusableWithinGrace_WhenRevokedAfterBeingUsed_ReturnsFalse()
    {
        var token = IssueUsedToken(Now);
        token.Revoke();

        token.IsReusableWithinGrace(Now, 120).Should().BeFalse();
    }

    private static RefreshToken IssueUsedToken(DateTime usedAtUtc)
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", usedAtUtc.AddDays(14));
        token.MarkAsUsed(usedAtUtc);
        return token;
    }

    [Fact]
    public void MarkAsUsed_WhenAlreadyUsed_ThrowsInvalidOperationException()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));
        token.MarkAsUsed(Now);

        var act = () => token.MarkAsUsed(Now);

        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void MarkAsUsed_WhenRevoked_ThrowsInvalidOperationException()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));
        token.Revoke();

        var act = () => token.MarkAsUsed(Now);

        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void Revoke_WhenActive_TransitionsToRevoked()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));

        token.Revoke();

        token.Status.Should().Be(RefreshTokenStatus.Revoked);
    }

    [Fact]
    public void Revoke_WhenAlreadyRevoked_StaysRevokedWithoutThrowing()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));
        token.Revoke();

        var act = () => token.Revoke();

        act.Should().NotThrow();
        token.Status.Should().Be(RefreshTokenStatus.Revoked);
    }

    [Fact]
    public void IsActive_WhenExpired_ReturnsFalseEvenIfStatusIsActive()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddMinutes(-1));

        token.IsActive(Now).Should().BeFalse();
    }

    [Fact]
    public void IsActive_WhenUsed_ReturnsFalse()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "hash", Now.AddDays(14));
        token.MarkAsUsed(Now);

        token.IsActive(Now).Should().BeFalse();
    }
}
