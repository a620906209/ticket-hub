using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ProjectC.Application.Authentication;
using ProjectC.Application.Authentication.Logout;
using ProjectC.Application.Authentication.PasswordReset;
using ProjectC.Application.Authentication.Refresh;
using ProjectC.Application.Common;
using ProjectC.Application.Members.Deactivate;
using ProjectC.Application.Organizers.SwitchOrganizerContext;
using ProjectC.Domain.Authentication;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Security;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Authentication;

/// <summary>
/// 寬限期內的換發與登出只靠接替者那一列的 xmin 與其他寫入互斥，mock 無法驗證，MUST 用 Testcontainers Postgres。
///
/// 不沿用 OrganizerRefreshSwitchConcurrencyTests 的預先追蹤手法：查接替者的條件含狀態，對方先提交後就查不到該列，
/// 不會產生衝突。這裡改用 interceptor，在敗方已讀完、第一次寫入之前執行對方的完整操作。
/// </summary>
[Collection(PostgresCollection.Name)]
public class RefreshTokenGraceConcurrencyTests
{
    private readonly PostgresFixture _fixture;
    private readonly FakeDateTimeProvider _dateTimeProvider = new() { UtcNow = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) };
    private readonly JwtTokenService _tokenService = new(Options.Create(new JwtOptions
    {
        Issuer = "concurrency-test",
        Audience = "concurrency-test",
        SigningKey = "concurrency-test-jwt-signing-key-not-for-prod-32+",
        AccessTokenExpirationMinutes = 15,
    }));

    public RefreshTokenGraceConcurrencyTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    public enum CompetingWrite
    {
        GraceRefresh,
        RefreshWithSuccessor,
        Logout,
        SwitchContext,
        ResetPassword,
        Deactivate,
    }

    // AUTH-REFRESH-GRACE-008
    [Theory]
    [InlineData(CompetingWrite.GraceRefresh)]
    [InlineData(CompetingWrite.RefreshWithSuccessor)]
    [InlineData(CompetingWrite.Logout)]
    [InlineData(CompetingWrite.SwitchContext)]
    [InlineData(CompetingWrite.ResetPassword)]
    [InlineData(CompetingWrite.Deactivate)]
    public async Task GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(CompetingWrite competingWrite)
    {
        var session = await SeedRotatedSessionAsync();
        List<TokenRow> rowsAfterWinner = [];
        var interceptor = new CompetingWriteInterceptor(async () =>
        {
            await RunAsync(competingWrite, session);
            rowsAfterWinner = await ReadTokenRowsAsync(session.MemberId);
        });
        await using var loserDbContext = _fixture.CreateDbContext(interceptor);

        var result = await RefreshAsync(loserDbContext, session.OldPlainText);

        interceptor.HasConcurrencyConflict.Should().BeTrue("否則 401 可能來自其他原因");
        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Unauthorized);
        rowsAfterWinner.Should().NotBeEmpty();
        (await ReadTokenRowsAsync(session.MemberId)).Should().Equal(rowsAfterWinner);
    }

    // AUTH-LOGOUT-009
    [Theory]
    [InlineData(CompetingWrite.RefreshWithSuccessor)]
    [InlineData(CompetingWrite.GraceRefresh)]
    [InlineData(CompetingWrite.SwitchContext)]
    public async Task LogoutWithRotatedToken_WhenAnotherWriteCommitsFirst_ReturnsConflictAndKeepsTheOtherResult(CompetingWrite competingWrite)
    {
        var session = await SeedRotatedSessionAsync();
        List<TokenRow> rowsAfterWinner = [];
        var interceptor = new CompetingWriteInterceptor(async () =>
        {
            await RunAsync(competingWrite, session);
            rowsAfterWinner = await ReadTokenRowsAsync(session.MemberId);
        });
        await using var loserDbContext = _fixture.CreateDbContext(interceptor);
        var logger = new ListLogger<LogoutHandler>();

        var result = await new LogoutHandler(loserDbContext, _tokenService, logger)
            .HandleAsync(new LogoutRequest(session.OldPlainText), CancellationToken.None);

        interceptor.HasConcurrencyConflict.Should().BeTrue();
        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Conflict);
        rowsAfterWinner.Should().NotBeEmpty();
        (await ReadTokenRowsAsync(session.MemberId)).Should().Equal(rowsAfterWinner);

        var entry = logger.Entries.Should().ContainSingle(e => e.Level == LogLevel.Warning).Subject;
        var loggedTexts = entry.State.Values.Select(v => v?.ToString() ?? string.Empty).Append(entry.Message).ToList();
        foreach (var secret in new[] { session.OldPlainText, session.SuccessorPlainText })
        {
            loggedTexts.Should().NotContain(text => text.Contains(secret));
            loggedTexts.Should().NotContain(text => text.Contains(_tokenService.HashOpaqueToken(secret)));
        }
    }

    // AUTH-REFRESH-GRACE-013
    [Fact]
    public async Task GraceRefresh_HandledByAnotherInstance_ReturnsNewTokenAndRevokesSuccessor()
    {
        // 第一次換發在 SeedRotatedSessionAsync 內用它自己的 DbContext 與 Handler 完成。
        var session = await SeedRotatedSessionAsync();
        await using var secondInstanceDbContext = _fixture.CreateDbContext();

        var result = await RefreshAsync(secondInstanceDbContext, session.OldPlainText);

        result.IsSuccess.Should().BeTrue();
        result.Value!.RefreshToken.Should().NotBe(session.SuccessorPlainText);
        var rows = await ReadTokenRowsAsync(session.MemberId);
        rows.Should().HaveCount(3);
        rows.Single(r => r.Id == session.OldTokenId).Status.Should().Be(RefreshTokenStatus.Used);
        rows.Single(r => r.Id == session.SuccessorId).Status.Should().Be(RefreshTokenStatus.Revoked);
        var newRow = rows.Single(r => r.Id != session.OldTokenId && r.Id != session.SuccessorId);
        newRow.Status.Should().Be(RefreshTokenStatus.Active);
        newRow.PreviousTokenId.Should().Be(session.OldTokenId);
    }

    private sealed record RotatedSession(
        Guid MemberId, Guid OrganizerId, Guid OldTokenId, string OldPlainText, Guid SuccessorId, string SuccessorPlainText);

    private sealed record TokenRow(Guid Id, RefreshTokenStatus Status, Guid? OrganizerId, Guid? PreviousTokenId, DateTime? UsedAtUtc);

    private async Task<RotatedSession> SeedRotatedSessionAsync()
    {
        var member = Member.Register($"member-{Guid.NewGuid():N}@example.com", "Test Member", "hash");
        var organizer = Organizer.Apply(Guid.NewGuid(), "Grace Concurrency Organizer", member.Id, _dateTimeProvider.UtcNow);
        organizer.Approve(member.Id, _dateTimeProvider.UtcNow);
        var oldPlainText = _tokenService.GenerateOpaqueToken();
        var oldToken = RefreshToken.Issue(member.Id, _tokenService.HashOpaqueToken(oldPlainText), _dateTimeProvider.UtcNow.AddDays(14));

        await using (var seedDbContext = _fixture.CreateDbContext())
        {
            seedDbContext.Members.Add(member);
            seedDbContext.Organizers.Add(organizer);
            seedDbContext.OrganizerMembers.Add(new OrganizerMember(Guid.NewGuid(), organizer.Id, member.Id, OrganizerMemberRole.Owner));
            seedDbContext.RefreshTokens.Add(oldToken);
            await seedDbContext.SaveChangesAsync();
        }

        await using var refreshDbContext = _fixture.CreateDbContext();
        var rotation = await RefreshAsync(refreshDbContext, oldPlainText);
        rotation.IsSuccess.Should().BeTrue();
        var successorId = (await ReadTokenRowsAsync(member.Id)).Single(r => r.PreviousTokenId == oldToken.Id).Id;

        return new RotatedSession(member.Id, organizer.Id, oldToken.Id, oldPlainText, successorId, rotation.Value!.RefreshToken);
    }

    private Task<Result<AuthTokensDto>> RefreshAsync(ApplicationDbContext dbContext, string plainText) =>
        new RefreshTokenHandler(dbContext, _tokenService, _dateTimeProvider, new AuthOptions(), NullLogger<RefreshTokenHandler>.Instance)
            .HandleAsync(new RefreshTokenRequest(plainText), CancellationToken.None);

    private async Task RunAsync(CompetingWrite competingWrite, RotatedSession session)
    {
        await using var dbContext = _fixture.CreateDbContext();
        var isSuccess = competingWrite switch
        {
            CompetingWrite.GraceRefresh => (await RefreshAsync(dbContext, session.OldPlainText)).IsSuccess,
            CompetingWrite.RefreshWithSuccessor => (await RefreshAsync(dbContext, session.SuccessorPlainText)).IsSuccess,
            CompetingWrite.Logout => (await new LogoutHandler(dbContext, _tokenService, NullLogger<LogoutHandler>.Instance)
                .HandleAsync(new LogoutRequest(session.SuccessorPlainText), CancellationToken.None)).IsSuccess,
            // 接替者目前沒有主辦方，切換後才會真的寫入那一列。
            CompetingWrite.SwitchContext => (await new SwitchOrganizerContextHandler(
                    dbContext, _tokenService, _dateTimeProvider, new SwitchOrganizerContextRequestValidator())
                .HandleAsync(session.MemberId, session.OrganizerId, new SwitchOrganizerContextRequest(session.SuccessorPlainText), CancellationToken.None)).IsSuccess,
            CompetingWrite.ResetPassword => await ResetPasswordAsync(dbContext, session.MemberId),
            CompetingWrite.Deactivate => (await new DeactivateMemberHandler(dbContext)
                .HandleAsync(session.MemberId, CancellationToken.None)).IsSuccess,
            _ => throw new ArgumentOutOfRangeException(nameof(competingWrite)),
        };
        isSuccess.Should().BeTrue("對方 MUST 先提交成功");
    }

    private async Task<bool> ResetPasswordAsync(ApplicationDbContext dbContext, Guid memberId)
    {
        var resetPlainText = _tokenService.GenerateOpaqueToken();
        dbContext.PasswordResetTokens.Add(PasswordResetToken.Issue(
            memberId, _tokenService.HashOpaqueToken(resetPlainText), _dateTimeProvider.UtcNow.AddMinutes(15)));
        await dbContext.SaveChangesAsync();

        var handler = new ResetPasswordHandler(
            dbContext, new BCryptPasswordHasher(), _tokenService, _dateTimeProvider, new ResetPasswordRequestValidator());
        return (await handler.HandleAsync(new ResetPasswordRequest(resetPlainText, "NewPassword1"), CancellationToken.None)).IsSuccess;
    }

    private async Task<List<TokenRow>> ReadTokenRowsAsync(Guid memberId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await dbContext.RefreshTokens.AsNoTracking()
            .Where(t => t.MemberId == memberId)
            .OrderBy(t => t.Id)
            .Select(t => new TokenRow(t.Id, t.Status, t.OrganizerId, t.PreviousTokenId, t.UsedAtUtc))
            .ToListAsync();
    }

    private sealed class CompetingWriteInterceptor : SaveChangesInterceptor
    {
        private readonly Func<Task> _competingWrite;
        private bool _hasCompeted;

        public CompetingWriteInterceptor(Func<Task> competingWrite)
        {
            _competingWrite = competingWrite;
        }

        public bool HasConcurrencyConflict { get; private set; }

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (!_hasCompeted)
            {
                _hasCompeted = true;
                await _competingWrite();
            }

            return result;
        }

        public override ValueTask<InterceptionResult> ThrowingConcurrencyExceptionAsync(
            ConcurrencyExceptionEventData eventData, InterceptionResult result, CancellationToken cancellationToken = default)
        {
            HasConcurrencyConflict = true;
            return ValueTask.FromResult(result);
        }
    }
}
