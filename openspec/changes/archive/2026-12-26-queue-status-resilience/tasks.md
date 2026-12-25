測試檔：`web/src/pages/buyer/EventDetailPage.test.ts`（另註明者除外）。命令：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`。每項先寫測試取得 RED 再改程式；通過條件為該檔全部通過。證據貼原文。

## 1. 等待中查詢失敗自動重試

- [x] 1.1 維持等待並繼續查詢（BW-QUEUE-RETRY-001、002、003、005）
  - 測試：失敗一次後恢復（失敗時斷言仍顯示 12 人、提示可見、頂端沒有錯誤；恢復後顯示 8 人、提示消失、朗讀區域清空）；連續 3 次失敗後 `Admitted`（每 5 秒一次、提示只有一則、放行後不再查詢；朗讀區域在失敗前已存在且為空，失敗後是同一元素、內容為提示，連續失敗期間以 MutationObserver 確認未重寫，放行後清空）；頂端已有未收到下單結果的訊息時失敗再恢復，訊息不變；查詢進行中與下一次查詢已排定時，各自測卸載頁面、登入狀態失效（進行中的查詢分別以失敗與成功回 `Waiting` 結束），之後都不再查詢；反向：尚未取得過狀態、資格已到期、已入場時查詢失敗，經過數個間隔都不再查詢，訊息在頂端。
  - 預期 RED：失敗後不再送出查詢、沒有提示、頂端訊息被「查詢排隊狀態失敗」取代。（005 可能一開始就通過，須以 mutate 證明移除登入／卸載條件時會失敗。）
  - 實作：`refreshQueueStatus()` 失敗時，等待畫面顯示中就設定提示並安排下一次查詢；`QueueWaitingPanel` 顯示提示；頁面另設恆存在的朗讀區域；登入失效時清除計時器，排程處同時檢查是否已卸載與登入狀態。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-QUEUE-RETRY-00[1235]"`，於正式程式碼修改前執行。
    ```text
           × [BW-QUEUE-RETRY-001] poll_WhenWaitingQueryFailsOnce_KeepsWaitingAndRecovers 179ms
           × [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops 33ms
           × [BW-QUEUE-RETRY-003] poll_WhenPageShowsUnknownOrderMessage_KeepsItThroughFailureAndRecovery 91ms
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'） 36ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-001] poll_WhenWaitingQueryFailsOnce_KeepsWaitingAndRecovers
    AssertionError: expected [] to deeply equal [ Array(1) ]
    - Expected
    + Received
    - [
    -   "暫時無法更新排隊狀態，畫面上的人數可能不是最新；系統會自動重試，不需要重新整理。",
    - ]
    + []
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops
    Error: Cannot call element on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-003] poll_WhenPageShowsUnknownOrderMessage_KeepsItThroughFailureAndRecovery
    AssertionError: expected [] to have a length of 1 but got +0
    - Expected
    + Received
    - 1
    + 0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 6 times
     Test Files  1 failed (1)
          Tests  4 failed | 8 passed | 306 skipped (318)
    ```
    005 只有「登入失效、查詢回 Waiting」在修改前失敗，其餘案例以下方 mutate 證明。
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  318 passed (318)
    ```
  - 重構後重跑（無重構記 N/A）：5.1 把登入檢查移到排程處並加上清除計時器的 watch 後重跑整個測試檔。
    ```text
     Test Files  1 passed (1)
          Tests  345 passed (345)
    ```
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`（5.1 改寫後重跑）
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-00[1235]
           × [BW-QUEUE-RETRY-001] poll_WhenWaitingQueryFailsOnce_KeepsWaitingAndRecovers 182ms
           × [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops 37ms
           × [BW-QUEUE-RETRY-003] poll_WhenPageShowsUnknownOrderMessage_KeepsItThroughFailureAndRecovery 103ms
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'） 37ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-001] poll_WhenWaitingQueryFailsOnce_KeepsWaitingAndRecovers
    AssertionError: expected [] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops
    Error: Cannot call element on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-003] poll_WhenPageShowsUnknownOrderMessage_KeepsItThroughFailureAndRecovery
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 6 times
     Test Files  1 failed (1)
          Tests  4 failed | 8 passed | 333 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (2ddb3827a693c5cdc3ce7761680389e7a15bf070)
    ```
  - mutate（排程處移除登入檢查）：
    ```text
    mutation: !authStore.isAuthenticated || queuePollTimer -> queuePollTimer
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-005
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'） 54ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'查詢回 Waiting'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 6 times
     Test Files  1 failed (1)
          Tests  1 failed | 5 passed | 339 skipped (345)
    結果：測試如預期失敗
    ```
  - mutate（登入失效時不清除計時器）：
    ```text
    mutation: if (!isAuthenticated) stopQueuePolling() -> void isAuthenticated
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-005
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'下一次查詢已排定'） 46ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'登入失效'，'下一次查詢已排定'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 3 times
     Test Files  1 failed (1)
          Tests  1 failed | 5 passed | 339 skipped (345)
    結果：測試如預期失敗
    ```
  - mutate（排程處移除卸載檢查）：
    ```text
    mutation: if (isUnmounted || !authStore.isAuthenticated || queuePollTimer -> if (!authStore.isAuthenticated || queuePollTimer
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-005
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'卸載頁面'，'查詢失敗'） 185ms
           × [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'卸載頁面'，'查詢回 Waiting'） 41ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'卸載頁面'，'查詢失敗'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（'卸載頁面'，'查詢回 Waiting'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 6 times
     Test Files  1 failed (1)
          Tests  2 failed | 4 passed | 339 skipped (345)
    結果：測試如預期失敗
    ```
- [x] 1.2 加入成功但狀態查詢失敗或被較早的查詢擋住（BW-QUEUE-RETRY-004、006、007）
  - 測試：顯示等待畫面、無人數、有提示、頂端沒有錯誤；下一次查詢後顯示 5 人；加入 API 只呼叫一次。另測加入前送出的查詢在加入成功後才回 `NotJoined`，會立即再查一次並顯示等待畫面；較早的查詢改為失敗時結果相同且頂端沒有錯誤；加入結果不明且較早的查詢失敗時，同樣再查一次、頂端沒有錯誤（007）。較早的查詢結束前買家已離頁或登入失效時，不送出補查。既有測試 `join_WhenStatusQueryFailsAfterJoining_ClearsExpiredPrompt` 若與新規格不符，改為新行為並保留「到期說明消失」的斷言。
  - 預期 RED：各案停在加入排隊畫面，或頂端出現錯誤。
  - 實作：`refreshQueueStatus()` 能讓呼叫端得知是否失敗；`handleJoinQueue()` 失敗時改以等待中、人數未知呈現並繼續查詢。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-QUEUE-RETRY-00[467]|join_WhenStatusQueryFailsAfterJoining"`，於正式程式碼修改前執行。
    ```text
           × [BW-QUEUE-RETRY-004] join_WhenStatusQueryFails_ShowsWaitingAndKeepsPolling 186ms
           × [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢回 NotJoined） 38ms
           × [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢失敗） 33ms
           × [BW-QUEUE-RETRY-007] join_WhenResultUnknownAndEarlierQueryFails_QueriesAgainWithoutError 45ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-004] join_WhenStatusQueryFails_ShowsWaitingAndKeepsPolling
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢回 NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢失敗）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-007] join_WhenResultUnknownAndEarlierQueryFails_QueriesAgainWithoutError
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 2 passed | 318 skipped (324)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  324 passed (324)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-00[467]|join_WhenStatusQueryFailsAfterJoining
           × [BW-QUEUE-RETRY-004] join_WhenStatusQueryFails_ShowsWaitingAndKeepsPolling 51ms
           × [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢回 NotJoined） 36ms
           × [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢失敗） 33ms
           × [BW-QUEUE-RETRY-007] join_WhenResultUnknownAndEarlierQueryFails_QueriesAgainWithoutError 39ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-004] join_WhenStatusQueryFails_ShowsWaitingAndKeepsPolling
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢回 NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢失敗）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入排隊後查詢失敗 > [BW-QUEUE-RETRY-007] join_WhenResultUnknownAndEarlierQueryFails_QueriesAgainWithoutError
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 3 passed | 338 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (5bec7976be60b0129fabd07f745ed310571cbbad)
    ```

## 2. 結帳列與頁面頂端的訊息

- [x] 2.1 關閉頂端錯誤後，新錯誤照常顯示（BW-FLOW-010）
  - 測試：以真正的關閉按鈕關閉後，再觸發文字不同與文字相同的錯誤，斷言訊息可見（不只存在於 DOM）。
  - 預期 RED：訊息元素仍為隱藏。
  - 實作：頂端 `el-alert` 監聽 `@close` 清空 `errorMessage`。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-FLOW-010"`，於正式程式碼修改前執行。
    ```text
           × [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'） 258ms
           × [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字相同'） 63ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字相同'）
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     Test Files  1 failed (1)
          Tests  2 failed | 324 skipped (326)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  326 passed (326)
    ```
    RED 之後調整過測試斷言：實作後關閉的訊息元素會從 DOM 移除，可見性斷言改為先確認存在再確認可見；下方還原驗證以調整後的測試重新取得失敗。
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-010
           × [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'） 234ms
           × [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字相同'） 64ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字相同'）
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 343 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (0a5b2ac9a040990d3d7976d269301c1e2c621e66)
    ```
- [x] 2.2 結果不明的訊息在結帳列消失時移到頂端（BW-ORDER-UNKNOWN-008、009、010）
  - 測試：結果不明（有移除項目）→ 到期查得 `Expired` → 頂端為同一則完整訊息；另測先關閉過頂端錯誤的情形；等待畫面按「重試」仍失敗時兩則並存且「重試」存在。010 測下列路徑，每條都斷言頂端與結帳列沒有結果不明的訊息：
    - (a) 結果不明 → 「下一步」→ 入場到期。
    - (b) 結果不明 → 到期 → 加入排隊成功 → 入場 → 再次到期。
    - (c) 離頁失敗後的重新載入尚未回應時，另一筆訂單結果不明 → 「下一步」→ 該重新載入失敗 → 「重試」成功且有座位失效：該座位被移除，一般移除說明顯示在確認步驟的錯誤區（已退回選位步驟時為結帳列）。
    - (d) 同 (c)，但「下一步」改為加入排隊成功、停在等待畫面：一般移除說明顯示在頁面頂端。
    - (e) 同 (d)，但加入排隊結果不明、查得 `Waiting`。
  - 預期 RED：008 頂端沒有訊息；010 (c)(d)(e) 重試後顯示結果不明的訊息。（009、010 (a)(b) 可能一開始就通過，須以 mutate 證明移除等待畫面的條件、改以旗標決定是否搬移時各自會失敗。）
  - 實作：以「有無結帳列或確認步驟」的狀態變化搬移訊息（design 決策 4）。以「結帳列目前顯示的是不是結果不明的訊息」判斷是否搬移，不可只看 `isOrderResultUnknown`：它目前在「下一步」或加入排隊後未重設，會讓已解除的訊息重新出現；同時補上這兩處的重設（加入結果不明但查得已在排隊時亦同）。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-ORDER-UNKNOWN-0(08|09|10)"`，於正式程式碼修改前執行。
    ```text
           × [BW-ORDER-UNKNOWN-008] unknownOrder_WhenAdmissionExpires_MovesMessageToTop 266ms
           × [BW-ORDER-UNKNOWN-008] unknownOrder_WhenTopErrorWasClosedBefore_StillShowsMessageAtTop 111ms
           × [BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry 98ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep 83ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功） 88ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明） 84ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-008] unknownOrder_WhenAdmissionExpires_MovesMessageToTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-008] unknownOrder_WhenTopErrorWasClosedBefore_StillShowsMessageAtTop
    Error: Cannot call isVisible on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票輪到你了，請在時間內選位並送出訂單 剩餘時間 00:10每筆訂單限購 50 張區域隨選：全部區域A 區自動選位可選已選不可選A 區 · NT$1,000 · 剩 1 位 已選 112未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。A-2  入場剩餘 00:10已選 1 個座位、0 張計數票券，總金額 NT$1,000 下一 …（此行過長，截斷）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep
    AssertionError: expected 'Concert2099/12/31（週四） 20:00 販售期間：即日起 …' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "Concert2099/12/31（週四） 20:00 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000確認訂單內容A-2NT$1,000總金額 NT$1,000確認訂單後，系統為你保留 10 分鐘；期限內未付款，訂單會自動取消並釋出座位與票券。付款完成後才會出票，票券與 QR Code 可在「我的訂單」查看。我已閱讀並同意注意事項未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。返回改選 確認訂單"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"
     Test Files  1 failed (1)
          Tests  6 failed | 3 passed | 330 skipped (339)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）（2.2 與 2.3 實作後一起執行；第一次執行 BW-DETAIL-002 失敗 1 個、其餘 338 個通過，原因是一般下單失敗訊息蓋掉「找不到這個活動」，修正後如下）
    ```text
     Test Files  1 passed (1)
          Tests  339 passed (339)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-0(08|09|10)
           × [BW-ORDER-UNKNOWN-008] unknownOrder_WhenAdmissionExpires_MovesMessageToTop 254ms
           × [BW-ORDER-UNKNOWN-008] unknownOrder_WhenTopErrorWasClosedBefore_StillShowsMessageAtTop 103ms
           × [BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry 89ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep 77ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功） 88ms
           × [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明） 85ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-008] unknownOrder_WhenAdmissionExpires_MovesMessageToTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-008] unknownOrder_WhenTopErrorWasClosedBefore_StillShowsMessageAtTop
    Error: Cannot call isVisible on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票輪到你了，請在時間內選位並送出訂單 剩餘時間 00:10每筆訂單限購 50 張區域隨選：全部區域A 區自動選位可選已選不可選A 區 · NT$1,000 · 剩 1 位 已選 112未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。A-2  入場剩餘 00:10已選 1 個座位、0 張計數票券，總金額 NT$1,000 下一 …（此行過長，截斷）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep
    AssertionError: expected 'Concert2099/12/31（週四） 20:00 販售期間：即日起 …' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "Concert2099/12/31（週四） 20:00 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000確認訂單內容A-2NT$1,000總金額 NT$1,000確認訂單後，系統為你保留 10 分鐘；期限內未付款，訂單會自動取消並釋出座位與票券。付款完成後才會出票，票券與 QR Code 可在「我的訂單」查看。我已閱讀並同意注意事項未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。返回改選 確認訂單"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"
     Test Files  1 failed (1)
          Tests  6 failed | 3 passed | 336 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (8b286115c5a4b3a6b636ef5314d25fbfb97113f0)
    ```
  - mutate（移除等待畫面的條件，009）：
    ```text
    mutation:  && !showQueueWaiting.value) -> )
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-009
           × [BW-ORDER-UNKNOWN-009] unknownOrder_WhenRetryFailsOnWaitingScreen_ShowsBothMessages 281ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-009] unknownOrder_WhenRetryFailsOnWaitingScreen_ShowsBothMessages
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500）"
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    ```
  - mutate（改以旗標決定是否搬移，010）：
    ```text
    mutation: if (!isShown && message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) showCheckoutMessage(message) -> if (!isShown && isOrderResultUnknown) showCheckoutMessage(ORDER_RESULT_UNKNOWN_MESSAGE)
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-010
           × [BW-ORDER-UNKNOWN-010] unknownOrder_WhenReplacedByAnotherError_IsNotBroughtBackOnExpiry 105ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] unknownOrder_WhenReplacedByAnotherError_IsNotBroughtBackOnExpiry
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 5 passed | 339 skipped (345)
    結果：測試如預期失敗
    ```
    偏離：旗標在「下一步」與重新加入排隊時已重設（design 決策 7），所以改以旗標判斷時 010 (a)(b) 不會失敗；另加 `unknownOrder_WhenReplacedByAnotherError_IsNotBroughtBackOnExpiry`，由它擋下這個改動。
- [x] 2.3 清除殘留錯誤、下單失敗改放頂端（BW-FLOW-008、009、BW-DETAIL-RETRY-008）
  - 測試：429 → 到期 → 重新加入 → 再次入場，結帳列與確認步驟都沒有錯誤；一般下單失敗且查得 `Expired` 時頂端顯示失敗訊息，重新入場後結帳列沒有；頂端已有載入失敗時兩則並存並保留「重試」；加入排隊畫面按「重試」成功且有座位失效，頂端顯示移除說明、沒有「重試」。
  - 預期 RED：429 訊息仍在；一般下單失敗訊息與重試後的移除說明不在頂端。
  - 實作：狀態變化時清除；結果不明、一般失敗、「重試」後的移除說明共用同一個放置函式。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-FLOW-008|BW-FLOW-009|BW-DETAIL-RETRY-008"`，於正式程式碼修改前執行。
    ```text
           × [BW-FLOW-008] orderError_AfterReadmission_IsNotShownAgain 249ms
           × [BW-FLOW-009] orderFailure_WhenQueueExpired_ShowsAtTopAndNotAfterReadmission 83ms
           × [BW-FLOW-009] orderFailure_WhenReloadAlsoFailsOnJoinScreen_ShowsBothAtTop 63ms
           × [BW-DETAIL-RETRY-008] retry_OnJoinScreenWithInvalidSeat_ShowsRemovalAtTop 59ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-008] orderError_AfterReadmission_IsNotShownAgain
    AssertionError: expected true to be false // Object.is equality
    - Expected
    + Received
    - false
    + true
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-009] orderFailure_WhenQueueExpired_ShowsAtTopAndNotAfterReadmission
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-009] orderFailure_WhenReloadAlsoFailsOnJoinScreen_ShowsBothAtTop
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500） 訂單內容不正確' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 訂單內容不正確"
    Received: "API 請求失敗（狀態碼 500）"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-DETAIL-RETRY-008] retry_OnJoinScreenWithInvalidSeat_ShowsRemovalAtTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 335 skipped (339)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）（與 2.2 同一次執行）
    ```text
     Test Files  1 passed (1)
          Tests  339 passed (339)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-008|BW-FLOW-009|BW-DETAIL-RETRY-008
           × [BW-FLOW-008] orderError_AfterReadmission_IsNotShownAgain 253ms
           × [BW-FLOW-009] orderFailure_WhenQueueExpired_ShowsAtTopAndNotAfterReadmission 70ms
           × [BW-FLOW-009] orderFailure_WhenReloadAlsoFailsOnJoinScreen_ShowsBothAtTop 70ms
           × [BW-DETAIL-RETRY-008] retry_OnJoinScreenWithInvalidSeat_ShowsRemovalAtTop 66ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-008] orderError_AfterReadmission_IsNotShownAgain
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-009] orderFailure_WhenQueueExpired_ShowsAtTopAndNotAfterReadmission
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-009] orderFailure_WhenReloadAlsoFailsOnJoinScreen_ShowsBothAtTop
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500） 訂單內容不正確' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 訂單內容不正確"
    Received: "API 請求失敗（狀態碼 500）"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-DETAIL-RETRY-008] retry_OnJoinScreenWithInvalidSeat_ShowsRemovalAtTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 341 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (8c793fd1b21f1810ac101a9ad4aa6a80399adb5c)
    ```

- [x] 2.4 畫面改變前後才收到的下單錯誤仍看得到（BW-FLOW-011、012；strict-reviewer 第 1 輪 B-001 與第 2 則建議）
  - 測試：到期查詢先回 `Expired`、下單再回 429／`SalesNotOpen`，頂端顯示該錯誤，重新入場後不殘留；一般下單失敗時到期查詢尚未回應、之後回 `Expired`，頂端顯示失敗訊息。
  - 預期 RED：頂端沒有錯誤訊息。
  - 實作：429 與 `SalesNotOpen` 改用共用的放置函式；一般下單失敗在放置訊息前等待進行中的到期查詢結束。
  - RED：正式程式碼修改前執行 `docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-FLOW-011|BW-FLOW-012"`（以下各段已濾除空行與略過的測試）。
    ```text
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (348 tests | 3 failed | 345 skipped) 373ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'） 237ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'） 62ms
           × [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 73ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'）
    AssertionError: expected false to be '請求過於頻繁，請稍後再試' // Object.is equality
    - Expected:
    "請求過於頻繁，請稍後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/3]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'）
    AssertionError: expected false to be '尚未開賣，請於開賣時間後再試' // Object.is equality
    - Expected:
    "尚未開賣，請於開賣時間後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/3]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires
    AssertionError: expected false to be '訂單內容不正確' // Object.is equality
    - Expected:
    "訂單內容不正確"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6325:72
        6323|
        6324|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6325|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6326|     })
        6327|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/3]⎯
     Test Files  1 failed (1)
          Tests  3 failed | 345 skipped (348)
       Start at  15:30:34
       Duration  7.30s (transform 5.14s, setup 0ms, import 6.26s, tests 373ms, environment 524ms)
    ```
  - GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```text
     Test Files  1 passed (1)
          Tests  348 passed (348)
    ```
  - 重構：N/A。
  - 還原驗證（移開整個 `EventDetailPage.vue` 的未 commit 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-011|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (348 tests | 3 failed | 345 skipped) 380ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'） 251ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'） 61ms
           × [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 67ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'）
    AssertionError: expected false to be '請求過於頻繁，請稍後再試' // Object.is equality
    - Expected:
    "請求過於頻繁，請稍後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/3]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'）
    AssertionError: expected false to be '尚未開賣，請於開賣時間後再試' // Object.is equality
    - Expected:
    "尚未開賣，請於開賣時間後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/3]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires
    AssertionError: expected false to be '訂單內容不正確' // Object.is equality
    - Expected:
    "訂單內容不正確"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6325:72
        6323|
        6324|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6325|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6326|     })
        6327|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/3]⎯
     Test Files  1 failed (1)
          Tests  3 failed | 345 skipped (348)
       Start at  15:31:10
       Duration  7.24s (transform 5.14s, setup 0ms, import 6.24s, tests 380ms, environment 487ms)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/queue-status-resilience/specs/buyer-web-ui/spec.md
    	modified:   openspec/changes/queue-status-resilience/tasks.md
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (8809f44992a1eb75aa4501c6f9c870a7fecfe0bc)
    ```
  - mutate（逐一）：
    ```text
    mutation: showCheckoutMessage('請求過於頻繁，請稍後再試') -> actionErrorMessage.value = '請求過於頻繁，請稍後再試'
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-011|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (348 tests | 1 failed | 345 skipped) 376ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'） 234ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'429'）
    AssertionError: expected false to be '請求過於頻繁，請稍後再試' // Object.is equality
    - Expected:
    "請求過於頻繁，請稍後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 2 passed | 345 skipped (348)
       Start at  15:31:19
       Duration  7.22s (transform 5.13s, setup 0ms, import 6.22s, tests 376ms, environment 480ms)
    結果：測試如預期失敗
    ```
    ```text
    mutation: showCheckoutMessage(SALES_NOT_OPEN_MESSAGE) -> actionErrorMessage.value = SALES_NOT_OPEN_MESSAGE
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-011|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (348 tests | 1 failed | 345 skipped) 375ms
           × [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'） 66ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（'SalesNotOpen'）
    AssertionError: expected false to be '尚未開賣，請於開賣時間後再試' // Object.is equality
    - Expected:
    "尚未開賣，請於開賣時間後再試"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6308:72
        6306|
        6307|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6308|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6309|
        6310|       await goBackToAdmitted(wrapper, serve)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 2 passed | 345 skipped (348)
       Start at  15:31:28
       Duration  7.26s (transform 5.18s, setup 0ms, import 6.26s, tests 375ms, environment 494ms)
    結果：測試如預期失敗
    ```
    ```text
    mutation: await pendingQueueStatusQuery
        showCheckoutMessage(failureMessage) -> showCheckoutMessage(failureMessage)
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-FLOW-011|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (348 tests | 1 failed | 345 skipped) 388ms
           × [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 76ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires
    AssertionError: expected false to be '訂單內容不正確' // Object.is equality
    - Expected:
    "訂單內容不正確"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6325:72
        6323|
        6324|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6325|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6326|     })
        6327|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 2 passed | 345 skipped (348)
       Start at  15:31:44
       Duration  7.26s (transform 5.14s, setup 0ms, import 6.21s, tests 388ms, environment 508ms)
    結果：測試如預期失敗
    ```
- [x] 2.5 登入失效與「重試」時的訊息保留（BW-QUEUE-RETRY-008、BW-DETAIL-RETRY-009、BW-ADMISSION-016；對抗式審查第 1 輪 B1 與建議）
  - 測試：等待中查詢因登入失效而失敗，頂端仍是「結果不明」；按「重試」時到期查詢尚未回應、之後回 `Expired`，頂端顯示移除說明；訂單成立後，下單前送出的查詢才回 `Admitted`，到期時不顯示到期說明。
  - 預期 RED：頂端訊息被「API 請求失敗」取代；頂端沒有移除說明。BW-ADMISSION-016 的訂單成立案例是補測試，現況已符合，以 mutate 證明能失敗。
  - 實作：登入失效時查詢失敗不寫入訊息；等待到期查詢的動作由一般下單失敗分支移到共用的 `reloadAndRemoveInvalidSelections()`。
  - RED：正式程式碼修改前執行 `docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-QUEUE-RETRY-008|BW-DETAIL-RETRY-009|BW-ADMISSION-016"`（以下各段已濾除空行與略過的測試）。
    ```text
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (351 tests | 2 failed | 347 skipped) 678ms
         × [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires 345ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 124ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 106ms
           × [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage 100ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6356:41
        6354|
        6355|     expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6356|     expect(pageError(wrapper).exists()).toBe(true)
           |                                         ^
        6357|     expect(pageError(wrapper).text()).toMatch(/已無法購買，已從選擇中移除/)
        6358|   })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
    AssertionError: expected 'API 請求失敗（狀態碼 401）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 401）"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6552:41
        6550|
        6551|       expect(waitingPanel(wrapper).exists()).toBe(false)
        6552|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                         ^
        6553|     })
        6554|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯
     Test Files  1 failed (1)
          Tests  2 failed | 2 passed | 347 skipped (351)
       Start at  15:51:08
       Duration  9.38s (transform 6.58s, setup 0ms, import 7.97s, tests 678ms, environment 591ms)
    ```
  - GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```text
     Test Files  1 passed (1)
          Tests  351 passed (351)
    ```
  - 重構：N/A。
  - 還原驗證（移開整個 `EventDetailPage.vue` 的未 commit 修改）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-008|BW-DETAIL-RETRY-009|BW-ADMISSION-016|BW-FLOW-012
     RUN  v4.1.12 /app
    stderr | src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
    [Vue warn]: Missing required prop: "staleNotice"
      at <QueueWaitingPanel key=4 waiting-count=4 >
      at <EventDetailPage ref="VTU_COMPONENT" >
      at <VTUROOT>
     ❯ src/pages/buyer/EventDetailPage.test.ts (351 tests | 5 failed | 346 skipped) 779ms
           × [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 308ms
         × [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires 143ms
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 121ms
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 101ms
           × [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage 103ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 5 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires
    AssertionError: expected false to be '訂單內容不正確' // Object.is equality
    - Expected:
    "訂單內容不正確"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6325:72
        6323|
        6324|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6325|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6326|     })
        6327|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/5]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6356:41
        6354|
        6355|     expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6356|     expect(pageError(wrapper).exists()).toBe(true)
           |                                         ^
        6357|     expect(pageError(wrapper).text()).toMatch(/已無法購買，已從選擇中移除/)
        6358|   })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/5]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6414:34
        6412|
        6413|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6414|       expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
           |                                  ^
        6415|     })
        6416|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/5]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6428:32
        6426|
        6427|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6428|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                ^
        6429|       expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
        6430|     })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/5]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
    AssertionError: expected 'API 請求失敗（狀態碼 401）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 401）"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6552:41
        6550|
        6551|       expect(waitingPanel(wrapper).exists()).toBe(false)
        6552|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                         ^
        6553|     })
        6554|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/5]⎯
     Test Files  1 failed (1)
          Tests  5 failed | 346 skipped (351)
       Start at  15:52:44
       Duration  9.44s (transform 6.58s, setup 0ms, import 7.95s, tests 779ms, environment 563ms)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/queue-status-resilience/design.md
    	modified:   openspec/changes/queue-status-resilience/specs/buyer-web-ui/spec.md
    	modified:   openspec/changes/queue-status-resilience/tasks.md
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (60a7dfa51fc2f21a67acb83c3a9851337085d8df)
    ```
  - mutate（逐一）：
    ```text
    mutation:     if (!authStore.isAuthenticated) return true ->
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-008|BW-DETAIL-RETRY-009|BW-ADMISSION-016|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (351 tests | 1 failed | 346 skipped) 731ms
           ✓ [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 277ms
         ✓ [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires 138ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 110ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 92ms
           × [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage 111ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
    AssertionError: expected 'API 請求失敗（狀態碼 401）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 401）"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6552:41
        6550|
        6551|       expect(waitingPanel(wrapper).exists()).toBe(false)
        6552|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                         ^
        6553|     })
        6554|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 4 passed | 346 skipped (351)
       Start at  15:52:56
       Duration  9.49s (transform 6.61s, setup 0ms, import 8.00s, tests 731ms, environment 603ms)
    結果：測試如預期失敗
    mutation:   await pendingQueueStatusQuery
      return isRefreshed ->   return isRefreshed
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-008|BW-DETAIL-RETRY-009|BW-ADMISSION-016|BW-FLOW-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (351 tests | 2 failed | 346 skipped) 698ms
           × [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires 278ms
         × [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires 124ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 99ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 97ms
           ✓ [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage 97ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires
    AssertionError: expected false to be '訂單內容不正確' // Object.is equality
    - Expected:
    "訂單內容不正確"
    + Received:
    false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6325:72
        6323|
        6324|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6325|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6326|     })
        6327|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > [BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6356:41
        6354|
        6355|     expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6356|     expect(pageError(wrapper).exists()).toBe(true)
           |                                         ^
        6357|     expect(pageError(wrapper).text()).toMatch(/已無法購買，已從選擇中移除/)
        6358|   })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯
     Test Files  1 failed (1)
          Tests  2 failed | 3 passed | 346 skipped (351)
       Start at  15:53:08
       Duration  9.30s (transform 6.55s, setup 0ms, import 7.92s, tests 698ms, environment 533ms)
    結果：測試如預期失敗
    mutation: isAdmissionUsedByOrder = true
        settledOrderCount++ -> isAdmissionUsedByOrder = true
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-016
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (351 tests | 1 failed | 349 skipped) 499ms
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown 367ms
           ✓ [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 130ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6414:34
        6412|
        6413|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6414|       expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
           |                                  ^
        6415|     })
        6416|
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 349 skipped (351)
       Start at  15:53:33
       Duration  9.10s (transform 6.48s, setup 0ms, import 7.87s, tests 499ms, environment 592ms)
    結果：測試如預期失敗
    ```
- [x] 2.6 「重試」失敗與到期查詢交錯時，結果不明的訊息只出現一次（BW-ORDER-UNKNOWN-011、012；對抗式審查第 2 輪 B1 與建議 2）
  - 測試：結果不明且重新載入失敗，到期查詢未回應時按「重試」又失敗，之後查得 `Expired`，頂端兩則訊息各一次並保留「重試」；重新查詢時活動回 404，頂端顯示結果不明。
  - 預期 RED：頂端出現兩次結果不明。BW-ORDER-UNKNOWN-012 是補測試，現況已符合，以 mutate 證明能失敗。
  - 實作：`showCheckoutMessage` 接在載入失敗訊息後面前，先確認頂端沒有同一則。
  - RED：正式程式碼修改前執行 `docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-ORDER-UNKNOWN-011|BW-ORDER-UNKNOWN-012"`。其中 012 失敗是測試斷言寫錯（頂端有訊息時本來就不顯示「找不到這個活動」），不是 RED；已改為檢查沒有結帳列與頂端訊息。
    ```text
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (353 tests | 2 failed | 351 skipped) 370ms
           × [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce 289ms
           × [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop 79ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6151:41
        6149|
        6150|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6151|       expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_U…
           |                                         ^
        6152|       expect(retryButton(wrapper)).toBeDefined()
        6153|     })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to contain '找不到這個活動'
    Expected: "找不到這個活動"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6163:30
        6161|       await confirmOrder(wrapper)
        6162|
        6163|       expect(wrapper.text()).toContain('找不到這個活動')
           |                              ^
        6164|       expect(pageError(wrapper).exists()).toBe(true)
        6165|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯
     Test Files  1 failed (1)
          Tests  2 failed | 351 skipped (353)
       Start at  16:09:15
       Duration  7.40s (transform 5.25s, setup 0ms, import 6.37s, tests 370ms, environment 512ms)
    ```
  - GREEN：`docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```text
     Test Files  1 passed (1)
          Tests  353 passed (353)
    ```
  - 重構：N/A。
  - mutate（逐一）：
    ```text
    mutation: if (!errorMessage.value.includes(message)) errorMessage -> errorMessage
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-011|BW-ORDER-UNKNOWN-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (353 tests | 1 failed | 351 skipped) 358ms
           × [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce 275ms
           ✓ [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop 81ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6151:41
        6149|
        6150|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6151|       expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_U…
           |                                         ^
        6152|       expect(retryButton(wrapper)).toBeDefined()
        6153|     })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 351 skipped (353)
       Start at  16:10:04
       Duration  7.39s (transform 5.24s, setup 0ms, import 6.39s, tests 358ms, environment 501ms)
    結果：測試如預期失敗
    mutation: event.value !== null && !showJoinPrompt.value -> !showJoinPrompt.value
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-011|BW-ORDER-UNKNOWN-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (353 tests | 1 failed | 351 skipped) 365ms
           ✓ [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce 283ms
           × [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop 80ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     ❯ src/pages/buyer/EventDetailPage.test.ts:6164:43
        6162|
        6163|       expect(wrapper.find('.checkout-bar').exists()).toBe(false)
        6164|       expect(pageError(wrapper).exists()).toBe(true)
           |                                           ^
        6165|       expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
        6166|     })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 351 skipped (353)
       Start at  16:10:13
       Duration  7.47s (transform 5.35s, setup 0ms, import 6.48s, tests 365ms, environment 497ms)
    結果：測試如預期失敗
    ```
  - 還原驗證（移開整個 `EventDetailPage.vue` 的未 commit 修改；012 在原版即通過）：
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-011|BW-ORDER-UNKNOWN-012
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (353 tests | 1 failed | 351 skipped) 374ms
           × [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce 298ms
           ✓ [BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop 73ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected 'API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500）"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6151:41
        6149|
        6150|       expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
        6151|       expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_U…
           |                                         ^
        6152|       expect(retryButton(wrapper)).toBeDefined()
        6153|     })
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 1 passed | 351 skipped (353)
       Start at  16:10:22
       Duration  7.44s (transform 5.31s, setup 0ms, import 6.45s, tests 374ms, environment 487ms)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   docs/todo/2026-12-24-buyer-ux-followup-todo.md
    	modified:   openspec/changes/queue-status-resilience/design.md
    	modified:   openspec/changes/queue-status-resilience/specs/buyer-web-ui/spec.md
    	modified:   openspec/changes/queue-status-resilience/tasks.md
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (34f82da09c50a2c9a9334a5c95ccea423e9a6f40)
    ```

## 3. 入場資格到期的誤報

- [x] 3.1 送出途中先查得 `Expired`（BW-ADMISSION-014、015、017）
  - 測試：訂單送出中查詢回 `Expired`，之後 (a) 成立但導頁失敗、(b) 回 403 `QueueAdmissionRequired`、(c) 結果不明，三者都不顯示到期說明；(b) 頂端顯示資格不足，(c) 頂端顯示未收到下單結果的訊息。
  - 預期 RED：(a)、(c) 顯示到期說明。（(b) 可能一開始就通過，須以 mutate 證明刪除 403 分支的清除時會失敗。）
  - 實作：下單成立或不明時一併清除到期說明。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-ADMISSION-01[457]"`，於正式程式碼修改前執行。
    ```text
           × [BW-ADMISSION-014] expiredPrompt_WhenOrderThenSucceeds_IsNotShown 248ms
           × [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown 62ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-014] expiredPrompt_WhenOrderThenSucceeds_IsNotShown
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  2 failed | 1 passed | 339 skipped (342)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  342 passed (342)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`（015 在沒有本次修改時即通過，以 mutate 證明）
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-01[457]
           × [BW-ADMISSION-014] expiredPrompt_WhenOrderThenSucceeds_IsNotShown 257ms
           × [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown 80ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-014] expiredPrompt_WhenOrderThenSucceeds_IsNotShown
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  2 failed | 1 passed | 342 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (91c9398e90feb3d7890e4a33309e8aa0d90faa4f)
    ```
  - mutate（刪除 403 分支的清除，015）：
    ```text
    mutation: QUEUE_ADMISSION_REJECTED_MESSAGE)
          hasAdmissionExpiredDuringStay.value = false -> QUEUE_ADMISSION_REJECTED_MESSAGE)
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-015
           × [BW-ADMISSION-015] expiredPrompt_WhenOrderThenRejectedForAdmission_IsNotShown 239ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-015] expiredPrompt_WhenOrderThenRejectedForAdmission_IsNotShown
    AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊Concert2099/12/31…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "排隊資格已逾時或尚未入場，請重新等待排隊Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    ```
  - mutate（刪除結果不明時的清除，017）：
    ```text
    mutation: settledOrderCount++
      hasAdmissionExpiredDuringStay.value = false -> settledOrderCount++
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-017
           × [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown 250ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 送出訂單途中先查得資格已逾時 > [BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    ```
- [x] 3.2 下單前送出的查詢較晚回應（BW-ADMISSION-016）
  - 測試：下單前送出的查詢在結果不明後才回 `Admitted`，之後到期查得 `Expired`，不顯示到期說明、頂端有未收到下單結果的訊息；既有「仍為 Admitted 時之後照常顯示」測試須維持通過。
  - 預期 RED：顯示到期說明。
  - 實作：design 決策 6。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-ADMISSION-016"`，於正式程式碼修改前執行。
    ```text
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 279ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 342 skipped (343)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  343 passed (343)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/components/QueueWaitingPanel.vue web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-016
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 281ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (ed853c9b3c7e5ede8104cd95714834902017ed13)
    ```
  - mutate（移除下單次數比對，016）：
    ```text
    mutation:  && sentOrderCount === settledOrderCount -> 
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ADMISSION-016
           × [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown 275ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
    Expected: "入場資格已到期，請重新加入排隊"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。Concert2099/12/31（週四） 20:00前往選位 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票入場資格已到期，請重新加入排隊這個活動目前為熱門搶購模式，請先加入排隊看不清楚？換一張驗證碼輸入加入排隊"
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    ```

## 4. 朗讀與測試補強

- [x] 4.1 朗讀間隔不受系統時間影響（BW-QUEUE-A11Y-006）
  - 測試：等待中以 `vi.setSystemTime` 往回調 1 小時，再經過 30 秒，朗讀內容更新。
  - 預期 RED：朗讀內容仍為舊人數。
  - 實作：改用 `performance.now()`。
  - RED：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內），加 `-t "BW-QUEUE-A11Y-006"`，於正式程式碼修改前執行。
    ```text
         × BW-QUEUE-A11Y-006：系統時間往回調整後，朗讀內容仍在 30 秒後更新 182ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-A11Y-006：系統時間往回調整後，朗讀內容仍在 30 秒後更新
    AssertionError: expected '排隊中，目前前方還有 100 人等待' to be '排隊中，目前前方還有 94 人等待' // Object.is equality
    Expected: "排隊中，目前前方還有 94 人等待"
    Received: "排隊中，目前前方還有 100 人等待"
     Test Files  1 failed (1)
          Tests  1 failed | 343 skipped (344)
    ```
  - GREEN：命令 `npx vitest run src/pages/buyer/EventDetailPage.test.ts`（容器內）
    ```text
     Test Files  1 passed (1)
          Tests  344 passed (344)
    ```
  - 重構後重跑（無重構記 N/A）：N/A（無重構）
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore`（只移開 useQueueWaitingAnnouncement.ts）
    ```text
    $ git stash push -u -- web/src/composables/useQueueWaitingAnnouncement.ts
    Saved working directory and index state WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ git stash list
    stash@{0}: WIP on feature/queue-status-resilience: b96b147 spec：queue-status-resilience（排隊查詢失敗自動重試與結果不明訊息保留）提案文件
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-A11Y-006
         × BW-QUEUE-A11Y-006：系統時間往回調整後，朗讀內容仍在 30 秒後更新 193ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-A11Y-006：系統時間往回調整後，朗讀內容仍在 30 秒後更新
    AssertionError: expected '排隊中，目前前方還有 100 人等待' to be '排隊中，目前前方還有 94 人等待' // Object.is equality
    Expected: "排隊中，目前前方還有 94 人等待"
    Received: "排隊中，目前前方還有 100 人等待"
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/queue-status-resilience
    	modified:   web/src/components/QueueWaitingPanel.vue
    	modified:   web/src/composables/useQueueWaitingAnnouncement.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (f6851d1c53c83b8b6ff4a7a1036723fc70c54161)
    ```
- [x] 4.2 標籤與朗讀區域可見性（BW-QUEUE-A11Y-001、002）
  - TDD：N/A（只補既有行為的測試，不改正式程式碼）。以 mutate 證明：標籤加 `v-show="false"`、朗讀區域加 `aria-hidden="true"` 時各自失敗。
  - 驗證紀錄：001 加上標籤可見斷言、002 加上朗讀區域未被 `aria-hidden` 斷言。
  - mutate（標籤加 v-show="false"）：
    ```text
    mutation: <label for="queue-captcha-answer" class="captcha-label"> -> <label v-show="false" for="queue-captcha-answer" class="captcha-label">
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-A11Y-001
         × BW-QUEUE-A11Y-001：加入排隊的驗證碼欄位有關聯且可見的標籤「驗證碼輸入」 200ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-A11Y-001：加入排隊的驗證碼欄位有關聯且可見的標籤「驗證碼輸入」
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 343 skipped (344)
    結果：測試如預期失敗
    ```
  - mutate（朗讀區域加 aria-hidden="true"）：
    ```text
    mutation: class="visually-hidden queue-announcement"> -> class="visually-hidden queue-announcement" aria-hidden="true">
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-A11Y-002
         × BW-QUEUE-A11Y-002：加入排隊後，原本就存在的朗讀區域改為前方等待人數 192ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-A11Y-002：加入排隊後，原本就存在的朗讀區域改為前方等待人數
    AssertionError: expected <p data-v-46b58d62 …(3)></p> to be null
     Test Files  1 failed (1)
          Tests  1 failed | 343 skipped (344)
    結果：測試如預期失敗
    ```
- [x] 4.3 結果不明後、重新查詢途中離頁失敗仍留在活動頁（BW-ORDER-UNKNOWN-004）
  - 測試：下單結果不明 → 重新查詢未回應時買家點站內連結 → 目標頁載入失敗、仍在活動頁 → 斷言提示訊息出現一次，結帳列也顯示同一則訊息。
  - TDD：N/A（補既有行為的測試）。以 mutate 證明離頁判斷被移除時會失敗；若既有測試已涵蓋，記錄測試名稱並略過。
  - 驗證紀錄：既有 `confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast` 只斷言提示訊息、沒有離頁失敗後的結帳列，另加 `confirmOrder_WhenLeavingDuringReloadFails_ShowsToastAndCheckoutMessage`（正式程式碼未改即通過）。
  - mutate（移除重新查詢後的離頁判斷）：
    ```text
    mutation: if (hasLeftPage && !hadLeftBeforeReload) notifyUnknownOrderResult() -> 
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t ConfirmOrder_WhenLeavingDuringReloadFails|confirmOrder_WhenLeavingDuringReloadFails
           × [BW-ORDER-UNKNOWN-004] confirmOrder_WhenLeavingDuringReloadFails_ShowsToastAndCheckoutMessage 300ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenLeavingDuringReloadFails_ShowsToastAndCheckoutMessage
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     Test Files  1 failed (1)
          Tests  1 failed | 344 skipped (345)
    結果：測試如預期失敗
    ```
- [x] 4.4 朗讀區域不重寫的斷言可以失敗（BW-QUEUE-RETRY-002；對抗式審查第 3 輪 B1）
  - 原因：`MutationObserver` 的紀錄在推進計時器時已交給空的 callback，之後 `takeRecords()` 一定是空的，斷言永遠通過。改為在 callback 累積紀錄。
  - RED：N/A，只修測試，正式程式碼行為正確且沒有修改；以 mutate 證明能失敗（每次失敗先清空提示再設回）。
    ```text
    mutation: if (showQueueWaiting.value) {
          isQueueStatusStale.value = true -> if (showQueueWaiting.value) { isQueueStatusStale.value = false; void nextTick(() => { isQueueStatusStale.value = true })
    $ docker compose exec -T -e NO_COLOR=1 web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-QUEUE-RETRY-002
     RUN  v4.1.12 /app
     ❯ src/pages/buyer/EventDetailPage.test.ts (353 tests | 1 failed | 352 skipped) 198ms
           × [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops 196ms
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops
    AssertionError: expected [ MutationRecord{ …(1) }, …(3) ] to have a length of +0 but got 4
    - Expected
    + Received
    - 0
    + 4
     ❯ src/pages/buyer/EventDetailPage.test.ts:6509:56
        6507|       await vi.advanceTimersByTimeAsync(5000)
        6508|       expect(getStatusMock()).toHaveBeenCalledTimes(4)
        6509|       expect([...rewrites, ...observer.takeRecords()]).toHaveLength(0)
           |                                                        ^
        6510|       observer.disconnect()
        6511|       expect(staleNotices(wrapper)).toHaveLength(1)
    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
     Test Files  1 failed (1)
          Tests  1 failed | 352 skipped (353)
       Start at  16:21:33
       Duration  7.24s (transform 5.30s, setup 0ms, import 6.41s, tests 198ms, environment 510ms)
    結果：測試如預期失敗
    ```
  - GREEN：見 5.2 最後一次重跑。重構：N/A。

## 5. 收尾

- [x] 5.1 hardener 最終檢查：重複請求、卸載後回應、登入失效、例外分支、計時器清除。
  - 結果：- 重複請求：同時只有一個排隊查詢（pendingQueueStatusQuery）、同時只排一個計時器。
    - 卸載後回應與登入失效：發現原實作只在計時器回呼檢查登入狀態、沒有清除計時器，與 design.md 不符；改為排程處檢查並以 watch 清除（證據見 1.1）。補查前另檢查卸載與登入狀態。
    - 例外分支：查詢例外由 queryQueueStatus 接住並顯示提示或回傳 false，沒有空 catch。
    - 計時器清除：卸載、登入失效、狀態不再是 Waiting 時清除。
  - 2.4 修改後複核：新增的 `await pendingQueueStatusQuery` 不會拋出例外（`queryQueueStatus` 內部已處理失敗），查詢有 30 秒逾時，不會無限等待；等待中卸載頁面只會寫入已卸載元件的狀態，不送出請求。沒有需要補的防禦分支。
  - 2.5 修改後複核：等待到期查詢移到共用函式，仍不拋例外、最多等 30 秒；等待期間 `submitting` 為 true，不能送出訂單或再按「重試」。登入失效時不再寫入訊息，也不安排下一次查詢。
  - 2.6 修改後複核：只在接訊息前多一個字串包含判斷，沒有新的 I/O、非同步或例外分支，沒有需要補的防禦分支。
- [x] 5.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate queue-status-resilience`、`bash scripts/check-doc-paths.sh`。
  - 回歸對應：本 change 修改的 Requirement 中沒有變動的 Scenario（BW-ADMISSION-001～013、BW-ORDER-UNKNOWN-001～003、005～007、BW-FLOW-001～007、BW-QUEUE-A11Y-003～005、BW-DETAIL-001～005、BW-DETAIL-RETRY-001～007）由既有測試涵蓋；BW-ADMISSION-009、011 在 `useQueueAdmission.test.ts`，BW-FLOW-001 沿用既有的瀏覽器量測。核對各 ID 仍有對應測試。
  - 結果：`docker compose exec -T web npx vitest run`
    ```text
     Test Files  65 passed (65)
          Tests  1418 passed (1418)
    exit 0
    ```
    `npx vue-tsc -b --noEmit` 第一次失敗，原因是 refreshQueueStatus 改回傳布林值後型別不符 useQueueAdmission 的 refetchStatus，改以包裝函式傳入後重跑 vitest、vue-tsc、lint、test:bundle。
    ```text
    src/pages/buyer/EventDetailPage.vue(173,3): error TS2322: Type '(isAfterJoining?: boolean) => Promise<boolean>' is not assignable to type '() => Promise<void>'.
      Type 'Promise<boolean>' is not assignable to type 'Promise<void>'.
        Type 'boolean' is not assignable to type 'void'.
    exit 2
    ```
    重跑（vue-tsc 無輸出）：
    ```text
    exit 0
    ```
    `npm run lint`
    ```text
    > web@0.0.0 lint
    > eslint .
    exit 0
    ```
    `npm run test:bundle`
    ```text
     Test Files  1 passed (1)
          Tests  25 passed (25)
    exit 0
    ```
    `openspec validate queue-status-resilience`（長度警告一則）
    ```text
    Change 'queue-status-resilience' is valid
    ⚠ [WARNING] buyer-web-ui/spec.md: ADDED "等待中查詢排隊狀態失敗時自動重試": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    exit 0
    ```
    `bash scripts/check-doc-paths.sh`
    ```text
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
    之後刪除一行無意義的斷言（BW-DETAIL-RETRY-008 測試），重跑 vitest 全套（vue-tsc、lint 亦重跑通過）：
    ```text
     Test Files  65 passed (65)
          Tests  1418 passed (1418)
    ```
    回歸對應：列出的 Scenario 皆有對應測試。BW-ADMISSION-003 在合併標題 `[BW-ADMISSION-002、003]`；BW-FLOW-005 由檢查 `.checkout-bar [aria-live="polite"]` 的既有測試涵蓋（標題不含 ID）；BW-ADMISSION-009、011 在 `useQueueAdmission.test.ts`。
  - 2.4 完成後重跑全部項目（vitest 與 test:bundle 只列結尾；取代上面「重跑通過」的文字敘述）：
    ```text
    $ npx vitest run
     Test Files  65 passed (65)
          Tests  1421 passed (1421)
    exit 0
    $ npx vue-tsc -b --noEmit
    exit 0
    $ npm run lint
    > web@0.0.0 lint
    > eslint .
    exit 0
    $ npm run test:bundle
    dist/assets/select-BhgBlMJO.js                      30.32 kB │ gzip: 10.34 kB
    dist/assets/index-DcQ8_si_.js                       30.88 kB │ gzip: 11.91 kB
    dist/assets/scrollbar-BHitOfIm.js                   46.32 kB │ gzip: 16.32 kB
    dist/assets/table-BRWAYcy2.js                       75.35 kB │ gzip: 25.71 kB
    dist/assets/EventCreatePage-Cxob3dEi.js            104.75 kB │ gzip: 30.25 kB
    dist/assets/_plugin-vue_export-helper-Cn073q2F.js  133.21 kB │ gzip: 50.31 kB
    dist/assets/RedemptionScannerPage-BUYavdnJ.js      141.81 kB │ gzip: 52.45 kB
     RUN  v4.1.12 /app
     Test Files  1 passed (1)
          Tests  25 passed (25)
       Start at  15:32:41
       Duration  6.40s (transform 83ms, setup 0ms, import 108ms, tests 6.17s, environment 0ms)
    exit 0
    $ openspec validate queue-status-resilience
    Change 'queue-status-resilience' is valid
    ⚠ [WARNING] buyer-web-ui/spec.md: ADDED "等待中查詢排隊狀態失敗時自動重試": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
  - 2.5 完成後重跑全部項目（vitest 與 test:bundle 只列失敗行與摘要行）：
    ```text
    $ npx vitest run
     Test Files  65 passed (65)
          Tests  1424 passed (1424)
    exit 0
    $ npx vue-tsc -b --noEmit
    exit 0
    $ npm run lint
    > web@0.0.0 lint
    > eslint .
    exit 0
    $ npm run test:bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
    exit 0
    $ openspec validate queue-status-resilience
    Change 'queue-status-resilience' is valid
    ⚠ [WARNING] buyer-web-ui/spec.md: ADDED "等待中查詢排隊狀態失敗時自動重試": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
  - 2.6 完成後重跑全部項目（vitest 與 test:bundle 只列失敗行與摘要行）：
    ```text
    $ npx vitest run
     Test Files  65 passed (65)
          Tests  1426 passed (1426)
    exit 0
    $ npx vue-tsc -b --noEmit
    exit 0
    $ npm run lint
    > web@0.0.0 lint
    > eslint .
    exit 0
    $ npm run test:bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
    exit 0
    $ openspec validate queue-status-resilience
    Change 'queue-status-resilience' is valid
    ⚠ [WARNING] buyer-web-ui/spec.md: ADDED "等待中查詢排隊狀態失敗時自動重試": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
  - 4.4 完成後重跑（正式程式碼沒有變動，不重跑 test:bundle）：
    ```text
    $ npx vitest run
     Test Files  65 passed (65)
          Tests  1426 passed (1426)
    exit 0
    $ npx vue-tsc -b --noEmit
    exit 0
    $ npm run lint
    > web@0.0.0 lint
    > eslint .
    exit 0
    $ openspec validate queue-status-resilience
    Change 'queue-status-resilience' is valid
    ⚠ [WARNING] buyer-web-ui/spec.md: ADDED "等待中查詢排隊狀態失敗時自動重試": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
- [x] 5.3 真實瀏覽器驗證：等待中攔截排隊狀態查詢使其失敗再恢復、結果不明後入場到期，核對頁面文字；本機無法登入時改以頁內攔截回應的方式驗證並記錄限制。
  - 結果：2026-12-25 以 Chrome 開啟 https://localhost:15173 的「分排測試活動」驗證，分頁全程為 visible，兩個情境皆符合規格。以下為頁面文字與請求紀錄原文。
    - 等待中查詢回 503（12.5 秒內 3 次 `GET /api/events/{id}/queue/entries/me 503`，間隔 5 秒持續重試）：等待畫面仍為「目前前方還有 12 人等待」，並顯示「暫時無法更新排隊狀態，畫面上的人數可能不是最新；系統會自動重試，不需要重新整理。」，頂端沒有錯誤訊息。
    - 恢復（200，人數改為 7）：下一次輪詢後顯示「目前前方還有 7 人等待」，`.stale-notice` 不存在、朗讀區域為空字串。
    - 入場後選 A-1、按「確認訂單」，`POST /api/orders 502`：結帳列顯示「未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。」，頂端沒有訊息。
    - 入場到期，自動查詢得到 Expired：結帳列消失，頂端（`.page-error`）顯示同一則「未收到下單結果…」訊息，另有「入場資格已到期，請重新加入排隊」。
    - 限制：瀏覽器未登入，因此覆寫頁內 `window.fetch` 回傳模擬回應，並只在記憶體放入模擬會員；活動、座位、票種為真實 API 資料（`isQueueModeEnabled` 改為 true）。沒有驗證真實後端的排隊、入場與下單。操作以頁內 `click()` 觸發，未驗證螢幕閱讀器實際朗讀。
    - 本項在 2.4、2.5 修改之前執行；這兩項的時序（到期查詢與下單回應或「重試」交錯、登入失效）只由元件測試驗證。
    - 2.6 修改後重驗「結果不明 → 重試失敗 → 到期」（2026-12-26，同樣以頁內模擬回應，分頁為 visible）：下單 502、座位查詢 500，到期查詢送出後先不回應，按「重試」又失敗，再讓查詢回 `Expired`。放行前頂端為「API 請求失敗（狀態碼 500）」、結帳列為結果不明；放行後結帳列消失，頂端原文為「API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。」，結果不明只出現一次。
