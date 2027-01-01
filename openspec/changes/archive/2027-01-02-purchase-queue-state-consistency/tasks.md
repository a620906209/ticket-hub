每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試檔一律為 `web/src/pages/buyer/EventDetailPage.test.ts`，測試名稱前綴 Scenario 編號。測試命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`，GREEN 條件為該檔全數通過。

標為「修改前即通過」的測試沒有 RED，改以 `mutate` 一次套用一個改動證明它會失敗；若修改前就失敗，視為重現既有錯誤，照一般 TDD 修正並記錄。

## 1. 排隊狀態與訊息

- [x] 1.1 等待進行中的排隊狀態查詢（BW-LOAD-RACE-014、BW-QUEUE-REJECTED-001）
  - 測試：014 以 `it.each` 分別讓到期查詢成功與失敗，回應前斷言載入中且查詢次數不變，回應後載入中結束；REJECTED-001 在到期查詢未回應、回應 `Admitted` 而重新查詢未回應兩個時點斷言「下一步」不可按，重新查詢得 `Expired` 後顯示加入排隊畫面。
  - 預期 RED：014 到期查詢回應前載入中已結束；REJECTED-001 第一個時點「下一步」可按。
  - 實作：`refreshQueueStatus` 已有查詢進行中時回傳同一個 promise，並更新回傳值的註解（design 決策 1）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式程式碼修改前）。命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`
      ```
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'成功'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'失敗'）
      AssertionError: expected false to be true // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:7300:34   (expect(isLoading(wrapper)).toBe(true))
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-QUEUE-REJECTED-001] confirmOrder_WhenRejectedWhileQueryPending_KeepsNextDisabledUntilRequery
      AssertionError: expected false to be true // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:7317:39   (expect(isNextDisabled(wrapper)).toBe(true))
       Test Files  1 failed (1)
            Tests  3 failed | 514 passed (517)
      ```
      原因：已有查詢進行中時 `refreshQueueStatus` 立即返回，呼叫端提早解除載入中與送出鎖。
    - GREEN（同一命令）：`Test Files  1 passed (1)`、`Tests  517 passed (517)`
    - 重構：N/A（實作僅回傳進行中的 promise 並同步三處註解）
    - 還原驗證。命令：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`
      ```
      $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
      Saved working directory and index state WIP on feature/purchase-queue-state-consistency: 819ee22 規格：購票頁排隊狀態與下單結果不明提醒的一致性
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'成功'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'失敗'）
      AssertionError: expected false to be true // Object.is equality
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-QUEUE-REJECTED-001] confirmOrder_WhenRejectedWhileQueryPending_KeepsNextDisabledUntilRequery
      AssertionError: expected false to be true // Object.is equality
       Test Files  1 failed (1)
            Tests  3 failed | 514 passed (517)
      結果：測試如預期失敗
      $ git stash pop
      On branch feature/purchase-queue-state-consistency
      Changes not staged for commit:
      	modified:   docs/adr/0066-rejoin-after-admission-rejected-requery-failure.md
      	modified:   docs/adr/README.md
      	modified:   web/src/pages/buyer/EventDetailPage.test.ts
      	modified:   web/src/pages/buyer/EventDetailPage.vue
      Dropped refs/stash@{0} (43a097490c467f4becbe67e7cb2a469190748bfd)
      ```
- [x] 1.2 下單被拒後重新查詢失敗時顯示加入排隊畫面（BW-QUEUE-REJECTED-002、003、004、005、006、007、008、009）
  - 測試：002 以網路錯誤與 `500` 各跑一次，斷言加入排隊畫面、驗證碼、兩則訊息的順序與次數、沒有「下一步」與「重試」、沒有資格到期說明，推進時間後查詢次數不變；003 查詢總次數為到期查詢加一次重新查詢；004 接著加入排隊，斷言訊息消失，入場後座位與計數票仍為已選且「下一步」可按；005 重新查詢途中登入失效；006 以離頁失敗的重新同步製造載入失敗；007 活動載入時 `isQueueModeEnabled` 為 `false`；008 等待下單回應期間加入排隊成功，加入後的查詢與其重新查詢都失敗；009 加入後已查得 `Admitted`，重新查詢失敗。
  - 預期 RED：002、003、004、007 仍為選位畫面，頂端只有查詢失敗的訊息；006 仍為選位畫面。
  - 修改前即通過：005、008。005 的 `mutate`：移除 `queryQueueStatus` 失敗時對登入失效的判斷；008 的 `mutate`：實作後移除 `joinAttemptSettledCount` 的判斷。
  - 實作：`403 QueueAdmissionRequired` 分支依 `refreshQueueStatus` 的回傳值改寫狀態，並把資格不足的說明放在查詢失敗之前（design 決策 3、4）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（task 1.2 正式程式碼修改前）。命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`
      ```
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 7 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'網路錯誤'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'500'）
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7369:9
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-003] confirmOrder_WhenPendingQueryAndRequeryFail_RequeriesOnce
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7389:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-004] join_AfterRejectedRequeryFailure_ClearsMessagesAndKeepsSelections
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7395:36
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-007] confirmOrder_WhenQueueModeEnabledAfterLoad_ShowsJoinScreen
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7433:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenUnknownJoinNotJoinedWhileOrderPending_KeepsJoinScreen
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7480:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-REJECTED-006] confirmOrder_WhenLoadFailsDuringRequery_KeepsLoadErrorAndRetry
      Error: 找不到「加入排隊」按鈕
       ❯ src/pages/buyer/EventDetailPage.test.ts:7707:14
       Test Files  1 failed (1)
            Tests  7 failed | 519 passed (526)
      ```
      原因：下單被拒且重新查詢失敗時狀態維持原值，沒有改成加入排隊畫面，頂端也沒有保留拒絕原因。005、008 依計畫在修改前即通過。
    - GREEN（同一命令，含之後補的 008 入場案例）：`Test Files  1 passed (1)`、`Tests  527 passed (527)`
    - 重構：N/A
    - 既有測試調整：`[BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（文字不同）` 的期望值改為「拒絕原因 + 查詢失敗」（BW-QUEUE-REJECTED-002 的新規則）。「文字相同」案例不變：查詢失敗文字與拒絕原因相同時不重複串接。
    - 還原驗證：整檔 `restore` 會連同 1.1 的實作一起移除，無法區分失敗原因，改用 `mutate` 只停用本 task 的 403 分支。命令：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'if (!(await refreshQueueStatus())) {' --to 'if (!(await refreshQueueStatus()) && false) {' -- <測試命令>`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'）
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:6157:30
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'網路錯誤'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'500'）
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7370:9
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-003] confirmOrder_WhenPendingQueryAndRequeryFail_RequeriesOnce
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7390:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-004] join_AfterRejectedRequeryFailure_ClearsMessagesAndKeepsSelections
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7396:36
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-007] confirmOrder_WhenQueueModeEnabledAfterLoad_ShowsJoinScreen
      AssertionError: expected [] to have a length of 1 but got +0
      - Expected
      + Received
      - 1
      + 0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7434:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenUnknownJoinNotJoinedWhileOrderPending_KeepsJoinScreen
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7481:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-REJECTED-006] confirmOrder_WhenLoadFailsDuringRequery_KeepsLoadErrorAndRetry
      Error: 找不到「加入排隊」按鈕
       ❯ src/pages/buyer/EventDetailPage.test.ts:7708:14
       Test Files  1 failed (1)
            Tests  8 failed | 518 passed (526)
      結果：測試如預期失敗
      ```
    - `mutate`（005）：`--from 'if (!authStore.isAuthenticated) return true' --to ''`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-005] confirmOrder_WhenRequeryFailsAfterLoginInvalidated_ShowsOnlyRejection
      AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊"
      Received: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7422:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
      AssertionError: expected 'API 請求失敗（狀態碼 401） 未收到下單結果，訂單可能已成立。請先到…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
      Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
      Received: "API 請求失敗（狀態碼 401） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7605:41
       Test Files  1 failed (1)
            Tests  2 failed | 524 passed (526)
      結果：測試如預期失敗
      ```
    - `mutate`（008）：`--from 'if (joinCountAtSubmit === joinAttemptSettledCount) {' --to 'if (true) {'`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-008] confirmOrder_WhenRejoinedWhileOrderPending_KeepsWaitingScreen
      AssertionError: expected [ 'Expired', 'Waiting' ] to deeply equal [ 'Waiting' ]
      - Expected
      + Received
      +   "Expired",
       ❯ src/pages/buyer/EventDetailPage.test.ts:7458:24
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-008] confirmOrder_WhenAdmittedByRejoinWhileOrderPending_KeepsSelectionScreen
      AssertionError: expected [ DOMWrapper{ …(3) } ] to have a length of +0 but got 1
      - Expected
      + Received
      - 0
      + 1
       ❯ src/pages/buyer/EventDetailPage.test.ts:7479:36
       Test Files  1 failed (1)
            Tests  2 failed | 525 passed (527)
      結果：測試如預期失敗
      ```
      說明：008 Scenario 的回應順序下，加入後的查詢回應前畫面本來就是加入排隊，移除判斷後最終畫面相同（初版只斷言畫面時 `mutate` 後 526 項全過），因此該測試另以逐次記錄狀態替換斷言；並補「加入後已查得 Admitted」案例，以畫面行為證明這個判斷。該案例在審查後依使用者同意補為 Scenario BW-QUEUE-REJECTED-009，測試編號由 008 改為 009，內容不變；本檔先前的輸出原文保留當時的 008。
- [x] 1.3 查詢成功時移除先前的查詢失敗訊息（BW-QUEUE-STALE-010、011、012）
  - 測試：依三個 Scenario 排列回應順序，以頂端訊息的完整文字斷言。
  - 預期 RED：三項的頂端都仍有查詢失敗的訊息。
  - 實作：`clearQueueQueryError` 只移除查詢失敗的文字，並在 `queryQueueStatus` 成功後呼叫（design 決策 2）。
  - 補充測試（沿用 BW-LOAD-RACE、BW-QUEUE-STALE 的規則）：載入失敗與查詢失敗文字相同時，查詢成功不移除載入失敗與「重試」；以移除旗標判斷的 `mutate` 證明。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（task 1.3 正式程式碼修改前）。命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`
      ```
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-010] reload_WhenSucceedsAfterEarlierQueryFailed_RemovesQueryError
      AssertionError: expected true to be false // Object.is equality
      - Expected
      + Received
      - false
      + true
       ❯ src/pages/buyer/EventDetailPage.test.ts:7526:43
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-011] reload_AfterUnknownOrder_RemovesQueryErrorAndKeepsUnknownMessage
      AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
      Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
      Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7541:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-012] resync_WhenSucceedsAfterRejectedRequeryFailure_KeepsOnlyRejection
      AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊"
      Received: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7820:41
       Test Files  1 failed (1)
            Tests  3 failed | 528 passed (531)
      ```
      原因：查詢成功時沒有移除先前的查詢失敗訊息。補充測試（載入失敗與查詢失敗同文字）依計畫在修改前即通過。
    - GREEN（同一命令）：`Test Files  1 passed (1)`、`Tests  531 passed (531)`
    - 重構：N/A
    - 還原驗證：整檔 `restore` 會連同 1.1、1.2 一起移除，改用 `mutate` 只移除查詢成功後的呼叫（`--from $'isQueueStatusStale.value = false\r\n    clearQueueQueryError()' --to 'isQueueStatusStale.value = false'`）
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-010] reload_WhenSucceedsAfterEarlierQueryFailed_RemovesQueryError
      AssertionError: expected true to be false // Object.is equality
      - Expected
      + Received
      - false
      + true
       ❯ src/pages/buyer/EventDetailPage.test.ts:7526:43
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-011] reload_AfterUnknownOrder_RemovesQueryErrorAndKeepsUnknownMessage
      AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
      Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
      Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7541:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-012] resync_WhenSucceedsAfterRejectedRequeryFailure_KeepsOnlyRejection
      AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊"
      Received: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7820:41
       Test Files  1 failed (1)
            Tests  3 failed | 528 passed (531)
      結果：測試如預期失敗
      ```
    - `mutate`（補充測試）：`--from 'if (!isShowingQueueQueryError) return' --to ''`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-006] queryStatus_WhenLoadFailedWithSameText_KeepsLoadErrorAndRetry
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:7566:32
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 加入成功後移除查詢失敗的訊息 > [BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:8324:32
       Test Files  1 failed (1)
            Tests  2 failed | 529 passed (531)
      結果：測試如預期失敗
      ```
- [x] 1.4 審查修正：被拒後才開始重新加入時，不再帶回資格不足的訊息（BW-QUEUE-REJECTED-004，Requirement「買家開始重新加入排隊時，上述兩則訊息 SHALL 移除」）
  - 來源：實作審查第 1 輪的對抗式審查。下單被拒後重新查詢尚未回應，買家按「加入排隊」，之後重新查詢失敗、加入成功，等待畫面上方一直留著資格不足的訊息。
  - 實作：以 `joinAttemptStartedCount` 記錄開始加入的次數，`403` 之後又開始加入時不合併資格不足的訊息（design 決策 4）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（修正前）。命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`
      ```
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-004] join_WhenRequeryFailsAfterJoinStarted_DoesNotRestoreRejection
      AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "API 請求失敗（狀態碼 500）"
      Received: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7462:41
       Test Files  1 failed (1)
            Tests  1 failed | 535 passed (536)
      ```
      原因：合併條件沒有檢查買家是否已開始重新加入。
    - GREEN（同一命令）：`Test Files  1 passed (1)`、`Tests  536 passed (536)`
    - 重構：N/A
    - 還原驗證：整檔 `restore` 會連同 1.1～1.3 一起移除，改用 `mutate` 只移除本次的條件。命令：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'joinCountAtRejection === joinAttemptStartedCount &&' --to '' -- <測試命令>`
      ```
      mutation: joinCountAtRejection === joinAttemptStartedCount && ->
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-004] join_WhenRequeryFailsAfterJoinStarted_DoesNotRestoreRejection
      AssertionError: expected '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' to be 'API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "API 請求失敗（狀態碼 500）"
      Received: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7462:41
       Test Files  1 failed (1)
            Tests  1 failed | 535 passed (536)
      結果：測試如預期失敗
      ```

## 2. 下單結果不明的提醒

- [x] 2.1 重試時已停售或登入失效仍保留提醒（BW-ORDER-UNKNOWN-029、030）
  - 測試：下單結果不明且重新查詢失敗後按「重試」；029 活動改為已停售，030 回應前登入失效。斷言結帳列的完整訊息；029 另斷言購票停用。
  - 修改前即通過。`mutate`：029 在 `runLoad` 寫入活動後，於非販售中時清除提醒狀態與訊息；030 在登入失效的 `watch` 內清除。
  - 紀錄（GREEN／`mutate`，或 RED／GREEN／還原驗證）：
    - 修改前即通過：以 `bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts` 移開本 change 的全部正式程式碼後執行，15 項失敗中沒有 029～032（失敗者皆屬 1.x）：
      ```
      $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
      Saved working directory and index state WIP on feature/purchase-queue-state-consistency: 819ee22 規格：購票頁排隊狀態與下單結果不明提醒的一致性
      $ git stash list
      stash@{0}: WIP on feature/purchase-queue-state-consistency: 819ee22 規格：購票頁排隊狀態與下單結果不明提醒的一致性
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯ Failed Tests 15 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頁面頂端錯誤的關閉 > [BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（'文字不同'）
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:6190:30
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'成功'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢'失敗'）
      AssertionError: expected false to be true // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:7334:34
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待進行中的排隊狀態查詢 > [BW-QUEUE-REJECTED-001] confirmOrder_WhenRejectedWhileQueryPending_KeepsNextDisabledUntilRequery
      AssertionError: expected false to be true // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:7351:39
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'網路錯誤'）
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（'500'）
      AssertionError: expected [] to have a length of 1 but got +0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7403:9
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-003] confirmOrder_WhenPendingQueryAndRequeryFail_RequeriesOnce
      AssertionError: expected [] to have a length of 1 but got +0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7423:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-004] join_AfterRejectedRequeryFailure_ClearsMessagesAndKeepsSelections
      AssertionError: expected [] to have a length of 1 but got +0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7429:36
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-007] confirmOrder_WhenQueueModeEnabledAfterLoad_ShowsJoinScreen
      AssertionError: expected [] to have a length of 1 but got +0
       ❯ src/pages/buyer/EventDetailPage.test.ts:7467:7
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-008] confirmOrder_WhenAdmittedByRejoinWhileOrderPending_KeepsSelectionScreen
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7514:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-002] confirmOrder_WhenUnknownJoinNotJoinedWhileOrderPending_KeepsJoinScreen
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7530:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-010] reload_WhenSucceedsAfterEarlierQueryFailed_RemovesQueryError
      AssertionError: expected true to be false // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:7559:43
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 查詢成功時移除先前的查詢失敗訊息 > [BW-QUEUE-STALE-011] reload_AfterUnknownOrder_RemovesQueryErrorAndKeepsUnknownMessage
      AssertionError: expected 'API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
      Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
      Received: "API 請求失敗（狀態碼 500） 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7574:41
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-REJECTED-006] confirmOrder_WhenLoadFailsDuringRequery_KeepsLoadErrorAndRetry
      Error: 找不到「加入排隊」按鈕
       ❯ src/pages/buyer/EventDetailPage.test.ts:7904:14
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 重疊的載入只採用最近一次（BW-LOAD-RACE） > [BW-QUEUE-STALE-012] resync_WhenSucceedsAfterRejectedRequeryFailure_KeepsOnlyRejection
      AssertionError: expected 'API 請求失敗（狀態碼 500）' to be '排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）' // Object.is equality
      Expected: "排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）"
      Received: "API 請求失敗（狀態碼 500）"
       ❯ src/pages/buyer/EventDetailPage.test.ts:7923:41
       Test Files  1 failed (1)
            Tests  15 failed | 520 passed (535)
      結果：測試如預期失敗
      $ git stash pop
      On branch feature/purchase-queue-state-consistency
      	modified:   docs/adr/0066-rejoin-after-admission-rejected-requery-failure.md
      	modified:   docs/adr/README.md
      	modified:   openspec/changes/purchase-queue-state-consistency/tasks.md
      	modified:   web/src/pages/buyer/EventDetailPage.test.ts
      	modified:   web/src/pages/buyer/EventDetailPage.vue
      Dropped refs/stash@{0} (f734d8017709aab4616e69295ab34c5d778c42db)
      ```
    - GREEN（現行程式碼，同一測試命令）：`Test Files  1 passed (1)`、`Tests  535 passed (535)`
    - `mutate`（029）：在 `runLoad` 寫入活動後，於非販售中時清除提醒。命令：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from '      isPosterLoadFailed.value = false' --to "      if (salesStatus.value !== 'Open') { isOrderResultUnknown = false; actionErrorMessage.value = '' }" -- <測試命令>`。這次的 `--to` 取代了重設海報狀態的那一行，所以 BW-POSTER-002 也失敗，與 029 無關；029 與兩項 027 是提醒被清除而失敗。
      ```
      mutation:       isPosterLoadFailed.value = false ->       if (salesStatus.value !== 'Open') { isOrderResultUnknown = false; actionErrorMessage.value = '' }
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 重試時已停售或登入失效仍保留提醒 > [BW-ORDER-UNKNOWN-029] retry_WhenSalesClosed_KeepsReminderAndDisablesPurchase
      AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:5579:76
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'沒有選擇被移除'）
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:6692:34
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（'有選擇被移除'）
      AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
      Expected: "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。"
      Received: "A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留"
       ❯ src/pages/buyer/EventDetailPage.test.ts:6692:43
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-002] poster_WhenEventReloadsAfterLoadFailure_ShowsImageAgain
      Error: Unable to get img.poster within: <div data-v-46b58d62="" class="event-detail-page el-loading-parent--relative" loading-number="2">
       ❯ src/pages/buyer/EventDetailPage.test.ts:9152:20
       Test Files  1 failed (1)
            Tests  4 failed | 531 passed (535)
      結果：測試如預期失敗
      ```
    - `mutate`（030）：登入失效的 `watch` 內另清除提醒與訊息。命令：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'if (!isAuthenticated) stopQueuePolling()' --to "if (!isAuthenticated) { stopQueuePolling(); isOrderResultUnknown = false; actionErrorMessage.value = ''; errorMessage.value = '' }" -- <測試命令>`
      ```
      mutation: if (!isAuthenticated) stopQueuePolling() -> if (!isAuthenticated) { stopQueuePolling(); isOrderResultUnknown = false; actionErrorMessage.value = ''; errorMessage.value = '' }
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 重試時已停售或登入失效仍保留提醒 > [BW-ORDER-UNKNOWN-030] retry_WhenLoginInvalidatedMeanwhile_KeepsReminder
      AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
       ❯ src/pages/buyer/EventDetailPage.test.ts:5599:76
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 頂端的未收到下單結果訊息 > [BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndLoginExpiresOnRequery_KeepsUnknownMessage
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:6974:32
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 下單被拒後重新查詢失敗 > [BW-QUEUE-REJECTED-005] confirmOrder_WhenRequeryFailsAfterLoginInvalidated_ShowsOnlyRejection
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:7455:32
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 等待中查詢失敗 > [BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:7801:32
       Test Files  1 failed (1)
            Tests  4 failed | 531 passed (535)
      結果：測試如預期失敗
      ```
- [x] 2.2 較晚才查得已加入、關閉後再次顯示的提醒（BW-ORDER-UNKNOWN-031、032）
  - 測試：031 在重新載入停在座位查詢時加入排隊逾時、緊接的查詢失敗，再讓載入完成並查得 `Waiting`，斷言提醒出現一次，關閉後推進輪詢仍不出現；032 全程維持加入排隊畫面（提醒在結帳列時載入不會清除它，測不出差異）：重新載入途中關閉頂端提醒，因移除選擇再次顯示，接著回報離頁失敗讓重新同步載入失敗、「重試」成功且無移除，斷言頂端的提醒與移除說明仍在。離頁失敗要觸發重新同步，離頁期間須先有一張訂單成功，可沿用 `mountWithSecondUnknownOrderThenPendingResync`。
  - 修改前即通過。`mutate`：031 刪除 `resolveUnknownJoinResult` 內的 `isConfirmingUnknownJoin = false`；032 刪除 `showUnknownOrderResult` 內的 `isUnknownReminderDismissed = false`。
  - 紀錄（GREEN／`mutate`，或 RED／GREEN／還原驗證）：
    - 修改前即通過：見 2.1 的 `restore` 紀錄（失敗清單沒有 031、032）。
    - GREEN（現行程式碼）：`Test Files  1 passed (1)`、`Tests  535 passed (535)`
    - `mutate`（031）：刪除 `resolveUnknownJoinResult` 內的 `isConfirmingUnknownJoin = false`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 較晚才查得已加入、關閉後再次顯示的提醒 > [BW-ORDER-UNKNOWN-031] reload_WhenLaterQueryFindsUnknownJoin_KeepsReminderOnce
      Error: Cannot call text on an empty DOMWrapper.
       ❯ src/pages/buyer/EventDetailPage.test.ts:7626:32
       Test Files  1 failed (1)
            Tests  1 failed | 534 passed (535)
      結果：測試如預期失敗
      ```
    - `mutate`（032）：刪除 `showUnknownOrderResult` 內的 `isUnknownReminderDismissed = false`
      ```
      $ bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts
      ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience） > 較晚才查得已加入、關閉後再次顯示的提醒 > [BW-ORDER-UNKNOWN-032] retry_AfterClosedReminderReturnedByRemoval_KeepsReminderAndNote
      AssertionError: expected false to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
      - Expected:
      + Received:
       ❯ src/pages/buyer/EventDetailPage.test.ts:7677:72
       Test Files  1 failed (1)
            Tests  1 failed | 534 passed (535)
      結果：測試如預期失敗
      ```

## 3. 收尾

- [x] 3.1 hardener 最終檢查
  - 紀錄：純前端變更，hardener 的 Result、Repository、交易與日誌項目不適用。逐項檢查 `EventDetailPage.vue` 的失敗路徑，沒有需要補強的程式碼：
    - 查詢失敗或逾時：共用的 promise 在 `finally` 清空，兩個呼叫端都會結束等待（BW-LOAD-RACE-014、BW-QUEUE-REJECTED-003）。
    - 登入失效：`refreshQueueStatus` 回傳 `true`，不改寫畫面也不合併訊息（BW-QUEUE-REJECTED-005）。
    - 離開頁面後才失敗：只寫入本頁狀態，不送出查詢或換發驗證碼（讀碼確認，沒有新增測試）。
    - 沒有新的外部輸入、日誌或 `v-html`。
- [x] 3.2 送審前靜態檢查：架構測試、`openspec validate purchase-queue-state-consistency`、`bash scripts/check-doc-paths.sh`、`web run lint`、`web run build`，並跑完 `web` 全部測試
  - 紀錄（1.4 修正後重跑）：
    ```
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 777 ms - ProjectC.Architecture.Tests.dll (net10.0)
    $ openspec validate purchase-queue-state-consistency
    Change 'purchase-queue-state-consistency' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    $ bash scripts/worktree-test.sh web run lint      （exit=0）
    > eslint .
    $ bash scripts/worktree-test.sh web run build     （exit=0）
    ✓ built in 2.21s
    $ bash scripts/worktree-test.sh web run test      （exit=0）
     Test Files  77 passed (77)
          Tests  2024 passed (2024)
    ```
    `openspec validate` 另有一個 ADDED Requirement 條文超過 500 字的 warning，未處理。
- [x] 3.3 真實瀏覽器驗證（審查通過並 commit 後）：執行 `npm --prefix web run test:browser`；另以攔截 API 的方式操作「下單被拒且重新查詢失敗 → 加入排隊 → 等待畫面」，核對頁面文字、「下一步」與加入排隊畫面
  - 紀錄：（2027-01-02，commit `4965d81`，主目錄 `git checkout --detach`）
    - `npm --prefix web run test:browser`：`51 passed (17.8s)`
    - Chrome 實際操作 `https://localhost:15173`，在頁面內以假的 `fetch` 回應攔截所有 `/api/`，不連後端。以下為頁面文字與按鈕：
      - 選 1 個座位、送出訂單，下單回 `403 QueueAdmissionRequired`、重新查詢回 `500`：頂端為「排隊資格已逾時或尚未入場，請重新等待排隊 API 請求失敗（狀態碼 500）」，只有「看不清楚？換一張」與「加入排隊」，沒有「下一步」與「重試」；再等 7 秒，狀態查詢次數維持 2 次。
      - 加入排隊成功並查得 `Waiting`：顯示「排隊中，目前前方還有 3 人等待」，頂端沒有訊息。
      - 轉為 `Admitted`：先前選的 A-1 仍為已選，「下一步」可按，頂端沒有訊息。
- [x] 3.4 更新 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`，勾選本次完成的項目
  - 紀錄：
