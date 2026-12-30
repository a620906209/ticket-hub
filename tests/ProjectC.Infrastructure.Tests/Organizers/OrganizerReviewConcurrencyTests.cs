using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using ProjectC.Application.Common;
using ProjectC.Application.Organizers.ReviewOrganizer;
using ProjectC.Application.Organizers.SuspendOrganizer;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.Infrastructure.Tests.TestSupport;

namespace ProjectC.Infrastructure.Tests.Organizers;

/// <summary>
/// 審核與停權靠 Organizer 的 xmin 互斥，mock 無法驗證，MUST 用 Testcontainers Postgres。
/// 以 interceptor 在敗方已讀完、寫入之前讓勝方完整提交，順序固定、不依賴時間。
/// </summary>
[Collection(PostgresCollection.Name)]
public class OrganizerReviewConcurrencyTests
{
    private const string ConflictMessage = "這筆主辦方資料剛被其他操作更新，請重新整理後確認最新狀態。";

    // PostgreSQL 只保留到微秒，用整秒值避免精度造成的假失敗。
    private static readonly DateTime AppliedAt = new(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime WinnerReviewedAt = new(2026, 2, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime LoserReviewedAt = new(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly PostgresFixture _fixture;

    public OrganizerReviewConcurrencyTests(PostgresFixture fixture)
    {
        _fixture = fixture;
    }

    // ORG-REVIEW-007、ORG-REVIEW-008
    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public async Task Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(bool winnerApproves, bool loserApproves)
    {
        var seeded = await SeedAsync(isApproved: false);
        var interceptor = new CompetingWriteInterceptor(async () =>
        {
            await using var winnerDbContext = _fixture.CreateDbContext();
            var winnerResult = await ReviewAsync(
                winnerDbContext, seeded.OrganizerId, seeded.WinnerReviewerId, winnerApproves, WinnerReviewedAt);
            winnerResult.IsSuccess.Should().BeTrue("勝方 MUST 先提交成功");
        });
        await using var loserDbContext = _fixture.CreateDbContext(interceptor);

        var result = await ReviewAsync(loserDbContext, seeded.OrganizerId, seeded.LoserReviewerId, loserApproves, LoserReviewedAt);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be(ConflictMessage);
        var stored = await ReadOrganizerAsync(seeded.OrganizerId);
        stored.Status.Should().Be(winnerApproves ? OrganizerStatus.Approved : OrganizerStatus.Rejected);
        stored.ReviewedByMemberId.Should().Be(seeded.WinnerReviewerId);
        stored.ReviewedAtUtc.Should().Be(WinnerReviewedAt);
        interceptor.HasConcurrencyConflict.Should().BeTrue("否則 409 可能來自狀態檢查");
    }

    // ORG-SUSPEND-004
    [Fact]
    public async Task Suspend_WhenAnotherSuspendCommitsFirst_ReturnsConflictAndKeepsSuspended()
    {
        var seeded = await SeedAsync(isApproved: true);
        var interceptor = new CompetingWriteInterceptor(async () =>
        {
            await using var winnerDbContext = _fixture.CreateDbContext();
            var winnerResult = await new SuspendOrganizerHandler(winnerDbContext)
                .HandleAsync(seeded.OrganizerId, CancellationToken.None);
            winnerResult.IsSuccess.Should().BeTrue("勝方 MUST 先提交成功");
        });
        await using var loserDbContext = _fixture.CreateDbContext(interceptor);

        var result = await new SuspendOrganizerHandler(loserDbContext).HandleAsync(seeded.OrganizerId, CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be(ConflictMessage);
        (await ReadOrganizerAsync(seeded.OrganizerId)).Status.Should().Be(OrganizerStatus.Suspended);
        interceptor.HasConcurrencyConflict.Should().BeTrue("否則 409 可能來自狀態檢查");
    }

    private sealed record SeededOrganizer(Guid OrganizerId, Guid WinnerReviewerId, Guid LoserReviewerId);

    private async Task<SeededOrganizer> SeedAsync(bool isApproved)
    {
        // ReviewedByMemberId 有外鍵，兩位審核者都必須實際存在。
        var winner = Member.Register($"reviewer-{Guid.NewGuid():N}@example.com", "Winner Reviewer", "hash");
        var loser = Member.Register($"reviewer-{Guid.NewGuid():N}@example.com", "Loser Reviewer", "hash");
        var organizer = Organizer.Apply(Guid.NewGuid(), "Review Concurrency Organizer", winner.Id, AppliedAt);
        if (isApproved)
        {
            organizer.Approve(winner.Id, AppliedAt);
        }

        await using var dbContext = _fixture.CreateDbContext();
        dbContext.Members.AddRange(winner, loser);
        dbContext.Organizers.Add(organizer);
        await dbContext.SaveChangesAsync();

        return new SeededOrganizer(organizer.Id, winner.Id, loser.Id);
    }

    private static Task<Result> ReviewAsync(
        ApplicationDbContext dbContext, Guid organizerId, Guid reviewerId, bool isApprove, DateTime reviewedAtUtc)
    {
        var handler = new ReviewOrganizerHandler(dbContext, new FakeDateTimeProvider { UtcNow = reviewedAtUtc });
        return isApprove
            ? handler.ApproveAsync(organizerId, reviewerId, CancellationToken.None)
            : handler.RejectAsync(organizerId, reviewerId, CancellationToken.None);
    }

    private async Task<Organizer> ReadOrganizerAsync(Guid organizerId)
    {
        await using var dbContext = _fixture.CreateDbContext();
        return await dbContext.Organizers.AsNoTracking().SingleAsync(o => o.Id == organizerId);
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
