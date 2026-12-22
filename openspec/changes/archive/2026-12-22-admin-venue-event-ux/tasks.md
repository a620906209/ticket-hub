# Tasks

> 後端命令：`docker compose exec -T api dotnet test <專案> --filter "..."`；前端：`docker compose exec -T web npm run test -- <檔案>`。
> 除標示 N/A 者，每個 task 依序執行：先寫列出的測試 → 確認因目標行為不符而失敗（RED）→ 最小實作 → 同命令全部通過（GREEN）→ 有重構則重跑。
> 完成紀錄依 CLAUDE.md「證據貼原文」填寫；測試名稱含對應的 Scenario 編號。後端查詢與座位相關邏輯另填還原驗證，以 `bash scripts/verify-test-evidence.sh` 執行。
> 1.x～2.x 為第一階段，3.x～4.x 為第二階段。

## 1. 後端：場館列表統計

- [x] 1.1 `IVenueRepository.GetOverviewsAsync`。
  - 測試：新增 `tests/ProjectC.Infrastructure.Tests/Venues/VenueRepositoryOverviewTests.cs`（Testcontainers），涵蓋 EVT-VENUE-QUERY-010（兩個主辦方、含已結束活動）、011（兩張座位圖加兩筆活動，不重複計算）、012（空場館為 0），以及取消的 Token 會拋出 `OperationCanceledException`。
  - 預期 RED：方法先回空集合，斷言筆數與數值失敗。
  - 實作：Domain 新增 `VenueOverview` 與介面方法；`VenueRepository` 以 no-tracking 投影與關聯子查詢實作。
  - GREEN：`tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~VenueRepositoryOverviewTests"` 全部通過。
  - RED 紀錄：（修改正式查詢前；`GetOverviewsAsync` 為回傳空集合的空殼。目標行為失敗原因：查詢沒有回傳任何場館、也不觀察取消）
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~VenueRepositoryOverviewTests"
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenTwoOrganizersUseSameVenue_CountsOnlyGivenOrganizersEventsIncludingEnded [324 ms]
       Expected return overviews to contain a single item matching (o.Id == 3e0927ac-b131-4fce-857f-2ea8f07d5bf8), but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenCancellationRequested_ThrowsOperationCanceledException [10 ms]
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenVenueHasTwoSeatMapsAndEvents_SumsSeatsWithoutMultiplyingByEvents [66 ms]
       Expected return overviews to contain a single item matching (o.Id == 79dd2af9-a1f6-41ab-9045-253bf6313614), but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenVenueHasNoSeatMapOrEvent_ReturnsZeroCounts [10 ms]
       Expected return overviews to contain a single item matching (o.Id == 634d7e22-8fa5-4852-8ea1-849ef5a98412), but the collection is empty.
    Failed!  - Failed:     4, Passed:     0, Skipped:     0, Total:     4, Duration: 414 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~VenueRepositoryOverviewTests"
    Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 621 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（移除 organizer 條件；改為 JOIN 計數，各一次）：（移除建置與堆疊行；`F` 為 `src/ProjectC.Infrastructure/Persistence/Repositories/VenueRepository.cs`，`T` 為 GREEN 的同一命令）
    移除 organizer 條件：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file F --from ' && e.OrganizerId == organizerId),' --to '),' -- T
    [xUnit.net 00:00:03.26]     ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenTwoOrganizersUseSameVenue_CountsOnlyGivenOrganizersEventsIncludingEnded [FAIL]
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenTwoOrganizersUseSameVenue_CountsOnlyGivenOrganizersEventsIncludingEnded [525 ms]
      Error Message:
       Expected overview.EventCount to be 2, but found 5.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 567 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit=0
    ```
    改為 JOIN 計數（座位列再展開該場館的活動）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file F --from '.SelectMany(m => m.Seats).Count()))' --to '.SelectMany(m => m.Seats).SelectMany(s => _dbContext.Events.Where(e => e.VenueId == v.Id).DefaultIfEmpty()).Count()))' -- T
    [xUnit.net 00:00:03.30]     ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenVenueHasTwoSeatMapsAndEvents_SumsSeatsWithoutMultiplyingByEvents [FAIL]
      Failed ProjectC.Infrastructure.Tests.Venues.VenueRepositoryOverviewTests.GetOverviewsAsync_WhenVenueHasTwoSeatMapsAndEvents_SumsSeatsWithoutMultiplyingByEvents [41 ms]
      Error Message:
       Expected overview.SeatCount to be 150, but found 300 (difference of 150).
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 594 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit=0
    ```
    每次 mutation 後對 F 執行 `touch`（腳本以 `cp -p` 還原會保留舊時間戳，避免增量建置沿用 mutation 產物），再以 `sha1sum` 確認內容與 mutation 前相同（`1fa2406edc8c145e2e55acbf567edfc2c23332d0`），重跑 T：
    ```
    Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 543 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
  - 查詢時間紀錄（在 Testcontainers 資料庫以 10 個場館、各 5 萬席一次性量測，只記錄、不設門檻，量測程式不留在測試集）：（一次性測試，以參數化 SQL `generate_series` 灌入 10 個場館、各 1 張座位圖 5 萬席，沒有活動列，`ANALYZE` 後同一個 context 連查 4 次；量完已刪除量測檔）
    ```
    TIMING run 1: 223 ms, venues=10, seats=500000
    TIMING run 2: 32 ms, venues=10, seats=500000
    TIMING run 3: 30 ms, venues=10, seats=500000
    TIMING run 4: 31 ms, venues=10, seats=500000
    ```
    第 1 次含 EF 查詢編譯與首次連線。

- [x] 1.2 `GetVenuesHandler`、`VenueSummaryDto`、`AdminVenuesController`。
  - 測試：更新 `GetVenuesHandlerTests`（傳入 organizerId 與 Token、帶出兩個統計欄位、EVT-VENUE-QUERY-001／002 排序不變）；更新 `AdminVenuesControllerTests`（HTTP 回應含 `eventCount`、`seatCount`；切換到不同主辦方得到各自的活動數；`organizer_id` Claim 無效回 403，屬既有 Policy 行為的回歸測試，修改前即通過，不列入 RED）；確認 `EventManagementAuthorizationMatrixTests` 持續通過。
  - 預期 RED：Handler 結果與 HTTP 回應沒有統計欄位。
  - 實作：Handler 收 `organizerId`；DTO 加欄位；Controller 以 `TryGetOrganizerId` 取得組織 Id 並保留防禦性 `Forbid()`；更新 `FakeVenueRepository`，移除不再使用的 `GetAllAsync`。
  - GREEN：Application 以 `GetVenuesHandlerTests`、WebApi 以 `AdminVenuesControllerTests|EventManagementAuthorizationMatrixTests` 篩選執行，全部通過。
  - EVT-VENUE-QUERY-003～009 語意未變，由既有測試覆蓋。
  - RED 紀錄：（兩段。目標行為失敗原因：回應沒有統計欄位／Handler 結果沒有統計值）
    WebApi，修改任何正式程式碼（本 task 範圍）之前：
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~AdminVenuesControllerTests|FullyQualifiedName~EventManagementAuthorizationMatrixTests"
      Failed ProjectC.WebApi.Tests.Admin.AdminVenuesControllerTests.GetVenues_WithSeatMapAndEvents_ReturnsSeatCountAndOwnEventCountPerOrganizer [808 ms]
      Error Message:
       Expected firstStats.EventCount to be 2, but found <null>.
    Failed!  - Failed:     1, Passed:    51, Skipped:     0, Total:    52, Duration: 16 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    `GetVenues_WithEmptyOrganizerIdClaim_Returns403` 為既有 Policy 的回歸測試，修改前即通過，不列入 RED。
    Application：為了能編譯先放空殼（DTO 加欄位、Handler 收 `organizerId` 但仍呼叫 `GetAllAsync` 並填 0、`FakeVenueRepository` 加 `GetOverviewsAsync`）：
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetVenuesHandlerTests"
      Failed ProjectC.Application.Tests.Venues.GetVenues.GetVenuesHandlerTests.HandleAsync_WithStatistics_PassesOrganizerAndTokenAndReturnsCounts [28 ms]
      Error Message:
       Expected result to be equal to {
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 90 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    上面的訊息當時被輸出過濾截掉後續行。完整訊息為 GREEN 後把對應欄位改回 0 重現的輸出（不是當時那一次執行）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/GetVenues/GetVenuesHandler.cs --from 'v.EventCount, v.SeatCount))' --to '0, 0))' -- <同上命令>
      Error Message:
       Expected result to be equal to {
        ProjectC.Application.Venues.GetVenues.VenueSummaryDto
        {
            EventCount = 2,
            Id = {b52b8b75-5814-470d-b4ea-0047a6fe2049},
            Name = "A Venue",
            SeatCount = 150
        }
    }, but {
        ProjectC.Application.Venues.GetVenues.VenueSummaryDto
        {
            EventCount = 0,
            Id = {b52b8b75-5814-470d-b4ea-0047a6fe2049},
            Name = "A Venue",
            SeatCount = 0
        }
    } differs at index 0.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 82 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetVenuesHandlerTests"
    Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 55 ms - ProjectC.Application.Tests.dll (net10.0)
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~AdminVenuesControllerTests|FullyQualifiedName~EventManagementAuthorizationMatrixTests"
    Passed!  - Failed:     0, Passed:    52, Skipped:     0, Total:    52, Duration: 17 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（organizerId 改傳固定值）：（Handler 與 Controller 兩處各改一次；每次還原後 `touch`，`sha1sum` 與 mutation 前相同）
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/GetVenues/GetVenuesHandler.cs --from 'GetOverviewsAsync(organizerId,' --to 'GetOverviewsAsync(Guid.Empty,' -- <Application 命令>
      Failed ProjectC.Application.Tests.Venues.GetVenues.GetVenuesHandlerTests.HandleAsync_WithStatistics_PassesOrganizerAndTokenAndReturnsCounts [29 ms]
      Error Message:
       Expected _venueRepository.RequestedOrganizerId to be {aa5fcd87-a500-49ec-b787-68ba3a507711}, but found {00000000-0000-0000-0000-000000000000}.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 83 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗

    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/AdminVenuesController.cs --from '_getVenuesHandler.HandleAsync(organizerId,' --to '_getVenuesHandler.HandleAsync(Guid.Empty,' -- <WebApi 命令>
      Failed ProjectC.WebApi.Tests.Admin.AdminVenuesControllerTests.GetVenues_WithSeatMapAndEvents_ReturnsSeatCountAndOwnEventCountPerOrganizer [802 ms]
      Error Message:
       Expected firstStats.EventCount to be 2, but found 0 (difference of -2).
    Failed!  - Failed:     1, Passed:    51, Skipped:     0, Total:    52, Duration: 17 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    還原後重跑：
    ```
    Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 65 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    52, Skipped:     0, Total:    52, Duration: 16 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

- [x] 1.3 在手寫型別 `web/src/types/apiResponses.ts` 的 `VenueSummary` 加上 `eventCount`、`seatCount`，並更新測試資料。回應型別不由 OpenAPI 產生，不需執行 `generate:api-types`。TDD：N/A（只有型別宣告），由 `npm run build` 的型別檢查驗證。
  - 完成紀錄：TDD N/A（只有型別宣告與測試資料）。`VenueSummary` 加上 `eventCount`、`seatCount`；`EventCreatePage.test.ts`、`EventListPage.test.ts`、`VenueListPage.test.ts` 的 `getVenues` mock 補上兩欄。
    ```
    $ docker compose exec -T web npm run build   （修改型別後、測試資料尚未全部補齊時）
    src/pages/admin/EventListPage.test.ts(233,51): error TS2345: Argument of type 'Promise<{ id: string; name: string; }[]>' is not assignable to parameter of type 'Promise<VenueSummary[]>'.
    $ docker compose exec -T web npm run build   （補齊後）
    ✓ built in 2.13s
    $ docker compose exec -T web npm run test -- src/pages/admin
     Test Files  10 passed (10)
          Tests  113 passed (113)
    ```

## 2. 前端第一階段：列表與視覺

- [x] 2.1 時間格式化函式。
  - 測試：新增 `web/src/utils/compactDateTime.test.ts`，涵蓋 AWU-EVENT-TIME-001／002、只有一端跨年、單一時間、`null`；時間以本地時間建構，不依賴執行環境時區。
  - 預期 RED：函式空殼回空字串，斷言失敗。
  - 實作：`compactDateTime.ts`，目前時間由參數傳入。
  - RED 紀錄：（暫時換回空殼重跑以取得含摘要行的完整輸出，之後以 cmp 確認實作檔已還原）
    ```
    $ docker compose exec -T web npm run test -- src/utils/compactDateTime.test.ts
         × [AWU-EVENT-TIME-001] formatSalesPeriodDisplay_WhenBothInCurrentYear_OmitsYearAndTitleHasFullDateTime 11ms
         × [AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenPeriodCrossesYear_ShowsYearOnBothEnds 1ms
         × [AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenOnlyStartIsOtherYear_ShowsYearOnBothEnds 0ms
         × [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenCurrentYear_PadsAndOmitsYearAndTitleHasSeconds 1ms
         × [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenOtherYear_ShowsYear 1ms
         × [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenNull_ShowsDashWithoutTitle 1ms
         × [AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenBothNull_ShowsUnsetWording 0ms
         × [AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenOneEndNullAndOtherIsOtherYear_ShowsYearOnSetEnd 0ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-001] formatSalesPeriodDisplay_WhenBothInCurrentYear_OmitsYearAndTitleHasFullDateTime
    AssertionError: expected { text: '', title: '' } to deeply equal { …(2) }
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenPeriodCrossesYear_ShowsYearOnBothEnds
    AssertionError: expected '' to be '2026/12/30 10:00 – 2027/01/02 10:00' // Object.is equality
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenOnlyStartIsOtherYear_ShowsYearOnBothEnds
    AssertionError: expected '' to be '2025/12/30 10:00 – 2026/01/02 10:00' // Object.is equality
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenCurrentYear_PadsAndOmitsYearAndTitleHasSeconds
    AssertionError: expected { text: '', title: '' } to deeply equal { text: '01/05 09:07', …(1) }
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenOtherYear_ShowsYear
    AssertionError: expected '' to be '2027/01/05 09:07' // Object.is equality
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenNull_ShowsDashWithoutTitle
    AssertionError: expected { text: '', title: '' } to deeply equal { text: '—', title: '' }
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenBothNull_ShowsUnsetWording
    AssertionError: expected '' to be '未設定 – 未設定（活動開始時停售）' // Object.is equality
     FAIL  src/utils/compactDateTime.test.ts > compactDateTime > [AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenOneEndNullAndOtherIsOtherYear_ShowsYearOnSetEnd
    AssertionError: expected { text: '', title: '' } to deeply equal { Object (text, title) }
     Test Files  1 failed (1)
          Tests  8 failed (8)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/utils/compactDateTime.test.ts
     ✓ src/utils/compactDateTime.test.ts (8 tests) 5ms
     Test Files  1 passed (1)
          Tests  8 passed (8)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 2.2 `SalesStatusTag` 深色外觀。
  - 測試：新增 `web/src/components/SalesStatusTag.test.ts`，涵蓋 AWU-EVENT-STATUS-001 的三種外觀與 003（未傳 prop 時已停售維持 light）；並在買家端 `EventListPage`、`EventDetailPage` 的既有測試檔各加一個已停售案例，斷言為 light。買家頁案例為回歸測試，修改前即通過，不列入 RED。
  - 預期 RED：傳入 prop 後已停售仍為 light。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/components/SalesStatusTag.test.ts src/pages/buyer/EventListPage.test.ts src/pages/buyer/EventDetailPage.test.ts
         × [AWU-EVENT-STATUS-001] render_WhenClosedWithDarkClosed_ShowsExpectedAppearance 6ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/components/SalesStatusTag.test.ts > SalesStatusTag > [AWU-EVENT-STATUS-001] render_WhenClosedWithDarkClosed_ShowsExpectedAppearance
    AssertionError: expected [ 'el-tag', 'el-tag--info', …(1) ] to include 'el-tag--dark'
     Test Files  1 failed | 2 passed (3)
          Tests  1 failed | 189 passed (190)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/components/SalesStatusTag.test.ts src/pages/buyer/EventListPage.test.ts src/pages/buyer/EventDetailPage.test.ts
     ✓ src/components/SalesStatusTag.test.ts (4 tests) 37ms
     ✓ src/pages/buyer/EventListPage.test.ts (17 tests) 1400ms
     ✓ src/pages/buyer/EventDetailPage.test.ts (169 tests) 5270ms
     Test Files  3 passed (3)
          Tests  190 passed (190)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 2.3 座位銷售進度元件 `web/src/components/SeatSalesProgress.vue`。
  - 測試：`SeatSalesProgress.test.ts` 涵蓋 AWU-EVENT-PROGRESS-001～004（含 49.9／50／89.9／90% 邊界、保留為 0 時不顯示、`aria-label` 與數值）。
  - 預期 RED：元件空殼沒有文字與進度條。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/components/SeatSalesProgress.test.ts
         × [AWU-EVENT-PROGRESS-001] render_WithHeldSeats_ShowsSoldTotalHeldAndAccessibleValue 14ms
         × [AWU-EVENT-PROGRESS-002] render_WhenSold499OfThousand_UsesTierColor 8ms
         × [AWU-EVENT-PROGRESS-002] render_WhenSold500OfThousand_UsesTierColor 2ms
         × [AWU-EVENT-PROGRESS-002] render_WhenSold899OfThousand_UsesTierColor 2ms
         × [AWU-EVENT-PROGRESS-002] render_WhenSold900OfThousand_UsesTierColor 2ms
         × [AWU-EVENT-PROGRESS-003] render_WhenNoSeats_ShowsEmptyWordingWithoutBar 2ms
         × [AWU-EVENT-PROGRESS-004] render_WhenOneSeatLeft_FloorsPercentAndOmitsHeld 2ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 7 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-001] render_WithHeldSeats_ShowsSoldTotalHeldAndAccessibleValue
    AssertionError: expected '' to contain '座位 已售 120 / 500（24%）'
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-002] render_WhenSold499OfThousand_UsesTierColor
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-002] render_WhenSold500OfThousand_UsesTierColor
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-002] render_WhenSold899OfThousand_UsesTierColor
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-002] render_WhenSold900OfThousand_UsesTierColor
    Error: Cannot call attributes on an empty DOMWrapper.
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-003] render_WhenNoSeats_ShowsEmptyWordingWithoutBar
    AssertionError: expected '' to be '尚無座位資料' // Object.is equality
     FAIL  src/components/SeatSalesProgress.test.ts > SeatSalesProgress > [AWU-EVENT-PROGRESS-004] render_WhenOneSeatLeft_FloorsPercentAndOmitsHeld
    AssertionError: expected '' to contain '座位 已售 999 / 1000（99%）'
     Test Files  1 failed (1)
          Tests  7 failed (7)
    ```
    （Vitest 將訊息相同的失敗合併列出，四個 PROGRESS-002 案例共用同一則 Error。）
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/components/SeatSalesProgress.test.ts
     ✓ src/components/SeatSalesProgress.test.ts (7 tests) 54ms
     Test Files  1 passed (1)
          Tests  7 passed (7)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 2.4 活動列表套用 2.1～2.3 與空狀態。
  - 測試：更新 `EventListPage.test.ts`，涵蓋 AWU-EVENT-SALES-008（一行與未設定文案）、AWU-EVENT-TIME-003（逐欄斷言文字與 `title`，建立時間為 null 顯示「—」）、AWU-EVENT-STATUS-001／002（以固定的載入時間判定，之後時間經過不改變標籤）、「活動列表顯示售票狀況橫條圖」、AWU-EMPTY-002／003；建立者、場館名稱（AWU-EVENT-VENUE-001～003）與 AWU-EVENT-PAGE-001～005 的既有測試持續通過。
  - 預期 RED：日期為舊格式、沒有狀態標籤與已售文字、空狀態沒有按鈕。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/EventListPage.test.ts
         × [AWU-EVENT-SALES-008] 販售期間以一行呈現，未設定者顯示「未設定」 100ms
         × [AWU-EVENT-TIME-003] 開始時間、販售期間、建立時間都是精簡格式，提示文字含年份與秒 82ms
         × [AWU-EVENT-STATUS-001] 依載入當下判定三種狀態，之後時間經過不改變標籤 110ms
         × [AWU-EVENT-STATUS-002] 未設定販售期間且活動開始時間已過顯示「已停售」 92ms
         × 活動列表顯示售票狀況橫條圖：進度條與已售／總量文字 70ms
         × [AWU-EMPTY-002] 沒有活動時顯示引導文字與前往建立活動頁的按鈕 77ms
         × [AWU-EVENT-PAGE-002] 筆數不超過一頁或沒有活動時不顯示分頁元件 48ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：建立者/建立時間/售票狀況 > [AWU-EVENT-SALES-008] 販售期間以一行呈現，未設定者顯示「未設定」
    AssertionError: expected [ …(2) ] to deeply equal [ '11/01 10:00 – 12/30 18:30', …(1) ]
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：建立者/建立時間/售票狀況 > [AWU-EVENT-TIME-003] 開始時間、販售期間、建立時間都是精簡格式，提示文字含年份與秒
    AssertionError: .start-at: expected false to be true // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：建立者/建立時間/售票狀況 > [AWU-EVENT-STATUS-001] 依載入當下判定三種狀態，之後時間經過不改變標籤
    AssertionError: expected [ null, null, null ] to deeply equal [ [ '尚未開賣', …(1) ], …(2) ]
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：建立者/建立時間/售票狀況 > [AWU-EVENT-STATUS-002] 未設定販售期間且活動開始時間已過顯示「已停售」
    AssertionError: expected [ null ] to deeply equal [ [ '已停售', [ 'el-tag--dark', …(1) ] ] ]
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：建立者/建立時間/售票狀況 > 活動列表顯示售票狀況橫條圖：進度條與已售／總量文字
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 空狀態 > [AWU-EMPTY-002] 沒有活動時顯示引導文字與前往建立活動頁的按鈕
    AssertionError: expected '目前沒有活動' to contain '還沒有活動，建立第一個'
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 分頁（admin-event-list-pagination） > [AWU-EVENT-PAGE-002] 筆數不超過一頁或沒有活動時不顯示分頁元件
    AssertionError: expected '活動管理 活動名稱開始時間販售期間場館建立者建立時間售票狀況操作目前沒有活…' to contain '還沒有活動'
     Test Files  1 failed (1)
          Tests  7 failed | 30 passed (37)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/EventListPage.test.ts
     ✓ src/pages/admin/EventListPage.test.ts (37 tests) 3501ms
     Test Files  1 passed (1)
          Tests  37 passed (37)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 2.5 場館列表欄位、明細 Id。
  - 測試：更新 `VenueListPage.test.ts`，涵蓋 AWU-VENUE-LIST-001（含千分位、沒有 Id 欄、活動數標明主辦方範圍）、002、004；座位圖標籤、展開、快速切換場館的既有測試持續通過。
  - 預期 RED：列表仍有 Id 欄、沒有統計欄。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueListPage.test.ts
         × [AWU-VENUE-LIST-001] 顯示活動數與千分位座位數，沒有場館 Id 欄 100ms
         × [AWU-VENUE-LIST-002] 點選場館後明細區塊顯示場館 Id 與座位圖摘要 113ms
         × [AWU-VENUE-LIST-004] 回應沒有活動數與座位數時顯示「—」 74ms
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 場館列表欄位 > [AWU-VENUE-LIST-001] 顯示活動數與千分位座位數，沒有場館 Id 欄
    AssertionError: expected [ '場館名稱', 'Id' ] to deeply equal [ '名稱', '活動數（本主辦方）', '座位數' ]
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 場館列表欄位 > [AWU-VENUE-LIST-002] 點選場館後明細區塊顯示場館 Id 與座位圖摘要
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 場館列表欄位 > [AWU-VENUE-LIST-004] 回應沒有活動數與座位數時顯示「—」
    AssertionError: expected [ 'Venue A', …(1) ] to deeply equal [ 'Venue A', '—', '—' ]
     Test Files  1 failed (1)
          Tests  3 failed | 1 passed (4)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueListPage.test.ts
     ✓ src/pages/admin/VenueListPage.test.ts (4 tests) 627ms
     Test Files  1 passed (1)
          Tests  4 passed (4)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 2.6 `AdminLayout` 目前頁標示與內容寬度。
  - 測試：更新 `AdminLayout.test.ts`，涵蓋 AWU-NAV-CURRENT-001～003（水平與抽屜）、`/admin/eventsx` 之類的相似前綴不誤標、寬版 class 只出現在兩個路由；底線與粗體、實際寬度與溢出由 5.2 量測。
  - 預期 RED：沒有 `aria-current`，子頁未標示。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/layouts/AdminLayout.test.ts
         × [AWU-NAV-CURRENT-001] 場館頁只有「場館管理」帶 aria-current="page" 41ms
         × [AWU-NAV-CURRENT-002] 建立活動頁在水平導覽列與抽屜都只標示「活動管理」 177ms
         × [AWU-NAV-CURRENT-002] 導覽到另一個區段後標示跟著改變 129ms
         × [AWU-ADMIN-LAYOUT-001] /admin/venues 是否使用寬版內容區：true 30ms
         × [AWU-ADMIN-LAYOUT-001] /admin/events 是否使用寬版內容區：true 392ms
     FAIL  src/layouts/AdminLayout.test.ts > AdminLayout 目前頁標示與內容寬度 > [AWU-NAV-CURRENT-001] 場館頁只有「場館管理」帶 aria-current="page"
    AssertionError: expected [] to deeply equal [ '場館管理' ]
     FAIL  src/layouts/AdminLayout.test.ts > AdminLayout 目前頁標示與內容寬度 > [AWU-NAV-CURRENT-002] 建立活動頁在水平導覽列與抽屜都只標示「活動管理」
    AssertionError: expected [] to deeply equal [ '活動管理' ]
     FAIL  src/layouts/AdminLayout.test.ts > AdminLayout 目前頁標示與內容寬度 > [AWU-NAV-CURRENT-002] 導覽到另一個區段後標示跟著改變
    AssertionError: expected [] to deeply equal [ '訂單管理' ]
     FAIL  src/layouts/AdminLayout.test.ts > AdminLayout 目前頁標示與內容寬度 > [AWU-ADMIN-LAYOUT-001] /admin/venues 是否使用寬版內容區：true
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/layouts/AdminLayout.test.ts > AdminLayout 目前頁標示與內容寬度 > [AWU-ADMIN-LAYOUT-001] /admin/events 是否使用寬版內容區：true
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  5 failed | 23 passed (28)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/layouts/AdminLayout.test.ts
     ✓ src/layouts/AdminLayout.test.ts (28 tests) 3729ms
     Test Files  1 passed (1)
          Tests  28 passed (28)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

## 3. 前端第二階段：建立票種抽屜

- [x] 3.1 分區彙整函式 `web/src/utils/seatMapZones.ts`。
  - 測試：`seatMapZones.test.ts` 涵蓋 AWU-TICKET-ZONE-001～003、010 的資料邏輯（席數、自然排序、只有座位制票種標為已建立並帶票價、代碼完全相同才相符）與空座位圖。
  - 預期 RED：函式空殼回空陣列。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/utils/seatMapZones.test.ts
         × AWU-TICKET-ZONE-001 依分區彙整座位數，沒有票種時都未建立 10ms
         × AWU-TICKET-ZONE-001 分區以自然排序，A2 在 A10 之前 1ms
         × AWU-TICKET-ZONE-002 座位制票種的分區帶票價標為已建立 1ms
         × AWU-TICKET-ZONE-003 同名的計數制票種不使分區變為已建立 1ms
         × AWU-TICKET-ZONE-010 同分區多筆座位制票種時列出每一筆票價 1ms
         × 分區代碼完全相同才相符（大小寫與空白視為不同分區，與後端一致） 0ms
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > AWU-TICKET-ZONE-001 依分區彙整座位數，沒有票種時都未建立
    AssertionError: expected [] to deeply equal [ { zoneCode: 'A', …(2) }, …(1) ]
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > AWU-TICKET-ZONE-001 分區以自然排序，A2 在 A10 之前
    AssertionError: expected [] to deeply equal [ 'A2', 'A10', 'B' ]
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > AWU-TICKET-ZONE-002 座位制票種的分區帶票價標為已建立
    AssertionError: expected [] to deeply equal [ [ 1200 ], [] ]
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > AWU-TICKET-ZONE-003 同名的計數制票種不使分區變為已建立
    AssertionError: expected [] to deeply equal [ { zoneCode: 'A', …(2) } ]
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > AWU-TICKET-ZONE-010 同分區多筆座位制票種時列出每一筆票價
    AssertionError: expected undefined to deeply equal [ 1200, 1500 ]
     FAIL  src/utils/seatMapZones.test.ts > buildSeatZones > 分區代碼完全相同才相符（大小寫與空白視為不同分區，與後端一致）
    AssertionError: expected undefined to deeply equal []
     Test Files  1 failed (1)
          Tests  6 failed | 1 passed (7)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/utils/seatMapZones.test.ts
     ✓ src/utils/seatMapZones.test.ts (7 tests) 4ms
     Test Files  1 passed (1)
          Tests  7 passed (7)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 3.2 抽屜元件的分區載入與選取 `web/src/pages/admin/TicketTypeDrawer.vue`。
  - 測試：`TicketTypeDrawer.test.ts` 涵蓋 AWU-TICKET-ZONE-001～010；004 與 008 對「分區」「票種」各一案例，008 以未完成的 promise 測試並含切換為不綁座位；009 斷言分區為同一 `name` 的原生 radio 且已建立者為 `disabled`，方向鍵移動屬決策 13 例外，由 5.3 判定。
  - 預期 RED：元件空殼沒有分區選項。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-ZONE-001 顯示活動名稱、分區與座位數，預設未選取 119ms
         × AWU-TICKET-ZONE-002 已建立的分區停用並顯示票價，其他分區可選 14ms
         × AWU-TICKET-ZONE-003 同名的計數制票種不停用分區 11ms
         × AWU-TICKET-ZONE-004 分區查詢失敗顯示錯誤與重試，重試成功後可送出 10ms
         × AWU-TICKET-ZONE-004 票種查詢失敗顯示錯誤與重試，重試成功後可送出 9ms
         × AWU-TICKET-ZONE-005 切換活動後，先前活動較晚抵達的回應被捨棄 14ms
         × AWU-TICKET-ZONE-006 '座位圖沒有座位' 時說明原因且不可送出座位制票種，仍可切換為不綁座位 7ms
         × AWU-TICKET-ZONE-006 '全部分區都已建立' 時說明原因且不可送出座位制票種，仍可切換為不綁座位 6ms
         × AWU-TICKET-ZONE-007 未選分區就送出時顯示驗證錯誤，不呼叫建立 API 8ms
         × AWU-TICKET-ZONE-008 分區查詢尚未回應時顯示載入中且不可送出（含不綁座位） 8ms
         × AWU-TICKET-ZONE-008 票種查詢尚未回應時顯示載入中且不可送出（含不綁座位） 10ms
         × AWU-TICKET-ZONE-009 分區是同一 name 的原生 radio，已建立者為 disabled 7ms
         × AWU-TICKET-ZONE-010 同分區多筆座位制票種時停用並列出每一筆票價 8ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-001 顯示活動名稱、分區與座位數，預設未選取
    AssertionError: expected '建立票種' to contain '演唱會 A'
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-002 已建立的分區停用並顯示票價，其他分區可選
    AssertionError: expected undefined to be true // Object.is equality
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-003 同名的計數制票種不停用分區
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-004 分區查詢失敗顯示錯誤與重試，重試成功後可送出
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-004 票種查詢失敗顯示錯誤與重試，重試成功後可送出
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-005 切換活動後，先前活動較晚抵達的回應被捨棄
    AssertionError: expected [] to deeply equal [ 'B · 2 席' ]
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-006 '座位圖沒有座位' 時說明原因且不可送出座位制票種，仍可切換為不綁座位
    AssertionError: expected '建立票種' to contain '此座位圖沒有座位'
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-006 '全部分區都已建立' 時說明原因且不可送出座位制票種，仍可切換為不綁座位
    AssertionError: expected '建立票種' to contain '所有分區都已建立票種'
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-007 未選分區就送出時顯示驗證錯誤，不呼叫建立 API
    Error: 找不到欄位 票價
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-008 分區查詢尚未回應時顯示載入中且不可送出（含不綁座位）
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-008 票種查詢尚未回應時顯示載入中且不可送出（含不綁座位）
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-009 分區是同一 name 的原生 radio，已建立者為 disabled
    AssertionError: expected [] to have a length of 3 but got +0
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-010 同分區多筆座位制票種時停用並列出每一筆票價
    AssertionError: expected undefined to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  13 failed (13)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
     ✓ src/pages/admin/TicketTypeDrawer.test.ts (13 tests) 708ms
     Test Files  1 passed (1)
          Tests  13 passed (13)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（移除過期回應防護；停用條件忽略 `requiresSeat`，各一次）：腳本以 dotnet 的 `Failed!` 摘要行判定失敗，vitest 沒有這行，因此兩次都回 exit 2 並印出「視為環境或編譯錯誤」；實際判定依下列 vitest 原文（目標斷言失敗，非環境或編譯錯誤）。
    移除過期回應防護（exit 2）：
    ```
    mutation:     if (sequence !== requestSequence) return
        zones.value ->     zones.value
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-ZONE-005 切換活動後，先前活動較晚抵達的回應被捨棄 44ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-005 切換活動後，先前活動較晚抵達的回應被捨棄
    AssertionError: expected [ 'A · 1 席' ] to deeply equal [ 'B · 2 席' ]
     Test Files  1 failed (1)
          Tests  1 failed | 12 passed (13)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    停用條件忽略 `requiresSeat`（exit 2）：
    ```
    mutation: ticketType.requiresSeat &&  -> 
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-ZONE-003 同名的計數制票種不停用分區 39ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > AWU-TICKET-ZONE-003 同名的計數制票種不停用分區
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 12 passed (13)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

- [x] 3.3 抽屜的表單、送出與關閉。
  - 測試：同檔涵蓋 AWU-TICKET-DRAWER-002～005、「建立票種未填票價」、座位制與計數制的請求內容、未填可售總量、雙向切換模式清空欄位、「NT$」標示；AWU-CREATE-RESULT-002／003（網路例外與 502／504 各一案例，並斷言 400 不顯示結果不明提示；結果不明時重新查詢票種並通知頁面更新清單）；AWU-CREATE-RESULT-005（座位制與計數制各一案例，斷言建立函式只呼叫 1 次、沒有建立失敗訊息、表單已清空、顯示載入錯誤）；AWU-CREATE-RESULT-006（座位制與計數制各一案例：重新查詢未回應與失敗時都不可送出，重試成功後恢復）；另含建立成功但重新查詢票種失敗時，剛建立的分區仍不可選。
  - 預期 RED：送出沒有呼叫 API，或沒有顯示驗證錯誤。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-DRAWER-002 座位制建立成功後維持開啟、清空表單、分區變為已建立，可接著建立下一區 1047ms
         × 計數制以票種名稱與可售總量建立 34ms
         × AWU-TICKET-DRAWER-003 建立失敗時保留分區與票價並顯示錯誤，可再次送出，不提示可能已建立 1030ms
         × AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉 1036ms
         × 建立票種未填票價時顯示驗證錯誤，不呼叫建立 API；票價欄標示 NT$ 26ms
         × 計數制可售總量為「」時顯示驗證錯誤，不呼叫建立 API 27ms
         × 計數制可售總量為「0」時顯示驗證錯誤，不呼叫建立 API 26ms
         × 計數制可售總量為「-1」時顯示驗證錯誤，不呼叫建立 API 28ms
         × 切換綁座位模式時清空另一模式的欄位（雙向） 29ms
         × AWU-CREATE-RESULT-002 網路例外：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留 1031ms
         × AWU-CREATE-RESULT-002 502：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留 1023ms
         × AWU-CREATE-RESULT-002 504：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留 1042ms
         × AWU-CREATE-RESULT-003 網路例外：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢 22ms
         × AWU-CREATE-RESULT-003 502：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢 20ms
         × AWU-CREATE-RESULT-003 504：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢 20ms
         × AWU-CREATE-RESULT-005 座位制建立成功但重新查詢失敗時不顯示建立失敗 1023ms
         × AWU-CREATE-RESULT-005 計數制建立成功但重新查詢失敗時不顯示建立失敗 22ms
         × 建立成功但重新查詢票種失敗時，剛建立的分區仍不可選 1029ms
         × AWU-CREATE-RESULT-006 座位制結果不明且重新查詢未回應或失敗時不可送出，重試成功後恢復 1023ms
         × AWU-CREATE-RESULT-006 計數制結果不明且重新查詢未回應或失敗時不可送出，重試成功後恢復 30ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-TICKET-DRAWER-002 座位制建立成功後維持開啟、清空表單、分區變為已建立，可接著建立下一區
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-TICKET-DRAWER-003 建立失敗時保留分區與票價並顯示錯誤，可再次送出，不提示可能已建立
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 網路例外：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 502：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 504：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-005 座位制建立成功但重新查詢失敗時不顯示建立失敗
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 建立成功但重新查詢票種失敗時，剛建立的分區仍不可選
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-006 座位制結果不明且重新查詢未回應或失敗時不可送出，重試成功後恢復
    AssertionError: expected "vi.fn()" to be called at least once
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 計數制以票種名稱與可售總量建立
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 建立票種未填票價時顯示驗證錯誤，不呼叫建立 API；票價欄標示 NT$
    AssertionError: expected '票價' to contain 'NT$'
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 計數制可售總量為「」時顯示驗證錯誤，不呼叫建立 API
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 計數制可售總量為「0」時顯示驗證錯誤，不呼叫建立 API
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 計數制可售總量為「-1」時顯示驗證錯誤，不呼叫建立 API
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 切換綁座位模式時清空另一模式的欄位（雙向）
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-003 網路例外：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-003 502：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-003 504：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-005 計數制建立成功但重新查詢失敗時不顯示建立失敗
    Error: 找不到欄位 票種名稱
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-006 計數制結果不明且重新查詢未回應或失敗時不可送出，重試成功後恢復
    Error: 找不到欄位 票種名稱
     Test Files  1 failed (1)
          Tests  20 failed | 14 passed (34)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
     ✓ src/pages/admin/TicketTypeDrawer.test.ts (34 tests) 2372ms
     Test Files  1 passed (1)
          Tests  34 passed (34)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（移除送出中的防護）：vitest 沒有 `Failed!` 摘要行，腳本回 exit 2；以下列原文判定。RED 之後、GREEN 之前只改過測試的關閉判定方式（改以遮罩是否隱藏判斷、Esc 改在 document 發出、每案例後自動卸載），因測試環境的過場 stub 不會發出 `update:modelValue`。
    移除送出中的重複送出防護（exit 2）：
    ```
    mutation:  || isSubmitting.value) return -> ) return
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉 41ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     Test Files  1 failed (1)
          Tests  1 failed | 33 passed (34)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    移除送出中的關閉防護（exit 2）：
    ```
    mutation: if (!isSubmitting.value) done() -> done()
    $ docker compose exec -T web npm run test -- src/pages/admin/TicketTypeDrawer.test.ts
         × AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉 41ms
     FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉
    AssertionError: 關閉按鈕: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 33 passed (34)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

- [x] 3.4 `EventListPage` 改由活動列開啟抽屜，移除底部表單與活動下拉選單。
  - 測試：更新 `EventListPage.test.ts`，涵蓋 AWU-TICKET-DRAWER-001／002（展開列的票種清單更新）、AWU-CREATE-RESULT-003（已展開過的活動在結果不明後顯示重新查詢的清單，不用舊快取）、AWU-CREATE-RESULT-005／006（重新查詢失敗時展開列顯示載入錯誤與重試，不出現舊清單或「尚無票種」，收合再展開會重新查詢；查詢未回應就關閉抽屜時，展開列仍會更新）、改寫後的 AWU-EVENT-PAGE-006／007、頁面沒有內嵌表單、既有票種清單的模式與可售總量；刪除已移除規則 AWU-EVENT-PAGE-008／009 的測試。同時依新的 BS-012 改寫 `web/src/pages/elementPlusOnDemand.test.ts`（開啟抽屜並於 document 查詢元件），以 `npm run test` 執行。
  - 預期 RED：活動列沒有「建立票種」按鈕，頁面仍有表單；BS-012 找不到 `.el-drawer`。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/EventListPage.test.ts src/pages/elementPlusOnDemand.test.ts
         × 後台活動列表：載入中顯示 loading mask，載入後渲染表格與實名標籤，建立票種抽屜的表單元件可解析 322ms
         × [AWU-EVENT-PAGE-006] 換頁後由活動列開啟的抽屜對應新一頁的活動，送出時以該活動建立 90ms
         × [AWU-EVENT-PAGE-007] 換頁失敗後由保留的列開啟，抽屜對應前一頁該列的活動 66ms
         × [AWU-TICKET-DRAWER-001] 由活動 B 的列開啟，抽屜顯示活動 B 並查詢其座位圖與票種 70ms
         × 頁面沒有內嵌的票種表單與活動下拉選單 74ms
         × [AWU-TICKET-DRAWER-002] 建立成功後抽屜維持開啟，已展開的票種清單包含新票種 81ms
         × [AWU-CREATE-RESULT-003] 已展開過的活動在結果不明後顯示重新查詢的清單，不用舊快取 80ms
         × ['AWU-CREATE-RESULT-005'] 重新查詢失敗時展開列顯示載入錯誤與重試，收合再展開會重新查詢 81ms
         × ['AWU-CREATE-RESULT-006'] 重新查詢失敗時展開列顯示載入錯誤與重試，收合再展開會重新查詢 78ms
         × 展開列載入失敗時可用列內的重試重新查詢 77ms
         × 重新查詢未回應就關閉抽屜時，展開列仍會更新 70ms
     FAIL  src/pages/elementPlusOnDemand.test.ts > [BS-012] 不安裝 Element Plus 全域 plugin 時頁面仍能解析所有元件 > 後台活動列表：載入中顯示 loading mask，載入後渲染表格與實名標籤，建立票種抽屜的表單元件可解析
    AssertionError: .el-drawer: expected null not to be null
     FAIL  src/pages/elementPlusOnDemand.test.ts > [BS-012] 不安裝 Element Plus 全域 plugin 時頁面仍能解析所有元件 > 後台活動列表：載入中顯示 loading mask，載入後渲染表格與實名標籤，建立票種抽屜的表單元件可解析
    AssertionError: .el-radio-group: expected null not to be null
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 分頁（admin-event-list-pagination） > [AWU-EVENT-PAGE-006] 換頁後由活動列開啟的抽屜對應新一頁的活動，送出時以該活動建立
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 分頁（admin-event-list-pagination） > [AWU-EVENT-PAGE-007] 換頁失敗後由保留的列開啟，抽屜對應前一頁該列的活動
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-TICKET-DRAWER-001] 由活動 B 的列開啟，抽屜顯示活動 B 並查詢其座位圖與票種
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 頁面沒有內嵌的票種表單與活動下拉選單
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-TICKET-DRAWER-002] 建立成功後抽屜維持開啟，已展開的票種清單包含新票種
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] 已展開過的活動在結果不明後顯示重新查詢的清單，不用舊快取
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > ['AWU-CREATE-RESULT-005'] 重新查詢失敗時展開列顯示載入錯誤與重試，收合再展開會重新查詢
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > ['AWU-CREATE-RESULT-006'] 重新查詢失敗時展開列顯示載入錯誤與重試，收合再展開會重新查詢
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 展開列載入失敗時可用列內的重試重新查詢
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 重新查詢未回應就關閉抽屜時，展開列仍會更新
    AssertionError: 活動列應有「建立票種」按鈕: expected undefined to be defined
     Test Files  2 failed (2)
          Tests  11 failed | 31 passed (42)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/EventListPage.test.ts src/pages/elementPlusOnDemand.test.ts src/pages/admin/TicketTypeDrawer.test.ts
     ✓ src/pages/elementPlusOnDemand.test.ts (5 tests) 398ms
     ✓ src/pages/admin/TicketTypeDrawer.test.ts (34 tests) 2523ms
     ✓ src/pages/admin/EventListPage.test.ts (37 tests) 3429ms
     Test Files  3 passed (3)
          Tests  76 passed (76)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

## 4. 前端第二階段：建立場館與座位圖

- [x] 4.1 座位圖草稿函式 `web/src/utils/seatMapDraft.ts`。
  - 測試：`seatMapDraft.test.ts` 涵蓋 AWU-SEATMAP-BATCH-001～004 與 AWU-SEATMAP-SUMMARY-001～005 的邏輯（端點重疊、49,999 加 1／2、代碼 50／51 字元、「05」與「5」不同、分區去除空白、展開結果與預覽席數相同、起訖號碼非安全整數（9007199254740992）時不可加入）。
  - 預期 RED：函式空殼未回報任何錯誤。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/utils/seatMapDraft.test.ts
         × [AWU-SEATMAP-BATCH-001] formatBatchPreview_WhenInputIsComplete_ReturnsRangeAndCount 6ms
         × addBatch_WhenValid_ReturnsTrimmedBatch 3ms
         × addBatch_WhenInputIsInvalid_ReturnsReason '[AWU-SEATMAP-BATCH-002] 分區代碼空白' 1ms
         × addBatch_WhenInputIsInvalid_ReturnsReason '[AWU-SEATMAP-BATCH-002] 起始大於結束' 1ms
         × addBatch_WhenInputIsInvalid_ReturnsReason '缺起始號碼' 1ms
         × addBatch_WhenInputIsInvalid_ReturnsReason '起訖號碼非安全整數' 0ms
         × addBatch_WhenInputIsInvalid_ReturnsReason '代碼 51 字元' 0ms
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '端點重疊' 0ms
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '另一端端點重疊' 1ms
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '涵蓋手動座位' 0ms
         × [AWU-SEATMAP-BATCH-004] addBatch_WhenTotalExceeds50000_RejectsButAcceptsExactLimit 1ms
         × [AWU-SEATMAP-BATCH-004] addBatch_WhenManualSeatsFillTheLimit_Rejects 0ms
         × [AWU-SEATMAP-SUMMARY-001] countSeats_IncludesBatchesAndCompleteManualRows 0ms
         × [AWU-SEATMAP-SUMMARY-002] validateDraft_WhenBatchZoneCodeNotAdded_AsksToAddOrClear 0ms
         × [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: 'A', seatNumber: '' } 1ms
         × [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: '', seatNumber: '1' } 0ms
         × [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: 'A', seatNumber: '  ' } 0ms
         × [AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatIsDuplicated_ReturnsReason '手動與批次重複' 0ms
         × [AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatIsDuplicated_ReturnsReason '手動彼此重複' 0ms
         × [AWU-SEATMAP-SUMMARY-005] validateDraft_WhenNoSeats_RequiresAtLeastOne 0ms
         × validateDraft_WhenCodeExceeds50Characters_ReturnsReason { zoneCode: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', seatNumber: '1' } 0ms
         × validateDraft_WhenCodeExceeds50Characters_ReturnsReason { zoneCode: 'A', seatNumber: '111111111111111111111111111111111111111111111111111' } 0ms
         × validateDraft_WhenManualSeatPushesTotalOverLimit_ReturnsReason 0ms
         × expandSeats_ProducesExactlyTheCountedSeats 1ms
     FAIL  src/utils/seatMapDraft.test.ts > formatBatchPreview > [AWU-SEATMAP-BATCH-001] formatBatchPreview_WhenInputIsComplete_ReturnsRangeAndCount
    AssertionError: expected '' to be '將產生 A1~A100，共 100 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenValid_ReturnsTrimmedBatch
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { Object (batch, error) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenInputIsInvalid_ReturnsReason '[AWU-SEATMAP-BATCH-002] 分區代碼空白'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, error: '請輸入分區代碼' }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenInputIsInvalid_ReturnsReason '[AWU-SEATMAP-BATCH-002] 起始大於結束'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenInputIsInvalid_ReturnsReason '缺起始號碼'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenInputIsInvalid_ReturnsReason '起訖號碼非安全整數'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > addBatch_WhenInputIsInvalid_ReturnsReason '代碼 51 字元'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '端點重疊'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '另一端端點重疊'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '涵蓋手動座位'
    AssertionError: expected { batch: undefined, error: '' } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-004] addBatch_WhenTotalExceeds50000_RejectsButAcceptsExactLimit
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-004] addBatch_WhenManualSeatsFillTheLimit_Rejects
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-001] countSeats_IncludesBatchesAndCompleteManualRows
    AssertionError: expected +0 to be 151 // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-002] validateDraft_WhenBatchZoneCodeNotAdded_AsksToAddOrClear
    AssertionError: expected '' to be '批次產生的分區尚未加入，請先點「加入」或清除分區代碼' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: 'A', seatNumber: '' }
    AssertionError: expected { error: '', incompleteRowIndexes: [] } to deeply equal { error: '手動新增的座位未填完整', …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: '', seatNumber: '1' }
    AssertionError: expected { error: '', incompleteRowIndexes: [] } to deeply equal { error: '手動新增的座位未填完整', …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow { zoneCode: 'A', seatNumber: '  ' }
    AssertionError: expected { error: '', incompleteRowIndexes: [] } to deeply equal { error: '手動新增的座位未填完整', …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatIsDuplicated_ReturnsReason '手動與批次重複'
    AssertionError: expected '' to be '座位重複：A 區 5 號' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatIsDuplicated_ReturnsReason '手動彼此重複'
    AssertionError: expected '' to be '座位重複：A 區 VIP 號' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > [AWU-SEATMAP-SUMMARY-005] validateDraft_WhenNoSeats_RequiresAtLeastOne
    AssertionError: expected '' to be '請至少加入一個座位' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > validateDraft_WhenCodeExceeds50Characters_ReturnsReason { zoneCode: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', seatNumber: '1' }
    AssertionError: expected '' to be '分區代碼與座位號碼長度不可超過 50 字' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > validateDraft_WhenCodeExceeds50Characters_ReturnsReason { zoneCode: 'A', seatNumber: '111111111111111111111111111111111111111111111111111' }
    AssertionError: expected '' to be '分區代碼與座位號碼長度不可超過 50 字' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > validateDraft_WhenManualSeatPushesTotalOverLimit_ReturnsReason
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > expandSeats > expandSeats_ProducesExactlyTheCountedSeats
    AssertionError: expected [] to deeply equal [ { zoneCode: 'C', …(1) }, …(3) ]
     Test Files  1 failed (1)
          Tests  24 failed | 13 passed (37)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/utils/seatMapDraft.test.ts
     ✓ src/utils/seatMapDraft.test.ts (37 tests) 22ms
     Test Files  1 passed (1)
          Tests  37 passed (37)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（重疊判斷改為不含端點；上限改為 50,001，各一次）：以 `verify-test-evidence.sh mutate` 一次一個改動。腳本只認 dotnet 的 `Failed!` 摘要行，跑 Vitest 一律回 exit 2；輸出顯示為目標斷言失敗，非環境錯誤。改動後已確認原始碼還原。
    重疊判斷改為不含端點：
    ```
    mutation: batch.start <= added.end && added.start <= batch.end -> batch.start < added.end && added.start < batch.end
    $ docker compose exec -T web npm run test -- src/utils/seatMapDraft.test.ts
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '端點重疊' 8ms
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '另一端端點重疊' 1ms
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '端點重疊'
    AssertionError: expected { Object (batch, error) } to deeply equal { batch: undefined, …(1) }
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason '另一端端點重疊'
    AssertionError: expected { Object (batch, error) } to deeply equal { batch: undefined, …(1) }
     Test Files  1 failed (1)
          Tests  2 failed | 35 passed (37)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    上限改為 50,001：
    ```
    mutation: const MAX_SEATS = 50_000 -> const MAX_SEATS = 50_001
    $ docker compose exec -T web npm run test -- src/utils/seatMapDraft.test.ts
         × [AWU-SEATMAP-BATCH-004] addBatch_WhenTotalExceeds50000_RejectsButAcceptsExactLimit 4ms
         × [AWU-SEATMAP-BATCH-004] addBatch_WhenManualSeatsFillTheLimit_Rejects 1ms
         × validateDraft_WhenManualSeatPushesTotalOverLimit_ReturnsReason 0ms
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-004] addBatch_WhenTotalExceeds50000_RejectsButAcceptsExactLimit
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-004] addBatch_WhenManualSeatsFillTheLimit_Rejects
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     FAIL  src/utils/seatMapDraft.test.ts > validateDraft > validateDraft_WhenManualSeatPushesTotalOverLimit_ReturnsReason
    AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
     Test Files  1 failed (1)
          Tests  3 failed | 34 passed (37)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

- [x] 4.2 共用元件 `web/src/pages/admin/SeatMapEditor.vue`。
  - 測試：`SeatMapEditor.test.ts` 涵蓋 AWU-SEATMAP-BATCH-001～004、AWU-SEATMAP-SUMMARY-001～005 的畫面（標籤、預覽、原因、表格、刪除、總席數）與手動新增預設收合。
  - 預期 RED：元件空殼沒有預覽與表格。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/SeatMapEditor.test.ts
         × [AWU-SEATMAP-BATCH-001] 以標籤標明三個欄位並即時預覽 24ms
         × [AWU-SEATMAP-BATCH-002] 分區代碼空白與起始大於結束分別顯示原因且不加入 2ms
         × [AWU-SEATMAP-BATCH-003] 重疊範圍不加入，改分區即可加入 2ms
         × [AWU-SEATMAP-BATCH-004] 超過 50,000 席不加入，剛好上限可加入 2ms
         × 手動新增預設收合 4ms
         × [AWU-SEATMAP-SUMMARY-001] 表格顯示分區、範圍、席數，總席數含手動座位，可刪除批次 4ms
         × [AWU-SEATMAP-SUMMARY-002] 分區代碼已填但未加入時不送出 2ms
         × [AWU-SEATMAP-SUMMARY-003] 手動列只填一半時標示該列 (C, ) 2ms
         × [AWU-SEATMAP-SUMMARY-003] 手動列只填一半時標示該列 (, 1) 2ms
         × [AWU-SEATMAP-SUMMARY-004] 手動座位與批次重複時不送出，座號「05」可送出 1ms
         × [AWU-SEATMAP-SUMMARY-005] 沒有座位時不送出 3ms
         × 批次加入後清空分區代碼並去除前後空白，取得展開後的座位 2ms
         × hasContent 涵蓋批次、手動列與未加入的分區代碼 2ms
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > [AWU-SEATMAP-BATCH-001] 以標籤標明三個欄位並即時預覽
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > [AWU-SEATMAP-BATCH-002] 分區代碼空白與起始大於結束分別顯示原因且不加入
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > [AWU-SEATMAP-BATCH-003] 重疊範圍不加入，改分區即可加入
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > [AWU-SEATMAP-BATCH-004] 超過 50,000 席不加入，剛好上限可加入
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > 手動新增預設收合
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-001] 表格顯示分區、範圍、席數，總席數含手動座位，可刪除批次
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-002] 分區代碼已填但未加入時不送出
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-003] 手動列只填一半時標示該列 (C, )
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-003] 手動列只填一半時標示該列 (, 1)
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-004] 手動座位與批次重複時不送出，座號「05」可送出
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > [AWU-SEATMAP-SUMMARY-005] 沒有座位時不送出
    AssertionError: expected '' to contain '請至少加入一個座位'
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > 批次加入後清空分區代碼並去除前後空白，取得展開後的座位
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 已加入座位與送出檢查 > hasContent 涵蓋批次、手動列與未加入的分區代碼
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     Test Files  1 failed (1)
          Tests  13 failed (13)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/SeatMapEditor.test.ts
     ✓ src/pages/admin/SeatMapEditor.test.ts (13 tests) 705ms
     Test Files  1 passed (1)
          Tests  13 passed (13)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 4.3 建立場館對話框 `web/src/pages/admin/VenueCreateDialog.vue`。
  - 測試：`VenueCreateDialog.test.ts` 涵蓋 AWU-VENUE-WIZARD-001～007、AWU-VENUE-PARTIAL-001～003、AWU-CREATE-RESULT-001（網路例外與 504）；007 對四種無效內容（AWU-SEATMAP-SUMMARY-002～005）各斷言兩個建立函式呼叫 0 次；另含送出中不可重複送出或關閉、點選遮罩不關閉、名稱 200／201 字元。
  - 預期 RED：元件空殼沒有步驟與 API 呼叫。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
         × [AWU-VENUE-WIZARD-001] 依序建立場館與座位圖後關閉，通知刷新並選定 114ms
         × [AWU-VENUE-WIZARD-002] 名稱無效時停在第一步 ('請輸入場館名稱') 10ms
         × [AWU-VENUE-WIZARD-002] 名稱無效時停在第一步 ('場館名稱長度不可超過 200 字') 10ms
         × 名稱剛好 200 字可進入第二步 11ms
         × [AWU-VENUE-WIZARD-003] 返回上一步修改名稱後，已加入的批次仍在 8ms
         × [AWU-VENUE-WIZARD-004] 場館建立失敗時保留輸入且不建立座位圖，可再次送出 7ms
         × [AWU-VENUE-WIZARD-005] 已有'批次'時略過須先確認 8ms
         × [AWU-VENUE-WIZARD-005] 已有'手動座位'時略過須先確認 7ms
         × 沒有座位輸入時略過不需確認，只建立場館 10ms
         × [AWU-VENUE-WIZARD-006] 建立場館'網路中斷'時提示可能已建立，關閉後通知刷新 7ms
         × [AWU-VENUE-WIZARD-006] 建立場館'502'時提示可能已建立，關閉後通知刷新 9ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時兩支 API 都不呼叫 6ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時兩支 API 都不呼叫 6ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時兩支 API 都不呼叫 8ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時兩支 API 都不呼叫 6ms
         × 送出中不可重複送出或關閉 6ms
         × 點選遮罩不關閉 8ms
         × [AWU-VENUE-PARTIAL-001] 再次送出只重試座位圖 13ms
         × [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位 7ms
         × [AWU-VENUE-PARTIAL-002] 關閉後重新開啟為空白初始狀態 8ms
         × [AWU-CREATE-RESULT-001] 建立座位圖'網路中斷'時提示可能已建立，關閉後通知刷新 6ms
         × [AWU-CREATE-RESULT-001] 建立座位圖'504'時提示可能已建立，關閉後通知刷新 6ms
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-001] 依序建立場館與座位圖後關閉，通知刷新並選定
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-002] 名稱無效時停在第一步 ('請輸入場館名稱')
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-002] 名稱無效時停在第一步 ('場館名稱長度不可超過 200 字')
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 名稱剛好 200 字可進入第二步
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-003] 返回上一步修改名稱後，已加入的批次仍在
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-004] 場館建立失敗時保留輸入且不建立座位圖，可再次送出
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-005] 已有'批次'時略過須先確認
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-005] 已有'手動座位'時略過須先確認
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 沒有座位輸入時略過不需確認，只建立場館
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-006] 建立場館'網路中斷'時提示可能已建立，關閉後通知刷新
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-006] 建立場館'502'時提示可能已建立，關閉後通知刷新
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時兩支 API 都不呼叫
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時兩支 API 都不呼叫
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時兩支 API 都不呼叫
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時兩支 API 都不呼叫
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 送出中不可重複送出或關閉
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 點選遮罩不關閉
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-001] 再次送出只重試座位圖
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-002] 關閉後重新開啟為空白初始狀態
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'網路中斷'時提示可能已建立，關閉後通知刷新
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'504'時提示可能已建立，關閉後通知刷新
    AssertionError: 欄位「場館名稱」: expected undefined to be defined
     Test Files  1 failed (1)
          Tests  22 failed (22)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts src/pages/admin/TicketTypeDrawer.test.ts
     ✓ src/pages/admin/TicketTypeDrawer.test.ts (34 tests) 2461ms
     ✓ src/pages/admin/VenueCreateDialog.test.ts (22 tests) 2702ms
     Test Files  2 passed (2)
          Tests  56 passed (56)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - 還原驗證紀錄（失敗後不保存已建立的場館 Id；座位檢查移到建立場館之後，各一次）：以 `verify-test-evidence.sh mutate` 一次一個改動。腳本只認 dotnet 的 `Failed!` 摘要行，跑 Vitest 一律回 exit 2；以下輸出為目標斷言失敗，非環境錯誤。
    RED 與 GREEN 之間修改過測試（不改斷言目標）：改用真實過場（`stubs: { transition: false }`，否則 el-dialog 不回報關閉）、以 `vi.waitFor` 等待錯誤訊息與關閉。GREEN 之後另發現「點選遮罩不關閉」在 `close-on-click-modal` 改為 true 時仍通過，已補上等待過場（100ms）後再跑以下各項；修改後的 GREEN：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
     ✓ src/pages/admin/VenueCreateDialog.test.ts (22 tests) 2811ms
     Test Files  1 passed (1)
          Tests  22 passed (22)
    ```
    失敗後不保存已建立的場館 Id：
    ```
    mutation: errorMessage.value = toErrorMessage(error, '建立座位圖失敗') -> errorMessage.value = toErrorMessage(error, '建立座位圖失敗'); createdVenueId.value = ''
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
         × [AWU-VENUE-PARTIAL-001] 再次送出只重試座位圖 83ms
         × [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位 85ms
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-001] 再次送出只重試座位圖
    AssertionError: 按鈕「重試建立座位圖」: expected undefined to be defined
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位
    AssertionError: expected '建立場館1. 場館名稱2. 座位圖座位重複場館名稱下一步分區代碼起始號碼結…' to contain '場館「場館 A」已建立'
     Test Files  1 failed (1)
          Tests  2 failed | 20 passed (22)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    座位檢查移到建立場館之後：
    ```
    mutation: const seats = editor.value?.takeSeats()
     -> if (!createdVenueId.value) createdVenueId.value = (await createVenue(name.value)).id
      const seats = editor.value?.takeSeats()

    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
         × [AWU-VENUE-WIZARD-001] 依序建立場館與座位圖後關閉，通知刷新並選定 357ms
         × [AWU-VENUE-WIZARD-004] 場館建立失敗時保留輸入且不建立座位圖，可再次送出 92ms
         × [AWU-VENUE-WIZARD-006] 建立場館'網路中斷'時提示可能已建立，關閉後通知刷新 96ms
         × [AWU-VENUE-WIZARD-006] 建立場館'502'時提示可能已建立，關閉後通知刷新 80ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時兩支 API 都不呼叫 50ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時兩支 API 都不呼叫 52ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時兩支 API 都不呼叫 94ms
         × [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時兩支 API 都不呼叫 42ms
         × 送出中不可重複送出或關閉 200ms
         × [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位 89ms
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-001] 依序建立場館與座位圖後關閉，通知刷新並選定
    AssertionError: Target cannot be null or undefined.
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-004] 場館建立失敗時保留輸入且不建立座位圖，可再次送出
    AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加…' to contain '名稱不合法'
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-006] 建立場館'網路中斷'時提示可能已建立，關閉後通知刷新
    AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加…' to contain '場館可能已建立'
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-006] 建立場館'502'時提示可能已建立，關閉後通知刷新
    AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加…' to contain '場館可能已建立'
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時兩支 API 都不呼叫
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時兩支 API 都不呼叫
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時兩支 API 都不呼叫
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > [AWU-VENUE-WIZARD-007] 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時兩支 API 都不呼叫
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 送出中不可重複送出或關閉
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位
    AssertionError: Target cannot be null or undefined.
     Test Files  1 failed (1)
          Tests  10 failed | 12 passed (22)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    點選遮罩可關閉（額外驗證）：
    ```
    mutation: :close-on-click-modal="false" -> :close-on-click-modal="true"
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
         × 點選遮罩不關閉 163ms
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 點選遮罩不關閉
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 21 passed (22)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```
    送出中可關閉（額外驗證）：
    ```
    mutation: if (!isSubmitting.value) done() -> done()
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueCreateDialog.test.ts
         × 送出中不可重複送出或關閉 194ms
     FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 送出中不可重複送出或關閉
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 21 passed (22)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

- [x] 4.4 既有場館新增座位圖對話框 `web/src/pages/admin/SeatMapCreateDialog.vue`。
  - 測試：`SeatMapCreateDialog.test.ts` 涵蓋 AWU-SEATMAP-ADD-001～003（002 含 429）、AWU-CREATE-RESULT-001、AWU-SEATMAP-SUMMARY-002～005 送出時建立函式呼叫 0 次、「批次產生大量座位並建立座位圖」「手動新增少量座位並建立座位圖」的請求內容、送出中防護。
  - 預期 RED：元件空殼沒有呼叫 API。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/SeatMapCreateDialog.test.ts
         × 顯示場館名稱 116ms
         × [AWU-SEATMAP-ADD-001] 批次產生大量座位並建立座位圖，完成後關閉並通知刷新 11ms
         × 手動新增少量座位並建立座位圖 21ms
         × [AWU-SEATMAP-ADD-002] '驗證錯誤'時維持開啟、顯示錯誤並保留座位 11ms
         × [AWU-SEATMAP-ADD-002] '請求過於頻繁'時維持開啟、顯示錯誤並保留座位 8ms
         × [AWU-SEATMAP-ADD-003] 點選遮罩不關閉 9ms
         × [AWU-CREATE-RESULT-001] '網路中斷'時提示可能已建立並保留座位，關閉後通知刷新 7ms
         × [AWU-CREATE-RESULT-001] '502'時提示可能已建立並保留座位，關閉後通知刷新 12ms
         × 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時不呼叫 API 10ms
         × 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時不呼叫 API 14ms
         × 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時不呼叫 API 7ms
         × 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時不呼叫 API 11ms
         × 送出中不可重複送出或關閉 6ms
         × 重新開啟時為空白的初始狀態 9ms
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 顯示場館名稱
    AssertionError: expected '新增座位圖' to contain '場館 B'
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-SEATMAP-ADD-001] 批次產生大量座位並建立座位圖，完成後關閉並通知刷新
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 手動新增少量座位並建立座位圖
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-SEATMAP-ADD-002] '驗證錯誤'時維持開啟、顯示錯誤並保留座位
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-SEATMAP-ADD-002] '請求過於頻繁'時維持開啟、顯示錯誤並保留座位
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-SEATMAP-ADD-003] 點選遮罩不關閉
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-CREATE-RESULT-001] '網路中斷'時提示可能已建立並保留座位，關閉後通知刷新
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > [AWU-CREATE-RESULT-001] '502'時提示可能已建立並保留座位，關閉後通知刷新
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-002'）時不呼叫 API
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-003'）時不呼叫 API
    AssertionError: 按鈕「手動新增」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-004'）時不呼叫 API
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 座位內容未通過檢查（'AWU-SEATMAP-SUMMARY-005'）時不呼叫 API
    AssertionError: 按鈕「建立座位圖」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 送出中不可重複送出或關閉
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 重新開啟時為空白的初始狀態
    AssertionError: 欄位「分區代碼」: expected undefined to be defined
     Test Files  1 failed (1)
          Tests  14 failed (14)
    ```
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/SeatMapCreateDialog.test.ts
     ✓ src/pages/admin/SeatMapCreateDialog.test.ts (14 tests) 1818ms
     Test Files  1 passed (1)
          Tests  14 passed (14)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）

- [x] 4.5 `VenueListPage` 整合對話框，移除底部表單。
  - 測試：更新 `VenueListPage.test.ts`，涵蓋 AWU-VENUE-LIST-003、AWU-EMPTY-001／003、「建立場館」「重新整理頁面後場館列表仍保留」、AWU-SEATMAP-ADD-001 與 AWU-VENUE-WIZARD-001 的列表刷新與選定、AWU-VENUE-PARTIAL-002 的列表刷新，AWU-CREATE-RESULT-001（結果不明後關閉對話框，兩種流程都重新查詢列表與選定場館明細，並顯示新座位數；建立場館本身結果不明後關閉也會刷新列表）、AWU-CREATE-RESULT-007、AWU-CREATE-RESULT-004（兩種流程，列表與明細查詢失敗各一案例），以及選定場館時較舊的明細回應不得覆蓋。
  - 預期 RED：標題列沒有「建立場館」，頁面仍有表單。
  - RED 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueListPage.test.ts
         × [AWU-VENUE-LIST-003] 標題列有主要的「建立場館」與次要的「重新整理」，頁面沒有內嵌表單 112ms
         × [AWU-EMPTY-001] 沒有場館時由空狀態開啟建立場館對話框 102ms
         × 建立場館：略過座位圖後重新查詢，新場館出現在列表並被選定 109ms
         × [AWU-VENUE-WIZARD-001] 建立場館與座位圖後刷新列表座位數並選定該場館 86ms
         × [AWU-SEATMAP-ADD-001] 由場館列新增座位圖後刷新座位數並顯示該場館摘要 65ms
         × [AWU-VENUE-PARTIAL-002] 座位圖失敗後關閉，列表已有該場館且座位數為 0 72ms
         × [AWU-CREATE-RESULT-001] 既有場館座位圖結果不明，關閉後重新查詢列表與選定場館明細 87ms
         × [AWU-CREATE-RESULT-001] 建立場館流程的座位圖結果不明，關閉後重新查詢列表與選定場館明細 128ms
         × [AWU-CREATE-RESULT-001] 建立場館結果不明，關閉後重新查詢列表 83ms
         × [AWU-CREATE-RESULT-007] 結果不明且列表與明細刷新也失敗時顯示載入錯誤，重新整理可再次查詢 110ms
         × [AWU-CREATE-RESULT-004] '建立場館' 成功但 'getVenues' 失敗時關閉對話框並顯示載入錯誤 75ms
         × [AWU-CREATE-RESULT-004] '建立場館' 成功但 'getVenueById' 失敗時關閉對話框並顯示載入錯誤 74ms
         × [AWU-CREATE-RESULT-004] '新增座位圖' 成功但 'getVenues' 失敗時關閉對話框並顯示載入錯誤 61ms
         × [AWU-CREATE-RESULT-004] '新增座位圖' 成功但 'getVenueById' 失敗時關閉對話框並顯示載入錯誤 62ms
         × '同一場館再次查詢' 時，較舊的明細回應較晚抵達不得覆蓋 87ms
         × 較舊的列表回應較晚抵達不得覆蓋建立完成後的座位數 67ms
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-VENUE-LIST-003] 標題列有主要的「建立場館」與次要的「重新整理」，頁面沒有內嵌表單
    AssertionError: expected [ '重新整理' ] to deeply equal [ '建立場館', '重新整理' ]
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-EMPTY-001] 沒有場館時由空狀態開啟建立場館對話框
    AssertionError: expected '尚未建立任何場館' to contain '還沒有場館，建立第一個'
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 建立場館：略過座位圖後重新查詢，新場館出現在列表並被選定
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-VENUE-WIZARD-001] 建立場館與座位圖後刷新列表座位數並選定該場館
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-SEATMAP-ADD-001] 由場館列新增座位圖後刷新座位數並顯示該場館摘要
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-VENUE-PARTIAL-002] 座位圖失敗後關閉，列表已有該場館且座位數為 0
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-001] 既有場館座位圖結果不明，關閉後重新查詢列表與選定場館明細
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-001] 建立場館流程的座位圖結果不明，關閉後重新查詢列表與選定場館明細
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-001] 建立場館結果不明，關閉後重新查詢列表
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-007] 結果不明且列表與明細刷新也失敗時顯示載入錯誤，重新整理可再次查詢
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-004] '建立場館' 成功但 'getVenues' 失敗時關閉對話框並顯示載入錯誤
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-004] '建立場館' 成功但 'getVenueById' 失敗時關閉對話框並顯示載入錯誤
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-004] '新增座位圖' 成功但 'getVenues' 失敗時關閉對話框並顯示載入錯誤
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > [AWU-CREATE-RESULT-004] '新增座位圖' 成功但 'getVenueById' 失敗時關閉對話框並顯示載入錯誤
    Error: Cannot call trigger on an empty DOMWrapper.
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > '同一場館再次查詢' 時，較舊的明細回應較晚抵達不得覆蓋
    AssertionError: expected [ '111' ] to deeply equal [ '222' ]
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 較舊的列表回應較晚抵達不得覆蓋建立完成後的座位數
    AssertionError: 按鈕「建立場館」: expected undefined to be defined
     Test Files  1 failed (1)
          Tests  16 failed | 8 passed (24)
    ```
    - 說明：RED 前只先替場館列表的 el-table 加上測試用的 class="venue-table"（空殼），避免案例因找不到列而失敗。「改選另一個場館時舊回應不得覆蓋」與「重新整理頁面後場館列表仍保留」在 RED 時即通過（既有行為的回歸），不算本 task 的 RED。
  - GREEN 紀錄：
    ```
    $ docker compose exec -T web npm run test -- src/pages/admin/VenueListPage.test.ts
     ✓ src/pages/admin/VenueListPage.test.ts (24 tests) 3245ms
     Test Files  1 passed (1)
          Tests  24 passed (24)
    ```
  - 重構後重跑：N/A（GREEN 後沒有重構）
  - GREEN 之後的修正（全套測試與型別檢查發現）：
    - `npm run build`：`src/pages/admin/VenueListPage.test.ts(271,75): error TS2345: Argument of type 'string' is not assignable to parameter of type 'ProblemDetails'.` 改為 `new ApiError(400, { detail: '座位圖格式錯誤' })`。
    - `npm run test`：`Test Files  58 passed (58)`、`Tests  914 passed (914)`、`Errors  18 errors`（`TypeError: Cannot read properties of undefined (reading 'length')`，VenueListPage.vue 的 isEmpty，來源 `src/layouts/AdminLayout.test.ts`：automock 的 getVenues 回傳 undefined）。在該測試檔補上 getVenues 回傳空清單。
    - 修正後：`npm run test` 結束碼 0，`Test Files  58 passed (58)`、`Tests  914 passed (914)`；`npm run lint`、`npm run build` 結束碼 0。

## 5. 整合驗證

- [x] 5.1 更新 `web/build-checks/bundle-splitting.test.ts`：先執行 `npm run test:bundle` 記錄現況，再補齊元件對照表（含既有缺漏的 `el-pagination`）。BS-012 不在此檔，由 3.4 處理。
  - 預期 RED：未補對照表時 BS-006／BS-011 列出缺少的標籤。BS-006／007／011 的規則不放寬。
  - GREEN：`npm run test:bundle` 全部通過，首屏 gzip 不超過 200 kB。
  - 現況紀錄：（修改對照表之前；結束碼 1）
    ```
    $ docker compose exec -T web npm run test:bundle
         ✓ BS-001 首屏 JS gzip 總量不超過 200 kB 11ms
         × BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內 16ms
         × BS-006 使用集合與允許集合非空，使用目錄都有 index.mjs 143ms
         × BS-006 bundle 中的元件目錄都屬於允許集合 136ms
         × BS-006 與使用無關的 6 個元件既不在允許集合，也不在 bundle 153ms
         × BS-011 template 用到的元件與 v-loading 都進入 bundle 122ms
     FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
    AssertionError: expected [ …(19) ] to have a length of 20 but got 19
    - 20
    + 19
     FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 使用集合與允許集合非空，使用目錄都有 index.mjs
    Error: 標籤 對照表缺少：el-progress, el-pagination, el-dialog, el-radio-group, el-radio，請更新 build-checks 的對照表
     FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 bundle 中的元件目錄都屬於允許集合
    Error: 標籤 對照表缺少：el-progress, el-pagination, el-dialog, el-radio-group, el-radio，請更新 build-checks 的對照表
     FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 與使用無關的 6 個元件既不在允許集合，也不在 bundle
    Error: 標籤 對照表缺少：el-progress, el-pagination, el-dialog, el-radio-group, el-radio，請更新 build-checks 的對照表
     FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-011 template 用到的元件與 v-loading 都進入 bundle
    Error: 標籤 對照表缺少：el-progress, el-pagination, el-dialog, el-radio-group, el-radio，請更新 build-checks 的對照表
     Test Files  1 failed (1)
          Tests  5 failed | 20 passed (25)
    ```
  - RED 紀錄：同上一次執行（未補對照表時 BS-006／BS-011 列出缺少的 el-progress、el-pagination、el-dialog、el-radio-group、el-radio）。其中 BS-004 的失敗與本 change 無關，見下。
  - GREEN 紀錄：分兩次。第一次補齊對照表後 BS-006／007／011 與 BS-001 通過，只剩 BS-004。
    ```
    $ docker compose exec -T web npm run test:bundle
         ✓ BS-001 首屏 JS gzip 總量不超過 200 kB 8ms
         × BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內 11ms
     FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
    AssertionError: expected [ …(19) ] to have a length of 20 but got 19
    - 20
    + 19
     Test Files  1 failed (1)
          Tests  1 failed | 24 passed (25)
    ```
    - BS-004 既有失敗：測試與主規格 `openspec/specs/web-bundle-splitting/spec.md` 寫 20 個動態 import，`web/src/router/index.ts` 只有 19 個（`order-result` 已在 order-confirmation-page 改為 redirect）。本分支沒有修改 router 與該斷言（`git status --short web/src/router` 無輸出）。使用者於 2026-12-22 同意併入本 change：delta spec 更正 BS-004／005／014 的數字，斷言改為 19。第二次：
    ```
    $ docker compose exec -T web npm run test:bundle
     ✓ build-checks/bundle-splitting.test.ts (25 tests)
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```

- [x] 5.2 瀏覽器量測（design.md 決策 13 的替代驗證，使用者已於 2026-12-22 核准）：在本 change 目錄新增 `verify-layout.js`，於 1440、721、375px 對 AWU-NAV-CURRENT-001（樣式）、004 與 AWU-ADMIN-LAYOUT-001～003 輸出逐項 PASS／FAIL。
  - 資料前提：已切換到核准的主辦方；至少一個有座位圖的場館；同一頁有尚未開賣、販售中、已停售的活動各一筆，其中一筆有座位制與計數制票種。
  - 執行方式：以 claude-in-chrome 在 `https://localhost:5173`（本機沒有憑證檔時為 `http`）開啟同源頁面並執行腳本。Chrome 視窗縮不到 375px，因此腳本依序建立寬 1440／721／375px 的同源 iframe（一次一個，量完移除）載入目標頁，並以 `scrollbar-width: none` 隱藏捲軸，做法參考 `openspec/changes/archive/2026-10-10-admin-mobile-nav/measure-admin-nav.js`。展開票種清單與座位清單、開啟抽屜與兩種對話框，都由腳本在 iframe 的 `contentDocument` 內操作，等過場結束才量測，不送出表單；執行時分頁須保持在前景，否則過場會停住。腳本在背景執行並把結果存在頁面變數，再分批讀取，避免超過 `javascript_tool` 的 45 秒逾時。輸出 iframe 寬度、路徑、selector、命中數、實測值與期望值。
  - 假通過防護：每項在腳本中列出 selector 與最少命中數，未達數量、讀不到值，iframe 的 `innerWidth` 或 `clientWidth` 不等於指定寬度，或 iframe 實際 `pathname` 不等於目標路徑（例如被導向登入頁），一律 FAIL；未產生結果的組合也算 FAIL。
  - 量測內容：CURRENT-001 比較標示項與未標示項的 `font-weight`、底線寬度與顏色；LAYOUT-001 量不含內距的內容寬度；LAYOUT-002 量計算字級，並以向上合成後的實際背景色計算對比；溢出比較 `scrollWidth` 與 `clientWidth`；抽屜、建立場館與新增座位圖對話框都要量，並以外框座標確認在 iframe 視窗內。
  - 失敗能力：修改前版本的 CURRENT-001 與 LAYOUT-001 的兩個列表頁必須 FAIL（建立活動頁維持 1080px，修改前後都應 PASS）；完成後逐一注入過寬元素、12px 文字、低對比文字、抽屜移出視窗，未開啟抽屜就量測、iframe 寬度與指定值不同，以及載入其他路徑，對應斷言都必須 FAIL。
  - 修改前紀錄（須在 2.4 前執行）：
    > 2026-12-22，主 session 以 claude-in-chrome 在 `https://localhost:5173` 執行 `verify-layout.js`（inject 無、分頁前景；`EventListPage.vue`、`VenueListPage.vue`、`AdminLayout.vue` 尚未修改）。
    > 第一次為完整執行：`"total":49,"pass":6,"fail":43`，其中 28 項覆蓋層項目皆為 FAIL「沒有開啟 .el-drawer:not(.admin-nav-drawer)／.el-dialog（找不到入口、步驟按鈕或覆蓋層）」。當時 LAYOUT-001 量外框，三頁都是 1112px；改為不含內距後（見 design.md 決策 9）重跑三個頁面（部分執行，25215 ms），結果如下，其餘項目與第一次相同：
    > ```
    > FAIL CURRENT-001 1440 /admin/venues {"marked":[],"other":{"fontWeight":400,"borderWidth":2,"bord（截斷）
    > FAIL CURRENT-001 721 /admin/venues {"marked":[],"other":{"fontWeight":400,"borderWidth":2,"bord（截斷）
    > PASS CURRENT-004 721 /admin/venues scrollWidth=721、clientWidth=721
    > PASS CURRENT-004 721 /admin/events scrollWidth=721、clientWidth=721
    > FAIL LAYOUT-001 1440 /admin/venues 1080px
    > FAIL LAYOUT-001 1440 /admin/events 1080px
    > PASS LAYOUT-001 1440 /admin/events/new 1080px
    > FAIL LAYOUT-002-font 1440／721／375 /admin/venues 1200 處：span.seat-chip「黃2A區-91」 12px …
    > PASS LAYOUT-002-contrast 1440／721／375 /admin/venues 沒有違反
    > FAIL LAYOUT-002-font 與 -contrast 1440／721／375 /admin/events 缺少：.el-tag「尚未開賣」 0/1、.el-tag「販售中」 0/1、.el-tag「已停售」 0/1
    > FAIL LAYOUT-003 375 /admin/venues scrollWidth=592、clientWidth=375
    > PASS LAYOUT-003 375 /admin/events scrollWidth=375、clientWidth=375
    > ```
  - 失敗能力紀錄：
    > 2026-12-22，主 session 以現有資料執行，`inject` 與 `widths`／`scopes` 如各列。`wide-element`、`overlay-offscreen` 只影響 LAYOUT-003（僅 375px 量測），故用 375px。（輸出中的 `=` 因工具限制以 `:` 顯示）
    > ```
    > small-text 1440 -> FAIL LAYOUT-002-font 1440 /admin/venues 1 處：p「注入的測試文字」 12px
    > low-contrast 1440 -> FAIL LAYOUT-002-contrast 1440 /admin/venues 1 處：p「注入的測試文字」 1.59:1
    > skip-open 1440 -> FAIL LAYOUT-002-font 1440 ticket-drawer 沒有開啟 .el-drawer:not(.admin-nav-drawer)（找不到入口、步驟按鈕或覆蓋層）
    >                   FAIL LAYOUT-002-contrast 1440 ticket-drawer（同上）
    > wrong-width 1440 -> FAIL CURRENT-001、LAYOUT-001、LAYOUT-002-font、LAYOUT-002-contrast：innerWidth:1450、clientWidth:1450，應為 1440
    > wrong-path 1440 -> FAIL CURRENT-001、LAYOUT-001、LAYOUT-002-font、LAYOUT-002-contrast：pathname:/，應為 /admin/venues
    > wide-element 375 -> FAIL LAYOUT-003 375 /admin/venues scrollWidth:3016、clientWidth:375
    > overlay-offscreen 375 -> FAIL LAYOUT-003 375 ticket-drawer {"left":375,"right":750,"top":0,"bottom":900,"bodyScrollWidth":375,"bodyClientWidth":375,"pageOverflow":false}
    > 對照（無注入）375 -> PASS LAYOUT-003 375 /admin/venues scrollWidth:375、clientWidth:375
    > 對照（無注入）375 -> PASS LAYOUT-003 375 ticket-drawer {"left":0,"right":375,"top":0,"bottom":900,"bodyScrollWidth":375,"bodyClientWidth":375,"pageOverflow":false}
    > ```
  - 完成後紀錄：
    > 2026-12-22 第一次完整執行（無注入，73722 ms）：49 項中 43 PASS、6 FAIL。6 項都是資料前提不足（目前主辦方沒有尚未開賣的活動），補資料後須重跑。
    > ```
    > FAIL LAYOUT-002-font 1440／721／375 /admin/events hits 74 / 1 缺少：.el-tag「尚未開賣」 0/1
    > FAIL LAYOUT-002-contrast 1440／721／375 /admin/events hits 80 / 1 缺少：.el-tag「尚未開賣」 0/1
    > ```
    > 2026-12-22 第二次完整執行（已補「測試活動尚未開賣」，含 2 個座位制與 1 個計數制票種；76871 ms）：44 PASS、5 FAIL。
    > ```
    > FAIL LAYOUT-002-font 1440／721／375 /admin/events 53 處：span「建立票種」 12px | span「銷售報表」 12px | div.cell「票種名稱／分區代碼」 12px | div.cell「票價」 12px | div.cell「模式」 12px | div.cell「可售總量」 12px
    > FAIL LAYOUT-002-contrast 375 ticket-drawer 1 處：span「建立」 2.03:1
    > FAIL LAYOUT-003 375 ticket-drawer {"left":375,"right":750,"top":0,"bottom":900,"bodyScrollWidth":375,"bodyClientWidth":375,"pageOverflow":false}
    > ```
    > - 字級 3 項是實作缺陷（第一次執行時被「缺少標籤」的訊息蓋過），即修正前的 RED：`EventListPage.vue` 的操作按鈕、票種重試按鈕與展開票種表用了 `size="small"`（12px）。已移除並把操作欄由 210 加寬為 220px。
    > - 抽屜 2 項：抽屜仍在進場起點（left 375）且按鈕為載入中，當時同時在執行 Seeder 測試與 lint。未修改抽屜程式碼；單獨重跑後通過，推定是負載拖慢過場所致，未另外重現。
    >
    > 第三次完整執行（修正後，期間沒有同時執行其他工作；75481 ms）：49 項全部 PASS。（輸出中的 `=` 因工具限制以 `:` 顯示）
    > ```
    > true 75481 total 49 pass 49
    > PASS CURRENT-001 1440、721 /admin/venues marked:[場館管理 fontWeight 700 borderWidth 2 solid] hits 1/1
    > PASS CURRENT-004 721 /admin/venues、/admin/events scrollWidth:721、clientWidth:721 hits 4/4
    > PASS LAYOUT-001 1440 /admin/venues 1280px、/admin/events 1280px、/admin/events/new 1080px
    > PASS LAYOUT-002-font 1440、721、375 /admin/venues 沒有違反 hits 1243；/admin/events 沒有違反 hits 99
    > PASS LAYOUT-002-contrast 1440、721、375 /admin/venues 沒有違反 hits 1243；/admin/events 沒有違反 hits 106
    > PASS LAYOUT-002-font／-contrast 1440、721、375 ticket-drawer hits 12／8、venue-dialog-step1 4／4、venue-dialog-step2 19／19、seatmap-dialog 16／16，皆沒有違反
    > PASS LAYOUT-003 375 /admin/venues、/admin/events scrollWidth:375、clientWidth:375
    > PASS LAYOUT-003 375 ticket-drawer {"left":0,"right":375,"top":0,"bottom":900,"bodyScrollWidth":375,"bodyClientWidth":375,"pageOverflow":false}
    > PASS LAYOUT-003 375 venue-dialog-step1 left 16 right 359 top 135 bottom 356；step2 與 seatmap-dialog left 16 right 359 top 135 bottom 650.21875；三者 bodyScrollWidth 311、bodyClientWidth 311、pageOverflow false
    > ```

- [x] 5.3 真實瀏覽器操作：建立場館（含略過、座位圖失敗後重試）、新增座位圖、連續建立兩個分區票種與一個計數制票種，並只用鍵盤完成一次票種建立；AWU-TICKET-ZONE-009（決策 13 例外）：準備 A、C、D 可選而 B 已建立的活動，以真實按鍵聚焦 A 後連按三次右方向鍵，每次讀取選取值，依序必須為 C、D、A，其他結果（含讀不到值、選到 B）一律判為失敗；數字以頁面文字與 DB 核對，確認 console 沒有錯誤。TDD：N/A（人工操作驗證，除 AWU-TICKET-ZONE-009 的方向鍵外，行為已由 2～4 的測試覆蓋）。
  - 完成紀錄：2026-12-22，主 session 以 claude-in-chrome 操作（主辦方「大紅」，使用者已同意在開發 DB 建立測試資料）。
    - 建立場館：「測試場館甲」A～D 各 1～10，訊息「場館與座位圖建立成功，共 40 個座位」。
    - 座位圖失敗後重試：「測試場館乙」第一次座位圖請求以 patch `window.fetch` 回 500，對話框顯示「場館「測試場館乙」已建立，座位圖尚未建立」且輸入保留；按「重試建立座位圖」回 201，場館 POST 只有一次。
    - 略過座位圖與新增座位圖：「測試場館丙」略過後座位數 0，再以「新增座位圖」建立 V 1～100，列表變 100。
    - 票種（全程鍵盤，事件皆 `isTrusted`）：Tab 到「建立票種」→ Enter → 方向鍵選 B → Tab → 1200 → Enter；接著 A 區 1500；再以 Space 切到計數制建立「測試站票」800 元、50 張；Esc 關閉後焦點回到「建立票種」按鈕。
    - AWU-TICKET-ZONE-009（B 已建立，A、C、D 可選）：
      ```
      start INPUT|radio|A|checked:A
      ArrowRight(trusted) -> INPUT|radio|C|checked:C
      ArrowRight(trusted) -> INPUT|radio|D|checked:D
      ArrowRight(trusted) -> INPUT|radio|A|checked:A
      ```
    - DB 核對：
      ```
       測試場館丙 |    1 |   100 | V
       測試場館乙 |    1 |   100 | A
       測試場館甲 |    1 |    40 | A,B,C,D
       測試活動尚未開賣 | B        | 1200.00 |    | t
       測試活動尚未開賣 | A        | 1500.00 |    | t
       測試活動尚未開賣 | 測試站票 |  800.00 | 50 | f
      ```
    - console：`No console errors or exceptions found for this tab.`

- [x] 5.4 hardener 最終檢查：程式碼全部完成後，對 `VenueRepository`、`GetVenuesHandler`、`AdminVenuesController` 套用檢查清單；發現缺口依 TDD 補測試與實作。
  - 完成紀錄：2026-12-22，沒有發現缺口，未修改後端程式碼。
    - 輸入驗證：端點沒有 body 與 query；`organizerId` 只來自 Claim，缺少或不合法時 Controller 回 403，不進入查詢。
    - 權限：沿用 Controller 的 policy，Handler 不重複檢查。
    - N+1：無，兩個數字是同一句 SQL 的相關子查詢；`AsNoTracking`。
    - 悲觀鎖：不需要，唯讀統計，不作為寫入判斷依據。
    - 回傳契約：Repository 查無資料回空集合；CancellationToken 由 Controller 傳到 `ToListAsync`；技術性例外往外拋；沒有新增日誌。

- [x] 5.5 全套驗證：後端全部測試專案、`npm run lint`、`npm run test`、`npm run build`、`npm run test:bundle`、`openspec validate admin-venue-event-ux`。MODIFIED Requirement 中未變更且未在 2～4 列出編號的既有情境，由此處的全套測試回歸。TDD：N/A（回歸驗證）。
  - 完成紀錄（逐專案摘要行）：
    > 2026-12-22。後端測試後沒有再修改後端程式碼；前端指令在最後一次修改 `EventListPage.vue` 之後執行。
    > ```
    > Passed!  - Failed:     0, Passed:   153, Skipped:     0, Total:   153, Duration: 119 ms - ProjectC.Domain.Tests.dll (net10.0)
    > Passed!  - Failed:     0, Passed:   633, Skipped:     0, Total:   633, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    > Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    > Passed!  - Failed:     0, Passed:   312, Skipped:     0, Total:   312, Duration: 1 m 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    > Passed!  - Failed:     0, Passed:  1001, Skipped:     0, Total:  1001, Duration: 3 m 54 s - ProjectC.WebApi.Tests.dll (net10.0)
    > Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 8 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    > npm run test: Test Files  58 passed (58) / Tests  914 passed (914)，exit 0
    > npm run lint: exit 0；npm run build: ✓ built in 2.77s，exit 0
    > npm run test:bundle: Test Files  1 passed (1) / Tests  25 passed (25)，exit 0
    > openspec validate: Change 'admin-venue-event-ux' is valid
    > ```

- [x] 5.6 審查修正：再次送出被前端檢查擋下時清除前一次的 API 錯誤（結果不明的提醒除外）；剛建立的場館在列表刷新失敗或未完成時，座位圖標題改用明細的名稱，名稱未知時不顯示空括號。
  - 測試：`SeatMapCreateDialog.test.ts`、`VenueCreateDialog.test.ts`、`VenueListPage.test.ts`。
  - RED（2026-12-22，修改正式程式碼前；`docker compose exec -T web npx vitest run` 加上述三檔，輸出去除色碼，過長的 Received 以 … 截斷）：
    > ```
    > FAIL src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 再次送出被前端檢查擋下時，不留下前一次的 API 錯誤
    > Expected: "請求過於頻繁"
    > Received: "新增座位圖場館 B請求過於頻繁手動新增的座位未填完整…"
    > FAIL src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > 再次送出被前端檢查擋下時，不留下前一次的 API 錯誤
    > Expected: "請求過於頻繁"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立請求過於頻繁場館名稱下一步手動新增的座位未填完整…"
    > FAIL src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 建立後列表刷新失敗時，座位圖標題改用明細的場館名稱
    > Expected: "座位圖（場館 N）"
    > Received: "座位圖（）"
    > FAIL src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 列表與明細都還沒有場館名稱時，座位圖標題不顯示空括號
    > Expected: "座位圖"
    > Received: "座位圖（）"
    > Test Files  3 failed (3) / Tests  4 failed | 60 passed (64)
    > ```
    前兩個斷言是 `not.toContain`，Expected 列出的是不應出現的文字。
  - GREEN（同一命令，另加兩個「仍保留可能已建立的提醒」測試）：`Test Files  3 passed (3) / Tests  66 passed (66)`。
  - 「保留提醒」的兩個測試在修改前就會通過，改以暫時移除 `if (!hasUnknownResult.value)` 條件驗證（手動備份與還原，未使用腳本），還原後以下方全套測試重跑：
    > ```
    > FAIL src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒
    > Expected: "座位圖可能已建立"
    > Received: "新增座位圖場館 B手動新增的座位未填完整…"
    > FAIL src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > 結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒
    > Expected: "座位圖可能已建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立場館名稱下一步手動新增的座位未填完整…"
    > Test Files  2 failed | 1 passed (3) / Tests  2 failed | 64 passed (66)
    > ```
  - 重構：N/A。
  - 前端全套重跑（取代 5.5 的前端數字；後端未再修改）：
    > ```
    > 第 1 次 npm run test: Test Files  1 failed | 57 passed (58) / Tests  1 failed | 919 passed (920)
    >   FAIL src/layouts/AdminLayout.test.ts > AdminLayout > [ADMIN-REDEEM-NAV-ENTRY] 非 Admin 的 Organizer 成員點擊「票券核銷」選單後導覽至 /admin/redeem
    > 單獨重跑 AdminLayout.test.ts: Tests  28 passed (28)
    > 第 2～4 次 npm run test: 皆為 Test Files  58 passed (58) / Tests  920 passed (920)
    > npm run lint: exit 0；npm run build: ✓ built in 2.30s；npm run test:bundle: Tests  25 passed (25)
    > ```
    第 1 次的失敗沒有擷取到斷言訊息；該測試等待非同步導覽，推測是高負載下超過 `vi.waitFor` 預設的 1 秒，未證實。

- [x] 5.7 審查修正（第二輪）：座位圖結果不明時不再顯示「座位圖尚未建立」；建立場館結果不明後返回上一步仍保留提醒；略過的確認框重複開啟時只建立一個場館。
  - 測試：`VenueCreateDialog.test.ts`（AWU-CREATE-RESULT-001 補斷言，另加兩個測試）。
  - RED（修改正式程式碼前；`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts`，擷取失敗名稱、訊息與摘要行）：
    > ```
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 建立場館結果不明後返回上一步再回來，仍保留「可能已建立」的提醒
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加…' to contain '場館可能已建立'
    > Expected: "場館可能已建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增上一步略過座位圖建立"
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 略過的確認框重複開啟且都確認時，只建立一個場館
    > AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'網路中斷'時提示可能已建立，關閉後通知刷新
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'504'時提示可能已建立，關閉後通知刷新
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立未…' not to contain '座位圖尚未建立'
    > Expected: "座位圖尚未建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試場館名稱下一步分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增重試建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  4 failed | 22 passed (26)
    > ```
  - GREEN（同一命令）：
    > ```
    >  Test Files  1 passed (1)
    >       Tests  26 passed (26)
    > ```
  - 重構：N/A。
  - 還原驗證（涵蓋 5.6 與 5.7，`scripts/verify-test-evidence.sh mutate` 一次一個改動）。腳本以 dotnet 的 `Failed!` 摘要行判定，對 Vitest 一律回 exit 2 與「視為環境或編譯錯誤」；是否成立以下列失敗測試與斷言為準。改動內容跨行時，紀錄只擷取到第一行，依序為：①②移除／改為無條件清除 `SeatMapCreateDialog` 的 API 錯誤，③④ `VenueCreateDialog.handleSubmit` 同樣兩種改動，⑤ `goBack` 改為無條件清除，⑥移除確認後的重新檢查，⑦一律顯示「座位圖尚未建立」，⑧移除明細名稱備援，⑨一律顯示括號：
    > ```
    > --- SeatMapCreateDialog
    > mutation: if (!hasUnknownResult.value) errorMessage.value = '' -> 
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapCreateDialog.test.ts
    >  FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 再次送出被前端檢查擋下時，不留下前一次的 API 錯誤
    > AssertionError: expected '新增座位圖場館 B請求過於頻繁手動新增的座位未填完整分區代碼起始號碼結束號…' not to contain '請求過於頻繁'
    > Expected: "請求過於頻繁"
    > Received: "新增座位圖場館 B請求過於頻繁手動新增的座位未填完整分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增移除此列未填完整新增一列建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 15 passed (16)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- SeatMapCreateDialog
    > mutation: if (!hasUnknownResult.value) errorMessage.value = '' -> errorMessage.value = ''
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapCreateDialog.test.ts
    >  FAIL  src/pages/admin/SeatMapCreateDialog.test.ts > SeatMapCreateDialog > 結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒
    > AssertionError: expected '新增座位圖場館 B手動新增的座位未填完整分區代碼起始號碼結束號碼加入分區號…' to contain '座位圖可能已建立'
    > Expected: "座位圖可能已建立"
    > Received: "新增座位圖場館 B手動新增的座位未填完整分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增移除此列未填完整新增一列建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 15 passed (16)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueCreateDialog
    > mutation:   // 結果不明的提醒在下一次請求送出前仍然成立，不隨前端檢查清除
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > 再次送出被前端檢查擋下時，不留下前一次的 API 錯誤
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立請…' not to contain '請求過於頻繁'
    > Expected: "請求過於頻繁"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立請求過於頻繁場館名稱下一步手動新增的座位未填完整分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增移除此列未填完整新增一列重試建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueCreateDialog
    > mutation:   // 結果不明的提醒在下一次請求送出前仍然成立，不隨前端檢查清除
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > 結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立場館名稱下一步手動…' to contain '座位圖可能已建立'
    > Expected: "座位圖可能已建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立場館名稱下一步手動新增的座位未填完整分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增移除此列未填完整新增一列重試建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueCreateDialog
    > mutation: function goBack(): void {
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 建立場館結果不明後返回上一步再回來，仍保留「可能已建立」的提醒
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加…' to contain '場館可能已建立'
    > Expected: "場館可能已建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館名稱下一步分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增上一步略過座位圖建立"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueCreateDialog
    > mutation: if (!isConfirmed || isSubmitting.value || createdVenueId.value) return -> if (!isConfirmed) return
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 兩步驟 > 略過的確認框重複開啟且都確認時，只建立一個場館
    > AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueCreateDialog
    > mutation: isSeatMapResultUnknown ? '' :  -> 
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueCreateDialog.test.ts
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'網路中斷'時提示可能已建立，關閉後通知刷新
    >  FAIL  src/pages/admin/VenueCreateDialog.test.ts > VenueCreateDialog 座位圖建立失敗 > [AWU-CREATE-RESULT-001] 建立座位圖'504'時提示可能已建立，關閉後通知刷新
    > AssertionError: expected '建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立未…' not to contain '座位圖尚未建立'
    > Expected: "座位圖尚未建立"
    > Received: "建立場館1. 場館名稱2. 座位圖場館「場館 A」已建立，座位圖尚未建立未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試場館名稱下一步分區代碼起始號碼結束號碼加入分區號碼範圍席數操作A1~22刪除總席數：2手動新增重試建立座位圖"
    >  Test Files  1 failed (1)
    >       Tests  2 failed | 24 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueListPage
    > mutation: ?? selectedVenueDetailName.value -> ?? ''
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueListPage.test.ts
    >  FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 建立後列表刷新失敗時，座位圖標題改用明細的場館名稱
    > AssertionError: expected '座位圖' to be '座位圖（場館 N）' // Object.is equality
    > Expected: "座位圖（場館 N）"
    > Received: "座位圖"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > --- VenueListPage
    > mutation: <template v-if="selectedVenueName"> -> <template v-if="true">
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/VenueListPage.test.ts
    >  FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 建立入口與對話框 > 列表與明細都還沒有場館名稱時，座位圖標題不顯示空括號
    > AssertionError: expected '座位圖（）' to be '座位圖' // Object.is equality
    > Expected: "座位圖"
    > Received: "座位圖（）"
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 25 passed (26)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > exit 2
    > 還原後 sha1 與 mutation 前相同
    > ```
  - 前端全套（取代 5.5、5.6 的前端數字；後端未再修改）：
    > ```
    > $ docker compose exec -T -e NO_COLOR=1 web npm run test（第 1 次） exit 0
    >  Test Files  58 passed (58)
    >       Tests  922 passed (922)
    >    Start at  08:00:29
    >    Duration  28.65s (transform 160.49s, setup 0ms, import 278.76s, tests 119.21s, environment 94.40s)
    > $ docker compose exec -T -e NO_COLOR=1 web npm run test（第 2 次） exit 0
    >  Test Files  58 passed (58)
    >       Tests  922 passed (922)
    >    Start at  08:00:59
    >    Duration  28.57s (transform 159.96s, setup 0ms, import 278.22s, tests 124.05s, environment 94.76s)
    > $ docker compose exec -T -e NO_COLOR=1 web npm run test（第 3 次） exit 0
    >  Test Files  58 passed (58)
    >       Tests  922 passed (922)
    >    Start at  08:01:29
    >    Duration  29.37s (transform 159.60s, setup 0ms, import 281.17s, tests 124.77s, environment 94.76s)
    > ```
    `npm run lint` exit 0；`npm run build` exit 0（✓ built in 2.40s）；`npm run test:bundle` exit 0（Test Files  1 passed (1) / Tests  25 passed (25)）。build 與 test:bundle 之後只修改了測試檔的逾時設定。
  - 5.6 記錄的 `[ADMIN-REDEEM-NAV-ENTRY]` 單次失敗：原始斷言訊息未擷取，無法補回，原因仍未確認。為嘗試重現，三組全套同時執行一次、單獨執行該測試 12 個並行共兩回（24 次皆 `Tests  1 passed | 27 skipped (28)`），都沒有再失敗。三組全套同時執行時另有 `lazyRoutes.test.ts` [BS-005]（`Error: Test timed out in 30000ms.`）與 `VenueCreateDialog.test.ts` [AWU-VENUE-WIZARD-001]（`Error: Test timed out in 5000ms.`）逾時；後者已比照其他測試檔設為 30 秒，前者只在這種刻意加重的負載下出現，未處理。

- [x] 5.8 審查修正（第三輪，使用者核准）：選分區後清除「請選擇分區」；批次表單可用 Enter 加入；補上較晚抵達的票種查詢不得影響新狀態的測試。
  - 測試：`TicketTypeDrawer.test.ts`、`SeatMapEditor.test.ts`、`EventListPage.test.ts`。
  - RED（修改正式程式碼前；`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/{TicketTypeDrawer,SeatMapEditor,EventListPage}.test.ts`）：
    > ```
    >  FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > 「加入」是批次表單的 submit 按鈕，點一次只加入一筆
    > AssertionError: expected 'button' to be 'submit' // Object.is equality
    > Expected: "submit"
    > Received: "button"
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > 選擇分區後「請選擇分區」的錯誤消失
    > AssertionError: expected '建立票種演唱會 A是否綁座位分區A · 1 席請選擇分區票價NT$請輸入票…' not to contain '請選擇分區'
    > Expected: "請選擇分區"
    > Received: "建立票種演唱會 A是否綁座位分區A · 1 席請選擇分區票價NT$請輸入票價建立"
    >  Test Files  2 failed | 1 passed (3)
    >       Tests  2 failed | 88 passed (90)
    > ```
  - 較晚抵達的查詢：正式程式碼原本就正確，只缺測試，沒有 RED；以下方移除檢查的 mutation 證明測試會失敗。
  - 作法：不把分區規則改為 `change` 觸發，因為建立成功後清空分區也會觸發驗證而誤顯示錯誤（下方第二個 mutation 即此情況，由新增測試「建立成功清空分區後不顯示「請選擇分區」」擋下）。
  - 還原驗證與 mutation（`scripts/verify-test-evidence.sh mutate`，一次一個；測試命令皆為 `docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/<檔>`；腳本只認 dotnet 的失敗摘要，因此對 Vitest 顯示「沒有測試失敗摘要」，以列出的失敗測試為準；`restored` 為還原後 sha1sum 相同）：
    > ```
    > $ mutate --file web/src/pages/admin/TicketTypeDrawer.vue --from ' @change="formRef?.clearValidate('zoneCode')"' --to '' -- vitest run TicketTypeDrawer.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 分區載入與選取 > 選擇分區後「請選擇分區」的錯誤消失
    > AssertionError: expected '建立票種演唱會 A是否綁座位分區A · 1 席請選擇分區票價NT$請輸入票…' not to contain '請選擇分區'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 37 passed (38)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/TicketTypeDrawer.vue --from 'zoneCode: [requiredRule('請選擇分區')]' --to 'zoneCode: [{ ...requiredRule('請選擇分區'), trigger: 'change' as const }]' -- vitest run TicketTypeDrawer.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 建立成功清空分區後不顯示「請選擇分區」
    > AssertionError: expected '建立票種演唱會 A是否綁座位分區A · 1 席B · 1 席請選擇分區票價…' not to contain '請選擇分區'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 37 passed (38)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/TicketTypeDrawer.vue --from '    if (sequence !== requestSequence) return
    >     applyTicketTypes(ticketTypes)' --to '    applyTicketTypes(ticketTypes)' -- vitest run TicketTypeDrawer.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 活動 A 建立後的重新查詢在改開活動 B 後才成功時，不影響活動 B
    > AssertionError: expected [ 'A · 1 席 已建立 NT$1,200' ] to deeply equal [ 'A · 1 席' ]
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 37 passed (38)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/TicketTypeDrawer.vue --from '    if (sequence !== requestSequence) return
    >     loadError.value = toErrorMessage(error, '載入票種清單失敗')' --to '    loadError.value = toErrorMessage(error, '載入票種清單失敗')' -- vitest run TicketTypeDrawer.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > 活動 A 建立後的重新查詢在改開活動 B 後才失敗時，不影響活動 B
    > AssertionError: expected '建立票種演唱會 B查詢票種失敗重試是否綁座位分區A · 1 席票價NT$建立' not to contain '查詢票種失敗'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 37 passed (38)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/EventListPage.vue --from '    if (requestSequence === ticketTypesRequestSequence[eventId]) {
    >       ticketTypesByEvent[eventId] = ticketTypes' --to '    if (requestSequence) {
    >       ticketTypesByEvent[eventId] = ticketTypes' -- vitest run EventListPage.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 展開列較早的查詢在建立票種後才成功時，不蓋掉剛建立的票種
    > AssertionError: expected '票種名稱／分區代碼票價模式可售總量尚無票種' to contain '新分區'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 38 passed (39)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/EventListPage.vue --from '    if (requestSequence === ticketTypesRequestSequence[eventId]) {
    >       ticketTypesErrorByEvent[eventId]' --to '    if (requestSequence) {
    >       ticketTypesErrorByEvent[eventId]' -- vitest run EventListPage.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 展開列較早的查詢在建立票種後才失敗時，不蓋掉剛建立的票種
    > AssertionError: expected '查詢票種失敗重試' to contain '新分區'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 38 passed (39)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/SeatMapEditor.vue --from '<el-button native-type="submit">加入' --to '<el-button @click="handleAddBatch">加入' -- vitest run SeatMapEditor.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > 「加入」是批次表單的 submit 按鈕，點一次只加入一筆
    > AssertionError: expected 'button' to be 'submit' // Object.is equality
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 13 passed (14)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > $ mutate --file web/src/pages/admin/SeatMapEditor.vue --from '<el-button native-type="submit">加入' --to '<el-button native-type="submit" @click="handleAddBatch">加入' -- vitest run SeatMapEditor.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 批次產生 > 「加入」是批次表單的 submit 按鈕，點一次只加入一筆
    > AssertionError: expected '分區代碼起始號碼結束號碼請輸入分區代碼加入分區號碼範圍席數操作A1~100…' not to contain '請輸入分區代碼'
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 13 passed (14)
    > 結果：沒有測試失敗摘要，視為環境或編譯錯誤
    > restored
    > ```
  - GREEN 與全套（`npx vitest run`；`npm run lint`、`npm run build` 皆 exit 0）：
    > ```
    >  Test Files  58 passed (58)
    >       Tests  929 passed (929)
    > exit=0
    > ```
    `npm run test:bundle`：
    > ```
    >  Test Files  1 passed (1)
    >       Tests  25 passed (25)
    > ```
  - 重構後重跑：N/A（GREEN 後沒有重構）。
  - 真實瀏覽器（claude-in-chrome，`https://localhost:5173`，未送出任何建立）：分區代碼輸入 Z 按 Enter，表格出現一筆「Z 1~100 100」；輸入 Y、結束號碼改 50 後在該欄按 Enter，加入「Y 1~50 50」；輸入 X 點「加入」只加入一筆。抽屜未填送出顯示「請選擇分區,請輸入票價」，選分區後只剩「請輸入票價」。
  - 後端未修改，未重跑後端測試。

- [x] 5.9 審查修正（第四輪）：販售期間在瀏覽器折成 2～3 行，不符合 AWU-EVENT-SALES-008、AWU-EVENT-TIME-001 的一行要求；活動列表改為依內容分配欄寬，時間與操作欄不折行。
  - TDD：N/A，jsdom 不計算版面，測不出折行。文字格式仍由既有的 Vitest 測試涵蓋；此處以 `verify-layout.js` 新增的 `SALES-008-line` 補充量測（design.md 決策 13 的例外範圍不變）。每列及 4 種代入文案（含跨年與未設定停售時間）都須為 1 行且不超出儲存格。
  - 修改前（部分執行，inject 無，1440／375 的 /admin/events）：
    > ```
    > {"done":true,"inject":null,"isPartial":true,"durationMs":7617,"total":8,"pass":6,"fail":2,"failed":["SALES-008-line 1440 /admin/events","SALES-008-line 375 /admin/events"]}
    > FAIL SALES-008-line 1440 /admin/events 「2027/05/01 12:00 – 未設定（活動開始時停售）」3 行、超出 -0.7px | 「12/22 00:00 – 12/23 00:00」2 行、超出 -14.7px | 「12/22 00:00 – 12/23 00:00」2 行、超出 -14.7px | 「12/22 00:00 – 12/24 00:00」2 行、超出 -14.7px | 「12/01 00:00 – 12/02 00:00」2 行、超出 -14.7px | 「12/22 00:00 – 12/23 00:00」2 行、超出 -14.7px | 「2026/12/30 10:00 – 2027/01/02 10:00」2 行、超出 -18.2px | 「未設定 – 未設定（活動開始時停售）」2 行、超出 -4.4px | 「2026/12/30 10:00 – 未設定（活動開始時停售）」3 行、超出 -0.7px
    > ```
  - 修改後（最終版腳本完整執行；`=` 因工具限制以 `:` 顯示，LAYOUT-003 覆蓋層數值為截取）：
    > ```
    > {"done":true,"inject":null,"isPartial":false,"wasHidden":false,"durationMs":82729,"total":52,"pass":52,"fail":0,"failed":[]}
    > PASS CURRENT-004 721 /admin/venues scrollWidth:721、clientWidth:721
    > PASS CURRENT-004 721 /admin/events scrollWidth:721、clientWidth:721
    > PASS LAYOUT-003 375 /admin/venues scrollWidth:375、clientWidth:375
    > PASS LAYOUT-003 375 /admin/events scrollWidth:375、clientWidth:375
    > PASS SALES-008-line 1440 /admin/events 5 列與 4 種文案皆 1 行
    > PASS SALES-008-line 721 /admin/events 5 列與 4 種文案皆 1 行
    > PASS SALES-008-line 375 /admin/events 5 列與 4 種文案皆 1 行
    > ```
  - 失敗能力：
    > ```
    > {"done":true,"inject":"wrap-sales-window","isPartial":true,"wasHidden":false,"durationMs":10461,"total":12,"pass":9,"fail":3,"failed":["SALES-008-line 1440 /admin/events","SALES-008-line 721 /admin/events","SALES-008-line 375 /admin/events"]}
    > ```
  - 量測腳本修正：修改期間有兩次完整執行為 50 PASS、2 FAIL（`LAYOUT-002-contrast` 1440 與 721 的 ticket-drawer，「建立」2.03:1，耗時 123375 ms 與 143005 ms）。實測按鈕在載入遮罩消失後約 100ms 內，背景由 rgb(176, 183, 185) 過場到 rgb(97, 111, 114)，腳本在遮罩消失後立即量測會取到中間值；分頁當時是否離開前景未記錄，因此無法確定是否也有影響。腳本改為遮罩消失後再等過場，並輸出 `wasHidden`，為 true 時結果不可採信。產品程式碼未因此修改。
  - 測試調整：自動欄寬時 Element Plus 把表頭放進同一個 table，全套測試曾因此失敗：
    > ```
    > FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 活動列表：場館名稱 > [AWU-EVENT-VENUE-002] mount_WhenEventListFailsButVenuesLoad_ShowsListErrorOnly
    > AssertionError: expected [ DOMWrapper{ …(3) } ] to have a length of +0 but got 1
    > ```
    選取器改為只數資料列（`tr.el-table__row`）。以 `verify-test-evidence.sh mutate` 在列表載入失敗時塞入一筆假活動，確認新斷言仍會失敗，還原後 sha1 皆為 4f0ab53fd2d67f2cb637b859ca2122ce36ecba9a：
    > ```
    > FAIL  … [AWU-EVENT-VENUE-002] mount_WhenEventListFailsButVenuesLoad_ShowsListErrorOnly
    > AssertionError: expected [ DOMWrapper{ …(3) } ] to have a length of +0 but got 1
    > FAIL  … [AWU-EVENT-PAGE-004] 換頁請求失敗時頁碼退回前一頁，列表保留前一頁資料並顯示錯誤提示
    > FAIL  … [AWU-EVENT-PAGE-007] 換頁失敗後由保留的列開啟，抽屜對應前一頁該列的活動
    > Tests  3 failed | 36 passed (39)
    > ```
  - 完成後：前端全套 `Test Files  58 passed (58)`、`Tests  929 passed (929)`；lint、build exit 0；`test:bundle` `Tests  25 passed (25)`；`openspec validate` valid。後端未修改。

- [x] 5.10 審查修正（第五輪）：活動列未展開時在抽屜建立票種且結果不明，之後展開沿用抽屜當時查到的清單，不符合 AWU-CREATE-RESULT-003「尚未展開者於展開時查詢」；同時修正抽屜的「可能已建立」提示被前端驗證擋下時就消失。
  - 做法：在抽屜送出過建立的活動，之後每次展開都重新查詢；其他活動維持「收合再展開不重複查詢」。提示改為驗證通過、真正送出下一筆前才清除（與場館、座位圖對話框一致）。
  - RED（正式程式碼修改前；`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/EventListPage.test.ts src/pages/admin/TicketTypeDrawer.test.ts`）：展開後仍是舊清單、提示已消失，皆為目標行為不符。
    > ```
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] '從未展開過'的活動在結果不明後展開時重新查詢，不沿用抽屜當時查到的清單
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] '展開後已收合'的活動在結果不明後展開時重新查詢，不沿用抽屜當時查到的清單
    > AssertionError: expected '票種名稱／分區代碼票價模式可售總量尚無票種' to contain '較晚完成的票種'
    > Expected: "較晚完成的票種"
    > Received: "票種名稱／分區代碼票價模式可售總量尚無票種"
    >  ❯ src/pages/admin/EventListPage.test.ts:730:35
    >     728|     await toggleExpand(wrapper)
    >     729|
    >     730|     expect(expandedText(wrapper)).toContain('較晚完成的票種')
    >        |                                   ^
    >     731|   })
    >     732|
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] 抽屜的重新查詢尚未回應時展開，仍以展開時的查詢為準
    > AssertionError: expected '票種名稱／分區代碼票價模式可售總量尚無票種' to contain '較晚完成的票種'
    > Expected: "較晚完成的票種"
    > Received: "票種名稱／分區代碼票價模式可售總量尚無票種"
    >  ❯ src/pages/admin/EventListPage.test.ts:746:35
    >     744|     await flushPromises()
    >     745|
    >     746|     expect(expandedText(wrapper)).toContain('較晚完成的票種')
    >        |                                   ^
    >     747|   })
    >     748|
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-003 結果不明後送出未填完的表單時，可能已建立的提示仍保留，直到真正送出下一筆
    > AssertionError: expected '建立票種演唱會 A是否綁座位票種名稱票價NT$可售總量可售總量須為大於 0…' to contain '票種可能已建立'
    > Expected: "票種可能已建立"
    > Received: "建立票種演唱會 A是否綁座位票種名稱票價NT$可售總量可售總量須為大於 0 的整數建立"
    >  ❯ src/pages/admin/TicketTypeDrawer.test.ts:521:28
    >     519|
    >     520|     expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)
    >     521|     expect(wrapper.text()).toContain('票種可能已建立')
    >        |                            ^
    >     522|
    >     523|     await fillField(wrapper, '可售總量', '10')
    >  Test Files  2 failed (2)
    >       Tests  4 failed | 78 passed (82)
    >    Start at  09:22:53
    >    Duration  14.98s (transform 13.89s, setup 0ms, import 17.21s, tests 9.31s, environment 1.46s)
    > ```
  - GREEN（同一命令）：
    > ```
    > Test Files  2 passed (2)
    >       Tests  82 passed (82)
    > ```
    第一次執行時 `展開列載入失敗時可用列內的重試重新查詢` 失敗（`TypeError: _ctx.loadTicketTypesIfNeeded is not a function`）：改名時漏改重試按鈕，補改後如上。
  - 失敗能力（`verify-test-evidence.sh mutate`，一次一個；腳本只認得 dotnet 摘要，Vitest 以列出的失敗測試為準）：
    > ```
    > mutation: !eventsRequeriedOnExpand.has(eventId) -> true
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/EventListPage.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] '從未展開過'的活動在結果不明後展開時重新查詢，不沿用抽屜當時查到的清單
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] '展開後已收合'的活動在結果不明後展開時重新查詢，不沿用抽屜當時查到的清單
    > AssertionError: expected '票種名稱／分區代碼票價模式可售總量尚無票種' to contain '較晚完成的票種'
    > Expected: "較晚完成的票種"
    > Received: "票種名稱／分區代碼票價模式可售總量尚無票種"
    >  ❯ src/pages/admin/EventListPage.test.ts:730:35
    >     728|     await toggleExpand(wrapper)
    >     729|
    >     730|     expect(expandedText(wrapper)).toContain('較晚完成的票種')
    >        |                                   ^
    >     731|   })
    >     732|
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > [AWU-CREATE-RESULT-003] 抽屜的重新查詢尚未回應時展開，仍以展開時的查詢為準
    > AssertionError: expected '票種名稱／分區代碼票價模式可售總量尚無票種' to contain '較晚完成的票種'
    > Expected: "較晚完成的票種"
    > Received: "票種名稱／分區代碼票價模式可售總量尚無票種"
    >  ❯ src/pages/admin/EventListPage.test.ts:746:35
    >     744|     await flushPromises()
    >     745|
    >     746|     expect(expandedText(wrapper)).toContain('較晚完成的票種')
    >        |                                   ^
    >     747|   })
    >     748|
    >  Test Files  1 failed (1)
    >       Tests  3 failed | 40 passed (43)
    >    Start at  09:24:50
    >    Duration  13.96s (transform 6.94s, setup 0ms, import 8.39s, tests 4.75s, environment 640ms)
    > ```
    > ```
    > mutation: hasUsableTicketTypes && !events -> false && !events
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/EventListPage.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 建立票種抽屜 > 沒有建立過票種的活動收合再展開時沿用已載入的清單，不重複查詢
    > AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    >  ❯ src/pages/admin/EventListPage.test.ts:756:38
    >     754|     await toggleExpand(wrapper)
    >     755|
    >     756|     expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
    >        |                                      ^
    >     757|   })
    >     758|
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 42 passed (43)
    >    Start at  09:25:06
    >    Duration  14.97s (transform 7.36s, setup 0ms, import 8.92s, tests 5.30s, environment 587ms)
    > ```
    > ```
    > mutation:   submitError.value = ''
    >   // 驗證是 ->   submitError.value = ''; unknownResultMessage.value = ''
    >   // 驗證是
    > $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/TicketTypeDrawer.test.ts
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-003 結果不明後送出未填完的表單時，可能已建立的提示仍保留，直到真正送出下一筆
    > AssertionError: expected '建立票種演唱會 A是否綁座位票種名稱票價NT$可售總量可售總量須為大於 0…' to contain '票種可能已建立'
    > Expected: "票種可能已建立"
    > Received: "建立票種演唱會 A是否綁座位票種名稱票價NT$可售總量可售總量須為大於 0 的整數建立"
    >  ❯ src/pages/admin/TicketTypeDrawer.test.ts:521:28
    >     519|
    >     520|     expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)
    >     521|     expect(wrapper.text()).toContain('票種可能已建立')
    >        |                            ^
    >     522|
    >     523|     await fillField(wrapper, '可售總量', '10')
    >  Test Files  1 failed (1)
    >       Tests  1 failed | 38 passed (39)
    >    Start at  09:24:11
    >    Duration  12.69s (transform 6.69s, setup 0ms, import 8.21s, tests 3.65s, environment 671ms)
    > ```
    還原前後 sha1 相同：EventListPage.vue 46fa2568f91974d9e7201fe84cc4f52d7ca0ba45、TicketTypeDrawer.vue 7da139e5ebdb4c422bd6e5639a6f31e55b0d9e04。
  - 重構：N/A。
  - 全套測試中的偶發失敗：修正後第一次全套為 1 個失敗、933 個通過：
    > ```
    > ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
    >  FAIL  src/layouts/AdminLayout.test.ts > AdminLayout > [ADMIN-REDEEM-NAV-ENTRY] 非 Admin 的 Organizer 成員點擊「票券核銷」選單後導覽至 /admin/redeem
    > AssertionError: expected '/admin/venues' to be '/admin/redeem' // Object.is equality
    > Expected: "/admin/redeem"
    > Received: "/admin/venues"
    >  ❯ src/layouts/AdminLayout.test.ts:63:46
    >      61|     // ElMenu 的 router 模式經由 router.push 非同步導覽（含 beforeEach 守衛），單次 flus…
    >      62|     await vi.waitFor(() => {
    >      63|       expect(router.currentRoute.value.path).toBe('/admin/redeem')
    >        |                                              ^
    >      64|       expect(router.currentRoute.value.name).toBe('admin-redeem')
    >      65|     })
    >  Test Files  1 failed | 57 passed (58)
    >       Tests  1 failed | 933 passed (934)
    >    Start at  09:25:23
    >    Duration  39.02s (transform 232.30s, setup 0ms, import 388.84s, tests 173.49s, environment 122.74s)
    > ```
    原因是測試的等待上限：第一次導覽要即時載入核銷頁，`vi.waitFor` 預設只等 1 秒。改為 20 秒（外層逾時本來就是 30 秒），斷言不變，正式程式碼未改。之後連跑三次全套（`docker compose exec -T -e NO_COLOR=1 web npx vitest run --reporter=verbose`），該測試實際耗時都超過 1 秒：
    > ```
    > ✓ src/layouts/AdminLayout.test.ts > AdminLayout > [ADMIN-REDEEM-NAV-ENTRY] 非 Admin 的 Organizer 成員點擊「票券核銷」選單後導覽至 /admin/redeem 3800ms
    >  Test Files  58 passed (58)
    >       Tests  934 passed (934)
    >  ✓ src/layouts/AdminLayout.test.ts > AdminLayout > [ADMIN-REDEEM-NAV-ENTRY] 非 Admin 的 Organizer 成員點擊「票券核銷」選單後導覽至 /admin/redeem 5138ms
    >  Test Files  58 passed (58)
    >       Tests  934 passed (934)
    >  ✓ src/layouts/AdminLayout.test.ts > AdminLayout > [ADMIN-REDEEM-NAV-ENTRY] 非 Admin 的 Organizer 成員點擊「票券核銷」選單後導覽至 /admin/redeem 4292ms
    >  Test Files  58 passed (58)
    >       Tests  934 passed (934)
    > ```
  - 其他：lint、build exit 0；`test:bundle` `Tests  25 passed (25)`；`openspec validate --strict` valid。後端未修改。

## Workflow follow-up

- 依 CLAUDE.md 進行審查迴圈，之後由使用者決定 commit 與歸檔。
- 歸檔後詢問是否將 `docs/todo/2026-12-22-admin-ux-todo.md` 移到 `docs/archive/`。
