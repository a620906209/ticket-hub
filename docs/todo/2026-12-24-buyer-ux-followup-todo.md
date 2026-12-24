# 前台購票 UX 後續小項（2026-12-24）

處理 `docs/archive/2026-12-22-buyer-purchase-ux-todo.md` 期間，審查找到但不屬於當次範圍的問題。都不影響下單正確性。

## 登入與註冊

- [ ] 頂列的「註冊」、登入頁的「還沒有帳號？註冊」、註冊頁的「登入」與註冊成功後的導向都不帶 `redirect`，先註冊再登入的買家會回不到原本的活動頁。
- [ ] `LoginPage` 對 `redirect` 只檢查是字串；`RealNamePage` 另外擋下 `//` 開頭與非 `/` 開頭的值，兩者可統一。

## 區域隨選與限購

- [ ] 限購錯誤一律寫「請先取消已選的座位」，額度全被計數票用完時不貼切。
- [ ] 限購額度未用完時清空張數再按「自動選位」，畫面沒有任何反應，應提示先填張數。
- [ ] 取消座位、額度恢復後，結帳列的舊限購錯誤會留到下次按「自動選位」或「下一步」才清除（`BW-FLOW-007` 目前就是這樣定義，要改須先改規格）。
- [ ] 選滿時「（已選滿）」不會被螢幕閱讀器主動念出；`el-input-number` 的 `aria-valuemax` 只在掛載時寫入，額度變動後是舊值。

## 活動列表排序

- [ ] `AdminEventsControllerTests` 的 `QueryEvents_WhenStoredStartIsUtc_AllQueryEndpointsReturn200` 與 `QueryEvents_WhenStoredMaxTicketsPerOrderExceedsSystemLimit_ListsStillLoad` 假設新活動在公開列表第 1 頁；排序改變後不再保證，應改用 `/api/events?pageSize=100`。
- [x] `query-caching` 主 spec：`QC-EVT-VER-004` 標題寫 v2 但內容是 v3，「回滾」段落仍描述 v2。（2026-12-24 完成，event-card-info）
- [ ] `scripts/verify-test-evidence.sh mutate` 以 `cp -p` 還原會保留舊時間戳，增量建置可能沿用改壞的 dll，還原後應 `touch`；改動後端檔案時，執行中的 `dotnet watch` 也可能因 hot reload 損壞而回 500，須重啟 `api`。

## 測試穩定性

- [ ] `OrderDetailPage.test.ts` 的 `[BW-PAY-REMINDER-005] unmount_DuringRefetchDelay_DoesNotRefetch` 在一次前端全套中失敗、重跑通過，當次沒有留下斷言訊息。先保留完整失敗輸出再查原因；`expect(vi.getTimerCount()).toBe(0)` 會計入同頁其他元件留下的計時器，是優先懷疑對象（未證實）。

## 排隊

- [ ] 重新排隊入場後，結帳列仍留著上一次操作的錯誤（例如 429 訊息），要到下次操作才清除。
- [ ] 排隊等待中查詢狀態失敗一次就停止輪詢，買家須重新整理才會更新（既有行為）；應保留等待畫面並繼續或提供重試。

- [ ] 到期查詢已送出、還沒回應時按「確認訂單」，查詢先回 `Expired`、訂單接著成立但導向明細失敗，頁面會多顯示一句「入場資格已到期」（`BW-ADMISSION-013`）。修法：`handleConfirmOrder` 成功後同時清除 `hasAdmissionExpiredDuringStay`，並補測試。
- [ ] `handleConfirmOrder` 的 `QueueAdmissionRequired` 分支清除 `hasAdmissionExpiredDuringStay` 沒有測試保護（刪掉該行測試仍全過）；補「送出中先查得 `Expired`、之後收到 403」的測試。

## 座位捲動

- [ ] 用 Tab 進入座位時由瀏覽器自行捲動，仍以樣式表的 160px 估計結帳列高度；結帳列更高時座位可能被擋住（推論，未實測）。

## 日期格式

- [ ] 後台訂單列表與明細（`AdminOrderListPage.vue`、`AdminOrderDetailPage.vue`）仍用 `toLocaleString()`，帶秒且隨瀏覽器語系改變；應改用後台既有的日期格式函式。

## 確認步驟標題

- [ ] 補測試擋住把標題條件改成 `!isConfirmStepRequested`：離開頁面途中購票欄可能沒有標題。
- [ ] 規格「確認步驟只顯示一個標題」的規則本文補上「不含計數購票區塊的標題」。

## 我的訂單

- [ ] 列表中多個連結的名稱都是「查看明細」或「前往付款」，單獨瀏覽連結時分不出是哪筆訂單；可用 `aria-describedby` 指向活動名稱。
- [ ] `list-style: none` 的清單在 Safari／VoiceOver 可能失去清單語意（推論，未實測），可加 `role="list"`。

## 活動卡片資訊

- [ ] 活動詳情頁沒有顯示場館名稱；`GET /api/events/{id}` 已回傳 `venueName`，只需前端顯示。
- [ ] 正式環境的內容安全政策不允許外站圖片，主辦方填外站海報網址時買家看不到圖片。放寬 `img-src` 前須先評估買家 IP 外流給第三方圖床，其他選項是由本站代理或提供海報上傳。
- [ ] 建立票種、建立活動等寫入在資料庫提交後才被呼叫端取消時，快取清除會因同一個 `CancellationToken` 而略過，列表最多等 TTL 才更新；屬既有共通寫法，要改須一起評估所有清除點。

## 座位圖分排

- [ ] 既有座位圖沒有編輯端點，無法補上排；需要時得另建座位圖或新增編輯功能。
- [ ] `zoneCode`、`seatNumber`、`rowLabel` 含 `\u0000` 時會通過驗證，寫入 PostgreSQL 才失敗並回 500（前兩者為既有行為）；應在驗證層拒絕，並一併檢查其他文字欄位。

## 座位按鈕尺寸

- [ ] `seatButtonStyle.test.ts` 沒檢查其他 `@media` 區塊：若有人在窄螢幕條件內把座位改小，測試仍會通過；應斷言 `--seat-width`／`--seat-height` 只出現在預設與滑鼠條件兩處。
- [ ] 規格「已選取時的邊框對座位底色」不低於 3:1 的字面無法成立（已選座位的底色與邊框同色）；應改為「對未選取座位的底色與頁面底色」。
- [ ] 觸控裝置的 44×44 只以移除滑鼠條件樣式模擬量測，尚未在真實手機上確認。

## 排隊畫面

- [ ] **排隊狀態查詢失敗一次後就停止輪詢**（讀碼發現、未實測，既有行為）：`refreshQueueStatus` 失敗時直接 return，不再安排下一次查詢；等待中的買家網路短暫中斷後，畫面停在舊人數，也不會自動放行，須重新整理。建議失敗後仍排下一次查詢。
- [ ] 朗讀間隔以系統時鐘計算，等待中時鐘往回調時會暫停更新；可改用 `performance.now()`。
- [ ] 補測試：驗證碼標籤被 `v-show` 隱藏、朗讀區域被加上 `aria-hidden` 時應失敗。
- [ ] 尚未以真實螢幕閱讀器確認朗讀結果。

## 手機「前往選位」按鈕（第 14 項審查提出）

- [ ] 直式海報會把按鈕推出首屏：單欄版面的海報寬度是 100%，按鈕在標題與活動時間之後，375×667 的首屏可能看不到（依版面推算，未用實際海報量測）。可限制單欄版面的海報高度，或把按鈕移到海報上方（需同步規格）。
- [ ] 熱門搶購活動尚未入場時，按鈕仍顯示「前往選位」，但捲到的是加入排隊或等待畫面。規格未涵蓋此情境；可改為「前往購票」並補規格與測試。
- [ ] BW-JUMP-001 的測試只驗證沒有呼叫 router；可補 `window.location.href` 與 `history.length` 前後相等。
