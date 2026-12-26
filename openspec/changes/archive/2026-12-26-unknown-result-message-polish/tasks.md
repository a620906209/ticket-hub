每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試命令：`docker compose exec -T web npx vitest run <測試檔>`，GREEN 條件為該檔全數通過。

## 1. 買家端

- [x] 1.1 付款或取消的結果不明訊息在查得非待付款後移除（BW-PENDING-UNKNOWN-006、008、009）
  - 測試檔：`src/pages/buyer/OrderDetailPage.test.ts`
  - 測試：付款結果不明且仍為 `Pending`，到期自動查詢得 `Paid`、`Expired` 各一；取消結果不明且仍為 `Pending`，到期自動查詢得 `Cancelled`、`Expired` 各一，斷言「未收到取消結果」消失、沒有成功提示、取消 API 只呼叫一次；自動查詢仍為 `Pending` 或失敗時訊息保留；付款明確失敗（`409`）的訊息在自動查詢得 `Expired` 後保留，且先結果不明、再付款得 `409` 的順序也保留；全程付款 API 只呼叫一次，查得 `Paid` 時不顯示成功提示。
  - 預期 RED：查得 `Paid` 或 `Expired` 後頁面仍含「未收到付款結果」或「未收到取消結果」。保留的案例修改前即通過，以 `mutate`（移除「結果不明」或「非 `Pending`」條件，一次一個）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'確認付款'，'Paid'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'確認付款'，'Expired'）
    AssertionError: expected [ Array(1) ] to deeply equal []
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'取消訂單'，'Cancelled'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'取消訂單'，'Expired'）
    AssertionError: expected [ Array(1) ] to deeply equal []
     Test Files  1 failed (1)
          Tests  4 failed | 116 passed (120)
    ```

    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  120 passed (120)
    ```

    重構：N/A（只新增一個條件與常數陣列）。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/composables/usePendingOrderActions.ts -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`，exit=0

    ```text
    $ git stash push -u -- web/src/composables/usePendingOrderActions.ts
    Saved working directory and index state WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ git stash list
    stash@{0}: WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'確認付款'，'Paid'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'確認付款'，'Expired'）
    AssertionError: expected [ Array(1) ] to deeply equal []
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'取消訂單'，'Cancelled'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（'取消訂單'，'Expired'）
    AssertionError: expected [ Array(1) ] to deeply equal []
     Test Files  1 failed (1)
          Tests  4 failed | 116 passed (120)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/unknown-result-message-polish
    Changes not staged for commit:
    	modified:   web/src/composables/usePendingOrderActions.ts
    	modified:   web/src/pages/buyer/OrderDetailPage.test.ts
    Dropped refs/stash@{0} (05857d92475776e370b1772e9568d4d7a00d38f2)
    exit=0
    ```

    mutate（移除「結果不明」條件）：`bash scripts/verify-test-evidence.sh mutate --file web/src/composables/usePendingOrderActions.ts --from " && UNKNOWN_RESULT_MESSAGES.includes(actionErrorMessage.value))" --to ")" -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`，exit=0

    ```text
    mutation:  && UNKNOWN_RESULT_MESSAGES.includes(actionErrorMessage.value)) -> )
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-009] autoRefetch_WhenActionExplicitlyFailed_KeepsFailureMessage（'確認付款'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-009] autoRefetch_WhenActionExplicitlyFailed_KeepsFailureMessage（'取消訂單'）
    AssertionError: expected [] to deeply equal [ '操作被拒' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-009] autoRefetch_WhenExplicitFailureFollowsUnknownResult_KeepsFailureMessage
    AssertionError: expected [] to deeply equal [ '付款被拒' ]
     Test Files  1 failed (1)
          Tests  3 failed | 117 passed (120)
    結果：測試如預期失敗
    ```

    mutate（移除「非 Pending」條件）：`bash scripts/verify-test-evidence.sh mutate --file web/src/composables/usePendingOrderActions.ts --from "detail.status !== 'Pending' && " --to "" -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`，exit=0

    ```text
    mutation: detail.status !== 'Pending' &&  -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-008] autoRefetch_WhenStillUnconfirmed_KeepsUnknownMessage（'確認付款'，'仍為 Pending'）
    AssertionError: expected [] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > 結果不明的訊息與之後的自動查詢 > [BW-PENDING-UNKNOWN-008] autoRefetch_WhenStillUnconfirmed_KeepsUnknownMessage（'取消訂單'，'仍為 Pending'）
    AssertionError: expected [] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     Test Files  1 failed (1)
          Tests  2 failed | 118 passed (120)
    結果：測試如預期失敗
    ```
- [x] 1.2 補測試：結果不明後、重新查詢途中切換訂單（BW-PENDING-UNKNOWN-007）
  - 測試檔：`src/pages/buyer/OrderDetailPage.test.ts`
  - 測試：訂單 A 付款結果不明、重新查詢未回應時切換到訂單 B，之後 A 的查詢回應；B 不顯示 A 的訊息、狀態與成功提示，B 的操作可用。
  - TDD：現行程式已符合，RED 為 N/A；以 `mutate`（移除重新查詢後的 `contextVersion` 檢查）證明會失敗。
  - 紀錄（GREEN／mutate）：

    RED：N/A（現行程式已符合）。

    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  121 passed (121)
    ```

    mutate（移除重新查詢後的 contextVersion 檢查）：`bash scripts/verify-test-evidence.sh mutate --file web/src/composables/usePendingOrderActions.ts --from $'await fetchDetail(\'refresh\')\r\n    if (actionContextVersion !== contextVersion) return\r\n' --to $'await fetchDetail(\'refresh\')\r\n' -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts`，exit=0

    ```text
    mutation: await fetchDetail('refresh')
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-013] confirmPayment_WhenOrderSwitchedDuringUnknownRefresh_ShowsNothing
    AssertionError: expected "Mock" to not be called at all, but actually been called 1 times
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-007] confirmPayment_WhenOrderSwitchedToPendingOrderDuringUnknownRefresh_KeepsNewOrderClean
    AssertionError: expected [ Array(1) ] to deeply equal []
     Test Files  1 failed (1)
          Tests  2 failed | 119 passed (121)
    結果：測試如預期失敗
    ```
- [x] 1.3 頂端的未收到下單結果訊息不被其他錯誤取代（BW-ORDER-UNKNOWN-013～027；回歸 BW-ORDER-UNKNOWN-007～012、BW-LOAD-RACE-005～012、CAPTCHA-BW-QUEUE-002）
  - 測試檔：`src/pages/buyer/EventDetailPage.test.ts`
  - 測試：加入排隊的請求尚未回應時訊息仍在；驗證碼錯誤、`429`、`409 SalesNotOpen`、加入結果不明且仍未加入各一，兩則訊息各出現一次；連續兩次驗證碼錯誤不重複；訊息含移除說明時一併保留；載入失敗與該訊息並列時按「重試」，載入成功而排隊查詢失敗，兩則各出現一次；`403 RealNameRequired`、`409 SalesClosed` 只保留該訊息；與載入失敗並列時加入排隊，請求進行中與 `403` 失敗後都沒有「重試」且有關閉鈕；加入結果不明而重查時登入失效，或查詢期間轉為停售，訊息保留；買家先關閉訊息後再失敗只顯示新的錯誤；加入成功，以及結果不明後查得 `Waiting`、`Admitted`、不需排隊各一，頂端沒有任何錯誤元素。
  - 預期 RED：頂端只剩新的錯誤，不含「未收到下單結果」；重試案例則相反，不含查詢失敗。016 修改前因開始時清空而通過，以 `mutate`（分別移除兩條路徑的清除）證明會失敗。關閉後不再出現的案例修改前即通過，以 `mutate`（只依旗標判斷）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhileRequestPending_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'驗證碼錯誤'）
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'429'）
    AssertionError: expected '請求過於頻繁' to be '請求過於頻繁 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'SalesNotOpen'）
    AssertionError: expected '尚未開賣，請於開賣時間後再試' to be '尚未開賣，請於開賣時間後再試 未收到下單結果，訂單可能已成立。請先到「我的…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'結果不明'）
    AssertionError: expected '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。' to be '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。 未…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'其他錯誤'）
    AssertionError: expected '伺服器發生錯誤' to be '伺服器發生錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFailsTwice_ShowsEachMessageOnce
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-014] retry_WhenLoadSucceedsButQueueQueryFails_ShowsBothMessages
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-017] join_WhenRealNameRequired_KeepsOnlyUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-017] join_WhenSalesClosed_KeepsOnlyUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-018] join_WhenLoadFailureShownTogether_RemovesLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndLoginExpiresOnRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndSalesCloseDuringRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  13 failed | 441 passed (454)
    ```

    目標行為失敗原因：handleJoinQueue 開始時清空頂端訊息（空的 DOMWrapper），之後的錯誤取代提醒；重試案例的提醒沒有與查詢失敗並列。

    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  454 passed (454)
    ```

    重構：N/A。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ git stash list
    stash@{0}: WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhileRequestPending_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'驗證碼錯誤'）
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'429'）
    AssertionError: expected '請求過於頻繁' to be '請求過於頻繁 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'SalesNotOpen'）
    AssertionError: expected '尚未開賣，請於開賣時間後再試' to be '尚未開賣，請於開賣時間後再試 未收到下單結果，訂單可能已成立。請先到「我的…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'結果不明'）
    AssertionError: expected '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。' to be '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。 未…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（'其他錯誤'）
    AssertionError: expected '伺服器發生錯誤' to be '伺服器發生錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-013] join_WhenFailsTwice_ShowsEachMessageOnce
    AssertionError: expected '驗證碼錯誤' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-014] retry_WhenLoadSucceedsButQueueQueryFails_ShowsBothMessages
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-017] join_WhenRealNameRequired_KeepsOnlyUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-017] join_WhenSalesClosed_KeepsOnlyUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-018] join_WhenLoadFailureShownTogether_RemovesLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndLoginExpiresOnRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndSalesCloseDuringRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  13 failed | 441 passed (454)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/unknown-result-message-polish
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/unknown-result-message-polish/tasks.md
    	modified:   web/src/composables/usePendingOrderActions.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/OrderDetailPage.test.ts
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (0066ca36541f7bf2fd8289cd9077af585335a525)
    ```

    mutate（加入成功路徑不清除提醒（016））：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from $'    resolveUnknownOrderByJoining()\r\n    clearQueueQueryError()' --to $'    isOrderResultUnknown = false\r\n    clearQueueQueryError()' -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    mutation:     resolveUnknownOrderByJoining()
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenSucceeds_RemovesUnknownMessage
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 452 passed (454)
    結果：測試如預期失敗
    ```

    mutate（結果不明後確認已排隊的路徑不清除提醒（016））：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from $'    resolveUnknownOrderByJoining()\r\n  }' --to $'    isOrderResultUnknown = false\r\n  }' -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    mutation:     resolveUnknownOrderByJoining()
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'不需排隊'）
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  4 failed | 450 passed (454)
    結果：測試如預期失敗
    ```

    mutate（只依旗標判斷、不看訊息是否仍顯示（015））：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from '!isOrderResultUnknown || !errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE)' --to '!isOrderResultUnknown' -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    mutation: !isOrderResultUnknown || !errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE) -> !isOrderResultUnknown
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-015] join_AfterBuyerClosedUnknownMessage_ShowsOnlyNewError
    AssertionError: expected '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' to be '驗證碼錯誤' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單前送出的查詢 > [BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500）' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack
    AssertionError: expected '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' to be '驗證碼錯誤' // Object.is equality
     Test Files  1 failed (1)
          Tests  3 failed | 451 passed (454)
    結果：測試如預期失敗
    ```

    mutate（移除「確認已排隊」的狀態條件（019））：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "if (status && (!status.queueModeEnabled || status.status === 'Waiting' || status.status === 'Admitted')) {" --to "if (status) {" -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    mutation: if (status && (!status.queueModeEnabled || status.status === 'Waiting' || status.status === 'Admitted')) { -> if (status) {
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndLoginExpiresOnRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndSalesCloseDuringRequery_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  2 failed | 452 passed (454)
    結果：測試如預期失敗
    ```
- [x] 1.4 我的訂單的清單語意與連結說明（BW-MYORDER-A11Y-001）
  - 測試檔：`src/pages/buyer/MyOrdersPage.test.ts`
  - 測試：兩筆同活動訂單，清單有 `role="list"`；每個連結 `aria-describedby` 的每個 id 在頁面上唯一存在，內容依序為該筆的活動名稱與下單時間；連結文字不變。
  - 預期 RED：連結沒有 `aria-describedby`，清單沒有 `role`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts`

    ```text
     FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-A11Y-001] orderList_WhenSameEventHasTwoOrders_LinksDescribedByTitleAndCreatedAt
    AssertionError: expected undefined to be 'list' // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 23 passed (24)
    ```

    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  24 passed (24)
    ```

    重構：N/A。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/MyOrdersPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts`，exit=0

    ```text
    $ git stash push -u -- web/src/pages/buyer/MyOrdersPage.vue
    Saved working directory and index state WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ git stash list
    stash@{0}: WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
     FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-A11Y-001] orderList_WhenSameEventHasTwoOrders_LinksDescribedByTitleAndCreatedAt
    AssertionError: expected undefined to be 'list' // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 23 passed (24)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/unknown-result-message-polish
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/unknown-result-message-polish/tasks.md
    	modified:   web/src/composables/usePendingOrderActions.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/MyOrdersPage.test.ts
    	modified:   web/src/pages/buyer/MyOrdersPage.vue
    	modified:   web/src/pages/buyer/OrderDetailPage.test.ts
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (444bc679a147ac6ab47f1ebe57be0de32b245d81)
    ```

    mutate（只移除 aria-describedby，因 RED 停在第一個 role 斷言）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from ':aria-describedby="`order-title-${order.id} order-created-${order.id}`"' --to 'data-removed="1"' -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts`，exit=0

    ```text
    mutation: :aria-describedby="`order-title-${order.id} order-created-${order.id}`" -> data-removed="1"
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts
     FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-A11Y-001] orderList_WhenSameEventHasTwoOrders_LinksDescribedByTitleAndCreatedAt
    AssertionError: expected [ [], [] ] to deeply equal [ [ '活動 Paid', …(1) ], …(1) ]
     Test Files  1 failed (1)
          Tests  1 failed | 23 passed (24)
    結果：測試如預期失敗
    ```

## 2. 後台

- [x] 2.1 審核結果不明且清單更新失敗的提示（AWU-WRITE-UNKNOWN-005；回歸 AWU-WRITE-UNKNOWN-003）
  - 測試檔：`src/pages/admin/AdminOrganizersPage.test.ts`
  - 測試：核准與駁回各一，結果不明後清單查詢失敗；斷言提示全文、頁面的載入錯誤、原清單仍在、審核 API 只呼叫一次。
  - 預期 RED：提示仍為「請依最新清單確認…」。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/admin/AdminOrganizersPage.test.ts`

    ```text
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-005] review_WhenResultUnknownAndReloadFails_AsksToReloadPage
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-005] review_WhenResultUnknownAndReloadFails_AsksToReloadPage
    AssertionError: expected "Mock" to be called once with arguments: [ Array(1) ]
     Test Files  1 failed (1)
          Tests  2 failed | 13 passed (15)
    ```

    當時未擷取呼叫內容的差異；實作後以還原驗證（`restore --path web/src/pages/admin/AdminOrganizersPage.vue`，exit=0）重跑同一命令補取，`-` 為預期、`+` 為實際：

    ```text
    AssertionError: expected "Mock" to be called once with arguments: [ Array(1) ]
    Received:
      1st Mock call:
      [
    -   "未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。",
    +   "未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。",
      ]
    Number of calls: 1
     Test Files  1 failed (1)
          Tests  2 failed | 13 passed (15)
    ```

    目標行為失敗原因：清單更新失敗時仍提示「請依最新清單確認」。

    GREEN：`docker compose exec -T web npx vitest run src/pages/admin/AdminOrganizersPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  15 passed (15)
    ```

    重構：N/A。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/AdminOrganizersPage.vue -- docker compose exec -T web npx vitest run src/pages/admin/AdminOrganizersPage.test.ts`，exit=0

    ```text
    $ git stash push -u -- web/src/pages/admin/AdminOrganizersPage.vue
    Saved working directory and index state WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ git stash list
    stash@{0}: WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ docker compose exec -T web npx vitest run src/pages/admin/AdminOrganizersPage.test.ts
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-005] review_WhenResultUnknownAndReloadFails_AsksToReloadPage
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-005] review_WhenResultUnknownAndReloadFails_AsksToReloadPage
    AssertionError: expected "Mock" to be called once with arguments: [ Array(1) ]
     Test Files  1 failed (1)
          Tests  2 failed | 13 passed (15)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/unknown-result-message-polish
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/unknown-result-message-polish/tasks.md
    	modified:   web/src/composables/usePendingOrderActions.ts
    	modified:   web/src/pages/admin/AdminOrganizersPage.test.ts
    	modified:   web/src/pages/admin/AdminOrganizersPage.vue
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/MyOrdersPage.test.ts
    	modified:   web/src/pages/buyer/MyOrdersPage.vue
    	modified:   web/src/pages/buyer/OrderDetailPage.test.ts
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (71e2341b409c5bf0e6de6cfac5b4a36934ac96ad)
    ```
- [x] 2.2 訂單列表與明細的時間格式（AWU-ORDER-TIME-001、002；回歸 AWU-ORDER-HOLD-001、AWU-ORDER-LIST-002）
  - 測試檔：`src/pages/admin/AdminOrderListPage.test.ts`、`src/pages/admin/AdminOrderDetailPage.test.ts`
  - 測試：固定目前時間，今年與跨年的建立時間與持有到期時間；斷言顯示文字與 `title`；非 `Pending` 的持有到期時間仍為「—」。
  - 預期 RED：顯示 `toLocaleString()` 的結果，且沒有 `title`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts`

    ```text
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage > [AWU-ORDER-HOLD-001] Pending 訂單顯示待付款標籤與持有到期時間
    AssertionError: expected '訂單明細訂單 Id：order-1狀態：待付款持有到期時間：9/30/20…' to contain '持有到期時間：09/30 10:00'
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage 時間格式 > ['AWU-ORDER-TIME-001'] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（'12/22 09:15'）
    Error: Unable to get .held-until within: <div data-v-cf01b4db="" class="admin-order-detail-page">
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage 時間格式 > ['AWU-ORDER-TIME-002'] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（'2026/12/22 09:15'）
    Error: Unable to get .held-until within: <div data-v-cf01b4db="" class="admin-order-detail-page">
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 後台訂單列表 > [AWU-ORDER-LIST-002] 顯示訂單編號短碼、活動、張數、總金額與建立時間，明細連結使用完整 Id
    AssertionError: expected '10/1/2026, 3:04:05 AM' to be '10/01 03:04' // Object.is equality
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 後台訂單列表 > [AWU-ORDER-HOLD-001] 持有到期時間只對 Pending 訂單顯示，其餘狀態顯示「—」
    AssertionError: expected '9/30/2026, 10:00:00 AM' to be '09/30 10:00' // Object.is equality
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 時間格式 > [AWU-ORDER-TIME-001] orderTimes_WhenCurrentYear_ShowCompactTextWithFullTitle
    AssertionError: expected [ '12/22/2026, 9:05:07 AM' ] to deeply equal [ Array(2) ]
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 時間格式 > [AWU-ORDER-TIME-002] orderTimes_WhenYearChangedBeforeQueryCompletes_ShowYear
    AssertionError: expected [ '12/22/2026, 9:05:07 AM' ] to deeply equal [ '2026/12/22 09:05', …(1) ]
     Test Files  2 failed (2)
          Tests  7 failed | 20 passed (27)
    ```

    目標行為失敗原因：顯示 toLocaleString() 的結果且沒有 title。既有 AWU-ORDER-LIST-002、AWU-ORDER-HOLD-001 的時間斷言隨規格改為新格式。

    GREEN：`docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts`

    ```text
     Test Files  2 passed (2)
          Tests  27 passed (27)
    ```

    重構：N/A。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/AdminOrderListPage.vue --path web/src/pages/admin/AdminOrderDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts`，exit=0

    ```text
    $ git stash push -u -- web/src/pages/admin/AdminOrderListPage.vue web/src/pages/admin/AdminOrderDetailPage.vue
    Saved working directory and index state WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ git stash list
    stash@{0}: WIP on feature/unknown-result-message-polish: d6acc89 spec：unknown-result-message-polish（結果不明訊息的保留與移除、後台訂單時間）提案文件
    $ docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage > [AWU-ORDER-HOLD-001] Pending 訂單顯示待付款標籤與持有到期時間
    AssertionError: expected '訂單明細訂單 Id：order-1狀態：待付款持有到期時間：9/30/20…' to contain '持有到期時間：09/30 10:00'
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage 時間格式 > ['AWU-ORDER-TIME-001'] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（'12/22 09:15'）
    Error: Unable to get .held-until within: <div data-v-cf01b4db="" class="admin-order-detail-page">
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage 時間格式 > ['AWU-ORDER-TIME-002'] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（'2026/12/22 09:15'）
    Error: Unable to get .held-until within: <div data-v-cf01b4db="" class="admin-order-detail-page">
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 後台訂單列表 > [AWU-ORDER-LIST-002] 顯示訂單編號短碼、活動、張數、總金額與建立時間，明細連結使用完整 Id
    AssertionError: expected '10/1/2026, 3:04:05 AM' to be '10/01 03:04' // Object.is equality
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 後台訂單列表 > [AWU-ORDER-HOLD-001] 持有到期時間只對 Pending 訂單顯示，其餘狀態顯示「—」
    AssertionError: expected '9/30/2026, 10:00:00 AM' to be '09/30 10:00' // Object.is equality
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 時間格式 > [AWU-ORDER-TIME-001] orderTimes_WhenCurrentYear_ShowCompactTextWithFullTitle
    AssertionError: expected [ '12/22/2026, 9:05:07 AM' ] to deeply equal [ Array(2) ]
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 時間格式 > [AWU-ORDER-TIME-002] orderTimes_WhenYearChangedBeforeQueryCompletes_ShowYear
    AssertionError: expected [ '12/22/2026, 9:05:07 AM' ] to deeply equal [ '2026/12/22 09:05', …(1) ]
     Test Files  2 failed (2)
          Tests  7 failed | 20 passed (27)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/unknown-result-message-polish
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/unknown-result-message-polish/tasks.md
    	modified:   web/src/composables/usePendingOrderActions.ts
    	modified:   web/src/pages/admin/AdminOrderDetailPage.test.ts
    	modified:   web/src/pages/admin/AdminOrderDetailPage.vue
    	modified:   web/src/pages/admin/AdminOrderListPage.test.ts
    	modified:   web/src/pages/admin/AdminOrderListPage.vue
    	modified:   web/src/pages/admin/AdminOrganizersPage.test.ts
    	modified:   web/src/pages/admin/AdminOrganizersPage.vue
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/MyOrdersPage.test.ts
    	modified:   web/src/pages/buyer/MyOrdersPage.vue
    	modified:   web/src/pages/buyer/OrderDetailPage.test.ts
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (950d4d6f30cdd839192a075ac843f4490a821bd4)
    ```

    mutate（列表不在查詢完成時更新基準時間）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/AdminOrderListPage.vue --from $'    loadedAtMs.value = Date.now()\r\n' --to '' -- docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts`，exit=0

    ```text
    mutation:     loadedAtMs.value = Date.now()
    $ docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts
     FAIL  src/pages/admin/AdminOrderListPage.test.ts > AdminOrderListPage 時間格式 > [AWU-ORDER-TIME-002] orderTimes_WhenYearChangedBeforeQueryCompletes_ShowYear
    AssertionError: expected [ Array(2) ] to deeply equal [ '2026/12/22 09:05', …(1) ]
     Test Files  1 failed | 1 passed (2)
          Tests  1 failed | 26 passed (27)
    結果：測試如預期失敗
    ```

    mutate（詳情頁不在查詢完成時更新基準時間）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/AdminOrderDetailPage.vue --from $'    loadedAtMs.value = Date.now()\r\n' --to '' -- docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts`，exit=0

    ```text
    mutation:     loadedAtMs.value = Date.now()
    $ docker compose exec -T web npx vitest run src/pages/admin/AdminOrderListPage.test.ts src/pages/admin/AdminOrderDetailPage.test.ts
     FAIL  src/pages/admin/AdminOrderDetailPage.test.ts > AdminOrderDetailPage 時間格式 > ['AWU-ORDER-TIME-002'] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（'2026/12/22 09:15'）
    AssertionError: expected [ Array(2) ] to deeply equal [ '2026/12/22 09:15', …(1) ]
     Test Files  1 failed | 1 passed (2)
          Tests  1 failed | 26 passed (27)
    結果：測試如預期失敗
    ```

## 3. 收尾

- [x] 3.1 hardener 最終檢查：重疊請求、切換訂單、離頁、例外分支。
  - 紀錄：

    檢查結果：
    - 重疊請求：付款／取消與明細查詢沿用既有的序號與 contextVersion 防護；清除訊息放在序號檢查之後。後台訂單列表的基準時間同樣在序號檢查之後更新；明細頁只在掛載時查詢一次，沒有重疊請求。
    - 切換訂單、離頁：由 BW-PENDING-UNKNOWN-007、BW-PENDING-013 涵蓋；本次新增的寫入只改元件本地狀態。
    - 例外分支：發現一處缺漏並補上。加入結果不明、重查期間停售且重查本身也失敗時，查詢錯誤與提醒並列，隨後 `clearQueueQueryError` 把提醒一起清掉（違反 BW-ORDER-UNKNOWN-019）。

    補強 RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenSalesCloseAndRequeryFails_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 454 passed (455)
    ```

    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     Test Files  1 passed (1)
          Tests  455 passed (455)
    ```

    重構：N/A。

    還原驗證（mutate，只還原本次補強）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from '  errorMessage.value = findRetainedUnknownMessage()' --to "  errorMessage.value = ''" -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`，exit=0

    ```text
    mutation:   errorMessage.value = findRetainedUnknownMessage() ->   errorMessage.value = ''
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenSalesCloseAndRequeryFails_KeepsUnknownMessage
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 454 passed (455)
    結果：測試如預期失敗
    ```
- [x] 3.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate unknown-result-message-polish`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：

    `docker compose exec -T web npx vitest run`，exit=0

    ```text
     Test Files  66 passed (66)
          Tests  1661 passed (1661)
    ```

    其餘檢查（建置的資產清單略）：

    ```text
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit=0
    $ docker compose exec -T web npm run lint
    > web@0.0.0 lint
    > eslint .
    exit=0
    $ docker compose exec -T web npm run test:bundle
    > web@0.0.0 test:bundle
    > BUNDLE_REPORT=1 vite build && vitest run --config vitest.bundle.config.ts
    vite v8.3.8 building client environment for production...
    ✓ 1718 modules transformed.
    ✓ built in 1.92s
     RUN  v4.1.12 /app
     ✓ build-checks/bundle-splitting.test.ts (25 tests) 6523ms
         ✓ BS-006 使用集合與允許集合非空，使用目錄都有 index.mjs  367ms
         ✓ BS-006 bundle 中的元件目錄都屬於允許集合  329ms
         ✓ BS-008 dist/ 不含 bundle 報告  462ms
         ✓ BS-013 未設定或為 0 時不產生報告，為 1 時產生且對應同一次 build  4774ms
     Test Files  1 passed (1)
          Tests  25 passed (25)
    exit=0
    $ openspec validate unknown-result-message-polish
    Change 'unknown-result-message-polish' is valid
    exit=0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit=0
    ```
- [x] 3.3 對抗式審查第 1 輪補強（BW-ORDER-UNKNOWN-014、020、021、022）
  - 紀錄：提醒已移到頂端後又得知有選擇被移除時，同一則提醒會出現兩次（020）；加入期間「重試」又失敗時，加入成功會清掉載入失敗與「重試」（021）；另補測試，保護「並列只適用於結果不明」的條件（014 護欄測試，既有行為，RED 為 N/A，以 mutate 證明）；加入失敗的錯誤會被之後得知的移除說明蓋掉（022）；另補護欄測試，保護再次重試時不弄丟已有的移除說明（020 護欄）。

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-021] join_WhenSucceedsAfterRetryFails_KeepsLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
        6484|       expect(pageError(wrapper).text()).toBe(LOAD_FAILED)
     Test Files  1 failed (1)
          Tests  2 failed | 456 passed (458)
    ```

    020 的 Expected／Received（同樣在修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-ORDER-UNKNOWN-020"`

    ```text
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    ```

    GREEN：同一命令

    ```text
     Test Files  1 passed (1)
          Tests  458 passed (458)
    ```

    重構：N/A。還原驗證（`scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue`，一次一個改動）：

    ```text
    mutation: errorMessage.value = retained ? errorMessage.value.replace(retained, message) : `${errorMessage.value} ${message}` -> errorMessage.value = `${errorMessage.value} ${message}`
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  1 failed | 457 passed (458)
    結果：測試如預期失敗
    exit=0
    mutation: errorMessage.value = isLoadFailed.value ? errorMessage.value.replace(retained, '').trim() : '' -> errorMessage.value = ''
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-021] join_WhenSucceedsAfterRetryFails_KeepsLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
        6484|       expect(pageError(wrapper).text()).toBe(LOAD_FAILED)
     Test Files  1 failed (1)
          Tests  1 failed | 457 passed (458)
    結果：測試如預期失敗
    exit=0
    mutation: (isShowingQueueQueryError && message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) -> isShowingQueueQueryError
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-ORDER-UNKNOWN-014] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage
    AssertionError: expected '排隊狀態查詢失敗 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 457 passed (458)
    結果：測試如預期失敗
    exit=0
    ```

    022 的 RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  1 failed | 458 passed (459)
    ```

    目標行為失敗原因：無結帳列時重新寫入提醒，會整段覆蓋頂端，連帶蓋掉加入失敗的錯誤。GREEN（同一命令，改為就地取代該則提醒）：

    ```text
     Test Files  1 passed (1)
          Tests  459 passed (459)
    ```

    022 修改後的還原驗證（同一支腳本的 mutate，一次一個改動，取代上方對舊寫法的紀錄）：

    ```text
    mutation: errorMessage.value = errorMessage.value.replace(retained, message) -> showPageError(message)
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  2 failed | 457 passed (459)
    結果：測試如預期失敗
    exit=0
    mutation: if (retained !== '') { -> if (false) {
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  3 failed | 456 passed (459)
    結果：測試如預期失敗
    exit=0
    mutation: if (!retained.includes(message)) errorMessage -> errorMessage
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     Test Files  1 passed (1)
          Tests  459 passed (459)
    結果：測試仍通過，證據不成立
    exit=1
    mutation: errorMessage.value = isLoadFailed.value ? errorMessage.value.replace(retained, '').trim() : '' -> errorMessage.value = ''
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-021] join_WhenSucceedsAfterRetryFails_KeepsLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 458 passed (459)
    結果：測試如預期失敗
    exit=0
    mutation: (isShowingQueueQueryError && message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) -> isShowingQueueQueryError
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-ORDER-UNKNOWN-014 護欄] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage
    AssertionError: expected '排隊狀態查詢失敗 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "排隊狀態查詢失敗 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
     Test Files  1 failed (1)
          Tests  1 failed | 458 passed (459)
    結果：測試如預期失敗
    exit=0
    ```

    第三個改動當時沒有測試抓得到，因此補 020 護欄測試；補上後全部通過，且同一改動會失敗：

    ```text
     Test Files  1 passed (1)
          Tests  460 passed (460)
    mutation: if (!retained.includes(message)) errorMessage -> errorMessage
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-020 護欄] retry_WhenReminderAtTopHasRemovalNoteAndNothingNewRemoved_KeepsNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:7320:41
     Test Files  1 failed (1)
          Tests  1 failed | 459 passed (460)
    結果：測試如預期失敗
    exit=0
    ```

    全套：`docker compose exec -T web npx vitest run`；`npx vue-tsc -b --noEmit` 與 `npm run lint` 皆 exit=0。

    ```text
     Test Files  66 passed (66)
          Tests  1666 passed (1666)
    ```
- [x] 3.4 真實瀏覽器驗證（無頭 Chrome 連本機開發站台，API 全部以模擬回應，不打後端）
  - 紀錄：Chrome 擴充功能未連線，改用同目錄的腳本。`node openspec/changes/unknown-result-message-polish/browser-check.mjs openspec/changes/unknown-result-message-polish/browser-mock.js`

    ```text
    PASS 審核 504 且清單 500 顯示新提示
    PASS 舊清單仍在
    PASS 我的訂單 role=list
    PASS 連結描述指到存在的元素
       連結名稱／描述：前往付款／測試活動 2026/12/26（週六） 11:29
    PASS 付款 504 後顯示付款結果不明
    PASS 後台訂單列表時間附完整 title
       列表時間（文字｜title）：12/26 11:29｜2026/12/26 11:29:31、12/26 12:29｜2026/12/26 12:29:40
       未模擬：GET /organizers/mine
    PASS 下單 504 後出現結果不明
    PASS 資格到期後在加入排隊畫面頂端保留結果不明
    PASS 後台訂單明細到期時間
       明細時間（文字｜title）：12/26 12:29｜2026/12/26 12:29:41
       未模擬：GET /organizers/mine
    PASS 驗證碼錯誤時兩則並列
       頂端文字：驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。
    PASS 加入成功後頂端清空並進入等待
    PASS 到期自動查得 Paid 後訊息消失
    PASS 沒有補成功提示
       明細查詢次數：3
    失敗 0
    ```
- [x] 3.5 審查第 3 輪補強（BW-ORDER-UNKNOWN-023、024）
  - 測試：提醒含移除說明時，在結帳列、在頂端（重試成功與仍失敗）、重試途中移到頂端各一，說明都保留；另一筆結果不明的訂單不沿用說明；重試途中加入排隊失敗，錯誤與提醒並列。
  - 紀錄：再按一次「重試」會弄丟移除說明（023）；重試途中加入失敗的錯誤會被重新顯示的提醒蓋掉（024）。改以旗標記住移除說明後，3.3 的 `retained.includes(message)` 判斷已不需要而移除；該處的 020 護欄測試改標為 023。「重試途中移到頂端」與「另一筆訂單不沿用」兩案例修改前即通過，以下方 mutate 證明會失敗。

    023 的 RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderInCheckoutBarHasRemovalNote_KeepsNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:7316:43
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderAlreadyAtTopHasRemovalNote_KeepsNote（'成功'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:7332:41
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderAlreadyAtTopHasRemovalNote_KeepsNote（'仍失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:7332:41
     Test Files  1 failed (1)
          Tests  3 failed | 460 passed (463)
    ```

    GREEN：同一命令

    ```text
     Test Files  1 passed (1)
          Tests  463 passed (463)
    ```

    024 的 RED（023 修好後、修改本項程式碼前）：同一命令

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-024] join_WhenFailsDuringRetry_KeepsJoinErrorWithReminder
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     ❯ src/pages/buyer/EventDetailPage.test.ts:6498:41
     Test Files  1 failed (1)
          Tests  1 failed | 463 passed (464)
    ```

    GREEN：同一命令；第二段為再補「另一筆訂單不沿用」測試後

    ```text
     Test Files  1 passed (1)
          Tests  464 passed (464)

     Test Files  1 passed (1)
          Tests  465 passed (465)
    ```

    重構：N/A。還原驗證（`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue`，一次一個改動，涵蓋最終寫法，取代 3.3 對舊寫法的紀錄）：

    ```text
    mutation:   hasRemovedByUnknownOrder = false ->   void 0
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023 護欄] confirmOrder_WhenNextUnknownOrderRemovesNothing_ShowsNoNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  1 failed | 464 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: if (hasRemovedSelections) hasRemovedByUnknownOrder = true -> hasRemovedByUnknownOrder = hasRemovedSelections
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderInCheckoutBarHasRemovalNote_KeepsNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderAlreadyAtTopHasRemovalNote_KeepsNote（'成功'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderAlreadyAtTopHasRemovalNote_KeepsNote（'仍失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderWithNoteMovesToTopMeanwhile_KeepsNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  4 failed | 461 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: errorMessage.value = errorMessage.value.replace(retained, message) -> showPageError(message)
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  3 failed | 462 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: if (retained !== '') { -> if (false) {
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' // Object.is equality
    Expected: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce
    AssertionError: expected '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError
    AssertionError: expected '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-ORDER-UNKNOWN-023] retry_WhenReminderWithNoteMovesToTopMeanwhile_KeepsNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
     Test Files  1 failed (1)
          Tests  4 failed | 461 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: isLoadFailed.value || message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE) -> isLoadFailed.value
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-014] retry_WhenLoadSucceedsButQueueQueryFails_ShowsBothMessages
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
    Expected: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-024] join_WhenFailsDuringRetry_KeepsJoinErrorWithReminder
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定…' // Object.is equality
    Expected: "驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
     Test Files  1 failed (1)
          Tests  2 failed | 463 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: isLoadFailed.value || message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE) -> true
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-ORDER-UNKNOWN-014 護欄] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage
    AssertionError: expected '排隊狀態查詢失敗 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "排隊狀態查詢失敗 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
     Test Files  1 failed (1)
          Tests  1 failed | 464 passed (465)
    結果：測試如預期失敗
    exit=0
    mutation: errorMessage.value = isLoadFailed.value ? errorMessage.value.replace(retained, '').trim() : '' -> errorMessage.value = ''
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-021] join_WhenSucceedsAfterRetryFails_KeepsLoadFailureAndRetry
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 464 passed (465)
    結果：測試如預期失敗
    exit=0
    ```

    hardener 複查（3.3～3.5 的修改）：只改元件本地的訊息與旗標，沒有新增請求；重疊載入沿用既有序號，旗標在下一筆結果不明的訂單開始時重設。沒有其他缺漏。

    全套（全部修改完成後）：

    ```text
    $ docker compose exec -T web npx vitest run
     Test Files  66 passed (66)
          Tests  1671 passed (1671)
    $ docker compose exec -T web npx vue-tsc -b --noEmit ／ npm run lint
    vue-tsc exit=0

    > web@0.0.0 lint
    > eslint .

    lint exit=0
    $ docker compose exec -T web npm run test:bundle
    dist/assets/errors-B9r8VhHx.js                       0.47 kB │ gzip:  0.35 kB
    ✓ built in 2.10s
     Test Files  1 passed (1)
          Tests  25 passed (25)
    $ openspec validate unknown-result-message-polish
    Change 'unknown-result-message-polish' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```

    瀏覽器腳本重跑（命令同 3.4）：

    ```text
    PASS 審核 504 且清單 500 顯示新提示
    PASS 舊清單仍在
    PASS 付款 504 後顯示付款結果不明
    PASS 我的訂單 role=list
    PASS 後台訂單列表時間附完整 title
    PASS 連結描述指到存在的元素
       列表時間（文字｜title）：12/26 11:59｜2026/12/26 11:59:16、12/26 12:59｜2026/12/26 12:59:25
       連結名稱／描述：前往付款／測試活動 2026/12/26（週六） 11:59
       未模擬：GET /organizers/mine
    PASS 下單 504 後出現結果不明
    PASS 資格到期後在加入排隊畫面頂端保留結果不明
    PASS 後台訂單明細到期時間
       明細時間（文字｜title）：12/26 12:59｜2026/12/26 12:59:26
       未模擬：GET /organizers/mine
    PASS 驗證碼錯誤時兩則並列
       頂端文字：驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。
    PASS 加入成功後頂端清空並進入等待
    PASS 到期自動查得 Paid 後訊息消失
    PASS 沒有補成功提示
       明細查詢次數：3
    失敗 0
    ```
- [x] 3.6 對抗式審查補強（BW-ORDER-UNKNOWN-025、026）
  - 測試：重新查詢完成前就顯示提醒；期間加入排隊成功後，重新查詢成功、有選擇被移除、失敗，以及買家離頁，都不再顯示提醒；重試途中關閉提醒後，載入成功或失敗都不再顯示，有選擇被移除時仍說明，下一筆訂單照常提醒；首次重新查詢完成前關閉提醒並離頁，不跳提示訊息。
  - 紀錄：「有選擇被移除仍說明」「下一筆訂單照常提醒」「離頁不跳提示」三案例是護欄，以下方 mutate 證明會失敗（離頁案例於修改後補上，故不在 RED 內）。`showUnknownOrderResult` 內重新顯示時重設關閉旗標的那一行沒有專屬測試：只有「關閉 → 因移除而再顯示 → 又一次載入失敗 → 再重試」才看得出差別，而再顯示後的第二次載入失敗要靠離頁失敗觸發的重新同步，離頁途中又不查詢到期狀態，嘗試寫測試未能走到該狀態；該行保留作為防護。

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] confirmOrder_WhileReloadPending_AlreadyShowsReminder
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality

    - Expected:
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

    + Received:
    false

     ❯ src/pages/buyer/EventDetailPage.test.ts:6543:76

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/6]⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'沒有選擇被移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/6]⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'有選擇被移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/6]⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'載入失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/6]⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_WhenBuyerClosesReminderMeanwhile_DoesNotShowItAgain（'載入失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500）' // Object.is equality

    Expected: "API 請求失敗（狀態碼 500）"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6580:76

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/6]⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_WhenBuyerClosesReminderMeanwhile_DoesNotShowItAgain（'載入成功'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '' // Object.is equality

    - Expected
    + Received

    + 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。

     ❯ src/pages/buyer/EventDetailPage.test.ts:6580:76

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[6/6]⎯


     Test Files  1 failed (1)
          Tests  6 failed | 467 passed (473)
       Start at  08:30:18
       Duration  32.10s (transform 6.18s, setup 0ms, import 7.42s, tests 23.99s, environment 542ms)
    ```

    GREEN：同一命令；第二段為再補離頁案例後

    ```text
     Test Files  1 passed (1)
          Tests  473 passed (473)

     Test Files  1 passed (1)
          Tests  474 passed (474)
    ```

    審查後補強「關閉提醒後離頁不跳提示訊息」。RED（修改正式程式碼前，同一命令；當次另有一個案例因測試準備步驟錯誤而失敗，該案例已移除，見紀錄）：

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] confirmOrder_WhenBuyerClosesReminderThenLeavesDuringReload_ShowsNoToast
    AssertionError: expected "Mock" to not be called at all, but actually been called 1 times

    Received:

      1st Mock call:

        Array [
          Object {
            "duration": 10000,
            "message": "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。",
            "showClose": true,
          },
        ]


    Number of calls: 1

     ❯ src/pages/buyer/EventDetailPage.test.ts:6622:30
        6620|       await flushPromises()
        6621|
        6622|       expect(messageSpy).not.toHaveBeenCalled()
           |                              ^
        6623|     })
        6624|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_AfterReminderReshownForRemoval_KeepsReminder
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6644:32
        6642|       await confirmOrder(wrapper)
        6643|       await expireAdmission(serve)
        6644|       expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
           |                                ^
        6645|       await closeButton(wrapper).trigger('click')
        6646|       reload.resolve(buildSeats({ 'seat-1': 'Held' }))

     Test Files  1 failed (1)
          Tests  2 failed | 474 passed (476)
    ```

    GREEN：同一命令

    ```text
     Test Files  1 passed (1)
          Tests  475 passed (475)
    ```

    重構：`handleRetryLoad` 與 `handleUnknownOrderResult` 共用 `showReloadedSelectionResult`，與修正同時完成，結果見 GREEN。

    還原驗證（一次一個改動；`mutation:` 行為實際替換的字串，只略去通過與略過的測試列及分隔線）：

    ```text
    ### 1 不立即顯示提醒
    mutation:   showUnknownOrderResult(false) -> （刪除）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] confirmOrder_WhileReloadPending_AlreadyShowsReminder
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality

    - Expected:
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

    + Received:
    false

     ❯ src/pages/buyer/EventDetailPage.test.ts:6543:76
        6541|     it('[BW-ORDER-UNKNOWN-025] confirmOrder_WhileReloadPending_Already…
        6542|       const { wrapper, showJoinScreen } = await mountReloadingAfterUnk…
        6543|       expect(actionError(wrapper).exists() && actionError(wrapper).tex…
           |                                                                            ^
        6544|
        6545|       await showJoinScreen()

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] confirmOrder_WhenBuyerClosesReminderThenLeavesDuringReload_ShowsNoToast
    Error: Cannot call trigger on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6616:33
        6614|       const { wrapper, reload, showJoinScreen } = await mountReloading…
        6615|       await showJoinScreen()
        6616|       await closeButton(wrapper).trigger('click')
           |                                 ^
        6617|
        6618|       startLeavingPage()

     Test Files  1 failed (1)
          Tests  2 failed | 68 passed | 405 skipped (475)
       Start at  08:43:39
       Duration  13.57s (transform 5.72s, setup 0ms, import 6.95s, tests 5.94s, environment 547ms)

    結果：測試如預期失敗
    exit=0

    ### 2 不檢查狀態是否已解除
    mutation: if (isOrderResultUnknown) showUnknownOrderResult(invalidSelectionMessage !== '') -> if (true) showUnknownOrderResult(invalidSelectionMessage !== '')
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterBuyerMovedOnToAnotherOrder_ShowsNormalInvalidSelections
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality

    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:5774:43
        5772|       await clickRetry(wrapper)
        5773|
        5774|       expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其…
           |                                           ^
        5775|     })
        5776|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep
    AssertionError: expected 'Concert2099/12/31（週四） 20:00Venue 販售期間…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "Concert2099/12/31（週四） 20:00Venue 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000確認訂單內容A-2NT$1,000總金額 NT$1,000確認訂單後，系統為你保留 10 分鐘；期限內未付款，訂單會自動取消並釋出座位與票券。付款完成後才會出票，票券與 QR Code 可在「我的訂單」查看。我已閱讀並同意注意事項未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。返回改選 確認訂單"

     ❯ expectNoUnknownMessage src/pages/buyer/EventDetailPage.test.ts:6169:32
        6167|
        6168|   function expectNoUnknownMessage(wrapper: ReturnType<typeof mount>) {
        6169|     expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
           |                                ^
        6170|   }
        6171|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6341:7

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。Concert2099/12/31（週四） 20:00Venue前往購票 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"

     ❯ expectNoUnknownMessage src/pages/buyer/EventDetailPage.test.ts:6169:32
        6167|
        6168|   function expectNoUnknownMessage(wrapper: ReturnType<typeof mount>) {
        6169|     expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
           |                                ^
        6170|   }
        6171|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6357:9

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'沒有選擇被移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24
        6563|
        6564|       const text = pageError(wrapper).exists() ? pageError(wrapper).te…
        6565|       expect(text).not.toContain(ORDER_UNKNOWN)
           |                        ^
        6566|       expect(text).toMatch(expected)
        6567|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'有選擇被移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24
        6563|
        6564|       const text = pageError(wrapper).exists() ? pageError(wrapper).te…
        6565|       expect(text).not.toContain(ORDER_UNKNOWN)
           |                        ^
        6566|       expect(text).toMatch(expected)
        6567|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'載入失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6565:24
        6563|
        6564|       const text = pageError(wrapper).exists() ? pageError(wrapper).te…
        6565|       expect(text).not.toContain(ORDER_UNKNOWN)
           |                        ^
        6566|       expect(text).toMatch(expected)
        6567|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-ORDER-UNKNOWN-014 護欄] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage
    AssertionError: expected '排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality

    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "排隊狀態查詢失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6821:41
        6819|       await clickRetry(wrapper)
        6820|
        6821|       expect(pageError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選…
           |                                         ^
        6822|     })
        6823|

     Test Files  1 failed (1)
          Tests  8 failed | 62 passed | 405 skipped (475)
       Start at  08:43:54
       Duration  13.55s (transform 5.60s, setup 0ms, import 6.83s, tests 6.10s, environment 488ms)

    結果：測試如預期失敗
    exit=0

    ### 3 解除後不說明被移除的選擇
    mutation: else if (invalidSelectionMessage !== '') showCheckoutMessage(invalidSelectionMessage) -> （刪除）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterBuyerMovedOnToAnotherOrder_ShowsNormalInvalidSelections
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality

    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次"

     ❯ src/pages/buyer/EventDetailPage.test.ts:5774:43
        5772|       await clickRetry(wrapper)
        5773|
        5774|       expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其…
           |                                           ^
        5775|     })
        5776|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6342:39
        6340|
        6341|       expectNoUnknownMessage(wrapper)
        6342|       expect(confirmStepError(wrapper).text()).toMatch(REMOVAL)
           |                                       ^
        6343|       expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
        6344|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入成功）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明）
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6358:34
        6356|
        6357|         expectNoUnknownMessage(wrapper)
        6358|         expect(pageError(wrapper).text()).toMatch(REMOVAL)
           |                                  ^
        6359|       },
        6360|     )

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（'有選擇被移除'）
    AssertionError: expected '' to match /已從選擇中移除|請重新選擇/

    - Expected:
    /已從選擇中移除|請重新選擇/

    + Received:
    ""

     ❯ src/pages/buyer/EventDetailPage.test.ts:6566:20
        6564|       const text = pageError(wrapper).exists() ? pageError(wrapper).te…
        6565|       expect(text).not.toContain(ORDER_UNKNOWN)
        6566|       expect(text).toMatch(expected)
           |                    ^
        6567|     })
        6568|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單錯誤在結帳列消失時的處理 > [BW-ORDER-UNKNOWN-014 護欄] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage
    AssertionError: expected '排隊狀態查詢失敗' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality

    Expected: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
    Received: "排隊狀態查詢失敗"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6821:41
        6819|       await clickRetry(wrapper)
        6820|
        6821|       expect(pageError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選…
           |                                         ^
        6822|     })
        6823|

     Test Files  1 failed (1)
          Tests  6 failed | 64 passed | 405 skipped (475)
       Start at  08:44:09
       Duration  13.30s (transform 5.58s, setup 0ms, import 6.76s, tests 5.91s, environment 498ms)

    結果：測試如預期失敗
    exit=0

    ### 4 解除後離頁仍跳提示
    mutation: isReminderNeeded = isOrderResultUnknown &&  -> isReminderNeeded = 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-025] join_WhenSucceedsThenBuyerLeavesBeforeReloadCompletes_ShowsNoToast
    AssertionError: expected "Mock" to not be called at all, but actually been called 1 times

    Received:

      1st Mock call:

        Array [
          Object {
            "duration": 10000,
            "message": "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。",
            "showClose": true,
          },
        ]

    Number of calls: 1

     ❯ src/pages/buyer/EventDetailPage.test.ts:6582:30
        6580|       await flushPromises()
        6581|
        6582|       expect(messageSpy).not.toHaveBeenCalled()
           |                              ^
        6583|     })
        6584|

     Test Files  1 failed (1)
          Tests  1 failed | 69 passed | 405 skipped (475)
       Start at  08:44:24
       Duration  14.17s (transform 6.18s, setup 0ms, import 7.42s, tests 6.06s, environment 539ms)

    結果：測試如預期失敗
    exit=0

    ### 5 關閉後離頁仍跳提示
    mutation: isReminderNeeded = isOrderResultUnknown && !isUnknownReminderDismissed -> isReminderNeeded = isOrderResultUnknown
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] confirmOrder_WhenBuyerClosesReminderThenLeavesDuringReload_ShowsNoToast
    AssertionError: expected "Mock" to not be called at all, but actually been called 1 times

    Received:

      1st Mock call:

        Array [
          Object {
            "duration": 10000,
            "message": "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。",
            "showClose": true,
          },
        ]

    Number of calls: 1

     ❯ src/pages/buyer/EventDetailPage.test.ts:6622:30
        6620|       await flushPromises()
        6621|
        6622|       expect(messageSpy).not.toHaveBeenCalled()
           |                              ^
        6623|     })
        6624|

     Test Files  1 failed (1)
          Tests  1 failed | 69 passed | 405 skipped (475)
       Start at  08:44:40
       Duration  13.53s (transform 5.69s, setup 0ms, import 6.86s, tests 5.97s, environment 575ms)

    結果：測試如預期失敗
    exit=0

    ### 6 不記錄已關閉
    mutation:     isUnknownReminderDismissed = true -> （刪除）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_WhenBuyerClosesReminderMeanwhile_DoesNotShowItAgain（'載入失敗'）
    AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be 'API 請求失敗（狀態碼 500）' // Object.is equality

    Expected: "API 請求失敗（狀態碼 500）"
    Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ src/pages/buyer/EventDetailPage.test.ts:6596:76
        6594|       await flushPromises()
        6595|
        6596|       expect(pageError(wrapper).exists() ? pageError(wrapper).text() :…
           |                                                                            ^
        6597|     })
        6598|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_WhenBuyerClosesReminderMeanwhile_DoesNotShowItAgain（'載入成功'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' to be '' // Object.is equality

    - Expected
    + Received

    + 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。

     ❯ src/pages/buyer/EventDetailPage.test.ts:6596:76
        6594|       await flushPromises()
        6595|
        6596|       expect(pageError(wrapper).exists() ? pageError(wrapper).text() :…
           |                                                                            ^
        6597|     })
        6598|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] confirmOrder_WhenBuyerClosesReminderThenLeavesDuringReload_ShowsNoToast
    AssertionError: expected "Mock" to not be called at all, but actually been called 1 times

    Received:

      1st Mock call:

        Array [
          Object {
            "duration": 10000,
            "message": "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。",
            "showClose": true,
          },
        ]

    Number of calls: 1

     ❯ src/pages/buyer/EventDetailPage.test.ts:6622:30
        6620|       await flushPromises()
        6621|
        6622|       expect(messageSpy).not.toHaveBeenCalled()
           |                              ^
        6623|     })
        6624|

     Test Files  1 failed (1)
          Tests  3 failed | 67 passed | 405 skipped (475)
       Start at  08:44:55
       Duration  13.56s (transform 5.85s, setup 0ms, import 7.08s, tests 5.82s, environment 524ms)

    結果：測試如預期失敗
    exit=0

    ### 7 關閉後移除選擇也不說明
    mutation: if (isUnknownReminderDismissed && !hasRemovedSelections) return -> if (isUnknownReminderDismissed) return
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] retry_WhenSelectionRemovedAfterBuyerClosedReminder_ExplainsRemoval
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality

    - Expected:
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

    + Received:
    false

     ❯ src/pages/buyer/EventDetailPage.test.ts:6608:72
        6606|       await flushPromises()
        6607|
        6608|       expect(pageError(wrapper).exists() && pageError(wrapper).text())…
           |                                                                        ^
        6609|     })
        6610|

     Test Files  1 failed (1)
          Tests  1 failed | 69 passed | 405 skipped (475)
       Start at  08:45:10
       Duration  13.93s (transform 5.90s, setup 0ms, import 7.15s, tests 6.11s, environment 538ms)

    結果：測試如預期失敗
    exit=0

    ### 8 下一筆訂單沿用已關閉
    mutation:   hasRemovedByUnknownOrder = false
      isUnknownReminderDismissed = false ->   hasRemovedByUnknownOrder = false
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-026] confirmOrder_WhenNextOrderUnknownAfterClosingReminder_ShowsReminder
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality

    - Expected:
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

    + Received:
    false

     ❯ src/pages/buyer/EventDetailPage.test.ts:6636:76
        6634|
        6635|       expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
        6636|       expect(actionError(wrapper).exists() && actionError(wrapper).tex…
           |                                                                            ^
        6637|     })
        6638|

     Test Files  1 failed (1)
          Tests  1 failed | 69 passed | 405 skipped (475)
       Start at  08:48:09
       Duration  14.04s (transform 5.88s, setup 0ms, import 7.10s, tests 6.19s, environment 602ms)

    結果：測試如預期失敗
    exit=0
    ```

    hardener 複查：沒有新增請求；`await` 之後先確認狀態仍未解除才寫訊息；旗標在下一筆結果不明的訂單開始時重設；重新載入的失敗由 `runLoad` 內部處理，不會產生未捕捉的 rejection。沒有其他缺漏。

    全套（全部修改完成後）：

    ```text
    $ docker compose exec -T web npx vitest run
     Test Files  66 passed (66)
          Tests  1681 passed (1681)
    $ docker compose exec -T web npx vue-tsc -b --noEmit ／ npm run lint
    tsc=0

    > web@0.0.0 lint
    > eslint .

    lint=0
    $ docker compose exec -T web npm run test:bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
    $ openspec validate unknown-result-message-polish
    Change 'unknown-result-message-polish' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```

    瀏覽器腳本重跑（命令同 3.4；025、026 只有元件測試，未在瀏覽器驗證）：

    ```text
    PASS 審核 504 且清單 500 顯示新提示
    PASS 舊清單仍在
    PASS 我的訂單 role=list
    PASS 連結描述指到存在的元素
       連結名稱／描述：前往付款／測試活動 2026/12/26（週六） 15:51
    PASS 付款 504 後顯示付款結果不明
    PASS 後台訂單列表時間附完整 title
       列表時間（文字｜title）：12/26 15:51｜2026/12/26 15:51:04、12/26 16:51｜2026/12/26 16:51:13
       未模擬：GET /organizers/mine
    PASS 下單 504 後出現結果不明
    PASS 資格到期後在加入排隊畫面頂端保留結果不明
    PASS 後台訂單明細到期時間
       明細時間（文字｜title）：12/26 16:51｜2026/12/26 16:51:14
       未模擬：GET /organizers/mine
    PASS 驗證碼錯誤時兩則並列
       頂端文字：驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。
    PASS 加入成功後頂端清空並進入等待
    PASS 到期自動查得 Paid 後訊息消失
    PASS 沒有補成功提示
       明細查詢次數：3
    失敗 0
    ```

- [x] 3.7 提醒移到頂端後結帳列又出現時只顯示一次（BW-ORDER-UNKNOWN-027）
  - 測試：重新查詢完成前移到頂端、加入排隊回應 `409 SalesClosed` 後查詢完成（有、無選擇被移除）；「重試」途中移到頂端、之後查得已入場。全頁只出現一次，且在結帳列。

    RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'沒有選擇被移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'有選擇被移除'）
    AssertionError: expected [ '', …(2) ] to have a length of 2 but got 3

    - Expected
    + Received

    - 2
    + 3

     ❯ src/pages/buyer/EventDetailPage.test.ts:6640:51
        6638|       await flushPromises()
        6639|
        6640|       expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
           |                                                   ^
        6641|       expect(actionError(wrapper).text()).toBe(expected)
        6642|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] retry_WhenAdmittedAfterReminderMovedToTop_ShowsReminderOnce
    AssertionError: expected [ '', …(2) ] to have a length of 2 but got 3

    - Expected
    + Received

    - 2
    + 3

     ❯ src/pages/buyer/EventDetailPage.test.ts:6651:51
        6649|       await flushPromises()
        6650|
        6651|       expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
           |                                                   ^
        6652|       expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
        6653|     })

     Test Files  1 failed (1)
          Tests  3 failed | 475 passed (478)
       Start at  08:55:39
       Duration  30.86s (transform 6.21s, setup 0ms, import 7.43s, tests 22.74s, environment 534ms)
    ```

    GREEN：同一命令

    ```text
     Test Files  1 passed (1)
          Tests  478 passed (478)
    ```

    重構：N/A。還原驗證（`scripts/verify-test-evidence.sh mutate`，略去通過與略過的測試列）：

    ```text
    mutation:     if (retained !== '') errorMessage.value = errorMessage.value.replace(retained, '').trim() -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'沒有選擇被移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'有選擇被移除'）
    AssertionError: expected [ '', …(2) ] to have a length of 2 but got 3

    - Expected
    + Received

    - 2
    + 3

     ❯ src/pages/buyer/EventDetailPage.test.ts:6640:51
        6638|       await flushPromises()
        6639|
        6640|       expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
           |                                                   ^
        6641|       expect(actionError(wrapper).text()).toBe(expected)
        6642|     })

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] retry_WhenAdmittedAfterReminderMovedToTop_ShowsReminderOnce
    AssertionError: expected [ '', …(2) ] to have a length of 2 but got 3

    - Expected
    + Received

    - 2
    + 3

     ❯ src/pages/buyer/EventDetailPage.test.ts:6651:51
        6649|       await flushPromises()
        6650|
        6651|       expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
           |                                                   ^
        6652|       expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
        6653|     })

     Test Files  1 failed (1)
          Tests  3 failed | 70 passed | 405 skipped (478)
       Start at  08:57:01
       Duration  14.08s (transform 5.54s, setup 0ms, import 6.72s, tests 6.68s, environment 528ms)

    結果：測試如預期失敗
    exit=0
    ```

    審查後補測試 `join_WhenSalesClosedAndReloadFails_KeepsLoadErrorAtTop`（重新查詢失敗時只移走提醒，保留載入失敗與「重試」）。正式程式碼已符合，沒有 RED；以 mutate 改成清空整個頂端，確認測試會失敗：

    ```text
    mutation:     if (retained !== '') errorMessage.value = errorMessage.value.replace(retained, '').trim() ->     if (retained !== '') errorMessage.value = ''
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN-027

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedAndReloadFails_KeepsLoadErrorAtTop
    Error: Cannot call text on an empty DOMWrapper.
     ❯ Object.get node_modules/@vue/test-utils/dist/vue-test-utils.cjs.js:1482:27
     ❯ src/pages/buyer/EventDetailPage.test.ts:6657:32
        6655|       expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
        6656|       expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
        6657|       expect(pageError(wrapper).text()).toContain(LOAD_FAILED)
           |                                ^
        6658|       expect(pageError(wrapper).text()).not.toContain(ORDER_UNKNOWN)
        6659|     })

     Test Files  1 failed (1)
          Tests  1 failed | 3 passed | 475 skipped (479)
       Start at  09:03:50
       Duration  8.60s (transform 6.04s, setup 0ms, import 7.30s, tests 643ms, environment 524ms)

    結果：測試如預期失敗
    exit=0
    ```

    hardener 複查：只調整同一函式內的訊息位置，沒有新增請求或非同步流程。

    全套（全部修改完成後；取代 3.6 的全套結果）：

    ```text
    $ docker compose exec -T web npx vitest run
     Test Files  66 passed (66)
          Tests  1685 passed (1685)
    $ docker compose exec -T web npx vue-tsc -b --noEmit ／ npm run lint
    tsc=0

    > web@0.0.0 lint
    > eslint .

    lint=0
    $ docker compose exec -T web npm run test:bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```

    瀏覽器腳本重跑（命令同 3.4；027 只有元件測試，未在瀏覽器驗證）：

    ```text
    PASS 審核 504 且清單 500 顯示新提示
    PASS 舊清單仍在
    PASS 付款 504 後顯示付款結果不明
    PASS 我的訂單 role=list
    PASS 連結描述指到存在的元素
       連結名稱／描述：前往付款／測試活動 2026/12/26（週六） 15:58
    PASS 後台訂單列表時間附完整 title
       列表時間（文字｜title）：12/26 15:58｜2026/12/26 15:58:23、12/26 16:58｜2026/12/26 16:58:32
       未模擬：GET /organizers/mine
    PASS 下單 504 後出現結果不明
    PASS 資格到期後在加入排隊畫面頂端保留結果不明
    PASS 後台訂單明細到期時間
       明細時間（文字｜title）：12/26 16:58｜2026/12/26 16:58:33
       未模擬：GET /organizers/mine
    PASS 驗證碼錯誤時兩則並列
       頂端文字：驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。
    PASS 加入成功後頂端清空並進入等待
    PASS 到期自動查得 Paid 後訊息消失
    PASS 沒有補成功提示
       明細查詢次數：3
    失敗 0
    ```

- [x] 3.8 重新查詢完成前加入排隊的結果不明但已加入（BW-ORDER-UNKNOWN-028）
  - 測試：「重試」與下單後的重新查詢 × 兩種完成順序 × `Waiting`／`Admitted`／不需排隊 × 有無選擇被移除；結果不明前已查得在佇列、確認的查詢失敗；提醒已移到結帳列；加入期間已送出下一筆訂單。
  - 實作：在查詢回應寫入的同一步解除狀態；解除時一併清除結帳列的提醒；送出過下一筆訂單時不解除（design 決策 3）。

    RED（修改正式程式碼前，基準為含 3.7 的工作樹）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`

    ```text
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
    AssertionError: expected '' to match /已從選擇中移除|請重新選擇/

    - Expected:
    /已從選擇中移除|請重新選擇/

    + Received:
    ""

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6735:33
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
           |                                 ^
        6736|     }
        6737|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6763:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6763:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6763:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
    AssertionError: expected '' to match /已從選擇中移除|請重新選擇/

    - Expected:
    /已從選擇中移除|請重新選擇/

    + Received:
    ""

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6735:33
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
           |                                 ^
        6736|     }
        6737|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6784:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6784:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6784:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenAlreadyWaitingAndConfirmingQueryFails_ShowsOnlyRemovalNote
    AssertionError: expected '' to match /已從選擇中移除|請重新選擇/

    - Expected:
    /已從選擇中移除|請重新選擇/

    + Received:
    ""

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6735:33
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
           |                                 ^
        6736|     }
        6737|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6806:7

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenConfirmedAfterReminderMovedToCheckoutBar_RemovesIt（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenConfirmedAfterReminderMovedToCheckoutBar_RemovesIt（'結果不明'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6825:7

     Test Files  1 failed (1)
          Tests  23 failed | 485 passed (508)
       Start at  09:17:46
       Duration  33.48s (transform 6.19s, setup 0ms, import 7.42s, tests 25.31s, environment 597ms)
    ```

    其中 `join_WhenSettledAfterNextOrderUnknown_KeepsReminderOfThatOrder` 在修正前即通過：修正前不清除結帳列，所以沒有這個問題；它防止本次修正引入，由下方第 4 項證明有效。

    GREEN：同一命令

    ```text
     Test Files  1 passed (1)
          Tests  508 passed (508)
    ```

    重構：N/A。還原驗證第一次執行時第 2 項沒有測試失敗（exit=1），因此補上 `join_WhenWaitingBeforeTimeoutAndConfirmingQueryFails_RemovesReminder`（修正前即通過，由第 2 項證明有效）後四項重跑。`scripts/verify-test-evidence.sh mutate`，略去通過與略過的測試列：

    1. 查詢回應寫入時不解除

    ```text
    mutation:     if (isConfirmingUnknownJoin) resolveUnknownOrderIfJoined(latestStatus) -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 結果不明的訊息搬移 > [BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入結果不明）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'

    Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。Concert2099/12/31（週四） 20:00Venue前往購票 販售期間：即日起 ～ 2099/12/31（週四） 20:00販售中分區票價ANT$1,000選位購票排隊中，目前前方還有 3 人等待排隊中，請稍候目前前方還有 3 人等待系統會自動為您輪詢排隊狀態，輪到您時會自動開放選位與下單"

     ❯ expectNoUnknownMessage src/pages/buyer/EventDetailPage.test.ts:6169:32
        6167|
        6168|   function expectNoUnknownMessage(wrapper: ReturnType<typeof mount>) {
        6169|     expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
           |                                ^
        6170|   }
        6171|
     ❯ src/pages/buyer/EventDetailPage.test.ts:6357:9

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（'不需排隊'）
    AssertionError: expected true to be false // Object.is equality

    - Expected
    + Received

    - false
    + true

     ❯ src/pages/buyer/EventDetailPage.test.ts:6718:43
        6716|
        6717|       expect(wrapper.text()).not.toContain('加入排隊')
        6718|       expect(pageError(wrapper).exists()).toBe(false)
           |                                           ^
        6719|     })
        6720|

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6763:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6763:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'沒有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'沒有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6784:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'重試'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Waiting'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'Admitted'，'有移除'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > 加入結果不明但查得已加入，'下單後的重新查詢'尚未完成 > [BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（'不需排隊'，'有移除'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6784:11

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenAlreadyWaitingAndConfirmingQueryFails_ShowsOnlyRemovalNote
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6806:7

     Test Files  1 failed (1)
          Tests  29 failed | 75 passed | 405 skipped (509)
       Start at  09:21:56
       Duration  16.38s (transform 6.06s, setup 0ms, import 7.32s, tests 8.37s, environment 551ms)

    結果：測試如預期失敗
    exit=0
    ```

    2. 結果不明當下已在佇列也不解除

    ```text
    mutation:   resolveUnknownOrderIfJoined(queueStatus.value) -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenWaitingBeforeTimeoutAndConfirmingQueryFails_RemovesReminder
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6824:7

     Test Files  1 failed (1)
          Tests  1 failed | 103 passed | 405 skipped (509)
       Start at  09:22:14
       Duration  16.59s (transform 6.08s, setup 0ms, import 7.31s, tests 8.64s, environment 514ms)

    結果：測試如預期失敗
    exit=0
    ```

    3. 不清除結帳列的提醒

    ```text
    mutation:   if (actionErrorMessage.value.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) actionErrorMessage.value = '' -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenConfirmedAfterReminderMovedToCheckoutBar_RemovesIt（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenConfirmedAfterReminderMovedToCheckoutBar_RemovesIt（'結果不明'）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' not to contain '未收到'

    Expected: "未收到"
    Received: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

     ❯ expectOnlyRemovalNote src/pages/buyer/EventDetailPage.test.ts:6734:37
        6732|     function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, …
        6733|       const messages = [pageError(wrapper), actionError(wrapper)].filt…
        6734|       expect(messages.join('')).not.toContain('未收到')
           |                                     ^
        6735|       expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ :…
        6736|     }
     ❯ src/pages/buyer/EventDetailPage.test.ts:6843:7

     Test Files  1 failed (1)
          Tests  2 failed | 102 passed | 405 skipped (509)
       Start at  09:22:32
       Duration  16.74s (transform 6.01s, setup 0ms, import 7.21s, tests 8.79s, environment 593ms)

    結果：測試如預期失敗
    exit=0
    ```

    4. 較早的加入結果也解除下一筆

    ```text
    mutation:   if (submittedOrderCount !== submittedOrderCountAtJoin) return -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t BW-ORDER-UNKNOWN

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenSettledAfterNextOrderUnknown_KeepsReminderOfThatOrder（'成功'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-028] join_WhenSettledAfterNextOrderUnknown_KeepsReminderOfThatOrder（'結果不明'）
    AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality

    - Expected:
    "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"

    + Received:
    false

     ❯ src/pages/buyer/EventDetailPage.test.ts:6866:76
        6864|       await flushPromises()
        6865|
        6866|       expect(actionError(wrapper).exists() && actionError(wrapper).tex…
           |                                                                            ^
        6867|     })
        6868|

     Test Files  1 failed (1)
          Tests  2 failed | 102 passed | 405 skipped (509)
       Start at  09:22:51
       Duration  19.16s (transform 7.07s, setup 0ms, import 8.52s, tests 9.85s, environment 646ms)

    結果：測試如預期失敗
    exit=0
    ```

    hardener 複查：沒有新增請求；旗標在確認查詢結束後重設，離頁與登入失效時確認流程照常結束。

    全套（全部修改完成後；取代 3.7 的全套結果）：

    ```text
    $ docker compose exec -T web npx vitest run
     Test Files  66 passed (66)
          Tests  1715 passed (1715)
    $ docker compose exec -T web npx vue-tsc -b --noEmit ／ npm run lint
    tsc=0

    > web@0.0.0 lint
    > eslint .

    lint=0
    $ docker compose exec -T web npm run test:bundle
     Test Files  1 passed (1)
          Tests  25 passed (25)
    $ openspec validate unknown-result-message-polish
    Change 'unknown-result-message-polish' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```

    瀏覽器腳本重跑（命令同 3.4；028 只有元件測試，未在瀏覽器驗證）：

    ```text
    PASS 審核 504 且清單 500 顯示新提示
    PASS 舊清單仍在
    PASS 我的訂單 role=list
    PASS 連結描述指到存在的元素
       連結名稱／描述：前往付款／測試活動 2026/12/26（週六） 16:21
    PASS 付款 504 後顯示付款結果不明
    PASS 後台訂單列表時間附完整 title
       列表時間（文字｜title）：12/26 16:21｜2026/12/26 16:21:19、12/26 17:21｜2026/12/26 17:21:28
       未模擬：GET /organizers/mine
    PASS 下單 504 後出現結果不明
    PASS 資格到期後在加入排隊畫面頂端保留結果不明
    PASS 後台訂單明細到期時間
       明細時間（文字｜title）：12/26 17:21｜2026/12/26 17:21:29
       未模擬：GET /organizers/mine
    PASS 驗證碼錯誤時兩則並列
       頂端文字：驗證碼錯誤 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。
    PASS 加入成功後頂端清空並進入等待
    PASS 到期自動查得 Paid 後訊息消失
    PASS 沒有補成功提示
       明細查詢次數：3
    失敗 0
    ```

    3.8 完成後的審查：`strict-reviewer` PASS、`spec-reviewer` PASS；其後依建議補上規格「含已顯示的移除說明」、決策 3 的理由與 027 查詢失敗案例的「重試」斷言。最終內容的全套測試：

    ```text
     Test Files  66 passed (66)
          Tests  1715 passed (1715)
    tsc=0
    lint=0
    Change 'unknown-result-message-polish' is valid
    ```

    全新的對抗式審查對最終內容判定 PASS，沒有 blocking。它在容器副本做 18 個變異，2 個沒有被測試抓到，列為後續待辦：`resolveUnknownJoinResult` 結束時的 `isConfirmingUnknownJoin = false`，以及 `showUnknownOrderResult` 的 `isUnknownReminderDismissed = false`。
