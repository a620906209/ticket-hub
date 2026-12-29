using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Posters.GetPosters;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;

namespace ProjectC.Application.Tests.Posters;

public class GetPostersHandlerTests
{
    private static readonly DateTime CreatedAt = new(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime StartAt = new(2027, 6, 1, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime TakenDownAt = new(2027, 2, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly FakeEventRepository _events = new();
    private readonly FakeApplicationDbContext _dbContext = new();

    private GetPostersHandler CreateHandler() => new(_events, _dbContext, new PageRequestValidator());

    private Organizer AddOrganizer(string name)
    {
        var organizer = Organizer.Apply(Guid.NewGuid(), name, Guid.NewGuid(), CreatedAt);
        _dbContext.OrganizerData.Add(organizer);
        return organizer;
    }

    private Member AddMember(string displayName)
    {
        var member = Member.Register($"{Guid.NewGuid():N}@example.com", displayName, "hash");
        _dbContext.MemberData.Add(member);
        return member;
    }

    private Event AddEvent(Guid organizerId, int createdOffsetMinutes, string posterUrl = "https://example.com/poster.png")
    {
        var @event = new Event(Guid.NewGuid(), "Concert", StartAt, Guid.NewGuid(), Guid.NewGuid(), organizerId,
            posterUrl: posterUrl, createdAtUtc: CreatedAt.AddMinutes(createdOffsetMinutes));
        _events.Data.Add(@event);
        return @event;
    }

    // EPT-LIST-002
    [Fact]
    public async Task HandleAsync_WhenEventsHaveDifferentStates_MapsNamesAndTakedownRecord()
    {
        var organizer = AddOrganizer("主辦方甲");
        var administrator = AddMember("管理員");
        var shown = AddEvent(organizer.Id, createdOffsetMinutes: 2, posterUrl: "https://example.com/shown.png");
        var takenDown = AddEvent(organizer.Id, createdOffsetMinutes: 1, posterUrl: "https://example.com/hidden.png");
        takenDown.TakeDownPoster(administrator.Id, TakenDownAt, "原因");

        var result = await CreateHandler().HandleAsync(new PageRequest(1, 20), CancellationToken.None);

        result.Value!.TotalCount.Should().Be(2);
        result.Value.Items.Should().Equal(
            new AdminPosterDto(shown.Id, "Concert", StartAt, "主辦方甲", "https://example.com/shown.png", null, false, null, null, null),
            new AdminPosterDto(takenDown.Id, "Concert", StartAt, "主辦方甲", "https://example.com/hidden.png", null, true, TakenDownAt, "管理員", "原因"));
    }

    // EPT-LIST-005：名稱須批次查詢，查詢次數不得隨筆數成長。
    [Fact]
    public async Task HandleAsync_WhenSeveralOrganizersAndOperators_QueriesEachNameTypeOnce()
    {
        for (var index = 0; index < 3; index++)
        {
            var organizer = AddOrganizer($"主辦方 {index}");
            var administrator = AddMember($"管理員 {index}");
            AddEvent(organizer.Id, index).TakeDownPoster(administrator.Id, TakenDownAt, "原因");
        }

        var result = await CreateHandler().HandleAsync(new PageRequest(1, 20), CancellationToken.None);

        result.Value!.Items.Select(item => (item.OrganizerName, item.TakenDownByDisplayName))
            .Should().Equal(("主辦方 2", "管理員 2"), ("主辦方 1", "管理員 1"), ("主辦方 0", "管理員 0"));
        _dbContext.OrganizersAccessCount.Should().Be(1);
        _dbContext.MembersAccessCount.Should().Be(1);
    }

    [Fact]
    public async Task HandleAsync_WhenSecondPageRequested_ReturnsThatPageWithTotalCount()
    {
        var organizer = AddOrganizer("主辦方甲");
        AddEvent(organizer.Id, 3);
        AddEvent(organizer.Id, 2);
        var oldest = AddEvent(organizer.Id, 1);
        using var cancellation = new CancellationTokenSource();

        var result = await CreateHandler().HandleAsync(new PageRequest(2, 2), cancellation.Token);

        result.Value!.Items.Should().ContainSingle().Which.EventId.Should().Be(oldest.Id);
        result.Value.Should().BeEquivalentTo(new { Page = 2, PageSize = 2, TotalCount = 3 }, options => options.ExcludingMissingMembers());
        _events.LastGetPageWithPosterToken.Should().Be(cancellation.Token);
    }

    // EPT-LIST-006：管理清單的圖片網址不受下架影響，原始網址照常回傳。
    [Fact]
    public async Task HandleAsync_ForEachPosterKind_ReturnsImageUrlRegardlessOfTakedown()
    {
        var organizer = AddOrganizer("主辦方甲");
        var administrator = AddMember("管理員");
        var shownImageId = Guid.NewGuid();
        var takenDownImageId = Guid.NewGuid();
        AddEvent(organizer.Id, createdOffsetMinutes: 4).AttachPosterImage(shownImageId);
        var takenDown = AddEvent(organizer.Id, createdOffsetMinutes: 3);
        takenDown.AttachPosterImage(takenDownImageId);
        takenDown.TakeDownPoster(administrator.Id, TakenDownAt, "原因");
        AddEvent(organizer.Id, createdOffsetMinutes: 2, posterUrl: "/posters/a.jpg");
        AddEvent(organizer.Id, createdOffsetMinutes: 1);

        var result = await CreateHandler().HandleAsync(new PageRequest(1, 20), CancellationToken.None);

        result.Value!.Items.Select(item => item.ImageUrl).Should().Equal(
            $"/api/posters/{shownImageId}", $"/api/posters/{takenDownImageId}", "/posters/a.jpg", null);
        result.Value!.Items.Select(item => item.PosterUrl).Should().Equal(
            "https://example.com/poster.png", "https://example.com/poster.png", "/posters/a.jpg", "https://example.com/poster.png");
    }

    // EPT-LIST-004
    [Theory]
    [InlineData(0, 20, nameof(PageRequest.Page))]
    [InlineData(1, 101, nameof(PageRequest.PageSize))]
    public async Task HandleAsync_WhenPaginationIsOutOfRange_ReturnsValidationErrorWithoutQuerying(int page, int pageSize, string field)
    {
        var result = await CreateHandler().HandleAsync(new PageRequest(page, pageSize), CancellationToken.None);

        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().ContainKey(field);
        _events.GetPageWithPosterCallCount.Should().Be(0);
    }
}
