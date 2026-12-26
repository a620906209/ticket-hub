每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別造成的編譯失敗不算 RED：先建立可編譯的空殼（例如回傳預設值），再取得斷言失敗。

## 1. 後端

- [x] 1.1 `Event` 的下架與恢復（EPT-TAKEDOWN-001～005）
  - 測試：`EventTests` 斷言三個欄位、`IsPosterTakenDown`、`PublicPosterUrl` 與 `PosterUrl`；重複下架、未下架卻恢復、沒有海報（null 與空字串）丟 `InvalidOperationException` 且紀錄不變；時間非 UTC、操作者為空、原因空白丟 `ArgumentException`。
  - 預期 RED：下架後 `PublicPosterUrl` 仍為原網址。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（空殼階段：屬性已宣告、`PublicPosterUrl => PosterUrl`、兩個方法為空，尚無任何行為）：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests`。下列省略堆疊與建置警告。`RestorePoster_WhenTakenDown_ClearsRecordsAndExposesOriginalUrl` 在空殼下通過（什麼都沒改所以欄位本來就是 null），不列為 RED 證據。

    ```
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenReasonIsBlank_ThrowsArgumentException(reason: "") [25 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenReasonIsBlank_ThrowsArgumentException(reason: "   ") [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenReasonIsBlank_ThrowsArgumentException(reason: null) [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenEventHasNoPoster_ThrowsAndRecordsNothing(posterUrl: null) [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenEventHasNoPoster_ThrowsAndRecordsNothing(posterUrl: "") [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenPosterExists_RecordsTakedownAndHidesPublicUrl [4 ms]
      Error Message:
       Expected @event.PublicPosterUrl to be <null>, but found "https://example.com/poster.png".
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenTimeIsNotUtc_ThrowsArgumentException(kind: Unspecified) [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenTimeIsNotUtc_ThrowsArgumentException(kind: Local) [3 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.RestorePoster_WhenNotTakenDown_Throws [3 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenAlreadyTakenDown_ThrowsAndKeepsOriginalRecord [4 ms]
      Error Message:
       Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenOperatorIsEmpty_ThrowsArgumentException [4 ms]
      Error Message:
       Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed!  - Failed:    11, Passed:    50, Skipped:     0, Total:    61, Duration: 159 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```

    GREEN：同一命令與整個 Domain 測試專案。

    ```
    Passed!  - Failed:     0, Passed:    61, Skipped:     0, Total:    61, Duration: 91 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   175, Skipped:     0, Total:   175, Duration: 86 ms - ProjectC.Domain.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證（`mutate`；還原後 `touch` 再重跑）。下列省略堆疊、建置訊息。

    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/Event.cs --from 'public string? PublicPosterUrl => IsPosterTakenDown ? null : PosterUrl;' --to 'public string? PublicPosterUrl => PosterUrl;' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter EventTests
      Failed ProjectC.Domain.Tests.Events.EventTests.TakeDownPoster_WhenPosterExists_RecordsTakedownAndHidesPublicUrl [28 ms]
      Error Message:
       Expected @event.PublicPosterUrl to be <null>, but found "https://example.com/poster.png".
    Failed!  - Failed:     1, Passed:    60, Skipped:     0, Total:    61, Duration: 116 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原後重跑：`Passed!  - Failed:     0, Passed:    61, Skipped:     0, Total:    61, Duration: 142 ms - ProjectC.Domain.Tests.dll (net10.0)`
- [x] 1.2 EF 對映、migration 與分頁查詢（EPT-LIST-001、003）
  - 測試：`ProjectC.Infrastructure.Tests`（Testcontainers）斷言下架與恢復後重新讀回的欄位；`GetPageWithPosterAsync` 的範圍、總數與排序。Migration 以容器內 `dotnet ef migrations add` 產生，確認只新增三個可為 null 的欄位、外鍵與其索引，且沒有待產生的模型變更。
  - 預期 RED：查詢空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    Migration：`docker compose exec -T api dotnet ef migrations add AddEventPosterTakedown --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` 產生 `20261226171028_AddEventPosterTakedown.cs`，`Up` 只有三個 `AddColumn`（`PosterTakedownReason` `character varying(500)`、`PosterTakenDownAtUtc`、`PosterTakenDownByMemberId`，皆 `nullable: true`）、`CreateIndex IX_Events_PosterTakenDownByMemberId`、`AddForeignKey FK_Events_Members_PosterTakenDownByMemberId`（`Restrict`）。之後 `dotnet ef migrations has-pending-model-changes`（參數同上）輸出 `No changes have been made to the model since the last migration.`。開發資料庫以 `dotnet ef database update` 套用：`Applying migration '20261226171028_AddEventPosterTakedown'.`／`Done.`。

    RED（`GetPageWithPosterAsync` 為回傳空頁的空殼；欄位對映與 migration 已就位）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter EventPosterTakedownRepositoryTests`。下列省略堆疊、建置警告與容器日誌。兩個欄位持久化／外鍵測試在此時已通過（對映先於查詢完成），其失敗能力由下方 `mutate` 驗證。

    ```
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.GetPageWithPosterAsync_WhenPostersAreNullOrEmpty_ReturnsOnlyEventsWithPosterAcrossOrganizers [460 ms]
      Error Message:
       Expected page.TotalCount to be 2, but found 0 (difference of -2).
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.GetPageWithPosterAsync_WhenPagedThrough_ReturnsEachEventOnceInCreatedAtThenIdOrderWithNullLast [15 ms]
      Error Message:
       Expected page.TotalCount to be 5, but found 0 (difference of -5).
    Failed!  - Failed:     2, Passed:     2, Skipped:     0, Total:     4, Duration: 11 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    GREEN／重構：兩個分頁查詢抽出共用的 `ToPageAsync`（排序與總數只寫一次）。`--filter "EventPosterTakedownRepositoryTests|FullyQualifiedName~EventRepositoryPagingTests"`：

    ```
    Passed!  - Failed:     0, Passed:    10, Skipped:     0, Total:    10, Duration: 11 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```

    還原驗證（`mutate`，一次一個，還原後 `touch`）。下列省略堆疊與建置訊息；測試命令皆為 `docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter EventPosterTakedownRepositoryTests`。

    `--from 'e.PosterUrl != null && e.PosterUrl != ""' --to 'e.PosterUrl != null'`：

    ```
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.GetPageWithPosterAsync_WhenPostersAreNullOrEmpty_ReturnsOnlyEventsWithPosterAcrossOrganizers [618 ms]
      Error Message:
       Expected page.TotalCount to be 2, but found 3.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    `--from 'public void Update(Event @event) => _dbContext.Events.Update(@event);' --to 'public void Update(Event @event) => _ = @event;'`：

    ```
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.TakeDownAndRestorePoster_WhenSaved_PersistsFieldsAndKeepsOriginalUrl [59 ms]
      Error Message:
       Expected takenDown.PosterTakenDownAtUtc to be <2030-01-02>, but found <null>.
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.TakeDownPoster_WhenOperatorIsNotAMember_ViolatesForeignKey [39 ms]
      Error Message:
       Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     2, Passed:     2, Skipped:     0, Total:     4, Duration: 11 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    `--from '.ThenBy(e => e.Id)' --to '.ThenByDescending(e => e.Id)'`：

    ```
      Failed ProjectC.Infrastructure.Tests.Events.EventPosterTakedownRepositoryTests.GetPageWithPosterAsync_WhenPagedThrough_ReturnsEachEventOnceInCreatedAtThenIdOrderWithNullLast [67 ms]
      Error Message:
       Expected collected to be equal to {{00000000-0000-0000-0000-000000000005}, {00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000004}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}}, but {{00000000-0000-0000-0000-000000000005}, {00000000-0000-0000-0000-000000000004}, {00000000-0000-0000-0000-000000000003}, {00000000-0000-0000-0000-000000000002}, {00000000-0000-0000-0000-000000000001}} differs at index 1.
    Failed!  - Failed:     1, Passed:     3, Skipped:     0, Total:     4, Duration: 11 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    另試過把 `PosterTakedownReason` 的對映改為 `builder.Ignore`：四個測試全部因 `PendingModelChangesWarning`（模型與 migration 不一致）失敗，失敗原因不是目標行為，不列為證據。

    全部還原後重跑：`Passed!  - Failed:     0, Passed:     4, Skipped:     0, Total:     4, Duration: 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)`，`git stash list` 無輸出。
- [x] 1.3 下架與恢復 Handler（EPT-TAKEDOWN-001～008、012；QC-EVT-INV-005、006；QC-INV-CANCEL-007）
  - 測試：`ProjectC.Application.Tests` 斷言回傳結果、儲存內容、清除的 key 與次數；各拒絕情境不提交也不清除；下架與恢復各以呼叫順序紀錄斷言 `RemoveAsync` 被呼叫時提交已完成；提交後取消仍清除並回成功；日誌含活動 Id 與操作者 Id、不含原因。
  - 預期 RED：Handler 空殼沒有更新活動，也沒有清除快取。`mutate`：把清除移到提交之前，應使順序斷言失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests`（Handler 為空殼、驗證器無規則；省略堆疊、建置警告）
    ```
      Failed ...PosterTakedownHandlerTests.Restore_WhenTakenDown_ClearsRecordAndRemovesEventListCacheOnce
       Expected _events.UpdatedEvents to contain a single item, but the collection is empty.
      Failed ...TakeDown_WhenAlreadyTakenDown_ReturnsConflictAndKeepsOriginalRecord
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...Restore_RemovesCacheOnlyAfterCommit
       Expected calls to be equal to {"commit", "remove"}, but found empty collection.
      Failed ...TakeDown_WhenReasonIsInvalid_ReturnsValidationErrorOnReasonWithoutTransaction(reason: "   ")
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDown_WhenReasonIsInvalid_ReturnsValidationErrorOnReasonWithoutTransaction(reason: "")
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDown_WhenReasonIsInvalid_ReturnsValidationErrorOnReasonWithoutTransaction(reason: "原因\0")
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDown_WhenReasonIsInvalid_ReturnsValidationErrorOnReasonWithoutTransaction(reason: null)
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDown_WhenTrimmedReasonHas500Characters_Succeeds
       Expected @event.PosterTakedownReason to be "aaaa…（500 個 a，原文省略）", but found <null>.
      Failed ...TakeDown_RemovesCacheOnlyAfterCommit
       Expected calls to be equal to {"commit", "remove"}, but found empty collection.
      Failed ...Restore_WhenNotTakenDown_ReturnsConflict
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDownAndRestore_WhenSucceed_LogEventAndOperatorIdsWithoutReason
       Expected var entry = entries to contain a single item, but the collection is empty.
      Failed ...TakeDown_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds
       Expected _queryCache.RemoveCalls to be equal to {"query-cache:events:list:v4"}, but found empty collection.
      Failed ...TakeDown_WhenEventHasNoPoster_ReturnsConflict(posterUrl: null)
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDown_WhenEventHasNoPoster_ReturnsConflict(posterUrl: "")
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...TakeDownAndRestore_WhenEventDoesNotExist_ReturnNotFound
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ...Restore_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds
       Expected _queryCache.RemoveCalls to be equal to {"query-cache:events:list:v4"}, but found empty collection.
      Failed ...TakeDown_WhenPosterExists_SavesTrimmedReasonAndRemovesEventListCacheOnce
       Expected _events.UpdatedEvents to contain a single item, but the collection is empty.
      Failed ...TakeDown_WhenTrimmedReasonHas501Characters_ReturnsValidationError
       System.NullReferenceException : Object reference not set to an instance of an object.
    Failed!  - Failed:    18, Passed:     0, Skipped:     0, Total:    18, Duration: 133 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    （NullReferenceException 是空殼回傳成功、`result.Error` 為 null 時測試讀取 `Error.Type` 造成，屬行為不符。）
    - GREEN：同一命令 `Passed!  - Failed:     0, Passed:    18, Skipped:     0, Total:    18, Duration: 87 ms - ProjectC.Application.Tests.dll (net10.0)`；整個專案 `Passed!  - Failed:     0, Passed:   733, Skipped:     0, Total:   733, Duration: 1 s`。
    - 還原驗證（mutate：TakeDownPosterHandler 在提交前多清除一次快取；主 session 以完整命令重跑，結束碼 0，省略建置警告與堆疊）
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/TakeDownPoster/TakeDownPosterHandler.cs --from 'await transaction.CommitAsync(cancellationToken);' --to 'await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None); await transaction.CommitAsync(cancellationToken);' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_RemovesCacheOnlyAfterCommit [24 ms]
      Error Message:
       Expected calls to be equal to {"commit", "remove"}, but {"remove", "commit", "remove"} contains 1 item(s) too many.
    --- End of stack trace from previous location ---
    [xUnit.net 00:00:00.32]     ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds [FAIL]
    [xUnit.net 00:00:00.32]     ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenPosterExists_SavesTrimmedReasonAndRemovesEventListCacheOnce [FAIL]
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds [4 ms]
      Error Message:
       Expected _queryCache.RemoveCalls to be equal to {"query-cache:events:list:v4"}, but {"query-cache:events:list:v4", "query-cache:events:list:v4"} contains 1 item(s) too many.
    --- End of stack trace from previous location ---
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.TakeDown_WhenPosterExists_SavesTrimmedReasonAndRemovesEventListCacheOnce [4 ms]
      Error Message:
       Expected _queryCache.RemoveCalls to be equal to {
        "query-cache:events:list:v4"
    }, but {
        "query-cache:events:list:v4",
        "query-cache:events:list:v4"
    } contains 1 item(s) too many.
    --- End of stack trace from previous location ---
    Failed!  - Failed:     3, Passed:    15, Skipped:     0, Total:    18, Duration: 110 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 還原驗證（mutate：RestorePosterHandler 在提交前多清除一次快取；主 session 以完整命令重跑，結束碼 0，省略建置警告與堆疊）
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/RestorePoster/RestorePosterHandler.cs --from 'await transaction.CommitAsync(cancellationToken);' --to 'await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None); await transaction.CommitAsync(cancellationToken);' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter PosterTakedownHandlerTests
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenTakenDown_ClearsRecordAndRemovesEventListCacheOnce [48 ms]
      Error Message:
       Expected _queryCache.RemoveCalls to be equal to {"query-cache:events:list:v4"}, but {"query-cache:events:list:v4", "query-cache:events:list:v4"} contains 1 item(s) too many.
    --- End of stack trace from previous location ---
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_RemovesCacheOnlyAfterCommit [4 ms]
      Error Message:
       Expected calls to be equal to {"commit", "remove"}, but {"remove", "commit", "remove"} contains 1 item(s) too many.
    --- End of stack trace from previous location ---
    [xUnit.net 00:00:00.32]     ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds [FAIL]
      Failed ProjectC.Application.Tests.Posters.PosterTakedownHandlerTests.Restore_WhenRequestIsCancelledAfterCommit_StillRemovesCacheAndSucceeds [3 ms]
      Error Message:
       Expected _queryCache.RemoveCalls to be equal to {"query-cache:events:list:v4"}, but {"query-cache:events:list:v4", "query-cache:events:list:v4"} contains 1 item(s) too many.
    --- End of stack trace from previous location ---
    Failed!  - Failed:     3, Passed:    15, Skipped:     0, Total:    18, Duration: 115 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 重構：N/A。
- [x] 1.4 列表 Handler（EPT-LIST-002、004）
  - 測試：`ProjectC.Application.Tests` 斷言名稱對應、未下架時後三欄為 null、分頁參數錯誤、每種名稱只批次查詢一次。
  - 預期 RED：Handler 空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter GetPostersHandlerTests`（Handler 為回傳空頁的空殼；省略堆疊、建置警告）
    ```
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenEventsHaveDifferentStates_MapsNamesAndTakedownRecord [130 ms]
      Error Message:
       Expected result.Value!.TotalCount to be 2, but found 0 (difference of -2).
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenPaginationIsOutOfRange_ReturnsValidationErrorWithoutQuerying(page: 1, pageSize: 101, field: "PageSize") [5 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenPaginationIsOutOfRange_ReturnsValidationErrorWithoutQuerying(page: 0, pageSize: 20, field: "Page") [3 ms]
      Error Message:
       System.NullReferenceException : Object reference not set to an instance of an object.
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenSeveralOrganizersAndOperators_QueriesEachNameTypeOnce [18 ms]
      Error Message:
       Expected result.Value!.Items.Select(item => (item.OrganizerName, item.TakenDownByDisplayName)) to be equal to {
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenSecondPageRequested_ReturnsThatPageWithTotalCount [6 ms]
      Error Message:
       Expected result.Value!.Items to contain a single item, but the collection is empty.
    Failed!  - Failed:     5, Passed:     0, Skipped:     0, Total:     5, Duration: 170 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - GREEN：同一命令
    ```
    Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5, Duration: 244 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - 還原驗證（mutate：逐筆再查一次操作者名稱；省略堆疊與建置警告）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/GetPosters/GetPostersHandler.cs --from 'var operatorNames = await GetOperatorNamesAsync(eventPage.Items, cancellationToken);' --to 'var operatorNames = await GetOperatorNamesAsync(eventPage.Items, cancellationToken); foreach (var posterEvent in eventPage.Items) { await GetOperatorNamesAsync([posterEvent], cancellationToken); }' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter GetPostersHandlerTests
      Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenSeveralOrganizersAndOperators_QueriesEachNameTypeOnce [48 ms]
       Expected _dbContext.MembersAccessCount to be 1, but found 4.
    Failed!  - Failed:     1, Passed:     4, Skipped:     0, Total:     5, Duration: 260 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 重構：N/A。
- [x] 1.5 `PostersController` 與公開查詢（EPT-TAKEDOWN-001～011、013；EPT-PUBLIC-001～003；EPT-LIST-001、004、005；QC-EVT-VER-002、003；QC-FAIL-002）
  - 測試：`ProjectC.WebApi.Tests` 以 HTTP 與真實資料庫驗證狀態碼、`title`、`errors`、權限（未登入、一般會員、已切換至該 Organizer 者，三個端點各驗證）；下架前先查詢一次使快取存在，下架後兩個公開端點的 `posterUrl` 為 null、恢復後為原網址；下架後下單成功；主辦方列表仍為原網址。查詢次數（EPT-LIST-005）以 `TestSupport/QueryCountingInterceptor.cs` 比較 1 筆與 3 筆時的命令數。
  - 快取故障（QC-FAIL-002）：擴充 `QueryCachingFailOpenTests`，Redis 無法連線時下架與恢復皆回 `204`、資料庫狀態正確，且有 Warning 日誌。
  - 舊版 key（QC-EVT-VER-002、003）：擴充 `QueryCachingComponentTests`，預置 v1～v3 key 後下架與恢復，斷言 v4 被清除、其餘內容不變；未預置時整個過程始終不存在。
  - 同時下架（009）：測試先以獨立交易對該活動列取得 `FOR UPDATE`，再送出兩個請求，輪詢 `pg_stat_activity` 確認兩者都在等待鎖後才釋放，斷言一個 `204`、一個 `409`，紀錄的原因屬於成功者；等不到兩者都在等待即判定測試失敗；輪詢只計目前資料庫中鎖定 `Events` 的查詢，且須在 API 命令逾時前釋放。013 以同樣方式讓下架與開啟熱門搶購同時等待。
  - 預期 RED：端點回 `404`；公開查詢仍回原網址。`mutate`：`GetEventsHandler` 改回 `PosterUrl`、`GetForUpdateAsync` 改為 `GetByIdAsync`，各自應使對應測試失敗。
  - 同步更新 `ServiceRegistrationSnapshot.baseline.txt` 與 `docs/api-conventions.md` 的分頁「已套用」清單。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterAdminEndpointTests|FullyQualifiedName~TakeDownAndRestorePoster"`（尚無 Controller 與 DI 註冊；省略建置警告、日誌與堆疊）
    ```
      Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.TakeDownAndRestorePoster_RemoveOnlyV4Key(preloadOlderKeys: True) [8 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.PosterEndpoints_WhenCallerIsNotAdmin_RejectWithoutChanges [8 s]
      Error Message:
       System.Net.Http.HttpRequestException : Response status code does not indicate success: 404 (Not Found).
      Failed ProjectC.WebApi.Tests.Events.QueryCachingFailOpenTests.TakeDownAndRestorePoster_WhenRedisUnreachable_StillSucceedAndLogWarning [11 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.TakeDownAndRestorePoster_RemoveOnlyV4Key(preloadOlderKeys: False) [4 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownAndRestore_WhenStateOrEventDoesNotAllow_ReturnConflictOrNotFoundWithoutChanges [4 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenReasonBreaksRules_ReturnsValidationOnReasonAndAccepts500Characters [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.GetPosters_WhenRowCountGrows_IssuesSameNumberOfQueries [2 s]
      Error Message:
       System.Net.Http.HttpRequestException : Response status code does not indicate success: 404 (Not Found).
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.GetPosters_WhenEventsBelongToSeveralOrganizers_ListsOnlyThoseWithPosterWithTakedownRecord [2 s]
      Error Message:
       Expected (TakeDownAsync(admin, takenDownEventId)).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.PlaceOrder_WhenPosterIsTakenDown_StillSucceeds [2 s]
      Error Message:
       Expected (TakeDownAsync(admin, eventId)).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownAndEnableQueueMode_WhenTheyArriveTogether_BothTakeEffect [17 s]
      Error Message:
       Expected waitingCount to be 2 because 兩個請求都必須在等活動列的鎖, but found 1.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.GetPosters_WhenPaginationIsOutOfRange_ReturnsValidationOnThatField(query: "pageSize=101", field: "pageSize") [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.GetPosters_WhenPaginationIsOutOfRange_ReturnsValidationOnThatField(query: "page=0", field: "page") [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownThenRestore_WhenEventListIsCached_PublicQueriesHideThenShowPosterAndOrganizerKeepsIt [2 s]
      Error Message:
       Expected (TakeDownAsync(admin, eventId, new { reason = "  圖片侵權  "})).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.NotFound {value: 404}.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenTwoRequestsArriveTogether_ExactlyOneSucceeds [17 s]
      Error Message:
       Expected waitingCount to be 2 because 兩個請求都必須在等活動列的鎖, but found 0 (difference of -2).
    Failed!  - Failed:    14, Passed:     0, Skipped:     0, Total:    14, Duration: 1 m 6 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - RED（公開查詢仍回原網址：已加 Controller 與 DI 註冊，`GetEventsHandler` 尚未修改）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~TakeDownThenRestore"`（省略堆疊與比對器設定說明）
    ```
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownThenRestore_WhenEventListIsCached_PublicQueriesHideThenShowPosterAndOrganizerKeepsIt [6 s]
      Error Message:
       Expected ReadFields(ReadPublicListItemAsync(anonymous, eventId))[posterUrl] to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      ""https://example.com/poster.png""
      "null"
       ↑ (expected)
    Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 6 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterAdminEndpointTests|FullyQualifiedName~TakeDownAndRestorePoster|FullyQualifiedName~ServiceRegistrationSnapshot|FullyQualifiedName~ApiConvention"`
    ```
    Passed!  - Failed:     0, Passed:    18, Skipped:     0, Total:    18, Duration: 41 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 重構：N/A。
    - 還原驗證（mutate：`GetEventsHandler` 的 `e.PublicPosterUrl` 改回 `e.PosterUrl`；省略堆疊與比對器設定說明）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from 'e.PublicPosterUrl,' --to 'e.PosterUrl,' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterAdminEndpointTests"
mutation: e.PublicPosterUrl, -> e.PosterUrl,
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownThenRestore_WhenEventListIsCached_PublicQueriesHideThenShowPosterAndOrganizerKeepsIt [2 s]
      Error Message:
       Expected ReadFields(ReadPublicListItemAsync(anonymous, eventId))[posterUrl] to be a match with the expectation, but it differs at index 0:
       ↓ (actual)
      ""https://example.com/poster.png""
      "null"
       ↑ (expected)
    Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 34 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 審查後補強（013 與恢復的列鎖）：原 013 測試沒有固定取得鎖的順序，拿掉列鎖仍可能通過，恢復則沒有並行測試。改為依序送出並逐一確認在等鎖，013 兩種順序各一例，並新增 `RestoreAndEnableQueueMode_WhenRestoreWaitsBehindQueueMode_BothTakeEffect`。正式程式碼未改，因此沒有 RED，以下列 mutate 證明測試能抓到缺少列鎖。
    ```
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
    Passed!  - Failed:     0, Passed:    13, Skipped:     0, Total:    13, Duration: 41 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 還原驗證（mutate：`TakeDownPosterHandler` 不鎖列；省略堆疊與建置警告）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/TakeDownPoster/TakeDownPosterHandler.cs --from '_eventRepository.GetForUpdateAsync(eventId' --to '_eventRepository.GetByIdAsync(eventId' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDownAndEnableQueueMode_WhenTheyArriveTogether_BothTakeEffect(isQueueModeFirst: True) [3 s]
       Expected stored.IsQueueModeEnabled to be True, but found False.
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.TakeDown_WhenTwoRequestsArriveTogether_ExactlyOneSucceeds [4 s]
       Expected responses.Select(r => r.StatusCode)[1] to equal HttpStatusCode.Conflict {value: 409} by value, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     2, Passed:    11, Skipped:     0, Total:    13, Duration: 42 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 還原驗證（mutate：`RestorePosterHandler` 不鎖列；省略堆疊與建置警告）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/RestorePoster/RestorePosterHandler.cs --from '_eventRepository.GetForUpdateAsync(eventId' --to '_eventRepository.GetByIdAsync(eventId' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PosterAdminEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.RestoreAndEnableQueueMode_WhenRestoreWaitsBehindQueueMode_BothTakeEffect [3 s]
       Expected stored.IsQueueModeEnabled to be True, but found False.
    Failed!  - Failed:     1, Passed:    12, Skipped:     0, Total:    13, Duration: 43 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

## 2. 前端

- [x] 2.1 API 模組與型別
  - 重新啟動 `api` 後執行 `docker compose exec -T web npm run generate:api-types`；新增 `web/src/api/posters.ts` 與測試（方法、路徑、本文、分頁參數）。
  - 預期 RED：空殼沒有送出請求。
  - 紀錄（RED／GREEN／重構）：

    - 型別：`docker compose restart api` 後執行 `docker compose exec -T web npm run generate:api-types`，輸出含 `http://api:8080/openapi/v1.json → src/types/api.generated.ts`，新增三條 `/api/admin/posters` 路徑與 `TakeDownPosterRequest`。回應型別依專案慣例手寫在 `web/src/types/apiResponses.ts`（`AdminPoster`）。
    - RED：`docker compose exec -T web npx vitest run src/api/posters.test.ts`（空殼函式不送請求；省略 diff 與程式碼框）
    ```
    FAIL  src/api/posters.test.ts > posters api（event-poster-takedown） > 查詢帶分頁參數
      AssertionError: expected [] to deeply equal [ { …(3) } ]
    FAIL  src/api/posters.test.ts > posters api（event-poster-takedown） > 下架以 PATCH 送出原因
      AssertionError: expected [] to deeply equal [ { …(3) } ]
    FAIL  src/api/posters.test.ts > posters api（event-poster-takedown） > 恢復以 PATCH 送出且不帶 body
      AssertionError: expected [] to deeply equal [ { …(3) } ]
     Test Files  1 failed (1)
          Tests  3 failed (3)
    ```
    - GREEN：同一命令
    ```
     Test Files  1 passed (1)
          Tests  3 passed (3)
    ```
    - 重構：N/A。
- [x] 2.2 路由與守衛（AWU-GUARD-001、004、005；BS-005、BS-014）
  - 測試：`router/index.test.ts`、`router/lazyRoutes.test.ts` 更新為 20 個延遲載入元件與 21 筆對照。
  - 預期 RED：`/platform/posters` 被導向首頁（未知網址）。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED：`docker compose exec -T web npx vitest run src/router/index.test.ts src/router/lazyRoutes.test.ts`（已建 `PosterManagementPage.vue` 空殼，尚未加路由；省略 diff 與程式碼框；連續的 FAIL 行共用下方一則訊息）。AWU-GUARD-004 的海報頁兩個案例在加路由前本來就通過（未知網址導向首頁），由下方還原驗證證明它們能失敗。
    ```
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-005] Admin 登入後不需切換 Organizer 即可進入海報管理頁面
      AssertionError: expected 'events' to be 'platform-posters' // Object.is equality
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟平台管理海報頁導向登入頁
      AssertionError: expected 'events' to be 'login' // Object.is equality
    FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-005] 18 個頁面、AdminLayout 與 PlatformLayout 為延遲載入，且都能載入成 Vue 元件
      AssertionError: expected [ { …(14) }, { …(14) }, …(17) ] to have a length of 20 but got 19
    FAIL  src/router/lazyRoutes.test.ts > router 延遲載入與路由設定 > [BS-014] path、name、meta、redirect 與巢狀結構和元件對應不變
      AssertionError: expected [ { path: '/', …(4) }, …(3) ] to strictly equal [ { path: '/', …(4) }, …(3) ]
     Test Files  2 failed (2)
          Tests  4 failed | 38 passed (42)
    ```
    - GREEN：同一命令
    ```
     Test Files  2 passed (2)
          Tests  42 passed (42)
    ```
    - 重構：N/A。
    - 還原驗證（mutate：拿掉新路由的 `requiresAdmin`）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/router/index.ts --from "PosterManagementPage.vue'), meta: { requiresAdmin: true }" --to "PosterManagementPage.vue')" -- docker compose exec -T web npx vitest run src/router/index.test.ts
    mutation: PosterManagementPage.vue'), meta: { requiresAdmin: true } -> PosterManagementPage.vue')
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-004] 一般會員開啟 /platform/posters（OrganizerId=undefined）導向買家端首頁
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-004] 一般會員開啟 /platform/posters（OrganizerId=org-1）導向買家端首頁
      AssertionError: expected 'platform-posters' to be 'events' // Object.is equality
    FAIL  src/router/index.test.ts > router guard > [AWU-GUARD-001] 未登入直接開啟平台管理海報頁導向登入頁
      AssertionError: expected 'platform-posters' to be 'login' // Object.is equality
     Test Files  1 failed (1)
          Tests  3 failed | 37 passed (40)
    結果：測試如預期失敗
    ```
- [x] 2.3 平台管理導覽列（AWU-PLATFORM-NAV-001、002；AWU-AREA-SWITCH-001～005、007 維持通過）
  - 測試：`PlatformLayout.test.ts` 斷言兩個項目的順序與路徑、`aria-current` 恰一項且隨路由改變、元素順序為選單、登出、切換鈕。版面分列在 3.2 量測。
  - 預期 RED：只有一個項目、沒有 `aria-current`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED：`docker compose exec -T web npx vitest run src/layouts/PlatformLayout.test.ts`（省略 diff 與程式碼框）
    ```
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 導覽列有區域切換選單（平台管理）、依序主辦方審核、海報管理兩個選單項目與登出
      AssertionError: expected [ '主辦方審核' ] to deeply equal [ '主辦方審核', '海報管理' ]
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-001] 第 1 個選單項目前往 /platform/posters
      TypeError: Cannot read properties of undefined (reading 'trigger')
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002] aria-current="page" 恰一項，且隨目前頁面由主辦方審核變為海報管理
      AssertionError: expected [] to deeply equal [ '主辦方審核' ]
     Test Files  1 failed (1)
          Tests  3 failed | 5 passed (8)
    ```
    - GREEN：同一命令（含 AWU-AREA-SWITCH-003、007）
    ```
     Test Files  1 passed (1)
          Tests  8 passed (8)
    ```
    - 重構：N/A。
    - 還原驗證（mutate：拿掉 `aria-current` 綁定）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/layouts/PlatformLayout.vue --from ":aria-current=\"item.index === route.path ? 'page' : undefined\"" --to "" -- docker compose exec -T web npx vitest run src/layouts/PlatformLayout.test.ts
    mutation: :aria-current="item.index === route.path ? 'page' : undefined" -> 
    FAIL  src/layouts/PlatformLayout.test.ts > PlatformLayout 平台管理版面 > [AWU-PLATFORM-NAV-002] aria-current="page" 恰一項，且隨目前頁面由主辦方審核變為海報管理
      AssertionError: expected [] to deeply equal [ '主辦方審核' ]
     Test Files  1 failed (1)
          Tests  1 failed | 7 passed (8)
    結果：測試如預期失敗
    ```
    - AWU-AREA-SWITCH-001～005 由 `AreaSwitcher.test.ts` 涵蓋，列在 3.4 全套前端測試。
- [x] 2.4 海報管理頁（AWU-POSTER-001～010；AWU-WRITE-UNKNOWN-006、007）
  - 測試：新增 `PosterManagementPage.test.ts`，每個 Scenario 至少一個案例；縮圖另斷言 `referrerpolicy="no-referrer"`；請求進行中按鈕停用，API 只呼叫一次。實作前先以 `emil-design-eng` 檢查對話框與狀態呈現。
  - 預期 RED：頁面空殼沒有清單與按鈕。
  - `mutate`：拿掉請求序號、把網址改為 `href`，各自應使 009、008 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED（頁面只有標題的空殼）：`docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts`（省略 diff、程式碼框與堆疊；RED 紀錄中參數化案例名稱曾寫成 `$name$kind` 而顯示為 undefined，之後只改了測試名稱格式）
    ```
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 顯示用途說明與各列資訊，依狀態提供按鈕
      AssertionError: expected '海報管理' to contain '下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售出的票券…'
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
      AssertionError: expected [] to deeply equal [ 'https://example.com/a.png', …(1) ]
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-002] 下架成功後關閉對話框、重新查詢目前頁，狀態變為已下架
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-002] 下架請求進行中按鈕停用，不能重複送出或關閉
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-003] 原因為 "" 時顯示必填提示且不送出
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-003] 原因為 "   \n " 時顯示必填提示且不送出
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-004] 恢復顯示經確認後呼叫 API 一次並重新查詢
      AssertionError: 按鈕「恢復顯示」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-004] 取消恢復時不呼叫 API
      AssertionError: 按鈕「恢復顯示」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-005] '下架'回 409 時顯示原因、關閉對話框並重新查詢
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-005] '下架'回 404 時顯示原因、關閉對話框並重新查詢
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-005] '恢復'回 409 時顯示原因、關閉對話框並重新查詢
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-005] '恢復'回 404 時顯示原因、關閉對話框並重新查詢
      AssertionError: 按鈕「恢復顯示」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-006] 下架回 500 時顯示原因、保留對話框與原因，可再次送出
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-007] 縮圖載入失敗只影響該列，網址與按鈕仍可使用
      TypeError: Cannot read properties of undefined (reading 'find')
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-008] 網址、活動名稱與原因以原文顯示，網址不成為連結
      TypeError: Cannot read properties of undefined (reading 'text')
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-009] 第 1 頁較早的查詢較晚回應時，不覆蓋第 2 頁
      Error: Cannot call vm on an empty VueWrapper.
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-009] 共 21 筆時是否顯示分頁為 true
      AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-010] 查詢失敗顯示錯誤與重試，重試回空清單才顯示空清單文字
      AssertionError: expected '海報管理' to contain '查詢出錯'
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-006] undefined：關閉對話框、重新查詢目前頁並請使用者確認
      AssertionError: 按鈕「恢復顯示」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-007] '下架'結果不明且清單查詢失敗
      AssertionError: 按鈕「下架海報」: expected 0 to be greater than 0
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-WRITE-UNKNOWN-007] '恢復'結果不明且清單查詢失敗
      AssertionError: 按鈕「恢復顯示」: expected 0 to be greater than 0
     Test Files  1 failed (1)
          Tests  28 failed | 1 passed (29)
    ```
    - GREEN：同一命令
    ```
     Test Files  1 passed (1)
          Tests  29 passed (29)
    ```
    - 重構：N/A。
    - 還原驗證 1（mutate：拿掉成功回應的請求序號檢查）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from $'由較新的那次決定\n    if (requestSequence !== latestRequestSequence) return latestLoad' --to '由較新的那次決定' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts
    mutation: 由較新的那次決定
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-009] 第 1 頁較早的查詢較晚回應時，不覆蓋第 2 頁
      AssertionError: expected '春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00htt…' to contain '秋季展覽'
     Test Files  1 failed (1)
          Tests  1 failed | 28 passed (29)
    結果：測試如預期失敗
    ```
    - 還原驗證 2（mutate：網址改為 `href` 連結）：
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from '<span class="poster-url">{{ row.posterUrl }}</span>' --to '<a class="poster-url" :href="row.posterUrl">{{ row.posterUrl }}</a>' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts
    mutation: <span class="poster-url">{{ row.posterUrl }}</span> -> <a class="poster-url" :href="row.posterUrl">{{ row.posterUrl }}</a>
    FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-008] 網址、活動名稱與原因以原文顯示，網址不成為連結
      AssertionError: expected [ DOMWrapper{ …(3) } ] to have a length of +0 but got 1
     Test Files  1 failed (1)
          Tests  1 failed | 28 passed (29)
    結果：測試如預期失敗
    ```
    - `npx vue-tsc -b --noEmit` 與 `npx eslint src/pages/admin` 結束碼皆 0（無輸出）。
    - 實作前以 `emil-design-eng` 檢查：後台管理表格不加自訂動畫，沿用 Element Plus 預設；送出中按鈕 loading／disabled，對話框不可關閉。AWU-POSTER-011（320px 版面）由 3.2 驗證。
    - 還原驗證（審查後補測試：拿掉失敗回應的請求序號檢查）：新增過期查詢較晚「失敗」的案例；正式程式碼未改，沒有 RED。補上後單檔 `Tests  30 passed (30)`。省略程式碼框與通過案例。
    ```
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from $'return latestLoad\n    listError.value = ' --to $'void latestLoad\n    listError.value = ' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts
     FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-009] 第 1 頁較早的查詢較晚失敗時，第 2 頁的清單與頁碼保留且不顯示錯誤
    AssertionError: expected '海報管理下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售…' not to contain '過期查詢的錯誤'
     Test Files  1 failed (1)
          Tests  1 failed | 29 passed (30)
    結果：測試如預期失敗
    ```

## 3. 收尾

- [x] 3.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：

    TDD：N/A（檢查性質）。依 `.claude/skills/hardener/SKILL.md` 檢查 `TakeDownPosterHandler`、`RestorePosterHandler`、`GetPostersHandler`、`EventRepository.GetPageWithPosterAsync`、`Event.TakeDownPoster`／`RestorePoster` 與 `PostersController`，沒有發現需要補強的防禦分支，未修改程式碼。
    - 安全確認問題
      - 輸入驗證位置：下架原因由 `TakeDownPosterRequestValidator`（必填、去除前後空白後 500 字元內、不含空字元）在 Application 層驗證；分頁參數由既有 `PageRequest` 驗證器驗證；`eventId` 由路由限制 `:guid`。沒有字串拼接 SQL（`FromSqlInterpolated` 參數化）。
      - 權限檢查位置：`PostersController` 類別層級 `[Authorize(Policy = AuthorizationPolicies.AdminOnly)]`，操作者 Id 取自 JWT claim，不由請求內容提供。
      - N+1：清單以一次分頁查詢加主辦方、操作者名稱各一次 `IN` 查詢（`HandleAsync_WhenSeveralOrganizersAndOperators_QueriesEachNameTypeOnce`）。
      - 悲觀鎖：需要。以 `GetForUpdateAsync` 鎖 `Event` 列本身。`Update(@event)` 會寫回整列，目前全部三個呼叫端（下架、恢復、`SetEventQueueModeHandler`）都先以 `FOR UPDATE` 讀取，不會互相覆蓋下架欄位。
      - 前端：Vue 文字插值與屬性綁定，沒有 `v-html`；網址不做成連結；Auth Header 沿用 `httpClient`。
    - 檢查清單
      - 存在性與狀態：不存在回 `NotFound`，沒有海報、已下架、未下架回 `Conflict`；驗證失敗不開交易（`BeginTransactionCallCount` 為 0）。
      - `CancellationToken`：提交前傳請求 Token，提交後清除快取用 `CancellationToken.None`（兩個 `..._StillRemovesCacheAndSucceeds` 測試）。
      - 例外邊界：沒有 `catch`，技術性例外往外拋；早退由 `await using` 回滾。
      - 日誌：只記 `EventId` 與操作者 Id，不記下架原因（`TakeDownAndRestore_WhenSucceed_LogEventAndOperatorIdsWithoutReason`）。
      - 未覆蓋：提交前取消沒有專屬測試（僅沿用傳遞請求 Token 的既有做法）。
- [x] 3.2 真實瀏覽器驗證（AWU-AREA-NAV-OVERFLOW-001、AWU-AREA-LAYOUT-001、AWU-AREA-SWITCH-006、AWU-POSTER-011；TDD：N/A，jsdom 不計算版面）
  - 前置：在開發資料庫套用 migration（`docker compose exec -T api dotnet ef database update`，參數依專案既有用法）。
  - 替代驗證：頁內量測腳本，隱藏捲軸使 media query 寬度等於 W；選擇器命中數不符、前置資料不存在或任一斷言不符即失敗。
    - 導覽列（AREA-NAV-OVERFLOW-001）：逐條量測該 Scenario 列出的寬度、頁面、30 字元會員名稱與全部斷言，包含 `.area-switcher` 恰 1 個且可見、兩個選單項目完整可見、名稱單行且 `scrollHeight` 不大於 `clientHeight`、頂列元素不超出底緣、品牌與連結單行、W ≤ 720 分列與 W > 720 同列。切換選單右緣與導覽列內容區（扣除 padding）右緣相差不超過 1px。對照組：移除換行樣式、把第二列改為靠左，各自須失敗。
    - 區域外觀（AREA-LAYOUT-001、AREA-SWITCH-006）：以計算樣式與可見文字逐條斷言兩個 Scenario 的背景色、4px 色條、白底導覽列與觸發按鈕文字。
    - 海報頁（POSTER-011，W = 320）：先確認清單含 500 字元無斷點網址的列恰 1 個；斷言頁面 `scrollWidth` 不大於 `clientWidth`、對話框四邊都在視窗內、原因欄位與兩個按鈕完整可見，且其中心點以 `elementFromPoint` 命中自身或其子元素。對照組：分別移除清單容器的捲動樣式、把對話框固定為 600px 寬，各自須失敗。
    - 另實際走一次下架、買家端看不到海報、恢復、買家端看到海報，以頁面文字與資料庫核對。
  - 紀錄（量測輸出原文）：
    - 2026-12-27，Chrome，`https://localhost:15173`（compose 的 `web` 開發伺服器）；migration 已套用。量測腳本 `measure-layout.js`（與本檔同目錄），執行期間暫時複製到 `web/public/` 供頁面載入，完成後已刪除。
    - **與原定步驟的差異**：瀏覽器沒有登入平台管理員，登入需要通過圖形驗證碼，由使用者本人才能完成。因此平台管理頁以前端假登入狀態與攔截的 `/api/admin/*` 回應操作（真實元件、路由、守衛與樣式），下架／恢復的資料狀態直接以 SQL 寫入開發資料庫，再以真實 API 與買家頁面核對。「真人登入後由頁面呼叫真實 API」這一段未在瀏覽器驗證，其 HTTP → 資料庫 → 公開 API 行為由 `PosterAdminEndpointTests` 覆蓋；列入待 Hank 確認。
    - 量測輸出（標籤為「對照」者須為 `pass:false`；其餘須為 `pass:true`）：
    ```
    ["nav",{"W":320,"path":"/platform/organizers","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":320,"path":"/platform/posters","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":390,"path":"/platform/organizers","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":390,"path":"/platform/posters","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":720,"path":"/platform/organizers","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":720,"path":"/platform/posters","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":721,"path":"/platform/organizers","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":721,"path":"/platform/posters","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":800,"path":"/platform/organizers","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":800,"path":"/platform/posters","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":1280,"path":"/platform/organizers","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["nav",{"W":1280,"path":"/platform/posters","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":true,"failReasons":[]}]
    ["buyer",{"W":320,"path":"/","longName":false,"lines":{"member":1,"brand":2,"activity":2,"orders":2},"visibleText":"前台","maxBottom":55,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":320,"path":"/","longName":true,"lines":{"member":1,"brand":2,"activity":2,"orders":2},"visibleText":"前台","maxBottom":55,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":361,"path":"/","longName":false,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":361,"path":"/","longName":true,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":390,"path":"/","longName":false,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":390,"path":"/","longName":true,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":480,"path":"/","longName":false,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":480,"path":"/","longName":true,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":481,"path":"/","longName":false,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"會員前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":481,"path":"/","longName":true,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"會員前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":1280,"path":"/","longName":false,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"會員前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["buyer",{"W":1280,"path":"/","longName":true,"lines":{"member":1,"brand":1,"activity":1,"orders":1},"visibleText":"會員前台","maxBottom":44,"headerBottom":57,"pass":true,"failReasons":[]}]
    ["colors",{"rows":[{"path":"/","background":"rgb(243, 240, 234)","expected":"rgb(243, 240, 234)"},{"path":"/admin/venues","background":"rgb(238, 242, 243)","expected":"rgb(238, 242, 243)","border":"4px rgb(97, 111, 114)","expectedBorder":"4px rgb(97, 111, 114)","navBackground":"rgb(255, 255, 255)","triggerText":"主辦方後台"},{"path":"/platform/organizers","background":"rgb(244, 238, 241)","expected":"rgb(244, 238, 241)","border":"4px rgb(125, 100, 116)","expectedBorder":"4px rgb(125, 100, 116)","navBackground":"rgb(255, 255, 255)","triggerText":"平台管理"}],"pass":true,"failReasons":[]}]
    ["dialog",{"W":320,"H":640,"pageBefore":{"scrollWidth":320,"clientWidth":320},"pageAfter":{"scrollWidth":320,"clientWidth":320},"dialogBox":{"left":16,"right":304,"top":76,"bottom":464},"controlBoxes":[{"name":"TEXTAREA","left":32,"right":288,"top":309,"bottom":382},{"name":"取消","left":132,"right":192,"top":416,"bottom":448},{"name":"確認下架","left":200,"right":288,"top":416,"bottom":448}],"pass":true,"failReasons":[]}]
    ["對照:移除換行",{"W":320,"path":"/platform/posters","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":false,"failReasons":["列位置不符 stacked=false sameRow=true"]}]
    ["對照:移除換行",{"W":390,"path":"/platform/posters","longName":false,"isStacked":false,"isSameRow":true,"switcherRightGap":0,"pass":false,"failReasons":["列位置不符 stacked=false sameRow=true"]}]
    ["對照:第二列靠左",{"W":320,"path":"/platform/posters","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":136,"pass":false,"failReasons":["切換選單右緣差=136"]}]
    ["對照:第二列靠左",{"W":390,"path":"/platform/posters","longName":false,"isStacked":true,"isSameRow":false,"switcherRightGap":206,"pass":false,"failReasons":["切換選單右緣差=206"]}]
    ["對照:會員名稱換行",{"W":390,"path":"/","longName":true,"lines":{"member":16,"brand":1,"activity":1,"orders":1},"visibleText":"前台","maxBottom":172,"headerBottom":57,"pass":false,"failReasons":["member 行數=16","元素底緣 172 > 頂列底緣 57"]}]
    ["對照:色條",{"rows":[{"path":"/","background":"rgb(243, 240, 234)","expected":"rgb(243, 240, 234)"},{"path":"/admin/venues","background":"rgb(238, 242, 243)","expected":"rgb(238, 242, 243)","border":"4px rgb(97, 111, 114)","expectedBorder":"4px rgb(97, 111, 114)","navBackground":"rgb(255, 255, 255)","triggerText":"主辦方後台"},{"path":"/platform/organizers","background":"rgb(244, 238, 241)","expected":"rgb(244, 238, 241)","border":"0px rgb(125, 100, 116)","expectedBorder":"4px rgb(125, 100, 116)","navBackground":"rgb(255, 255, 255)","triggerText":"平台管理"}],"pass":false,"failReasons":["/platform/organizers 色條 0px rgb(125, 100, 116) ≠ 4px rgb(125, 100, 116)"]}]
    ["對照:移除清單捲動",{"W":320,"H":640,"pageBefore":{"scrollWidth":906,"clientWidth":320},"pageAfter":{"scrollWidth":906,"clientWidth":320},"dialogBox":{"left":16,"right":304,"top":76,"bottom":464},"controlBoxes":[{"name":"TEXTAREA","left":32,"right":288,"top":309,"bottom":382},{"name":"取消","left":132,"right":192,"top":416,"bottom":448},{"name":"確認下架","left":200,"right":288,"top":416,"bottom":448}],"pass":false,"failReasons":["開啟前 頁面水平捲軸 906 > 320","開啟後 頁面水平捲軸 906 > 320"]}]
    ["對照:對話框600px",{"W":320,"H":640,"pageBefore":{"scrollWidth":320,"clientWidth":320},"pageAfter":{"scrollWidth":320,"clientWidth":320},"dialogBox":{"left":0,"right":600,"top":96,"bottom":442},"controlBoxes":[{"name":"TEXTAREA","left":16,"right":584,"top":287,"bottom":360},{"name":"取消","left":428,"right":488,"top":394,"bottom":426},{"name":"確認下架","left":496,"right":584,"top":394,"bottom":426}],"pass":false,"failReasons":["對話框超出視窗 {\"left\":0,\"right\":600,\"top\":96,\"bottom\":442}","TEXTAREA 未完整可見或點不到","取消 未完整可見或點不到","確認下架 未完整可見或點不到"]}]
    ```
    - 平台管理頁操作（依序為說明文字、下架前的列、未填原因、成功訊息、下架後的列、恢復對話框、恢復後的列、攔截到的請求）：
    ```
    下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售出的票券不受影響；買家會看到沒有海報的樣式，之後可以恢復顯示。
    分排測試活動 主辦方：量測主辦方 活動時間：2027/02/06 15:00 /favicon.svg 顯示中 下架海報
    未填原因: 請輸入下架原因 請求數=0
    已下架海報
    分排測試活動 主辦方：量測主辦方 活動時間：2027/02/06 15:00 /favicon.svg 已下架 下架時間：12/27 02:01 操作者：量測管理員 原因：驗證用原因 恢復顯示
    對話框: 恢復顯示 活動：分排測試活動 買家會重新看到這張海報 取消 確認恢復
    分排測試活動 主辦方：量測主辦方 活動時間：2027/02/06 15:00 /favicon.svg 顯示中 下架海報
    [{"method":"PATCH","url":"/api/admin/posters/0d5e0000-0000-4000-8000-000000000011/take-down","body":"{\"reason\":\"驗證用原因\"}"},{"method":"PATCH","url":"/api/admin/posters/0d5e0000-0000-4000-8000-000000000011/restore","body":null}]
    ```
    - 買家端（自建測試活動「分排測試活動」，暫時設定站內海報 `/favicon.svg`；每次變更後 `redis-cli DEL query-cache:events:list:v4`；`hasTitle` 證明頁面已渲染該活動）：
    ```
    [下架前] DB: PosterUrl=/favicon.svg taken_down=f；API 詳情 "posterUrl":"/favicon.svg"、列表 "posterUrl":"/favicon.svg"
    {"/":{"path":"/","hasTitle":true,"posters":["/favicon.svg naturalWidth=48"]},"/events/0d5e0000-0000-4000-8000-000000000011":{"path":"/events/0d5e0000-0000-4000-8000-000000000011","hasTitle":true,"posters":["/favicon.svg naturalWidth=48"]}}
    [下架後] DB: PosterUrl=/favicon.svg taken_down=t 原因=驗證用原因；API 詳情 "posterUrl":null、列表 "posterUrl":null
    {"/":{"path":"/","hasTitle":true,"posters":[]},"/events/0d5e0000-0000-4000-8000-000000000011":{"path":"/events/0d5e0000-0000-4000-8000-000000000011","hasTitle":true,"posters":[]}}
    [恢復後] DB: PosterUrl=/favicon.svg taken_down=f；API 詳情 "posterUrl":"/favicon.svg"、列表 "posterUrl":"/favicon.svg"
    {"/":{"path":"/","hasTitle":true,"posters":["/favicon.svg naturalWidth=48"]},"/events/0d5e0000-0000-4000-8000-000000000011":{"path":"/events/0d5e0000-0000-4000-8000-000000000011","hasTitle":true,"posters":["/favicon.svg naturalWidth=48"]}}
    ```
    - 未登入呼叫三個管理端點皆為 401。驗證後已把測試活動的 `PosterUrl` 還原為 null 並清除快取。
- [x] 3.3 待辦：在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的站外圖片項目下註記海報下架已完成，並新增「主辦方活動列表顯示海報已下架與原因」；`docs/todo/2026-11-02-deployment-prerequisites.md` 加上回滾前處理已下架海報與升回新版後寫回網址的步驟（TDD：N/A，文件）
  - 紀錄：

    TDD：N/A（文件）。
    - `docs/todo/2026-12-24-buyer-ux-followup-todo.md`：站外圖片項目下註記海報下架已完成（原項目的外站圖片政策未決定，維持未勾選），新增「主辦方活動列表顯示海報已下架與原因」。
    - `docs/todo/2026-11-02-deployment-prerequisites.md`：新增「海報下架的升版與回滾」一節。
- [x] 3.4 全套驗證（TDD：N/A），並涵蓋 delta 沿用的既有 Scenario（QC-EVT-INV-001～004、QC-TTL-001～004、QC-INV-CANCEL-001～006、QC-FAIL-001～003、QC-EVT-VER-001～005、EVT-DETAIL-001～008、AWU-GUARD-002、003、007、008、AWU-AREA-NAV-OVERFLOW-002、AWU-WRITE-UNKNOWN-001～005、ORG-SUSPEND、BS-010）：`docker compose exec -T api dotnet test`、`npx vitest run`、`npx vue-tsc -b --noEmit`、`npx eslint .`、`npm run test:bundle`（BS-001～004）、`openspec validate event-poster-takedown --strict`、`bash scripts/check-doc-paths.sh`
  - 紀錄：

    TDD：N/A（全套驗證；過程中修正兩處過時的測試，如下）。下列輸出省略建置訊息、應用程式日誌、堆疊與各通過案例。
    - 第一次 `docker compose exec -T api dotnet test`：2 個失敗
    ```
      Failed ProjectC.Infrastructure.Tests.Orders.OrderCreatedAtBackfillMigrationTests.Up_WhenLegacyOrdersExist_BackfillsEachFromOwnHeldUntilAndMakesColumnNotNull [201 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
    ---- Npgsql.PostgresException : 42703: column "PosterTakedownReason" of relation "Events" does not exist
      Failed ProjectC.Infrastructure.Tests.Orders.OrderCreatedAtBackfillMigrationTests.DownThenUp_KeepsOrdersAndRestoresSameCreatedAt [238 ms]
      Error Message:
       Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
    ---- Npgsql.PostgresException : 42703: column "PosterTakedownReason" of relation "Events" does not exist
    Passed!  - Failed:     0, Passed:   175, Skipped:     0, Total:   175, Duration: 121 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   738, Skipped:     0, Total:   738, Duration: 3 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 15 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Failed!  - Failed:     2, Passed:   324, Skipped:     0, Total:   326, Duration: 1 m 26 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1043, Skipped:     0, Total:  1043, Duration: 4 m 53 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
      - 原因：`OrderCreatedAtBackfillMigrationTests` 停在舊版 schema 後仍以目前的 EF model 寫入 `Events`，model 已含本 change 的三個下架欄位。非偶發、非產品缺陷。修正：只改該測試的 seed，在最新 schema 寫入活動與會員後退版到 `AddEventSalesWindow`，斷言未改。
    - `docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests`
    ```
    Passed!  - Failed:     0, Passed:   326, Skipped:     0, Total:   326, Duration: 1 m 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - 修正後重跑完整 `docker compose exec -T api dotnet test`
    ```
    Passed!  - Failed:     0, Passed:   175, Skipped:     0, Total:   175, Duration: 139 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   738, Skipped:     0, Total:   738, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 13 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   326, Skipped:     0, Total:   326, Duration: 1 m 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1043, Skipped:     0, Total:  1043, Duration: 4 m 9 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 審查後只改測試檔 `PosterAdminEndpointTests.cs` 與部署文件，重跑 `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests`（其他測試專案沒有改動，未重跑）
    ```
    Passed!  - Failed:     0, Passed:  1045, Skipped:     0, Total:  1045, Duration: 5 m 20 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - `docker compose exec -T web npx vitest run`
    ```
     Test Files  68 passed (68)
          Tests  1753 passed (1753)
    ```
    - 審查後補一則前端測試，重跑 `docker compose exec -T web npx vitest run`；`npx vue-tsc -b --noEmit`、`npx eslint .` 無輸出
    ```
     Test Files  68 passed (68)
          Tests  1754 passed (1754)
    ```
    - 第一次 `docker compose exec -T web npm run test:bundle`：1 個失敗
    ```
    FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 19 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
      AssertionError: expected [ …(20) ] to have a length of 19 but got 20
     Test Files  1 failed (1)
          Tests  1 failed | 24 passed (25)
    ```
      - 原因：`build-checks/bundle-splitting.test.ts` 的 BS-004 仍寫死 19 個延遲載入元件，delta `web-bundle-splitting` 為 20 個。修正：名稱與兩處數字改為 20。重跑同一命令（含 BS-001～004）
    ```
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```
    - `npx vue-tsc -b --noEmit`、`npx eslint .`（在上述修正後重跑）：結束碼皆 0，無輸出。
    - `openspec validate event-poster-takedown --strict`：**未通過**（結束碼 1），僅兩個 WARNING，兩個 delta 的 Requirement 本文超過 500 字元（`admin-web-ui`「平台管理員可透過介面下架與恢復海報」、`event-poster-takedown`「平台管理員可下架與恢復活動海報」）。依指示不改 spec 原文。不加 `--strict` 為 `Change 'event-poster-takedown' is valid`。
    - `bash scripts/check-doc-paths.sh`：`OK: 所有 docs 路徑引用都存在`
