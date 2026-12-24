# Tasks

> 所有指令在容器內執行。證據一律貼原文（每個失敗測試的名稱與訊息、每個測試專案的摘要行、還原驗證輸出）。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯或環境錯誤：先建立只有型別與固定回傳值的骨架（`QueueStatusDto` 新欄位固定傳 `null`、composable 回傳空字串與 `false`、元件只輸出空內容），讓測試可執行，再取得 RED。

## AC 與測試對應

測試檔縮寫：GMQ＝`tests/ProjectC.Application.Tests/PurchaseQueue/GetMyQueueStatus/GetMyQueueStatusHandlerTests.cs`、EQC＝`tests/ProjectC.WebApi.Tests/Events/EventQueueControllerTests.cs`、UQA＝`web/src/composables/useQueueAdmission.test.ts`、UAT＝`web/src/composables/useAdmittedPageTitle.test.ts`、EDP＝`web/src/pages/buyer/EventDetailPage.test.ts`、MOP＝`web/src/pages/buyer/MyOrdersPage.test.ts`。

| AC | 測試 | 任務 |
| --- | --- | --- |
| PQ-STATUS-009 | GMQ `HandleAsync_WhenAdmittedAndNotExpired_ReturnsAdmissionExpiresAtUtc`；EQC `GetMyQueueStatus_WhenAdmitted_SerializesAdmissionExpiresAtUtcAsUtc`（讀原始 JSON，斷言欄位名與結尾 `Z`） | 1.1 |
| PQ-STATUS-010 | GMQ `HandleAsync_WhenNotAdmitted_ReturnsNullAdmissionExpiresAtUtc`（尚未加入、等待中、已標記逾時、Admitted 但到期時間已過、到期時間等於現在，共五組） | 1.1 |
| PQ-STATUS-011 | GMQ `HandleAsync_WhenQueueModeDisabledAfterAdmitted_StillReturnsAdmissionExpiresAtUtc` | 1.1 |
| BW-ADMISSION-001 | EDP：輪詢由 Waiting 轉 Admitted，兩處顯示「05:00」，1 秒後「04:59」；提示容器為 `role="status"` 且在入場前已存在；上方倒數與結帳列倒數先斷言存在，再斷言本身與所有祖先都沒有 `aria-live`、`role="status"`、`role="alert"` | 2.3 |
| BW-ADMISSION-002 | EDP：初次載入即為 Admitted 且剩 2 分鐘，顯示「02:00」 | 2.3 |
| BW-ADMISSION-003 | EDP：進入確認步驟後提示與剩餘時間仍在 | 2.3 |
| BW-ADMISSION-004 | EDP：確認步驟中歸零且查得 Expired，退回選位、顯示到期訊息與加入畫面、倒數消失；重新加入成功後訊息消失，再入場後 2 個座位仍為已選；下單一般失敗後的重新載入先查得 Expired 時也顯示到期訊息；下單收到 403 `QueueAdmissionRequired` 時不顯示；查得 Expired 時已停售則顯示停售提示、沒有加入畫面 | 2.3 |
| BW-ADMISSION-005 | UQA：同一到期時間只查一次；EDP：仍為 Admitted 時顯示「入場時間已到」且「下一步」可按 | 2.1、2.3 |
| BW-ADMISSION-006 | UQA：送出中（或重新載入中）不查，結束後才查，結束時已非入場狀態則不查；EDP：送出中歸零、以 429 失敗後查一次（429 不會觸發既有的重新載入，查詢只能來自本功能）；送出成功導頁後不查 | 2.1、2.3 |
| BW-ADMISSION-007 | EDP：查詢失敗顯示訊息、座位與已選內容不變、不再查詢（網路錯誤與 500 各一組） | 2.3 |
| BW-ADMISSION-008 | EDP：模式關閉、已停售、等待中、非熱門搶購活動，以及回應沒有 `admissionExpiresAtUtc` 欄位，五組都沒有提示與倒數，也沒有到期查詢 | 2.3 |
| BW-ADMISSION-009、010 | UQA：歸零前卸載、歸零後查詢前卸載，都不查詢；EDP：重新載入進行中歸零時，等載入結束仍會查一次；離開導覽進行中歸零，導覽失敗後畫面為 `Expired` 的結果且只查一次 | 2.1、2.3 |
| BW-ADMISSION-011、歸零後 3 秒內查詢 | UQA：歸零後 2 秒查詢（1.9 秒時尚未查）；到期時間改變後重新計；背景期間計時器停頓、回到前景時文字立即更正為正確剩餘時間（已過期則不顯示負數），並在 3 秒內查詢 | 2.1 |
| BW-ADMISSION-012 | EDP：下單 500 且重新載入座位失敗後歸零，自動查詢也失敗，載入錯誤、「重試」與 2 個已選座位都仍在；按「重試」後資料載入成功、只有排隊狀態查不到時，改顯示查詢失敗訊息、沒有「重試」 | 4.5 |
| BW-ADMISSION-013 | EDP：訂單成立後留在本頁（導向明細失敗、離頁途中成立且離頁失敗，共兩組），查得 Expired 時有加入畫面、沒有到期訊息；重新加入並再次入場後到期照常顯示 | 4.5 |
| BW-ADMISSION-TITLE-001～003 | UAT：背景放行改標題並於回前景恢復；前景放行不改；入場提示結束、卸載時恢復；初次載入即 Admitted 不改；EDP：背景輪詢放行後標題改變、查得逾時後恢復 | 2.2、2.3 |
| BW-MYORDER-COUNTDOWN-001～003 | MOP：兩筆 Pending 各自倒數且 Paid 沒有；每筆倒數本身與所有祖先都沒有 `aria-live`、`role="status"`、`role="alert"`；歸零顯示「付款期限已到」、狀態仍為「待付款」、`getMyOrders` 只呼叫一次；重新整理與換頁後依新資料 | 3.1 |
| MODIFIED 結帳列、確認步驟的既有 scenario | 既有 EDP 測試沿用，不得刪改斷言 | 2.3 |

## 1. 後端

- [x] 1.1 `QueueStatusDto` 新增 `AdmissionExpiresAtUtc`，`GetMyQueueStatusHandler` 只在推導後為 `Admitted` 時帶值。預期 RED：骨架固定傳 `null`，009、011 的到期時間斷言失敗（010 於骨架下即通過，以 mutation「逾時也帶值」證明有效）。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests` 與 `tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventQueueControllerTests` 全數通過。防禦分支：到期時間等於現在視為逾時（既有規則）、紀錄不存在、`CancellationToken` 沿用既有傳遞。
  - RED：（在修改正式程式碼之前執行）

    ```text
    == 1.1 RED Application（在修改正式程式碼之前執行，骨架固定為 null）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyQueueStatusHandlerTests
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenQueueModeDisabledAfterAdmitted_StillReturnsAdmissionExpiresAtUtc [23 ms]
      Expected result.Value.AdmissionExpiresAtUtc to be <2026-01-01 10:02:00>, but found <null>.
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenAdmittedAndNotExpired_ReturnsAdmissionExpiresAtUtc [4 ms]
      Expected result.Value.AdmissionExpiresAtUtc to be <2026-01-01 10:02:00>, but found <null>.
    Failed!  - Failed:     2, Passed:    13, Skipped:     0, Total:    15, Duration: 60 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 1

    == 1.1 RED WebApi（在修改正式程式碼之前執行，骨架固定為 null）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventQueueControllerTests
    Failed ProjectC.WebApi.Tests.Events.EventQueueControllerTests.GetMyQueueStatus_WhenAdmitted_SerializesAdmissionExpiresAtUtcAsUtc [773 ms]
      Expected body.GetProperty("admissionExpiresAtUtc").GetString() to be "2026-12-24T00:16:54Z", but found <null>.
    Failed!  - Failed:     1, Passed:    17, Skipped:     0, Total:    18, Duration: 12 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == 1.1 GREEN Application
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   644, Skipped:     0, Total:   644, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 0

    == 1.1 GREEN WebApi
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventQueueControllerTests
    Passed!  - Failed:     0, Passed:    18, Skipped:     0, Total:    18, Duration: 12 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
  - 還原驗證與 mutation：

    ```text
    == mutation 1.1 還原行為（Handler 固定回傳 null；DTO 欄位必填，整檔還原只會編譯失敗）
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/PurchaseQueue/GetMyQueueStatus/GetMyQueueStatusHandler.cs --from isExpired ? null : entry.AdmissionExpiresAtUtc)); --to null)); -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyQueueStatusHandlerTests
    mutation: isExpired ? null : entry.AdmissionExpiresAtUtc)); -> null));
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyQueueStatusHandlerTests
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenQueueModeDisabledAfterAdmitted_StillReturnsAdmissionExpiresAtUtc [23 ms]
      Expected result.Value.AdmissionExpiresAtUtc to be <2026-01-01 10:02:00>, but found <null>.
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenAdmittedAndNotExpired_ReturnsAdmissionExpiresAtUtc [3 ms]
      Expected result.Value.AdmissionExpiresAtUtc to be <2026-01-01 10:02:00>, but found <null>.
    Failed!  - Failed:     2, Passed:    13, Skipped:     0, Total:    15, Duration: 61 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0

    == mutation 1.1 mutation 逾時也帶到期時間
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/PurchaseQueue/GetMyQueueStatus/GetMyQueueStatusHandler.cs --from isExpired ? null : entry.AdmissionExpiresAtUtc --to entry.AdmissionExpiresAtUtc -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyQueueStatusHandlerTests
    mutation: isExpired ? null : entry.AdmissionExpiresAtUtc -> entry.AdmissionExpiresAtUtc
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyQueueStatusHandlerTests
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenNotAdmitted_ReturnsNullAdmissionExpiresAtUtc(entryState: "AdmittedPastExpiry", expectedStatus: "Expired") [24 ms]
      Did not expect result.Value.AdmissionExpiresAtUtc to have a value, but found <2026-01-01 09:59:00>.
    Failed ProjectC.Application.Tests.PurchaseQueue.GetMyQueueStatus.GetMyQueueStatusHandlerTests.HandleAsync_WhenNotAdmitted_ReturnsNullAdmissionExpiresAtUtc(entryState: "AdmittedAtExpiry", expectedStatus: "Expired") [4 ms]
      Did not expect result.Value.AdmissionExpiresAtUtc to have a value, but found <2026-01-01 10:00:00>.
    Failed!  - Failed:     2, Passed:    13, Skipped:     0, Total:    15, Duration: 78 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```

## 2. 活動頁

- [x] 2.1 `useQueueAdmission`：倒數、歸零後查詢一次、送出中延後、離頁取消。預期 RED：骨架不倒數也不查詢，文字與呼叫次數斷言失敗。GREEN：`docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts`。
  - RED：（在修改正式程式碼之前執行）

    ```text
    == 2.1 RED（改用 ref 骨架，在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-005] refetch_WhenElapsed_QueriesOnceTwoSecondsLater
      AssertionError: expected '|false' to be '00:01|false' // Object.is equality
      Expected: "00:01|false"
      Received: "|false"
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-005] refetch_WhenBusyTogglesAfterQuery_DoesNotQueryAgain
      AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-006] refetch_WhileBusy_WaitsUntilNotBusy
      AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > refetch_WhenAdmittedAgainWithNewExpiry_QueriesForTheNewExpiry
      AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > refetch_WhenExpiryChangesDuringDelay_CancelsPendingQuery
      AssertionError: expected '|false' to be '00:55|false' // Object.is equality
      Expected: "00:55|false"
      Received: "|false"
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-011] remaining_WhenTabReturnsToForeground_CorrectsImmediately（'尚未到期'）
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-011] remaining_WhenTabReturnsToForeground_CorrectsImmediately（'已過期'）
      AssertionError: expected '|false' to be '02:00|false' // Object.is equality
      Expected: "02:00|false"
      Received: "|false"
    Test Files  1 failed (1)
    Tests  7 failed | 4 passed (11)
    exit 1
    ```
  - GREEN：

    ```text
    == 2.1 GREEN
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    Test Files  1 passed (1)
    Tests  11 passed (11)
    exit 0

    == 補強測試後 GREEN
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts src/pages/buyer/EventDetailPage.test.ts
    Test Files  2 passed (2)
    Tests  249 passed (249)
    exit 0
    ```
  - 還原驗證與 mutation：

    ```text
    == mutation 2.1 mutation：忙碌時也查詢
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/useQueueAdmission.ts --from () => isDelayOver.value && !isBusy(), --to () => isDelayOver.value, -- docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    mutation: () => isDelayOver.value && !isBusy(), -> () => isDelayOver.value,
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-006] refetch_WhileBusy_WaitsUntilNotBusy
      AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
      Received:
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-006] refetch_WhenAdmissionEndsWhileBusy_DoesNotQuery
      AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
      Received:
    Test Files  1 failed (1)
    Tests  2 failed | 9 passed (11)
    結果：測試如預期失敗
    exit 0

    == mutation 2.1 補強後：不記錄已查詢的到期時間
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/useQueueAdmission.ts --from refetchedExpiresAtUtc = getExpiresAtUtc() --to refetchedExpiresAtUtc = null -- docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    mutation: refetchedExpiresAtUtc = getExpiresAtUtc() -> refetchedExpiresAtUtc = null
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-005] refetch_WhenSameExpiryReappears_DoesNotQueryAgain
      AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    Test Files  1 failed (1)
    Tests  1 failed | 11 passed (12)
    結果：測試如預期失敗
    exit 0

    == mutation 2.1 補強後：卸載不取消計時
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/useQueueAdmission.ts --from   onBeforeUnmount(cancelRefetch) --to    -- docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    mutation:   onBeforeUnmount(cancelRefetch) ->
    $ docker compose exec -T web npx vitest run src/composables/useQueueAdmission.test.ts
    FAIL  src/composables/useQueueAdmission.test.ts > useQueueAdmission > [BW-ADMISSION-009] refetch_WhenUnmounted_DoesNotQuery（'歸零後、查詢前'）
      AssertionError: expected 1 to be +0 // Object.is equality
      - Expected
      + Received
      - 0
      + 1
    Test Files  1 failed (1)
    Tests  1 failed | 11 passed (12)
    結果：測試如預期失敗
    exit 0
    ```
- [x] 2.2 `useAdmittedPageTitle`：背景放行時改標題並恢復。預期 RED：骨架不改標題，標題斷言失敗。GREEN：`docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts`。
  - RED：（在修改正式程式碼之前執行）

    ```text
    == 2.2 RED（在修改正式程式碼之前執行，骨架不改標題）
    $ docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    FAIL  src/composables/useAdmittedPageTitle.test.ts > useAdmittedPageTitle > [BW-ADMISSION-TITLE-001] title_WhenAdmittedInBackground_ChangesUntilTabIsVisible
      AssertionError: expected '售票平台' to be '輪到你了｜售票平台' // Object.is equality
      Expected: "輪到你了｜售票平台"
      Received: "售票平台"
    FAIL  src/composables/useAdmittedPageTitle.test.ts > useAdmittedPageTitle > [BW-ADMISSION-TITLE-003] title_WhenAdmissionEndsInBackground_Restores
      AssertionError: expected '售票平台' to be '輪到你了｜售票平台' // Object.is equality
      Expected: "輪到你了｜售票平台"
      Received: "售票平台"
    FAIL  src/composables/useAdmittedPageTitle.test.ts > useAdmittedPageTitle > [BW-ADMISSION-TITLE-003] title_WhenUnmountedInBackground_Restores
      AssertionError: expected '售票平台' to be '輪到你了｜售票平台' // Object.is equality
      Expected: "輪到你了｜售票平台"
      Received: "售票平台"
    Test Files  1 failed (1)
    Tests  3 failed | 3 passed (6)
    exit 1
    ```
  - GREEN：

    ```text
    == 2.2 GREEN
    $ docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    Test Files  1 passed (1)
    Tests  6 passed (6)
    exit 0
    ```
  - 還原驗證與 mutation：

    ```text
    == mutation 2.2 mutation：前景也改標題
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/useAdmittedPageTitle.ts --from  || document.visibilityState !== 'hidden') return --to ) return -- docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    mutation:  || document.visibilityState !== 'hidden') return -> ) return
    $ docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    FAIL  src/composables/useAdmittedPageTitle.test.ts > useAdmittedPageTitle > [BW-ADMISSION-TITLE-002] title_WhenAdmittedInForeground_StaysUnchanged
      AssertionError: expected '輪到你了｜售票平台' to be '售票平台' // Object.is equality
      Expected: "售票平台"
      Received: "輪到你了｜售票平台"
    Test Files  1 failed (1)
    Tests  1 failed | 5 passed (6)
    結果：測試如預期失敗
    exit 0

    == mutation 2.2 mutation：提示結束不恢復
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/useAdmittedPageTitle.ts --from     if (!isShown) restoreTitle() --to     void isShown -- docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    mutation:     if (!isShown) restoreTitle() ->     void isShown
    $ docker compose exec -T web npx vitest run src/composables/useAdmittedPageTitle.test.ts
    FAIL  src/composables/useAdmittedPageTitle.test.ts > useAdmittedPageTitle > [BW-ADMISSION-TITLE-003] title_WhenAdmissionEndsInBackground_Restores
      AssertionError: expected '輪到你了｜售票平台' to be '售票平台' // Object.is equality
      Expected: "售票平台"
      Received: "輪到你了｜售票平台"
    Test Files  1 failed (1)
    Tests  1 failed | 5 passed (6)
    結果：測試如預期失敗
    exit 0
    ```
- [x] 2.3 `apiResponses.ts` 新增 `admissionExpiresAtUtc`；`EventDetailPage.vue` 接上兩個 composable，顯示提示、倒數與結帳列剩餘時間、到期訊息。預期 RED：頁面沒有提示與倒數，文字斷言失敗。GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`。
  - RED：（在修改正式程式碼之前執行）

    ```text
    == 2.3 RED 重跑（提示容器移到實名引導之後，在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-001] admission_WhenAdmittedByPolling_ShowsRemainingInBothPlacesOutsideLiveRegion
      AssertionError: expected '' to be '輪到你了，請在時間內選位並送出訂單' // Object.is equality
      - Expected
      + Received
      - 輪到你了，請在時間內選位並送出訂單
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-002、003] admission_WhenAlreadyAdmittedOnLoad_ShowsActualRemainingInBothSteps
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenExpiredOnConfirmStep_ReturnsToJoinPromptAndKeepsSelections
      AssertionError: expected "vi.fn()" to be called with arguments: [ { query: {} } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] join_WhenStatusQueryFailsAfterJoining_ClearsExpiredPrompt
      AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
      - Expected
      + Received
      - 入場資格已到期，請重新加入排隊
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenReloadAfterOrderFailureFindsExpired_ShowsExpiredPrompt
      AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
      - Expected
      + Received
      - 入場資格已到期，請重新加入排隊
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenSalesClosedBeforeExpiredResult_ShowsSalesClosedOnly
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-005] admission_WhenStillAdmittedAfterElapsed_KeepsPurchaseAvailable
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedWhileSubmitting_QueriesOnceAfterFailure
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-007] admission_WhenExpiryQueryFails_KeepsScreenAndDoesNotRetry（'網路錯誤'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-007] admission_WhenExpiryQueryFails_KeepsScreenAndDoesNotRetry（'500'）
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedDuringReload_StillQueriesAfterReload
      AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-010] admission_WhenExpiredWhileLeavingAndLeaveFails_ShowsJoinPromptAndQueriesOnce
      AssertionError: expected "vi.fn()" to be called with arguments: [ { query: {} } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-TITLE-001、003] title_WhenAdmittedInBackground_ChangesUntilExpired
      AssertionError: expected '售票平台' to be '輪到你了｜售票平台' // Object.is equality
      Expected: "輪到你了｜售票平台"
      Received: "售票平台"
    Test Files  1 failed (1)
    Tests  13 failed | 224 passed (237)
    exit 1
    ```
  - GREEN：

    ```text
    == 2.3 GREEN（修正 500 測試的預期訊息：沿用後端 detail）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    Test Files  1 passed (1)
    Tests  237 passed (237)
    exit 0

    == 2.3 補強測試後 GREEN（重新載入期間歸零改走離頁失敗的重新載入）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    Test Files  1 passed (1)
    Tests  237 passed (237)
    exit 0
    ```
  - 還原驗證與 mutation：

    ```text
    == 2.3 還原驗證
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ git stash list
    stash@{0}: WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-001] admission_WhenAdmittedByPolling_ShowsRemainingInBothPlacesOutsideLiveRegion
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-002、003] admission_WhenAlreadyAdmittedOnLoad_ShowsActualRemainingInBothSteps
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenExpiredOnConfirmStep_ReturnsToJoinPromptAndKeepsSelections
      AssertionError: expected "vi.fn()" to be called with arguments: [ { query: {} } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] join_WhenStatusQueryFailsAfterJoining_ClearsExpiredPrompt
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenReloadAfterOrderFailureFindsExpired_ShowsExpiredPrompt
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenOrderRejectedByQueueAdmissionRequired_DoesNotRepeatExpiredPrompt
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenSalesClosedBeforeExpiredResult_ShowsSalesClosedOnly
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-005] admission_WhenStillAdmittedAfterElapsed_KeepsPurchaseAvailable
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedWhileSubmitting_QueriesOnceAfterFailure
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-007] admission_WhenExpiryQueryFails_KeepsScreenAndDoesNotRetry（'網路錯誤'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-007] admission_WhenExpiryQueryFails_KeepsScreenAndDoesNotRetry（'500'）
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'模式已關閉'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'已停售'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'回應沒有到期時間欄位'）
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenWaiting_ShowsNothing
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenEventIsNotQueueMode_ShowsNothingAndDoesNotQuery
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedDuringReload_StillQueriesAfterReload
      AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-010] admission_WhenExpiredWhileLeavingAndLeaveFails_ShowsJoinPromptAndQueriesOnce
      AssertionError: expected "vi.fn()" to be called with arguments: [ { query: {} } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-TITLE-001、003] title_WhenAdmittedInBackground_ChangesUntilExpired
      AssertionError: expected '售票平台' to be '輪到你了｜售票平台' // Object.is equality
      Expected: "輪到你了｜售票平台"
      Received: "售票平台"
    Test Files  1 failed (1)
    Tests  19 failed | 1 passed | 217 skipped (237)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (a7e0a2a0d894d862ffaae20bdb4fadf10f44900c)
    exit 0

    == mutation 2.3 mutation：isBusy 不含送出中
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from isBusy: () => submitting.value || loading.value, --to isBusy: () => loading.value, -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: isBusy: () => submitting.value || loading.value, -> isBusy: () => loading.value,
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedWhileSubmitting_QueriesOnceAfterFailure
      AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenOrderSucceedsAfterElapsed_DoesNotQueryAgain
      AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    Test Files  1 failed (1)
    Tests  2 failed | 18 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3 mutation：403 也顯示到期訊息
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from         errorMessage.value !== QUEUE_ADMISSION_REJECTED_MESSAGE --to         true -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation:         errorMessage.value !== QUEUE_ADMISSION_REJECTED_MESSAGE ->         true
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] admission_WhenOrderRejectedByQueueAdmissionRequired_DoesNotRepeatExpiredPrompt
      AssertionError: expected '入場資格已到期，請重新加入排隊' to be '' // Object.is equality
      - Expected
      + Received
      + 入場資格已到期，請重新加入排隊
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3 第二次補強後：isBusy 不含重新載入
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from isBusy: () => submitting.value || loading.value, --to isBusy: () => submitting.value, -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: isBusy: () => submitting.value || loading.value, -> isBusy: () => submitting.value,
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-006] admission_WhenElapsedDuringReload_StillQueriesAfterReload
      AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3：未限定販售中
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from queueStatus.value?.status === 'Admitted' && salesStatus.value === 'Open' --to queueStatus.value?.status === 'Admitted' -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: queueStatus.value?.status === 'Admitted' && salesStatus.value === 'Open' -> queueStatus.value?.status === 'Admitted'
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'已停售'）
      AssertionError: expected '輪到你了，請在時間內選位並送出訂單' to be '' // Object.is equality
      - Expected
      + Received
      + 輪到你了，請在時間內選位並送出訂單
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3：未限定熱門搶購模式
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from authStore.isAuthenticated && isQueueModeActive.value && queueStatus.value?.status === 'Admitted' --to authStore.isAuthenticated && queueStatus.value?.status === 'Admitted' -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: authStore.isAuthenticated && isQueueModeActive.value && queueStatus.value?.status === 'Admitted' -> authStore.isAuthenticated && queueStatus.value?.status === 'Admitted'
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'模式已關閉'）
      AssertionError: expected '輪到你了，請在時間內選位並送出訂單' to be '' // Object.is equality
      - Expected
      + Received
      + 輪到你了，請在時間內選位並送出訂單
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3：缺欄位時不視為沒有到期時間
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from (queueStatus.value.admissionExpiresAtUtc ?? null) --to queueStatus.value.admissionExpiresAtUtc -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: (queueStatus.value.admissionExpiresAtUtc ?? null) -> queueStatus.value.admissionExpiresAtUtc
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（'回應沒有到期時間欄位'）
      AssertionError: expected '輪到你了，請在時間內選位並送出訂單' to be '' // Object.is equality
      - Expected
      + Received
      + 輪到你了，請在時間內選位並送出訂單
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0

    == mutation 2.3：重新加入成功後不清除到期訊息
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 
        hasAdmissionExpiredDuringStay.value = false --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    mutation: 
        hasAdmissionExpiredDuringStay.value = false -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t countdown-hints
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-004] join_WhenStatusQueryFailsAfterJoining_ClearsExpiredPrompt
      AssertionError: expected '入場資格已到期，請重新加入排隊' to be '' // Object.is equality
      - Expected
      + Received
      + 入場資格已到期，請重新加入排隊
    Test Files  1 failed (1)
    Tests  1 failed | 19 passed | 217 skipped (237)
    結果：測試如預期失敗
    exit 0
    ```

## 3. 我的訂單

- [x] 3.1 新增 `HoldCountdown.vue` 並用於 `MyOrdersPage.vue`。預期 RED：列表沒有剩餘時間，文字斷言失敗。GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts`。
  - RED：（在修改正式程式碼之前執行）

    ```text
    == 3.1 RED（HoldCountdown 只輸出空內容的骨架，在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion
      AssertionError: expected '' to be '剩餘 09:30' // Object.is equality
      - Expected
      + Received
      - 剩餘 09:30
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-002] countdown_WhenElapsed_ShowsDeadlineReachedWithoutReloading
      AssertionError: expected '' to be '付款期限已到' // Object.is equality
      - Expected
      + Received
      - 付款期限已到
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（重新整理）
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（換頁）
      AssertionError: expected '' to be '剩餘 01:00' // Object.is equality
      - Expected
      + Received
      - 剩餘 01:00
    Test Files  1 failed (1)
    Tests  4 failed | 15 passed (19)
    exit 1
    ```
  - GREEN：

    ```text
    == 3.1 GREEN
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    Test Files  1 passed (1)
    Tests  19 passed (19)
    exit 0
    ```
  - 還原驗證與 mutation：

    ```text
    == 3.1 還原驗證
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/MyOrdersPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/MyOrdersPage.vue
    Saved working directory and index state WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ git stash list
    stash@{0}: WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-002] countdown_WhenElapsed_ShowsDeadlineReachedWithoutReloading
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（重新整理）
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（換頁）
      Error: Cannot call text on an empty DOMWrapper.
    Test Files  1 failed (1)
    Tests  4 failed | 15 passed (19)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (4318436567f5d01a3c95b7c8369d38b45f896071)
    exit 0

    == mutation 3.1：倒數在朗讀區域內
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/components/HoldCountdown.vue --from role="timer" --to role="status" -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    mutation: role="timer" -> role="status"
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion
      AssertionError: expected [ 'status', 'alert' ] to not include 'status'
    Test Files  1 failed (1)
    Tests  1 failed | 18 passed (19)
    結果：測試如預期失敗
    exit 0
    ```

## 4. 完成前檢查

- [x] 4.1 全套檢查：前端 `npx vitest run`、`npx vue-tsc -b --noEmit`、`npm run lint`；後端 `dotnet test`；`openspec validate countdown-hints`；`bash scripts/check-doc-paths.sh`。TDD：N/A（只執行檢查）。

    ```text
    $ docker compose exec -T web npx vitest run
    Test Files  61 passed (61)
    Tests  1107 passed (1107)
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
    == 4.1 openspec validate change
    $ openspec validate countdown-hints
    Change 'countdown-hints' is valid
    exit 0
    == 4.1 後端全套
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 91 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   644, Skipped:     0, Total:   644, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 882 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   312, Skipped:     0, Total:   312, Duration: 1 m 14 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1002, Skipped:     0, Total:  1002, Duration: 3 m 52 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```

- [x] 4.2 真實瀏覽器驗證：測試活動開啟熱門搶購模式，確認放行後的提示與倒數、重新整理後的剩餘時間、確認步驟、歸零後回到加入排隊且座位保留、背景分頁標題、我的訂單倒數、375px 寬度沒有新增橫向捲動。時間與狀態以頁面文字或 DB 核對。完成後把活動恢復原設定。TDD：N/A（人工驗證）。
  - 結果（2026-12-24，Chrome，以頁面文字與網路紀錄核對；測試活動為開發資料庫的「新春親子音樂會」）：
    - 準備方式：直接在開發資料庫開啟熱門搶購模式並新增一筆 `Waiting` 紀錄，由後端背景服務實際放行（放行後到期時間為放行時間加 300 秒）。沒有透過頁面輸入驗證碼。
    - 到期時間調為約 75 秒後重新載入：上方「剩餘時間 01:11」、結帳列「入場剩餘 01:11」；選 2 席後進入確認步驟，提示與「01:10」仍在。
    - 到期時間 `00:06:37.284Z`，網路紀錄在 `00:06:39.300Z` 查詢一次；畫面由確認步驟退回（網址移除 `step`）、顯示「入場資格已到期，請重新加入排隊」與加入排隊畫面。
    - 重新加入（加入排隊與等待中的回應以頁面內替換 `fetch` 模擬，放行後的狀態為後端實際回應）：再次入場後 VIP-5、VIP-6 仍為已選，顯示「04:29」。
    - 分頁標題：瀏覽器工具無法真正把分頁切到背景，以覆寫 `document.visibilityState` 模擬；放行後標題為「輪到你了｜售票平台」，回到前景恢復「售票平台」。真實背景分頁的降頻未實測。
    - 送出訂單後導向訂單明細，約 8 秒內沒有再查詢排隊狀態。
    - 我的訂單：待付款訂單顯示「剩餘 09:45」，2 秒後「剩餘 09:43」；已付款與已取消沒有倒數。倒數歸零未實測，由 MOP 測試涵蓋。
    - 375px 寬 iframe：活動頁與我的訂單的頁面寬度都等於可視寬度（360／360，已扣除捲軸），頁面沒有橫向捲動；訂單表格內部的橫向捲動是既有情況（待辦第 5 項）。
    - 已恢復：熱門搶購模式關閉、測試用排隊紀錄刪除、相關快取清除；測試訂單留待保留期限到期自動取消。
- [x] 4.3 hardener 最終檢查：對照 `.claude/skills/hardener/SKILL.md` 記錄結果。TDD：發現缺少的防禦分支時先補 RED。
  - 結果：沒有缺少的防禦分支，未修改程式碼。
    - 參數驗證：沒有新增輸入。
    - Entity 存在性：沒有排隊紀錄時回傳 `null`（PQ-STATUS-010 涵蓋）；活動不存在沿用既有處理。
    - 狀態機：只有推導後為 `Admitted` 才帶到期時間，到期時間等於現在視為逾時。
    - `CancellationToken`：Handler 沿用既有傳遞，沒有新增 I/O。
    - 並發：Handler 唯讀。前端以 `isRefreshingQueueStatus` 避免重疊查詢，送出中與重新載入中延後，每個到期時間只查一次，卸載時取消計時。
    - 例外邊界：查詢失敗由 `refreshQueueStatus` 處理並顯示訊息，不重試（BW-ADMISSION-007）。
    - 日誌：沒有新增日誌。
- [x] 4.5 審查修正：對抗式審查第 1 輪發現到期查詢失敗會蓋掉載入失敗的「重試」（blocking），以及訂單成立後留在本頁會誤顯示到期訊息（建議）。先補測試取得 RED 再修正。
  - RED（在修改正式程式碼之前執行；當時測試編號為 011、012，與既有 scenario 重號，之後改為 012、013）：

    ```text
    == 4.5 RED（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-011] admission_WhenExpiryQueryFailsAfterLoadFailure_KeepsLoadErrorAndRetry
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to contain '載入活動資訊失敗'
      Expected: "載入活動資訊失敗"
      Received: "API 請求失敗（狀態碼 500）"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-012] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'導向訂單明細失敗'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-012] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'離頁途中成立、離頁失敗'）
      AssertionError: expected '入場資格已到期，請重新加入排隊' to be '' // Object.is equality
      - Expected
      + Received
      + 入場資格已到期，請重新加入排隊
    Test Files  1 failed (1)
    Tests  3 failed | 237 passed (240)
    exit 1
    ```

  - GREEN 第一次執行時 012 的最後一段仍失敗：測試讓排隊狀態回 500，既有 `toErrorMessage` 對沒有 `detail` 的 `ApiError` 顯示「API 請求失敗（狀態碼 500）」，斷言卻期待「查詢排隊狀態失敗」。改為網路錯誤後通過，正式程式碼未因此修改：

    ```text
    == 4.5b GREEN
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    Test Files  1 passed (1)
    Tests  240 passed (240)
    exit 0
    ```

  - 還原驗證與 mutation：

    ```text
    == 4.5b 還原驗證
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-01[23]
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ git stash list
    stash@{0}: WIP on feature/countdown-hints: b57bd6d 合併：quick-pick-scroll-to-seat（自動選位後捲到抽中的座位）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-01[23]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-012] admission_WhenExpiryQueryFailsAfterLoadFailure_KeepsLoadErrorAndRetry
      AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'導向訂單明細失敗'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'離頁途中成立、離頁失敗'）
      Error: Cannot call text on an empty DOMWrapper.
    Test Files  1 failed (1)
    Tests  3 failed | 237 skipped (240)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (fe77ec769caa8d54ecea1f136a1f9ff3b87c623d)
    exit 0
    == mutation 4.5b 查詢失敗一律覆蓋載入錯誤
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from if (!isShowingLoadError) showPageError --to showPageError -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    mutation: if (!isShowingLoadError) showPageError -> showPageError
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-012] admission_WhenExpiryQueryFailsAfterLoadFailure_KeepsLoadErrorAndRetry
      AssertionError: expected '查詢排隊狀態失敗' to contain '載入活動資訊失敗'
      Expected: "載入活動資訊失敗"
      Received: "查詢排隊狀態失敗"
    Test Files  1 failed (1)
    Tests  1 failed | 22 passed | 217 skipped (240)
    結果：測試如預期失敗
    exit 0
    == mutation 4.5b 重試中的查詢失敗不顯示
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from isLoadFailed.value && errorMessage.value !== '' --to isLoadFailed.value -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    mutation: isLoadFailed.value && errorMessage.value !== '' -> isLoadFailed.value
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-012] admission_WhenExpiryQueryFailsAfterLoadFailure_KeepsLoadErrorAndRetry
      Error: Cannot call text on an empty DOMWrapper.
    Test Files  1 failed (1)
    Tests  1 failed | 22 passed | 217 skipped (240)
    結果：測試如預期失敗
    exit 0
    == mutation 4.5b 下單後仍顯示到期
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from     isAdmissionUsedByOrder = true --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    mutation:     isAdmissionUsedByOrder = true ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'導向訂單明細失敗'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'離頁途中成立、離頁失敗'）
      AssertionError: expected '入場資格已到期，請重新加入排隊' to be '' // Object.is equality
      - Expected
      + Received
      + 入場資格已到期，請重新加入排隊
    Test Files  1 failed (1)
    Tests  2 failed | 21 passed | 217 skipped (240)
    結果：測試如預期失敗
    exit 0
    == mutation 4.5b 重新加入後不重設
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from     isAdmissionUsedByOrder = false --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    mutation:     isAdmissionUsedByOrder = false ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'導向訂單明細失敗'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 入場資格倒數（countdown-hints） > [BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（'離頁途中成立、離頁失敗'）
      AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
      - Expected
      + Received
      - 入場資格已到期，請重新加入排隊
    Test Files  1 failed (1)
    Tests  2 failed | 21 passed | 217 skipped (240)
    結果：測試如預期失敗
    exit 0
    ```

  - 重構：N/A。修正後重跑全套前端檢查（後端自 4.1 後沒有修改）：

    ```text
    $ docker compose exec -T web npx vitest run
    Test Files  61 passed (61)
    Tests  1110 passed (1110)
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
    ```

  - hardener 補充：這次只改前端的錯誤顯示條件，沒有新增 I/O、資源或輸入，沒有缺少的防禦分支。
- [x] 4.4 審查：`strict-reviewer` 與全新的對抗式 subagent 依序執行，都沒有 blocking。TDD：N/A。
  - 第 1 輪：`strict-reviewer` PASS；對抗式審查 FAIL（1 項 blocking，已於 4.5 修正）。
  - 第 2 輪：`strict-reviewer` PASS，建議釐清「已用於成立訂單」的說法，已改為「停留期間已收到下單成功的回應」；對抗式審查 PASS，2 項非 blocking（極端競態下多一句到期訊息、403 分支的測試缺口）記入 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`。
  - 4.5 的兩條路徑只有元件測試，沒有瀏覽器實測。
