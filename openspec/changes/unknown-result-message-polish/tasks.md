每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試命令：`docker compose exec -T web npx vitest run <測試檔>`，GREEN 條件為該檔全數通過。

## 1. 買家端

- [ ] 1.1 付款或取消的結果不明訊息在查得非待付款後移除（BW-PENDING-UNKNOWN-006、008、009）
  - 測試檔：`src/pages/buyer/OrderDetailPage.test.ts`
  - 測試：付款結果不明且仍為 `Pending`，到期自動查詢得 `Paid`、`Expired` 各一；取消結果不明且仍為 `Pending`，到期自動查詢得 `Cancelled`、`Expired` 各一，斷言「未收到取消結果」消失、沒有成功提示、取消 API 只呼叫一次；自動查詢仍為 `Pending` 或失敗時訊息保留；付款明確失敗（`409`）的訊息在自動查詢得 `Expired` 後保留，且先結果不明、再付款得 `409` 的順序也保留；全程付款 API 只呼叫一次，查得 `Paid` 時不顯示成功提示。
  - 預期 RED：查得 `Paid` 或 `Expired` 後頁面仍含「未收到付款結果」或「未收到取消結果」。保留的案例修改前即通過，以 `mutate`（移除「結果不明」或「非 `Pending`」條件，一次一個）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 補測試：結果不明後、重新查詢途中切換訂單（BW-PENDING-UNKNOWN-007）
  - 測試檔：`src/pages/buyer/OrderDetailPage.test.ts`
  - 測試：訂單 A 付款結果不明、重新查詢未回應時切換到訂單 B，之後 A 的查詢回應；B 不顯示 A 的訊息、狀態與成功提示，B 的操作可用。
  - TDD：現行程式已符合，RED 為 N/A；以 `mutate`（移除重新查詢後的 `contextVersion` 檢查）證明會失敗。
  - 紀錄（GREEN／mutate）：
- [ ] 1.3 頂端的未收到下單結果訊息不被其他錯誤取代（BW-ORDER-UNKNOWN-013～019；回歸 BW-ORDER-UNKNOWN-007～012、BW-LOAD-RACE-005～012、CAPTCHA-BW-QUEUE-002）
  - 測試檔：`src/pages/buyer/EventDetailPage.test.ts`
  - 測試：加入排隊的請求尚未回應時訊息仍在；驗證碼錯誤、`429`、`409 SalesNotOpen`、加入結果不明且仍未加入各一，兩則訊息各出現一次；連續兩次驗證碼錯誤不重複；訊息含移除說明時一併保留；載入失敗與該訊息並列時按「重試」，載入成功而排隊查詢失敗，兩則各出現一次；`403 RealNameRequired`、`409 SalesClosed` 只保留該訊息；與載入失敗並列時加入排隊，請求進行中與 `403` 失敗後都沒有「重試」且有關閉鈕；加入結果不明而重查時登入失效，或查詢期間轉為停售，訊息保留；買家先關閉訊息後再失敗只顯示新的錯誤；加入成功，以及結果不明後查得 `Waiting`、`Admitted`、不需排隊各一，頂端沒有任何錯誤元素。
  - 預期 RED：頂端只剩新的錯誤，不含「未收到下單結果」；重試案例則相反，不含查詢失敗。016 修改前因開始時清空而通過，以 `mutate`（分別移除兩條路徑的清除）證明會失敗。關閉後不再出現的案例修改前即通過，以 `mutate`（只依旗標判斷）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 我的訂單的清單語意與連結說明（BW-MYORDER-A11Y-001）
  - 測試檔：`src/pages/buyer/MyOrdersPage.test.ts`
  - 測試：兩筆同活動訂單，清單有 `role="list"`；每個連結 `aria-describedby` 的每個 id 在頁面上唯一存在，內容依序為該筆的活動名稱與下單時間；連結文字不變。
  - 預期 RED：連結沒有 `aria-describedby`，清單沒有 `role`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 後台

- [ ] 2.1 審核結果不明且清單更新失敗的提示（AWU-WRITE-UNKNOWN-005；回歸 AWU-WRITE-UNKNOWN-003）
  - 測試檔：`src/pages/admin/AdminOrganizersPage.test.ts`
  - 測試：核准與駁回各一，結果不明後清單查詢失敗；斷言提示全文、頁面的載入錯誤、原清單仍在、審核 API 只呼叫一次。
  - 預期 RED：提示仍為「請依最新清單確認…」。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 訂單列表與明細的時間格式（AWU-ORDER-TIME-001、002；回歸 AWU-ORDER-HOLD-001、AWU-ORDER-LIST-002）
  - 測試檔：`src/pages/admin/AdminOrderListPage.test.ts`、`src/pages/admin/AdminOrderDetailPage.test.ts`
  - 測試：固定目前時間，今年與跨年的建立時間與持有到期時間；斷言顯示文字與 `title`；非 `Pending` 的持有到期時間仍為「—」。
  - 預期 RED：顯示 `toLocaleString()` 的結果，且沒有 `title`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 收尾

- [ ] 3.1 hardener 最終檢查：重疊請求、切換訂單、離頁、例外分支。
  - 紀錄：
- [ ] 3.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate unknown-result-message-polish`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
