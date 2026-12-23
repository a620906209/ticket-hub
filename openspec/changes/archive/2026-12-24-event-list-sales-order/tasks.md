# Tasks

> 所有指令在容器內執行。證據一律貼原文（每個失敗測試的名稱與訊息、每個測試專案的摘要行、還原驗證輸出）。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯或環境錯誤：`GetEventsHandler` 先只加上 `IDateTimeProvider` 建構子參數（不使用）、`Event.CalculateSalesStatus` 先只建立回傳固定值 `Open` 的骨架，讓測試可編譯，再取得 RED。

## AC 與測試對應

測試檔縮寫：GEH＝`tests/ProjectC.Application.Tests/Events/GetEvents/GetEventsHandlerTests.cs`、ELP＝`tests/ProjectC.WebApi.Tests/Events/EventsListPagingTests.cs`、ET＝`tests/ProjectC.Domain.Tests/Events/EventTests.cs`。

| AC | 測試 | 任務 |
| --- | --- | --- |
| EVT-LIST-ORDER-001 | GEH `HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed`；ELP `GetEvents_WalkingAllPages_OrdersBySalesStatusThenStartTime` | 1.2、1.3 |
| EVT-LIST-ORDER-002 | GEH `HandleAsync_WithinSameSalesStatus_OrdersByStartTime`（三組各三場）；ELP 同上 | 1.2、1.3 |
| EVT-LIST-ORDER-003 | GEH `HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt`（固定 Id，建立時間順序與 Id 順序相反，含 null，呼叫兩次） | 1.2 |
| EVT-LIST-ORDER-004 | GEH `HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder`（混合三種狀態）；ELP 同上 | 1.2、1.3 |
| EVT-LIST-ORDER-005 | GEH `HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime`；ET `CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus`（沿用既有邊界資料） | 1.1、1.2 |
| QC-EVT-001、003、VER-002～004 | 既有測試沿用 | 1.2、1.3 |
| QC-EVT-VER-001 | `QueryCachingComponentTests.GetEvents_WhenOnlyOlderKeysExist_IgnoresThemAndWritesSortedV3`：改讓較舊的活動開始時間較早，回應為舊、新，v3 內容仍為新、舊 | 1.3 |
| QC-EVT-VER-005 | `QueryCachingComponentTests.GetEvents_WhenRequestingSecondPage_StoresWholeSortedListInV3`：改讓較舊的活動開始時間較早，第 2 頁應為較新的活動，v3 內容仍依建立時間排序；GEH `HandleAsync_WhenCacheMisses_WritesWholeOrderedListToV3KeyWithConfiguredTtl` 確認快取內容仍依建立時間排序 | 1.2、1.3 |
| QC-EVT-002 | GEH `HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase`（固定開始時間，快取內順序與回應順序刻意不同） | 1.2 |
| QC-EVT-004 | GEH `HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase`（同時斷言資料庫只查一次、快取只寫一次） | 1.2 |

## 1. 後端

- [x] 1.1 Domain：抽出 `Event.CalculateSalesStatus`，`GetSalesStatus` 改為呼叫它。測試：ET 以既有邊界資料直接呼叫靜態方法。預期 RED：骨架固定回 `Open`，未開賣與已停售的案例失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests` 全數通過。
  - RED（修改正式程式碼前，骨架固定回 `Open`）：

    ```text
    == 1.1 RED
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests
    Failed ProjectC.Domain.Tests.Events.EventTests.CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "停售當下（右開）", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: 2026-01-10T00:00:00.0000000Z, nowUtc: 2026-01-10T00:00:00.0000000Z, expected: Closed) [29 ms]
      Expected Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc) to be EventSalesStatus.Closed {value: 2} because 停售當下（右開）, but found EventSalesStatus.Open {value: 1}.
    Failed ProjectC.Domain.Tests.Events.EventTests.CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "未設停售，活動開始當下", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: null, nowUtc: 2026-01-11T00:00:00.0000000Z, expected: Closed) [4 ms]
      Expected Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc) to be EventSalesStatus.Closed {value: 2} because 未設停售，活動開始當下, but found EventSalesStatus.Open {value: 1}.
    Failed ProjectC.Domain.Tests.Events.EventTests.CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "開賣前 1 tick", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: 2026-01-10T00:00:00.0000000Z, nowUtc: 2026-01-01T23:59:59.9999999Z, expected: NotOpen) [4 ms]
      Expected Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc) to be EventSalesStatus.NotOpen {value: 0} because 開賣前 1 tick, but found EventSalesStatus.Open {value: 1}.
    Failed!  - Failed:     3, Passed:   157, Skipped:     0, Total:   160, Duration: 108 ms - ProjectC.Domain.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN（無重構，重跑 N/A）：

    ```text
    == 1.1 GREEN
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 80 ms - ProjectC.Domain.Tests.dll (net10.0)
    exit 0
    ```
  - mutation：

    ```text
    == mutation 停售邊界改右閉(Domain)
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/Event.cs --from if (nowUtc >= (salesEndAtUtc ?? startAtUtc)) --to if (nowUtc > (salesEndAtUtc ?? startAtUtc)) -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests
    Failed ProjectC.Domain.Tests.Events.EventTests.GetSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "停售當下（右開）", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: 2026-01-10T00:00:00.0000000Z, nowUtc: 2026-01-10T00:00:00.0000000Z, expected: Closed) [37 ms]
      Expected @event.GetSalesStatus(nowUtc) to be EventSalesStatus.Closed {value: 2} because 停售當下（右開）, but found EventSalesStatus.Open {value: 1}.
    Failed ProjectC.Domain.Tests.Events.EventTests.GetSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "未設停售，活動開始當下", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: null, nowUtc: 2026-01-11T00:00:00.0000000Z, expected: Closed) [4 ms]
      Expected @event.GetSalesStatus(nowUtc) to be EventSalesStatus.Closed {value: 2} because 未設停售，活動開始當下, but found EventSalesStatus.Open {value: 1}.
    Failed ProjectC.Domain.Tests.Events.EventTests.CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "停售當下（右開）", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: 2026-01-10T00:00:00.0000000Z, nowUtc: 2026-01-10T00:00:00.0000000Z, expected: Closed) [4 ms]
      Expected Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc) to be EventSalesStatus.Closed {value: 2} because 停售當下（右開）, but found EventSalesStatus.Open {value: 1}.
    Failed ProjectC.Domain.Tests.Events.EventTests.CalculateSalesStatus_AtEachBoundary_ReturnsExpectedStatus(caseName: "未設停售，活動開始當下", salesStartAtUtc: 2026-01-02T00:00:00.0000000Z, salesEndAtUtc: null, nowUtc: 2026-01-11T00:00:00.0000000Z, expected: Closed) [5 ms]
      Expected Event.CalculateSalesStatus(SalesBaseUtc.AddDays(10), salesStartAtUtc, salesEndAtUtc, nowUtc) to be EventSalesStatus.Closed {value: 2} because 未設停售，活動開始當下, but found EventSalesStatus.Open {value: 1}.
    Failed!  - Failed:     4, Passed:   156, Skipped:     0, Total:   160, Duration: 102 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
- [x] 1.2 Application：`GetEventsHandler` 讀出整份列表後依當下時間排序再切頁。測試：上表 GEH 各項；原 EVT-LIST-ORDER-001～003（建立時間）的測試改寫為新規則。預期 RED：仍依建立時間排序，順序斷言失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests` 全數通過。
  - RED（修改正式程式碼前，handler 仍沿用快取內的建立時間順序）：

    ```text
    == 1.2 RED
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WithinSameSalesStatus_OrdersByStartTime [40 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"NotOpen 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase [5 ms]
      Expected after.Items.Select(e => e.Title) to be equal to {"B", "A"}, but {"A", "B"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder [5 ms]
      Expected walked to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Closed 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt [7 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime [3 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下"}, but {"C 活動開始當下", "A 開賣當下", "B 停售當下", "尚未開賣"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed [3 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{2bbe8338-51ff-462d-8ef1-610c4eef1ae3}, {8c42b159-6aa0-48f7-8ac8-50569bf9f3d3}, {8e6ee7de-7a08-46d2-adeb-be664375f228}}, but {{8e6ee7de-7a08-46d2-adeb-be664375f228}, {8c42b159-6aa0-48f7-8ac8-50569bf9f3d3}, {2bbe8338-51ff-462d-8ef1-610c4eef1ae3}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase [4 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{ae5946c9-e365-4b88-bc8a-f6953f8cf129}, {5b9f5f95-dfe3-45f3-a54f-3b4aa7a6bd48}, {229b4ebf-42a9-4214-9e49-2fb1479716d0}}, but {{ae5946c9-e365-4b88-bc8a-f6953f8cf129}, {f6ce6b22-3113-4e1c-8736-b7d9ea72a83e}, {a6eb2ebe-ace6-4bcb-a903-64ec78de391b}} differs at index 1.
    Failed!  - Failed:     7, Passed:    35, Skipped:     0, Total:    42, Duration: 162 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN（無重構，重跑 N/A）：

    ```text
    == 1.2 GREEN
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   635, Skipped:     0, Total:   635, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 0
    ```
  - 等效還原驗證：直接 `git stash` 還原正式程式碼時，舊建構子只有 4 個參數，測試無法編譯（CS1729），不能當作行為失敗的證據；改以 mutation 讓回應沿用快取內順序（即修改前的行為）：

    ```text
    == mutation 等效還原：回應沿用快取內順序（修改前行為）
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from var ordered = OrderForDisplay(all, _dateTimeProvider.UtcNow); --to var ordered = all; -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WithinSameSalesStatus_OrdersByStartTime [32 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z"} differs at index 1.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase [5 ms]
      Expected before.Items.Select(e => e.Title) to be equal to {"A", "B"}, but {"B", "A"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder [5 ms]
      Expected walked to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Closed 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt [7 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime [4 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下"}, but {"尚未開賣", "C 活動開始當下", "A 開賣當下", "B 停售當下"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed [5 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{101eb208-9b07-495c-a8af-9d01341c37b7}, {005c246d-2c12-4e9b-9ff1-999d3cc2d8ab}, {945b3653-d620-4b6c-aacd-221282e39189}}, but {{945b3653-d620-4b6c-aacd-221282e39189}, {005c246d-2c12-4e9b-9ff1-999d3cc2d8ab}, {101eb208-9b07-495c-a8af-9d01341c37b7}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase [5 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{f422268b-733c-4fa1-a15f-4aebef32ffcd}, {88807925-9706-47f2-a31b-730259a2e55a}, {b75b00fe-a5cd-4c7b-a031-8796546e35e8}}, but {{f422268b-733c-4fa1-a15f-4aebef32ffcd}, {69173706-f088-4b4c-b8dd-0d16409a12ee}, {bfa65a77-e172-4622-99a4-128a675f46ad}} differs at index 1.
    Failed!  - Failed:     7, Passed:    35, Skipped:     0, Total:    42, Duration: 155 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - mutation：

    ```text
    == mutation 拿掉狀態排序鍵(App)
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from var byStatus = events.ToLookup(e => Event.CalculateSalesStatus(e.StartAtUtc, e.SalesStartAtUtc, e.SalesEndAtUtc, nowUtc)); --to var byStatus = events.ToLookup(e => EventSalesStatus.Open); -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WithinSameSalesStatus_OrdersByStartTime [31 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"NotOpen 2026-01-02T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase [6 ms]
      Expected after.Items.Select(e => e.Title) to be equal to {"B", "A"}, but {"A", "B"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder [6 ms]
      Expected walked to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z"} differs at index 1.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime [4 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下"}, but {"C 活動開始當下", "B 停售當下", "尚未開賣", "A 開賣當下"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed [3 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{eca6080c-a604-41b3-a509-297ba4b98011}, {1924bef9-74b1-46d7-82e0-4d6e932d409a}, {d83c25f3-d828-4cbf-83f4-4168babf8065}}, but {{1924bef9-74b1-46d7-82e0-4d6e932d409a}, {d83c25f3-d828-4cbf-83f4-4168babf8065}, {eca6080c-a604-41b3-a509-297ba4b98011}} differs at index 0.
    Failed!  - Failed:     5, Passed:    37, Skipped:     0, Total:    42, Duration: 150 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - mutation：

    ```text
    == mutation 已停售改升冪
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from byStatus[EventSalesStatus.Closed].OrderByDescending( --to byStatus[EventSalesStatus.Closed].OrderBy( -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WithinSameSalesStatus_OrdersByStartTime [28 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z"} differs at index 6.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder [5 ms]
      Expected walked to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z"} differs at index 5.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime [4 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下"}, but {"A 開賣當下", "尚未開賣", "C 活動開始當下", "B 停售當下"} differs at index 2.
    Failed!  - Failed:     3, Passed:    39, Skipped:     0, Total:    42, Duration: 140 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - mutation：

    ```text
    == mutation 拿掉Id排序
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from return byStatus[EventSalesStatus.Open].OrderBy(e => e.StartAtUtc).ThenBy(e => e.Id) --to return byStatus[EventSalesStatus.Open].OrderBy(e => e.StartAtUtc) -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt [27 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed!  - Failed:     1, Passed:    41, Skipped:     0, Total:    42, Duration: 129 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - mutation：

    ```text
    == mutation 快取寫入排序後結果
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from await _queryCache.SetAsync(CacheKey, dtos, --to await _queryCache.SetAsync(CacheKey, dtos.OrderBy(e => e.StartAtUtc).ToList(), -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheMisses_WritesWholeOrderedListToV3KeyWithConfiguredTtl [24 ms]
      Expected cachedValue.Select(e => e.Id) to be equal to {
      {019b7633-7862-45ec-8e67-af12299f2bf3}, {e4a7230f-3f80-47e5-9bb6-a0ec9a495d3d}, {48f22db7-db0d-4f0d-b965-a1ff81b71a81}, {93014d4a-8022-46e1-a015-ead387c5ef9a}, {8d083335-3572-447f-9c3b-a91e00e240a9}, {71e798c1-67e0-4225-89db-b3b0153e08c7}, {4fc883fc-eacc-4206-b2b8-db4454f79d24}, {9cb6f232-16fd-4541-b863-481274d1f382}, {e840dff5-66ec-48a8-9091-12a37ee5297a}, {1cc26e6d-5458-4e73-9787-bb124664fdc9}, {e1adc363-04d2-4f1e-a630-17fc6a93b630}, {8e977f18-f802-4bb6-a396-96f6dff97413}, {8c999c2c-0c79-4680-8004-3c0ea770bf2a}
      }, but {
      {8e977f18-f802-4bb6-a396-96f6dff97413}, {e1adc363-04d2-4f1e-a630-17fc6a93b630}, {1cc26e6d-5458-4e73-9787-bb124664fdc9}, {e840dff5-66ec-48a8-9091-12a37ee5297a}, {9cb6f232-16fd-4541-b863-481274d1f382}, {4fc883fc-eacc-4206-b2b8-db4454f79d24}, {71e798c1-67e0-4225-89db-b3b0153e08c7}, {8d083335-3572-447f-9c3b-a91e00e240a9}, {93014d4a-8022-46e1-a015-ead387c5ef9a}, {48f22db7-db0d-4f0d-b965-a1ff81b71a81}, {e4a7230f-3f80-47e5-9bb6-a0ec9a495d3d}, {019b7633-7862-45ec-8e67-af12299f2bf3}, {8c999c2c-0c79-4680-8004-3c0ea770bf2a}
      } differs at index 0.
    Failed!  - Failed:     1, Passed:    41, Skipped:     0, Total:    42, Duration: 137 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
- [x] 1.3 WebApi 整合測試：ELP 改寫依建立時間準備資料的測試，改以直接更新開始時間與販售期間造出三種狀態，驗證真實資料庫與 Redis 下的逐頁順序；並改寫 `QueryCachingComponentTests` 的 VER-001、VER-005 測試（兩場活動開始時間相同時，回應順序會隨隨機 Id 改變）。1.2 完成後才執行，另以 mutation（拿掉狀態排序鍵）證明會失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Events`。
  - 結果：

    ```text
    == 1.3 GREEN
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Events
    Passed!  - Failed:     0, Passed:   188, Skipped:     0, Total:   188, Duration: 1 m 55 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
  - mutation（ELP）：

    ```text
    == mutation 拿掉狀態排序鍵(WebApi)
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from var byStatus = events.ToLookup(e => Event.CalculateSalesStatus(e.StartAtUtc, e.SalesStartAtUtc, e.SalesEndAtUtc, nowUtc)); --to var byStatus = events.ToLookup(e => EventSalesStatus.Open); -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventsListPagingTests
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventsListPagingTests
    Failed ProjectC.WebApi.Tests.Events.EventsListPagingTests.GetEvents_WalkingAllPages_OrdersBySalesStatusThenStartTime [399 ms]
      Expected walked to be equal to {{61c56338-8d79-4e81-bd56-0ea35ca85576}, {47c9c225-d3b5-4f5e-8b85-5862bbd671f8}, {807e1e5d-a014-4626-814f-36aae670a136}, {da6516ff-1da1-4728-a521-badabcbb96ca}, {811fd34b-3f57-4f4a-a21b-9ef8eaed1f8c}, {628ca0d9-9121-49be-9c9c-73b793f94a29}, {fcfe97f0-0b15-4a36-9cdd-c1d86a95b60b}}, but {{fcfe97f0-0b15-4a36-9cdd-c1d86a95b60b}, {628ca0d9-9121-49be-9c9c-73b793f94a29}, {da6516ff-1da1-4728-a521-badabcbb96ca}, {61c56338-8d79-4e81-bd56-0ea35ca85576}, {47c9c225-d3b5-4f5e-8b85-5862bbd671f8}, {811fd34b-3f57-4f4a-a21b-9ef8eaed1f8c}, {807e1e5d-a014-4626-814f-36aae670a136}} differs at index 0.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 13 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - mutation（VER-001、VER-005）：

    ```text
    == mutation VER 沿用快取內順序(WebApi)
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from var ordered = OrderForDisplay(all, _dateTimeProvider.UtcNow); --to var ordered = all; -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~QueryCachingComponentTests.GetEvents
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~QueryCachingComponentTests.GetEvents
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenRequestingSecondPage_StoresWholeSortedListInV3 [6 s]
      Expected page!.Items.Select(e => e.Id) to be equal to {{12be926f-adcd-4f57-81c2-c49987e7bc3d}}, but {{9da9e603-8dcf-4f17-90f0-2fadafe71b85}} differs at index 0.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenOnlyOlderKeysExist_IgnoresThemAndWritesSortedV3 [2 s]
      Expected events!.Select(e => e.Id) to be equal to {{c8020ded-8b06-4d99-880a-f99c77bf5823}, {3f8838ae-5042-4d60-bcf6-9edaeca3098d}}, but {{3f8838ae-5042-4d60-bcf6-9edaeca3098d}, {c8020ded-8b06-4d99-880a-f99c77bf5823}} differs at index 0.
    Failed!  - Failed:     2, Passed:     3, Skipped:     0, Total:     5, Duration: 16 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```

## 2. 文件

- [x] 2.1 更新 `docs/api-conventions.md` 列表分頁列中 `GET /api/events` 的排序說明。TDD：N/A（純文件），以 `bash scripts/check-doc-paths.sh` 檢查。
  - 結果：`OK: 所有 docs 路徑引用都存在`

## 3. 完成檢查

- [x] 3.1 後端全套測試通過，貼每個測試專案的摘要行。
  - 第一次執行失敗（原文如下）。原因：前一步「等效還原」mutation 還原後，handler 的檔案時間戳未更新，增量建置沿用改壞的 dll；失敗的都是依賴新排序的測試：

    ```text
    == 3.1 後端全套
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 110 ms - ProjectC.Domain.Tests.dll (net10.0)
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WithinSameSalesStatus_OrdersByStartTime [142 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"NotOpen 2026-01-02T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Closed 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-04T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenEventClosesWhileCached_ReordersWithoutQueryingDatabase [13 ms]
      Expected after.Items.Select(e => e.Title) to be equal to {"B", "A"}, but {"A", "B"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WalkingAllPages_ReturnsEveryEventExactlyOnceInOrder [10 ms]
      Expected walked to be equal to {"Open 2026-01-02T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z"}, but {"Closed 2026-01-03T00:00:00.0000000Z", "Open 2026-01-04T00:00:00.0000000Z", "Open 2026-01-03T00:00:00.0000000Z", "Closed 2026-01-02T00:00:00.0000000Z", "Open 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-02T00:00:00.0000000Z", "NotOpen 2026-01-03T00:00:00.0000000Z"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt [38 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_AtSalesBoundaries_GroupsByStatusAtRequestTime [6 ms]
      Expected page.Items.Select(e => e.Title) to be equal to {"A 開賣當下", "尚未開賣", "B 停售當下", "C 活動開始當下"}, but {"C 活動開始當下", "A 開賣當下", "尚未開賣", "B 停售當下"} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenSalesStatusDiffers_OrdersOpenThenNotOpenThenClosed [5 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{3bc0ff7c-2405-459e-97d1-66808a5283ad}, {788bc8c3-d2aa-4889-9632-50a055b410e9}, {3cd5dce3-4bf6-4abf-a6bc-d121baedaf47}}, but {{3cd5dce3-4bf6-4abf-a6bc-d121baedaf47}, {788bc8c3-d2aa-4889-9632-50a055b410e9}, {3bc0ff7c-2405-459e-97d1-66808a5283ad}} differs at index 0.
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenCacheHits_ServesSliceFromCacheWithoutQueryingDatabase [9 ms]
      Expected page.Items.Select(e => e.Id) to be equal to {{733ce522-39da-4228-b4d2-ba1cebad838a}, {d68f7e0b-05d4-473e-bb52-890aa29dbf3c}, {f0ddff0a-3d27-4e1a-a388-54cf64a81923}}, but {{733ce522-39da-4228-b4d2-ba1cebad838a}, {e5713689-6fb0-4ed8-8897-620079b36f8e}, {4e402f52-7fdc-473d-83e9-c8d166aac870}} differs at index 1.
    Failed!  - Failed:     7, Passed:   628, Skipped:     0, Total:   635, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   312, Skipped:     0, Total:   312, Duration: 1 m 13 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Failed ProjectC.WebApi.Tests.Events.EventsListPagingTests.GetEvents_OverFortyFiveEvents_ReturnsPartialLastPageAndEmptyPageBeyondIt [635 ms]
      Expected lastPage.Items.Select(e => e.Id) to be equal to {{8a50c11d-6abc-4a65-8dd0-d42ab281e6eb}, {86deae9b-61b0-4700-8447-f17cbc47604c}, {059e7722-0e62-4fd1-baae-3dad1e13b21b}, {4a42c787-fe1c-46d7-9fc7-a4a17ef30477}, {b606bf6b-e759-41a1-a84c-1cef3054956d}}, but {{bcbfd2b9-2fc6-4b7b-bae8-d3ff91bd5252}, {253abf57-cc4b-4e27-a8e7-ed4dbf14c450}, {f12790ee-96c5-45fb-a614-e4b3d48ee9e5}, {2cbb7415-3433-4577-b5f3-6795861da864}, {1cfb680d-9bdf-40d1-92dd-bb5dc43c1aa0}} differs at index 0.
    Failed ProjectC.WebApi.Tests.Events.EventsListPagingTests.GetEventById_WhenEventIsBeyondFirstListPage_Returns200 [464 ms]
      Expected firstPage!.Items ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {951597f1-096c-4e01-ae63-6f66bd2c29cc},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:24:00>,
      Title = "Public Paging Event 24",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {835b981e-9064-43f0-aeb0-225b2bbe47f1},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:23:00>,
      Title = "Public Paging Event 23",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {b79f8472-3a73-4a29-897c-6dd98b8fe4c3},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:22:00>,
      Title = "Public Paging Event 22",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {d05bdd6c-ec30-4b82-a692-73591193073f},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:21:00>,
      Title = "Public Paging Event 21",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {0655b932-456b-4684-8a3b-8f62b8af0c8a},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:20:00>,
      Title = "Public Paging Event 20",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      },
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {56905028-35af-401f-a5db-531463c46aae},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:19:00>,
      Title = "Public Paging Event 19",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      }ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {3a30d3f8-0084-421d-98cd-2588ad845190},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      (Output has exceeded the maximum of 100 lines. Increase FormattingOptions.MaxLines on AssertionScope or AssertionConfiguration to include more lines.) to not have any items matching (e.Id == 951597f1-096c-4e01-ae63-6f66bd2c29cc) because 前置條件：最晚開始的活動不在第 1 頁, but found {
      ProjectC.Application.Events.GetEvents.EventDto
      {
      Description = <null>,
      Id = {951597f1-096c-4e01-ae63-6f66bd2c29cc},
      IsQueueModeEnabled = False,
      IsRealNameRequired = False,
      MaxTicketsPerOrder = <null>,
      PosterUrl = <null>,
      SalesEndAtUtc = <null>,
      SalesStartAtUtc = <null>,
      SeatMapId = {e47d17fb-6d39-4c90-8658-6100b0c13193},
      StartAtUtc = <2027-01-22 00:24:00>,
      Title = "Public Paging Event 24",
      VenueId = {59bc86c6-0b21-40ba-9015-1f8f743ca64d}
      }
      }.
    Failed ProjectC.WebApi.Tests.Events.EventsListPagingTests.GetEvents_WalkingAllPages_OrdersBySalesStatusThenStartTime [448 ms]
      Expected walked to be equal to {{f44b0d3e-ceb3-4588-a71b-7f26fab4fc39}, {0663f347-9107-4e58-b138-6a39e5263fc3}, {2efb1c0f-ebfc-4415-981f-d5b70bba1378}, {0f65d3ee-68ce-4bb2-8a35-029f6886ff3e}, {218a7333-e49b-45a8-895a-737be92e0898}, {33054d80-2da3-4534-8040-c6809b4652cf}, {0f39409d-4637-411d-a70a-49e8ba036031}}, but {{f44b0d3e-ceb3-4588-a71b-7f26fab4fc39}, {2efb1c0f-ebfc-4415-981f-d5b70bba1378}, {0f65d3ee-68ce-4bb2-8a35-029f6886ff3e}, {33054d80-2da3-4534-8040-c6809b4652cf}, {0663f347-9107-4e58-b138-6a39e5263fc3}, {218a7333-e49b-45a8-895a-737be92e0898}, {0f39409d-4637-411d-a70a-49e8ba036031}} differs at index 1.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenRequestingSecondPage_StoresWholeSortedListInV3 [2 s]
      Expected page!.Items.Select(e => e.Id) to be equal to {{2bd0ca0e-b144-4a0f-bf7c-7d6408a0fcf9}}, but {{ae6fbaae-32d3-4df8-8622-ee5efc12920d}} differs at index 0.
    Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenOnlyOlderKeysExist_IgnoresThemAndWritesSortedV3 [3 s]
      Expected events!.Select(e => e.Id) to be equal to {{cff7a7e7-c79c-4f77-8325-1a47d205383a}, {afbae573-814c-45e1-be44-5ad5279107d4}}, but {{afbae573-814c-45e1-be44-5ad5279107d4}, {cff7a7e7-c79c-4f77-8325-1a47d205383a}} differs at index 0.
    Failed!  - Failed:     5, Passed:   996, Skipped:     0, Total:  1001, Duration: 3 m 49 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1
    ```
  - 確認原始碼已還原（`git diff` 中 `OrderForDisplay` 完整）並更新時間戳後重跑：

    ```text
    == 3.1 後端全套（重跑）
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 104 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   635, Skipped:     0, Total:   635, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 10 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   312, Skipped:     0, Total:   312, Duration: 1 m 13 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1001, Skipped:     0, Total:  1001, Duration: 3 m 40 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
- [x] 3.2 hardener 最終檢查。
  - 參數驗證：`page`／`pageSize` 由 `PageRequestValidator` 驗證，未變動。
  - 權限：公開唯讀端點，未變動；回應欄位沒有增減。
  - N+1：沒有新增查詢，只在記憶體排序。悲觀鎖：不需要，唯讀。
  - Entity 存在性／狀態機：不適用；空列表回空 `items`。`EventSalesStatus` 三個值都有對應分組，若日後新增狀態須同步 `OrderForDisplay`，否則該狀態的活動會不顯示。
  - `CancellationToken`：既有傳遞未變動，排序為同步運算。
  - 並發：`UtcNow` 每次請求只取一次，同一份回應不會跨越兩個時間點；快取內容不被修改（排序產生新序列）。
  - 例外邊界與日誌：沒有新增。
  - 結論：沒有需要補強的程式碼。
- [x] 3.3 瀏覽器：活動列表頁販售中在前、已停售在後，各組依日期排列；順序與 API 回應一致。
  - 結果：`https://localhost:5173/` 顯示 12 場：4 場販售中（2027/1/16、2/6、2/14、3/6）→ 1 場尚未開賣（2027/6/1）→ 7 場已停售（2026/12/31 至 2026/11/20，新到舊），與 `GET /api/events?pageSize=100` 的順序相同（以頁面文字核對）。
- [x] 3.5 對抗式審查補強：次要鍵測試（EVT-LIST-ORDER-003）改為三個分組各跑一次。
  - 原因：原測試只有販售中的資料，刪掉尚未開賣或已停售分組的 Id 次要鍵時測試仍會通過。正式程式碼沒有修改，因此沒有一般的 RED，改以三個 mutation 證明測試能失敗。

    ```text
    == B1 GREEN
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Passed!  - Failed:     0, Passed:    44, Skipped:     0, Total:    44, Duration: 118 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 0
    == mutation B1 Open拿掉Id
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from byStatus[EventSalesStatus.Open].OrderBy(e => e.StartAtUtc).ThenBy(e => e.Id) --to byStatus[EventSalesStatus.Open].OrderBy(e => e.StartAtUtc) -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt(sales: Open) [23 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed!  - Failed:     1, Passed:    43, Skipped:     0, Total:    44, Duration: 141 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    == mutation B1 NotOpen拿掉Id
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from byStatus[EventSalesStatus.NotOpen].OrderBy(e => e.StartAtUtc).ThenBy(e => e.Id) --to byStatus[EventSalesStatus.NotOpen].OrderBy(e => e.StartAtUtc) -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt(sales: NotOpen) [22 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed!  - Failed:     1, Passed:    43, Skipped:     0, Total:    44, Duration: 139 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    == mutation B1 Closed拿掉Id
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from byStatus[EventSalesStatus.Closed].OrderByDescending(e => e.StartAtUtc).ThenBy(e => e.Id) --to byStatus[EventSalesStatus.Closed].OrderByDescending(e => e.StartAtUtc) -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEvent
    Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_WhenStatusAndStartTimeTie_OrdersByIdAscendingIgnoringCreatedAt(sales: Closed) [29 ms]
      Expected first.Items.Select(e => e.Id) to be equal to {{00000000-0000-0000-0000-000000000001}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000003}}, but {{00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 0.
    Failed!  - Failed:     1, Passed:    43, Skipped:     0, Total:    44, Duration: 132 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    == B1 還原後 Application 全套
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   637, Skipped:     0, Total:   637, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 0
    ```
- [x] 3.4 `strict-reviewer` 與對抗式審查皆無 blocking。
  - 第 1 次 `strict-reviewer` FAIL（全套失敗只寫數字，已補原文），第 2 次 PASS；第 1 次對抗式審查 FAIL（次要鍵測試缺口，見 3.5）；修正後 `strict-reviewer` 與全新的對抗式審查皆 PASS。
