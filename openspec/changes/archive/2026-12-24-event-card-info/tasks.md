# Tasks

> 所有指令在容器內執行。證據一律貼原文。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯錯誤：後端先建立只有欄位與固定值的骨架（DTO 新欄位固定傳空字串與 null、Repository 新方法回傳空清單、建構子先接受新相依），讓測試可執行再取得 RED。

## AC 與測試對應

測試檔縮寫：GEH＝`tests/ProjectC.Application.Tests/Events/GetEvents/GetEventsHandlerTests.cs`、CTT＝`tests/ProjectC.Application.Tests/Tickets/CreateTicketType/CreateTicketTypeHandlerTests.cs`、REPO＝`tests/ProjectC.Infrastructure.Tests/Events/EventCardInfoRepositoryTests.cs`、QCT＝`tests/ProjectC.WebApi.Tests/Events/EventCardInfoTests.cs`、QCC＝`tests/ProjectC.WebApi.Tests/Events/QueryCachingComponentTests.cs`、ELP＝`web/src/pages/buyer/EventListPage.test.ts`。

| AC | 測試 | 任務 |
| --- | --- | --- |
| EVT-INFO-001 | GEH `GetAllOrderedAsync_WithVenuesAndTicketTypes_ReturnsVenueNameAndPriceRangePerEvent`；QCT `GetEvents_WithSeatAndCountTicketTypes_ReturnsVenueNameAndPriceRangeInJson`（列表與單一活動的原始 JSON 相同） | 1.2 |
| EVT-INFO-002 | GEH `GetAllOrderedAsync_WhenEventHasNoTicketType_ReturnsNullPrices`；QCT `GetEvents_WhenEventHasNoTicketType_WritesNullPriceProperties` | 1.2 |
| EVT-INFO-003 | REPO `GetPriceRangesByEventIdsAsync_WithSoldOutTicketType_IncludesItsPrice` | 1.1 |
| EVT-INFO-004 | QCT `GetEvents_WithOneVersusThreeEvents_IssuesSameQueriesPerTable`（每次量測前清除列表快取；活動、場館、票種各 1 次） | 1.2 |
| EVT-INFO-005 | GEH `GetAllOrderedAsync_WhenVenueIsMissing_ThrowsAndDoesNotCache`（斷言 `InvalidOperationException` 且訊息含活動與場館兩個 Id） | 1.2 |
| 沒有活動時不查場館與票種 | GEH `GetAllOrderedAsync_WhenNoEvents_DoesNotQueryVenuesOrTicketTypes` | 1.2 |
| QC-EVT-INV-003 | CTT `HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache`；QCC 以真實 Redis 驗證清除後 `GET /api/events` 回傳新區間 | 1.3 |
| QC-EVT-INV-003（提交先於清除） | `tests/ProjectC.Infrastructure.Tests/Tickets/QueryCacheTicketTypeInvalidationOrderingTests.cs` `CreateTicketTypeHandler_AfterCommit_InvalidatesEventListCache_AndCommitPrecedesInvalidation`（在列表 key 的清除回呼內以獨立連線讀到新票種，並斷言回呼確實被呼叫） | 1.3 |
| QC-EVT-INV-004 | CTT `HandleAsync_WhenRejected_KeepsEventListCache`（驗證失敗、分區不存在、非本主辦方三組） | 1.3 |
| QC-EVT-VER-001～005 | 既有對應測試改用 v4 字面值並加入 v3 舊鍵；002、003 加入建立票種；004 加入場館與票價屬性 | 1.2、1.3 |
| 其餘 MODIFIED（QC-EVT-001～004、QC-EVT-INV-001、002、QC-TTL-001～004、QC-ACCESS-001～003、EVT-DETAIL-001～008、TP-BROWSE-RN-001、TP-BROWSE-SALES-001、RNV-CACHE-001） | 既有測試沿用，更新 key 字面值、建構子、場館測試資料與 fake repository 的新方法；`EventsControllerTests` 的 TP-BROWSE-SALES-001 屬性清單加入三個新欄位，並維持完整集合比對，不得放寬成包含關係 | 1.2 |
| EVT-DETAIL-005（單次批次查詢） | GetEventByIdHandlerTests 對應測試加上場館與票價查詢各 1 次的斷言 | 1.2 |
| RNV-ROLLBACK-001～003 | 既有 migration 測試沿用，不修改（只改 Requirement 引用文字） | 3.1 |
| BW-CARD-001～003 | ELP：區間、單一金額、尚未公布三種文字與場館 | 2.1 |
| BW-CARD-004 | ELP：有海報者第一個子元素為 `img` 且 `alt=""`、`loading="lazy"`；沒有海報者無 `img` 與海報區塊；每張卡片只有一個連結；樣式契約確認 `aspect-ratio` 與 `object-fit: cover` | 2.1 |
| BW-CARD-005 | ELP：觸發某張圖片的 `error` 後只移除該張，其他資訊與其他卡片不變；換頁與重試後各再次嘗試 | 2.1 |
| BW-CARD-006 | ELP：兩個 40 字名稱的完整文字都在卡片內；樣式契約確認兩者宣告 `overflow-wrap: anywhere`，且整個 `<style>` 區塊沒有 `white-space: nowrap`、`text-overflow`、`line-clamp`。實際版面另由 3.2 量測 | 2.1 |

## 1. 後端

- [x] 1.1 `IVenueRepository.GetByIdsAsync`、`ITicketTypeRepository.GetPriceRangesByEventIdsAsync`、`TicketPriceRange` 與實作。測試（REPO，真實 PostgreSQL）：依活動分組取得最小與最大值、售完票種計入、沒有票種的活動不在結果、只回傳指定的活動、空清單回傳空清單且不查資料庫、場館只回傳存在且指定的項目、取消的 token 會中止查詢。預期 RED：骨架回傳空清單使斷言失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~EventCardInfoRepositoryTests` 全數通過。
  - RED（修改正式程式碼前）：

    ```text
    == RED 1.1 Repository（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~EventCardInfoRepositoryTests
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.BatchQueries_WithEmptyIds_ReturnEmptyWithoutQuery [41 ms]
      Expected counter.Count to be 2, but found 0 (difference of -2).
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSeatAndCountTicketTypes_IncludesBoth [565 ms]
      Expected ranges to be equal to {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {46e33133-0d59-4aa2-96b9-574cf85264bd},
      MaxPrice = 1200M,
      MinPrice = 700M
      }
      }, but found empty collection.
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.BatchQueries_WhenTokenIsCanceled_Throw [7 ms]
      Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSeveralEvents_ReturnsMinAndMaxPerRequestedEvent [53 ms]
      Expected ranges to contain exactly 2 items in any order, but it misses {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {c216065c-4e39-42d3-aebc-ed34cf7c9d07},
      MaxPrice = 2000.5M,
      MinPrice = 1500M
      },
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {d58585bf-cdfb-403c-85db-d1a1a36ef6b7},
      MaxPrice = 800M,
      MinPrice = 800M
      }
      }
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSoldOutTicketType_IncludesItsPrice [30 ms]
      Expected ranges to be equal to {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {49a7e677-3a1a-4267-98fa-8d3326307e16},
      MaxPrice = 900M,
      MinPrice = 500M
      }
      }, but found empty collection.
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.VenueGetByIdsAsync_WhenSomeIdsMissingOrUnrequested_ReturnsOnlyExistingRequestedVenuesUntracked [7 ms]
      Expected venues to contain a single item, but the collection is empty.
    Failed!  - Failed:     6, Passed:     0, Skipped:     0, Total:     6, Duration: 712 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 1.1 Repository
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~EventCardInfoRepositoryTests
    Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 777 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 0

    == mutation ①min／max 對調
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/TicketTypeRepository.cs --from g.Min(t => t.Price), g.Max(t => t.Price) --to g.Max(t => t.Price), g.Min(t => t.Price) -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~EventCardInfoRepositoryTests
    mutation: g.Min(t => t.Price), g.Max(t => t.Price) -> g.Max(t => t.Price), g.Min(t => t.Price)
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~EventCardInfoRepositoryTests
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSeatAndCountTicketTypes_IncludesBoth [406 ms]
      Expected ranges to be equal to {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {d804bcac-4466-4235-b556-741e14fcce4c},
      MaxPrice = 1200M,
      MinPrice = 700M
      }
      }, but {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {d804bcac-4466-4235-b556-741e14fcce4c},
      MaxPrice = 700.00M,
      MinPrice = 1200.00M
      }
      } differs at index 0.
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSeveralEvents_ReturnsMinAndMaxPerRequestedEvent [80 ms]
      Expected property ranges[0].MinPrice to be 1500M, but found 2000.50M.
      Expected property ranges[0].MaxPrice to be 2000.5M, but found 1500.00M.
    Failed ProjectC.Infrastructure.Tests.Events.EventCardInfoRepositoryTests.GetPriceRangesByEventIdsAsync_WithSoldOutTicketType_IncludesItsPrice [32 ms]
      Expected ranges to be equal to {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {da565c50-29f0-46ce-b20d-9760a5d889a1},
      MaxPrice = 900M,
      MinPrice = 500M
      }
      }, but {
      ProjectC.Domain.Tickets.TicketPriceRange
      {
      EventId = {da565c50-29f0-46ce-b20d-9760a5d889a1},
      MaxPrice = 500.00M,
      MinPrice = 900.00M
      }
      } differs at index 0.
    Failed!  - Failed:     3, Passed:     3, Skipped:     0, Total:     6, Duration: 836 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A（新方法，沿用既有 Repository 寫法）。
- [x] 1.2 `EventDto` 新增三個欄位，`GetEventsHandler` 批次組合，key 改為 v4。預期 RED：骨架固定值使名稱與票價斷言失敗，v4 字面值的測試因常數仍為 v3 而失敗。防禦分支：場館不存在、沒有活動、沒有票種、`CancellationToken` 傳遞。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests`、`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Events` 全數通過。
  - RED（修改正式程式碼前）：

    ```text
    == RED 1.2 Application（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetEventByIdHandlerTests
    Failed ProjectC.Application.Tests.Events.GetEventById.GetEventByIdHandlerTests.HandleAsync_WhenListCacheHits_DoesNotCallAnyRepositoryMethod [33 ms]
      Expected result.Value to be ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {25179485-2d5b-4d48-bafb-89cd56e75dae},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketPrice = <null>,
      MaxTicketsPerOrder = <null>,
      MinTicketPrice = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {d18ccc30-4372-4514-8710-2972732250b8},
      StartAtUtc = <2026-12-26 02:27:42.0111699>,
      Title = "Cached",
      VenueId = {19335212-dbc9-42ec-a733-b6b6a4495c43},
      VenueName = "Cached Venue"
      }, but found <null>.
    Failed ProjectC.Application.Tests.Events.GetEventById.GetEventByIdHandlerTests.HandleAsync_WhenListCacheMisses_QueriesAllOnceAndWritesListCache [5 ms]
      Expected _venueRepository.GetByIdsCallCount to be 1, but found 0 (difference of -1).
    Failed ProjectC.Application.Tests.Events.GetEventById.GetEventByIdHandlerTests.HandleAsync_AfterListCacheInvalidated_ReflectsLatestValue [4 ms]
      Expected after.Value!.IsQueueModeEnabled to be True, but found False.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheMisses_WritesWholeOrderedListToV4KeyWithConfiguredTtl [7 ms]
      Expected setCall.Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenCacheHits_ReturnsCachedListWithoutQueryingDatabase [8 ms]
      Expected all to contain a single item matching (e.Id == 9a597c07-b0e2-4bad-aa5f-6916b5b1e296), but the collection is empty.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_PassesCancellationTokenToCacheAndRepository [5 ms]
      Expected _venueRepository.LastGetByIdsToken to be System.Threading.CancellationToken
      {
      CanBeCanceled = True,
      IsCancellationRequested = False,
      WaitHandle = System.Threading.ManualResetEvent
      {
      Handle = 1108,
      SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
      {
      IsClosed = False,
      IsInvalid = False
      }
      }
      }, but found <null>.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenEventHasNoTicketType_ReturnsNullPrices [8 ms]
      Expected (dto.VenueName, dto.MinTicketPrice, dto.MaxTicketPrice)[0] to be equal to {
      Item1 = "場館甲",
      Item2 = <null>,
      Item3 = <null>
      }, but found {
      Item1 = "",
      Item2 = <null>,
      Item3 = <null>
      }.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenVenueIsMissing_ThrowsAndDoesNotCache [7 ms]
      Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WithVenuesAndTicketTypes_ReturnsVenueNameAndPriceRangePerEvent [29 ms]
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[2].Item2 to be "場館甲" with a length of 3, but "" has a length of 0, differs near "" (index 0).
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[0].Item2 to be "場館甲" with a length of 3, but "" has a length of 0, differs near "" (index 0).
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[0].Item3 to be 1500M, but found <null>.
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[0].Item4 to be 2000M, but found <null>.
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[1].Item2 to be "場館乙" with a length of 3, but "" has a length of 0, differs near "" (index 0).
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[1].Item3 to be 800M, but found <null>.
      Expected field all.Select(e => (e.Title, e.VenueName, e.MinTicketPrice, e.MaxTicketPrice))[1].Item4 to be 800M, but found <null>.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenNoEventsExist_StillWritesEmptyListToCache [3 ms]
      Expected _queryCache.SetCalls[0].Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenCacheMisses_ReturnsWholeOrderedListAndCachesIt [4 ms]
      Expected _queryCache.SetCalls[0].Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase [5 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{5243e327-6ac9-4f74-b9b1-853e82632c88}, {50d47ed9-bd8e-475a-a4c6-00d2591e464b}, {2659e75c-0f0c-4cd3-81a3-dffe41ebe121}}, but found empty collection.
    Failed!  - Failed:    12, Passed:    25, Skipped:     0, Total:    37, Duration: 179 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 1

    == RED 1.2 WebApi（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventCardInfoTests|FullyQualifiedName~QueryCachingComponentTests|FullyQualifiedName~EventsControllerTests
    Failed ProjectC.WebApi.Tests.Events.EventCardInfoTests.GetEvents_WithSeatAndCountTicketTypes_ReturnsVenueNameAndPriceRangeInJson [2 s]
      Expected listItem.GetProperty("venueName").GetString() to be "場館甲" with a length of 3, but "" has a length of 0, differs near "" (index 0).
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenEventListIsCached_NextRequestReturnsNewPriceRange [7 s]
      Expected (EventListCacheKeyExistsAsync(factory)) to be True, but found False.
    Failed ProjectC.WebApi.Tests.Events.EventCardInfoTests.GetEvents_WhenEventHasNoTicketType_WritesNullPriceProperties [462 ms]
      Expected listItem.GetProperty("venueName").GetString() to be "場館乙" with a length of 3, but "" has a length of 0, differs near "" (index 0).
    Failed ProjectC.WebApi.Tests.Events.EventCardInfoTests.GetEvents_WithOneVersusThreeEvents_IssuesSameQueriesPerTable [1 s]
      Expected threeEventCounts to be an empty collection, but found one extraneous item at index 0: [Events, 1]
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_CalledTwice_SecondCallHitsCacheAndDoesNotQueryDatabaseAgain [2 s]
      Expected (GetRedisDatabase(factory).KeyExistsAsync(EventListCacheKeyV4)) to be True, but found False.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.NewVersion_SequenceNeverReadsOrWritesOlderEventListKeys [1 s]
      Expected (redis.KeyExistsAsync(PreviousEventListCacheKeyV3)) to be False because 步驟「GET 未命中」之後 v3 key 不得存在, but found True.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.SetQueueMode_ByOwningOrganizer_InvalidatesEventListCache [2 s]
      Expected (EventListCacheKeyExistsAsync(factory)) to be True, but found False.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenRequestingSecondPage_StoresWholeSortedListInV4 [2 s]
      System.ArgumentNullException : Value cannot be null. (Parameter 'json')
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.SetQueueMode_ByOtherOrganizer_ReturnsNotFoundAndDoesNotInvalidateCache [2 s]
      Expected (EventListCacheKeyExistsAsync(factory)) to be True, but found False.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.SetEventQueueMode_WhenOlderKeysExist_RemovesOnlyV4Key [2 s]
      Expected (redis.KeyExistsAsync(EventListCacheKeyV4)) to be False, but found True.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenOnlyOlderKeysExist_IgnoresThemAndWritesSortedV4 [2 s]
      Expected events to contain only items matching (((e.SalesStartAtUtc == Convert(value(ProjectC.WebApi.Tests.Events.QueryCachingComponentTests+<>c__DisplayClass13_0).salesStartAtUtc, Nullable`1)) AndAlso (e.SalesEndAtUtc == Convert(value(ProjectC.WebApi.Tests.Events.QueryCachingComponentTests+<>c__DisplayClass13_0).salesEndAtUtc, Nullable`1))) AndAlso (e.VenueName == "Test Venue")), but {
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {a9e53621-7cb8-4873-9d96-fa090df90c0b},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketPrice = <null>,
      MaxTicketsPerOrder = <null>,
      MinTicketPrice = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {758419ef-8f51-40c5-838f-b094e4f5808f},
      StartAtUtc = <2027-01-23 02:28:18.5984927>,
      Title = "Concert",
      VenueId = {d2a37b76-e486-4692-846c-15963a1e8fae},
      VenueName = <null>
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {c384862e-d649-4d28-be98-a6578024e878},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketPrice = <null>,
      MaxTicketsPerOrder = <null>,
      MinTicketPrice = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {82dc966a-fd6c-4b1b-bc5c-82cbdeea1af1},
      StartAtUtc = <2027-01-23 02:28:18.5984936>,
      Title = "Concert",
      VenueId = {d2a37b76-e486-4692-846c-15963a1e8fae},
      VenueName = <null>
      }
      } do(es) not match.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenOlderKeysExist_RemovesOnlyV4Key [2 s]
      Expected (redis.KeyExistsAsync(EventListCacheKeyV4)) to be False, but found True.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_OnCacheMiss_WritesV4WithAllPropertiesEvenWhenNull [2 s]
      Expected rawValue not to be <null>.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateEvent_WhenOlderKeysExist_RemovesOnlyV4Key [2 s]
      Expected (redis.KeyExistsAsync(EventListCacheKeyV4)) to be False, but found True.
    Failed!  - Failed:    14, Passed:    89, Skipped:     0, Total:   103, Duration: 36 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：與 1.3 同一次執行。

    ```text
    == GREEN 1.2＋1.3 Application
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   658, Skipped:     0, Total:   658, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 0

    == GREEN 1.2＋1.3 WebApi
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Events
    Passed!  - Failed:     0, Passed:   194, Skipped:     0, Total:   194, Duration: 2 m 34 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0

    == mutation ②場館檢查移除
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from if (orphan is not null) --to if (false) -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests
    mutation: if (orphan is not null) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenVenueIsMissing_ThrowsAndDoesNotCache [30 ms]
      Expected a <System.InvalidOperationException> to be thrown, but found <System.Collections.Generic.KeyNotFoundException>:
      System.Collections.Generic.KeyNotFoundException: The given key 'caeaf66a-fb7a-4fe0-ab5c-a3729bb5cd09' was not present in the dictionary.
      at System.Collections.Generic.Dictionary`2.get_Item(TKey key)
      at ProjectC.Application.Events.GetEvents.GetEventsHandler.<>c__DisplayClass10_0.<GetAllOrderedAsync>b__3(Event e) in /src/src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs:line 72
      at System.Linq.Enumerable.IteratorSelectIterator`2.Fill(Iterator`1 source, Span`1 results, Func`2 func)
      at System.Linq.Enumerable.IteratorSelectIterator`2.ToList()
      at ProjectC.Application.Events.GetEvents.GetEventsHandler.GetAllOrderedAsync(CancellationToken cancellationToken) in /src/src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs:line 68
      at FluentAssertions.Specialized.AsyncFunctionAssertions`2.InvokeWithInterceptionAsync(Func`1 action).
    Failed!  - Failed:     1, Passed:    27, Skipped:     0, Total:    28, Duration: 196 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0

    == mutation ③key 改回 v3
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from events:list:v4 --to events:list:v3 -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests
    mutation: events:list:v4 -> events:list:v3
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheMisses_WritesWholeOrderedListToV4KeyWithConfiguredTtl [18 ms]
      Expected setCall.Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenCacheHits_ReturnsCachedListWithoutQueryingDatabase [11 ms]
      Expected all to contain a single item matching (e.Id == 38b09072-f3ec-4f21-91d1-5a731585f305), but the collection is empty.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenNoEventsExist_StillWritesEmptyListToCache [3 ms]
      Expected _queryCache.SetCalls[0].Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.GetAllOrderedAsync_WhenCacheMisses_ReturnsWholeOrderedListAndCachesIt [5 ms]
      Expected _queryCache.SetCalls[0].Key to be a match with the expectation, but it differs at index 25:
      ↓ (actual)
      "…nts:list:v3"
      "…nts:list:v4"
      ↑ (expected)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase [7 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{9a8136b2-c025-4cd2-a316-244e2567e2a0}, {278074ec-1fc8-4c11-8932-361e7f1ee547}, {fa67ddaf-69d8-4a32-9f63-3c4476f856f7}}, but found empty collection.
    Failed!  - Failed:     5, Passed:    23, Skipped:     0, Total:    28, Duration: 198 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：查詢場館與票價各自抽成私有方法 `GetVenueNamesAsync`、`GetPriceRangesAsync`；重跑結果即上方 GREEN 與 3.1 的全套。
- [x] 1.3 `CreateTicketTypeHandler` 於提交後清除活動列表快取。預期 RED：清除紀錄只有票種 key。GREEN：同 1.2 的命令，另加 `docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~QueryCache`。還原驗證：還原 `CreateTicketTypeHandler.cs` 後 QC-EVT-INV-003 的測試失敗。1.1 與 1.2 的 DTO、介面變更還原後無法編譯，改用 `verify-test-evidence.sh mutate`：min／max 對調、場館檢查移除、key 改回 v3、清除列表快取移到提交之前（真的搬移該行，不是刪除），各自須使測試失敗；每次還原後 `touch` 該檔，避免沿用改壞的組件。順序測試記錄清除回呼第一次讀到的結果，不得被後續回呼覆蓋。
  - RED（修改正式程式碼前）：

    ```text
    == RED 1.3 Application（在修改 CreateTicketTypeHandler 之前執行；1.2 已完成）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Failed ProjectC.Application.Tests.Tickets.CreateTicketType.CreateTicketTypeHandlerTests.HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache(requiresSeat: True, availableQuantity: null) [158 ms]
      Expected _queryCache.RemoveCalls to contain exactly 2 items in any order, but it misses {"query-cache:events:list:v4"}
    Failed ProjectC.Application.Tests.Tickets.CreateTicketType.CreateTicketTypeHandlerTests.HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache(requiresSeat: False, availableQuantity: 10) [12 ms]
      Expected _queryCache.RemoveCalls to contain exactly 2 items in any order, but it misses {"query-cache:events:list:v4"}
    Failed!  - Failed:     2, Passed:   656, Skipped:     0, Total:   658, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 1

    == RED 1.3 WebApi（在修改 CreateTicketTypeHandler 之前執行；1.2 已完成）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Events
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenEventListIsCached_NextRequestReturnsNewPriceRange [7 s]
      Expected (GetPriceRangeAsync()) to be equal to {
      Item1 = 500M,
      Item2 = 500M
      }, but found {
      Item1 = <null>,
      Item2 = <null>
      }.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenOlderKeysExist_RemovesOnlyV4Key [2 s]
      Expected (redis.KeyExistsAsync(EventListCacheKeyV4)) to be False, but found True.
    Failed!  - Failed:     2, Passed:   192, Skipped:     0, Total:   194, Duration: 2 m 32 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1

    == RED 1.3 Infrastructure（在修改 CreateTicketTypeHandler 之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~QueryCache
    Failed ProjectC.Infrastructure.Tests.Tickets.QueryCacheTicketTypeInvalidationOrderingTests.CreateTicketTypeHandler_AfterCommit_InvalidatesEventListCache_AndCommitPrecedesInvalidation [22 ms]
      Expected a value because 建立票種必須清除活動列表快取.
    Failed!  - Failed:     1, Passed:    33, Skipped:     0, Total:    34, Duration: 32 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：Application 與 WebApi 見 1.2 的 GREEN（同一次執行）。

    ```text
    == GREEN 1.3 Infrastructure
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~QueryCache
    Passed!  - Failed:     0, Passed:    34, Skipped:     0, Total:    34, Duration: 32 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 0
    ```
  - 還原驗證與 mutation：mutation ①見 1.1，②③見 1.2。

    ```text
    == 還原驗證 1.3 Application
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateTicketTypeHandlerTests
    $ git stash push -u -- src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs
    Saved working directory and index state WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ git stash list
    stash@{0}: WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateTicketTypeHandlerTests
    Failed ProjectC.Application.Tests.Tickets.CreateTicketType.CreateTicketTypeHandlerTests.HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache(requiresSeat: True, availableQuantity: null) [81 ms]
      Expected _queryCache.RemoveCalls to contain exactly 2 items in any order, but it misses {"query-cache:events:list:v4"}
    Failed ProjectC.Application.Tests.Tickets.CreateTicketType.CreateTicketTypeHandlerTests.HandleAsync_WhenCreated_RemovesTicketTypeAndEventListCache(requiresSeat: False, availableQuantity: 10) [6 ms]
      Expected _queryCache.RemoveCalls to contain exactly 2 items in any order, but it misses {"query-cache:events:list:v4"}
    Failed!  - Failed:     2, Passed:    16, Skipped:     0, Total:    18, Duration: 129 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (3086fdd6a7bd75fdb330a3113ec29d608f4eabfa)
    exit 0

    == 還原驗證 1.3 WebApi
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~QueryCachingComponentTests.CreateTicketType
    $ git stash push -u -- src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs
    Saved working directory and index state WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ git stash list
    stash@{0}: WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~QueryCachingComponentTests.CreateTicketType
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenEventListIsCached_NextRequestReturnsNewPriceRange [6 s]
      Expected (GetPriceRangeAsync()) to be equal to {
      Item1 = 500M,
      Item2 = 500M
      }, but found {
      Item1 = <null>,
      Item2 = <null>
      }.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.CreateTicketType_WhenOlderKeysExist_RemovesOnlyV4Key [2 s]
      Expected (redis.KeyExistsAsync(EventListCacheKeyV4)) to be False, but found True.
    Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2, Duration: 8 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (b8839b32959efc56e8cf6098052db1043a5f5215)
    exit 0

    == mutation ④清除列表快取搬到提交之前
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs --from         await transaction.CommitAsync(cancellationToken);

            await _queryCache.RemoveAsync(GetTicketTypesHandler.BuildCacheKey(eventId), cancellationToken);
            // 活動列表快取含票價區間
            await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, cancellationToken); --to         await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            await _queryCache.RemoveAsync(GetTicketTypesHandler.BuildCacheKey(eventId), cancellationToken); -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~QueryCacheTicketTypeInvalidationOrderingTests
    mutation:         await transaction.CommitAsync(cancellationToken);

            await _queryCache.RemoveAsync(GetTicketTypesHandler.BuildCacheKey(eventId), cancellationToken);
            // 活動列表快取含票價區間
            await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, cancellationToken); ->         await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            await _queryCache.RemoveAsync(GetTicketTypesHandler.BuildCacheKey(eventId), cancellationToken);
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~QueryCacheTicketTypeInvalidationOrderingTests
    Failed ProjectC.Infrastructure.Tests.Tickets.QueryCacheTicketTypeInvalidationOrderingTests.CreateTicketTypeHandler_AfterCommit_InvalidatesEventListCache_AndCommitPrecedesInvalidation [602 ms]
      Expected isCommittedAtFirstInvalidation to be True because commit 必須先於 invalidation 發生, but found False.
    Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A（只多一行清除）。

## 2. 前端

- [x] 2.1 `EventSummary` 新增三個欄位；`EventListPage.vue` 顯示海報、場館、票價。票價以 `== null` 判斷（舊版 api 的回應沒有該欄位，值為 undefined），金額重用 `formatCurrency`；海報失敗紀錄在新資料寫入時才清空，測試涵蓋「重新載入但回應尚未回來」時不會又出現破圖。預期 RED：頁面沒有場館、票價與圖片。GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts` 全數通過，再跑 vitest 全套。還原驗證：還原 `EventListPage.vue` 後 BW-CARD 測試失敗。
  - RED（修改正式程式碼前）：

    ```text
    == RED 2.1（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-001] mount_WhenPricesDiffer_ShowsVenueAndPriceRange
      Error: Unable to get .event-card .venue within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-002] mount_WhenPricesAreEqual_ShowsSinglePrice
      Error: Unable to get .event-card .price within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-003] mount_WhenPricesArenull_ShowsPriceNotAnnounced
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-003] mount_WhenPricesAreundefined_ShowsPriceNotAnnounced
      Error: Unable to get .event-card .price within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-004] mount_WithAndWithoutPoster_ShowsDecorativeImageOnlyWhenSet
      AssertionError: expected 'H2' to be 'IMG' // Object.is equality
      Expected: "IMG"
      Received: "H2"
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload
      Error: Unable to get img[src="https://img.example.com/a.jpg"] within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-006] mount_WithLongNames_KeepsFullTextAndAllowsWrapping
      Error: Unable to get .event-card .venue within: <div data-v-88480363="" class="event-list-page">
    Test Files  1 failed (1)
    Tests  7 failed | 17 passed (24)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 2.1
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    Test Files  1 passed (1)
    Tests  24 passed (24)
    exit 0
    ```
  - 還原驗證：

    ```text
    == 還原驗證 2.1
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventListPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/EventListPage.vue
    Saved working directory and index state WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ git stash list
    stash@{0}: WIP on feature/event-card-info: 21f786a 合併：order-info-display（訂單列表與明細顯示金額、時間與付款入口）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-001] mount_WhenPricesDiffer_ShowsVenueAndPriceRange
      Error: Unable to get .event-card .venue within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-002] mount_WhenPricesAreEqual_ShowsSinglePrice
      Error: Unable to get .event-card .price within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-003] mount_WhenPricesArenull_ShowsPriceNotAnnounced
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-003] mount_WhenPricesAreundefined_ShowsPriceNotAnnounced
      Error: Unable to get .event-card .price within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-004] mount_WithAndWithoutPoster_ShowsDecorativeImageOnlyWhenSet
      AssertionError: expected 'H2' to be 'IMG' // Object.is equality
      Expected: "IMG"
      Received: "H2"
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload
      Error: Unable to get img[src="https://img.example.com/a.jpg"] within: <div data-v-88480363="" class="event-list-page">
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-006] mount_WithLongNames_KeepsFullTextAndAllowsWrapping
      Error: Unable to get .event-card .venue within: <div data-v-88480363="" class="event-list-page">
    Test Files  1 failed (1)
    Tests  7 failed | 17 passed (24)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (b903a7b3c67f4cb76dbd48eac4b2167125bdabc2)
    exit 0

    == mutation ⑤失敗後不移除海報
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventListPage.vue --from event.posterUrl && !failedPosterEventIds.has(event.id) --to event.posterUrl -- docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    mutation: event.posterUrl && !failedPosterEventIds.has(event.id) -> event.posterUrl
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload
      AssertionError: expected [ …(2) ] to deeply equal [ 'https://img.example.com/b.jpg' ]
      - Expected
      + Received
      +   "https://img.example.com/a.jpg",
    Test Files  1 failed (1)
    Tests  1 failed | 23 passed (24)
    結果：測試如預期失敗
    exit 0

    == mutation ⑥新資料寫入時不清空失敗紀錄
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventListPage.vue --from     failedPosterEventIds.value = new Set() --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    mutation:     failedPosterEventIds.value = new Set() ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload
      AssertionError: expected [ 'https://img.example.com/b.jpg' ] to deeply equal [ …(2) ]
      - Expected
      + Received
      -   "https://img.example.com/a.jpg",
    Test Files  1 failed (1)
    Tests  1 failed | 23 passed (24)
    結果：測試如預期失敗
    exit 0

    == mutation ⑦送出請求時就清空失敗紀錄
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventListPage.vue --from   errorMessage.value = '' --to   errorMessage.value = ''; failedPosterEventIds.value = new Set() -- docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    mutation:   errorMessage.value = '' ->   errorMessage.value = ''; failedPosterEventIds.value = new Set()
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）卡片資訊 > [BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload
      AssertionError: expected [ …(2) ] to deeply equal [ 'https://img.example.com/b.jpg' ]
      - Expected
      + Received
      +   "https://img.example.com/a.jpg",
    Test Files  1 failed (1)
    Tests  1 failed | 23 passed (24)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 3. 驗證

- [x] 3.1 全套檢查：後端全套測試、前端 vitest 全套、`docker compose exec -T web npm run test:bundle`、`vue-tsc -b --noEmit`、lint、`openspec validate`。TDD：N/A（只執行檢查）。
  - 結果：

    ```text
    == 前端全套檢查
    $ docker compose exec -T web npx vitest run
     Test Files  62 passed (62)
          Tests  1135 passed (1135)
    exit 0
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0
    $ docker compose exec -T web npm run lint
    exit 0
    $ openspec validate --specs
    Totals: 39 passed, 0 failed (39 items)
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    == test:bundle
    $ docker compose exec -T web npm run test:bundle
    Test Files  1 passed (1)
    Tests  25 passed (25)
    exit 0
    == 後端全套
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 113 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   658, Skipped:     0, Total:   658, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   319, Skipped:     0, Total:   319, Duration: 1 m 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1009, Skipped:     0, Total:  1009, Duration: 3 m 40 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
    `openspec validate event-card-info`：`Change 'event-card-info' is valid`（只有 query-caching 既有的 Requirement 過長警告）。
- [x] 3.2 真實瀏覽器驗證：TDD N/A（操作驗證）。先重啟 api 確認載入最後版本，再對 compose 的 `web` 開發伺服器執行，以頁內 375×667 iframe 開啟活動列表，將一張卡片的活動名稱與場館名稱換成 40 字。量測腳本的通過條件：⓪活動名稱、場館、票價、販售狀態四個 selector 在該卡片各恰好選到 1 個元素，且寬高都大於 0；①頁面 `scrollWidth <= clientWidth`；②該卡片的活動名稱、場館、票價、販售狀態都在視窗寬度內，且元素本身沒有裁切（`scrollWidth <= clientWidth`、`scrollHeight <= clientHeight`）；③活動名稱與場館名稱兩者的高度都大於一行。對照組須回報失敗：將名稱改為不換行。另外在桌面寬度以頁面文字與開發 DB 核對場館與票價，並以同站圖片與不存在的圖片各驗證一次海報顯示與載入失敗。量測腳本存於本 change 的 `verification/`。
  - 結果：量測腳本為 `verification/measure-mobile-layout.js`（2026-12-24，開發伺服器，iframe 375 寬、扣捲軸後 360）。
    - 40 字中文與 40 字無空白英文：皆 PASS。
    - 對照組（須失敗）：活動名稱不換行 → FAIL（頁面捲動寬度 555>360）；場館不換行 → FAIL（381>360）；移除場館元素 → FAIL（數量 0≠1）。
    - 桌面：12 場活動的場館與票價逐筆與開發 DB 一致，含 `NT$0.01` 與沒有票種的「票價尚未公布」。
    - 海報：暫時把兩場活動的 `PosterUrl` 改為同站圖片與不存在的圖片；前者顯示 307.3×172.9（16:9），後者圖片已移除、其餘資訊照常。驗證後兩筆已改回 NULL 並清除列表快取。
- [x] 3.3 hardener 最終檢查：程式碼全部完成後套用檢查清單並記錄結果。
  - 結果：已對照 `.claude/skills/hardener/SKILL.md`，沒有需要補的分支，未修改程式碼：
    - 輸入驗證：沒有新增外部輸入；分頁參數沿用既有驗證，建立票種沿用既有 Validator。
    - Repository：空 Id 清單直接回空清單不查 DB；查無資料回空集合；`CancellationToken` 往下傳且有測試；查詢為 LINQ 參數化、不追蹤，場館與票種各一次批次查詢，無 N+1。
    - Handler：場館不存在屬資料不一致（有外鍵），拋例外交給全域處理且不寫入快取；沒有活動不查詢；沒有票種回 null。
    - 並發與例外邊界：唯讀查詢不需鎖；建立票種在提交後才清除列表快取，快取失敗由 `IQueryCache` 既有的 fail-open 處理。
    - 日誌：沒有新增，無個資。

## 4. 文件

- [x] 4.1 更新 `docs/api-conventions.md` 的快取 key 版本；後續待辦（詳情頁顯示場館、正式環境外站海報，後者註明放寬內容安全政策前須評估買家 IP 外流）附加到 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`，不改寫既有項目；該檔中由本 change 解決的 `QC-EVT-VER-004` 標題與回滾段落待辦標為完成。TDD：N/A（純文件）。驗證：`bash scripts/check-doc-paths.sh` 通過，`src`、`docs` 沒有把 v3 當成現行 key 的敘述。
- [x] 4.2 歸檔後核對：主 spec 沒有把 v3 當成現行 key，也沒有引用已移除的「活動列表快取 key 隨回應形狀版本化」。TDD：N/A（純文件）。此項於歸檔步驟執行，結果記在合併說明。
