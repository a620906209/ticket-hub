using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Events.GetAdminEvents;
using ProjectC.Application.Events.GetEvents;
using ProjectC.Application.Orders.PlaceOrder;
using ProjectC.Application.Posters.GetPosters;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;
using ProjectC.Domain.Events;
using ProjectC.Infrastructure.Persistence;
using ProjectC.WebApi.Tests.TestSupport;
using StackExchange.Redis;

namespace ProjectC.WebApi.Tests.Admin;

// event-poster-takedown tasks.md 1.5：HTTP＋真實資料庫／Redis。每個測試各自建立 factory，理由同 QueryCachingComponentTests。
public class PosterAdminEndpointTests
{
    private const string PosterUrl = "https://example.com/poster.png";
    private const string EventListCacheKeyV4 = "query-cache:events:list:v4";
    private const string PostersPath = "/api/admin/posters";

    private static async Task WithFactoryAsync<TFactory>(Func<TFactory, Task> test) where TFactory : CustomWebApplicationFactory, new()
    {
        var factory = new TFactory();
        await factory.InitializeAsync();
        try
        {
            await test(factory);
        }
        finally
        {
            await ((IAsyncLifetime)factory).DisposeAsync();
        }
    }

    private static Task WithFactoryAsync(Func<CustomWebApplicationFactory, Task> test) => WithFactoryAsync<CustomWebApplicationFactory>(test);

    private static async Task<Guid> ReadCreatedIdAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CreatedResponse>())!.Id;
    }

    private static async Task<(Guid EventId, Guid TicketTypeId)> SeedEventAsync(HttpClient organizerClient, string? posterUrl = PosterUrl)
    {
        var venueId = await ReadCreatedIdAsync(await organizerClient.PostAsJsonAsync("/api/admin/venues", new CreateVenueRequest("Poster Venue")));
        var seatMapId = await ReadCreatedIdAsync(await organizerClient.PostAsJsonAsync(
            $"/api/admin/venues/{venueId}/seat-maps", new CreateSeatMapRequest([new SeatRequest("A", "1")])));
        var eventId = await ReadCreatedIdAsync(await organizerClient.PostAsJsonAsync(
            "/api/admin/events", new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), venueId, seatMapId, PosterUrl: posterUrl)));
        var ticketTypeId = await ReadCreatedIdAsync(await organizerClient.PostAsJsonAsync(
            $"/api/admin/events/{eventId}/ticket-types", new CreateTicketTypeRequest("站票", 300m, RequiresSeat: false, AvailableQuantity: 10)));
        return (eventId, ticketTypeId);
    }

    private static Task<HttpResponseMessage> TakeDownAsync(HttpClient client, Guid eventId, object? body = null)
        => client.PatchAsJsonAsync($"{PostersPath}/{eventId}/take-down", body ?? new { reason = "圖片侵權" });

    private static Task<HttpResponseMessage> RestoreAsync(HttpClient client, Guid eventId)
        => client.PatchAsync($"{PostersPath}/{eventId}/restore", null);

    private static async Task<T> QueryDatabaseAsync<T>(CustomWebApplicationFactory factory, Func<ApplicationDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    private static Task<Event> ReadEventAsync(CustomWebApplicationFactory factory, Guid eventId)
        => QueryDatabaseAsync(factory, db => db.Events.AsNoTracking().SingleAsync(e => e.Id == eventId));

    private static Task<List<PosterTakedownRecord>> ReadRecordsAsync(CustomWebApplicationFactory factory, Guid eventId)
        => QueryDatabaseAsync(factory, db => db.PosterTakedownRecords.AsNoTracking()
            .Where(r => r.EventId == eventId).OrderBy(r => r.OccurredAtUtc).ToListAsync());

    private static async Task<(HttpClient Client, Guid MemberId)> CreateAdminWithMemberIdAsync(CustomWebApplicationFactory factory)
    {
        var email = $"poster-admin-{Guid.NewGuid():N}@example.com";
        var client = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory, email);
        var memberId = await QueryDatabaseAsync(factory, db => db.Members.Where(m => m.Email == email).Select(m => m.Id).SingleAsync());
        return (client, memberId);
    }

    // 以一律不成立的 check constraint 讓之後的紀錄寫入失敗；NOT VALID 使既有紀錄不受影響。
    private static Task RejectNewRecordsAsync(CustomWebApplicationFactory factory)
        => QueryDatabaseAsync(factory, db => db.Database.ExecuteSqlRawAsync(
            """ALTER TABLE "PosterTakedownRecords" ADD CONSTRAINT "CK_Test_RejectAll" CHECK (false) NOT VALID"""));

    private static async Task<JsonElement> ReadPublicListItemAsync(HttpClient client, Guid eventId)
    {
        var page = await client.GetFromJsonAsync<JsonElement>("/api/events");
        return page.GetProperty("items").EnumerateArray().Single(e => e.GetProperty("id").GetGuid() == eventId);
    }

    private static Dictionary<string, string> ReadFields(JsonElement element)
        => element.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetRawText());

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string title)
    {
        response.StatusCode.Should().Be(status);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be(title);
    }

    private static async Task AssertEventNotFoundAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be("NotFound");
        problem.GetProperty("detail").GetString().Should().Be("找不到這個活動。");
    }

    // EPT-TAKEDOWN-001、002；EPT-PUBLIC-001～003；QC-EVT-INV-005
    [Fact]
    public Task TakeDownThenRestore_WhenEventListIsCached_PublicQueriesHideThenShowPosterAndOrganizerKeepsIt() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var (otherEventId, _) = await SeedEventAsync(organizerClient, "https://example.com/other.png");
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var anonymous = factory.CreateClient();
        var redis = factory.Services.GetRequiredService<IConnectionMultiplexer>().GetDatabase();
        var before = ReadFields(await ReadPublicListItemAsync(anonymous, eventId));
        var otherBefore = ReadFields(await ReadPublicListItemAsync(anonymous, otherEventId));
        (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeTrue();

        (await TakeDownAsync(admin, eventId, new { reason = "  圖片侵權  " })).StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await redis.KeyExistsAsync(EventListCacheKeyV4)).Should().BeFalse();
        var hidden = new Dictionary<string, string>(before) { ["posterUrl"] = "null" };
        ReadFields(await ReadPublicListItemAsync(anonymous, eventId)).Should().BeEquivalentTo(hidden);
        ReadFields(await anonymous.GetFromJsonAsync<JsonElement>($"/api/events/{eventId}")).Should().BeEquivalentTo(hidden);
        ReadFields(await ReadPublicListItemAsync(anonymous, otherEventId)).Should().BeEquivalentTo(otherBefore);
        var stored = await ReadEventAsync(factory, eventId);
        stored.PosterTakedownReason.Should().Be("圖片侵權");
        stored.PosterTakenDownAtUtc.Should().NotBeNull();
        stored.PosterTakenDownByMemberId.Should().NotBeNull();
        stored.PosterUrl.Should().Be(PosterUrl);
        var organizerPage = await organizerClient.GetFromJsonAsync<PagedResultDto<AdminEventSummaryDto>>("/api/admin/events");
        organizerPage!.Items.Single(e => e.Id == eventId).PosterUrl.Should().Be(PosterUrl);

        (await RestoreAsync(admin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        ReadFields(await ReadPublicListItemAsync(anonymous, eventId)).Should().BeEquivalentTo(before);
        ReadFields(await anonymous.GetFromJsonAsync<JsonElement>($"/api/events/{eventId}")).Should().BeEquivalentTo(before);
        var restored = await ReadEventAsync(factory, eventId);
        restored.PosterTakenDownAtUtc.Should().BeNull();
        restored.PosterTakenDownByMemberId.Should().BeNull();
        restored.PosterTakedownReason.Should().BeNull();
    });

    // EPT-TAKEDOWN-003、004、005、006
    [Fact]
    public Task TakeDownAndRestore_WhenStateOrEventDoesNotAllow_ReturnConflictOrNotFoundWithoutChanges() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var (nullPosterEventId, _) = await SeedEventAsync(organizerClient, posterUrl: null);
        var (emptyPosterEventId, _) = await SeedEventAsync(organizerClient, posterUrl: null);
        await QueryDatabaseAsync(factory, db => db.Events.Where(e => e.Id == emptyPosterEventId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.PosterUrl, string.Empty)));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        var secondAdmin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        await AssertProblemAsync(await RestoreAsync(admin, eventId), HttpStatusCode.Conflict, "Conflict");
        await AssertProblemAsync(await TakeDownAsync(admin, nullPosterEventId), HttpStatusCode.Conflict, "Conflict");
        await AssertProblemAsync(await TakeDownAsync(admin, emptyPosterEventId), HttpStatusCode.Conflict, "Conflict");
        (await ReadEventAsync(factory, nullPosterEventId)).PosterTakenDownAtUtc.Should().BeNull();
        (await ReadEventAsync(factory, emptyPosterEventId)).PosterTakenDownAtUtc.Should().BeNull();
        await AssertEventNotFoundAsync(await TakeDownAsync(admin, Guid.NewGuid()));
        await AssertEventNotFoundAsync(await RestoreAsync(admin, Guid.NewGuid()));
        (await QueryDatabaseAsync(factory, db => db.PosterTakedownRecords.CountAsync())).Should().Be(0);

        (await TakeDownAsync(admin, eventId, new { reason = "原因 A" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var first = await ReadEventAsync(factory, eventId);
        await AssertProblemAsync(await TakeDownAsync(secondAdmin, eventId, new { reason = "原因 B" }), HttpStatusCode.Conflict, "Conflict");
        var afterDuplicate = await ReadEventAsync(factory, eventId);
        afterDuplicate.PosterTakedownReason.Should().Be("原因 A");
        afterDuplicate.PosterTakenDownByMemberId.Should().Be(first.PosterTakenDownByMemberId);
        afterDuplicate.PosterTakenDownAtUtc.Should().Be(first.PosterTakenDownAtUtc);
        (await ReadRecordsAsync(factory, eventId)).Should().ContainSingle().Which.Reason.Should().Be("原因 A");
    });

    // EPT-HISTORY-001～003
    [Fact]
    public Task TakeDownRestoreAndTakeDownAgain_ByDifferentAdmins_KeepsThreeRecords() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var (firstAdmin, firstAdminId) = await CreateAdminWithMemberIdAsync(factory);
        var (secondAdmin, secondAdminId) = await CreateAdminWithMemberIdAsync(factory);

        (await TakeDownAsync(firstAdmin, eventId, new { reason = "原因 A" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var firstTakenDownAtUtc = (await ReadEventAsync(factory, eventId)).PosterTakenDownAtUtc!.Value;
        (await RestoreAsync(secondAdmin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await TakeDownAsync(firstAdmin, eventId, new { reason = "原因 B" })).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var records = await ReadRecordsAsync(factory, eventId);
        records.Select(r => (r.Action, r.Reason, r.OperatorMemberId)).Should().Equal(
            (PosterTakedownAction.TakenDown, "原因 A", firstAdminId),
            (PosterTakedownAction.Restored, null, secondAdminId),
            (PosterTakedownAction.TakenDown, "原因 B", firstAdminId));
        records[0].OccurredAtUtc.Should().Be(firstTakenDownAtUtc);
        records[2].OccurredAtUtc.Should().Be((await ReadEventAsync(factory, eventId)).PosterTakenDownAtUtc!.Value);
    });

    // EPT-HISTORY-004：紀錄寫不進去時，活動狀態不得改變。
    [Fact]
    public Task TakeDown_WhenRecordCannotBeWritten_LeavesEventUnchanged() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        await RejectNewRecordsAsync(factory);

        var response = await TakeDownAsync(admin, eventId);

        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        var stored = await ReadEventAsync(factory, eventId);
        stored.PosterTakenDownAtUtc.Should().BeNull();
        stored.PosterTakenDownByMemberId.Should().BeNull();
        stored.PosterTakedownReason.Should().BeNull();
        (await ReadRecordsAsync(factory, eventId)).Should().BeEmpty();
    });

    // EPT-HISTORY-004
    [Fact]
    public Task Restore_WhenRecordCannotBeWritten_LeavesEventUnchanged() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var before = await ReadEventAsync(factory, eventId);
        await RejectNewRecordsAsync(factory);

        var response = await RestoreAsync(admin, eventId);

        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        var stored = await ReadEventAsync(factory, eventId);
        stored.PosterTakenDownAtUtc.Should().Be(before.PosterTakenDownAtUtc);
        stored.PosterTakenDownByMemberId.Should().Be(before.PosterTakenDownByMemberId);
        stored.PosterTakedownReason.Should().Be(before.PosterTakedownReason);
        (await ReadRecordsAsync(factory, eventId)).Should().ContainSingle();
    });

    // EPT-TAKEDOWN-007、008
    [Fact]
    public Task TakeDown_WhenReasonBreaksRules_ReturnsValidationOnReasonAndAccepts500Characters() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        object[] invalidBodies = [new { }, new { reason = "   " }, new { reason = new string('a', 501) }, new { reason = "原因\0" }];

        foreach (var body in invalidBodies)
        {
            var response = await TakeDownAsync(admin, eventId, body);
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
            problem.GetProperty("title").GetString().Should().Be("Validation");
            problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).Should().Equal("reason");
        }

        (await ReadEventAsync(factory, eventId)).PosterTakenDownAtUtc.Should().BeNull();
        (await TakeDownAsync(admin, eventId, new { reason = "  " + new string('a', 500) + "  " })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await ReadEventAsync(factory, eventId)).PosterTakedownReason.Should().Be(new string('a', 500));
    });

    // EPT-TAKEDOWN-010
    [Fact]
    public Task PosterEndpoints_WhenCallerIsNotAdmin_RejectWithoutChanges() => WithFactoryAsync(async factory =>
    {
        var (ownerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(ownerClient);
        var (takenDownEventId, _) = await SeedEventAsync(ownerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, takenDownEventId)).EnsureSuccessStatusCode();
        var callers = new (HttpClient Client, HttpStatusCode Expected)[]
        {
            (factory.CreateClient(), HttpStatusCode.Unauthorized),
            (await OrganizerScopedTestData.CreateAuthenticatedMemberClientAsync(factory), HttpStatusCode.Forbidden),
            (ownerClient, HttpStatusCode.Forbidden),
        };

        foreach (var (client, expected) in callers)
        {
            (await client.GetAsync(PostersPath)).StatusCode.Should().Be(expected);
            (await TakeDownAsync(client, eventId)).StatusCode.Should().Be(expected);
            (await RestoreAsync(client, takenDownEventId)).StatusCode.Should().Be(expected);
        }

        (await ReadEventAsync(factory, eventId)).PosterTakenDownAtUtc.Should().BeNull();
        (await ReadEventAsync(factory, takenDownEventId)).PosterTakenDownAtUtc.Should().NotBeNull();
    });

    // EPT-TAKEDOWN-011
    [Fact]
    public Task PlaceOrder_WhenPosterIsTakenDown_StillSucceeds() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, ticketTypeId) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var buyer = await OrganizerScopedTestData.CreateAuthenticatedMemberClientAsync(factory);

        var response = await buyer.PostAsJsonAsync("/api/orders", new PlaceOrderRequest([new PlaceOrderSelectionRequest(null, ticketTypeId, 1)]));

        response.StatusCode.Should().Be(HttpStatusCode.Created);
    });

    // EPT-LIST-001、002
    [Fact]
    public Task GetPosters_WhenEventsBelongToSeveralOrganizers_ListsOnlyThoseWithPosterWithTakedownRecord() => WithFactoryAsync(async factory =>
    {
        var (firstOrganizer, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory, organizerName: "主辦方甲");
        var (suspendedOrganizer, suspendedOrganizerId) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory, organizerName: "主辦方乙");
        var (shownEventId, _) = await SeedEventAsync(firstOrganizer);
        var (takenDownEventId, _) = await SeedEventAsync(suspendedOrganizer, "https://example.com/hidden.png");
        await SeedEventAsync(firstOrganizer, posterUrl: null);
        var (emptyPosterEventId, _) = await SeedEventAsync(firstOrganizer, posterUrl: null);
        await QueryDatabaseAsync(factory, db => db.Events.Where(e => e.Id == emptyPosterEventId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.PosterUrl, string.Empty)));
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, takenDownEventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await admin.PatchAsync($"/api/admin/organizers/{suspendedOrganizerId}/suspend", null)).EnsureSuccessStatusCode();

        var page = await admin.GetFromJsonAsync<PagedResultDto<AdminPosterDto>>(PostersPath);

        page!.TotalCount.Should().Be(2);
        page.Items.Select(item => item.EventId).Should().Equal(takenDownEventId, shownEventId);
        var takenDown = page.Items[0];
        takenDown.OrganizerName.Should().Be("主辦方乙");
        takenDown.PosterUrl.Should().Be("https://example.com/hidden.png");
        takenDown.IsTakenDown.Should().BeTrue();
        takenDown.TakenDownAtUtc.Should().NotBeNull();
        takenDown.TakenDownByDisplayName.Should().Be("Test User");
        takenDown.TakedownReason.Should().Be("圖片侵權");
        var shown = page.Items[1];
        shown.OrganizerName.Should().Be("主辦方甲");
        shown.PosterUrl.Should().Be(PosterUrl);
        shown.IsTakenDown.Should().BeFalse();
        shown.TakenDownAtUtc.Should().BeNull();
        shown.TakenDownByDisplayName.Should().BeNull();
        shown.TakedownReason.Should().BeNull();
    });

    // EPT-PUBLIC-004、EPT-LIST-006：兩個公開端點只回傳本站網址；管理清單另外給不受下架影響的 imageUrl。
    [Fact]
    public Task PublicQueriesAndAdminList_ForEachPosterKind_ReturnOnlySiteHostedUrls() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (storedEventId, _) = await SeedEventAsync(organizerClient);
        var (takenDownEventId, _) = await SeedEventAsync(organizerClient);
        var (sitePathEventId, _) = await SeedEventAsync(organizerClient, "/posters/a.jpg");
        var (unstoredEventId, _) = await SeedEventAsync(organizerClient);
        var (httpEventId, _) = await SeedEventAsync(organizerClient, posterUrl: null);
        await QueryDatabaseAsync(factory, db => db.Events.Where(e => e.Id == unstoredEventId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.PosterImageId, (Guid?)null)));
        await QueryDatabaseAsync(factory, db => db.Events.Where(e => e.Id == httpEventId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(e => e.PosterUrl, "http://example.com/a.jpg")));
        var storedImageUrl = $"/api/posters/{(await ReadEventAsync(factory, storedEventId)).PosterImageId}";
        var takenDownImageUrl = $"/api/posters/{(await ReadEventAsync(factory, takenDownEventId)).PosterImageId}";
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, takenDownEventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var anonymous = factory.CreateClient();
        (Guid EventId, string? Expected)[] cases =
            [(storedEventId, storedImageUrl), (sitePathEventId, "/posters/a.jpg"), (unstoredEventId, null), (httpEventId, null)];

        foreach (var (eventId, expected) in cases)
        {
            (await ReadPublicListItemAsync(anonymous, eventId)).GetProperty("posterUrl").GetString().Should().Be(expected);
            (await anonymous.GetFromJsonAsync<JsonElement>($"/api/events/{eventId}")).GetProperty("posterUrl").GetString().Should().Be(expected);
        }

        var page = await admin.GetFromJsonAsync<PagedResultDto<AdminPosterDto>>(PostersPath);
        var items = page!.Items.ToDictionary(item => item.EventId);
        items[storedEventId].ImageUrl.Should().Be(storedImageUrl);
        items[takenDownEventId].ImageUrl.Should().Be(takenDownImageUrl);
        items[sitePathEventId].ImageUrl.Should().Be("/posters/a.jpg");
        items[unstoredEventId].ImageUrl.Should().BeNull();
        items[storedEventId].PosterUrl.Should().Be(PosterUrl);
        items[takenDownEventId].PosterUrl.Should().Be(PosterUrl);
        items[sitePathEventId].PosterUrl.Should().Be("/posters/a.jpg");
        items[unstoredEventId].PosterUrl.Should().Be(PosterUrl);
    });

    // EPT-LIST-004
    [Theory]
    [InlineData("page=0", "page")]
    [InlineData("pageSize=101", "pageSize")]
    public Task GetPosters_WhenPaginationIsOutOfRange_ReturnsValidationOnThatField(string query, string field) => WithFactoryAsync(async factory =>
    {
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);

        var response = await admin.GetAsync($"{PostersPath}?{query}");

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().Should().Be("Validation");
        problem.GetProperty("errors").EnumerateObject().Select(error => error.Name).Should().Equal(field);
    });

    // EPT-LIST-005
    [Fact]
    public Task GetPosters_WhenRowCountGrows_IssuesSameNumberOfQueries() => WithFactoryAsync<QueryCountingWebApplicationFactory>(async factory =>
    {
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        async Task SeedTakenDownEventAsync(int index)
        {
            var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory, organizerName: $"主辦方 {index}");
            var (eventId, _) = await SeedEventAsync(organizerClient);
            var operatorClient = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
            (await TakeDownAsync(operatorClient, eventId)).EnsureSuccessStatusCode();
        }

        async Task<int> CountQueriesAsync(int expectedRowCount)
        {
            var tag = Guid.NewGuid().ToString("N");
            using var request = new HttpRequestMessage(HttpMethod.Get, PostersPath);
            request.Headers.Add(QueryCountingInterceptor.TagHeaderName, tag);
            var response = await admin.SendAsync(request);
            response.EnsureSuccessStatusCode();
            (await response.Content.ReadFromJsonAsync<PagedResultDto<AdminPosterDto>>())!.Items.Should().HaveCount(expectedRowCount);
            return factory.QueryCounter.GetCommandTexts(tag).Count;
        }

        await SeedTakenDownEventAsync(1);
        var queriesForOneRow = await CountQueriesAsync(1);
        await SeedTakenDownEventAsync(2);
        await SeedTakenDownEventAsync(3);
        var queriesForThreeRows = await CountQueriesAsync(3);

        queriesForOneRow.Should().BePositive();
        queriesForThreeRows.Should().Be(queriesForOneRow);
    });

    // EPT-TAKEDOWN-009
    [Fact]
    public Task TakeDown_WhenTwoRequestsArriveTogether_ExactlyOneSucceeds() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var (firstAdmin, firstAdminId) = await CreateAdminWithMemberIdAsync(factory);
        var (secondAdmin, secondAdminId) = await CreateAdminWithMemberIdAsync(factory);

        var responses = await SendWhileEventRowIsLockedAsync(
            factory,
            eventId,
            () => TakeDownAsync(firstAdmin, eventId, new { reason = "原因甲" }),
            () => TakeDownAsync(secondAdmin, eventId, new { reason = "原因乙" }));

        responses.Select(r => r.StatusCode).Should().BeEquivalentTo([HttpStatusCode.NoContent, HttpStatusCode.Conflict]);
        var expectedReason = responses[0].StatusCode == HttpStatusCode.NoContent ? "原因甲" : "原因乙";
        (await ReadEventAsync(factory, eventId)).PosterTakedownReason.Should().Be(expectedReason);
        var record = (await ReadRecordsAsync(factory, eventId)).Should().ContainSingle().Subject;
        var expectedOperatorId = responses[0].StatusCode == HttpStatusCode.NoContent ? firstAdminId : secondAdminId;
        (record.Action, record.Reason, record.OperatorMemberId).Should().Be((PosterTakedownAction.TakenDown, expectedReason, expectedOperatorId));
    });

    // EPT-HISTORY-003：同時恢復只留成功者的一筆。
    [Fact]
    public Task Restore_WhenTwoRequestsArriveTogether_KeepsOnlyTheWinnerRecord() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var (firstAdmin, firstAdminId) = await CreateAdminWithMemberIdAsync(factory);
        var (secondAdmin, secondAdminId) = await CreateAdminWithMemberIdAsync(factory);
        (await TakeDownAsync(firstAdmin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var responses = await SendWhileEventRowIsLockedAsync(
            factory,
            eventId,
            () => RestoreAsync(firstAdmin, eventId),
            () => RestoreAsync(secondAdmin, eventId));

        responses.Select(r => r.StatusCode).Should().BeEquivalentTo([HttpStatusCode.NoContent, HttpStatusCode.Conflict]);
        var expectedOperatorId = responses[0].StatusCode == HttpStatusCode.NoContent ? firstAdminId : secondAdminId;
        (await ReadRecordsAsync(factory, eventId)).Where(r => r.Action == PosterTakedownAction.Restored)
            .Should().ContainSingle().Which.OperatorMemberId.Should().Be(expectedOperatorId);
    });

    // EPT-TAKEDOWN-013：兩個寫入都更新整列，後寫者若沒有在讀取時鎖列，就會以舊快照蓋掉先寫者。
    // 只有後取得鎖的一方會暴露缺少列鎖的問題，因此兩種順序都要固定下來驗證。
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public Task TakeDownAndEnableQueueMode_WhenTheyArriveTogether_BothTakeEffect(bool isQueueModeFirst) => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        Func<Task<HttpResponseMessage>> takeDown = () => TakeDownAsync(admin, eventId);
        Func<Task<HttpResponseMessage>> enableQueueMode = () => EnableQueueModeAsync(organizerClient, eventId);

        var responses = await SendWhileEventRowIsLockedAsync(
            factory,
            eventId,
            isQueueModeFirst ? [enableQueueMode, takeDown] : [takeDown, enableQueueMode]);

        responses.Select(r => r.StatusCode).Should().Equal(HttpStatusCode.NoContent, HttpStatusCode.NoContent);
        var stored = await ReadEventAsync(factory, eventId);
        stored.IsPosterTakenDown.Should().BeTrue();
        stored.IsQueueModeEnabled.Should().BeTrue();
    });

    // 恢復同樣更新整列：排在後面的恢復若沒有在讀取時鎖列，會把剛開啟的熱門搶購改回關閉。
    [Fact]
    public Task RestoreAndEnableQueueMode_WhenRestoreWaitsBehindQueueMode_BothTakeEffect() => WithFactoryAsync(async factory =>
    {
        var (organizerClient, _) = await AuthTestHelper.CreateAuthenticatedApprovedOrganizerClientAsync(factory);
        var (eventId, _) = await SeedEventAsync(organizerClient);
        var admin = await AuthTestHelper.CreateAuthenticatedAdminClientAsync(factory);
        (await TakeDownAsync(admin, eventId)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var responses = await SendWhileEventRowIsLockedAsync(
            factory,
            eventId,
            () => EnableQueueModeAsync(organizerClient, eventId),
            () => RestoreAsync(admin, eventId));

        responses.Select(r => r.StatusCode).Should().Equal(HttpStatusCode.NoContent, HttpStatusCode.NoContent);
        var stored = await ReadEventAsync(factory, eventId);
        stored.IsPosterTakenDown.Should().BeFalse();
        stored.IsQueueModeEnabled.Should().BeTrue();
    });

    private static Task<HttpResponseMessage> EnableQueueModeAsync(HttpClient organizerClient, Guid eventId) =>
        organizerClient.PatchAsJsonAsync($"/api/admin/events/{eventId}/queue-mode", new { enabled = true });

    /// <summary>先在獨立交易鎖住活動列，依序送出請求並確認每一個都在等鎖後才放行；PostgreSQL 依等待順序授鎖，因此取得鎖的順序就是傳入順序。</summary>
    private static async Task<HttpResponseMessage[]> SendWhileEventRowIsLockedAsync(
        CustomWebApplicationFactory factory, Guid eventId, params Func<Task<HttpResponseMessage>>[] requests)
    {
        using var lockScope = factory.Services.CreateScope();
        var lockDbContext = lockScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await using var lockTransaction = await lockDbContext.Database.BeginTransactionAsync();
        await lockDbContext.Database.ExecuteSqlAsync($"""SELECT 1 FROM "Events" WHERE "Id" = {eventId} FOR UPDATE""");

        var pending = new List<Task<HttpResponseMessage>>();
        using (var probeScope = factory.Services.CreateScope())
        {
            var probeDbContext = probeScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            foreach (var request in requests)
            {
                pending.Add(request());
                await WaitUntilRequestsWaitForLockAsync(probeDbContext, pending.Count);
            }
        }

        await lockTransaction.CommitAsync();
        return await Task.WhenAll(pending);
    }

    private static async Task WaitUntilRequestsWaitForLockAsync(ApplicationDbContext probeDbContext, int expectedCount)
    {
        // 所有等待合計須短於 API 的資料庫命令逾時，否則失敗原因會變成請求逾時而非「沒有在等鎖」。
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var waitingCount = 0;
        while (waitingCount < expectedCount && !timeout.IsCancellationRequested)
        {
            waitingCount = await probeDbContext.Database
                .SqlQuery<int>($"""SELECT count(*)::int AS "Value" FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock' AND query LIKE '%"Events"%'""")
                .SingleAsync();
            await Task.Delay(TimeSpan.FromMilliseconds(50));
        }

        waitingCount.Should().Be(expectedCount, "每個請求都必須在等活動列的鎖");
    }
}
