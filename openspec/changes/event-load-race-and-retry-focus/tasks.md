## 1. 活動詳情頁的過期回應

- [ ] 1.1 重疊的載入只採用最近一次（BW-LOAD-RACE-001、002、003、004、010）
  - 測試（`EventDetailPage.test.ts`）：離頁失敗觸發的載入 A 尚未回應時，另一筆訂單 409 觸發載入 B 並成功；A 之後失敗／成功（舊座位）；下單失敗的載入 A 尚未回應時離頁失敗觸發 B，B 先後於 A 回應，失效座位依 B 移除且完成前「下一步」不可按；較早的載入先成功、最近一次失敗，並斷言較早的載入回應後仍為載入中；較早的載入停在排隊狀態查詢時被取代。
  - 預期 RED：001 出現載入失敗與「重試」；002 顯示舊座位；003 依 A 的舊資料判斷，或在 B 完成前解除送出鎖；004 畫面採用 A 的資料，且載入中提前結束；010 較早的載入結束載入中並解除送出鎖。
  - 實作：`loadData()` 加序號；過期時等待並回傳最近一次載入的結果。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 重新同步後仍顯示「未收到下單結果」（BW-LOAD-RACE-005、007、008、009）
  - 測試：第一筆訂單成立後離頁途中，第二筆訂單結果不明且畫面為加入排隊；離頁失敗觸發重新載入成功後，頂端仍有該訊息且只出現一次；重新載入得知排隊模式已關閉時，訊息在結帳列；重新載入期間重新加入排隊成功時，不再出現該訊息；期間驗證碼錯誤時兩則訊息都在。
  - 預期 RED：重新載入後頂端與結帳列都沒有訊息；009 只有驗證碼錯誤、缺少未收到下單結果；008 為保護，以 mutate（一律補回）證明能失敗。
  - 實作：`resyncAfterFailedLeave()` 載入後依 design 決策 4 補回訊息。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 離開活動頁後不再送出請求（BW-LOAD-RACE-006）
  - 測試：載入進行中卸載，三項查詢之後成功（熱門搶購且需實名、已登入），斷言沒有查詢排隊與實名狀態；加入排隊的請求進行中卸載（之後成功、驗證碼錯誤各一），以及結果不明的重新查詢進行中卸載，斷言沒有換發驗證碼。每個情境先以未卸載的對照確認會送出這些請求。
  - 預期 RED：卸載後仍多出排隊狀態、實名狀態、驗證碼請求。
  - 實作：載入回應後與 `refreshCaptcha()` 開頭檢查是否已卸載。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 排隊狀態的過期查詢

- [ ] 2.1 下單有結果後，捨棄較早送出的查詢（BW-QUEUE-STALE-001、002、003、004、007、008、BW-ADMISSION-016）
  - 測試：下單前送出的到期查詢，在訂單成立但導向明細失敗、結果不明、403 `QueueAdmissionRequired` 之後才回 `Admitted`，斷言立即再查一次並依 `Expired` 顯示加入排隊畫面；較早的查詢失敗時同樣再查一次且不顯示查詢失敗；較晚回 `Expired` 時不再多查；下單途中到期後重新加入、舊輪詢較晚回 `Admitted`，新資格到期時顯示「入場資格已到期」；重新查詢也失敗時共查詢兩次；卸載與登入失效後不重新查詢。
  - 預期 RED：沒有第二次查詢，畫面停在選位；新資格到期時沒有說明。008 為保護，以 mutate 證明能失敗。
  - 實作：依 design 決策 2 修改 `queryQueueStatus()`，403 `QueueAdmissionRequired` 分支遞增下單序號；BW-ADMISSION-016 的既有測試依新情境調整。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 加入成功後移除查詢失敗的訊息（BW-QUEUE-STALE-005、006、009）
  - 測試：加入請求進行中第一次狀態查詢失敗，加入成功後頂端沒有訊息，加入結果不明但查得 `Waiting` 或 `Admitted` 時亦同；查詢失敗與載入失敗使用同一個沒有 `detail` 的 502 錯誤，頂端為載入失敗與「重試」時，加入成功後仍保留。
  - 預期 RED：005、009 頂端仍有查詢失敗訊息；006 為防止誤刪的保護，現況已符合，以 mutate（改成直接清空、改成比對文字，各一次）證明能失敗。
  - 實作：依 design 決策 3。
  - GREEN：同 1.1 命令。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 重試後的焦點

- [ ] 3.1 買家頁面（BW-RETRY-FOCUS-001、002、003、004、005）
  - 測試：以 `attachTo: document.body` 掛載活動列表與活動詳情，聚焦「重試」後按下；分別驗證再次失敗（按鈕未停用）、成功、活動不存在、活動不存在且下單結果不明、等待期間焦點已移到其他元素；並斷言 `focus` 以 `preventScroll: true` 呼叫。
  - 預期 RED：`document.activeElement` 為 `body`；004 為防止搶焦點的保護，以 mutate 證明能失敗。
  - 實作：新增 `composables/useRetryFocus.ts`，套用於兩頁。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/buyer` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.2 後台展開列（AWU-RETRY-FOCUS-001、002、003、004）
  - 測試：座位清單與票種清單各驗證再次失敗、成功（`focus` 以 `preventScroll: true` 呼叫）、等待期間焦點已移走、等待期間收合該列、兩列同時重試。
  - 預期 RED：`document.activeElement` 為 `body`；003 與 004 的「A 列完成時不移動」為保護，各以 mutate 證明能失敗（004 拿掉「只有最近一次重試可移動」的判斷）。
  - 實作：套用 `useRetryFocus` 於 `VenueListPage.vue` 與 `EventListPage.vue`。
  - GREEN：`docker compose exec -T web npx vitest run src/pages/admin` 全數通過。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 4. 既有規則的測試缺口

- [ ] 4.1 補測試（既有 Requirement「活動詳情頁以單一活動 API 載入活動資訊」「買家活動列表支援分頁」「等待中查詢排隊狀態失敗時自動重試」）
  - 測試：列表與詳情的載入錯誤沒有關閉鈕；載入失敗後經過 60 秒沒有再查詢；詳情重試後活動回 `404`，顯示「找不到這個活動」且沒有「重試」；等待中查詢失敗後登入失效，`.queue-stale-announcement` 為空。
  - RED：N/A，現況已符合；各以 mutate 證明測試能失敗。
  - 紀錄（mutate 輸出）：

## 5. 收尾

- [ ] 5.1 hardener 最終檢查：重複請求、卸載後回應、登入失效、例外分支。
  - 紀錄：
- [ ] 5.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate event-load-race-and-retry-focus`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
- [ ] 5.3 真實瀏覽器驗證：活動列表與活動詳情以頁內攔截回應製造載入失敗，用鍵盤按「重試」，核對 `document.activeElement` 與重試前後的 `window.scrollY`；無法登入的部分記錄限制。
  - 紀錄：
