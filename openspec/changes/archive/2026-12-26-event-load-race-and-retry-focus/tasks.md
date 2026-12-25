## 1. 活動詳情頁的過期回應

- [x] 1.1 重疊的載入只採用最近一次（BW-LOAD-RACE-001、002、003、004、010）
  - 測試（`EventDetailPage.test.ts`）：離頁失敗觸發的載入 A 尚未回應時，另一筆訂單 409 觸發載入 B 並成功；A 之後失敗／成功（舊座位）；下單失敗的載入 A 尚未回應時離頁失敗觸發 B，B 先後於 A 回應，失效座位依 B 移除且完成前「下一步」不可按；較早的載入先成功、最近一次失敗，並斷言較早的載入回應後仍為載入中；較早的載入停在排隊狀態查詢時被取代。
  - 預期 RED：001 出現載入失敗與「重試」；002 顯示舊座位；003 依 A 的舊資料判斷，或在 B 完成前解除送出鎖；004 畫面採用 A 的資料，且載入中提前結束；010 較早的載入結束載入中並解除送出鎖。
  - 實作：`loadData()` 加序號；過期時等待並回傳最近一次載入的結果。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式程式碼修改前，`-t "BW-LOAD-RACE|BW-ORDER-UNKNOWN-010"`）。010 第一個斷言即「載入中提前結束」。同一次執行中改寫後的 6 個 BW-ORDER-UNKNOWN-010 測試通過。
    ```text
           × [BW-LOAD-RACE-001] reload_WhenEarlierOneFailsLater_DoesNotShowLoadError 101ms
           × [BW-LOAD-RACE-002] reload_WhenEarlierOneSucceedsLater_KeepsNewerSeats 83ms
           × [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較早的先回應） 90ms
           × [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較新的先回應） 74ms
           × [BW-LOAD-RACE-004] reload_WhenLatestFailsAfterEarlierSucceeds_KeepsPreviousDataAndShowsRetry 77ms
           × [BW-LOAD-RACE-010] reload_WhenSupersededWhileWaitingForQueueStatus_StaysLoading 79ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-001] reload_WhenEarlierOneFailsLater_DoesNotShowLoadError
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-002] reload_WhenEarlierOneSucceedsLater_KeepsNewerSeats
    AssertionError: expected 'A 區 1 號，可選' to contain '保留中'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較早的先回應）
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較新的先回應）
    AssertionError: expected 2 to be 1 // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-004] reload_WhenLatestFailsAfterEarlierSucceeds_KeepsPreviousDataAndShowsRetry
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-010] reload_WhenSupersededWhileWaitingForQueueStatus_StaysLoading
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  6 failed | 6 passed | 347 skipped (359)
    ```
    - GREEN（整個測試檔）：
    ```text
     Test Files  1 passed (1)
          Tests  359 passed (359)
    ```
    - 重構：N/A。
    - 改寫既有測試：`retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep` 與 `retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop`（加入成功、結果不明）原本靠「較早的載入在較新的載入成功後才失敗」產生「重試」按鈕，新規格下被取代的載入不顯示失敗。改為第二筆訂單結果不明之後才回報離頁失敗，讓尚未回應的重新同步本身是最近一次載入；之後按「下一步」或加入排隊，重新同步失敗、按「重試」。斷言不變（不再出現未收到下單結果、顯示一般移除說明、確認步驟剩 1 席）。輔助函式 `mountWithPendingReloadAndSecondUnknownOrder`／`failStaleReloadThenRetry` 改為 `mountWithSecondUnknownOrderThenPendingResync`／`failResyncThenRetry`；另加 `selectAllSeatsWhileLeaving`（離頁途中網址仍停在確認步驟，再選座位直接進入確認步驟）。
    - 還原驗證：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-LOAD-RACE
           × [BW-LOAD-RACE-001] reload_WhenEarlierOneFailsLater_DoesNotShowLoadError 315ms
           × [BW-LOAD-RACE-002] reload_WhenEarlierOneSucceedsLater_KeepsNewerSeats 108ms
           × [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較早的先回應） 98ms
           × [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較新的先回應） 85ms
           × [BW-LOAD-RACE-004] reload_WhenLatestFailsAfterEarlierSucceeds_KeepsPreviousDataAndShowsRetry 94ms
           × [BW-LOAD-RACE-010] reload_WhenSupersededWhileWaitingForQueueStatus_StaysLoading 95ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-001] reload_WhenEarlierOneFailsLater_DoesNotShowLoadError
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-002] reload_WhenEarlierOneSucceedsLater_KeepsNewerSeats
    AssertionError: expected 'A 區 1 號，可選' to contain '保留中'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較早的先回應）
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（較新的先回應）
    AssertionError: expected 2 to be 1 // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-004] reload_WhenLatestFailsAfterEarlierSucceeds_KeepsPreviousDataAndShowsRetry
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-010] reload_WhenSupersededWhileWaitingForQueueStatus_StaysLoading
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  6 failed | 353 skipped (359)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (49fc758148cc036711232b2e6d87900968e1ea22)
    ```
- [x] 1.2 重新同步後仍顯示「未收到下單結果」（BW-LOAD-RACE-005、007、008、009、011、012、013）
  - 測試：第一筆訂單成立後離頁途中，第二筆訂單結果不明且畫面為加入排隊；離頁失敗觸發重新載入成功後，頂端仍有該訊息且只出現一次；重新載入得知排隊模式已關閉時，訊息在結帳列；重新載入期間重新加入排隊成功時，不再出現該訊息；期間驗證碼錯誤時兩則訊息都在。
  - 預期 RED：重新載入後頂端與結帳列都沒有訊息；009 只有驗證碼錯誤、缺少未收到下單結果；008 為保護，以 mutate（一律補回）證明能失敗。
  - 實作：`resyncAfterFailedLeave()` 載入後依 design 決策 4 補回訊息。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（1.1 已完成、本 task 正式程式碼修改前，`-t BW-LOAD-RACE`）。005、007：重新同步後訊息消失；009：只剩驗證碼錯誤。008 為守門測試，本次即通過，另以 mutate 證明。
    ```text
           × [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce 106ms
           × [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar 134ms
           × [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages 121ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  3 failed | 7 passed | 353 skipped (363)
    ```
    - GREEN（整個測試檔）：
    ```text
     Test Files  1 passed (1)
          Tests  363 passed (363)
    ```
    - 重構：N/A。
    - 還原驗證（`restore` 會一併移除同檔尚未 commit 的 1.1 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-00[5789]'
           × [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce 326ms
           × [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar 142ms
           × [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages 113ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  3 failed | 1 passed | 359 skipped (363)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (dac39e61c5aae94a6c2b3446f2a0cade02786a99)
    ```
    - mutate（只移除本 task 的補回呼叫）：
    ```text
    mutation:   restoreUnknownOrderMessage(messageAtTop) ->   void messageAtTop
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-00[5789]'
           × [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce 336ms
           × [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar 140ms
           × [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages 119ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  3 failed | 1 passed | 359 skipped (363)
    結果：測試如預期失敗
    ```
    - mutate（守門 008：改為一律補回）：
    ```text
    mutation: !isOrderResultUnknown || !messageBeforeLoad -> !messageBeforeLoad
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-00[5789]'
           × [BW-LOAD-RACE-008] resync_WhenRejoinedMeanwhile_DoesNotBringMessageBack 153ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-008] resync_WhenRejoinedMeanwhile_DoesNotBringMessageBack
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"
     Test Files  1 failed (1)
          Tests  1 failed | 3 passed | 359 skipped (363)
    結果：測試如預期失敗
    ```
    - 審查後補測（005：保留「已從選擇中移除」的說明）；現況已符合，RED N/A，以 mutate 證明能失敗：
    ```text
    mutation: messageBeforeLoad.includes(REMOVED_BY_UNKNOWN_ORDER_NOTE) -> false
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE'
           × [BW-LOAD-RACE-005] resync_AfterUnknownOrderRemovedSelections_KeepsRemovalNote 112ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-005] resync_AfterUnknownOrderRemovedSelections_KeepsRemovalNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  1 failed | 19 passed | 376 skipped (396)
    結果：測試如預期失敗
    ```
    - 審查後補測（005：重新同步載入失敗時，載入錯誤、「重試」與「未收到下單結果」並存）；現況已符合，RED N/A。mutate 把 `await loadData()` 與下一行 `restoreUnknownOrderMessage(messageAtTop)` 改成 `if (await loadData()) restoreUnknownOrderMessage(messageAtTop)`：
    ```text
    mutation:   await loadData()
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE'
           × [BW-LOAD-RACE-005] resync_WhenLoadFails_ShowsLoadErrorRetryAndMessage 99ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-005] resync_WhenLoadFails_ShowsLoadErrorRetryAndMessage
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to contain 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…'
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500）"
     Test Files  1 failed (1)
          Tests  1 failed | 19 passed | 376 skipped (396)
    結果：測試如預期失敗
    ```
    - 對抗式審查後修正（BW-LOAD-RACE-011）：重新同步期間才移到頂端的「未收到下單結果」，會被載入失敗或排隊查詢失敗蓋掉。RED（修改 `EventDetailPage.vue` 前，`docker compose exec -T web npx vitest run --no-color src/pages/buyer/EventDetailPage.test.ts -t "BW-LOAD-RACE-011"`；同一命令的第一次執行因測試前置斷言找錯元素而失敗，不採計）：
    ```text
           × [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'載入失敗'） 579ms
           × [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'排隊查詢失敗'） 352ms
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to contain 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…'
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500）"
     Test Files  1 failed (1)
          Tests  2 failed | 398 skipped (400)
    ```
    - GREEN（同一命令）：
    ```text
     Test Files  1 passed (1)
          Tests  2 passed | 398 skipped (400)
    ```
    - 重構：N/A。
    - mutate（還原驗證：不追蹤同步期間的訊息）：
    ```text
    mutation: latestUnknownMessageAtTop = message -> void message
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/composables/useRetryFocus.ts && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-0(05|07|08|09|11)'
           × [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'載入失敗'） 395ms
           × [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'排隊查詢失敗'） 382ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'載入失敗'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（'排隊查詢失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to contain 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…'
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500）"
        6967|       expect(pageError(wrapper).text()).toContain(`${LOAD_FAILED} ${OR…
     Test Files  1 failed (1)
          Tests  2 failed | 7 passed | 392 skipped (401)
    結果：測試如預期失敗
    ```
    - 第二次對抗式審查後修正（BW-LOAD-RACE-012、013）：結帳列重新出現時，已移到頂端的訊息沒有改到結帳列；買家在同步期間關閉的訊息會再出現。原測試 `resync_WhenCheckoutBarReturnsAfterMessageMoved_ShowsMessageOnce` 只斷言次數、沒斷言位置，改為 012 並取代。RED（修改 `EventDetailPage.vue` 前，`docker compose exec -T web npx vitest run --no-color src/pages/buyer/EventDetailPage.test.ts -t "BW-LOAD-RACE-01[123]"`；失敗處已有斷言目標畫面，不是環境錯誤）：
    ```text
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'） 337ms
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'） 314ms
           × [BW-LOAD-RACE-013] resync_WhenBuyerClosedMessageMeanwhile_DoesNotBringItBack 303ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'）
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-013] resync_WhenBuyerClosedMessageMeanwhile_DoesNotBringItBack
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  3 failed | 2 passed | 398 skipped (403)
    ```
    - GREEN（同檔 `-t "BW-LOAD-RACE"`）：
    ```text
     Test Files  1 passed (1)
          Tests  27 passed | 376 skipped (403)
    ```
    - 重構：訊息變數移到函式外並簡化指派；重跑見 5.2。
    - mutate（頂端已有訊息就直接返回）：
    ```text
    mutation: if (!hasCheckoutArea.value) return -> return
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-01[123]'
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'） 395ms
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'） 362ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'）
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 3 passed | 398 skipped (403)
    結果：測試如預期失敗
    ```
    - mutate（不從頂端移除）：
    ```text
    mutation: errorMessage.value = errorMessage.value.replace(message, '').trim() -> void message
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-01[123]'
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'） 375ms
           × [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'） 345ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'排隊模式已關閉'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（'已取得入場資格'）
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 3 passed | 398 skipped (403)
    結果：測試如預期失敗
    ```
    - mutate（關閉時不清除記住的訊息）：
    ```text
    mutation: @close="dismissPageError" -> @close="errorMessage = ''"
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-01[123]'
           × [BW-LOAD-RACE-013] resync_WhenBuyerClosedMessageMeanwhile_DoesNotBringItBack 340ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-013] resync_WhenBuyerClosedMessageMeanwhile_DoesNotBringItBack
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 4 passed | 398 skipped (403)
    結果：測試如預期失敗
    ```
    - strict-reviewer 建議後修正（BW-LOAD-RACE-009）：同步期間關閉的是其他錯誤時，不應連帶取消補回「未收到下單結果」。RED（修改 `EventDetailPage.vue` 前，`npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE'`；頂端訊息不存在，即該訊息沒有補回）：
    ```text
           × [BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack 93ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 27 passed | 376 skipped (404)
    ```
    - GREEN（同一命令）：
    ```text
     Test Files  1 passed (1)
          Tests  28 passed | 376 skipped (404)
    ```
    - mutate（關閉任何錯誤都清除記住的訊息；輸出省略略過與通過的測試名稱）：
    ```text
    mutation: if (errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) latestUnknownMessageAtTop = '' -> latestUnknownMessageAtTop = ''
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE'
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (404 tests | 1 failed | 376 skipped) 3656ms
           × [BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack 96ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:7082:32
        7080|       await finishResync()
        7081|
        7082|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                ^
        7083|     })
        7084|   })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 27 passed | 376 skipped (404)
       Start at  20:58:15
       Duration  11.37s (transform 5.77s, setup 0ms, import 7.02s, tests 3.66s, environment 554ms)
    結果：測試如預期失敗
    ```
- [x] 1.3 離開活動頁後不再送出請求（BW-LOAD-RACE-006）
  - 測試：載入進行中卸載，三項查詢之後成功（熱門搶購且需實名、已登入），斷言沒有查詢排隊與實名狀態；加入排隊的請求進行中卸載（之後成功、驗證碼錯誤各一），以及結果不明的重新查詢進行中卸載，斷言沒有換發驗證碼。每個情境先以未卸載的對照確認會送出這些請求。
  - 預期 RED：卸載後仍多出排隊狀態、實名狀態、驗證碼請求。
  - 實作：載入回應後與 `refreshCaptcha()` 開頭檢查是否已卸載。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（`-t BW-LOAD-RACE-006`）。卸載後仍送出查詢／換發驗證碼；未卸載的對照組通過。
    ```text
           × [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true） 33ms
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'） 104ms
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'） 98ms
           × [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true） 43ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'）
    AssertionError: isLeft=true: expected "vi.fn()" to be called +0 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     Test Files  1 failed (1)
          Tests  4 failed | 2 passed | 363 skipped (369)
    ```
    - GREEN（整個測試檔）：
    ```text
     Test Files  1 passed (1)
          Tests  369 passed (369)
    ```
    - 重構：N/A。
    - 還原驗證（`restore` 會一併移除同檔尚未 commit 的 1.1、1.2 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-006'
           × [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true） 26ms
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'） 100ms
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'） 77ms
           × [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true） 38ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'）
    AssertionError: isLeft=true: expected "vi.fn()" to be called +0 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     Test Files  1 failed (1)
          Tests  4 failed | 2 passed | 363 skipped (369)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (d3e9537ff52cfb9e1d6aed78481fb3404bed47c9)
    ```
    - mutate（移除載入回應後的卸載檢查）：
    ```text
    mutation: if (isUnmounted) return isRefreshed -> void isUnmounted
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-006'
           × [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true） 25ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     Test Files  1 failed (1)
          Tests  1 failed | 5 passed | 363 skipped (369)
    結果：測試如預期失敗
    ```
    - mutate（移除 `refreshCaptcha` 內的卸載檢查，`--from` 為 `if (isUnmounted) return` 與下一行 `await loadCaptcha()`）：
    ```text
    mutation: if (isUnmounted) return
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-LOAD-RACE-006'
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'） 102ms
           × [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'） 77ms
           × [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true） 35ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（'驗證碼錯誤'）
    AssertionError: isLeft=true: expected "vi.fn()" to be called +0 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     Test Files  1 failed (1)
          Tests  3 failed | 3 passed | 363 skipped (369)
    結果：測試如預期失敗
    ```
    - 審查後補測（006：加入結果不明的重新查詢在卸載後失敗）；現況已符合，RED N/A。mutate 移除 `refreshCaptcha()` 的 `if (isUnmounted) return`：
    ```text
    mutation:   if (isUnmounted) return
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'unknownJoinRequery'
           × [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true／'成功'） 61ms
           × [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true／'失敗'） 64ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true／'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 離開活動頁後不再送出請求（BW-LOAD-RACE-006） > [BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=true／'失敗'）
    AssertionError: expected "vi.fn()" to be called +0 times, but got 1 times
     Test Files  1 failed (1)
          Tests  2 failed | 2 passed | 392 skipped (396)
    結果：測試如預期失敗
    ```

## 2. 排隊狀態的過期查詢

- [x] 2.1 下單有結果後，捨棄較早送出的查詢（BW-QUEUE-STALE-001、002、003、004、007、008、BW-ADMISSION-016）
  - 測試：下單前送出的到期查詢，在訂單成立但導向明細失敗、結果不明、403 `QueueAdmissionRequired` 之後才回 `Admitted`，斷言立即再查一次並依 `Expired` 顯示加入排隊畫面；較早的查詢失敗時同樣再查一次且不顯示查詢失敗；較晚回 `Expired` 時不再多查；下單途中到期後重新加入、舊輪詢較晚回 `Admitted`，新資格到期時顯示「入場資格已到期」；重新查詢也失敗時共查詢兩次；卸載與登入失效後不重新查詢。
  - 預期 RED：沒有第二次查詢，畫面停在選位；新資格到期時沒有說明。008 為保護，以 mutate 證明能失敗。
  - 實作：依 design 決策 2 修改 `queryQueueStatus()`，403 `QueueAdmissionRequired` 分支遞增下單序號；BW-ADMISSION-016 的既有測試依新情境調整。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（`-t "BW-QUEUE-STALE|BW-ADMISSION-016"`）。001、002、003、007 與兩個 016：沒有第三次查詢；004：較早的輪詢回應 Admitted 後，新資格到期沒有提示。008 為守門測試，本次即通過，另以 mutate 證明。
    ```text
           × [BW-ADMISSION-016][BW-QUEUE-STALE-001] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 276ms
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 79ms
           × [BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersAdmittedAfterAdmissionRejected_QueriesAgain 65ms
           × [BW-QUEUE-STALE-003] queueStatus_WhenEarlierQueryFailsAfterUnknownOrder_QueriesAgainSilently 63ms
           × [BW-QUEUE-STALE-004] expiredPrompt_WhenPollFromBeforeUnknownOrderAdmitsAfterRejoin_ShowsOnNextExpiry 102ms
           × [BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery 63ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016][BW-QUEUE-STALE-001] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersAdmittedAfterAdmissionRejected_QueriesAgain
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-003] queueStatus_WhenEarlierQueryFailsAfterUnknownOrder_QueriesAgainSilently
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-004] expiredPrompt_WhenPollFromBeforeUnknownOrderAdmitsAfterRejoin_ShowsOnNextExpiry
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to contain '入場資格已到期，請重新加入排隊'
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     Test Files  1 failed (1)
          Tests  6 failed | 4 passed | 367 skipped (377)
    ```
    - GREEN（整個測試檔）：
    ```text
     Test Files  1 passed (1)
          Tests  377 passed (377)
    ```
    - 重構：N/A。
    - 改寫既有測試：兩個 `[BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmitted...` 原本在較早查詢回應 `Admitted` 後推進 13 秒，靠下一次到期查詢才得知 `Expired`。新規格改為立即重新查詢：斷言改為不推進時間就已查 3 次並顯示加入排隊畫面，再推進 13 秒確認沒有額外查詢；原有「不顯示入場資格已到期」斷言保留。
    - 還原驗證（`restore` 會一併移除同檔尚未 commit 的 1.x 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE|BW-ADMISSION-016'
           × [BW-ADMISSION-016][BW-QUEUE-STALE-001] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 247ms
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 78ms
           × [BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersAdmittedAfterAdmissionRejected_QueriesAgain 55ms
           × [BW-QUEUE-STALE-003] queueStatus_WhenEarlierQueryFailsAfterUnknownOrder_QueriesAgainSilently 65ms
           × [BW-QUEUE-STALE-004] expiredPrompt_WhenPollFromBeforeUnknownOrderAdmitsAfterRejoin_ShowsOnNextExpiry 98ms
           × [BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery 56ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016][BW-QUEUE-STALE-001] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersAdmittedAfterAdmissionRejected_QueriesAgain
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-003] queueStatus_WhenEarlierQueryFailsAfterUnknownOrder_QueriesAgainSilently
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-004] expiredPrompt_WhenPollFromBeforeUnknownOrderAdmitsAfterRejoin_ShowsOnNextExpiry
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to contain '入場資格已到期，請重新加入排隊'
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
     Test Files  1 failed (1)
          Tests  6 failed | 4 passed | 367 skipped (377)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (9d1d0abe29789ad23c66fbed62c0df0e4437328c)
    ```
    - mutate（守門 008：移除卸載條件）：
    ```text
    mutation: && !isUnmounted && authStore.isAuthenticated -> && authStore.isAuthenticated
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE|BW-ADMISSION-016'
           × [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'離開活動頁'／'Admitted'） 59ms
           × [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'離開活動頁'／'失敗'） 61ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'離開活動頁'／'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'離開活動頁'／'失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 3 times
     Test Files  1 failed (1)
          Tests  2 failed | 8 passed | 367 skipped (377)
    結果：測試如預期失敗
    ```
    - mutate（守門 008：移除登入條件）：
    ```text
    mutation: && !isUnmounted && authStore.isAuthenticated -> && !isUnmounted
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE|BW-ADMISSION-016'
           × [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'登入失效'／'Admitted'） 68ms
           × [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'登入失效'／'失敗'） 66ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'登入失效'／'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（'登入失效'／'失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 3 times
     Test Files  1 failed (1)
          Tests  2 failed | 8 passed | 367 skipped (377)
    結果：測試如預期失敗
    ```
    - 審查後補測（001、002：較早送出的查詢回 `Expired` 時直接採用、不再查詢）；現況已符合，RED N/A，以 mutate 證明能失敗：
    ```text
    mutation: latestStatus.status === 'Admitted' && isOutdatedByOrder() -> isOutdatedByOrder()
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE'
           × [BW-QUEUE-STALE-001][BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersExpired_IsUsedWithoutRequery（'結果不明'） 95ms
           × [BW-QUEUE-STALE-001][BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersExpired_IsUsedWithoutRequery（'403 QueueAdmissionRequired'） 68ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-001][BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersExpired_IsUsedWithoutRequery（'結果不明'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-001][BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersExpired_IsUsedWithoutRequery（'403 QueueAdmissionRequired'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 3 times
     Test Files  1 failed (1)
          Tests  2 failed | 13 passed | 381 skipped (396)
    結果：測試如預期失敗
    ```
- [x] 2.2 加入成功後移除查詢失敗的訊息（BW-QUEUE-STALE-005、006、009）
  - 測試：加入請求進行中第一次狀態查詢失敗，加入成功後頂端沒有訊息，加入結果不明但查得 `Waiting` 或 `Admitted` 時亦同；查詢失敗與載入失敗使用同一個沒有 `detail` 的 502 錯誤，頂端為載入失敗與「重試」時，加入成功後仍保留。
  - 預期 RED：005、009 頂端仍有查詢失敗訊息；006 為防止誤刪的保護，現況已符合，以 mutate（改成直接清空、改成比對文字，各一次）證明能失敗。
  - 實作：依 design 決策 3。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（`-t "BW-QUEUE-STALE-00[569]"`）。005、009：頂端仍有查詢失敗訊息。006 為守門測試，本次即通過，另以 mutate 證明。
    ```text
           × [BW-QUEUE-STALE-005] join_WhenEarlierQueryHadFailed_RemovesQueryError 194ms
           × [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Waiting） 47ms
           × [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Admitted） 64ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-005] join_WhenEarlierQueryHadFailed_RemovesQueryError
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Waiting）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Admitted）
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  3 failed | 1 passed | 377 skipped (381)
    ```
    - GREEN（整個測試檔）：
    ```text
     Test Files  1 passed (1)
          Tests  381 passed (381)
    ```
    - 重構：N/A。
    - 006 的觸發方式：加入排隊請求進行中時，畫面上沒有按鈕或可走到的流程能再觸發一次載入（加入畫面時沒有「重試」，下單與離頁重新同步需要已入場的訂單），測試以 `wrapper.vm.loadData()` 直接觸發重新載入。
    - 還原驗證（`restore` 會一併移除同檔尚未 commit 的 1.x、2.1 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-00[569]'
           × [BW-QUEUE-STALE-005] join_WhenEarlierQueryHadFailed_RemovesQueryError 227ms
           × [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Waiting） 69ms
           × [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Admitted） 86ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-005] join_WhenEarlierQueryHadFailed_RemovesQueryError
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Waiting）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（Admitted）
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  3 failed | 1 passed | 377 skipped (381)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (f23422cb5daf3c3535f32405fbcec384d7539d50)
    ```
    - mutate（守門 006：改成直接清空）：
    ```text
    mutation: if (isShowingQueueQueryError) errorMessage.value = '' -> errorMessage.value = ''
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-00[569]'
           × [BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError 70ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 3 passed | 377 skipped (381)
    結果：測試如預期失敗
    ```
    - mutate（守門 006：改成比對文字）：
    ```text
    mutation: if (isShowingQueueQueryError) errorMessage.value = '' -> if (errorMessage.value === 'API 請求失敗（狀態碼 502）') errorMessage.value = ''
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-00[569]'
           × [BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError 76ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 3 passed | 377 skipped (381)
    結果：測試如預期失敗
    ```
    - 對抗式審查後修正（005）：加入前送出的查詢因下單有結果而重查、重查又失敗時，等待畫面頂端留下查詢失敗訊息。原因是重查重新記錄加入次數；改為沿用第一次查詢的次數。
    - RED（修改正式程式碼前）：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-005'`
    ```text
           × [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError 566ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain 'API 請求失敗（狀態碼 500）'
    Expected: "API 請求失敗（狀態碼 500）"
    Received: "API 請求失敗（狀態碼 500）Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6989:34
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 395 skipped (397)
    ```
    - GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts`；重構 N/A。
    ```text
     Test Files  1 passed (1)
          Tests  397 passed (397)
    ```
    - mutate（失敗分支的重查不沿用加入次數）：
    ```text
    mutation:     if (isOutdatedByOrder()) return queryQueueStatus(isAfterJoining, sentJoinCount) ->     if (isOutdatedByOrder()) return queryQueueStatus(isAfterJoining)
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-005'
           × [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError 598ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain 'API 請求失敗（狀態碼 500）'
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 395 skipped (397)
    結果：測試如預期失敗
    ```
    - mutate（`Admitted` 分支的重查不沿用加入次數；此時測試已參數化為兩種較早回應）：
    ```text
    mutation: === 'Admitted' && isOutdatedByOrder()) return queryQueueStatus(isAfterJoining, sentJoinCount) -> === 'Admitted' && isOutdatedByOrder()) return queryQueueStatus(isAfterJoining)
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue && npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 'BW-QUEUE-STALE-005'
           × [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError（較早的查詢：'Admitted'） 338ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError（較早的查詢：'Admitted'）
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain 'API 請求失敗（狀態碼 500）'
     Test Files  1 failed (1)
          Tests  1 failed | 2 passed | 395 skipped (398)
    結果：測試如預期失敗
    ```

## 3. 重試後的焦點

- [x] 3.1 買家頁面（BW-RETRY-FOCUS-001、002、003、004、005）
  - 測試：以 `attachTo: document.body` 掛載活動列表與活動詳情，聚焦「重試」後按下；分別驗證再次失敗（按鈕未停用）、成功、活動不存在、活動不存在且下單結果不明、等待期間焦點已移到其他元素；並斷言 `focus` 以 `preventScroll: true` 呼叫。
  - 預期 RED：`document.activeElement` 為 `body`；004 為防止搶焦點的保護，以 mutate 證明能失敗。
  - 實作：新增 `composables/useRetryFocus.ts`，套用於兩頁。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/buyer` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（`npx vitest run src/pages/buyer -t BW-RETRY-FOCUS`；正式程式碼修改前）。001、002、003、005 因焦點停在 `body`／沒有「找不到活動」可聚焦區塊而失敗；004 為守門測試，本次即通過，另以 mutate 證明。
    ```text
         × [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesNewRetryButton 176ms
         × [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesPageHeading 35ms
           × [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesEnabledRetryButton 179ms
           × [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesEventTitle 113ms
           × [BW-RETRY-FOCUS-003] retry_WhenEventNotFound_FocusesNotFoundBlock 36ms
           × [BW-RETRY-FOCUS-005] retry_WhenNotFoundAfterUnknownOrder_FocusesMessage 103ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesEnabledRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-46b58d62 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesEventTitle
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <h1 data-v-46b58d62></h1> // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-003] retry_WhenEventNotFound_FocusesNotFoundBlock
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-005] retry_WhenNotFoundAfterUnknownOrder_FocusesMessage
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <transition-stub …(8)>…(1)</transition-stub> // Object.is equality
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）重試後的焦點 > [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-88480363 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）重試後的焦點 > [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesPageHeading
    AssertionError: expected <body>…(2)</body> to be <h1 data-v-88480363></h1> // Object.is equality
     Test Files  2 failed | 7 skipped (9)
          Tests  6 failed | 2 passed | 621 skipped (629)
    ```
    - GREEN（`npx vitest run src/pages/buyer`）：
    ```text
     Test Files  9 passed (9)
          Tests  629 passed (629)
    ```
    - 重構：N/A。
    - 改寫的既有測試：BW-DETAIL-RETRY-007 以 `vm.$emit('click')` 直接觸發元件事件，改為帶上 `MouseEvent`（真實的 `el-button` 一律帶事件物件，處理常式現在需要讀 `currentTarget`）；斷言未改。
    - 還原驗證：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/pages/buyer/EventListPage.vue web/src/composables/useRetryFocus.ts
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t BW-RETRY-FOCUS
         × [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesNewRetryButton 179ms
         × [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesPageHeading 32ms
           × [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesEnabledRetryButton 200ms
           × [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesEventTitle 116ms
           × [BW-RETRY-FOCUS-003] retry_WhenEventNotFound_FocusesNotFoundBlock 31ms
           × [BW-RETRY-FOCUS-005] retry_WhenNotFoundAfterUnknownOrder_FocusesMessage 100ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesEnabledRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-46b58d62 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesEventTitle
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <h1 data-v-46b58d62></h1> // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-003] retry_WhenEventNotFound_FocusesNotFoundBlock
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-005] retry_WhenNotFoundAfterUnknownOrder_FocusesMessage
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <transition-stub …(8)>…(1)</transition-stub> // Object.is equality
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）重試後的焦點 > [BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-88480363 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）重試後的焦點 > [BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesPageHeading
    AssertionError: expected <body>…(2)</body> to be <h1 data-v-88480363></h1> // Object.is equality
     Test Files  2 failed | 7 skipped (9)
          Tests  6 failed | 2 passed | 621 skipped (629)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (be6c204500c8379cb0bc1d59ce6f31c04c74556b)
    ```
    - mutate（守門 004：拿掉「焦點仍在 body 才移動」）：
    ```text
    mutation:  || document.activeElement !== document.body) return -> ) return
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue src/composables/useRetryFocus.ts 2>/dev/null; npx vitest run src/pages/buyer -t BW-RETRY-FOCUS
         × [BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere 36ms
           × [BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere 82ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重試後的焦點 > [BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere
    AssertionError: expected <h1 data-v-46b58d62 tabindex="-1"></h1> to be <button></button> // Object.is equality
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）重試後的焦點 > [BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere
    AssertionError: expected <h1 data-v-88480363 tabindex="-1"></h1> to be <button></button> // Object.is equality
     Test Files  2 failed | 7 skipped (9)
          Tests  2 failed | 6 passed | 621 skipped (629)
    結果：測試如預期失敗
    ```
- [x] 3.2 後台展開列（AWU-RETRY-FOCUS-001、002、003、004）
  - 測試：座位清單與票種清單各驗證再次失敗、成功（`focus` 以 `preventScroll: true` 呼叫）、等待期間焦點已移走、等待期間收合該列、兩列同時重試。
  - 預期 RED：`document.activeElement` 為 `body`；003 與 004 的「A 列完成時不移動」為保護，各以 mutate 證明能失敗（004 拿掉「只有最近一次重試可移動」的判斷）。
  - 實作：套用 `useRetryFocus` 於 `VenueListPage.vue` 與 `EventListPage.vue`。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/admin` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（`npx vitest run src/pages/admin -t AWU-RETRY-FOCUS`；正式程式碼修改前）。001、002、004 因焦點停在 `body`（票種清單的 002 為尚無 `.ticket-type-list` 容器，004 因找不到第二個容器）失敗；兩個 003（焦點移走、列已收合）為守門測試，本次即通過，焦點移走者另以 mutate 證明。收合列不移動由 el-table 收合時移除展開內容保證，沒有可單獨拿掉的判斷。
    ```text
         × [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton 337ms
         × [AWU-RETRY-FOCUS-002] retrySeatList_WhenSucceeds_FocusesSeatListWithoutScrolling 118ms
         × [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 118ms
         × [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton 435ms
         × [AWU-RETRY-FOCUS-002] retryTicketTypes_WhenSucceeds_FocusesTicketListWithoutScrolling 158ms
         × [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 253ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-47711525 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-002] retryTicketTypes_WhenSucceeds_FocusesTicketListWithoutScrolling
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    TypeError: Cannot read properties of undefined (reading 'element')
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-f0c6431c …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-002] retrySeatList_WhenSucceeds_FocusesSeatListWithoutScrolling
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <div data-v-f0c6431c …(1)>…(1)</div> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <div data-v-f0c6431c …(1)>…(1)</div> // Object.is equality
     Test Files  2 failed | 12 skipped (14)
          Tests  6 failed | 4 passed | 299 skipped (309)
    ```
    - GREEN（`npx vitest run src/pages/admin`）：
    ```text
    stderr | src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 網路例外：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
    stderr | src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 502：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
    stderr | src/pages/admin/TicketTypeDrawer.test.ts > TicketTypeDrawer 表單、送出與關閉 > AWU-CREATE-RESULT-002 504：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留
     Test Files  14 passed (14)
          Tests  309 passed (309)
    ```
    - 重構：N/A。
    - 還原驗證：
    ```text
    $ git stash push -u -- web/src/pages/admin/VenueListPage.vue web/src/pages/admin/EventListPage.vue
    Saved working directory and index state WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-load-race-and-retry-focus: a7e13d7 spec：event-load-race-and-retry-focus（活動載入競態與重試焦點）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/admin/VenueListPage.vue src/pages/admin/EventListPage.vue 2>/dev/null; npx vitest run src/pages/admin -t AWU-RETRY-FOCUS
         × [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton 297ms
         × [AWU-RETRY-FOCUS-002] retrySeatList_WhenSucceeds_FocusesSeatListWithoutScrolling 119ms
         × [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 110ms
         × [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton 369ms
         × [AWU-RETRY-FOCUS-002] retryTicketTypes_WhenSucceeds_FocusesTicketListWithoutScrolling 139ms
         × [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 144ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-47711525 …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-002] retryTicketTypes_WhenSucceeds_FocusesTicketListWithoutScrolling
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    TypeError: Cannot read properties of undefined (reading 'element')
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <button data-v-f0c6431c …(3)>…(1)</button> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-002] retrySeatList_WhenSucceeds_FocusesSeatListWithoutScrolling
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <div data-v-f0c6431c …(1)>…(1)</div> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    AssertionError: expected <body><div data-v-app>…(1)</div></body> to be <div data-v-f0c6431c …(1)>…(1)</div> // Object.is equality
     Test Files  2 failed | 12 skipped (14)
          Tests  6 failed | 4 passed | 299 skipped (309)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (8cede4451fb48028c5e96b44e3b049e389eec421)
    ```
    - mutate（守門 003：拿掉「焦點仍在 body 才移動」）：
    ```text
    mutation:  || document.activeElement !== document.body) return -> ) return
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/admin/VenueListPage.vue src/pages/admin/EventListPage.vue src/composables/useRetryFocus.ts 2>/dev/null; npx vitest run src/pages/admin -t AWU-RETRY-FOCUS
         × [AWU-RETRY-FOCUS-003] retrySeatList_WhenFocusMovedWhileWaiting_LeavesFocusThere 96ms
         × [AWU-RETRY-FOCUS-003] retryTicketTypes_WhenFocusMovedWhileWaiting_LeavesFocusThere 118ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-003] retryTicketTypes_WhenFocusMovedWhileWaiting_LeavesFocusThere
    AssertionError: expected <div data-v-47711525 …(5)>…(1)</div> to be <button></button> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-003] retrySeatList_WhenFocusMovedWhileWaiting_LeavesFocusThere
    AssertionError: expected <div data-v-f0c6431c …(5)>…(1)</div> to be <button></button> // Object.is equality
     Test Files  2 failed | 12 skipped (14)
          Tests  2 failed | 8 passed | 299 skipped (309)
    結果：測試如預期失敗
    ```
    - mutate（守門 004：拿掉「只有最近一次重試可移動」）：
    ```text
    mutation:  || sequence !== latestSequence -> 
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/admin/VenueListPage.vue src/pages/admin/EventListPage.vue src/composables/useRetryFocus.ts 2>/dev/null; npx vitest run src/pages/admin -t AWU-RETRY-FOCUS
         × [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 121ms
         × [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus 179ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    AssertionError: expected <div data-v-47711525 …(5)>…(1)</div> to be <body><div data-v-app>…(1)</div></body> // Object.is equality
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus
    AssertionError: expected <div data-v-f0c6431c …(5)>…(1)</div> to be <body><div data-v-app>…(1)</div></body> // Object.is equality
     Test Files  2 failed | 12 skipped (14)
          Tests  2 failed | 8 passed | 299 skipped (309)
    結果：測試如預期失敗
    ```
    - 對抗式審查後補斷言（001 再次失敗時也以 `preventScroll: true` 聚焦）；現況已符合，RED N/A。mutate：
    ```text
    mutation: focus({ preventScroll: true }) -> focus()
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/composables/useRetryFocus.ts && npx vitest run src/pages/admin -t AWU-RETRY-FOCUS-001
         × [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton 333ms
         × [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton 376ms
     FAIL  src/pages/admin/EventListPage.test.ts > EventListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected last "focus" call to have been called with [ { preventScroll: true } ]
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 重試後的焦點 > [AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton
    AssertionError: expected last "focus" call to have been called with [ { preventScroll: true } ]
     Test Files  2 failed | 12 skipped (14)
          Tests  2 failed | 307 skipped (309)
    結果：測試如預期失敗
    ```

## 4. 既有規則的測試缺口

- [x] 4.1 補測試（既有 Requirement「活動詳情頁以單一活動 API 載入活動資訊」「買家活動列表支援分頁」「等待中查詢排隊狀態失敗時自動重試」）
  - 測試：列表與詳情的載入錯誤沒有關閉鈕；載入失敗後經過 60 秒沒有再查詢；詳情重試後活動回 `404`，顯示「找不到這個活動」且沒有「重試」；等待中查詢失敗後登入失效，`.queue-stale-announcement` 為空。
  - RED：N/A，現況已符合；各以 mutate 證明測試能失敗。
  - 紀錄（mutate 輸出）：
    - 新增測試：`EventListPage.test.ts` 的「EventListPage（買家）載入失敗的既有規則」兩項，`EventDetailPage.test.ts` 的「載入失敗與失效提示的既有規則」四項。
    - 現況直接執行（`npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"`）：
    ```text
     Test Files  2 passed | 7 skipped (9)
          Tests  6 passed | 629 skipped (635)
    ```
    - 列表沒有關閉鈕：
    ```text
    mutation: :closable="false" show-icon /> -> show-icon />
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
         × loadError_WhenShown_HasNoCloseButton 122ms
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）載入失敗的既有規則 > loadError_WhenShown_HasNoCloseButton
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```
    - 詳情沒有關閉鈕：
    ```text
    mutation: :closable="!isLoadFailed" -> :closable="true"
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
           × loadError_WhenShown_HasNoCloseButton 130ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 載入失敗與失效提示的既有規則 > loadError_WhenShown_HasNoCloseButton
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```
    - 列表 60 秒不自行查詢（加入 30 秒後自動重查）：
    ```text
    mutation: failedPage.value = page -> failedPage.value = page; setTimeout(() => void loadPage(page), 30000)
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
         × loadError_WhenSixtySecondsPass_DoesNotReloadByItself 31ms
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）載入失敗的既有規則 > loadError_WhenSixtySecondsPass_DoesNotReloadByItself
    AssertionError: expected "vi.fn()" to be called 1 times, but got 3 times
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```
    - 詳情 60 秒不自行查詢（於 `isLoadFailed.value = true` 後加入 `setTimeout(() => void loadData(), 30000)`）：
    ```text
    mutation: isLoadFailed.value = true
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
           × loadError_WhenSixtySecondsPass_DoesNotReloadByItself 85ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 載入失敗與失效提示的既有規則 > loadError_WhenSixtySecondsPass_DoesNotReloadByItself
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```
    - 重試後 404 顯示找不到活動且沒有「重試」：
    ```text
    mutation: isNotFoundError(eventResult.reason)) { -> false) {
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
           × retry_WhenEventIsGone_ShowsNotFoundWithoutRetry 35ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 載入失敗與失效提示的既有規則 > retry_WhenEventIsGone_ShowsNotFoundWithoutRetry
    AssertionError: expected 'API 請求失敗（狀態碼 404）重試' to contain '找不到這個活動'
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```
    - 登入失效後過期提示的朗讀區域清空：
    ```text
    mutation: showQueueWaiting.value && isQueueStatusStale.value -> isQueueStatusStale.value
    $ docker compose exec -T -e NO_COLOR=1 web sh -c touch src/pages/buyer/EventDetailPage.vue src/pages/buyer/EventListPage.vue 2>/dev/null; npx vitest run src/pages/buyer -t "loadError_|retry_WhenEventIsGone|staleAnnouncement_WhenLoginExpires"
           × staleAnnouncement_WhenLoginExpiresAfterWaitingQueryFailed_IsEmptied 103ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 載入失敗與失效提示的既有規則 > staleAnnouncement_WhenLoginExpiresAfterWaitingQueryFailed_IsEmptied
    AssertionError: expected '暫時無法更新排隊狀態，畫面上的人數可能不是最新；系統會自動重試，不需要重新…' to be '' // Object.is equality
     Test Files  1 failed | 1 passed | 7 skipped (9)
          Tests  1 failed | 5 passed | 629 skipped (635)
    結果：測試如預期失敗
    ```

## 5. 收尾

- [x] 5.1 hardener 最終檢查：重複請求、卸載後回應、登入失效、例外分支。
  - 紀錄：
    - 重複請求：詳情「重試」由 `loading`／`submitting` 擋下（BW-DETAIL-RETRY-003、007），列表由 `loading` 擋下，座位清單由該列的 `loading` 擋下；票種清單重試後按鈕即消失，行為未改。重疊載入只採用最近一次（1.1）。
    - 卸載後回應：載入、加入排隊、換發驗證碼、排隊重新查詢已有 `isUnmounted` 判斷（1.3、2.1）；焦點移動以 `pageRef.value?.querySelector` 取目標，卸載後取不到元素即不動作。
    - 登入失效：不重新查詢（BW-QUEUE-STALE-008）；焦點移動不涉及登入狀態。
    - 例外分支：`useRetryFocus` 收到的四個重試函式都在內部處理查詢例外並顯示錯誤訊息，沒有新增未處理的 rejection，也沒有空 `catch`。
    - 結論：沒有缺少的防禦分支，未再修改程式碼。
- [x] 5.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate event-load-race-and-retry-focus`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
    - `docker compose exec -T web npx vitest run`
    ```text
     Test Files  65 passed (65)
          Tests  1492 passed (1492)
    ```
    - 上述為單獨執行的結果。前一次與型別檢查、建置同時執行時有 1 項逾時失敗，該頁不在本次變更內；推測為負載過高，未證實：
    ```text
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-002] pendingOrder_WhenRemounted_ShowsRemainingFromHeldUntil
    Error: Test timed out in 5000ms.
     Test Files  1 failed | 64 passed (65)
          Tests  1 failed | 1491 passed (1492)
    ```
    - `docker compose exec -T web npx vue-tsc -b --noEmit`：退出碼 0，無輸出。第一次執行失敗，修正測試中對 `retryButton()`（可能回傳 `undefined`）的斷言後重跑通過：
    ```text
    src/pages/buyer/EventDetailPage.test.ts(7049,14): error TS2532: Object is possibly 'undefined'.
    src/pages/buyer/EventDetailPage.test.ts(7057,14): error TS2532: Object is possibly 'undefined'.
    ```
    - `docker compose exec -T web npm run lint`
    ```text
    > web@0.0.0 lint
    > eslint .
    ```
    - `docker compose exec -T web npm run test:bundle`
    ```text
    ✓ built in 1.96s
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```
    - `openspec validate event-load-race-and-retry-focus`
    ```text
    Change 'event-load-race-and-retry-focus' is valid
    ```
    - `bash scripts/check-doc-paths.sh`
    ```text
    OK: 所有 docs 路徑引用都存在
    ```
- [x] 5.3 真實瀏覽器驗證：活動列表與活動詳情以頁內攔截回應製造載入失敗，用鍵盤按「重試」，核對 `document.activeElement` 與重試前後的 `window.scrollY`；無法登入的部分記錄限制。
  - 紀錄：Chrome，`https://localhost:15173`，未登入，頁內攔截 `fetch` 回 502／404。
    - 活動詳情（鍵盤 Enter）：再次 502 → `BUTTON.load-retry`（未停用、`:focus-visible` 為 true）；404 → `DIV.el-empty event-not-found`；成功 → `H1 河濱冬日音樂祭`。
    - 活動列表：鍵盤再次 502 → `.load-retry`；鍵盤成功 → `H1 活動列表`；滑鼠點擊成功 → H1，`:focus-visible` 為 false。
    - 捲動：`scrollY` 90 → 90；另一次 400 → 377，此時標題仍在畫面外（top = -276），沒有被捲回標題。23px 的差推測來自載入前後版面高度變化，未證實。
    - 限制：後台兩頁需要登入，未在瀏覽器驗證，僅有 3.2 的元件測試；失敗為模擬回應，未驗證真實後端失敗。
