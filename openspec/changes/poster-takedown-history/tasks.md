每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原或 mutation 驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端

- [x] 1.1 `PosterTakedownRecord` 與 `Event` 產生紀錄（EPT-HISTORY-001、EPT-TAKEDOWN-001、002）
  - 測試：`EventTests` 斷言下架回傳的紀錄含活動、操作種類、操作者、時間與原因；恢復回傳的紀錄原因為 null 且活動三欄清空；恢復時操作者為空或時間非 UTC 丟例外且狀態不變；既有的重複下架、未下架時恢復、沒有海報的測試維持通過。
  - 預期 RED：空殼回傳的紀錄內容不正確，恢復沒有檢查操作者與時間。
  - 紀錄（RED／GREEN／重構／mutation）：

    RED（空殼：兩個方法回傳 `new PosterTakedownRecord(Guid.Empty, Guid.Empty, default, null, Guid.Empty, default)`，`RestorePoster` 尚無操作者與 UTC 檢查），命令 `docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests`：

    ```
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenTimeIsNotUtc_ThrowsAndStaysTakenDown(kind: Unspecified) [32 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenTimeIsNotUtc_ThrowsAndStaysTakenDown(kind: Local) [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenTakenDown_ReturnsHistoryRecordWithoutReasonAndClearsCurrentFields [4 ms]
      Error Message:
       Did not expect record.Id to be empty.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenPosterExists_ReturnsHistoryRecordOfThisTakedown [3 ms]
      Error Message:
       Did not expect record.Id to be empty.
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenOperatorIsEmpty_ThrowsAndStaysTakenDown [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     5, Passed:    61, Skipped:     0, Total:    66, Duration: 132 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```

    GREEN（同一命令）：

    ```
    Passed!  - Failed:     0, Passed:    66, Skipped:     0, Total:    66, Duration: 91 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```

    重構：N/A。

    mutation（`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/Event.cs --from ... --to ... -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests`，一次一個改動；不用 restore，因為還原新成員只會得到編譯錯誤）：

    ```
    mutation: if (restoredByMemberId == Guid.Empty) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenOperatorIsEmpty_ThrowsAndStaysTakenDown [23 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     1, Passed:    65, Skipped:     0, Total:    66, Duration: 119 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: if (restoredAtUtc.Kind != DateTimeKind.Utc) -> if (false)
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenTimeIsNotUtc_ThrowsAndStaysTakenDown(kind: Unspecified) [31 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenTimeIsNotUtc_ThrowsAndStaysTakenDown(kind: Local) [6 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     2, Passed:    64, Skipped:     0, Total:    66, Duration: 129 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: new(Guid.NewGuid(), Id, action, reason, operatorMemberId, occurredAtUtc); -> new(Guid.NewGuid(), Id, action, null, operatorMemberId, occurredAtUtc);
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenPosterExists_ReturnsHistoryRecordOfThisTakedown [19 ms]
      Error Message:
       Expected record.Reason to be "圖片侵權", but found <null>.
    Failed!  - Failed:     1, Passed:    65, Skipped:     0, Total:    66, Duration: 115 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.2 資料表、Repository 與 migration（EPT-HISTORY-001、005、006、007）
  - 測試：`EventPosterTakedownRepositoryTests` 斷言下架、恢復、再下架後讀回三筆且內容正確、操作種類以字串儲存、操作者或活動不存在時違反外鍵、`TakenDown` 沒有原因時違反 check constraint；新增 migration 測試（沿用 `EventSalesWindowMigrationTests` 的作法）斷言升級後補登的操作者、時間、原因逐值相同，未下架者不補登，兩個活動的三個下架欄位與 `PosterUrl` 和升級前相同；原因或操作者為 null 時升級失敗、資料表不存在且活動不變；可退回；讀取並執行 `scripts/sql/backfill-poster-takedown-records.sql` 兩次，斷言只有甲新增一筆，其操作種類、操作者、時間、原因逐值等於 `Events` 目前三欄，乙丙不變，第二次不新增，執行前後三個活動的下架欄位與 `PosterUrl` 相同。mutation 至少含「補登後清空 `Events` 三欄」與「補登腳本移除時間比對」。
  - 預期 RED：Repository 空殼沒有寫入；補登測試在 migration 尚未加入補登語句時筆數為 0；補登腳本先為空查詢。
  - 紀錄（RED／GREEN／重構／mutation）：

    RED（空殼：`PosterTakedownRecordRepository.Add` 為空、migration 尚無補登語句、補登腳本為 `SELECT 1;`），命令 `docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~PosterTakedown"`：

    ```
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.Up_WhenPostersAreTakenDown_BackfillsOnlyThoseAndKeepsEventsUnchanged [308 ms]
      Error Message:
       Expected var record = (ReadRecordsAsync(dbContext)) to contain a single item, but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.Up_WhenTakedownDataIsIncomplete_FailsAndKeepsPreviousState(missingColumn: "PosterTakedownReason") [301 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.Up_WhenTakedownDataIsIncomplete_FailsAndKeepsPreviousState(missingColumn: "PosterTakenDownByMemberId") [279 ms]
      Error Message:
       Expected a <Npgsql.PostgresException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.BackfillScript_WhenRunTwice_AddsOnlyTheMissingTakedownOnce [268 ms]
      Error Message:
       Expected var added = (ReadRecordsAsync(dbContext)).Where(r => !recordIdsBefore.Contains(r.Id)) to contain a single item, but the collection is empty.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.AddRecord_WhenReasonDoesNotMatchAction_ViolatesCheckConstraint(action: Restored, reason: "原因") [17 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.AddRecord_WhenReasonDoesNotMatchAction_ViolatesCheckConstraint(action: TakenDown, reason: null) [10 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.AddRecord_WhenOperatorOrEventDoesNotExist_ViolatesForeignKey(isOperatorMissing: False, constraintName: "FK_PosterTakedownRecords_Events_EventId") [10 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.AddRecord_WhenOperatorOrEventDoesNotExist_ViolatesForeignKey(isOperatorMissing: True, constraintName: "FK_PosterTakedownRecords_Members_OperatorMemberId") [10 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.PosterTakedownRecords_WhenTakenDownRestoredAndTakenDownAgain_KeepsAllThreeRecords [30 ms]
      Error Message:
       Expected records.Select(r => (r.Action, r.Reason, r.OperatorMemberId, r.OccurredAtUtc)) to be equal to {
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 A",
            Item3 = {6b028743-8f97-4959-835f-c134b3a47795},
            Item4 = <2030-01-01>
        },
        {
            Item1 = PosterTakedownAction.Restored {value: 1},
            Item2 = <null>,
            Item3 = {6b028743-8f97-4959-835f-c134b3a47795},
            Item4 = <2030-01-01 01:00:00>
        },
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 B",
            Item3 = {6b028743-8f97-4959-835f-c134b3a47795},
            Item4 = <2030-01-01 02:00:00>
        }
    }, but found empty collection.
    Failed!  - Failed:     9, Passed:     5, Skipped:     0, Total:    14, Duration: 19 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    RED 中通過的 5 項為既有 4 項與新的 `Down_WhenApplied` 測試（退回只依賴 migration 產生的 `Down`，空殼階段即通過，沒有取得該項的 RED）。

    GREEN（同一命令）：

    ```
    Passed!  - Failed:     0, Passed:    14, Skipped:     0, Total:    14, Duration: 20 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    重構：N/A。

    mutation（`bash scripts/verify-test-evidence.sh mutate`，一次一個改動）：m1 在 migration 的補登語句後清空 `Events` 三欄；m2 移除補登腳本的時間比對。

    ```
    mutation: WHERE "PosterTakenDownAtUtc" IS NOT NULL; -> WHERE "PosterTakenDownAtUtc" IS NOT NULL; UPDATE "Events" SET "PosterTakenDownAtUtc" = NULL, "PosterTakenDownByMemberId" = NULL, "PosterTakedownReason" = NULL;
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PosterTakedown
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.Up_WhenPostersAreTakenDown_BackfillsOnlyThoseAndKeepsEventsUnchanged [315 ms]
      Error Message:
       Expected (ReadEventRowsAsync(dbContext)) to be equal to {
        ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests+EventPosterRow
        {
            Id = {0b8eea8f-f144-4ad3-81ad-96b3203b3b6b},
            PosterTakedownReason = <null>,
            PosterTakenDownAtUtc = <null>,
            PosterTakenDownByMemberId = <null>,
            PosterUrl = "https://example.com/poster.png"
        },
        ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests+EventPosterRow
        {
            Id = {6f16ff67-6831-43d3-a65c-f2687b39c231},
            PosterTakedownReason = "圖片侵權",
            PosterTakenDownAtUtc = <2030-01-02>,
            PosterTakenDownByMemberId = {d0965e37-6b3c-48d3-bd9b-cbc95cef2f1e},
            PosterUrl = "https://example.com/poster.png"
        }
    }, but {
        ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests+EventPosterRow
        {
            Id = {0b8eea8f-f144-4ad3-81ad-96b3203b3b6b},
            PosterTakedownReason = <null>,
            PosterTakenDownAtUtc = <null>,
            PosterTakenDownByMemberId = <null>,
            PosterUrl = "https://example.com/poster.png"
        },
        ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests+EventPosterRow
        {
            Id = {6f16ff67-6831-43d3-a65c-f2687b39c231},
            PosterTakedownReason = <null>,
            PosterTakenDownAtUtc = <null>,
            PosterTakenDownByMemberId = <null>,
            PosterUrl = "https://example.com/poster.png"
        }
    } differs at index 1.
    Failed!  - Failed:     1, Passed:    13, Skipped:     0, Total:    14, Duration: 20 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation:  AND r."OccurredAtUtc" = e."PosterTakenDownAtUtc"); -> );
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PosterTakedown
      Failed ProjectC.Infrastructure.Tests.Events.PosterTakedownHistoryMigrationTests.BackfillScript_WhenRunTwice_AddsOnlyTheMissingTakedownOnce [325 ms]
      Error Message:
       Expected var added = (ReadRecordsAsync(dbContext)).Where(r => !recordIdsBefore.Contains(r.Id)) to contain a single item, but the collection is empty.
    Failed!  - Failed:     1, Passed:    13, Skipped:     0, Total:    14, Duration: 21 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.3 下架與恢復的 Handler 寫入紀錄、404 改中文（EPT-HISTORY-001～003，EPT-TAKEDOWN-001～009、012）
  - 測試：`PosterTakedownHandlerTests` 斷言成功時各新增一筆且在提交之前加入、恢復的時間取自 `IDateTimeProvider`、每一種被拒絕的操作都沒有紀錄、404 說明為「找不到這個活動。」；日誌仍不含原因；取消要求照常傳遞。更新服務註冊快照。
  - 預期 RED：沒有新增紀錄；404 說明為英文。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（空殼：兩個 Handler 只接受新的相依但不使用，恢復仍用 `DateTime.UtcNow`），命令 `docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests`：

    ```
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDownAndRestore_WhenEventDoesNotExist_ReturnNotFound [23 ms]
      Error Message:
       Expected takeDown.Error.Message to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      "Event '10c166b0-680d-4490-a534-ff72ec36e631' was not found."
      "找不到這個活動。"
       ↑ (expected)
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenSucceeds_AddsOneRecordBeforeCommit [10 ms]
      Error Message:
       Expected calls to be equal to {"add", "commit"}, but {"commit"} contains 1 item(s) less.
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenSucceeds_AddsOneRecordWithProviderTimeBeforeCommit [3 ms]
      Error Message:
       Expected calls to be equal to {"add", "commit"}, but {"commit"} contains 1 item(s) less.
    Failed!  - Failed:     3, Passed:    18, Skipped:     0, Total:    21, Duration: 117 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    RED 中通過的 18 項包含被拒絕操作沒有紀錄、提交前取消照常拋出與日誌不含原因（空殼不寫任何紀錄，這些斷言本來就成立，沒有取得 RED）。

    服務註冊快照 RED（基準檔先加一行，尚未註冊），命令 `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter ServiceRegistrationSnapshotTests`：

    ```
      Failed ProjectC.WebApi.Tests.Startup.ServiceRegistrationSnapshotTests.ServiceRegistrations_MatchCommittedBaseline [397 ms]
      Error Message:
       Expected (missing.Count + unexpected.Count) to be 0 because DI 圖與基準檔不一致。缺少的項目：Scoped | ProjectC.Domain.Events.IPosterTakedownRecordRepository | ProjectC.Infrastructure.Persistence.Repositories.PosterTakedownRecordRepository；多出的項目：, but found 1 (difference of 1).
    Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 403 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    GREEN（上述兩個命令）：

    ```
    Passed!  - Failed:     0, Passed:    21, Skipped:     0, Total:    21, Duration: 97 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 367 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證（新成員使 restore 模式只會得到編譯錯誤，改用 mutate，一次一個改動）：m1 下架不寫紀錄、m2 恢復不寫紀錄、m3 恢復時間改回 `DateTime.UtcNow`。

    ```
    mutation: _posterTakedownRecordRepository.Add(record); -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenSucceeds_AddsOneRecordBeforeCommit [32 ms]
      Error Message:
       Expected calls to be equal to {"add", "commit"}, but {"commit"} contains 1 item(s) less.
    Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 111 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: _posterTakedownRecordRepository.Add(record); -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenSucceeds_AddsOneRecordWithProviderTimeBeforeCommit [30 ms]
      Error Message:
       Expected calls to be equal to {"add", "commit"}, but {"commit"} contains 1 item(s) less.
    Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 108 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: _dateTimeProvider.UtcNow); -> DateTime.UtcNow);
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenSucceeds_AddsOneRecordWithProviderTimeBeforeCommit [31 ms]
      Error Message:
       Expected (record.EventId, record.Action, record.Reason, record.OperatorMemberId, record.OccurredAtUtc)[0] to be equal to {
        Item1 = {be4ece53-210a-4eb7-a036-15824cd38e07},
        Item2 = PosterTakedownAction.Restored {value: 1},
        Item3 = <null>,
        Item4 = {c27ff5fc-3fc4-41b4-8e6c-11c36704cff2},
        Item5 = <2026-02-03 04:05:06>
    }, but found {
        Item1 = {be4ece53-210a-4eb7-a036-15824cd38e07},
        Item2 = PosterTakedownAction.Restored {value: 1},
        Item3 = <null>,
        Item4 = {c27ff5fc-3fc4-41b4-8e6c-11c36704cff2},
        Item5 = <2026-12-28 15:34:29.9584971>
    }.
    Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 106 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.4 端點整合測試（EPT-HISTORY-001～004，EPT-TAKEDOWN-001～013，EPT-PUBLIC-001～003，EPT-LIST-001～005）
  - 測試：`PosterAdminEndpointTests` 新增：不同管理員下架、恢復、再下架後的三筆紀錄；被拒絕的操作不留紀錄；同時下架與同時恢復各只留一筆且為成功者；以資料庫觸發條件或等效方式讓紀錄寫入失敗時，下架與恢復都不改變活動；404 的 `detail`。既有測試（含公開端點、清單、權限、販售不受影響、與熱門搶購同時進行）維持通過。
  - 預期 RED：1.3 完成後新測試可能一次通過，此時以 mutation 證明能失敗：移除寫入紀錄、把紀錄移到提交之後另行儲存。
  - 紀錄（RED／GREEN／重構／mutation）：

    新測試在 1.3 完成後撰寫，沒有取得 RED，改以 mutation 證明能失敗。第一次執行（命令 `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests`）有 1 項失敗，是測試輔助方法 `AssertEventNotFoundAsync` 重複讀取回應內容所致（`System.ObjectDisposedException : Cannot access a closed Stream.`），修正測試後 GREEN：

    ```
    Passed!  - Failed:     0, Passed:    17, Skipped:     0, Total:    17, Duration: 52 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    重構：N/A。

    mutation（一次一個改動）：m1 下架不寫紀錄、m2 恢復不寫紀錄、m3 下架把紀錄移到提交之後的另一個交易儲存、m4 恢復同上。
    m3 第一次寫法沒有先釋放第一個交易，開第二個交易即拋例外（17 項中 14 項 500），失敗原因不對，不採計；以下 m3 為修正後的結果。

    ```
    mutation: _posterTakedownRecordRepository.Add(record); -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownAndRestore_WhenStateOrEventDoesNotAllow_ReturnConflictOrNotFoundWithoutChanges [2 s]
      Error Message:
       Expected (ReadRecordsAsync(factory, eventId)) to contain a single item, but the collection is empty.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.Restore_WhenRecordCannotBeWritten_LeavesEventUnchanged [2 s]
      Error Message:
       Expected (ReadRecordsAsync(factory, eventId)) to contain a single item, but the collection is empty.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownRestoreAndTakeDownAgain_ByDifferentAdmins_KeepsThreeRecords [2 s]
      Error Message:
       Expected records.Select(r => (r.Action, r.Reason, r.OperatorMemberId)) to be equal to {
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 A",
            Item3 = {6f6dd814-672f-4813-8fee-2c80fa40f2fc}
        },
        {
            Item1 = PosterTakedownAction.Restored {value: 1},
            Item2 = <null>,
            Item3 = {6bb06ec5-d20d-4e3a-90aa-135155ecedfb}
        },
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 B",
            Item3 = {6bb06ec5-d20d-4e3a-90aa-135155ecedfb}
        }
    }, but {
        {
            Item1 = PosterTakedownAction.Restored {value: 1},
            Item2 = <null>,
            Item3 = {6bb06ec5-d20d-4e3a-90aa-135155ecedfb}
        }
    } contains 2 item(s) less.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenRecordCannotBeWritten_LeavesEventUnchanged [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.InternalServerError {value: 500}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenTwoRequestsArriveTogether_ExactlyOneSucceeds [3 s]
      Error Message:
       Expected var record = (ReadRecordsAsync(factory, eventId)) to contain a single item, but the collection is empty.
    Failed!  - Failed:     5, Passed:    12, Skipped:     0, Total:    17, Duration: 52 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: _posterTakedownRecordRepository.Add(record); -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.Restore_WhenRecordCannotBeWritten_LeavesEventUnchanged [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.InternalServerError {value: 500}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownRestoreAndTakeDownAgain_ByDifferentAdmins_KeepsThreeRecords [2 s]
      Error Message:
       Expected records.Select(r => (r.Action, r.Reason, r.OperatorMemberId)) to be equal to {
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 A",
            Item3 = {40a9d0f2-2c75-425a-b2ed-b0b2b65a713c}
        },
        {
            Item1 = PosterTakedownAction.Restored {value: 1},
            Item2 = <null>,
            Item3 = {af9cc2a0-b489-4c16-87d3-1a07d1646ca7}
        },
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 B",
            Item3 = {af9cc2a0-b489-4c16-87d3-1a07d1646ca7}
        }
    }, but {
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 A",
            Item3 = {40a9d0f2-2c75-425a-b2ed-b0b2b65a713c}
        },
        {
            Item1 = PosterTakedownAction.TakenDown {value: 0},
            Item2 = "原因 B",
            Item3 = {af9cc2a0-b489-4c16-87d3-1a07d1646ca7}
        }
    } contains 1 item(s) less.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.Restore_WhenTwoRequestsArriveTogether_KeepsOnlyTheWinnerRecord [3 s]
      Error Message:
       Expected (ReadRecordsAsync(factory, eventId)).Where(r => r.Action == PosterTakedownAction.Restored) to contain a single item, but the collection is empty.
    Failed!  - Failed:     3, Passed:    14, Skipped:     0, Total:    17, Duration: 51 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: _posterTakedownRecordRepository.Add(record); -> await transaction.CommitAsync(cancellationToken); await transaction.DisposeAsync(); await using var recordTransaction = await _unitOfWork.BeginTransactionAsync(cancellationToken); _posterTakedownRecordRepository.Add(record); await recordTransaction.CommitAsync(cancellationToken); if (record.Id != Guid.Empty) { await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None); return Result.Success(); }
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenRecordCannotBeWritten_LeavesEventUnchanged [2 s]
      Error Message:
       Did not expect stored.PosterTakenDownAtUtc to have a value, but found <2026-12-28 15:41:25.970114>.
    Failed!  - Failed:     1, Passed:    16, Skipped:     0, Total:    17, Duration: 53 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: _posterTakedownRecordRepository.Add(record); -> await transaction.CommitAsync(cancellationToken); await transaction.DisposeAsync(); await using var recordTransaction = await _unitOfWork.BeginTransactionAsync(cancellationToken); _posterTakedownRecordRepository.Add(record); await recordTransaction.CommitAsync(cancellationToken); if (record.Id != Guid.Empty) { await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None); return Result.Success(); }
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.Restore_WhenRecordCannotBeWritten_LeavesEventUnchanged [2 s]
      Error Message:
       Expected stored.PosterTakenDownAtUtc to be <2026-12-28 15:42:26.536882>, but found <null>.
    Failed!  - Failed:     1, Passed:    16, Skipped:     0, Total:    17, Duration: 52 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

## 2. 回滾檢查腳本

- [x] 2.1 查詢檔與資料庫測試（EPT-ROLLBACK-001）
  - 測試：Infrastructure 整合測試讀取 `scripts/sql/list-taken-down-posters.sql`，在 migration 建立的資料庫執行，斷言四種活動只列出一筆、清單欄位恰為四個且沒有原因、控制字元（換行、歸位、ANSI 與 C1、U+2028、雙向控制各一個代表）換成空白，第二個結果為完成標記與正確筆數，並斷言查詢在唯讀交易執行、執行前後資料相同；沒有符合者時清單為空且筆數為 0。
  - 預期 RED：查詢檔先只放不篩選網址的版本，會多列兩筆。
  - 紀錄（RED／GREEN／重構／mutation）：

    RED（查詢檔先只篩選 `PosterTakenDownAtUtc IS NOT NULL`，不篩選網址），命令 `docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter ListTakenDownPostersScriptTests`。第一次執行 3 項皆以 `42703: column "Name" does not exist` 失敗（活動名稱欄位實為 `Title`，屬查詢檔寫錯，不算 RED），修正欄名後重跑：

    ```
      Failed ProjectC.Infrastructure.Tests.Events.ListTakenDownPostersScriptTests.ListScript_WhenPostersAreInDifferentStates_ListsOnlyTakenDownPostersWithUrlOnOneLine [406 ms]
      Error Message:
       Expected result.Rows to contain a single item, but found {{"524f56bf-bedc-4184-852b-fab7777c1287", "Cleared", "2030-01-02T03:04:05.123456Z", ""}, {"96593cda-0044-4460-be04-632b4b6087f2", "甲 乙 丙 丁 戊 己 庚", "2030-01-02T03:04:05.123456Z", "https://example.com/a b c [31md.png"}, {"c8299563-7859-4b38-9abe-544e2c65676d", "Empty", "2030-01-02T03:04:05.123456Z", ""}}.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    RED 中通過的 2 項（沒有符合者、唯讀 `REPEATABLE READ`）在 RED 版本就成立，改由 mutation m4 證明交易斷言能失敗。

    GREEN（同一命令）：

    ```
    Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    重構：N/A。

    mutation（一次一個改動）：m1 移除清單的網址條件、m2 移除筆數的網址條件、m3 名稱不替換控制字元、m4 交易改為 `READ COMMITTED`。m3 輸出中的控制與雙向字元在此以 `<U+XXXX>` 表示，其餘原樣。

    ```
    mutation: AND e."PosterUrl" IS NOT NULL AND e."PosterUrl" <> '' -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter ListTakenDownPostersScriptTests
      Failed ProjectC.Infrastructure.Tests.Events.ListTakenDownPostersScriptTests.ListScript_WhenPostersAreInDifferentStates_ListsOnlyTakenDownPostersWithUrlOnOneLine [369 ms]
      Error Message:
       Expected result.Rows to contain a single item, but found {{"4c3d01a9-ffe1-49e6-ae18-229f2a298575", "甲 乙 丙 丁 戊 己 庚", "2030-01-02T03:04:05.123456Z", "https://example.com/a b c [31md.png"}, {"9d3f0a04-94de-498a-bf70-35057ee62e26", "Cleared", "2030-01-02T03:04:05.123456Z", ""}, {"e8012859-cbaf-461e-9d32-2b51a4bcde84", "Empty", "2030-01-02T03:04:05.123456Z", ""}}.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: AND c."PosterUrl" IS NOT NULL AND c."PosterUrl" <> '' -> 
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter ListTakenDownPostersScriptTests
      Failed ProjectC.Infrastructure.Tests.Events.ListTakenDownPostersScriptTests.ListScript_WhenPostersAreInDifferentStates_ListsOnlyTakenDownPostersWithUrlOnOneLine [389 ms]
      Error Message:
       Expected result.CompletionRows[0] to be equal to {"#END", "1"}, but {"#END", "3"} differs at index 1.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: ', ' ', 'g') AS "Title", -> ', '\&', 'g') AS "Title",
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter ListTakenDownPostersScriptTests
      Failed ProjectC.Infrastructure.Tests.Events.ListTakenDownPostersScriptTests.ListScript_WhenPostersAreInDifferentStates_ListsOnlyTakenDownPostersWithUrlOnOneLine [392 ms]
      Error Message:
       Expected result.Rows[0] to be equal to {"80fb1da1-2240-46f0-9dfc-ab7bb69cd50a", "甲 乙 丙 丁 戊 己 庚", "2030-01-02T03:04:05.123456Z", "https://example.com/a b c [31md.png"}, but {"80fb1da1-2240-46f0-9dfc-ab7bb69cd50a", "甲
    乙<U+000D>丙<U+001B>丁<U+009B>戊<U+2028>己<U+202E>庚", "2030-01-02T03:04:05.123456Z", "https://example.com/a b c [31md.png"} differs at index 1.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗

    mutation: ISOLATION LEVEL REPEATABLE READ READ ONLY -> ISOLATION LEVEL READ COMMITTED
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter ListTakenDownPostersScriptTests
      Failed ProjectC.Infrastructure.Tests.Events.ListTakenDownPostersScriptTests.ListScript_RunsInReadOnlyRepeatableReadTransaction [266 ms]
      Error Message:
       Expected (command.ExecuteScalarAsync()) to be "repeatable read/on", but found "read committed/off".
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 2.2 腳本與自我測試（EPT-ROLLBACK-002、003），加入 CI
  - 測試：`scripts/tests/list-taken-down-posters.test.sh` 以替代的執行前綴模擬：有資料且有完成標記時印出內容且結束碼 2、只有筆數為 0 的完成標記時 0、指令成功但沒有任何輸出時 1、有資料但缺完成標記或筆數不符時 1、指令失敗時 1 且沒有「沒有已下架的海報」字樣、指令有部分輸出後才失敗時仍為 1、執行前綴不存在時 1；每個失敗案例都斷言輸出含失敗原因（指令失敗時含該指令的錯誤訊息）；並斷言送進去的內容就是查詢檔、psql 帶有遇錯即停與安靜輸出設定（查詢檔由 Npgsql 測試共用，不得含 psql 中介指令，格式只在命令列設定）、輸出印出實際使用的執行前綴。
  - 預期 RED：腳本空殼固定以 0 結束。
  - 紀錄（RED／GREEN／重構／mutation）：

    RED（腳本空殼只有 `exit 0`），命令 `bash scripts/tests/list-taken-down-posters.test.sh`（結束碼 1）：

    ```
    FAIL: 有符合的活動時列出並回 2（預期 2，實際 0）
    FAIL: 有符合的活動時印出網址（預期 2，實際 0）
    FAIL: 印出實際使用的執行前綴（預期 2，實際 0）
    FAIL: 只有筆數 0 的完成標記時回 0（輸出缺少「沒有已下架的海報」）
    FAIL: 指令成功但沒有任何輸出（預期 1，實際 0）
    FAIL: 有資料但缺完成標記（預期 1，實際 0）
    FAIL: 筆數與清單列數不符（預期 1，實際 0）
    FAIL: 指令失敗時顯示該指令的錯誤訊息（預期 1，實際 0）
    FAIL: 指令失敗時回報查詢失敗（預期 1，實際 0）
    FAIL: 輸出部分內容後才失敗（預期 1，實際 0）
    FAIL: 執行前綴不存在（預期 1，實際 0）
    FAIL: 執行前綴沒有放在 -- 之後（預期 1，實際 0）
    FAIL: 送進去的內容與查詢檔不同
    grep: .tmp-list-taken-down-posters/args: No such file or directory
    FAIL: psql 參數缺少 ON_ERROR_STOP=1
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    grep: .tmp-list-taken-down-posters/args: No such file or directory
    FAIL: psql 參數缺少  -q 
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    grep: .tmp-list-taken-down-posters/args: No such file or directory
    FAIL: psql 參數缺少  -X 
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    grep: .tmp-list-taken-down-posters/args: No such file or directory
    FAIL: psql 參數缺少  -A 
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    grep: .tmp-list-taken-down-posters/args: No such file or directory
    FAIL: psql 參數缺少  -t 
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    PASS: 查詢檔不含 psql 中介指令
    FAIL: 預設執行前綴（輸出缺少「執行前綴：docker compose exec -T db」）
    head: cannot open '.tmp-list-taken-down-posters/args' for reading: No such file or directory
    FAIL: 預設指令不符
    cat: .tmp-list-taken-down-posters/args: No such file or directory
    SOME FAILED
    ```

    GREEN（同一命令，結束碼 0）：

    ```
    PASS: 有符合的活動時列出並回 2
    PASS: 有符合的活動時印出網址
    PASS: 印出實際使用的執行前綴
    PASS: 只有筆數 0 的完成標記時回 0
    PASS: 指令成功但沒有任何輸出
    PASS: 有資料但缺完成標記
    PASS: 筆數與清單列數不符
    PASS: 指令失敗時顯示該指令的錯誤訊息
    PASS: 指令失敗時回報查詢失敗
    PASS: 輸出部分內容後才失敗
    PASS: 執行前綴不存在
    PASS: 執行前綴沒有放在 -- 之後
    PASS: 送進去的內容就是查詢檔
    PASS: psql 參數含 ON_ERROR_STOP=1
    PASS: psql 參數含  -q 
    PASS: psql 參數含  -X 
    PASS: psql 參數含  -A 
    PASS: psql 參數含  -t 
    PASS: 查詢檔不含 psql 中介指令
    PASS: 預設執行前綴
    PASS: 預設以 docker compose exec -T db 執行
    ALL PASSED
    ```

    重構：N/A。CI 的 `docs` job 加入這支測試。

    mutation（`bash scripts/verify-test-evidence.sh mutate --file scripts/list-taken-down-posters.sh --from ... --to ... -- bash scripts/tests/list-taken-down-posters.test.sh`，一次一個改動）。這支腳本只認得 dotnet／vitest 的失敗摘要，對 bash 測試一律回「沒有測試失敗摘要」（結束碼 2）；是否失敗以下列各次的 `FAIL` 行判定。以下省略 `PASS` 行。五次跑完後以 `cmp` 與事前備份比對，內容相同。

    ```
    mutation: status" -ne 0 ]; then -> status" -ne 0 ] && false; then
    $ bash scripts/tests/list-taken-down-posters.test.sh
    FAIL: 指令失敗時回報查詢失敗（輸出缺少「查詢失敗」）
    執行前綴：bash .tmp-list-taken-down-posters/fake
    psql: error: connection refused
    錯誤：查詢沒有任何結果：查詢內容可能沒有送進資料庫容器（kubectl exec 需要 -i）。
    FAIL: 輸出部分內容後才失敗（預期 1，實際 2）
    執行前綴：bash .tmp-list-taken-down-posters/fake
    server closed the connection
    活動 Id	名稱	下架時間（UTC）	海報網址
    11111111-1111-1111-1111-111111111111	測試活動	2030-01-02T03:04:05.000000Z	https://example.com/p.png
    共 1 個活動的海報已下架，回滾到不認得海報下架的版本後會重新顯示。
    SOME FAILED
    結果：沒有測試失敗摘要，視為環境或編譯錯誤

    mutation: [ -n "$output" ] || die -> true || die
    $ bash scripts/tests/list-taken-down-posters.test.sh
    FAIL: 指令成功但沒有任何輸出（輸出缺少「查詢沒有任何結果」）
    執行前綴：bash .tmp-list-taken-down-posters/fake
    錯誤：查詢結果缺少完成標記，輸出可能中途截斷。
    SOME FAILED
    結果：沒有測試失敗摘要，視為環境或編譯錯誤

    mutation: =~ $marker ]] || die -> =~ $marker ]] || true || die
    $ bash scripts/tests/list-taken-down-posters.test.sh
    FAIL: 有資料但缺完成標記（輸出缺少「缺少完成標記」）
    執行前綴：bash .tmp-list-taken-down-posters/fake
    scripts/list-taken-down-posters.sh: line 42: BASH_REMATCH[1]: unbound variable
    SOME FAILED
    結果：沒有測試失敗摘要，視為環境或編譯錯誤

    mutation: -eq "$count" ] || die -> -eq "$count" ] || true || die
    $ bash scripts/tests/list-taken-down-posters.test.sh
    FAIL: 筆數與清單列數不符（預期 1，實際 2）
    執行前綴：bash .tmp-list-taken-down-posters/fake
    活動 Id	名稱	下架時間（UTC）	海報網址
    11111111-1111-1111-1111-111111111111	測試活動	2030-01-02T03:04:05.000000Z	https://example.com/p.png
    共 1 個活動的海報已下架，回滾到不認得海報下架的版本後會重新顯示。
    SOME FAILED
    結果：沒有測試失敗摘要，視為環境或編譯錯誤

    mutation:  -v ON_ERROR_STOP=1 -> 
    $ bash scripts/tests/list-taken-down-posters.test.sh
    FAIL: psql 參數缺少 ON_ERROR_STOP=1
    sh
    -c
    exec psql -X -q -A -t -F "$(printf "\t")" -U "$POSTGRES_USER" -d "$POSTGRES_DB"
    SOME FAILED
    結果：沒有測試失敗摘要，視為環境或編譯錯誤

    ```
    審查後補強（strict-reviewer 第 1 輪 PASS 的 warning）：自我測試補上 psql `-F` 定位字元參數的斷言。暫時移除 `scripts/list-taken-down-posters.sh` 的 `-F "$(printf "\t")"` 後執行 `bash scripts/tests/list-taken-down-posters.test.sh`：

    ```
    FAIL: psql 參數缺少 -F "$(printf "\t")"
    sh
    -c
    exec psql -X -q -A -t -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
    SOME FAILED
    ```

    改回後重跑：`PASS: psql 參數含 -F "$(printf "\t")"`、`ALL PASSED`。

- [x] 2.3 以真實 PostgreSQL 執行腳本一次（EPT-ROLLBACK-002、003）
  - TDD：N/A，手動驗證。以暫用的資料庫容器（不使用開發用 db）套用 migration 後，分別驗證有資料、沒有資料、資料表不存在、執行前綴漏了 `-i` 四種結束碼與輸出，完成後刪除暫用容器。
  - 紀錄（命令與輸出原文）：

    以暫用容器 poster-hist-db（本機既有映像 postgres:16-alpine，POSTGRES_USER=histuser、POSTGRES_DB=histdb，密碼隨機且未輸出；未使用開發用 db）。migration 以 `docker compose exec -T api dotnet ef migrations script` 產生 SQL 後用 `psql -v ON_ERROR_STOP=1` 灌入。有資料的情境以 `session_replication_role = replica` 插入一筆已下架活動（名稱含 tab 與換行，略過外鍵）。

    --- 資料表不存在（尚未套用任何 migration）
    $ bash scripts/list-taken-down-posters.sh -- docker exec -i poster-hist-db
    執行前綴：docker exec -i poster-hist-db
    ERROR:  relation "Events" does not exist
    LINE 5: FROM "Events" AS e
                 ^
    錯誤：查詢失敗（執行指令結束碼 3），錯誤訊息見上方。
    結束碼：1

    --- 沒有資料（已套用 migration）
    $ bash scripts/list-taken-down-posters.sh -- docker exec -i poster-hist-db
    執行前綴：docker exec -i poster-hist-db
    沒有已下架的海報。
    結束碼：0

    --- 有資料
    $ bash scripts/list-taken-down-posters.sh -- docker exec -i poster-hist-db
    執行前綴：docker exec -i poster-hist-db
    活動 Id	名稱	下架時間（UTC）	海報網址
    11111111-1111-1111-1111-111111111111	示範 活動 甲	2026-12-28T01:02:03.456789Z	https://example.test/poster-a.png
    共 1 個活動的海報已下架，回滾到不認得海報下架的版本後會重新顯示。
    結束碼：2

    --- 執行前綴漏了 -i
    $ bash scripts/list-taken-down-posters.sh -- docker exec poster-hist-db
    執行前綴：docker exec poster-hist-db
    錯誤：查詢沒有任何結果：查詢內容可能沒有送進資料庫容器（kubectl exec 需要 -i）。
    結束碼：1

    另外確認手冊所述的補登腳本輸出。第一次嘗試時假資料的下架者不是實際會員，兩次都被外鍵擋下（ERROR ... FK_PosterTakedownRecords_Members_OperatorMemberId，結束碼 3），屬測試資料問題；改建暫用容器 poster-hist-db2、插入對應的假會員後重跑。
    $ docker exec -i poster-hist-db2 psql -v ON_ERROR_STOP=1 -U histuser -d histdb < scripts/sql/backfill-poster-takedown-records.sql   （連續執行兩次）
    INSERT 0 1
    結束碼：0
    INSERT 0 0
    結束碼：0
    清除：`docker rm -f -v poster-hist-db`、`docker rm -f -v poster-hist-db2`，之後 `docker ps -a` 內沒有名稱含 poster-hist 的容器。

## 3. 收尾

- [x] 3.1 部署手冊（TDD：N/A，純文件）
  - `docs/todo/2026-11-02-deployment-prerequisites.md`：新增本次升版與回滾說明、歷史紀錄查詢指令、升版時在舊版全部停止且補登完成之前不要下架或恢復、舊版停止後與重新升版後執行補登腳本（指令帶 `-v ON_ERROR_STOP=1`、K8s 帶 `-i`，並註明成功會顯示 `INSERT 0 n`）、不要退回 migration、清空網址前的備份直接從資料庫取、紀錄沒有清理機制；「回滾到不認得海報下架的版本」第 1 步改為執行腳本，處理後重跑到結束碼 0，並逐一列出開發用 compose、正式 compose 與 K8s 的完整指令；註明腳本須在切換到舊版原始碼之前執行，且從執行到舊版部署完成期間停止使用下架功能；附查出下架資訊不完整的 SQL、修復後重跑 migration 的方式（K8s 須先刪除舊的 Job），並提醒資料庫錯誤訊息可能含下架原因。以 `bash scripts/check-doc-paths.sh` 檢查路徑。
  - 紀錄：

    已更新部署手冊（新增「海報下架歷史紀錄的升版與回滾」一節，並改寫「回滾到不認得海報下架的版本」的步驟）。repo 沒有正式環境的 compose 檔，正式 compose 指令以 `<正式 compose 檔>`、`<專案名稱>` 佔位。

    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    結束碼：0
- [x] 3.2 全套測試（六個後端測試專案、`scripts/tests/list-taken-down-posters.test.sh`、`scripts/tests/check-doc-paths.test.sh`），貼各專案摘要行
  - 紀錄：

    六個後端測試專案依序執行（`docker compose exec -T api dotnet test tests/ProjectC.<專案>.Tests`），各自結束碼 0，摘要行：

    Passed!  - Failed:     0, Passed:   199, Skipped:     0, Total:   199, Duration: 132 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   806, Skipped:     0, Total:   806, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 746 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 8 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   372, Skipped:     0, Total:   372, Duration: 1 m 26 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1067, Skipped:     0, Total:  1067, Duration: 4 m 46 s - ProjectC.WebApi.Tests.dll (net10.0)

    $ bash scripts/tests/list-taken-down-posters.test.sh   # 結束碼 0
    PASS: 有符合的活動時列出並回 2
    PASS: 有符合的活動時印出網址
    PASS: 印出實際使用的執行前綴
    PASS: 只有筆數 0 的完成標記時回 0
    PASS: 指令成功但沒有任何輸出
    PASS: 有資料但缺完成標記
    PASS: 筆數與清單列數不符
    PASS: 指令失敗時顯示該指令的錯誤訊息
    PASS: 指令失敗時回報查詢失敗
    PASS: 輸出部分內容後才失敗
    PASS: 執行前綴不存在
    PASS: 執行前綴沒有放在 -- 之後
    PASS: 送進去的內容就是查詢檔
    PASS: psql 參數含 ON_ERROR_STOP=1
    PASS: psql 參數含  -q 
    PASS: psql 參數含  -X 
    PASS: psql 參數含  -A 
    PASS: psql 參數含  -t 
    PASS: 查詢檔不含 psql 中介指令
    PASS: 預設執行前綴
    PASS: 預設以 docker compose exec -T db 執行
    ALL PASSED

    $ bash scripts/tests/check-doc-paths.test.sh   # 結束碼 0
    PASS: 引用存在的文件
    PASS: 引用存在的資料夾
    PASS: 引用不存在的文件
    PASS: 引用不存在的資料夾
    PASS: 沒有任何 docs 引用
    ALL PASSED

    本次沒有前端變更，未跑前端測試。
- [x] 3.3 hardener 最終檢查（參數驗證、存在性、狀態、`CancellationToken`、並發、例外邊界、日誌遮蔽）
  - 紀錄：

    範圍：TakeDownPosterHandler、RestorePosterHandler、PosterTakedownRecordRepository，以及 `scripts/list-taken-down-posters.sh`（處理外部指令與輸出）。
    套用前必答：
    - 輸入驗證位置：下架原因由 TakeDownPosterRequestValidator（Handler 入口，失敗時不開交易）；活動 Id 由路由限制為 GUID；恢復沒有請求本文。沒有拼接 SQL 或 shell 指令（兩個查詢檔為固定文字，執行前綴以陣列傳遞）。
    - 權限檢查位置：PosterAdminController 的 `AdminOnly`，本次未改；操作者 Id 取自 Token。
    - N+1：無；每次操作鎖一列活動、寫一筆紀錄。
    - 悲觀鎖：需要。沿用 `GetForUpdateAsync` 鎖活動列，避免同一活動的並行下架／恢復都通過狀態檢查而寫出重複紀錄。
    檢查結果：參數驗證、活動不存在（404）、狀態不合法（409）、CancellationToken 傳遞（提交後的快取移除刻意用 None）、並發、例外邊界（紀錄寫入失敗時整個交易回復、例外往外拋）、日誌（只記活動與操作者 Id，不記原因）皆已有實作與測試。未發現缺漏，沒有修改程式碼，RED／GREEN 為 N/A。

## 4. 審查紀錄

- 第 1 輪（工作樹，基準 e26cced）：strict-reviewer PASS、對抗式審查 PASS，都沒有 blocking。
- 依 warning 的補強（沒有改動正式程式碼）：
  - `scripts/tests/list-taken-down-posters.test.sh` 補上 `-F` 參數的斷言（證據在 2.2）。
  - 部署手冊補上：補登腳本不要同時執行兩份、清單腳本需要 bash 4 以上、原始碼已沒有腳本時的取得方式。
  - `TakeDownRestoreAndTakeDownAgain_ByDifferentAdmins_KeepsThreeRecords` 第三步改由甲下架，與 EPT-HISTORY-001 一致；`Restore_WhenSucceeds_AddsOneRecordWithProviderTimeBeforeCommit` 的 AC 編號註解改為 EPT-HISTORY-001。
  - `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterAdminEndpointTests"`：`Passed!  - Failed:     0, Passed:    17, Skipped:     0, Total:    17, Duration: 51 s - ProjectC.WebApi.Tests.dll (net10.0)`
- 未處理的 warning：migration 測試停在前一支 migration、卻用目前的 EF model 寫入資料，之後 `Events`／`Members` 加欄位時需改寫（類別註解已說明）。
