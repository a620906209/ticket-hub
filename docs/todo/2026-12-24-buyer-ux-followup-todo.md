# 前台購票 UX 後續小項（2026-12-24）

處理 `docs/archive/2026-12-22-buyer-purchase-ux-todo.md` 期間，審查找到但不屬於當次範圍的問題。都不影響下單正確性。

## 登入與註冊

- [x] 頂列的「註冊」、登入頁的「還沒有帳號？註冊」、註冊頁的「登入」與註冊成功後的導向都不帶 `redirect`，先註冊再登入的買家會回不到原本的活動頁。（2026-12-26 完成，auth-session-continuity）
- [x] `LoginPage` 對 `redirect` 只檢查是字串；`RealNamePage` 另外擋下 `//` 開頭與非 `/` 開頭的值，兩者可統一。（2026-12-26 完成，auth-session-continuity）

## 區域隨選與限購

- [x] 限購錯誤一律寫「請先取消已選的座位」，額度全被計數票用完時不貼切。（2026-12-26 完成，event-detail-selection-polish）
- [x] 限購額度未用完時清空張數再按「自動選位」，畫面沒有任何反應，應提示先填張數。（2026-12-26 完成，event-detail-selection-polish）
- [x] 取消座位、額度恢復後，結帳列的舊限購錯誤會留到下次按「自動選位」或「下一步」才清除（`BW-FLOW-007` 目前就是這樣定義，要改須先改規格）。（2026-12-26 完成，event-detail-selection-polish）
- [x] 選滿時「（已選滿）」不會被螢幕閱讀器主動念出；`el-input-number` 的 `aria-valuemax` 只在掛載時寫入，額度變動後是舊值。（2026-12-26 完成，event-detail-selection-polish）

## 活動列表排序

- [x] `AdminEventsControllerTests` 的 `QueryEvents_WhenStoredStartIsUtc_AllQueryEndpointsReturn200` 與 `QueryEvents_WhenStoredMaxTicketsPerOrderExceedsSystemLimit_ListsStillLoad` 假設新活動在公開列表第 1 頁；排序改變後不再保證，應改用 `/api/events?pageSize=100`。（2026-12-26 完成，無對應 spec）
- [x] `query-caching` 主 spec：`QC-EVT-VER-004` 標題寫 v2 但內容是 v3，「回滾」段落仍描述 v2。（2026-12-24 完成，event-card-info）
- [x] `scripts/verify-test-evidence.sh mutate` 以 `cp -p` 還原會保留舊時間戳，增量建置可能沿用改壞的 dll，還原後應 `touch`；改動後端檔案時，執行中的 `dotnet watch` 也可能因 hot reload 損壞而回 500，須重啟 `api`。（2026-12-26 完成，無對應 spec：還原後更新修改時間並補測試；`dotnet watch` 損壞時仍須手動重啟 `api`）

## 測試穩定性

- [x] `OrderDetailPage.test.ts` 的 `[BW-PAY-REMINDER-005] unmount_DuringRefetchDelay_DoesNotRefetch` 在一次前端全套中失敗、重跑通過，當次沒有留下斷言訊息。先保留完整失敗輸出再查原因；`expect(vi.getTimerCount()).toBe(0)` 會計入同頁其他元件留下的計時器，是優先懷疑對象（未證實）。2026-12-26 同檔 `[BW-PAY-REMINDER-002]` 也在全套與型別檢查、建置同時執行時逾時 5000ms 一次，單獨重跑通過。（2026-12-26 完成，無對應 spec：以臨時測試重現——前面案例以真實時鐘掛載且沒卸載的頁面，倒數每秒重排，在假時鐘期間觸發就會多一個假計時器；改為每個案例結束後自動卸載。`BW-PAY-REMINDER-002` 的逾時未重現、原因未解，另列下一項）
- [ ] `OrderDetailPage.test.ts` 的 `[BW-PAY-REMINDER-002]` 在全套與型別檢查、建置同時執行時曾逾時 5000ms 一次。2026-12-26 重跑 24 次未重現，推測是負載過高（未證實）；再次發生時保留完整輸出再追查。
- [x] `EventDetailPage.test.ts` 有 5 個測試依賴執行順序，隨機排序時會失敗。預設順序全數通過；發現當時 CI 未開隨機排序，不受影響。（2026-12-29 發現，`0cf695b`、`83244bd` 改動前後都一樣）
  - 重現（只跑該檔，共 513 個測試）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts --sequence.shuffle.tests --sequence.seed=1`。seed=1 失敗下列 5 個；seed=2、seed=3 只失敗 `[BW-CONFIRM-015]`。
  - 失敗的測試：
    1. `EventDetailPage 座位選購（既有行為的基礎測試覆蓋）` > `選擇可售座位並成功下單`
    2. 同上 describe > `[BW-QUICK-001] 區域隨選：維持預設「全部區域」，抽出座位填入已選清單，由買家送出訂單`
    3. 同上 describe > `[BW-QUICK-002] 區域隨選：指定單一分區時，只從該分區抽出座位，不會選到其他分區`
    4. `EventDetailPage 需實名活動的標示與登記引導（real-name-verification）` > `[BW-RN-EVENT-007] 個人資料查詢失敗時不顯示提示，「下一步」可用且確認後會呼叫建立訂單 API`
    5. `EventDetailPage 確認步驟（order-confirmation-page）` > `[BW-CONFIRM-015] confirmOrder_WhenSucceeded_ReplacesToOrderDetail`
  - 失敗訊息都是 `expect(replaceMock).toHaveBeenCalledTimes(1)`：`AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times`。
  - 原因：`[BW-CONFIRM-018]` 的兩組與 `[BW-CONFIRM-020]` 共三處用 `replaceMock.mockImplementation(...)` 模擬「導向訂單明細失敗」，結束後沒有還原；全域 `beforeEach` 的 `replaceMock.mockClear()` 只清呼叫紀錄，不清改寫過的實作。之後執行的測試下單成功後也會導向失敗，頁面退回選位時再呼叫一次 `replace`，所以變成 2 次。預設順序下這 5 個測試排在那三處之前，因此不受影響。
  - 建議修法：全域 `beforeEach` 的 `replaceMock.mockClear()` 改為 `replaceMock.mockReset()`（會還原成 `vi.fn(...)` 建立時的實作）。已用不改 repo 的臨時設定驗證：只換這一處，seed=1、2、3 都是 513 個全過。`pushMock`、`backMock` 可一併改以求一致（未驗證）。
  - 完成時：以多個 seed 重跑該檔，再跑預設順序的前端全套；是否在 CI 常態開隨機排序另行決定。
  - 2026-12-29 完成，無對應 spec：`pushMock`、`replaceMock`、`backMock` 都改用 `mockReset()`。整套亂序時另外找到 `autoUnmount.test.ts` 的兩個案例必須前後執行，已用 `shuffle: false` 固定。`AdminLayout.test.ts`、`BuyerLayout.test.ts` 另有 6 處（影響 5 個測試）等待延遲載入頁面時只用 `waitFor` 預設的 1 秒，亂序後該頁可能是第一次載入而逾時（未指定 seed 的整套執行曾因此失敗一次），已改為 20 秒；把頁面載入一律延遲 1.5 秒、只跑 `src/layouts`、`App.test.ts`、`AreaSwitcher.test.ts` 時，修改前 10 個 seed 都失敗，修改後都通過。最終版本整套以 7 個 seed 亂序執行都通過；CI 已加上每次用不同 seed 的亂序步驟。

## 排隊

- [x] 重新排隊入場後，結帳列仍留著上一次操作的錯誤（例如 429 訊息），要到下次操作才清除。（已由主規格 BW-FLOW-008 涵蓋並有測試）
- [x] 排隊等待中查詢狀態失敗一次就停止輪詢，買家須重新整理才會更新（既有行為）；應保留等待畫面並繼續或提供重試。

- [x] 到期查詢已送出、還沒回應時按「確認訂單」，查詢先回 `Expired`、訂單接著成立但導向明細失敗，頁面會多顯示一句「入場資格已到期」（`BW-ADMISSION-013`）。修法：`handleConfirmOrder` 成功後同時清除 `hasAdmissionExpiredDuringStay`，並補測試。
- [x] `handleConfirmOrder` 的 `QueueAdmissionRequired` 分支清除 `hasAdmissionExpiredDuringStay` 沒有測試保護（刪掉該行測試仍全過）；補「送出中先查得 `Expired`、之後收到 403」的測試。

## 座位捲動

- [x] 用 Tab 進入座位時由瀏覽器自行捲動，仍以樣式表的 160px 估計結帳列高度；結帳列更高時座位可能被擋住（推論，未實測）。（2026-12-26 完成，event-detail-selection-polish）

## 日期格式

- [x] 後台訂單列表與明細（`AdminOrderListPage.vue`、`AdminOrderDetailPage.vue`）仍用 `toLocaleString()`，帶秒且隨瀏覽器語系改變；應改用後台既有的日期格式函式。（2026-12-26 完成，unknown-result-message-polish）

## 確認步驟標題

- [x] 補測試擋住把標題條件改成 `!isConfirmStepRequested`：離開頁面途中購票欄可能沒有標題。（2026-12-26 完成，event-detail-selection-polish）
- [x] 規格「確認步驟只顯示一個標題」的規則本文補上「不含計數購票區塊的標題」。（2026-12-26 完成，event-detail-selection-polish）

## 我的訂單

- [x] 列表中多個連結的名稱都是「查看明細」或「前往付款」，單獨瀏覽連結時分不出是哪筆訂單；可用 `aria-describedby` 指向活動名稱。（2026-12-26 完成，unknown-result-message-polish）
- [x] `list-style: none` 的清單在 Safari／VoiceOver 可能失去清單語意（推論，未實測），可加 `role="list"`。（2026-12-26 完成，unknown-result-message-polish）

## 活動卡片資訊

- [x] 活動詳情頁沒有顯示場館名稱；`GET /api/events/{id}` 已回傳 `venueName`，只需前端顯示。（2026-12-26 完成，event-detail-selection-polish）
- [x] 正式環境的內容安全政策不允許外站圖片，主辦方填外站海報網址時買家看不到圖片。放寬 `img-src` 前須先評估買家 IP 外流給第三方圖床，其他選項是由本站代理或提供海報上傳。
  - 平台管理員下架與恢復海報已完成（2026-12-27，event-poster-takedown），用於處理不當或失效的海報。
  - 已決定並完成：CSP 的 `img-src` 放寬為允許 `https:`。（2026-12-27 完成，external-poster-images）
  - 決定更新：改由本站下載並存一份海報，CSP 的 `img-src` 移除 `https:`，買家不再連到外站圖床。（2026-12-29，poster-rehosting）
- [ ] 桌面版詳情頁的海報沒有高度上限：高度限制只套用在寬度 720px 以下，過高的直式海報會把購票區往下推。（external-poster-images 提出）
- [ ] 主辦方活動列表顯示海報已下架與原因：目前主辦方看不到自己的海報被下架，也不知道原因。（event-poster-takedown 範圍外）
- [x] 建立票種、建立活動等寫入在資料庫提交後才被呼叫端取消時，快取清除會因同一個 `CancellationToken` 而略過，列表最多等 TTL 才更新；屬既有共通寫法，要改須一起評估所有清除點。（2026-12-27 完成，backend-text-and-cache-robustness）

## 座位圖分排

- [x] 既有座位圖沒有編輯端點，無法補上排；需要時得另建座位圖或新增編輯功能。（2026-12-26 評估：屬新功能，須先決定已被活動引用的座位圖能否修改、已建立的活動座位是否同步，另開 change 處理；目前以另建座位圖替代。2026-12-28 完成，seat-map-editing）
  - 規則（2026-12-27 定案，產品負責人；使用中座位圖的排於 2026-12-28 放寬）：
    - 只有平台管理員能編輯，主辦方不能改。
    - 沒有活動使用的座位圖：可改分區、座號、排，也能增刪座位。
    - 已有活動使用的座位圖：只能補上空白的「排」；分區、座號與增刪座位都鎖住（排的部分已放寬，見下一點）。訂單明細直接讀取座位圖的分區與座號，修改會連帶改變已售出訂單顯示的座位。
    - 已被使用但需要大改時，另建新座位圖。已建立的活動不需要另外同步，排也是直接讀取座位圖。
    - 2026-12-28 放寬並完成（seat-map-row-correction）：使用中座位圖的某一排（同分區、同排號）在所有活動中都沒有出現在任何訂單（含已取消）時，可改排號，也可補空白的排；一有訂單就鎖住整排。既有的排不能清成空白。每次以排端點修改都寫入 `SeatMapRowChanges`。
- [ ] 買家的訂單明細不顯示排（只有分區與座號）。需在 `GET /api/orders/{id}` 的明細加上排欄位並調整畫面。（2026-12-28 `seat-map-editing` 實作時發現）
- [x] `zoneCode`、`seatNumber`、`rowLabel` 含 `\u0000` 時會通過驗證，寫入 PostgreSQL 才失敗並回 500（前兩者為既有行為）；應在驗證層拒絕，並一併檢查其他文字欄位。（2026-12-27 完成，backend-text-and-cache-robustness）

## 座位按鈕尺寸

- [x] `seatButtonStyle.test.ts` 沒檢查其他 `@media` 區塊：若有人在窄螢幕條件內把座位改小，測試仍會通過；應斷言 `--seat-width`／`--seat-height` 只出現在預設與滑鼠條件兩處。（2026-12-26 完成，event-detail-selection-polish）
- [x] 規格「已選取時的邊框對座位底色」不低於 3:1 的字面無法成立（已選座位的底色與邊框同色）；應改為「對未選取座位的底色與頁面底色」。（2026-12-26 完成，event-detail-selection-polish）
- [ ] 觸控裝置的 44×44 只以移除滑鼠條件樣式模擬量測，尚未在真實手機上確認。

## 排隊畫面

- [x] **排隊狀態查詢失敗一次後就停止輪詢**（讀碼發現、未實測，既有行為）：`refreshQueueStatus` 失敗時直接 return，不再安排下一次查詢；等待中的買家網路短暫中斷後，畫面停在舊人數，也不會自動放行，須重新整理。建議失敗後仍排下一次查詢。
- [x] 朗讀間隔以系統時鐘計算，等待中時鐘往回調時會暫停更新；可改用 `performance.now()`。
- [x] 補測試：驗證碼標籤被 `v-show` 隱藏、朗讀區域被加上 `aria-hidden` 時應失敗。
- [ ] 尚未以真實螢幕閱讀器確認朗讀結果。
- [x] 下單途中查得 `Expired`，買家先重新加入排隊，輪詢在下單結果不明之前送出、之後才回 `Admitted` 時，新資格到期不會顯示說明（對抗式審查讀碼推論、未重現，時間窗極窄）。（2026-12-26 完成，event-load-race-and-retry-focus）
- [x] 加入排隊的請求進行中，頁面第一次狀態查詢失敗時，加入成功後頂端仍留著查詢失敗的訊息（對抗式審查以臨時測試重現、既有行為）。（2026-12-26 完成，event-load-race-and-retry-focus）
- [x] 下單前送出的查詢較晚回 `Admitted` 時，重新載入的查詢會被略過，畫面停在已用掉的入場狀態。若較晚回應的正是到期查詢，每個到期時間只查一次，不會自行更正，要等買家再次送出訂單或重新載入（對抗式審查以臨時測試重現、既有行為）。（2026-12-26 完成，event-load-race-and-retry-focus）
- [x] 補測試：等待中查詢失敗後登入失效時，朗讀區 `.queue-stale-announcement` 應為空。目前程式正確，但拿掉 `EventDetailPage.vue` 中 `showQueueWaiting.value && isQueueStatusStale.value` 的前半，測試仍全部通過（對抗式審查以 mutation 證實）。（2026-12-26 完成，event-load-race-and-retry-focus）
- [x] 加入排隊畫面頂端顯示「結果不明」時，按「加入排隊」但驗證碼錯誤，訊息會被驗證碼錯誤取代；轉為已入場後到期查詢失敗也會覆蓋（對抗式審查讀碼推論、影響低，前者符合現行規格）。（2026-12-26 完成，unknown-result-message-polish）

## 手機「前往選位」按鈕（第 14 項審查提出）

- [x] 直式海報會把按鈕推出首屏：單欄版面的海報寬度是 100%，按鈕在標題與活動時間之後，375×667 的首屏可能看不到（依版面推算，未用實際海報量測）。可限制單欄版面的海報高度，或把按鈕移到海報上方（需同步規格）。（2026-12-26 完成，event-detail-selection-polish）
- [x] 熱門搶購活動尚未入場時，按鈕仍顯示「前往選位」，但捲到的是加入排隊或等待畫面。規格未涵蓋此情境；可改為「前往購票」並補規格與測試。（2026-12-26 完成，event-detail-selection-polish）
- [x] BW-JUMP-001 的測試只驗證沒有呼叫 router；可補 `window.location.href` 與 `history.length` 前後相等。（2026-12-26 完成，event-detail-selection-polish）

## API 逾時與結果不明（審查提出）

- [x] **「訂單可能已成立」的訊息會在入場資格到期後消失**（臨時測試已重現）：熱門搶購活動下單結果不明後，倒數歸零、畫面改為加入排隊，結帳列連同訊息一起移除，買家可能沒確認就重新排隊下單；重新載入也失敗時，按「重試」後才會再顯示。建議這時把訊息移到頁面頂端，並補規格與測試。
- [x] 付款結果不明後，保留期限到期的自動查詢若查得「已付款」，「未收到付款結果」的訊息仍留在頁面（臨時測試已重現；操作按鈕已消失，不會重複付款）。（2026-12-26 完成，unknown-result-message-polish）
- [x] 主辦方審核結果不明且清單重新查詢也失敗時，仍提示「請依最新清單確認」。（2026-12-26 完成，unknown-result-message-polish）
- [x] 登入成功但個人資料查詢回 500 時沒有換發驗證碼，買家再送一次會先遇到驗證碼錯誤。（2026-12-26 完成，auth-session-continuity）
- [x] 換發 Token 遇到暫時性錯誤（逾時、5xx）時也會清除登入狀態並刪除 refresh token，排隊等待中的買家須重新登入（`queue-status-resilience` 的 design-hardener 讀碼發現、既有行為）；應只在伺服器明確拒絕時才登出。（2026-12-26 完成，auth-session-continuity）
- [x] 換發 Token 期間登出，換發完成後會恢復登入狀態（讀碼發現、既有行為）。（2026-12-26 完成，auth-session-continuity）
- [x] 下單前已送出的排隊狀態查詢，若在結果不明後才回 `Admitted`，之後可能誤顯示「入場資格已到期」（時間窗極窄）。
- [x] 補測試：結果不明後、重新查詢途中切換訂單（等待排隊畫面與離頁已於 `queue-status-resilience` 補上）。（2026-12-26 完成，unknown-result-message-polish）
- [x] `docs/api-conventions.md` 補上前端逾時（查詢 30 秒、寫入 90 秒）與 502／504 視為結果不明。（2026-12-26 完成，無對應 spec）

## 活動載入與重試焦點（event-load-race-and-retry-focus 審查提出）

- [ ] 票種抽屜（`TicketTypeDrawer.vue`）、核銷頁與 `App.vue` 的「重試」按下後焦點仍會掉到 `body`；可沿用 `useRetryFocus`。
- [ ] 後台主規格沒有票種清單載入失敗與「重試」的 Requirement，現況只有實作與測試。
- [ ] 後台兩頁的重試焦點只有元件測試，未在瀏覽器驗證（需登入）。
- [x] 載入開始時若已有排隊查詢進行中，`refreshQueueStatus` 會略過，載入中狀態可能提前結束（讀碼推論、既有行為）。（2027-01-02 完成，`purchase-queue-state-consistency`）
- [x] 較早的排隊查詢失敗訊息，在較新的載入成功後仍留在頁面頂端（審查以臨時測試重現、既有行為）。（2027-01-02 完成，`purchase-queue-state-consistency`）
- [x] 結果不明之後，重新載入發現停售或登入失效時仍會清除「結果不明」狀態（讀碼推論）。（`unknown-result-message-polish` 後，狀態只在按「下一步」、再次送出訂單或確認加入排隊時解除；重新載入發現停售或登入失效的情境尚未補測試確認）（2027-01-02 完成，`purchase-queue-state-consistency`）
- [x] 收到 403（入場資格失效）後，較早送出的到期查詢還沒回應時「下一步」未停用；重新查詢也失敗時，「排隊資格已逾時」的說明會被查詢失敗取代（讀碼推論）。（2027-01-02 完成，`purchase-queue-state-consistency`）

## 結果不明訊息（unknown-result-message-polish 審查提出）

- [x] 後台主辦方審核清單 `AdminOrganizersPage.vue` 的 `loadPending` 沒有請求序號，較早的回應晚到時會蓋掉較新的清單（讀碼推論、既有行為）。（2026-12-31 完成，`fix/admin-organizers-stale-list`）
  - 接受現狀：較早的查詢成功、較新的失敗時，較早的結果會丟棄，畫面留著舊清單，可能含已審核的申請。不處理的理由：畫面會顯示載入錯誤、重複審核會被後端以 409 擋下、海報管理頁也是同樣做法。
- [x] 後台主辦方審核清單連續審核多筆時，審核中的那一列會提早恢復可按，可能重複送出。（2026-12-31 完成，`fix/admin-organizers-acting-state`）
- [x] 後端審核主辦方沒有併發控制：`ReviewOrganizerHandler` 先讀取狀態再存檔，`Organizer` 沒有併發權杖。前一次審核已完成時會回 409；兩個請求同時處理時可能都成功，後寫入者覆蓋前者（讀碼推論，兩位管理員或兩個分頁同時審核同一筆仍會發生）。需改 EF 設定，走完整流程；`AdminOrganizersPage.vue` 中「再審核一次不會重複生效」的註解屆時一併核對。（2026-12-31 完成，`organizer-review-concurrency`）
- [x] 補測試：`EventDetailPage.vue` 中 `resolveUnknownJoinResult` 結束時的 `isConfirmingUnknownJoin = false`，以及 `showUnknownOrderResult` 的 `isUnknownReminderDismissed = false`，刪掉後測試仍全部通過（對抗式審查以 mutation 證實）。前者另須在規格寫明：緊接的查詢失敗、較晚的載入才查得已加入時是否解除。（2027-01-02 完成，`purchase-queue-state-consistency`）
- [ ] 加入排隊結果不明、緊接的查詢也失敗時，較早開始的載入若較晚才查得 `Waiting`，等待畫面頂端仍留著「未收到加入排隊的結果，請再加入一次」（`purchase-queue-state-consistency` 撰寫規格時讀碼發現、既有行為）。
- [ ] 下單回應前，離頁失敗的重新同步已先載入失敗（頂端為載入失敗與「重試」）時，下單回 `403`、重新查詢也失敗，載入失敗與「重試」會被排隊資格不足的訊息蓋掉（`purchase-queue-state-consistency` 對抗式審查以臨時測試重現、既有行為）。原因是 `403` 分支一開始的 `showPageError` 會清掉載入失敗的標記。

## 座位圖編輯（fix/seat-map-edit-reload-and-filter 審查提出）

- [ ] 補測試：`SeatMapEditPage.vue` 儲存先遇 `409`、再次儲存遇 `429` 時，「重新載入」應消失；刪掉儲存前的 `clearSaveError()`，現有測試仍全部通過。
- [ ] 補測試：`SeatMapEditPage.vue` 的 `validationError` 在重新載入成功或切換座位圖後應清除。

## 登入狀態延續（auth-session-continuity 提出）

- [x] 以 Web Locks 讓各分頁依序換發 Refresh Token，避免兩個分頁以同一 Token 換發時，敗方的 401 先到而讓兩個分頁都須重新登入。（2026-12-29 完成，multi-tab-session-consistency）
- [x] 換發後的帳號與換發前不同時（另一分頁改登入其他帳號），不以新帳號重試原請求。（2026-12-29 完成，multi-tab-session-consistency）
- [x] 切換主辦方的回應在改登入其他帳號後才到達時，不覆蓋新帳號的 Access Token。（2026-12-29 完成，multi-tab-session-consistency）
- [x] 後端對剛輪替的 Refresh Token 提供短暫寬限期：換發已在後端完成但回應遺失時，下次換發會被判定為重複使用，撤銷該會員所有裝置的 Token。（2026-12-29 完成，refresh-token-grace-period）
- [ ] `useCaptcha.refresh()` 換圖期間不清空舊的 token，新圖回來前送出仍會帶已用過的驗證碼（審查讀碼發現、既有行為）。
- [x] 同一分頁恢復登入與換發重疊、另一方先成功時，可能誤顯示恢復登入失敗（審查讀碼推論）。（2026-12-29 完成，multi-tab-session-consistency）
- [x] 登入後的會員資料查詢失敗時，會刪掉期間另一分頁剛存入的 Refresh Token（審查讀碼發現、既有行為）。（2026-12-29 完成，multi-tab-session-consistency）
- [ ] 另一個分頁登入時，保存的 Refresh Token 在會員資料查詢完成前會暫時消失；本分頁若在這段期間換發，會清除登入狀態（multi-tab-session-consistency 不處理的既有行為）。
- [x] Access Token 過期後第一次切換主辦方會失敗：重試仍帶換發前的 Refresh Token，後端回 401，再按一次即可（同上）。（2026-12-31 完成，switch-organizer-expired-token）
- [ ] 同一帳號在另一個分頁切換到別的主辦方後，本分頁換發會取得該主辦方的 Token，並以它重試原請求（同上）。
- [ ] 在帶 `redirect` 的登入頁登出會丟失返回位置，且要等撤銷請求結束才導頁（審查讀碼發現、既有行為）。

## 密碼重設（backend-text-and-cache-robustness 提出）

- [x] 申請重設密碼沒有限流：`POST /api/auth/password-reset/request` 為匿名端點，沒有套用限流（登入端點有 `login` 政策），可被大量呼叫，對已註冊的 Email 會持續產生重設 Token 紀錄。

## 海報管理頁（event-poster-takedown 審查提出）

- [ ] 下架／恢復對話框關閉後，鍵盤焦點可能掉到頁面最上層：關閉時觸發按鈕仍是停用狀態，清單重載後又被換掉（讀程式推論，未重現）。
- [ ] `PosterManagementPage` 有三處行為正確但沒有測試保護：送出中按 Esc 不得關閉對話框、查詢失敗時頁碼退回、過期且失敗的查詢沿用較新查詢的結果。

## 座位圖編輯（seat-map-editing 審查提出）

- [ ] 50,000 席座位圖整張修改在 512Mi／0.5 CPU 下量到 21.6 秒，前端逾時為 30 秒；正式環境較慢時可能顯示「未收到儲存結果」。
- [ ] 50,000 席時逐字輸入單一座位的延遲沒有量測：每次輸入都會重建草稿並重算變更摘要（審查讀碼推論）。
- [x] 整張修改與排端點沒有限流（建立座位圖端點有 `create-seat-map` 政策），須決定是否加上。排端點改掉既有的排時，使用該座位圖的活動下單會等到修改提交（seat-map-row-correction），重複大量呼叫會放大這個影響。（2026-12-31 完成，seat-map-edit-rate-limiting）
- [ ] 既有座位的排含前後空白時（只可能經 API 建立），整張修改會順帶修剪該席，但變更數與確認對話框沒有算進去；`isSeatModified` 的註解誤寫為伺服器修剪。
- [x] 篩選分區時改掉某席的分區，再以 Tab 經過同列「刪除」離開，該列會留在篩選結果，直到編輯其他列。（2027-01-01 完成，`fix/seat-map-edit-reload-and-filter`）
- [x] 出現版本衝突或結果不明後，又改出前端檢查不過的內容再儲存，「重新載入」按鈕會消失，修正內容再儲存後才重新出現。（2027-01-01 完成，`fix/seat-map-edit-reload-and-filter`）
- [ ] 每排編排的起始排號極大時，到儲存前才被擋下；刪除範圍的欄位沒有與其他欄位一致的整數限制。
- [ ] `RequestBodyLimits` 的常數名稱與註解只提建立座位圖，實際上兩個編輯端點也共用。
- [ ] EVT-CREATE-010 的「重新送出後成功」沒有在並發測試的同一情境中斷言。

## 真實測試

以下情境原本只有假回應的自動化測試。前四項自 2026-12-30 起由 `real-backend-timeout-tests` 以拋棄式的真實後端與瀏覽器驗證（`bash scripts/run-real-backend-tests.sh [timeout|gateway|reload|poster]`，不帶參數為全部；不進 CI，前置需求見 README），各項下方寫明未涵蓋的部分。項目中的步驟保留供手動重現；手動時登入的圖形驗證碼可照常輸入，或在本機 `docker-compose.override.yml` 的 `api.environment` 設定 `Captcha__VerificationMode: AcceptAny` 後重建 `api` 容器（只寫在 `.env` 不會生效；Production 禁止）。

- [x] 下單、付款、取消結果不明（逾時）。執行時一併確認 `BW-ORDER-UNKNOWN-025`～`028` 與付款以外的取消訂單路徑，這兩項目前只有元件測試、未在瀏覽器驗證。
  1. 啟動全部服務，以買家帳號登入，開啟販售中的活動並選好座位，停在確認步驟。
  2. 執行 `docker compose pause api`，按「確認訂單」。按鈕維持處理中約 90 秒，接著回到選位步驟，立即顯示「未收到下單結果，訂單可能已成立…」，不可顯示為失敗；重新載入最多再 30 秒，合計約 120 秒後訊息仍應保留。載入結束之前不要恢復 `api`，否則付款與取消可能在重新查詢時就得到實際結果，測不到這個情況。
  3. 看到訊息後執行 `docker compose unpause api`，到「我的訂單」查看，並查詢最近的訂單、狀態與票券張數，兩邊應一致（訂單可能成立，也可能沒有）。`Status` 為 0＝待付款、1＝已付款、2＝已取消；「已過期」只在讀取時推導，逾期未清理的訂單在資料庫仍為 0：
     ```bash
     echo 'select o."Id", o."CreatedAtUtc", o."Status", count(t."Id") as tickets from "Orders" o left join "OrderItems" i on i."OrderId" = o."Id" left join "Tickets" t on t."OrderItemId" = i."Id" group by o."Id" order by o."CreatedAtUtc" desc limit 5;' | docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
     ```
  4. 對待付款訂單的「確認付款」與「取消訂單」重複步驟 2、3（這兩項約 120 秒後、重新查詢結束才有訊息）。重新整理後的狀態應與資料庫一致；已付款的訂單票券張數等於購買張數，沒有重複出票。
  - 2026-12-30 完成：`bash scripts/run-real-backend-tests.sh timeout`（`RBT-TIMEOUT-001／002`、`RBT-CONSIST-001／002`）與 `bash scripts/run-real-backend-tests.sh reload`（`RBT-RELOAD-001～004`，即 `BW-ORDER-UNKNOWN-025～028`）。取消訂單由訂單詳情頁操作（「我的訂單」列表沒有取消按鈕）。出票數以資料庫的 `Tickets` 實際列數核對。
  - 未涵蓋：下單與取消的「實際已生效」「實際未生效」沒有各自的固定情境，只驗證恢復後畫面與資料庫一致（付款兩種結果各有固定情境）。`reload` 組當時因遮罩擋住滑鼠，以鍵盤與程式觸發「加入排隊」與訊息關閉鈕；2026-12-31 修正後已改為滑鼠點擊，見 `docs/adr/0053-join-queue-above-loading-mask.md`。
- [x] 閘道逾時（504）：以正式的 nginx 映像轉送到開發環境的 `api`。2026-12-26 已確認暫停 `api` 時，經這個 nginx 的寫入請求 60 秒後得到 504；瀏覽器畫面尚未驗證。
  1. 建置並啟動（Git Bash 須先執行 `export MSYS_NO_PATHCONV=1`）：
     ```bash
     docker build -f deploy/web.Dockerfile --build-context deploy=deploy -t projectc-verify/web:test web
     docker run -d --rm --name projectc-gateway-check --network projectc_default -p 127.0.0.1:15180:8080 projectc-verify/web:test
     ```
  2. 開啟 `http://localhost:15180`，重複上一項的步驟。寫入約 60 秒後得到 504：下單立即顯示與逾時相同的訊息，付款與取消則在重新查詢結束後（合計約 90 秒內）顯示。
  3. 結束後執行 `docker stop projectc-gateway-check`，並確認 `api` 已恢復。
  - 2026-12-30 完成：`bash scripts/run-real-backend-tests.sh gateway`（`RBT-GATEWAY-001／002／003`），下單、付款、取消各驗證瀏覽器畫面與恢復後的訂單、出票數。以正式的 nginx 映像轉送到拋棄式環境的 `api`，不是開發環境。
- [x] 核銷、登入、註冊、實名登記、申請主辦方、切換主辦方、審核主辦方、建立場館／座位圖／活動／票種：各自在送出前暫停 `api`，約 90 秒後（會先重新查詢的頁面最多再加 30 秒）確認顯示「未收到…結果」的專屬訊息，看到訊息後才恢復，再依訊息的指示確認實際結果。
  - 2026-12-30 完成：`bash scripts/run-real-backend-tests.sh timeout`（`RBT-TIMEOUT-003／004／005`），11 項操作各驗證逾時訊息、恢復後與後端一致，以及請求沒有送達後端時可再執行一次。
  - 未涵蓋：審核主辦方只驗證核准，駁回與停權未驗證；建立場館後第二段建立座位圖失敗；核銷以手動輸入 Ticket ID，相機掃描未驗證。
- [x] 海報下架：以真實平台管理員登入，在「海報管理」下架與恢復一張海報，確認買家端約 30 秒內跟著隱藏與重現（先前只以模擬登入與回應驗證）。
  - 2026-12-30 完成：`bash scripts/run-real-backend-tests.sh poster`（`RBT-POSTER-001／002`）。以真實平台管理員在「海報管理」下架與恢復，未登入的活動列表與活動詳情各自在 35 秒內跟著隱藏與重現，另一張對照海報全程顯示。
  - 未涵蓋：下架／恢復請求本身結果不明、下架後圖檔網址回應 404、外站海報下載。
- [x] 外站海報在 Safari 不送出來源網址：以真實 iPhone 或 Mac 的 Safari 開啟有外站海報的活動列表、活動詳情與海報管理頁，從圖床的存取記錄確認請求沒有 `Referer`（站台與圖床都須為 HTTPS，否則本來就不會送出）。`src` 與 `referrerpolicy` 的順序已修正並有單元測試，修正後的頁面尚未以 Safari 核對。
  - 不再適用（2026-12-29，poster-rehosting）：瀏覽器只向本站讀圖，不再對圖床發出請求。
