using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;

namespace ProjectC.WebApi.Tests.Organizers;

/// <summary>併發衝突在 HTTP 邊界必須是 409 而不是 500。</summary>
public class OrganizerReviewConcurrencyEndpointTests
    : IClassFixture<OrganizerReviewConcurrencyEndpointTests.CompetingUpdateWebApplicationFactory>
{
    private const string ConflictMessage = "這筆主辦方資料剛被其他操作更新，請重新整理後確認最新狀態。";

    private readonly CompetingUpdateWebApplicationFactory _factory;

    public OrganizerReviewConcurrencyEndpointTests(CompetingUpdateWebApplicationFactory factory)
    {
        _factory = factory;
    }

    // ORG-REVIEW-007
    [Fact]
    public async Task Reject_WhenApprovalCommitsFirst_Returns409()
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        var (organizerId, memberId) = await SeedOrganizerAsync(isApproved: false);
        _factory.Interceptor.Arm(() => UpdateOrganizerAsync(organizerId, o => o.Approve(memberId, DateTime.UtcNow)));

        var response = await adminClient.PatchAsync($"/api/admin/organizers/{organizerId}/reject", content: null);

        await AssertConflictAsync(response);
    }

    // ORG-SUSPEND-004
    [Fact]
    public async Task Suspend_WhenAnotherSuspendCommitsFirst_Returns409()
    {
        var adminClient = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(_factory);
        var (organizerId, _) = await SeedOrganizerAsync(isApproved: true);
        _factory.Interceptor.Arm(() => UpdateOrganizerAsync(organizerId, o => o.Suspend()));

        var response = await adminClient.PatchAsync($"/api/admin/organizers/{organizerId}/suspend", content: null);

        await AssertConflictAsync(response);
    }

    private static async Task AssertConflictAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        problem!.Title.Should().Be("Conflict");
        problem.Detail.Should().Be(ConflictMessage);
    }

    private async Task<(Guid OrganizerId, Guid MemberId)> SeedOrganizerAsync(bool isApproved)
    {
        var member = Member.Register(AuthTestHelper.NewEmail(), "Organizer Owner", "hash");
        var organizer = Organizer.Apply(Guid.NewGuid(), "Review Concurrency Organizer", member.Id, DateTime.UtcNow);
        if (isApproved)
        {
            organizer.Approve(member.Id, DateTime.UtcNow);
        }

        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        dbContext.Members.Add(member);
        dbContext.Organizers.Add(organizer);
        await dbContext.SaveChangesAsync();

        return (organizer.Id, member.Id);
    }

    private async Task UpdateOrganizerAsync(Guid organizerId, Action<Organizer> update)
    {
        using var scope = _factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        update(await dbContext.Organizers.SingleAsync(o => o.Id == organizerId));
        await dbContext.SaveChangesAsync();
    }

    public sealed class CompetingUpdateWebApplicationFactory : CustomWebApplicationFactory
    {
        public CompetingUpdateInterceptor Interceptor { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);

            builder.ConfigureTestServices(services =>
                services.ConfigureDbContext<ApplicationDbContext>((_, options) => options.AddInterceptors(Interceptor)));
        }
    }

    public sealed class CompetingUpdateInterceptor : SaveChangesInterceptor
    {
        private Func<Task>? _competingUpdate;

        public void Arm(Func<Task> competingUpdate) => _competingUpdate = competingUpdate;

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            // 只認「修改 Organizer」的存檔，避免被建立資料、登入或背景服務的存檔先消耗；
            // 先取走委派再執行，勝方自己的存檔才不會再次觸發。
            var modifiesOrganizer = eventData.Context!.ChangeTracker.Entries<Organizer>()
                .Any(e => e.State == EntityState.Modified);
            if (modifiesOrganizer && Interlocked.Exchange(ref _competingUpdate, null) is { } competingUpdate)
            {
                await competingUpdate();
            }

            return result;
        }
    }
}
