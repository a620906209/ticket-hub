每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試檔一律為 `web/src/pages/buyer/EventDetailPage.test.ts`，測試名稱前綴 Scenario 編號。測試命令：`bash scripts/worktree-test.sh web run test -- src/pages/buyer/EventDetailPage.test.ts`，GREEN 條件為該檔全數通過。

標為「修改前即通過」的測試沒有 RED，改以 `mutate` 一次套用一個改動證明它會失敗；若修改前就失敗，視為重現既有錯誤，照一般 TDD 修正並記錄。

## 1. 排隊狀態與訊息

- [ ] 1.1 等待進行中的排隊狀態查詢（BW-LOAD-RACE-014、BW-QUEUE-REJECTED-001）
  - 測試：014 以 `it.each` 分別讓到期查詢成功與失敗，回應前斷言載入中且查詢次數不變，回應後載入中結束；REJECTED-001 在到期查詢未回應、回應 `Admitted` 而重新查詢未回應兩個時點斷言「下一步」不可按，重新查詢得 `Expired` 後顯示加入排隊畫面。
  - 預期 RED：014 到期查詢回應前載入中已結束；REJECTED-001 第一個時點「下一步」可按。
  - 實作：`refreshQueueStatus` 已有查詢進行中時回傳同一個 promise，並更新回傳值的註解（design 決策 1）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 下單被拒後重新查詢失敗時顯示加入排隊畫面（BW-QUEUE-REJECTED-002、003、004、005、006、007、008）
  - 測試：002 以網路錯誤與 `500` 各跑一次，斷言加入排隊畫面、驗證碼、兩則訊息的順序與次數、沒有「下一步」與「重試」、沒有資格到期說明，推進時間後查詢次數不變；003 查詢總次數為到期查詢加一次重新查詢；004 接著加入排隊，斷言訊息消失，入場後座位與計數票仍為已選且「下一步」可按；005 重新查詢途中登入失效；006 以離頁失敗的重新同步製造載入失敗；007 活動載入時 `isQueueModeEnabled` 為 `false`；008 等待下單回應期間加入排隊成功，加入後的查詢與其重新查詢都失敗。
  - 預期 RED：002、003、004、007 仍為選位畫面，頂端只有查詢失敗的訊息；006 仍為選位畫面。
  - 修改前即通過：005、008。005 的 `mutate`：移除 `queryQueueStatus` 失敗時對登入失效的判斷；008 的 `mutate`：實作後移除 `joinAttemptSettledCount` 的判斷。
  - 實作：`403 QueueAdmissionRequired` 分支依 `refreshQueueStatus` 的回傳值改寫狀態，並把資格不足的說明放在查詢失敗之前（design 決策 3、4）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 查詢成功時移除先前的查詢失敗訊息（BW-QUEUE-STALE-010、011、012）
  - 測試：依三個 Scenario 排列回應順序，以頂端訊息的完整文字斷言。
  - 預期 RED：三項的頂端都仍有查詢失敗的訊息。
  - 實作：`clearQueueQueryError` 只移除查詢失敗的文字，並在 `queryQueueStatus` 成功後呼叫（design 決策 2）。
  - 補充測試（沿用 BW-LOAD-RACE、BW-QUEUE-STALE 的規則）：載入失敗與查詢失敗文字相同時，查詢成功不移除載入失敗與「重試」；以移除旗標判斷的 `mutate` 證明。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 下單結果不明的提醒

- [ ] 2.1 重試時已停售或登入失效仍保留提醒（BW-ORDER-UNKNOWN-029、030）
  - 測試：下單結果不明且重新查詢失敗後按「重試」；029 活動改為已停售，030 回應前登入失效。斷言結帳列的完整訊息；029 另斷言購票停用。
  - 修改前即通過。`mutate`：029 在 `runLoad` 寫入活動後，於非販售中時清除提醒狀態與訊息；030 在登入失效的 `watch` 內清除。
  - 紀錄（GREEN／`mutate`，或 RED／GREEN／還原驗證）：
- [ ] 2.2 較晚才查得已加入、關閉後再次顯示的提醒（BW-ORDER-UNKNOWN-031、032）
  - 測試：031 在重新載入停在座位查詢時加入排隊逾時、緊接的查詢失敗，再讓載入完成並查得 `Waiting`，斷言提醒出現一次，關閉後推進輪詢仍不出現；032 全程維持加入排隊畫面（提醒在結帳列時載入不會清除它，測不出差異）：重新載入途中關閉頂端提醒，因移除選擇再次顯示，接著回報離頁失敗讓重新同步載入失敗、「重試」成功且無移除，斷言頂端的提醒與移除說明仍在。離頁失敗要觸發重新同步，離頁期間須先有一張訂單成功，可沿用 `mountWithSecondUnknownOrderThenPendingResync`。
  - 修改前即通過。`mutate`：031 刪除 `resolveUnknownJoinResult` 內的 `isConfirmingUnknownJoin = false`；032 刪除 `showUnknownOrderResult` 內的 `isUnknownReminderDismissed = false`。
  - 紀錄（GREEN／`mutate`，或 RED／GREEN／還原驗證）：

## 3. 收尾

- [ ] 3.1 hardener 最終檢查
  - 紀錄：
- [ ] 3.2 送審前靜態檢查：架構測試、`openspec validate purchase-queue-state-consistency`、`bash scripts/check-doc-paths.sh`、`web run lint`、`web run build`，並跑完 `web` 全部測試
  - 紀錄：
- [ ] 3.3 真實瀏覽器驗證（審查通過並 commit 後）：執行 `npm --prefix web run test:browser`；另以攔截 API 的方式操作「下單被拒且重新查詢失敗 → 加入排隊 → 等待畫面」，核對頁面文字、「下一步」與加入排隊畫面
  - 紀錄：
- [ ] 3.4 更新 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`，勾選本次完成的項目
  - 紀錄：
