每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端

- [x] 1.1 `FillSeatMapRows` 用例改名為 `UpdateSeatMapRows`（行為不變）
  - TDD：N/A，純改名；既有測試一併改名後須全數通過，並更新服務註冊快照。日誌操作種類的改變放在 1.3。
  - 紀錄：
    TDD N/A（純改名，行為不變）。改名後執行：
    `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~ServiceRegistration|FullyQualifiedName~SeatMap|FullyQualifiedName~RequestBodyLimits"`
    ```
    Passed!  - Failed:     0, Passed:    63, Skipped:     0, Total:    63, Duration: 31 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    `docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter UpdateSeatMapRowsHandlerTests`
    ```
    Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20, Duration: 109 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
- [x] 1.2 `SeatMap.UpdateRows` 與 `SeatMapRowChange`（SME-ROW-001、005、008，SME-AUDIT-001）
  - 測試：`SeatMapTests` 斷言可補排與改排、排與目前相同時版本仍加 1 且有紀錄、大小寫不同的排分開記錄、回傳的紀錄依「分區、前後排」合併且欄位正確；不屬於該圖、重複、空白或過長的排丟例外且內容與版本不變。原本「已有排即丟例外」的測試改為可修改。
  - 預期 RED：既有 `FillRows` 對已有排的座位丟例外、沒有回傳紀錄。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式程式碼只建立 `UpdateRows`／`SeatMapRowChange` 空殼：沿用原本「已有排即丟例外」、回傳空清單）`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter SeatMapTests`
    ```
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "") [40 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat '9e04c5a5-9ee3-4517-ad33-d4eb510074a2' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "12345678901") [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat '72757a29-a8f4-4abe-a394-9aee10d6ca21' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "   ") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat 'a6eb7b54-26a0-416f-9a53-1e34fb8c74e4' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: null) [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat 'c2bf2bcb-f5ac-413c-b6b8-ceb5bfaaa44f' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_ReturnsChangesMergedByZoneAndPreviousAndNewRow [2 ms]
      Error Message:
       System.InvalidOperationException : Seat 'e5a0da75-8f61-4f01-948c-65cad883ca3d' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowsOrZonesDifferOnlyInCase_RecordsThemSeparately [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat '71d75f88-f799-49dd-a4ac-611fb6b671f1' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsUnchanged_StillBumpsVersionAndRecordsChange [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat '4f5774bd-fed3-4ced-a5a8-00914f0a63d3' already has a row.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenSeatAlreadyHasRow_ChangesIt [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat '4ef4366c-f199-4c3c-bf67-93a453173ca8' already has a row.
    Failed!  - Failed:     8, Passed:    22, Skipped:     0, Total:    30, Duration: 127 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```
    - GREEN（同一命令；沒有另做重構，N/A）
    ```
    Passed!  - Failed:     0, Passed:    30, Skipped:     0, Total:    30, Duration: 113 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```
    - 還原驗證：新增公開成員，`restore` 移開正式程式碼只會得到編譯錯誤（不成立為證據），改用 `mutate` 逐一還原行為。
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Venues/SeatMap.cs --from "if (!rowsBySeat.TryAdd(seat, assignment.RowLabel))" --to "if (seat.RowLabel is not null || !rowsBySeat.TryAdd(seat, assignment.RowLabel))" -- ...
    mutation: if (!rowsBySeat.TryAdd(seat, assignment.RowLabel)) -> if (seat.RowLabel is not null || !rowsBySeat.TryAdd(seat, assignment.RowLabel))
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter SeatMapTests
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "") [36 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat '7b9a7c66-2c55-4f2f-aeac-08b96e15ed74' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "12345678901") [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat '01c64f65-fa68-403e-a123-5fcbbdfb37d2' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "   ") [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat 'ee642219-25d7-42b6-8142-cff79e26165e' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: null) [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but found <System.InvalidOperationException>:
    System.InvalidOperationException: Seat '09dd6c34-3db8-4c2f-b988-3e3084f50068' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_ReturnsChangesMergedByZoneAndPreviousAndNewRow [2 ms]
      Error Message:
       System.InvalidOperationException : Seat '13ad9c2b-6f71-4d23-8249-d0e4ca8f77a1' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowsOrZonesDifferOnlyInCase_RecordsThemSeparately [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat 'fccca6e8-f891-41cd-8c4b-4704a10cb57d' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsUnchanged_StillBumpsVersionAndRecordsChange [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat 'b2ed60b2-7cf5-47f4-b80b-3890f1139de2' is duplicated.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenSeatAlreadyHasRow_ChangesIt [< 1 ms]
      Error Message:
       System.InvalidOperationException : Seat 'ecf53f7c-168e-4b53-b196-407ab2945d2a' is duplicated.
    Failed!  - Failed:     8, Passed:    22, Skipped:     0, Total:    30, Duration: 133 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗

    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Venues/SeatMap.cs --from "return changes;" --to "return [];" -- ...
    mutation: return changes; -> return [];
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter SeatMapTests
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_ReturnsChangesMergedByZoneAndPreviousAndNewRow [27 ms]
      Error Message:
       Expected changes to contain 4 item(s), but found 0: {empty}.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowsOrZonesDifferOnlyInCase_RecordsThemSeparately [8 ms]
      Error Message:
       Expected changes.Select(c => (c.ZoneCode, c.PreviousRowLabel, string.Join(",", c.SeatNumbers))) to contain exactly 3 items in any order, but it misses {
        {
            Item1 = "A",
            Item2 = "a",
            Item3 = "1"
        },
        {
            Item1 = "A",
            Item2 = "A",
            Item3 = "2"
        },
        {
            Item1 = "a",
            Item2 = "a",
            Item3 = "3"
        }
    }
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.UpdateRows_WhenRowIsUnchanged_StillBumpsVersionAndRecordsChange [4 ms]
      Error Message:
       Expected changes.Select(c => (c.PreviousRowLabel, c.NewRowLabel)) to be equal to {
        {
            Item1 = "2",
            Item2 = "2"
        }
    }, but found empty collection.
    Failed!  - Failed:     3, Passed:    27, Skipped:     0, Total:    30, Duration: 134 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.3 設定排的規則、紀錄與 migration（SME-ROW-001～010、SME-AUDIT-001～004、SME-CONCURRENCY-001、004、005，RBL-016、017）
  - 測試：`UpdateSeatMapRowsHandlerTests` 涵蓋檢查順序、整排鎖住、`409` 訊息、取消權杖傳遞、日誌操作種類；真實資料庫測試涵蓋兩個活動、三種訂單狀態、分區相異、紀錄內容、大小寫不同的排分開判斷、送出相同的排（鎖住時 `409`，否則 `204`、版本加 1、有紀錄）、紀錄寫入失敗時整批回復、整張修改後紀錄仍在；`SeatMapAdminEndpointTests` 涵蓋狀態碼、訊息、活動座位查詢與訂單明細不變，並更新整張修改 `409` 訊息的斷言（SME-REPLACE-003）。權限（SME-AUTHZ-001）沿用既有測試。
  - 行為不變、既有測試須維持通過：SME-REPLACE-001、002、004～007（`SeatMapAdminEndpointTests`、`SeatMapEditingPersistenceTests`），SME-CONCURRENCY-002、003（`SeatMapConcurrencyTests`）。逐一核對每個情境對應的測試名稱並寫入紀錄，找不到時補測試。
  - 預期 RED：已有排的座位一律回 `409`；沒有紀錄。
  - migration `AddSeatMapRowChanges` 只新增資料表、索引與外鍵。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式程式碼只建立空殼：`AddRowChanges`、`GetSeatIdsWithOrdersAsync` 為空實作，Handler 注入 `IOrderRepository` 但沿用原邏輯）。命令為 `docker compose exec -T api dotnet test tests/ProjectC.<專案> --filter FullyQualifiedName~SeatMap`。失敗原因：已有排一律回 409、沒有紀錄。
      Application：
    ```
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenChangingExistingRow_QueriesOrdersOfSeatMapWithCancellationToken [55 ms]
      Error Message:
       Expected _orderRepository.LastGetSeatIdsWithOrdersSeatMapId to be {eb5a2c80-d167-4525-a555-5cbe3438f890}, but found <null>.
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenAnySeatRowHasOrder_ReturnsConflictNamingRowAndChangesNothing [8 ms]
      Error Message:
       Expected result.Error!.Message to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "部分座位已經有排，只能補上空白的排。"
      "A 區第 9 排已有訂單，不能修改。"
       ↑ (expected)
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenSeatHasRowWithoutOrder_ChangesRowAndRecordsIt [11 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenOnlyOtherZoneOrOtherCaseRowHasOrder_ChangesRow(lockedZone: "A", lockedRow: "R") [8 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenOnlyOtherZoneOrOtherCaseRowHasOrder_ChangesRow(lockedZone: "B", lockedRow: "r") [5 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount [13 ms]
      Error Message:
       Expected entry.Properties["Operation"] to be "UpdateRows", but found "FillRows".
    Failed!  - Failed:     6, Passed:    92, Skipped:     0, Total:    98, Duration: 321 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
      Infrastructure：
    ```
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSameRowLabelIsLockedOnlyInAnotherZone_ChangesUnlockedRows [212 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.ChangeRecords_WhenSeatIsRemovedByReplace_RemainReadable [51 ms]
      Error Message:
       Expected var change = (world.ReadChangesAsync()) to contain a single item, but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Cancelled) [19 ms]
      Error Message:
       Expected result.Error.Message to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "部分座位已經有排，只能補上空白的排。"
      "A 區第 1 排已有訂單，不能修改。"
       ↑ (expected)
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Pending) [16 ms]
      Error Message:
       Expected result.Error.Message to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "部分座位已經有排，只能補上空白的排。"
      "A 區第 1 排已有訂單，不能修改。"
       ↑ (expected)
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Paid) [26 ms]
      Error Message:
       Expected result.Error.Message to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "部分座位已經有排，只能補上空白的排。"
      "A 區第 1 排已有訂單，不能修改。"
       ↑ (expected)
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlyRowDifferingInCaseHasOrder_ChangesRow [16 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenMovingIntoLockedRow_SucceedsAndRowIsLockedAfterwards [16 ms]
      Error Message:
       Expected moved.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSucceeds_SavesMergedChangeRecords [23 ms]
      Error Message:
       Expected result.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenRecordCannotBeSaved_LeavesRowsAndVersionUnchanged [10 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSendingCurrentRow_IsTreatedAsChange [17 ms]
      Error Message:
       Expected unlocked.IsSuccess to be True because 部分座位已經有排，只能補上空白的排。, but found False.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.GetSeatIdsWithOrders_ReturnsDistinctSeatsOfThatSeatMapAcrossEvents [49 ms]
      Error Message:
       Expected seatIds to contain exactly 2 items in any order, but it misses {{10701896-4a28-4a0d-9d7d-ba2415b40f12}, {072429cf-0339-4688-bef0-20c16f0c0e90}}
    Failed!  - Failed:    11, Passed:    22, Skipped:     0, Total:    33, Duration: 16 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
      WebApi：
    ```
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenRowHasOrder_Returns409NamingRowAndKeepsOtherRowsEditable [8 s]
      Error Message:
       Expected (AssertProblemAsync(rejected, HttpStatusCode.Conflict, "Conflict")) to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "部分座位已經有排，只能補上空白的排。"
      "A 區第 1 排已有訂單，不能修改。"
       ↑ (expected)
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap [2 s]
      Error Message:
       Expected (AssertProblemAsync(replaceUsed, HttpStatusCode.Conflict, "Conflict")) to be a match with the expectation, but it differs at index 12:
                  ↓ (actual)
      "…圖已有活動使用，只能補上空白的排，或另建新座位圖。"
      "…圖已有活動使用，只能設定排，或另建新座位圖。"
                  ↑ (expected)
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenRejectedOrUnused_ReturnsExpectedStatus [2 s]
      Error Message:
       Expected (FillRowsAsync(admin, seatMapId, new { version = 1, seats = new[] { Row(filledSeatId, "3") } })).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.Conflict {value: 409}.
    Failed!  - Failed:     3, Passed:    42, Skipped:     0, Total:    45, Duration: 32 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - GREEN（各專案以 SeatMap 相關 filter 執行）：
    ```
    Passed!  - Failed:     0, Passed:    35, Skipped:     0, Total:    35, Duration: 120 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    98, Skipped:     0, Total:    98, Duration: 362 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    33, Skipped:     0, Total:    33, Duration: 16 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    64, Skipped:     0, Total:    64, Duration: 32 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 重構：N/A。
    - 還原驗證：本項新增了公開成員（Repository 方法、`DbSet`、建構子參數），整批還原正式程式碼只會得到編譯錯誤，不能當證據，故改用 `mutate`，一次一個改動。
    ```
    mutation: if (lockedSeat is not null) -> if (lockedSeat is not null && lockedSeat.RowLabel is null)
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdatePersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Cancelled) [79 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Pending) [23 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Paid) [19 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenMovingIntoLockedRow_SucceedsAndRowIsLockedAfterwards [20 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSendingCurrentRow_IsTreatedAsChange [16 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
    Failed!  - Failed:     5, Passed:     6, Skipped:     0, Total:    11, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    ```
    mutation: _seatMapRepository.AddRowChanges(changes); -> _ = changes;
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdatePersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.ChangeRecords_WhenSeatIsRemovedByReplace_RemainReadable [59 ms]
      Error Message:
       Expected var change = (world.ReadChangesAsync()) to contain a single item, but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSucceeds_SavesMergedChangeRecords [68 ms]
      Error Message:
       Expected changes.Select(c => (c.ZoneCode, c.PreviousRowLabel, c.NewRowLabel, string.Join(",", c.SeatNumbers))) to contain exactly 3 items in any order, but it misses {
        {
            Item1 = "A",
            Item2 = <null>,
            Item3 = "1",
            Item4 = "1,2"
        },
        {
            Item1 = "A",
            Item2 = "2",
            Item3 = "1",
            Item4 = "3"
        },
        {
            Item1 = "B",
            Item2 = <null>,
            Item3 = "1",
            Item4 = "1"
        }
    }
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenRecordCannotBeSaved_LeavesRowsAndVersionUnchanged [16 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSendingCurrentRow_IsTreatedAsChange [22 ms]
      Error Message:
       Expected (world.ReadChangesAsync()) to contain a single item, but the collection is empty.
    Failed!  - Failed:     4, Passed:     7, Skipped:     0, Total:    11, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    ```
    mutation: .Distinct() -> .Take(0)
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdatePersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Cancelled) [81 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Pending) [25 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenOnlySecondEventHasOrderInRow_ReturnsConflictForEveryOrderStatus(status: Paid) [20 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenMovingIntoLockedRow_SucceedsAndRowIsLockedAfterwards [18 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.Update_WhenSendingCurrentRow_IsTreatedAsChange [17 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdatePersistenceTests.GetSeatIdsWithOrders_ReturnsDistinctSeatsOfThatSeatMapAcrossEvents [45 ms]
      Error Message:
       Expected seatIds to contain exactly 2 items in any order, but it misses {{55ff4217-a79c-4ad8-82cc-1de973066a98}, {a600e665-13c0-493a-b713-058741a74ade}}
    Failed!  - Failed:     6, Passed:     5, Skipped:     0, Total:    11, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 既有情境與測試名稱對應（GREEN 中均通過）：
      - SME-REPLACE-001、002：`SeatMapAdminEndpointTests.Replace_WhenSeatMapUnused_AppliesAddedRemovedAndClearedRows`（001 另有 `SeatMapEditingPersistenceTests.ReplaceSeats_WhenSaved_ReloadsWithKeptIdNewSeatsAndVersion`）
      - SME-REPLACE-004、005：`SeatMapAdminEndpointTests.Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap`
      - SME-REPLACE-006：`SeatMapEditingPersistenceTests.ReplaceSeats_WithFiftyThousandDifferentSeats_ReplacesAll`
      - SME-REPLACE-007：`SeatMapConcurrencyTests.CreateEvent_AfterSeatMapEdit_UsesEditedSeats`
      - SME-CONCURRENCY-002：`SeatMapConcurrencyTests.Replace_WhenTwoEditsUseSameVersion_ExactlyOneSucceeds`；003：`SeatMapConcurrencyTests.Replace_WhileEventCreationIsInProgress_ReturnsConflictAndEventSeatsMatchSeatMap`
      - SME-ROW-001：`SeatMapAdminEndpointTests.FillRows_WhenSeatMapHasSoldOrder_ShowsRowInEventSeatsAndKeepsOrder`
      - RBL-016、017：`RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204`、`EditSeatMap_WhenBodyExceedsEndpointLimit_Returns413AndKeepsSeatMap`（已同時涵蓋兩個端點）
      - SME-AUTHZ-001：`SeatMapAdminEndpointTests.SeatMapEndpoints_WhenCallerIsNotPlatformAdmin_Return401Or403AndChangeNothing`
    - migration `20261228140339_AddSeatMapRowChanges`：只新增資料表 `SeatMapRowChanges`、2 個 `Restrict` 外鍵與 2 個索引。
      - SME-CONCURRENCY-004：`UpdateSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount`、`ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount`；005：`SeatMapAdminEndpointTests.FillRows_WhenRejectedOrUnused_ReturnsExpectedStatus`、`Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap`
- [x] 1.4 與下單的並發（SME-CONCURRENCY-006～009）
  - 1.3 不實作活動鎖；活動鎖與「只補空白時不取鎖」的測試在本項加入。
  - 測試：真實資料庫，以攔截點把其中一方停在提交前。006、008、009 斷言修改在對方提交前就有結果；006 另斷言訊息、版本不變、沒有紀錄，以及座位圖有兩個活動時任一活動有下單進行中都會拒絕；007 以 `pg_stat_activity` 或 `pg_locks` 確認下單確實在等鎖後才放行，不用固定等待時間。Repository 測試斷言沒有交易時丟例外、取不到鎖回 false；Handler 測試斷言回 false 時不查詢訂單、不儲存。
  - 預期 RED：未取活動鎖時，006、009 的修改會成功（006 是因為看不到未提交的訂單）。007 在沒有活動鎖時結果也可能正確，須斷言下單確實等待。008 加鎖前就會通過，由下方 `mutate` 佐證並照實註明。
  - 還原驗證另以 `mutate` 移除活動鎖、對調「取鎖」與「查詢訂單」的順序，兩者都須使測試失敗；再改成一律取活動鎖，008 須失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式程式碼只建立空殼：`TryLockBySeatMapIdAsync` 一律回 true、不檢查交易，Handler 注入 `IEventRepository` 但不呼叫）。命令為 `docker compose exec -T api dotnet test tests/ProjectC.<專案> --filter FullyQualifiedName~SeatMap`（下列訊息超過 300 字元者截斷）：
    ```
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenEventsCannotBeLocked_ReturnsBusyConflictWithoutQueryingOrders [76 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.UpdateSeatMapRowsHandlerTests.HandleAsync_WhenChangingExistingRow_LocksEventsOfSeatMapWithCancellationToken [9 ms]
      Error Message:
       Expected _eventRepository.LastTryLockSeatMapId to be {7c43b8f0-d541-43f8-8413-e5f6b49f7160}, but found <null>.
    Failed!  - Failed:     2, Passed:    98, Skipped:     0, Total:   100, Duration: 341 ms - ProjectC.Application.Tests.dll (net10.0)
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.TryLockBySeatMapId_WhenAnEventIsShareLocked_ReturnsFalseUntilItIsReleased [69 ms]
      Error Message:
       Expected (TryLockAsync(world.SeatMapId).WaitAsync(WaitTimeout)) to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhenOrderCommitsRightBeforeTheEventLock_SeesTheOrder [24 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.PlaceOrder_WhileRowUpdateIsInProgress_WaitsAndGetsTheNewRow [31 ms]
      Error Message:
       Expected first to refer to System.Runtime.CompilerServices.AsyncTaskMethodBuilder`1+AsyncStateMachineBox`1[System.Threading.Tasks.VoidTaskResult,ProjectC.Infrastructure.Tests.TestSupport.PostgresLockProbe+<WaitUntilAnotherBackendWaitsForLockAsync>d__0] {Status=WaitingForActivation} because 下單
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileJoinQueueHoldsTheEventLock_ReturnsBusyThenSucceeds [55 ms]
      Error Message:
       Expected whileJoining.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileOrderIsInProgress_ReturnsBusyThenRowHasOrder(orderedEventIndex: 1) [32 ms]
      Error Message:
       Expected whileOrdering.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileOrderIsInProgress_ReturnsBusyThenRowHasOrder(orderedEventIndex: 0) [29 ms]
      Error Message:
       Expected whileOrdering.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.TryLockBySeatMapId_WithoutActiveTransaction_Throws [4 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     7, Passed:    34, Skipped:     0, Total:    41, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
      SME-CONCURRENCY-008（`Update_WhenOnlyFillingEmptyRowsWhileOrderIsInProgress_SucceedsWithoutWaiting`）如預期在加鎖前就通過，由下方第三個 `mutate` 佐證。
    - GREEN：
    ```
    Passed!  - Failed:     0, Passed:   100, Skipped:     0, Total:   100, Duration: 337 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    41, Skipped:     0, Total:    41, Duration: 16 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    49, Skipped:     0, Total:    49, Duration: 35 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 重構：N/A。
    - 測試補充：任務描述的並發測試在「對調取鎖與查詢順序」時仍會通過（下單尚未提交時取鎖失敗），因此增加 `Update_WhenOrderCommitsRightBeforeTheEventLock_SeesTheOrder`（下單恰好在取鎖前提交）。
    - 還原驗證（移除活動鎖／對調順序／一律取鎖）：
    ```
    mutation: !await _eventRepository.TryLockBySeatMapIdAsync(seatMapId, cancellationToken) -> cancellationToken.IsCancellationRequested
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdateConcurrencyTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhenOrderCommitsRightBeforeTheEventLock_SeesTheOrder [289 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.PlaceOrder_WhileRowUpdateIsInProgress_WaitsAndGetsTheNewRow [26 ms]
      Error Message:
       Expected first to refer to System.Runtime.CompilerServices.AsyncTaskMethodBuilder`1+AsyncStateMachineBox`1[System.Threading.Tasks.VoidTaskResult,ProjectC.Infrastructure.Tests.TestSupport.PostgresLockProbe+<WaitUntilAnotherBackendWaitsForLockAsync>d__0] {Status=WaitingForActivation} because 下單
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileJoinQueueHoldsTheEventLock_ReturnsBusyThenSucceeds [53 ms]
      Error Message:
       Expected whileJoining.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileOrderIsInProgress_ReturnsBusyThenRowHasOrder(orderedEventIndex: 1) [29 ms]
      Error Message:
       Expected whileOrdering.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhileOrderIsInProgress_ReturnsBusyThenRowHasOrder(orderedEventIndex: 0) [44 ms]
      Error Message:
       Expected whileOrdering.IsSuccess to be False, but found True.
    Failed!  - Failed:     5, Passed:     3, Skipped:     0, Total:     8, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    ```
    mutation:             if (!await _eventRepository.TryLockBySeatMapIdAsync(seatMapId, cancellationToken))
                {
                    return Result.Failure(Error.Conflict("目前有其他操作進行中，請稍後再試。"));
                }
                var seatIdsWithOrders = await _orderRepository.GetSeatIdsWithOrdersAsync(seatMapId, cancellationToken); ->             var seatIdsWithOrders = await _orderRepository.GetSeatIdsWithOrdersAsync(seatMapId, cancellationToken);
                if (!await _eventRepository.TryLockBySeatMapIdAsync(seatMapId, cancellationToken))
                {
                    return Result.Failure(Error.Conflict("目前有其他操作進行中，請稍後再試。"));
                }
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdateConcurrencyTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhenOrderCommitsRightBeforeTheEventLock_SeesTheOrder [392 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    ```
    mutation: if (seatsWithRow.Count > 0) -> if (seatsWithRow.Count >= 0)
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter SeatMapRowUpdateConcurrencyTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapRowUpdateConcurrencyTests.Update_WhenOnlyFillingEmptyRowsWhileOrderIsInProgress_SucceedsWithoutWaiting [92 ms]
      Error Message:
       Expected result.IsSuccess to be True because 目前有其他操作進行中，請稍後再試。, but found False.
    Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.5 明細的 `isRowLocked`（SME-QUERY-004、006）
  - 測試：Handler 測試與端點測試；端點測試斷言 JSON 欄位名稱；排只有大小寫不同時只鎖住其中一排（SME-ROW-010）。SME-QUERY-001～003、005 行為不變，既有測試（`SeatMapAdminEndpointTests`、`SeatMapEditingPersistenceTests`）須維持通過，並將對應的測試名稱寫入紀錄。重新產生前端 API 型別。
  - 預期 RED：欄位一律為 false。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前，DTO 已有欄位但一律回 false，Handler 已注入 IOrderRepository）
    命令：docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetAdminSeatMapDetail"
    ```
      Error Message:
       Expected result.Value.Seats.Where(s => s.IsRowLocked).Select(s => (s.ZoneCode, s.SeatNumber)) to contain exactly 2 items in any order, but it misses {
        {
            Item1 = "A",
            Item2 = "1"
        },
        {
            Item1 = "A",
            Item2 = "2"
        }
    }
      Error Message:
       Expected _orderRepository.LastGetSeatIdsWithOrdersToken to be System.Threading.CancellationToken
    {
        IsCancellationRequested = False,
        {
            {
            }
        }
    }, but found <null>.
      Error Message:
       Expected result.Value.Seats.Where(s => s.IsRowLocked).Select(s => s.RowLabel) to be equal to {"a"}, but found empty collection.
    Failed!  - Failed:     3, Passed:     3, Skipped:     0, Total:     6, Duration: 128 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    上方 Application RED 當時沒有擷取到失敗測試名稱。以下為 2026-12-28 實作完成後補取的證據（不是修改前的 RED），用 `bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/GetAdminSeatMapDetail/GetAdminSeatMapDetailHandler.cs` 取得，一次一個改動，只省略建置訊息、斷言設定說明與堆疊；兩次合計失敗的測試共 3 個：
    ```
    mutation: lockedRows.Contains((s.ZoneCode, s.RowLabel)))) -> false))
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetAdminSeatMapDetail
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSomeSeatsHaveOrders_MarksOnlySeatsOfThoseRowsAsLocked [74 ms]
      Error Message:
       Expected result.Value.Seats.Where(s => s.IsRowLocked).Select(s => (s.ZoneCode, s.SeatNumber)) to contain exactly 2 items in any order, but it misses {
        {
            Item1 = "A",
            Item2 = "1"
        },
        {
            Item1 = "A",
            Item2 = "2"
        }
    }
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenRowLabelsDifferOnlyInCase_MarksOnlyTheOrderedRowAsLocked [7 ms]
      Error Message:
       Expected result.Value.Seats.Where(s => s.IsRowLocked).Select(s => s.RowLabel) to be equal to {"a"}, but found empty collection.
    Failed!  - Failed:     2, Passed:     4, Skipped:     0, Total:     6, Duration: 115 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    ```
    mutation: GetSeatIdsWithOrdersAsync(seatMapId, cancellationToken) -> GetSeatIdsWithOrdersAsync(seatMapId, CancellationToken.None)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetAdminSeatMapDetail
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [23 ms]
      Error Message:
       Expected _orderRepository.LastGetSeatIdsWithOrdersToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
        IsCancellationRequested = False,
        WaitHandle = System.Threading.ManualResetEvent
        {
            Handle = 1088,
            SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
            {
                IsClosed = False,
                IsInvalid = False
            }
        }
    }, but found System.Threading.CancellationToken
    {
        CanBeCanceled = False,
        IsCancellationRequested = False,
        WaitHandle = System.Threading.ManualResetEvent
        {
            Handle = 1092,
            SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
            {
                IsClosed = False,
                IsInvalid = False
            }
        }
    }.
    Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 107 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    還原後重跑同一命令：
    ```
    Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 82 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    命令：docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~GetDetail_WhenRowHasOrder"
    ```
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetDetail_WhenRowHasOrder_MarksOnlySeatsOfThatRowAsLocked [7 s]
      Error Message:
       Expected detail.GetProperty("seats").EnumerateArray().Where(s => s.GetProperty("isRowLocked").GetBoolean()).Select(s => $"{s.GetProperty("zoneCode").GetString()}-{s.GetProperty("seatNumber").GetString()}") to contain exactly 2 items in any order, but it misses {"A-1", "A-2"}
    Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 7 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    GREEN（命令依序為 Application 全部、WebApi --filter SeatMap|ServiceRegistration、Infrastructure --filter SeatMapEditingPersistenceTests）
    ```
    Passed!  - Failed:     0, Passed:   803, Skipped:     0, Total:   803, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    50, Skipped:     0, Total:    50, Duration: 33 s - ProjectC.WebApi.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    14, Skipped:     0, Total:    14, Duration: 16 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    重構：N/A。
    還原驗證：bash scripts/verify-test-evidence.sh mutate（只鎖有訂單的座位而非整排）
    ```
    mutation: lockedRows.Contains((s.ZoneCode, s.RowLabel)))) -> seatIdsWithOrders.Contains(s.Id)))
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetAdminSeatMapDetail
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSomeSeatsHaveOrders_MarksOnlySeatsOfThoseRowsAsLocked [88 ms]
       Expected result.Value.Seats.Where(s => s.IsRowLocked).Select(s => (s.ZoneCode, s.SeatNumber)) to contain exactly 2 items in any order, but it misses {
            Item1 = "A",
            Item2 = "2"
    Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 120 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    SME-QUERY-001～005 既有測試（含於上述 GREEN，皆通過）：SeatMapAdminEndpointTests.GetPageAndDetail_WhenAdminQueries_ReturnOverviewAndSeats（001、003、004）、GetPage_WhenPagedAcrossSameNamedVenues_KeepsOrderAndOrdinals（002）、GetPage_WithOneOrThreeSeatMaps_IssuesSameAggregatedQueries（005）、SeatMapEditingPersistenceTests.GetPageAsync_WhenPaged_ReturnsEveryMapOnceInOrderWithCountsAndStableOrdinals（001、002）。
    前端型別：重啟 api 後執行 docker compose exec -T web npm run generate:api-types，api.generated.ts 只有請求型別改名（FillSeatMapRowsRequest 改為 UpdateSeatMapRowsRequest）；明細回應未宣告在 OpenAPI，isRowLocked 加在手寫型別 web/src/types/apiResponses.ts（隨 2.1）。

## 2. 前端

- [x] 2.1 草稿運算、編輯頁與清單（AWU-SEATMAP-EDIT-001、002、004、008、022～024；其餘 AWU-SEATMAP-EDIT 情境的既有測試須維持通過）
  - 測試：`seatMapEdit.test.ts`、`SeatMapEditPage.test.ts`、`SeatMapManagementPage.test.ts`、`seatMaps.test.ts`。
  - 預期 RED：使用中時已有排的座位仍被略過或唯讀；沒有「已有訂單」標籤；清空排時沒有原因。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：docker compose exec -T web npx vitest run src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapEditPage.test.ts src/pages/admin/SeatMapManagementPage.test.ts src/api/seatMaps.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 略過鎖住的座位，並回報設定、略過與改掉既有排的席數
    AssertionError: expected [ 10, +0, undefined, '' ] to deeply equal [ 8, 2, 2, '' ]
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 改掉的席數以頁面上目前的排判斷，含本次剛填而尚未儲存的排
    AssertionError: expected undefined to be +0 // Object.is equality
     FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除既有的排
    AssertionError: expected '' to be '使用中的座位圖不能清除排' // Object.is equality
     FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-008] 使用中時的差異清單只含排有變更的座位
    AssertionError: expected [ { seatId: 'A-2', rowLabel: '2' } ] to deeply equal [ …(2) ]
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-002] 使用中的座位圖只能設定沒有鎖住的座位的排
    AssertionError: expected '編輯座位圖返回座位圖清單大巨蛋・座位圖 2（3 個座位）已有活動使用這張座…' to contain '已有活動使用這張座位圖，只能設定排；已有訂單的排不能修改。需要改分區、座號…'
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-004] 使用中時套用前顯示設定、略過與改掉既有排的席數，鎖住的不變
    AssertionError: expected '設定排分區A起始號碼結束號碼設定方式固定排名稱依每排座位數排名稱將設定 5…' to contain '將設定 8 席，略過 2 席，其中 2 席會改掉既有的排'
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 使用中時確認後只送出排有變更的座位，取消時不送出
    Error: Cannot call setValue on an empty DOMWrapper.
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 排名稱只有大小寫或分區不同時，不算改到已有訂單的排
    AssertionError: expected '將為 2 席補上排。儲存後無法再修改，確定要儲存嗎？' to contain '補上 2 席'
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除排，改填後可以儲存
    Error: Cannot call setValue on an empty DOMWrapper.
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-024] 儲存時該排已有訂單，重新載入後該排唯讀
    Error: Cannot call setValue on an empty DOMWrapper.
     FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 兩列顯示場館、標籤、沒有排的座位數與狀態，「編輯」前往編輯頁
    AssertionError: expected [ …(2) ] to deeply equal [ …(2) ]
     Test Files  3 failed | 1 passed (4)
          Tests  11 failed | 102 passed (113)

    GREEN（同上命令；重構 toFilledRows -> toChangedRows、fillSeatMapRows -> updateSeatMapRows 之後重跑的結果）：
     ✓ src/api/seatMaps.test.ts (4 tests) 6ms
     ✓ src/utils/seatMapEdit.test.ts (51 tests) 89ms
     ✓ src/pages/admin/SeatMapManagementPage.test.ts (4 tests) 317ms
     ✓ src/pages/admin/SeatMapEditPage.test.ts (54 tests) 13353ms
     Test Files  4 passed (4)
          Tests  113 passed (113)
    docker compose exec -T web npx vue-tsc -b 結束碼 0；docker compose exec -T web npm run lint 結束碼 0。

    還原驗證（restore 模式。注意：舊版 api 沒有 updateSeatMapRows，頁面測試多數因 mock 不存在而以 TypeError 失敗，不代表行為不符；行為證據以實作前的 RED 與下列三個 mutate 為準）：
    $ git stash push -u -- web/src/utils/seatMapEdit.ts web/src/api/seatMaps.ts web/src/pages/admin/SeatMapBulkEditPanel.vue web/src/pages/admin/SeatMapSeatTable.vue web/src/pages/admin/SeatMapEditPage.vue web/src/pages/admin/SeatMapManagementPage.vue
    Saved working directory and index state WIP on feature/seat-map-row-correction: d4a5600 規格：seat-map-row-correction（使用中座位圖可改沒有訂單的排）
    $ git stash list
    stash@{0}: WIP on feature/seat-map-row-correction: d4a5600 規格：seat-map-row-correction（使用中座位圖可改沒有訂單的排）
    $ docker compose exec -T web npx vitest run src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapEditPage.test.ts src/pages/admin/SeatMapManagementPage.test.ts src/api/seatMaps.test.ts
     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 設定排以 PATCH 送出版本與座位 Id
    TypeError: updateSeatMapRows is not a function
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 略過鎖住的座位，並回報設定、略過與改掉既有排的席數
    AssertionError: expected [ 10, +0, undefined, '' ] to deeply equal [ 8, 2, 2, '' ]
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 改掉的席數以頁面上目前的排判斷，含本次剛填而尚未儲存的排
    AssertionError: expected undefined to be +0 // Object.is equality
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-022] 分組時計入使用中被略過的座位
    TypeError: toChangedRows is not a function
     FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除既有的排
    AssertionError: expected '' to be '使用中的座位圖不能清除排' // Object.is equality
     FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-008] 使用中時的差異清單只含排有變更的座位
    TypeError: toChangedRows is not a function
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-002] 未使用的座位圖顯示說明與全部操作
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-002] 使用中的座位圖只能設定沒有鎖住的座位的排
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-003] 依每排座位數設定排，變更數為 45
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-004] 使用中時套用前顯示設定、略過與改掉既有排的席數，鎖住的不變
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > 沒有座位會改掉既有排時，不顯示改掉的席數
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-005] 非整數座號不被批次設定，但可單獨設定
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-006] 改名、刪除、新增後以載入時版本送出整張座位一次
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-007] 改名造成重複時不呼叫 API、不顯示確認
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 使用中時確認後只送出排有變更的座位，取消時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 排名稱只有大小寫或分區不同時，不算改到已有訂單的排
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除排，改填後可以儲存
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-024] 儲存時該排已有訂單，重新載入後該排唯讀
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-009] 409 顯示原因並保留變更，確認重新載入後顯示最新內容
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-009] 重新載入失敗時保留尚未儲存的變更，可再次重新載入
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（逾時）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（網路中斷）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（502）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（504）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-011] 儲存中不能再送出或編輯，失敗後顯示原因且可再次儲存
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時離開須確認，取消留下、確認離開
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 切換到另一張座位圖同樣須確認
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 沒有變更時直接離開
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] beforeunload 只在有變更時攔下
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時登出，直接到登入頁不詢問
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時登入失效，直接到登入頁不詢問
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-013] 404 顯示找不到座位圖與返回清單連結
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-013] 載入失敗顯示錯誤與重試，重試後顯示座位
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 沒有變更時儲存停用（使用中=true）
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 沒有變更時儲存停用（使用中=false）
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 修改後可儲存，改回原值後再次停用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼空白' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號空白' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼 51 字' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號 51 字' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '排 11 字' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '沒有任何座位' 時不送出
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] 50,001 席時不送出，座位表仍只顯示 100 列
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-016] 單席修改與刪除
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-017] 分區篩選回到第 1 頁，並只標示已修改的座位
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > 篩選分區時修改分區代碼，正在編輯的列不會在輸入途中消失
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-019] 批次新增接續既有排號，預覽與加入後一致
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '未選分區' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '起始號碼空白' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '結束號碼空白' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '起始號碼 0' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '起始大於結束' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '起始排號 0' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '固定排名稱空白' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '固定排名稱 11 字' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '每排座位數空白' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '起始排號空白' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '範圍內沒有座位' 時不能套用
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-021] 清除排與修剪空白
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-022] 使用中時分組計入鎖住的座位
    TypeError: Cannot read properties of undefined (reading 'mockReset')
     FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 兩列顯示場館、標籤、沒有排的座位數與狀態，「編輯」前往編輯頁
    AssertionError: expected [ …(2) ] to deeply equal [ …(2) ]
     Test Files  4 failed (4)
          Tests  61 failed | 52 passed (113)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (5613ad4ddc8f85afbfc76586f2841747f78a6dbe)

    mutate 1（不略過鎖住的座位）：--from 'if (seat.original?.isRowLocked) {' --to 'if (false) {'
    $ docker compose exec -T web npx vitest run src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapEditPage.test.ts src/pages/admin/SeatMapManagementPage.test.ts src/api/seatMaps.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 略過鎖住的座位，並回報設定、略過與改掉既有排的席數
    AssertionError: expected [ 10, +0, 4, '' ] to deeply equal [ 8, 2, 2, '' ]
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-004] 使用中時套用前顯示設定、略過與改掉既有排的席數，鎖住的不變
    AssertionError: expected '設定排分區A起始號碼結束號碼設定方式固定排名稱依每排座位數排名稱 將設定 …' to contain '將設定 8 席，略過 2 席，其中 2 席會改掉既有的排'
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-022] 使用中時分組計入鎖住的座位
    AssertionError: expected '設定排分區A起始號碼結束號碼設定方式固定排名稱依每排座位數每排座位數起始排…' to contain '將設定 8 席，略過 2 席'
     Test Files  2 failed | 2 passed (4)
          Tests  3 failed | 110 passed (113)
    結果：測試如預期失敗

    mutate 2（不計改到已有訂單的排）：--from 'if (lockedRows.has(toRowKey(seat.zoneCode, rowLabel))) {' --to 'if (false) {'
    $ docker compose exec -T web npx vitest run src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapEditPage.test.ts src/pages/admin/SeatMapManagementPage.test.ts src/api/seatMaps.test.ts
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 使用中時確認後只送出排有變更的座位，取消時不送出
    AssertionError: expected '將補上 20 席的排、改掉 3 席既有的排。某一排有訂單後就不能再改。確定…' to contain '2 席改到已有訂單的排'
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 112 passed (113)
    結果：測試如預期失敗

    mutate 3（不擋清除排）：--from 'seat.original?.rowLabel != null && !seat.rowLabel.trim()' --to 'false'
    $ docker compose exec -T web npx vitest run src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapEditPage.test.ts src/pages/admin/SeatMapManagementPage.test.ts src/api/seatMaps.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除既有的排
    AssertionError: expected '' to be '使用中的座位圖不能清除排' // Object.is equality
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-023] 使用中時不能清除排，改填後可以儲存
    AssertionError: expected '未儲存的變更：0 儲存' to contain '使用中的座位圖不能清除排'
     Test Files  2 failed | 2 passed (4)
          Tests  2 failed | 111 passed (113)
    結果：測試如預期失敗
- [x] 2.2 窄螢幕版面（AWU-SEATMAP-EDIT-014）
  - 測試：`web/browser-tests` 的既有測試保留未使用的座位圖，另加一個使用中且含鎖住座位的案例，斷言頁面沒有水平捲軸、控制項在視窗內、「已有訂單」標籤可捲動到完整可見。命令：`npm --prefix web run test:browser`（本機執行，web 容器無法啟動瀏覽器）。
  - 預期 RED：在 2.1 之前執行，找不到「已有訂單」標籤。
  - 紀錄（RED／GREEN）：
    RED（在 2.1 之前執行）：npm --prefix web run test:browser
      1) [chromium] › browser-tests\narrowScreen.spec.ts:125:1 › AWU-SEATMAP-EDIT-014 窄螢幕編輯使用中且含鎖住座位的座位圖
        Error: expect(locator).toBeAttached() failed
        Locator: locator('.seat-table').getByText('已有訂單', { exact: true }).first()
        Expected: attached
        Timeout: 5000ms
        Error: element(s) not found
      1 failed
      40 passed
    GREEN 前的測試修正：定位原本取到標籤內的文字節點（el-tag__content，行高小於字型高度，永遠量不到完整可見），改為量 .el-tag 本身；標籤有進場縮放動畫，改用 expect.poll 等它結束。
    GREEN：npm --prefix web run test:browser
      ok 41 [chromium] › browser-tests\narrowScreen.spec.ts:125:1 › AWU-SEATMAP-EDIT-014 窄螢幕編輯使用中且含鎖住座位的座位圖 (936ms)
      ok 40 [chromium] › browser-tests\narrowScreen.spec.ts:107:1 › AWU-SEATMAP-EDIT-014 窄螢幕編輯 50,000 席座位圖 (1.3s)
      41 passed (11.0s)

## 3. 收尾

- [x] 3.1 文件
  - TDD：N/A，純文件。`docs/todo/2026-11-02-deployment-prerequisites.md` 寫升版順序、回滾、查詢修改紀錄的 SQL、開賣期間不要修改既有的排、紀錄表沒有清理機制、取不到鎖的 `409` 可能伴隨 EF Core 的 Error 日誌；`docs/todo/2026-12-24-buyer-ux-followup-todo.md` 更新使用中座位圖的規則並記錄完成，在排端點沒有限流的待辦註明改排會讓下單等待。歸檔時手動更新主規格 `seat-map-editing` 的 Purpose。
  - 紀錄：
    TDD：N/A（純文件）。
    docs/todo/2026-11-02-deployment-prerequisites.md 新增「使用中座位圖改排的升版、回滾與維運」一節；docs/todo/2026-12-24-buyer-ux-followup-todo.md 更新使用中座位圖規則、記錄完成、在限流待辦註明改排會讓下單等待。主規格 seat-map-editing 的 Purpose 依本 task 描述留到歸檔時更新。
- [x] 3.2 50,000 席改排的時間與下單等待（design.md「Risks」）
  - TDD：N/A，效能量測。以 512Mi／0.5 CPU 的 API 容器與獨立資料庫執行 50,000 席全部改排兩次（合併成一筆紀錄、每席不同排而產生 50,000 筆紀錄），各記錄總時間與期間一筆下單的等待時間；總時間須低於 30 秒、容器不得因記憶體不足重啟。超過時先回報再決定作法。
  - 紀錄：
    TDD：N/A（效能量測）。
    環境：自建網路 rowbench-net 與容器 rowbench-db（postgres:16-alpine）、rowbench-redis（redis:7-alpine）、rowbench-api（本機既有的 projectc-api 映像，執行目前程式碼的 Release 發佈、ASPNETCORE_ENVIRONMENT=Production、Mocks:AllowInProduction=true；--memory 512m --memory-swap 512m --cpus 0.5）。資料以 SQL 直接寫入暫用資料庫（schema 由 dotnet ef migrations script 產生）；沒有登入流程，Access Token 以該暫用實例自己的隨機簽章金鑰簽發。每次量測用一張全新的 50,000 席座位圖與一個活動，改排交易取得活動鎖（pg_locks 出現 Events 的 RowShareLock）後才送出下單。結束後容器與網路已刪除。
    cgroup memory.max/memory.swap.max/cpu.max: 536870912 | 0 | 50000 100000
    [合併成一筆紀錄] PATCH rows: status=204 totalMs=13998 
    [合併成一筆紀錄] POST /api/orders（改排持有活動鎖時送出）: status=201 waitMs=6886 sentAfterPatchMs=7306 finishedAfterPatchFinishedMs=194 
    [合併成一筆紀錄] DB 紀錄筆數,席數=1,50000 版本=1
    [合併成一筆紀錄] memory.peak=196812800 OOMKilled=false RestartCount=0 Status=running
    [每席一筆紀錄（50,000 筆）] PATCH rows: status=204 totalMs=18261 
    [每席一筆紀錄（50,000 筆）] POST /api/orders（改排持有活動鎖時送出）: status=201 waitMs=10989 sentAfterPatchMs=7277 finishedAfterPatchFinishedMs=5 
    [每席一筆紀錄（50,000 筆）] DB 紀錄筆數,席數=50000,50000 版本=1
    [每席一筆紀錄（50,000 筆）] memory.peak=458817536 OOMKilled=false RestartCount=0 Status=running
    api 日誌 ERR/FTL 行數=0 
    清理後殘留： 無容器 / 無網路
    memory.peak 為容器啟動以來的累計峰值（第二次約 438 MiB，上限 512 MiB）。結論：兩次總時間 14.0 秒與 18.3 秒，皆低於 30 秒，容器沒有 OOM 或重啟；下單等待 6.9 秒與 11.0 秒。
- [x] 3.3 hardener 最終檢查：依 `.claude/skills/hardener/SKILL.md` 檢查本次的 Handler 與 Repository；發現缺漏時先補 RED。
  - 紀錄：
    範圍：UpdateSeatMapRowsHandler、GetAdminSeatMapDetailHandler、EventRepository.TryLockBySeatMapIdAsync、OrderRepository.GetSeatIdsWithOrdersAsync、SeatMapRepository.AddRowChanges。
    套用前必答：
    - 輸入驗證位置：UpdateSeatMapRowsRequestValidator（Handler 入口，失敗時不開交易）。
    - 權限檢查位置：SeatMapsController 既有的平台管理員授權，本次未改。
    - N+1：無；訂單座位以單一 join 查詢取回。
    - 悲觀鎖：需要。先鎖座位圖列（版本比對），改到已有排的座位時再鎖使用該座位圖的全部活動（下單的第一個鎖是活動列，理由見 design.md）。
    檢查結果：參數驗證、Entity 不存在（404）、狀態不合法（409）、CancellationToken 傳遞與提交時取消、並發（NOWAIT 失敗回 409、未在交易內呼叫拋例外）、例外邊界（只攔截取不到鎖的資料庫錯誤，其餘往外拋）、日誌（只記 Id 與席數，無個資）皆已有實作與測試（UpdateSeatMapRowsHandlerTests、GetAdminSeatMapDetailHandlerTests、SeatMapRowUpdateConcurrencyTests、SeatMapRowUpdatePersistenceTests）。未發現缺漏，沒有修改程式碼，RED／GREEN 為 N/A。
- [x] 3.4 全套測試：後端各測試專案、前端 Vitest、lint、型別檢查、`npm run build`、`test:browser`，並以真實瀏覽器操作編輯頁一次（改排、鎖住的排、`409` 後重新載入）。
  - 紀錄：
    自動化部分（實際輸出）：
    $ docker compose exec -T api dotnet test   # EXIT=0
    Passed!  - Failed:     0, Passed:   194, Skipped:     0, Total:   194, Duration: 236 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   803, Skipped:     0, Total:   803, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 13 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   359, Skipped:     0, Total:   359, Duration: 1 m 33 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1063, Skipped:     0, Total:  1063, Duration: 4 m 19 s - ProjectC.WebApi.Tests.dll (net10.0)
    $ docker compose exec -T web npx vitest run   # EXIT=0
     Test Files  72 passed (72)
          Tests  1899 passed (1899)
    $ docker compose exec -T web npm run lint   # eslint . EXIT=0（無警告輸出）
    $ docker compose exec -T web npx vue-tsc -b   # EXIT=0（無輸出）
    $ docker compose exec -T web npm run build   # EXIT=0
    ✓ built in 2.30s
    $ npm --prefix web run test:browser   # EXIT=0
      41 passed (12.0s)
    開發用 db 已以 docker compose exec -T api dotnet ef database update 套用 20261228140339_AddSeatMapRowChanges。
    真實瀏覽器操作（主 session，2026-12-28）：
    - 沒有使用 claude-in-chrome：兩次連線都回「Browser extension is not connected」（Chrome 沒有執行），改用已安裝的 Playwright Chromium。
    - 環境：暫用的 PostgreSQL、Redis 與 API 容器（目前程式碼的 Release 發佈），前端為 production build，由本機 127.0.0.1:18091 的暫用伺服器供應並代理 /api。沒有攔截或假造任何 API 回應。
    - 登入頁有圖形驗證碼，所以直接在暫用資料庫寫入 refresh token；場館、場次、訂單也以 SQL 寫入。活動鎖定以另一個 psql 交易執行 select ... from "Events" for share 模擬。
    - 資料：A 區 30 席（1～10 排 1、11～20 排 2、21～30 無排），第 1 席有一筆已付款訂單；頁面開著時再以 SQL 對第 12 席新增訂單。
    - 第一次執行有一項不符：腳本預期下單頁排的順序為「1、9、3」，實際為「1、3、9」。buyer-web-ui 規格要求排依數字自然排序，是腳本預期值寫錯；修正預期值並清空暫用資料後重跑整份，程式碼沒有修改。
    $ node run.mjs   # 第二次，完整輸出；腳本為一次性暫存檔，未進版控
    PASS 鎖住的排：第 1 席 A 1 1 已有訂單 [唯讀]；第 10 席 A 10 1 已有訂單 [唯讀]；第 11 席 A 11  [可改：2]
    PASS 批次提示：將設定 10 席，略過 10 席，其中 10 席會改掉既有的排
    PASS 批次補空白：將設定 10 席，略過 0 席
    PASS 確認對話框：將補上 10 席的排、改掉 10 席既有的排。某一排有訂單後就不能再改。確定要儲存嗎？
      PATCH /api/admin/seatmaps/<id>/rows 204
    PASS 改既有的排：Seats 1|10|1|10、9|10|11|20、3|10|21|30；Version 1
    PASS 下單頁顯示新的排：1 排、3 排、9 排
      PATCH /api/admin/seatmaps/<id>/rows 409
    PASS 儲存時該排已有訂單：A 區第 9 排已有訂單，不能修改。 重新載入；Version 1；草稿保留 A 11 已修改 [可改：8]
    PASS 409 後重新載入：重新載入會放棄目前的變更。確定要重新載入嗎？；第 11 席 A 11 9 已有訂單 [唯讀]
      PATCH /api/admin/seatmaps/<id>/rows 409
    PASS 活動鎖定中：目前有其他操作進行中，請稍後再試。 重新載入；從按下儲存到出現訊息 566 ms；Version 1
      PATCH /api/admin/seatmaps/<id>/rows 204
    PASS 鎖釋放後再存：Seats 1|10|1|10、9|10|11|20、7|1|21|21、3|9|22|30；Version 2
    PASS 下單頁再次確認：1 排、3 排、7 排、9 排
    SeatMapRowChanges：
    1|A|2|9|{11,12,13,14,15,16,17,18,19,20}|t
    1|A||3|{21,22,23,24,25,26,27,28,29,30}|t
    2|A|3|7|{21}|t
    PASS 頁面未捕捉的錯誤：0
    EXIT=0
    API log（docker logs rowui-api）：
    [15:10:59 INF] Seat map e8f555e6-09d0-4650-981e-73b1ee95741d was edited by member fd4df69c-20d5-466a-a2a7-d7260d8f1ad1: UpdateRows affected 20 seats
    [15:11:02 INF] Seat map e8f555e6-09d0-4650-981e-73b1ee95741d was edited by member fd4df69c-20d5-466a-a2a7-d7260d8f1ad1: UpdateRows affected 1 seats
    審查：strict-reviewer 第 1 輪 FAIL（task 1.5 的 Application RED 缺失敗測試名稱），補證據後重審 PASS；對抗式審查 PASS，無 blocking。task 3.4 的紀錄另由 strict-reviewer 核對，PASS。
