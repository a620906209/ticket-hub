每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端：編輯規則

- [x] 1.1 `SeatMap` 的整張取代與補排（SME-REPLACE-001、002、005；SME-ROW-001～003）
  - 測試：`SeatMapTests` 斷言保留的 Id、移除、新增、清除排、版本加 1；重複組合、已有排、不屬於該座位圖、空白或過長的排丟例外且內容與版本不變。`SeatPlacementImmutabilityTests` 不修改且仍通過。
  - 預期 RED：空殼沒有改變座位。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（正式程式碼為可編譯空殼：`Version`、`ReplaceSeats`、`FillRows` 無實作）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~SeatMapTests"
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSeatsHaveNoRow_SetsOnlyThoseRowsAndBumpsVersion [100 ms]
      Error Message:
       Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item3 to be "1234567890", but found <null>.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "   ") [8 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "") [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: " ", rowLabel: null) [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "12345678901") [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "", seatNumber: "1", rowLabel: null) [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: null) [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "12345678901") [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "   ") [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "") [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenAnySeatAlreadyHasRow_ThrowsAndKeepsContent [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSameSeatAppearsTwice_ThrowsAndKeepsContent [4 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatsChange_KeepsMatchingIdsRemovesAndAddsAndBumpsVersion [7 ms]
      Error Message:
       Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[2].Item2 to be "4", but "3" differs near "3" (index 0).
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item1 to be "B", but "A" differs near "A" (index 0).
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item3 to be "2", but found <null>.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenCombinationIsDuplicated_ThrowsAndKeepsContent [6 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSeatIsNotInThisSeatMap_ThrowsAndKeepsContent [4 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenRowOmitted_ClearsRow [5 ms]
      Error Message:
       Expected seatMap.Seats[0].RowLabel to be <null>, but found "1".
    Failed!  - Failed:    16, Passed:    11, Skipped:     0, Total:    27, Duration: 193 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```

    還原驗證 A（`restore` 會連同新成員一起移開而編譯失敗，故以 `mutate` 讓 `ReplaceSeats` 回到空殼行為）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Venues/SeatMap.cs --from 'var requestedRows = new' --to 'return; var requestedRows = new' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~SeatMapTests"
    mutation: var requestedRows = new -> return; var requestedRows = new
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "   ") [22 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: " ", rowLabel: null) [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "A", seatNumber: "1", rowLabel: "12345678901") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatIsBlankOrRowTooLong_ThrowsAndKeepsContent(zoneCode: "", seatNumber: "1", rowLabel: null) [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenSeatsChange_KeepsMatchingIdsRemovesAndAddsAndBumpsVersion [13 ms]
      Error Message:
       Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[2].Item2 to be "4", but "3" differs near "3" (index 0).
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item1 to be "B", but "A" differs near "A" (index 0).
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item3 to be "2", but found <null>.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenCombinationIsDuplicated_ThrowsAndKeepsContent [2 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.ReplaceSeats_WhenRowOmitted_ClearsRow [3 ms]
      Error Message:
       Expected seatMap.Seats[0].RowLabel to be <null>, but found "1".
    Failed!  - Failed:     8, Passed:    19, Skipped:     0, Total:    27, Duration: 122 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 B（讓 `FillRows` 回到空殼行為）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Venues/SeatMap.cs --from 'var seatsById = _seats' --to 'return; var seatsById = _seats' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~SeatMapTests"
    mutation: var seatsById = _seats -> return; var seatsById = _seats
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSeatsHaveNoRow_SetsOnlyThoseRowsAndBumpsVersion [69 ms]
      Error Message:
       Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[1].Item3 to be "1234567890", but found <null>.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: null) [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "12345678901") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "   ") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenRowIsBlankOrTooLong_ThrowsAndKeepsContent(rowLabel: "") [2 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenAnySeatAlreadyHasRow_ThrowsAndKeepsContent [2 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSameSeatAppearsTwice_ThrowsAndKeepsContent [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Venues.SeatMapTests.FillRows_WhenSeatIsNotInThisSeatMap_ThrowsAndKeepsContent [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     8, Passed:    19, Skipped:     0, Total:    27, Duration: 121 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    GREEN（Domain 測試專案整體，含未修改的 `SeatPlacementImmutabilityTests`）。重構：N/A

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests
    Passed!  - Failed:     0, Passed:   191, Skipped:     0, Total:   191, Duration: 103 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```
- [x] 1.2 EF 對映、migration 與 Repository（SME-QUERY-001、002、005；SME-REPLACE-006）
  - 測試：`ProjectC.Infrastructure.Tests`（Testcontainers）斷言取代與補排後重新讀回的內容、50,000 席取代、分頁排序與序號、版本鎖定讀取沒有交易時拋例外、是否已有活動使用。Migration 以容器內 `dotnet ef migrations add` 產生，確認只新增 `Version`（`Seat.Id` 改為 `ValueGeneratedNever()` 只影響快照），且沒有待產生的模型變更。
  - 預期 RED：查詢空殼回傳空頁；`RowLabel` 的修改未寫入。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（Repository 查詢為空殼；migration `AddSeatMapVersion` 已先產生，因為 1.1 加入的 `Version` 依慣例已進 EF 模型，沒有欄位時所有座位圖查詢都會出現資料庫錯誤而非斷言失敗。整張取代失敗原因是 `Seat.Id` 仍為 `ValueGeneratedOnAdd`。`FillRows_WhenSaved…` 在此階段已通過：`private set` 加上 change tracking 即會寫入 `RowLabel`，與 tasks 原預期不同）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~SeatMapEditingPersistenceTests"
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_InTransaction_ReturnsDatabaseVersionNotTrackedOne(isForUpdate: True) [512 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_InTransaction_ReturnsDatabaseVersionNotTrackedOne(isForUpdate: False) [11 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetSeatMapIdsInUseAsync_ReturnsDistinctMapsUsedByAnyOrganizerEvent [216 ms]
      Error Message:
       Expected inUse to contain exactly 2 items in any order, but it misses {{d5e7d8f8-244c-4ae7-ba19-6aa7567cf81f}, {028f9183-5f7e-4fb2-a0af-083993ee99fa}}
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_WithoutTransaction_Throws(isForUpdate: False) [13 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_WithoutTransaction_Throws(isForUpdate: True) [7 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_HoldsExpectedRowLock(isForUpdate: True, otherLockClause: "FOR SHARE", isOtherBlocked: True) [46 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_HoldsExpectedRowLock(isForUpdate: False, otherLockClause: "FOR UPDATE", isOtherBlocked: True) [11 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.ReplaceSeats_WhenSaved_ReloadsWithKeptIdNewSeatsAndVersion [27 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.ReplaceSeats_WithFiftyThousandDifferentSeats_ReplacesAll [2 s]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetPageAsync_WhenCancelled_Throws [6 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetPageAsync_WhenPaged_ReturnsEveryMapOnceInOrderWithCountsAndStableOrdinals [264 ms]
      Error Message:
       Expected page.TotalCount to be 5, but found 0 (difference of -5).
    Failed!  - Failed:    11, Passed:     3, Skipped:     0, Total:    14, Duration: 3 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    GREEN。重構：N/A

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~SeatMapEditingPersistenceTests"
    Passed!  - Failed:     0, Passed:    14, Skipped:     0, Total:    14, Duration: 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    還原驗證 A（移開 `ValueGeneratedNever()`；退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatMapEditingPersistenceTests
    $ git stash push -u -- src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatMapEditingPersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_InTransaction_ReturnsDatabaseVersionNotTrackedOne(isForUpdate: True) [450 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_InTransaction_ReturnsDatabaseVersionNotTrackedOne(isForUpdate: False) [8 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.ReplaceSeats_WhenSaved_ReloadsWithKeptIdNewSeatsAndVersion [28 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.ReplaceSeats_WithFiftyThousandDifferentSeats_ReplacesAll [2 s]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
    Failed!  - Failed:     4, Passed:    10, Skipped:     0, Total:    14, Duration: 4 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/seat-map-editing
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/seat-map-editing/tasks.md
    	modified:   src/ProjectC.Domain/Events/IEventRepository.cs
    	modified:   src/ProjectC.Domain/Venues/ISeatMapRepository.cs
    	modified:   src/ProjectC.Domain/Venues/Seat.cs
    	modified:   src/ProjectC.Domain/Venues/SeatMap.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/EventRepository.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrderDetail/GetMyOrderDetailHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrders/GetMyOrdersHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeEventRepository.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeSeatMapRepository.cs
    	modified:   tests/ProjectC.Domain.Tests/Venues/SeatMapTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/JoinPurchaseQueueHandlerIntegrationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/OrderServiceQueueModeLinearizationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/TestSupport/InterceptingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceLeaderElectionTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueMirrorReconciliationTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/CountingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/OrganizerScopingFaultInjectionWebApplicationFactory.cs
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	src/ProjectC.Domain/Venues/SeatDefinition.cs
    	src/ProjectC.Domain/Venues/SeatMapPage.cs
    	src/ProjectC.Domain/Venues/SeatRowAssignment.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.Designer.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.cs
    	tests/ProjectC.Infrastructure.Tests/Venues/SeatMapEditingPersistenceTests.cs
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (067049b106403b3e8b642f7ac97d0e72eb60536d)
    ```

    還原驗證 B（清單查詢回到空殼行為；新查詢方法整檔 `restore` 會編譯失敗，故用 `mutate`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs --from 'var totalCount = await' --to 'return new SeatMapPage([], 0); var totalCount = await' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~SeatMapEditingPersistenceTests"
    mutation: var totalCount = await -> return new SeatMapPage([], 0); var totalCount = await
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatMapEditingPersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetPageAsync_WhenCancelled_Throws [14 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetPageAsync_WhenPaged_ReturnsEveryMapOnceInOrderWithCountsAndStableOrdinals [207 ms]
      Error Message:
       Expected page.TotalCount to be 5, but found 0 (difference of -5).
    Failed!  - Failed:     2, Passed:    12, Skipped:     0, Total:    14, Duration: 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 C（拿掉 `FOR UPDATE`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs --from '{seatMapId} FOR UPDATE' --to '{seatMapId}' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~SeatMapEditingPersistenceTests"
    mutation: {seatMapId} FOR UPDATE -> {seatMapId}
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatMapEditingPersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_HoldsExpectedRowLock(isForUpdate: True, otherLockClause: "FOR SHARE", isOtherBlocked: True) [30 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     1, Passed:    13, Skipped:     0, Total:    14, Duration: 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 D（拿掉 `FOR SHARE`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs --from '{seatMapId} FOR SHARE' --to '{seatMapId}' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~SeatMapEditingPersistenceTests"
    mutation: {seatMapId} FOR SHARE -> {seatMapId}
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatMapEditingPersistenceTests
      Failed ProjectC.Infrastructure.Tests.Venues.SeatMapEditingPersistenceTests.GetVersionLocked_HoldsExpectedRowLock(isForUpdate: False, otherLockClause: "FOR UPDATE", isOtherBlocked: True) [18 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     1, Passed:    13, Skipped:     0, Total:    14, Duration: 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.3 整張取代 Handler 與驗證（SME-REPLACE-001～005；SME-CONCURRENCY-001、004、005）
  - 測試：`ProjectC.Application.Tests` 斷言檢查順序、三種 `409`（版本、使用中、重複）各自的中文訊息、各拒絕情境不提交、超過上限只有一項錯誤、日誌內容、傳遞 `CancellationToken`。
  - 預期 RED：Handler 空殼沒有更新座位圖。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（驗證器與 Handler 皆為空殼：無任何規則、直接回傳成功）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests"
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_LocksBeforeCheckingUsageAndLoading [36 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"LockForUpdate", "SeatMapInUse", "Load"}, but found empty collection.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging [9 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeUsageAndDuplicate [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenOverSeatLimit_ReturnsSingleError [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSeatsDuplicated_ReturnsDuplicateConflict [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [9 ms]
      Error Message:
       Expected _seatMapRepository.LastGetVersionToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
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
    }, but found <null>.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenNotUsed_ReplacesSeatsAndCommits [52 ms]
      Error Message:
       Expected field _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[2].Item2 to be "4", but "2" differs near "2" (index 0).
    Expected _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)) to contain exactly 3 items in any order, but it misses {
        {
            Item1 = "B",
            Item2 = "2",
            Item3 = "2"
        }
    }
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount [4 ms]
      Error Message:
       Expected var entry = _logger.Entries to contain a single item, but the collection is empty.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSeatMapMissing_ReturnsNotFoundBeforeSeatChecks [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenUsedByEvent_ReturnsInUseConflictBeforeDuplicate [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "空清單", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少清單", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats =  }, field: "Seats") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少版本", request: ReplaceSeatMapSeatsRequest { Version = , Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Version") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "null 元素", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0]") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區空白", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區缺少", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [7 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "座號 51 字", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].SeatNumber") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排 11 字", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排只有空白", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區含空字元", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排含空字元", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:    21, Passed:     0, Skipped:     0, Total:    21, Duration: 180 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN。重構：N/A

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests"
    Passed!  - Failed:     0, Passed:    21, Skipped:     0, Total:    21, Duration: 165 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    還原驗證 A（Handler 回到空殼行為；Handler 為新檔，整檔 `restore` 會編譯失敗，故用 `mutate`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/ReplaceSeatMapSeats/ReplaceSeatMapSeatsHandler.cs --from 'var validation = await' --to 'return Result.Success(); var validation = await' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests"
    mutation: var validation = await -> return Result.Success(); var validation = await
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_LocksBeforeCheckingUsageAndLoading [54 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"LockForUpdate", "SeatMapInUse", "Load"}, but found empty collection.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging [11 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeUsageAndDuplicate [6 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenOverSeatLimit_ReturnsSingleError [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSeatsDuplicated_ReturnsDuplicateConflict [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [10 ms]
      Error Message:
       Expected _seatMapRepository.LastGetVersionToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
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
    }, but found <null>.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenNotUsed_ReplacesSeatsAndCommits [46 ms]
      Error Message:
       Expected field _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[0].Item3 to be "1", but found <null>.
    Expected field _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel))[2].Item2 to be "4", but "2" differs near "2" (index 0).
    Expected _seatMap.Seats.Select(s => (s.ZoneCode, s.SeatNumber, s.RowLabel)) to contain exactly 3 items in any order, but it misses {
        {
            Item1 = "B",
            Item2 = "2",
            Item3 = "2"
        }
    }
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount [3 ms]
      Error Message:
       Expected var entry = _logger.Entries to contain a single item, but the collection is empty.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenSeatMapMissing_ReturnsNotFoundBeforeSeatChecks [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenUsedByEvent_ReturnsInUseConflictBeforeDuplicate [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "空清單", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少清單", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats =  }, field: "Seats") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少版本", request: ReplaceSeatMapSeatsRequest { Version = , Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Version") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "null 元素", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0]") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區空白", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [8 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區缺少", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "座號 51 字", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].SeatNumber") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排 11 字", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排只有空白", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "分區含空字元", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].ZoneCode") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排含空字元", request: ReplaceSeatMapSeatsRequest { Version = 0, Seats = ProjectC.Application.Venues.CreateSeatMap.SeatRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:    21, Passed:     0, Skipped:     0, Total:    21, Duration: 197 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 B（拿掉版本比對）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/ReplaceSeatMapSeats/ReplaceSeatMapSeatsHandler.cs --from 'if (version != request.Version)' --to 'if (false)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests"
    mutation: if (version != request.Version) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeUsageAndDuplicate [53 ms]
      Error Message:
       Expected result.Error!.Message to be a match with the expectation, but it differs at index 4:
           ↓ (actual)
      "座位圖已有活動使用，只能補上空白的排，或另建新座位圖。"
      "座位圖已被修改，請重新載入。"
           ↑ (expected)
    Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 188 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 C（拿掉「已有活動使用」檢查）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/ReplaceSeatMapSeats/ReplaceSeatMapSeatsHandler.cs --from 'if (seatMapIdsInUse.Count > 0)' --to 'if (seatMapIdsInUse.Count > int.MaxValue)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests"
    mutation: if (seatMapIdsInUse.Count > 0) -> if (seatMapIdsInUse.Count > int.MaxValue)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~ReplaceSeatMapSeatsHandlerTests
      Failed ProjectC.Application.Tests.Venues.ReplaceSeatMapSeatsHandlerTests.HandleAsync_WhenUsedByEvent_ReturnsInUseConflictBeforeDuplicate [21 ms]
      Error Message:
       Expected result.Error!.Message to be a match with the expectation, but it differs at index 2:
         ↓ (actual)
      "座位清單中有重複的分區代碼與座位編號。"
      "座位圖已有活動使用，只能補上空白的排，或另建新座位圖。"
         ↑ (expected)
    Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 196 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.4 補排 Handler 與驗證（SME-ROW-001～005；SME-CONCURRENCY-001、004、005）
  - 測試：同 1.3，另斷言不屬於該座位圖優先於已有排、同一座位重複回 `Validation`、整批不變。
  - 預期 RED：Handler 空殼沒有更新座位圖。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（驗證器與 Handler 皆為空殼：無任何規則、直接回傳成功）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatNotInSeatMapAndAnotherHasRow_ReturnsNotFound [40 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenAnySeatAlreadyHasRow_ReturnsConflictAndChangesNothing [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LocksBeforeLoadingAndPassesCancellationToken [8 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"LockForUpdate", "Load"}, but found empty collection.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenOverSeatLimit_ReturnsSingleError [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "空清單", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少清單", request: FillSeatMapRowsRequest { Version = 0, Seats =  }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少版本", request: FillSeatMapRowsRequest { Version = , Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Version") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "null 元素", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0]") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少座位 Id", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].SeatId") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排為 null", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排為空字串", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排只有空白", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排 11 字", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排含空字元", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "同一座位兩次", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging [8 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatMapMissing_ReturnsNotFound [8 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatsHaveNoRow_FillsRowsAndCommits [6 ms]
      Error Message:
       Expected _seatMap.Seats.OrderBy(s => s.SeatNumber).Select(s => s.RowLabel) to be equal to {"1", "2", "9"}, but {<null>, <null>, "9"} differs at index 0.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount [3 ms]
      Error Message:
       Expected var entry = _logger.Entries to contain a single item, but the collection is empty.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeSeatChecks [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:    20, Passed:     0, Skipped:     0, Total:    20, Duration: 131 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN。重構：N/A

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
    Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20, Duration: 127 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    還原驗證 A（Handler 回到空殼行為；Handler 為新檔，整檔 `restore` 會編譯失敗，故用 `mutate`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/FillSeatMapRows/FillSeatMapRowsHandler.cs --from 'var validation = await' --to 'return Result.Success(); var validation = await' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
    mutation: var validation = await -> return Result.Success(); var validation = await
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~FillSeatMapRowsHandlerTests
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatNotInSeatMapAndAnotherHasRow_ReturnsNotFound [49 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenAnySeatAlreadyHasRow_ReturnsConflictAndChangesNothing [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LocksBeforeLoadingAndPassesCancellationToken [7 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"LockForUpdate", "Load"}, but found empty collection.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenOverSeatLimit_ReturnsSingleError [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "空清單", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少清單", request: FillSeatMapRowsRequest { Version = 0, Seats =  }, field: "Seats") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少版本", request: FillSeatMapRowsRequest { Version = , Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Version") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "null 元素", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0]") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "缺少座位 Id", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].SeatId") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排為 null", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排為空字串", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排只有空白", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排 11 字", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "排含空字元", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats[0].RowLabel") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenContentInvalid_ReturnsValidationBeforeAnyQuery(reason: "同一座位兩次", request: FillSeatMapRowsRequest { Version = 0, Seats = ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest[] }, field: "Seats") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenCancelledAtCommit_ThrowsWithoutLogging [12 ms]
      Error Message:
       Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatMapMissing_ReturnsNotFound [2 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatsHaveNoRow_FillsRowsAndCommits [5 ms]
      Error Message:
       Expected _seatMap.Seats.OrderBy(s => s.SeatNumber).Select(s => s.RowLabel) to be equal to {"1", "2", "9"}, but {<null>, <null>, "9"} differs at index 0.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSucceeds_LogsSeatMapOperatorOperationAndSeatCount [3 ms]
      Error Message:
       Expected var entry = _logger.Entries to contain a single item, but the collection is empty.
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeSeatChecks [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:    20, Passed:     0, Skipped:     0, Total:    20, Duration: 149 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 B（拿掉版本比對）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/FillSeatMapRows/FillSeatMapRowsHandler.cs --from 'if (version != request.Version)' --to 'if (false)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
    mutation: if (version != request.Version) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~FillSeatMapRowsHandlerTests
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenVersionStale_ReturnsVersionConflictBeforeSeatChecks [37 ms]
      Error Message:
       Expected result.Error!.Type to be ErrorType.Conflict {value: 2}, but found ErrorType.NotFound {value: 1}.
    Failed!  - Failed:     1, Passed:    19, Skipped:     0, Total:    20, Duration: 233 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 C（拿掉「座位不屬於座位圖」檢查）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/FillSeatMapRows/FillSeatMapRowsHandler.cs --from 'if (assignments.Any(a => !seatsById.ContainsKey(a.SeatId)))' --to 'if (false)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
    mutation: if (assignments.Any(a => !seatsById.ContainsKey(a.SeatId))) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~FillSeatMapRowsHandlerTests
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenSeatNotInSeatMapAndAnotherHasRow_ReturnsNotFound [72 ms]
      Error Message:
       Expected result.Error!.Type to be ErrorType.NotFound {value: 1}, but found ErrorType.Conflict {value: 2}.
    Failed!  - Failed:     1, Passed:    19, Skipped:     0, Total:    20, Duration: 138 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 D（拿掉「已有排」檢查）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/FillSeatMapRows/FillSeatMapRowsHandler.cs --from 'if (assignments.Any(a => seatsById[a.SeatId].RowLabel is not null))' --to 'if (false)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~FillSeatMapRowsHandlerTests"
    mutation: if (assignments.Any(a => seatsById[a.SeatId].RowLabel is not null)) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~FillSeatMapRowsHandlerTests
      Failed ProjectC.Application.Tests.Venues.FillSeatMapRowsHandlerTests.HandleAsync_WhenAnySeatAlreadyHasRow_ReturnsConflictAndChangesNothing [2 ms]
      Error Message:
       System.InvalidOperationException : Seat 'ada02bb1-edd6-4c33-9dd4-eef73c9d6984' already has a row.
    Failed!  - Failed:     1, Passed:    19, Skipped:     0, Total:    20, Duration: 132 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.5 清單與明細 Handler（SME-QUERY-001～004）
  - 測試：`ProjectC.Application.Tests` 斷言欄位對應、分頁參數錯誤、找不到。
  - 預期 RED：空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（兩個 Handler 皆為空殼：清單回空頁、明細回找不到）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetAdminSeatMap"
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSeatMapExists_ReturnsVersionUsageAndSeats(isUsed: True) [41 ms]
      Error Message:
       Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 0, pageSize: 20, field: "Page") [41 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSeatMapExists_ReturnsVersionUsageAndSeats(isUsed: False) [6 ms]
      Error Message:
       Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 1, pageSize: 0, field: "PageSize") [6 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 10001, pageSize: 20, field: "Page") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 1, pageSize: 101, field: "PageSize") [4 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [14 ms]
      Error Message:
       Expected _seatMapRepository.LastGetByIdToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
        IsCancellationRequested = False,
        WaitHandle = System.Threading.ManualResetEvent
        {
            Handle = 1112,
            SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
            {
                IsClosed = False,
                IsInvalid = False
            }
        }
    }, but found <null>.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [7 ms]
      Error Message:
       Expected _seatMapRepository.LastGetPageToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
        IsCancellationRequested = False,
        WaitHandle = System.Threading.ManualResetEvent
        {
            Handle = 1116,
            SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
            {
                IsClosed = False,
                IsInvalid = False
            }
        }
    }, but found <null>.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPageHasSeatMaps_MapsEveryFieldAndMarksUsedOnes [43 ms]
      Error Message:
       Expected property result.Value.Items to contain exactly 2 items in order, but it misses {
        ProjectC.Application.Venues.GetAdminSeatMaps.AdminSeatMapSummaryDto
        {
            Id = {bf7a807b-a11f-4725-8b55-65547ff56032},
            IsUsedByEvents = True,
            Ordinal = 1,
            SeatCount = 3,
            SeatsWithoutRowCount = 2,
            VenueId = {9a0dc4d9-335f-4325-b0c0-8411a8f032d9},
            VenueName = "場館甲"
        },
        ProjectC.Application.Venues.GetAdminSeatMaps.AdminSeatMapSummaryDto
        {
            Id = {ce3aa1c7-59e2-4485-98a7-5a0498b67e99},
            IsUsedByEvents = False,
            Ordinal = 2,
            SeatCount = 5,
            SeatsWithoutRowCount = 0,
            VenueId = {9a0dc4d9-335f-4325-b0c0-8411a8f032d9},
            VenueName = "場館甲"
        }
    }
    Expected property result.Value.TotalCount to be 7, but found 0.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Match (JSON) member by name (or throw)
    - Always be strict about the collection order
    - Without automatic conversion
    Failed!  - Failed:     9, Passed:     1, Skipped:     0, Total:    10, Duration: 121 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN。重構：N/A

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetAdminSeatMap"
    Passed!  - Failed:     0, Passed:    10, Skipped:     0, Total:    10, Duration: 91 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    還原驗證 A（清單 Handler 回到空頁；Handler 為新檔，故用 `mutate`）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/GetAdminSeatMaps/GetAdminSeatMapsHandler.cs --from 'var validation = await' --to 'return Result<PagedResultDto<AdminSeatMapSummaryDto>>.Success(new PagedResultDto<AdminSeatMapSummaryDto>([], pageRequest.Page, pageRequest.PageSize, 0)); var validation = await' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetAdminSeatMap"
    mutation: var validation = await -> return Result<PagedResultDto<AdminSeatMapSummaryDto>>.Success(new PagedResultDto<AdminSeatMapSummaryDto>([], pageRequest.Page, pageRequest.PageSize, 0)); var validation = await
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetAdminSeatMap
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 0, pageSize: 20, field: "Page") [48 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 1, pageSize: 0, field: "PageSize") [5 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 10001, pageSize: 20, field: "Page") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPagingOutOfRange_ReturnsValidationWithoutQuery(page: 1, pageSize: 101, field: "PageSize") [3 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [7 ms]
      Error Message:
       Expected _seatMapRepository.LastGetPageToken to be System.Threading.CancellationToken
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
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapsHandlerTests.HandleAsync_WhenPageHasSeatMaps_MapsEveryFieldAndMarksUsedOnes [12 ms]
      Error Message:
       Expected property result.Value.Items to contain exactly 2 items in order, but it misses {
        ProjectC.Application.Venues.GetAdminSeatMaps.AdminSeatMapSummaryDto
        {
            Id = {3249bdd3-7d97-4256-bc37-c0a304a6579e},
            IsUsedByEvents = True,
            Ordinal = 1,
            SeatCount = 3,
            SeatsWithoutRowCount = 2,
            VenueId = {4fd288b9-ebf2-4219-bfc9-c41e911a1a33},
            VenueName = "場館甲"
        },
        ProjectC.Application.Venues.GetAdminSeatMaps.AdminSeatMapSummaryDto
        {
            Id = {f218a368-2b18-4bcd-b3c0-2e020d27445e},
            IsUsedByEvents = False,
            Ordinal = 2,
            SeatCount = 5,
            SeatsWithoutRowCount = 0,
            VenueId = {4fd288b9-ebf2-4219-bfc9-c41e911a1a33},
            VenueName = "場館甲"
        }
    }
    Expected property result.Value.TotalCount to be 7, but found 0.
    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Match (JSON) member by name (or throw)
    - Always be strict about the collection order
    - Without automatic conversion
    Failed!  - Failed:     6, Passed:     4, Skipped:     0, Total:    10, Duration: 110 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 B（明細 Handler 回到空殼行為）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/GetAdminSeatMapDetail/GetAdminSeatMapDetailHandler.cs --from 'var seatMap = await' --to 'return Result<AdminSeatMapDetailDto>.Failure(SeatMapEditErrors.NotFound(seatMapId)); var seatMap = await' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetAdminSeatMap"
    mutation: var seatMap = await -> return Result<AdminSeatMapDetailDto>.Failure(SeatMapEditErrors.NotFound(seatMapId)); var seatMap = await
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetAdminSeatMap
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSeatMapExists_ReturnsVersionUsageAndSeats(isUsed: True) [39 ms]
      Error Message:
       Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSeatMapExists_ReturnsVersionUsageAndSeats(isUsed: False) [3 ms]
      Error Message:
       Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Venues.GetAdminSeatMapDetailHandlerTests.HandleAsync_WhenSucceeds_PassesCancellationTokenToEveryQuery [10 ms]
      Error Message:
       Expected _seatMapRepository.LastGetByIdToken to be System.Threading.CancellationToken
    {
        CanBeCanceled = True,
        IsCancellationRequested = False,
        WaitHandle = System.Threading.ManualResetEvent
        {
            Handle = 1096,
            SafeWaitHandle = Microsoft.Win32.SafeHandles.SafeWaitHandle
            {
                IsClosed = False,
                IsInvalid = False
            }
        }
    }, but found <null>.
    Failed!  - Failed:     3, Passed:     7, Skipped:     0, Total:    10, Duration: 83 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

## 2. 後端：端點與競態

- [x] 2.1 `SeatMapsController`（SME-QUERY-001～005、SME-REPLACE-001～005、SME-ROW-001～005、SME-CONCURRENCY-005、SME-AUTHZ-001；RBL-016、017）
  - 測試：`ProjectC.WebApi.Tests` 以 HTTP 與真實資料庫驗證狀態碼、`title`、權限（四個端點各三種身分）、本文上限；SME-ROW-001 以實際下單付款後的活動座位查詢斷言排，並比對補排前後訂單明細的分區代碼、座位編號與票券，以及座位狀態皆不變；查詢次數（SME-QUERY-005）以 `TestSupport/QueryCountingInterceptor.cs` 比較 1 張與 3 張時的命令數，並斷言清單查詢沒有逐列讀取座位（檢查命令文字為彙總）。本文上限的 `413` 以真實 Kestrel 驗證（擴充 `RequestBodyLimitsKestrelTests`）。
  - 預期 RED：端點回 `404`。
  - 同步更新 `ServiceRegistrationSnapshot.baseline.txt`、路由慣例測試涉及的清單與 `docs/api-conventions.md` 的分頁「已套用」清單與排序例外。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（控制器尚未建立；RBL-016 兩例因端點不存在、伺服器未讀完本文即回應而呈現 Broken pipe，其餘皆為斷言失敗）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapAdminEndpointTests|FullyQualifiedName~EditSeatMap_"
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PUT") [1 s]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PATCH") [399 ms]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPage_WhenPagedAcrossSameNamedVenues_KeepsOrderAndOrdinals [7 s]
      Error Message:
       System.Net.Http.HttpRequestException : Response status code does not indicate success: 404 (Not Found).
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyExceedsEndpointLimit_Returns413AndKeepsSeatMap(method: "PUT") [489 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.RequestEntityTooLarge {value: 413}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyExceedsEndpointLimit_Returns413AndKeepsSeatMap(method: "PATCH") [417 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.RequestEntityTooLarge {value: 413}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenSeatMapHasSoldOrder_ShowsRowInEventSeatsAndKeepsOrder [4 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.Replace_WhenSeatMapUnused_AppliesAddedRemovedAndClearedRows [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPageAndDetail_WhenAdminQueries_ReturnOverviewAndSeats [2 s]
      Error Message:
       Expected listResponse.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPage_WithOneOrThreeSeatMaps_IssuesSameAggregatedQueries [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenRejectedOrUnused_ReturnsExpectedStatus [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.SeatMapEndpoints_WhenCallerIsNotPlatformAdmin_Return401Or403AndChangeNothing [2 s]
      Error Message:
       Expected (client.GetAsync(SeatMapsPath)).StatusCode to be HttpStatusCode.Unauthorized {value: 401}, but found HttpStatusCode.NotFound {value: 404}.
    Failed!  - Failed:    12, Passed:     0, Skipped:     0, Total:    12, Duration: 26 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    GREEN

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapAdminEndpointTests|FullyQualifiedName~EditSeatMap_"
    Passed!  - Failed:     0, Passed:    12, Skipped:     0, Total:    12, Duration: 28 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    還原驗證 A（移除 SeatMapsController；退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.WebApi/Controllers/SeatMapsController.cs -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapAdminEndpointTests|FullyQualifiedName~EditSeatMap_"
    $ git stash push -u -- src/ProjectC.WebApi/Controllers/SeatMapsController.cs
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~SeatMapAdminEndpointTests|FullyQualifiedName~EditSeatMap_
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PUT") [1 s]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PATCH") [402 ms]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPage_WhenPagedAcrossSameNamedVenues_KeepsOrderAndOrdinals [6 s]
      Error Message:
       System.Net.Http.HttpRequestException : Response status code does not indicate success: 404 (Not Found).
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyExceedsEndpointLimit_Returns413AndKeepsSeatMap(method: "PUT") [476 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.RequestEntityTooLarge {value: 413}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyExceedsEndpointLimit_Returns413AndKeepsSeatMap(method: "PATCH") [404 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.RequestEntityTooLarge {value: 413}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenSeatMapHasSoldOrder_ShowsRowInEventSeatsAndKeepsOrder [3 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.Replace_WhenRejected_ReturnsProblemAndKeepsSeatMap [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.Replace_WhenSeatMapUnused_AppliesAddedRemovedAndClearedRows [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPageAndDetail_WhenAdminQueries_ReturnOverviewAndSeats [2 s]
      Error Message:
       Expected listResponse.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.GetPage_WithOneOrThreeSeatMaps_IssuesSameAggregatedQueries [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.FillRows_WhenRejectedOrUnused_ReturnsExpectedStatus [3 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.SeatMapEndpoints_WhenCallerIsNotPlatformAdmin_Return401Or403AndChangeNothing [3 s]
      Error Message:
       Expected (client.GetAsync(SeatMapsPath)).StatusCode to be HttpStatusCode.Unauthorized {value: 401}, but found HttpStatusCode.NotFound {value: 404}.
    Failed!  - Failed:    12, Passed:     0, Skipped:     0, Total:    12, Duration: 27 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    Already up to date.
    On branch feature/seat-map-editing
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   docs/api-conventions.md
    	modified:   openspec/changes/seat-map-editing/tasks.md
    	modified:   src/ProjectC.Domain/Events/IEventRepository.cs
    	modified:   src/ProjectC.Domain/Venues/ISeatMapRepository.cs
    	modified:   src/ProjectC.Domain/Venues/Seat.cs
    	modified:   src/ProjectC.Domain/Venues/SeatMap.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/EventRepository.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs
    	modified:   src/ProjectC.WebApi/Extensions/ApplicationHandlerServiceCollectionExtensions.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrderDetail/GetMyOrderDetailHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrders/GetMyOrdersHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeEventRepository.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeSeatMapRepository.cs
    	modified:   tests/ProjectC.Domain.Tests/Venues/SeatMapTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/JoinPurchaseQueueHandlerIntegrationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/OrderServiceQueueModeLinearizationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/TestSupport/InterceptingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceLeaderElectionTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueMirrorReconciliationTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/RequestBodyLimits/RequestBodyLimitsKestrelTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/CountingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/OrganizerScopingFaultInjectionWebApplicationFactory.cs
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	src/ProjectC.Application/Venues/FillSeatMapRows/
    	src/ProjectC.Application/Venues/GetAdminSeatMapDetail/
    	src/ProjectC.Application/Venues/GetAdminSeatMaps/
    	src/ProjectC.Application/Venues/ReplaceSeatMapSeats/
    	src/ProjectC.Application/Venues/SeatMapEditErrors.cs
    	src/ProjectC.Domain/Venues/SeatDefinition.cs
    	src/ProjectC.Domain/Venues/SeatMapPage.cs
    	src/ProjectC.Domain/Venues/SeatRowAssignment.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.Designer.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.cs
    	src/ProjectC.WebApi/Controllers/SeatMapsController.cs
    	tests/ProjectC.Application.Tests/Venues/FillSeatMapRowsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapDetailHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/ReplaceSeatMapSeatsHandlerTests.cs
    	tests/ProjectC.Infrastructure.Tests/Venues/SeatMapEditingPersistenceTests.cs
    	tests/ProjectC.WebApi.Tests/Venues/
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (0a54cdd95a9a4df4736d6ff79cacfd93c7fa470c)
    ```

    還原驗證 B（移除 PUT 的本文上限）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/SeatMapsController.cs --from 'seats")]\r\n    [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)]' --to 'seats")]' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~EditSeatMap_"
    mutation: seats")]
        [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)] -> seats")]
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EditSeatMap_
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PUT") [1 s]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 C（移除 PATCH 的本文上限）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/SeatMapsController.cs --from 'rows")]\r\n    [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)]' --to 'rows")]' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~EditSeatMap_"
    mutation: rows")]
        [RequestSizeLimit(RequestBodyLimits.CreateSeatMapBytes)] -> rows")]
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EditSeatMap_
      Failed ProjectC.WebApi.Tests.RequestBodyLimits.RequestBodyLimitsKestrelTests.EditSeatMap_WhenBodyBetweenGlobalAndEndpointLimit_Returns204(method: "PATCH") [413 ms]
      Error Message:
       System.Net.Http.HttpRequestException : Error while copying content to a stream.
    ---- System.IO.IOException : Unable to write data to the transport connection: Broken pipe.
    -------- System.Net.Sockets.SocketException : Broken pipe
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證 D（移除 AdminOnly 政策，只留登入）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/SeatMapsController.cs --from '[Authorize(Policy = AuthorizationPolicies.AdminOnly)]' --to '[Authorize]' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapEndpoints_WhenCallerIsNotPlatformAdmin"
    mutation: [Authorize(Policy = AuthorizationPolicies.AdminOnly)] -> [Authorize]
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~SeatMapEndpoints_WhenCallerIsNotPlatformAdmin
      Failed ProjectC.WebApi.Tests.Venues.SeatMapAdminEndpointTests.SeatMapEndpoints_WhenCallerIsNotPlatformAdmin_Return401Or403AndChangeNothing [6 s]
      Error Message:
       Expected (client.GetAsync(SeatMapsPath)).StatusCode to be HttpStatusCode.Forbidden {value: 403}, but found HttpStatusCode.OK {value: 200}.
    Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 6 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    服務註冊快照：更新基準檔前

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~Tests.Startup|FullyQualifiedName~Tests.Common"
      Failed ProjectC.WebApi.Tests.Startup.ServiceRegistrationSnapshotTests.ServiceRegistrations_MatchCommittedBaseline [277 ms]
      Error Message:
       Expected (missing.Count + unexpected.Count) to be 0 because DI 圖與基準檔不一致。缺少的項目：；多出的項目：Scoped | FluentValidation.IValidator`1[ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsRequest] | ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsRequestValidator || Scoped | FluentValidation.IValidator`1[ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequest] | ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequestValidator || Scoped | FluentValidation.IValidator`1[ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsRequest] | ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsRequestValidator || Scoped | ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsHandler | ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsHandler || Scoped | ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsRequestValidator | ProjectC.Application.Venues.FillSeatMapRows.FillSeatMapRowsRequestValidator || Scoped | ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequestValidator | ProjectC.Application.Venues.FillSeatMapRows.SeatRowRequestValidator || Scoped | ProjectC.Application.Venues.GetAdminSeatMapDetail.GetAdminSeatMapDetailHandler | ProjectC.Application.Venues.GetAdminSeatMapDetail.GetAdminSeatMapDetailHandler || Scoped | ProjectC.Application.Venues.GetAdminSeatMaps.GetAdminSeatMapsHandler | ProjectC.Application.Venues.GetAdminSeatMaps.GetAdminSeatMapsHandler || Scoped | ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsHandler | ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsHandler || Scoped | ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsRequestValidator | ProjectC.Application.Venues.ReplaceSeatMapSeats.ReplaceSeatMapSeatsRequestValidator, but found 10 (difference of 10).
    Failed!  - Failed:     1, Passed:   179, Skipped:     0, Total:   180, Duration: 1 m 6 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    服務註冊快照：以 UPDATE_SERVICE_REGISTRATION_SNAPSHOT=1 重新產生後（含路由與命名慣例測試）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~Tests.Startup|FullyQualifiedName~Tests.Common"
    Passed!  - Failed:     0, Passed:   180, Skipped:     0, Total:   180, Duration: 54 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    重構：N/A。

    規格更正：實作時發現訂單明細回應不含排，原 SME-ROW-001 的「訂單明細顯示排」前提有誤。已改為訂單明細的分區代碼、座位編號與票券不變（見 design.md），測試斷言與更正後的規格一致；訂單明細顯示排另列待辦。
- [x] 2.2 建立活動時確認座位圖版本（EVT-CREATE-010；SME-REPLACE-007；SME-CONCURRENCY-002、003）
  - 測試：`CreateEventHandlerTests` 斷言版本不同時回 `Conflict`、不新增也不提交；`ProjectC.WebApi.Tests` 以真實資料庫控制先後：建立活動持有鎖時送出整張修改、編輯持有鎖時建立活動，斷言等待後的結果與座位一一對應；兩個整張修改並行時恰一個成功。交錯一律強制：由測試的獨立交易先持有座位圖列的 `FOR UPDATE`，依序送出請求，輪詢 `pg_stat_activity` 確認前一個已在等待後才送下一個，全部等待後才釋放，等不到即判定失敗。
  - 預期 RED：版本不同仍建立活動。`mutate`：把 `FOR UPDATE` 與 `FOR SHARE` 各自移除，應使對應測試失敗；移除 `FOR SHARE` 時只有「編輯先持有鎖」的案例會失敗，另一案例仍被外鍵的鎖擋住，屬預期。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（單元）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventHandlerTests"
      Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventHandlerTests.HandleAsync_WhenSeatMapVersionChangedAfterLoad_ReturnsConflictWithoutWritingOrCommitting [75 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventHandlerTests.HandleAsync_WhenSeatMapVersionUnchanged_LocksSeatMapForShareWithRequestToken [10 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"Load", "LockForShare"}, but {"Load"} contains 1 item(s) less.
    Failed!  - Failed:     2, Passed:    41, Skipped:     0, Total:    43, Duration: 192 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    RED（真實資料庫；版本不同仍建立活動。另外 3 例在加入版本確認前即通過：整張修改端已有 FOR UPDATE）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapConcurrencyTests"
      Failed ProjectC.WebApi.Tests.Venues.SeatMapConcurrencyTests.CreateEvent_WhileSeatMapEditIsInProgress_ReturnsConflictAndCreatesNothing [1 s]
      Error Message:
       Expected responses[1].StatusCode to be HttpStatusCode.Conflict {value: 409} because {"id":"2b3e8d63-5da7-42af-84a7-abf23bf93a7c"}, but found HttpStatusCode.Created {value: 201}.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    GREEN（單元）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventHandlerTests"
    Passed!  - Failed:     0, Passed:    43, Skipped:     0, Total:    43, Duration: 169 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN（真實資料庫）

    ```text
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapConcurrencyTests"
    Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    還原驗證 A（還原 CreateEventHandler.cs；退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventHandlerTests"
    $ git stash push -u -- src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventHandlerTests
      Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventHandlerTests.HandleAsync_WhenSeatMapVersionChangedAfterLoad_ReturnsConflictWithoutWritingOrCommitting [76 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventHandlerTests.HandleAsync_WhenSeatMapVersionUnchanged_LocksSeatMapForShareWithRequestToken [10 ms]
      Error Message:
       Expected _seatMapRepository.CallLog to be equal to {"Load", "LockForShare"}, but {"Load"} contains 1 item(s) less.
    Failed!  - Failed:     2, Passed:    41, Skipped:     0, Total:    43, Duration: 185 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/seat-map-editing
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   docs/api-conventions.md
    	modified:   openspec/changes/seat-map-editing/tasks.md
    	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
    	modified:   src/ProjectC.Domain/Events/IEventRepository.cs
    	modified:   src/ProjectC.Domain/Venues/ISeatMapRepository.cs
    	modified:   src/ProjectC.Domain/Venues/Seat.cs
    	modified:   src/ProjectC.Domain/Venues/SeatMap.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/EventRepository.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs
    	modified:   src/ProjectC.WebApi/Extensions/ApplicationHandlerServiceCollectionExtensions.cs
    	modified:   tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrderDetail/GetMyOrderDetailHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrders/GetMyOrdersHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeEventRepository.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeSeatMapRepository.cs
    	modified:   tests/ProjectC.Domain.Tests/Venues/SeatMapTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/JoinPurchaseQueueHandlerIntegrationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/OrderServiceQueueModeLinearizationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/TestSupport/InterceptingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceLeaderElectionTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueMirrorReconciliationTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/RequestBodyLimits/RequestBodyLimitsKestrelTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/CountingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/OrganizerScopingFaultInjectionWebApplicationFactory.cs
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	src/ProjectC.Application/Venues/FillSeatMapRows/
    	src/ProjectC.Application/Venues/GetAdminSeatMapDetail/
    	src/ProjectC.Application/Venues/GetAdminSeatMaps/
    	src/ProjectC.Application/Venues/ReplaceSeatMapSeats/
    	src/ProjectC.Application/Venues/SeatMapEditErrors.cs
    	src/ProjectC.Domain/Venues/SeatDefinition.cs
    	src/ProjectC.Domain/Venues/SeatMapPage.cs
    	src/ProjectC.Domain/Venues/SeatRowAssignment.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.Designer.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.cs
    	src/ProjectC.WebApi/Controllers/SeatMapsController.cs
    	tests/ProjectC.Application.Tests/Venues/FillSeatMapRowsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapDetailHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/ReplaceSeatMapSeatsHandlerTests.cs
    	tests/ProjectC.Infrastructure.Tests/Venues/SeatMapEditingPersistenceTests.cs
    	tests/ProjectC.WebApi.Tests/Venues/
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (56cfceb1623ea933483127643c37f61dcc5a3e8b)
    ```

    還原驗證 B（還原 CreateEventHandler.cs；退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapConcurrencyTests"
    $ git stash push -u -- src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~SeatMapConcurrencyTests
      Failed ProjectC.WebApi.Tests.Venues.SeatMapConcurrencyTests.CreateEvent_WhileSeatMapEditIsInProgress_ReturnsConflictAndCreatesNothing [1 s]
      Error Message:
       Expected responses[1].StatusCode to be HttpStatusCode.Conflict {value: 409} because {"id":"1463a203-a1b3-484a-bd1a-90ba0f964ca9"}, but found HttpStatusCode.Created {value: 201}.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/seat-map-editing
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   docs/api-conventions.md
    	modified:   openspec/changes/seat-map-editing/tasks.md
    	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
    	modified:   src/ProjectC.Domain/Events/IEventRepository.cs
    	modified:   src/ProjectC.Domain/Venues/ISeatMapRepository.cs
    	modified:   src/ProjectC.Domain/Venues/Seat.cs
    	modified:   src/ProjectC.Domain/Venues/SeatMap.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/SeatConfiguration.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/EventRepository.cs
    	modified:   src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs
    	modified:   src/ProjectC.WebApi/Extensions/ApplicationHandlerServiceCollectionExtensions.cs
    	modified:   tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrderDetail/GetMyOrderDetailHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/Orders/GetMyOrders/GetMyOrdersHandlerTests.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeEventRepository.cs
    	modified:   tests/ProjectC.Application.Tests/TestSupport/FakeSeatMapRepository.cs
    	modified:   tests/ProjectC.Domain.Tests/Venues/SeatMapTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/JoinPurchaseQueueHandlerIntegrationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/PurchaseQueue/OrderServiceQueueModeLinearizationTests.cs
    	modified:   tests/ProjectC.Infrastructure.Tests/TestSupport/InterceptingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceLeaderElectionTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueAdmissionServiceTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/BackgroundServices/PurchaseQueueMirrorReconciliationTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/RequestBodyLimits/RequestBodyLimitsKestrelTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/CountingEventRepository.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/OrganizerScopingFaultInjectionWebApplicationFactory.cs
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	src/ProjectC.Application/Venues/FillSeatMapRows/
    	src/ProjectC.Application/Venues/GetAdminSeatMapDetail/
    	src/ProjectC.Application/Venues/GetAdminSeatMaps/
    	src/ProjectC.Application/Venues/ReplaceSeatMapSeats/
    	src/ProjectC.Application/Venues/SeatMapEditErrors.cs
    	src/ProjectC.Domain/Venues/SeatDefinition.cs
    	src/ProjectC.Domain/Venues/SeatMapPage.cs
    	src/ProjectC.Domain/Venues/SeatRowAssignment.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.Designer.cs
    	src/ProjectC.Infrastructure/Persistence/Migrations/20261228090450_AddSeatMapVersion.cs
    	src/ProjectC.WebApi/Controllers/SeatMapsController.cs
    	tests/ProjectC.Application.Tests/Venues/FillSeatMapRowsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapDetailHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapsHandlerTests.cs
    	tests/ProjectC.Application.Tests/Venues/ReplaceSeatMapSeatsHandlerTests.cs
    	tests/ProjectC.Infrastructure.Tests/Venues/SeatMapEditingPersistenceTests.cs
    	tests/ProjectC.WebApi.Tests/Venues/
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (b60ff3abe52af6a775b881574bb84d434d544950)
    ```

    mutate C（移除 FOR UPDATE）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs --from '{seatMapId} FOR UPDATE' --to '{seatMapId}' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapConcurrencyTests"
    mutation: {seatMapId} FOR UPDATE -> {seatMapId}
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~SeatMapConcurrencyTests
      Failed ProjectC.WebApi.Tests.Venues.SeatMapConcurrencyTests.Replace_WhenTwoEditsUseSameVersion_ExactlyOneSucceeds [1 s]
      Error Message:
       Expected responses.Select(r => r.StatusCode) to be equal to {HttpStatusCode.NoContent {value: 204}, HttpStatusCode.Conflict {value: 409}}, but {HttpStatusCode.NoContent {value: 204}, HttpStatusCode.InternalServerError {value: 500}} differs at index 1.
      Failed ProjectC.WebApi.Tests.Venues.SeatMapConcurrencyTests.Replace_WhileEventCreationIsInProgress_ReturnsConflictAndEventSeatsMatchSeatMap [805 ms]
      Error Message:
       Expected responses[1].StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     2, Passed:     2, Skipped:     0, Total:     4, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    mutate D（移除 FOR SHARE）（退出碼 0）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/SeatMapRepository.cs --from '{seatMapId} FOR SHARE' --to '{seatMapId}' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapConcurrencyTests"
    mutation: {seatMapId} FOR SHARE -> {seatMapId}
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~SeatMapConcurrencyTests
      Failed ProjectC.WebApi.Tests.Venues.SeatMapConcurrencyTests.CreateEvent_WhileSeatMapEditIsInProgress_ReturnsConflictAndCreatesNothing [1 s]
      Error Message:
       Expected responses[1].StatusCode to be HttpStatusCode.Conflict {value: 409} because {"id":"7c874a9d-dbb7-4a75-8125-aad9e6d8acc6"}, but found HttpStatusCode.Created {value: 201}.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

重構：N/A。

註：mutate D（移除 FOR SHARE）只有「編輯先持有鎖」的案例失敗；「建立活動先持有鎖」的案例仍由外鍵鎖擋住編輯端，屬預期。四個並發測試中有三個在本 task 修改前即通過（編輯端的 FOR UPDATE 已於 1.x 實作）。

### 後端完整測試（tasks 1.x、2.x 完成後；4.4 仍待前端完成後執行）

第一次執行時，遷移測試因以目前的 EF model 在舊版 schema 寫入 `SeatMaps`（`42703: column "Version" of relation "SeatMaps" does not exist`）而失敗，已將五個測試檔的舊版資料改以 SQL 寫入，正式程式碼未改。

修正前

命令：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests`

```
  Failed ProjectC.Infrastructure.Tests.Events.EventSalesWindowMigrationTests.Up_WhenLegacyEventExists_LeavesSalesWindowNull [101 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.EnforceNotNullMigration_WithOrphanOrganizerId_AbortsWithIdentifiableErrorAndAppliesNoConstraint [111 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.BackfillMigration_WithEventsButNoAdmin_AbortsWithIdentifiableErrorAndAppliesNothing [96 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.BackfillMigration_WithAdminsWithAndWithoutEvents_MakesEveryAdminAnOwnerOfLegacyOrganizer [97 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.EnforceNotNullMigration_AfterCompleteBackfill_AppliesNotNullAndForeignKey [115 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.BackfillMigration_WithExistingEvents_AssignsEveryEventToLegacyOrganizer [102 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.BackfillScripts_WhenRerunOnAlreadyBackfilledDatabase_CreateNoDuplicatesAndRewriteNoEvent [99 ms]
  Failed ProjectC.Infrastructure.Tests.Events.EventOrganizerBackfillMigrationTests.EnforceNotNullMigration_WithResidualNullOrganizerId_AbortsWithIdentifiableErrorAndAppliesNoConstraint [104 ms]
  Failed ProjectC.Infrastructure.Tests.Members.RealNameVerificationMigrationTests.Up_WhenLegacyEventExists_BackfillsIsRealNameRequiredFalse [116 ms]
  Failed ProjectC.Infrastructure.Tests.Venues.SeatRowLabelPersistenceTests.Migration_FromPreviousVersion_KeepsExistingSeatsWithNullRowLabel [124 ms]
Failed!  - Failed:    10, Passed:   330, Skipped:     0, Total:   340, Duration: 1 m 21 s - ProjectC.Infrastructure.Tests.dll (net10.0)
```

修正前

命令：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests`

```
  Failed ProjectC.WebApi.Tests.Organizers.EventOrganizerBackfillEndToEndTests.ExistingAdmin_AfterBackfillMigrations_CanSwitchToLegacyOrganizerAndSeeBackfilledEvent [203 ms]
Failed!  - Failed:     1, Passed:  1060, Skipped:     0, Total:  1061, Duration: 3 m 54 s - ProjectC.WebApi.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests`

```
Passed!  - Failed:     0, Passed:   191, Skipped:     0, Total:   191, Duration: 92 ms - ProjectC.Domain.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests`

```
Passed!  - Failed:     0, Passed:   791, Skipped:     0, Total:   791, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.Architecture.Tests`

```
Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 675 ms - ProjectC.Architecture.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.LoadTest.Seeder.Tests`

```
Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 8 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests`

```
Passed!  - Failed:     0, Passed:   340, Skipped:     0, Total:   340, Duration: 1 m 22 s - ProjectC.Infrastructure.Tests.dll (net10.0)
```

最終

命令：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests`

```
Passed!  - Failed:     0, Passed:  1061, Skipped:     0, Total:  1061, Duration: 4 m 56 s - ProjectC.WebApi.Tests.dll (net10.0)
```

## 3. 前端

- [x] 3.1 API 模組與型別
  - 重新啟動 `api` 後執行 `docker compose exec -T web npm run generate:api-types`；新增 `web/src/api/seatMaps.ts` 與測試（方法、路徑、本文、分頁參數）。
  - 預期 RED：空殼沒有送出請求。
  - 紀錄（RED／GREEN／重構）：

    RED（`web/src/api/seatMaps.ts` 為空殼：四個函式不送出請求）

    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/api/seatMaps.test.ts

     RUN  v4.1.12 /app

     ❯ src/api/seatMaps.test.ts (4 tests | 4 failed) 12ms
         × 清單查詢帶分頁參數 7ms
         × 明細以座位圖 Id 查詢 1ms
         × 整張修改以 PUT 送出版本與全部座位 1ms
         × 補排以 PATCH 送出版本與座位 Id 1ms

    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 清單查詢帶分頁參數
    AssertionError: expected [] to deeply equal [ { …(3) } ]

    - Expected
    + Received

    - [
    -   {
    -     "body": undefined,
    -     "method": "GET",
    -     "url": "/api/admin/seatmaps?page=3",
    -   },
    - ]
    + []

     ❯ src/api/seatMaps.test.ts:28:28
         26|     await getAdminSeatMaps(3)
         27|
         28|     expect(sentRequests()).toEqual([{ url: '/api/admin/seatmaps?page=3…
           |                            ^
         29|   })
         30|

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/4]⎯

     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 明細以座位圖 Id 查詢
    AssertionError: expected [] to deeply equal [ { …(3) } ]

    - Expected
    + Received

    - [
    -   {
    -     "body": undefined,
    -     "method": "GET",
    -     "url": "/api/admin/seatmaps/map-1",
    -   },
    - ]
    + []

     ❯ src/api/seatMaps.test.ts:34:28
         32|     await getAdminSeatMap('map-1')
         33|
         34|     expect(sentRequests()).toEqual([{ url: '/api/admin/seatmaps/map-1'…
           |                            ^
         35|   })
         36|

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/4]⎯

     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 整張修改以 PUT 送出版本與全部座位
    AssertionError: expected [] to deeply equal [ { …(3) } ]

    - Expected
    + Received

    - [
    -   {
    -     "body": {
    -       "seats": [
    -         {
    -           "rowLabel": "2",
    -           "seatNumber": "1",
    -           "zoneCode": "A",
    -         },
    -         {
    -           "seatNumber": "2",
    -           "zoneCode": "A",
    -         },
    -       ],
    -       "version": 4,
    -     },
    -     "method": "PUT",
    -     "url": "/api/admin/seatmaps/map-1/seats",
    -   },
    - ]
    + []

     ❯ src/api/seatMaps.test.ts:40:28
         38|     await replaceSeatMapSeats('map-1', 4, [{ zoneCode: 'A', seatNumber…
         39|
         40|     expect(sentRequests()).toEqual([
           |                            ^
         41|       {
         42|         url: '/api/admin/seatmaps/map-1/seats',

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/4]⎯

     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 補排以 PATCH 送出版本與座位 Id
    AssertionError: expected [] to deeply equal [ { …(3) } ]

    - Expected
    + Received

    - [
    -   {
    -     "body": {
    -       "seats": [
    -         {
    -           "rowLabel": "3",
    -           "seatId": "seat-1",
    -         },
    -       ],
    -       "version": 0,
    -     },
    -     "method": "PATCH",
    -     "url": "/api/admin/seatmaps/map-1/rows",
    -   },
    - ]
    + []

     ❯ src/api/seatMaps.test.ts:52:28
         50|     await fillSeatMapRows('map-1', 0, [{ seatId: 'seat-1', rowLabel: '…
         51|
         52|     expect(sentRequests()).toEqual([
           |                            ^
         53|       { url: '/api/admin/seatmaps/map-1/rows', method: 'PATCH', body: …
         54|     ])

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/4]⎯


     Test Files  1 failed (1)
          Tests  4 failed (4)
       Start at  09:48:05
       Duration  1.20s (transform 65ms, setup 0ms, import 85ms, tests 12ms, environment 962ms)

    ```

    GREEN

    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/api/seatMaps.test.ts

     RUN  v4.1.12 /app

     ✓ src/api/seatMaps.test.ts (4 tests) 5ms

     Test Files  1 passed (1)
          Tests  4 passed (4)
       Start at  09:48:13
       Duration  763ms (transform 87ms, setup 0ms, import 108ms, tests 5ms, environment 529ms)

    ```

    還原驗證（全新檔案，以 `mutate` 執行）

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/api/seatMaps.ts --from "method: 'PATCH', body: { version, seats }" --to "method: 'PUT', body: { version, seats }" -- ...
    mutation: method: 'PATCH', body: { version, seats } -> method: 'PUT', body: { version, seats }
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/api/seatMaps.test.ts

     RUN  v4.1.12 /app

     ❯ src/api/seatMaps.test.ts (4 tests | 1 failed) 16ms
         ✓ 清單查詢帶分頁參數 5ms
         ✓ 明細以座位圖 Id 查詢 1ms
         ✓ 整張修改以 PUT 送出版本與全部座位 1ms
         × 補排以 PATCH 送出版本與座位 Id 9ms

    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/api/seatMaps.test.ts > seatMaps api（seat-map-editing） > 補排以 PATCH 送出版本與座位 Id
    AssertionError: expected [ { …(3) } ] to deeply equal [ { …(3) } ]

    - Expected
    + Received

    @@ -7,9 +7,9 @@
                "seatId": "seat-1",
              },
            ],
            "version": 0,
          },
    -     "method": "PATCH",
    +     "method": "PUT",
          "url": "/api/admin/seatmaps/map-1/rows",
        },
      ]

     ❯ src/api/seatMaps.test.ts:52:28
         50|     await fillSeatMapRows('map-1', 0, [{ seatId: 'seat-1', rowLabel: '…
         51|
         52|     expect(sentRequests()).toEqual([
           |                            ^
         53|       { url: '/api/admin/seatmaps/map-1/rows', method: 'PATCH', body: …
         54|     ])

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


     Test Files  1 failed (1)
          Tests  1 failed | 3 passed (4)
       Start at  09:48:15
       Duration  785ms (transform 89ms, setup 0ms, import 109ms, tests 16ms, environment 514ms)

    結果：測試如預期失敗
    ```

    重構：N/A。型別由 `npm run generate:api-types`（先 `docker compose restart api`）重新產生 `web/src/types/api.generated.ts`，回應 DTO 手寫於 `apiResponses.ts`。
- [x] 3.2 編輯草稿純函式 `utils/seatMapEdit.ts`（AWU-SEATMAP-EDIT-003～007、015～022）
  - 測試：介面到不了的情況（例如 50,001 席、超長文字）以模擬明細或純函式測試；設定排（固定名稱、每 N 席、略過已有排）、改分區名稱、刪除範圍、新增批次、儲存前檢查的每一種情況、新增／修改／刪除席數、單席修改與刪除、補排的差異清單。
  - 預期 RED：空殼回傳原草稿。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（正式實作前，空殼回傳原草稿；規格第一次補充 019～021 加入測試後重跑）：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts`
    ```
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-003] 依每排座位數由起始排號編排，變更數為套用席數
      AssertionError: expected [ '', '', '', '', '', '' ] to deeply equal [ '3', '3', '4', '4', '5', '5' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-003] 依號碼由小到大編排，不受載入順序影響
      AssertionError: expected [ '', '', '' ] to deeply equal [ '1', '1', '2' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 使用中時略過已有排的座位，並回報設定與略過席數
      AssertionError: expected [ +0, +0, '' ] to deeply equal [ 8, 2, '' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 使用中時本次剛填的排仍可改填（原本沒有排）
      AssertionError: expected [ '', '' ] to deeply equal [ '3', '3' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-005] 只套用於座號為正規整數的座位
      AssertionError: expected [ '', '', '', '', '', '' ] to deeply equal [ '1', '1', '', '', '', '' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > 每排座位數 +0 依批次產生的規則修正
      AssertionError: expected [ '', '', '' ] to deeply equal [ '1', '2', '3' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > 每排座位數 1.5 依批次產生的規則修正
      AssertionError: expected [ '', '', '' ] to deeply equal [ '1', '1', '2' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請選擇分區'
      AssertionError: expected [ '', +0 ] to deeply equal [ '請選擇分區', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入起始號碼與結束號碼'
      AssertionError: expected [ '', +0 ] to deeply equal [ '請輸入起始號碼與結束號碼', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始號碼不可大於結束號碼'
      AssertionError: expected [ '', +0 ] to deeply equal [ '起始號碼不可大於結束號碼', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入排名稱'
      AssertionError: expected [ '', +0 ] to deeply equal [ '請輸入排名稱', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'排的長度不可超過 10 字'
      AssertionError: expected [ '', +0 ] to deeply equal [ '排的長度不可超過 10 字', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入每排座位數與起始排號'
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入每排座位數與起始排號'
      AssertionError: expected [ '', +0 ] to deeply equal [ '請輸入每排座位數與起始排號', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'範圍內沒有可設定的座位'
      AssertionError: expected [ '', +0 ] to deeply equal [ '範圍內沒有可設定的座位', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始號碼與結束號碼須為正整數'
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始號碼與結束號碼須為正整數'
      AssertionError: expected [ '', +0 ] to deeply equal [ '起始號碼與結束號碼須為正整數', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始排號須為正整數'
      AssertionError: expected [ '', +0 ] to deeply equal [ '起始排號須為正整數', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-006] 改名、刪除範圍、批次新增後的席數與整張內容
      AssertionError: expected { added: +0, modified: +0, …(2) } to deeply equal { added: 5, modified: 8, …(2) }
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 改名輸入不完整時不套用：'請選擇分區'
      AssertionError: expected [ '', { originalCount: 2, …(2) } ] to deeply equal [ '請選擇分區', { originalCount: 2, …(2) } ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 改名輸入不完整時不套用：'請輸入新的分區代碼'
      AssertionError: expected [ '', { originalCount: 2, …(2) } ] to deeply equal [ '請輸入新的分區代碼', …(1) ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-016] 改分區、座號、排與刪除各一席
      AssertionError: expected { added: +0, modified: +0, …(2) } to deeply equal { added: +0, modified: 3, …(2) }
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-017][AWU-SEATMAP-EDIT-018] 改回原值後不算修改
      AssertionError: expected [ false, false ] to deeply equal [ true, true ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 刪除後又新增同一座位，算刪除一席與新增一席
      AssertionError: expected { added: +0, modified: +0, …(2) } to deeply equal { added: 1, modified: +0, …(2) }
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-019] 批次新增接續該分區目前最大的整數排號，「VIP」不計
      AssertionError: expected [ '', '', '' ] to deeply equal [ '將產生 A41~A60，共 20 席，第 3 排', …(2) ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-019] 排號計入單席修改、不計已刪除的座位，加入後不再改變
      AssertionError: expected [ '05' ] to deeply equal [ '5', '5', '6' ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 批次新增未填每排座位數時不帶排
      AssertionError: expected '' to be '將產生 A3~A4，共 2 席' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 批次新增與現有座位比對重複與總數：'請輸入分區代碼'
      AssertionError: expected [ '', { originalCount: 2, …(2) } ] to deeply equal [ '請輸入分區代碼', …(1) ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 批次新增與現有座位比對重複與總數：'與已加入的座位範圍重複'
      AssertionError: expected [ '', { originalCount: 2, …(2) } ] to deeply equal [ '與已加入的座位範圍重複', …(1) ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > 批次新增與現有座位比對重複與總數：'座位總數超過上限 50,000 席'
      AssertionError: expected [ '', { originalCount: 2, …(2) } ] to deeply equal [ '座位總數超過上限 50,000 席', …(1) ]
    FAIL  src/utils/seatMapEdit.test.ts > 清除排 > [AWU-SEATMAP-EDIT-021] 空白的排不帶 rowLabel，其餘去除前後空白
      AssertionError: expected { added: +0, modified: +0, …(2) } to deeply equal { added: +0, modified: 2, …(2) }
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '分區代碼空白'
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '座位編號空白'
      AssertionError: expected '' to be '分區代碼與座位號碼不可空白' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '分區代碼 51 字'
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '座位編號 51 字'
      AssertionError: expected '' to be '分區代碼與座位號碼長度不可超過 50 字' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '排 11 字'
      AssertionError: expected '' to be '排的長度不可超過 10 字' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '沒有任何座位'
      AssertionError: expected '' to be '請至少加入一個座位' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '50,001 席'
      AssertionError: expected '' to be '座位總數超過上限 50,000 席' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] '座位重複'
      AssertionError: expected '' to be '座位重複：A 區 2 號' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-007] 改名造成重複
      AssertionError: expected '' to be '座位重複：B 區 1 號' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-015] 使用中時只檢查補上的排長度
      AssertionError: expected '' to be '排的長度不可超過 10 字' // Object.is equality
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-008] 使用中時的差異清單只含原本沒有排、這次填了排的座位
      AssertionError: expected [] to deeply equal [ { seatId: 'A-2', rowLabel: '2' } ]
    Test Files  1 failed (1)
    Tests  42 failed | 2 passed (44)
    ```
    GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts src/utils/seatMapDraft.test.ts`
    ```
    Test Files  2 passed (2)
    Tests  95 passed (95)
    ```
    第一次 GREEN 有 1 個失敗（[AWU-SEATMAP-EDIT-005] expected [ '1', '', '1', ... ]），原因是測試誤以為草稿保留載入順序（實際依號碼排序，「05」排在 2 之前），已改為依座位 key 比對。
    022（分組計入略過座位、0→1、2.5→3）、未儲存新增座位可設定排、020 追加的結束號碼與起始排號空白，是在實作完成後依規格第二次補充加入的測試，沒有獨立的先行 RED，以下列 mutate 證明會失敗。
    重構：`seatMapDraft.ts` 抽出 `formatNumberedPreview` 並匯出 `toBatch`、`isSeatInBatch`、`getDraftError`（行為不變，`seatMapDraft.test.ts` 通過，見上方 GREEN）。
    還原驗證（mutate）：使用中分組時不計略過的座位
    ```
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-004] 使用中時略過已有排的座位，並回報設定與略過席數
      AssertionError: expected [ 8, +0, '' ] to deeply equal [ 8, 2, '' ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-022] 分組時計入使用中被略過的座位
      AssertionError: expected [ '1', '1', '1', '1', '1', '1', …(4) ] to deeply equal [ '1', '1', '1', '1', '1', '2', …(4) ]
    Test Files  1 failed (1)
    Tests  2 failed | 46 passed (48)
    結果：測試如預期失敗
    ```
    還原驗證（mutate）：批次新增排號一律由 1 起
    ```
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-019] 批次新增接續該分區目前最大的整數排號，「VIP」不計
      AssertionError: expected [ '將產生 A41~A60，共 20 席，第 1 排', …(2) ] to deeply equal [ '將產生 A41~A60，共 20 席，第 3 排', …(2) ]
    FAIL  src/utils/seatMapEdit.test.ts > 分區、刪除、新增與單席修改 > [AWU-SEATMAP-EDIT-019] 排號計入單席修改、不計已刪除的座位，加入後不再改變
      AssertionError: expected [ '1', '1', '2' ] to deeply equal [ '5', '5', '6' ]
    Test Files  1 failed (1)
    Tests  2 failed | 46 passed (48)
    結果：測試如預期失敗
    ```
    還原驗證（mutate）：取消正整數檢查
    ```
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始號碼與結束號碼須為正整數'
      AssertionError: expected [ '', 2 ] to deeply equal [ '起始號碼與結束號碼須為正整數', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始號碼與結束號碼須為正整數'
      AssertionError: expected [ '', 1 ] to deeply equal [ '起始號碼與結束號碼須為正整數', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'起始排號須為正整數'
      AssertionError: expected [ '', 2 ] to deeply equal [ '起始排號須為正整數', +0 ]
    Test Files  1 failed (1)
    Tests  3 failed | 45 passed (48)
    結果：測試如預期失敗
    ```
    還原驗證（mutate）：補排不去除前後空白
    ```
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
    FAIL  src/utils/seatMapEdit.test.ts > 儲存前檢查 > [AWU-SEATMAP-EDIT-008] 使用中時的差異清單只含原本沒有排、這次填了排的座位
      AssertionError: expected [ …(2) ] to deeply equal [ { seatId: 'A-2', rowLabel: '2' } ]
    Test Files  1 failed (1)
    Tests  1 failed | 47 passed (48)
    結果：測試如預期失敗
    ```
    補強（3.5 期間發現：`el-input-number` 清空時值為 `null`）RED：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts`
    ```
    FAIL  src/utils/seatMapEdit.test.ts > 數字欄位清空 > [AWU-SEATMAP-EDIT-020] 起訖號碼清空時回報請輸入，不套用
      AssertionError: expected [ '起始號碼與結束號碼須為正整數', +0 ] to deeply equal [ '請輸入起始號碼與結束號碼', +0 ]
    FAIL  src/utils/seatMapEdit.test.ts > 數字欄位清空 > 刪除範圍的起訖號碼清空時不選到任何座位
      AssertionError: expected 2 to be +0 // Object.is equality
    Test Files  1 failed (1)
    Tests  2 failed | 48 passed (50)
    ```
    GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts`
    ```
    Test Files  1 passed (1)
    Tests  50 passed (50)
    ```
- [x] 3.3 路由與守衛（AWU-GUARD-001、004、005；BS-004、BS-005、BS-014）
  - 測試：`router/index.test.ts`、`router/lazyRoutes.test.ts` 更新為 22 個延遲載入元件與 23 筆對照；`build-checks/bundle-splitting.test.ts` 的頁面數量同步更新為 22（以 `npm run test:bundle` 驗證）。
  - 預期 RED：`/platform/seat-maps` 被導向首頁（未知網址）。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（路由加入前，兩個頁面只有空殼）：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/router/index.test.ts src/router/lazyRoutes.test.ts`
    ```
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-005] Admin 登入後不需切換 Organizer 即可進入 /platform/seat-maps
      AssertionError: expected 'events' to be 'platform-seat-maps' // Object.is equality
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-005] Admin 登入後不需切換 Organizer 即可進入 /platform/seat-maps/map-1
      AssertionError: expected 'events' to be 'platform-seat-map-edit' // Object.is equality
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟 /platform/seat-maps 導向登入頁
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟 /platform/seat-maps/map-1 導向登入頁
      AssertionError: expected 'events' to be 'login' // Object.is equality
    FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-005] 20 個頁面、AdminLayout 與 PlatformLayout 為延遲載入，且都能載入成 Vue 元件
      AssertionError: expected [ { …(14) }, { …(14) }, …(18) ] to have a length of 22 but got 20
    FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-014] path、name、meta、redirect 與巢狀結構和元件對應不變
      AssertionError: expected [ { path: '/', …(4) }, …(3) ] to strictly equal [ { path: '/', …(4) }, …(3) ]
    Test Files  2 failed (2)
    Tests  6 failed | 44 passed (50)
    ```
    RED（BS-004）：`docker compose exec -T -e NO_COLOR=1 web npm run test:bundle`
    ```
    FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 22 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
      AssertionError: expected [ …(20) ] to have a length of 22 but got 20
    Test Files  1 failed (1)
    Tests  1 failed | 24 passed (25)
    ```
    AWU-GUARD-004 新增的四個案例在 RED 時即通過（未知網址同樣導向 events），只能防止路由加入後漏掛 `requiresAdmin`。
    GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/router/index.test.ts src/router/lazyRoutes.test.ts`
    ```
    Test Files  2 passed (2)
    Tests  50 passed (50)
    ```
    GREEN（`npm run test:bundle`）：
    ```
    Test Files  1 passed (1)
    Tests  25 passed (25)
    ```
    重構：N/A。
    還原驗證（依腳本輸出順序節錄指令、失敗測試、摘要與 stash 行）：`bash scripts/verify-test-evidence.sh restore --path web/src/router/index.ts -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/router/index.test.ts src/router/lazyRoutes.test.ts`
    ```
    $ git stash push -u -- web/src/router/index.ts
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/router/index.test.ts src/router/lazyRoutes.test.ts
     FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-005] Admin 登入後不需切換 Organizer 即可進入 /platform/seat-maps
    AssertionError: expected 'events' to be 'platform-seat-maps' // Object.is equality
     FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-005] Admin 登入後不需切換 Organizer 即可進入 /platform/seat-maps/map-1
    AssertionError: expected 'events' to be 'platform-seat-map-edit' // Object.is equality
     FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟 /platform/seat-maps 導向登入頁
     FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟 /platform/seat-maps/map-1 導向登入頁
    AssertionError: expected 'events' to be 'login' // Object.is equality
     FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-005] 20 個頁面、AdminLayout 與 PlatformLayout 為延遲載入，且都能載入成 Vue 元件
    AssertionError: expected [ { …(14) }, { …(14) }, …(18) ] to have a length of 22 but got 20
     FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-014] path、name、meta、redirect 與巢狀結構和元件對應不變
    AssertionError: expected [ { path: '/', …(4) }, …(3) ] to strictly equal [ { path: '/', …(4) }, …(3) ]
     Test Files  2 failed (2)
          Tests  6 failed | 44 passed (50)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (7628566305426ac8d15ea20ede12f8faab4c9c6d)
    ```
- [x] 3.4 平台管理導覽列第三個項目（AWU-PLATFORM-NAV-001～003）
  - 測試：`PlatformLayout.test.ts` 斷言三個項目的順序與路徑；開啟編輯頁時「座位圖管理」為目前項目。
  - 預期 RED：只有兩個項目。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/layouts/PlatformLayout.test.ts`
    ```
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 導覽列有區域切換選單（平台管理）、依序主辦方審核、海報管理、座位圖管理三個選單項目與登出
      AssertionError: expected [ '主辦方審核', '海報管理' ] to deeply equal [ '主辦方審核', '海報管理', '座位圖管理' ]
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 第 2 個選單項目前往 /platform/seat-maps
      TypeError: Cannot read properties of undefined (reading 'trigger')
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002][AWU-PLATFORM-NAV-003] 開啟 /platform/seat-maps 時目前項目只有座位圖管理
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002][AWU-PLATFORM-NAV-003] 開啟 /platform/seat-maps/map-1 時目前項目只有座位圖管理
      AssertionError: expected [] to deeply equal [ '座位圖管理' ]
    Test Files  1 failed (1)
    Tests  4 failed | 7 passed (11)
    ```
    GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/layouts/PlatformLayout.test.ts`
    ```
    Test Files  1 passed (1)
    Tests  11 passed (11)
    ```
    重構：N/A。320px 版面由 4.2 以瀏覽器驗證。
    還原驗證（依腳本輸出順序節錄指令、失敗測試、摘要與 stash 行）：`bash scripts/verify-test-evidence.sh restore --path web/src/layouts/PlatformLayout.vue -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/layouts/PlatformLayout.test.ts`
    ```
    $ git stash push -u -- web/src/layouts/PlatformLayout.vue
    Saved working directory and index state WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ git stash list
    stash@{0}: WIP on feature/seat-map-editing: 987632b spec：seat-map-editing（平台管理員可編輯座位圖）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/layouts/PlatformLayout.test.ts
     FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 導覽列有區域切換選單（平台管理）、依序主辦方審核、海報管理、座位圖管理三個選單項目與登出
    AssertionError: expected [ '主辦方審核', '海報管理' ] to deeply equal [ '主辦方審核', '海報管理', '座位圖管理' ]
     FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 第 2 個選單項目前往 /platform/seat-maps
    TypeError: Cannot read properties of undefined (reading 'trigger')
     FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002][AWU-PLATFORM-NAV-003] 開啟 /platform/seat-maps 時目前項目只有座位圖管理
     FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002][AWU-PLATFORM-NAV-003] 開啟 /platform/seat-maps/map-1 時目前項目只有座位圖管理
    AssertionError: expected [] to deeply equal [ '座位圖管理' ]
     Test Files  1 failed (1)
          Tests  4 failed | 7 passed (11)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (33d824a242d57b3ad3fc26a6b44abe65a8168885)
    ```
- [x] 3.5 座位圖管理清單與編輯頁（AWU-SEATMAP-EDIT-001～013、015～022）
  - 測試：新增 `SeatMapManagementPage.test.ts`、`SeatMapEditPage.test.ts`，每個 Scenario 至少一個案例。實作前先以 `emil-design-eng` 檢查鎖定狀態與確認對話框的呈現。
  - 預期 RED：頁面空殼沒有清單與編輯操作。
  - `mutate`：拿掉離開確認、把補排改為送出全部座位，各自應使 012、008 失敗；拿掉儲存前檢查應使 015 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（頁面仍為空殼 <template><div /></template>，正式程式碼修改前）
    命令：docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapManagementPage.test.ts src/pages/admin/SeatMapEditPage.test.ts
    目標行為失敗原因：空殼沒有清單、說明文字、輸入欄位與按鈕（斷言落空，或對不存在的元素操作）。唯一通過的「沒有變更時直接離開」在空殼下本來就成立。
    ```
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-002] 未使用的座位圖顯示說明與全部操作
      AssertionError: expected '' to contain '目前沒有活動使用這張座位圖，可以修改分區、座號、排，也可以增刪座位。'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-002] 使用中的座位圖只能設定排與填沒有排的座位
      AssertionError: expected '' to contain '已有活動使用這張座位圖，只能替沒有排的座位補上排，儲存後無法再修改。需要改…'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-003] 依每排座位數設定排，變更數為 45
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-004] 使用中時套用前顯示設定與略過席數，已有排的不變
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-005] 非整數座號不被批次設定，但可單獨設定
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-006] 改名、刪除、新增後以載入時版本送出整張座位一次
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-007] 改名造成重複時不呼叫 API、不顯示確認
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 使用中時確認後只送出補上的排，取消時不送出
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-009] 409 顯示原因並保留變更，確認重新載入後顯示最新內容
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（逾時）顯示說明並保留變更
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（網路中斷）顯示說明並保留變更
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（502）顯示說明並保留變更
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（504）顯示說明並保留變更
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-011] 儲存中不能再送出或編輯，失敗後顯示原因且可再次儲存
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時離開須確認，取消留下、確認離開
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 切換到另一張座位圖同樣須確認
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] beforeunload 只在有變更時攔下
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時登出，直接到登入頁不詢問
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時登入失效，直接到登入頁不詢問
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-013] 404 顯示找不到座位圖與返回清單連結
      AssertionError: expected '' to contain '找不到這張座位圖'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-013] 載入失敗顯示錯誤與重試，重試後顯示座位
      AssertionError: expected '' to contain '伺服器錯誤'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 沒有變更時儲存停用（使用中=true）
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 沒有變更時儲存停用（使用中=false）
      Error: Cannot call element on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-018] 修改後可儲存，改回原值後再次停用
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼空白' 時不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號空白' 時不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼 51 字' 時不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號 51 字' 時不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '排 11 字' 時不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '沒有任何座位' 時不送出
      Error: Cannot call trigger on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] 50,001 席時不送出，座位表仍只顯示 100 列
      AssertionError: expected [] to have a length of 100 but got +0
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-016] 單席修改與刪除
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-017] 分區篩選回到第 1 頁，並只標示已修改的座位
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > 篩選分區時修改分區代碼，正在編輯的列不會在輸入途中消失
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-019] 批次新增接續既有排號，預覽與加入後一致
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-020] '未選分區' 時不能套用
      Error: Cannot call vm on an empty VueWrapper.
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
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-021] 清除排與修剪空白
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-022] 使用中時分組計入已有排的座位
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 兩列顯示場館、標籤、沒有排的座位數與狀態，「編輯」前往編輯頁
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 查詢失敗顯示錯誤與「重試」，重試後顯示清單
      AssertionError: expected '' to contain '伺服器錯誤'
    FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 空清單顯示「目前沒有座位圖。」
      AssertionError: expected '' to contain '目前沒有座位圖。'
    FAIL  src/pages/admin/SeatMapManagementPage.test.ts > SeatMapManagementPage 座位圖管理 > [AWU-SEATMAP-EDIT-001] 換頁後較早的回應才抵達時不覆蓋目前頁
      Error: Cannot call vm on an empty VueWrapper.
    Test Files  2 failed (2)
    Tests  52 failed | 1 passed (53)
    ```

    GREEN
    命令同上
    ```
    Test Files  2 passed (2)
    Tests  54 passed (54)
    ```
    RED 之後對測試的調整：分頁事件名改為 update:current-page（原名只產生 Vue 警告）；實作後補一個「重新載入失敗時保留尚未儲存的變更」案例（沒有獨立 RED，以下方 m4 證明會失敗）。

    GREEN 後修正 SeatMapEditPage.test.ts 的型別錯誤（vue-tsc 4 筆，只動型別標註）；之後全套重跑原文：「Test Files  72 passed (72)」「Tests  1893 passed (1893)」。
    重構：N/A

    還原驗證：新增檔案，依規定用 mutate（不經 git stash，故沒有 stash 輸出），一次一個改動。
    m1 命令：bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/SeatMapEditPage.vue --from ... --to ... -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts（from／to 見下方第一行）
    ```
    mutation: if (!authStore.isAuthenticated || !isDirty.value) return true -> return true
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 有變更時離開須確認，取消留下、確認離開
      AssertionError: expected '/platform/seat-maps' to be '/platform/seat-maps/map-1' // Object.is equality
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-012] 切換到另一張座位圖同樣須確認
      AssertionError: expected '/platform/seat-maps/map-2' to be '/platform/seat-maps/map-1' // Object.is equality
    Test Files  1 failed (1)
    Tests  2 failed | 48 passed (50)
    結果：測試如預期失敗
    ```
    m2 命令：bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/SeatMapEditPage.vue --from ... --to ... -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts（from／to 見下方第一行）
    ```
    mutation: await fillSeatMapRows(loaded.id, loaded.version, toFilledRows(current)) -> await fillSeatMapRows(loaded.id, loaded.version, current.seats.map((seat) => ({ seatId: seat.key, rowLabel: seat.rowLabel })))
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-008] 使用中時確認後只送出補上的排，取消時不送出
      AssertionError: expected [ …(100) ] to deeply equal [ …(20) ]
    Test Files  1 failed (1)
    Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```
    m3 命令：bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/SeatMapEditPage.vue --from ... --to ... -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts（from／to 見下方第一行）
    ```
    mutation: saveError.value = getSaveError(current, loaded.isUsedByEvents) -> saveError.value = ''
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-007] 改名造成重複時不呼叫 API、不顯示確認
      AssertionError: expected '編輯座位圖返回座位圖清單大巨蛋・座位圖 2（2 個座位）目前沒有活動使用這…' to contain '座位重複：B 區 1 號'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼空白' 時不送出
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號空白' 時不送出
      AssertionError: expected '未儲存的變更：0 儲存' to contain '分區代碼與座位號碼不可空白'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '分區代碼 51 字' 時不送出
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '座位編號 51 字' 時不送出
      AssertionError: expected '未儲存的變更：0 儲存' to contain '分區代碼與座位號碼長度不可超過 50 字'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '排 11 字' 時不送出
      AssertionError: expected '未儲存的變更：0 儲存' to contain '排的長度不可超過 10 字'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] '沒有任何座位' 時不送出
      AssertionError: expected '未儲存的變更：0 儲存' to contain '請至少加入一個座位'
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-015] 50,001 席時不送出，座位表仍只顯示 100 列
      AssertionError: expected '未儲存的變更：0 儲存' to contain '座位總數超過上限 50,000 席'
    Test Files  1 failed (1)
    Tests  8 failed | 42 passed (50)
    結果：測試如預期失敗
    ```
    m4 命令：bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/SeatMapEditPage.vue --from ... --to ... -- docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts（from／to 見下方第一行）
    ```
    mutation: await load(true) -> await load()
    FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-009] 重新載入失敗時保留尚未儲存的變更，可再次重新載入
      Error: Cannot call element on an empty DOMWrapper.
    Test Files  1 failed (1)
    Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```

    emil-design-eng 檢查（鎖定狀態與確認對話框）：使用中不可改的值以純文字呈現而非停用的輸入框，並以說明列交代原因與替代作法；確認鈕用「確定儲存」明確動詞，autofocus 停用避免 Enter 直接確認無法復原的操作；高頻編輯操作不加動畫。

## 4. 收尾

- [x] 4.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：檢查四個 Handler、`CreateEventHandler` 的版本重讀、`SeatMapRepository` 與 `EventRepository.GetSeatMapIdsInUseAsync`，後端沒有缺少的防禦分支。
    - 輸入驗證：`ReplaceSeatMapSeatsRequestValidator`、`FillSeatMapRowsRequestValidator`、既有的 `PageRequest` validator，皆在 Handler 開頭、開交易之前。
    - 權限：`SeatMapsController` 的 `AdminOnly` policy；操作者 Id 取自 Token。
    - N+1：清單以固定次數的查詢取得座位數、序號與使用狀態；明細與編輯只載入一張座位圖。
    - 悲觀鎖：需要。編輯以 `FOR UPDATE`、建立活動以 `FOR SHARE` 鎖同一列 `SeatMaps`，兩者都先取得這列的鎖，因此能序列化「查是否有活動」與「建立活動」。
    - 取消：所有 await 都傳入呼叫端的 token；例外不攔截，交易由 `await using` 回滾。日誌只記 Id、操作種類與數量。
  - 補強：批次新增把「1.5」號誤判為與整數範圍重複而擋下（`isSeatInBatch` 沒有要求整數），編輯既有座位圖時會遇到。修在 `utils/seatMapDraft.ts`，並移除 `utils/seatMapEdit.ts` 內重複的整數過濾。
    - RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/utils/seatMapEdit.test.ts`
    ```
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenExistingSeatNumberIsDecimal_Accepts
    AssertionError: expected '與已加入的座位範圍重複' to be '' // Object.is equality

    - Expected
    + Received

    + 與已加入的座位範圍重複

     ❯ src/utils/seatMapDraft.test.ts:60:89
         58|   // 批次只產生整數座號，1.5 號不會與任何產生的座位重複
         59|   it('[AWU-SEATMAP-BATCH-003] addBatch_WhenExistingSeatNumberIsDecimal…
         60|     expect(addBatch({ zoneCode: 'A', start: 1, end: 10 }, [], [row('A'…
           |                                                                                         ^
         61|   })
         62|

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


     Test Files  1 failed | 1 passed (2)
          Tests  1 failed | 97 passed (98)
       Start at  10:06:03
       Duration  843ms (transform 210ms, setup 0ms, import 267ms, tests 97ms, environment 1.00s)
    ```
    - GREEN：同一命令
    ```
     ✓ src/utils/seatMapEdit.test.ts (50 tests) 68ms

     Test Files  2 passed (2)
          Tests  98 passed (98)
       Start at  10:06:14
       Duration  886ms (transform 195ms, setup 0ms, import 254ms, tests 91ms, environment 1.06s)
    ```
    - 移除修正後會失敗（`verify-test-evidence.sh mutate`）：
    ```
    mutation:     Number.isInteger(seatNumber) && ->     true &&
    $ docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/utils/seatMapEdit.test.ts

     RUN  v4.1.12 /app

     ❯ src/utils/seatMapDraft.test.ts (48 tests | 1 failed) 27ms
         × [AWU-SEATMAP-BATCH-003] addBatch_WhenExistingSeatNumberIsDecimal_Accepts 6ms
     ❯ src/utils/seatMapEdit.test.ts (50 tests | 1 failed) 79ms
         × [AWU-SEATMAP-EDIT-005] 只套用於座號為正規整數的座位 7ms

    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/utils/seatMapDraft.test.ts > addBatch > [AWU-SEATMAP-BATCH-003] addBatch_WhenExistingSeatNumberIsDecimal_Accepts
    AssertionError: expected '與已加入的座位範圍重複' to be '' // Object.is equality

    - Expected
    + Received

    + 與已加入的座位範圍重複

     ❯ src/utils/seatMapDraft.test.ts:60:89
         58|   // 批次只產生整數座號，1.5 號不會與任何產生的座位重複
         59|   it('[AWU-SEATMAP-BATCH-003] addBatch_WhenExistingSeatNumberIsDecimal…
         60|     expect(addBatch({ zoneCode: 'A', start: 1, end: 10 }, [], [row('A'…
           |                                                                                         ^
         61|   })
         62|

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-005] 只套用於座號為正規整數的座位
    AssertionError: expected [ '1', '1', '', '', '1', '' ] to deeply equal [ '1', '1', '', '', '', '' ]

    - Expected
    + Received

      [
        "1",
        "1",
        "",
        "",
    -   "",
    +   "1",
        "",
      ]

     ❯ src/utils/seatMapEdit.test.ts:86:92
         84|     const draft = apply(loaded, fixed('A', 1, 10, '1'))
         85|
         86|     expect(['A-1', 'A-2', 'A-05', 'A-A5', 'A-1.5', 'B-3'].map((key) =>…
           |                                                                                            ^
         87|   })
         88|

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯


     Test Files  2 failed (2)
          Tests  2 failed | 96 passed (98)
       Start at  10:06:16
       Duration  912ms (transform 219ms, setup 0ms, import 280ms, tests 106ms, environment 1.07s)

    結果：測試如預期失敗
    ```
    - 重構：N/A
  - 審查後補強測試（正式程式碼未改）：010 補斷言「重新載入」按鈕存在；011 補斷言儲存中「套用」「刪除」停用，且儲存前為可用；022 的案例由 3 席改為 6 席，讓 2.5 與修正後的 3 有不同結果。
    - 通過：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts src/utils/seatMapEdit.test.ts`
    ```
     Test Files  2 passed (2)
          Tests  100 passed (100)
    ```
    - 逐一以 `verify-test-evidence.sh mutate` 改動正式程式碼，確認測試會失敗（節錄指令、失敗測試與摘要行）：
    - 010：結果不明時不提供重新載入
    ```
    mutation: saveError.value = UNKNOWN_RESULT
        canReload.value = true -> saveError.value = UNKNOWN_RESULT
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（逾時）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（網路中斷）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（502）顯示說明並保留變更
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-010] 結果不明（504）顯示說明並保留變更
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  4 failed | 46 passed (50)
    結果：測試如預期失敗
    ```
    - 011：儲存中不停用「套用」
    ```
    mutation: disabled || !!rowPlan.error -> !!rowPlan.error
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-011] 儲存中不能再送出或編輯，失敗後顯示原因且可再次儲存
    AssertionError: button.rows-apply: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```
    - 011：儲存中不停用「刪除」
    ```
    mutation: disabled || deleteKeys.size === 0 -> deleteKeys.size === 0
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/admin/SeatMapEditPage.test.ts
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-011] 儲存中不能再送出或編輯，失敗後顯示原因且可再次儲存
    AssertionError: button.delete-apply: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```
    - 設定排略過尚未儲存的新增座位
    ```
    mutation: if (onlyEmpty && seat.original?.rowLabel != null) { -> if (seat.original === null || (onlyEmpty && seat.original.rowLabel != null)) {
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > 設定排的對象包含本次批次新增、尚未儲存的座位
    AssertionError: expected [ '7', '7', '', '' ] to deeply equal [ '7', '7', '7', '7' ]
     Test Files  1 failed (1)
          Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```
    - 020：不檢查結束號碼空白
    ```
    mutation: input.start == null || input.end == null -> input.start == null
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入起始號碼與結束號碼'
    AssertionError: expected [ '起始號碼與結束號碼須為正整數', +0 ] to deeply equal [ '請輸入起始號碼與結束號碼', +0 ]
     Test Files  1 failed (1)
          Tests  1 failed | 49 passed (50)
    結果：測試如預期失敗
    ```
    - 020：不檢查起始排號空白
    ```
    mutation: input.seatsPerRow == null || input.firstRow == null -> input.seatsPerRow == null
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入每排座位數與起始排號'
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：'請輸入每排座位數與起始排號'
    AssertionError: expected [ '起始排號須為正整數', +0 ] to deeply equal [ '請輸入每排座位數與起始排號', +0 ]
     Test Files  1 failed (1)
          Tests  2 failed | 48 passed (50)
    結果：測試如預期失敗
    ```
    - 022：每排座位數不修正
    ```
    mutation: Math.max(1, Math.round(seatsPerRow)) -> seatsPerRow
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/utils/seatMapEdit.test.ts
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-022] 每排座位數 +0 依批次產生的規則修正
    AssertionError: expected [ 'NaN', 'Infinity', 'Infinity', …(3) ] to deeply equal [ '1', '2', '3', '4', '5', '6' ]
     FAIL  src/utils/seatMapEdit.test.ts > 設定排 > [AWU-SEATMAP-EDIT-022] 每排座位數 2.5 依批次產生的規則修正
    AssertionError: expected [ '1', '1', '1', '2', '2', '3' ] to deeply equal [ '1', '1', '1', '2', '2', '2' ]
     Test Files  1 failed (1)
          Tests  2 failed | 48 passed (50)
    結果：測試如預期失敗
    ```
- [x] 4.2 真實瀏覽器驗證（AWU-AREA-NAV-OVERFLOW-001、AWU-SEATMAP-EDIT-014；TDD：N/A，jsdom 不計算版面）
  - 前置：在開發資料庫套用 migration。
  - 替代驗證：頁內量測腳本，隱藏捲軸使 media query 寬度等於 W；選擇器命中數不符、前置資料不存在或任一斷言不符即失敗。
    - 導覽列：逐條量測 AREA-NAV-OVERFLOW-001 的寬度、頁面、30 字元會員名稱與全部斷言，三個選單項目皆完整可見。對照組：加大選單內距後須失敗。
    - 編輯頁（W = 320）：先確認明細為 50,000 席；斷言頁面 `scrollWidth` 不大於 `clientWidth`、每個操作欄位與按鈕的左右緣在視窗內、座位表資料列為 1 至 100 列。對照組：移除座位表容器的捲動樣式後須失敗。
    - 另實際走一次補排（買家端看得到排）與 50,000 席的整張修改（全部座位的分區代碼都改，即 50,000 筆刪除加 50,000 筆新增），以頁面文字與資料庫核對；記錄整張修改從送出到回應的秒數，30 秒以上即失敗。
    - 同一情境在記憶體上限 512Mi（同 `k8s/40-api.yaml`）的 api 容器再跑一次：回應成功、容器沒有被 OOMKill 或重新啟動，否則失敗；記錄記憶體峰值。
  - 紀錄（量測輸出原文）：

    環境：與開發環境隔離的暫用容器（獨立 PostgreSQL／Redis／vite dev server；api 為目前程式碼的 Release 發佈、`ASPNETCORE_ENVIRONMENT=Production`），資料與測試 Admin 皆為本次產生，量測後已移除。登入狀態以直接寫入暫用資料庫的 refresh token 建立，未經登入頁。前置的開發資料庫 migration 另已套用（`20261228090450_AddSeatMapVersion`，Done）。
    量測腳本：`openspec/changes/seat-map-editing/measure-layout.js`（執行方式見檔頭）。

    導覽列 `measureNav('platform')`：
    ```
    {"W":320,"path":"/platform/organizers","maxRight":320,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":320,"path":"/platform/posters","maxRight":320,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":320,"path":"/platform/seat-maps","maxRight":320,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":390,"path":"/platform/organizers","maxRight":390,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":390,"path":"/platform/posters","maxRight":390,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":390,"path":"/platform/seat-maps","maxRight":390,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":720,"path":"/platform/organizers","maxRight":720,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":720,"path":"/platform/posters","maxRight":720,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":720,"path":"/platform/seat-maps","maxRight":720,"menuItemsRight":264,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":721,"path":"/platform/organizers","maxRight":721,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":721,"path":"/platform/posters","maxRight":721,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":721,"path":"/platform/seat-maps","maxRight":721,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":800,"path":"/platform/organizers","maxRight":800,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":800,"path":"/platform/posters","maxRight":800,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":800,"path":"/platform/seat-maps","maxRight":800,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":1280,"path":"/platform/organizers","maxRight":1280,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":1280,"path":"/platform/posters","maxRight":1280,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    {"W":1280,"path":"/platform/seat-maps","maxRight":1280,"menuItemsRight":332,"isMenuAbove":false,"isSameRow":true,"rightGap":0,"pass":true,"failReasons":[]}
    ```
    會員前台 `measureNav('buyer')`、`measureNav('buyer', { longName: true })`：
    ```
    {"W":320,"path":"/","longName":false,"maxRight":320,"lines":{"member":1,"brand":2,"activity":2,"orders":2},"headerBottom":57,"maxBottom":55,"pass":true,"failReasons":[]}
    {"W":361,"path":"/","longName":false,"maxRight":361,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":390,"path":"/","longName":false,"maxRight":390,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":480,"path":"/","longName":false,"maxRight":480,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":481,"path":"/","longName":false,"maxRight":481,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":1280,"path":"/","longName":false,"maxRight":1280,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":320,"path":"/","longName":true,"maxRight":320,"lines":{"member":1,"brand":2,"activity":2,"orders":2},"headerBottom":57,"maxBottom":55,"pass":true,"failReasons":[]}
    {"W":361,"path":"/","longName":true,"maxRight":361,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":390,"path":"/","longName":true,"maxRight":390,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":480,"path":"/","longName":true,"maxRight":480,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":481,"path":"/","longName":true,"maxRight":481,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    {"W":1280,"path":"/","longName":true,"maxRight":1280,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"headerBottom":57,"maxBottom":44,"pass":true,"failReasons":[]}
    ```
    對照組（加大選單內距，預期失敗）：
    ```
    {"W":320,"path":"/platform/organizers","maxRight":348,"menuItemsRight":348,"isMenuAbove":true,"isSameRow":false,"rightGap":0,"pass":false,"failReasons":["內容溢出 platform-nav：348 > 320","內容溢出 el-menu el-menu--horizontal platform-nav-menu：340 > 296","超出視窗：left=0 right=348","選單項目「座位圖管理」未完整可見"]}
    ```
    編輯頁 `measureEditPage(id)`，第二筆為對照組（移除座位表容器的捲動樣式，預期失敗）：
    ```
    {"W":320,"path":"/platform/seat-maps/5b04d385-7f3d-433d-8182-a47c4702591a","identity":"驗證場館・座位圖 1（50000 個座位）","total":"Total 50000 1 234565","scrollWidth":320,"clientWidth":320,"rows":100,"fixedModeControls":45,"perRowModeControls":48,"pass":true,"failReasons":[]}
    {"W":320,"path":"/platform/seat-maps/5b04d385-7f3d-433d-8182-a47c4702591a","identity":"驗證場館・座位圖 1（50000 個座位）","total":"Total 50000 1 234565","scrollWidth":476,"clientWidth":320,"rows":100,"fixedModeControls":45,"perRowModeControls":48,"pass":false,"failReasons":["頁面水平捲軸 476 > 320"]}
    ```
    補排（活動使用中的 100 席座位圖，S1 區 1～20 號、每排 10 席、起始排號 1）：
    ```
    將設定 20 席，略過 0 席
    確認對話框：將為 20 席補上排。儲存後無法再修改，確定要儲存嗎？
    訊息：已儲存座位圖；未儲存的變更：0
    買家端活動頁：S1 區 · NT$100 · 剩 20 位／1 排 1 2 3 4 5 6 7 8 9 10／2 排 11 12 13 14 15 16 17 18 19 20
    資料庫（排、席數、最小號、最大號）：1|10|1|10、2|10|11|20；SeatMaps.Version 0 → 1
    [10:33:48 INF] Seat map f839a2ff-f631-4667-b146-7683becfd64d was edited by member 11113315-4cdd-468d-83e2-bb672d17ebb6: FillRows affected 20 seats
    ```
    50,000 席整張修改（以「變更分區名稱」把五個分區全部改名；確認對話框：新增 0 席、修改 50,000 席、刪除 0 席。確定要儲存嗎？）。
    第一次，api 不設 512Mi 上限（4GiB、4 CPU），Z1～Z5 → Y1～Y5：
    ```
    瀏覽器：/admin/seatmaps/5b04d385-7f3d-433d-8182-a47c4702591a/seats 204 9458ms；儲存後 未儲存的變更：0，前三列 Y1/00001/1、Y1/00002/1、Y1/00003/1
    [10:34:35 INF] HTTP PUT /api/admin/seatmaps/5b04d385-7f3d-433d-8182-a47c4702591a/seats responded 204 in 9435.7756 ms
    資料庫（分區、席數、相異座號、有排的席數）：Y1～Y5 各 10000|10000|10000；Version 1
    OOMKilled=false RestartCount=0
    ```
    第二次，api 記憶體 512Mi、停用 swap、0.5 CPU（同 `k8s/40-api.yaml` 上限），Y1～Y5 → X1～X5：
    ```
    cgroup（memory.max、memory.swap.max、量測前 memory.current、cpu.max，各一行）：
    536870912
    0
    88502272
    50000 100000
    瀏覽器：/admin/seatmaps/5b04d385-7f3d-433d-8182-a47c4702591a/seats 204 21615ms；儲存後 未儲存的變更：0，前三列 X1/00001/1、X1/00002/1、X1/00003/1
    [10:36:10 INF] Seat map 5b04d385-7f3d-433d-8182-a47c4702591a was edited by member 11113315-4cdd-468d-83e2-bb672d17ebb6: ReplaceSeats affected 50000 seats
    [10:36:10 INF] HTTP PUT /api/admin/seatmaps/5b04d385-7f3d-433d-8182-a47c4702591a/seats responded 204 in 21589.1363 ms
    資料庫（分區、席數、相異座號、有排的席數）：X1～X5 各 10000|10000|10000；Version 2
    cgroup（量測後 memory.peak 約 376 MiB，其下為 memory.events）：
    peak=394620928
    low 0
    high 0
    max 0
    oom 0
    oom_kill 0
    oom_group_kill 0
    OOMKilled=false RestartCount=0 Status=running
    ```
    皆低於 30 秒；結論：通過。0.5 CPU 下 21.6 秒，餘裕約 8 秒。
- [x] 4.3 待辦：勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的「既有座位圖沒有編輯端點」，並在 `docs/todo/2026-11-02-deployment-prerequisites.md` 加上升級完成前不可使用編輯功能與其後果（可能建出缺少座位的活動），以及先套用 `AddSeatMapVersion` 再部署新版的順序（TDD：N/A，文件）
- [x] 4.4 全套驗證（TDD：N/A），並涵蓋 delta 沿用的既有 Scenario（EVT-CREATE-001～009、EVT-TICKET-001～008、AWU-GUARD-002、003、007、008、AWU-AREA-NAV-OVERFLOW-002、BS-010）：`docker compose exec -T api dotnet test`、`npx vitest run`、`npx vue-tsc -b --noEmit`、`npx eslint .`、`npm run test:bundle`（BS-001～004）、`openspec validate seat-map-editing --strict`、`bash scripts/check-doc-paths.sh`
  - 紀錄：

    `docker compose exec -T api dotnet test`：
    ```
    Passed!  - Failed:     0, Passed:   191, Skipped:     0, Total:   191, Duration: 155 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   791, Skipped:     0, Total:   791, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   340, Skipped:     0, Total:   340, Duration: 1 m 33 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1061, Skipped:     0, Total:  1061, Duration: 4 m 24 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit=0
    ```
    `npx vitest run`、`npx vue-tsc -b --noEmit`、`npx eslint .`、`npm run test:bundle`（tsc、eslint 沒有其他輸出）：
    ```
    == vitest
     Test Files  72 passed (72)
          Tests  1894 passed (1894)
       Start at  10:42:05
       Duration  49.74s (transform 154.07s, setup 0ms, import 287.44s, tests 205.04s, environment 108.75s)
    exit=0
    == tsc
    exit=0
    == eslint
    exit=0
    == bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
       Start at  10:43:12
       Duration  6.94s (transform 85ms, setup 0ms, import 111ms, tests 6.71s, environment 0ms)
    exit=0
    ```
    `openspec validate seat-map-editing --strict` 失敗：唯一原因是 Requirement 超過 500 字元的 WARNING，基準 commit 987632b 即如此；不加 `--strict` 為 valid：
    ```
    Change 'seat-map-editing' has issues
    ⚠ [WARNING] admin-web-ui/spec.md: ADDED "平台管理員可透過介面編輯座位圖": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    Next steps:
      - Ensure change has deltas in specs/: use headers ## ADDED/MODIFIED/REMOVED/RENAMED Requirements
      - Each requirement MUST include at least one #### Scenario: block
      - Debug parsed deltas: openspec show seat-map-editing --json --deltas-only
    exit=1
    ```
    `openspec validate seat-map-editing`：
    ```
    Change 'seat-map-editing' is valid
    ⚠ [WARNING] admin-web-ui/spec.md: ADDED "平台管理員可透過介面編輯座位圖": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    exit=0
    ```
    `bash scripts/check-doc-paths.sh`：
    ```
    OK: 所有 docs 路徑引用都存在
    exit=0
    ```
