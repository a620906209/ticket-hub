# Design

## Context

- 兩頁都使用 Element Plus 2.14.4，表單內嵌在列表下方。
- `GET /api/admin/venues` 只回傳 `id`、`name`；`GetVenuesHandler` 是 `IVenueRepository.GetAllAsync` 的唯一呼叫者。
- `Venue` 為全平台共用，沒有主辦方歸屬；`Event` 屬於主辦方。
- `getSeatMapById(venueId, seatMapId)` 已回傳每個座位的分區代碼，活動列表已有 `venueId` 與 `seatMapId`，因此分區清單不需要新 API。
- 建立場館與建立座位圖是兩支獨立的 API，沒有共同交易。座位圖上限 50,000 席（`SeatMapLimits.MaxSeats`），端點另有依主辦方的 rate limit。
- `web-bundle-splitting` 的 BS-014 比對路由 `path`／`name`／`meta`／`redirect`，因此不能為了版面在路由加 `meta`。

## Goals / Non-Goals

**Goals：**

- 建立入口靠近操作對象，不需捲動或重複選擇。
- 系統已知的資料（分區、席數）不要求使用者輸入。
- 無效輸入一律說明原因；部分失敗可接續，不重複建立場館；結果不明時提示先確認再重試。

**Non-Goals：**

- 編輯場館或座位圖：`Venue` 建立後不可變，也沒有更新 API，因此列表操作只有「新增座位圖」，沒有「編輯」。
- 後端檢查同活動分區重複：本次只有前端防呆，多人同時操作仍可能建立重複票種。
- 計數制票種納入進度條、其他後台頁改版、更換 UI 套件。

## Decisions

### 1. 場館統計由 Repository 在資料庫端彙總

`IVenueRepository.GetOverviewsAsync(Guid organizerId, CancellationToken)` 取代 `GetAllAsync`，回傳 `IReadOnlyList<VenueOverview>`（`Id`、`Name`、`EventCount`、`SeatCount`）。實作以 `AsNoTracking` 投影，活動數與座位數各為一個關聯子查詢，一次往返完成。

- 不用 `Include` 座位後在記憶體計數：單張座位圖可達 5 萬席。
- 不用單一 `JOIN` 加 `COUNT`：活動與座位互相相乘會重複計算（EVT-VENUE-QUERY-011）。
- 不逐場館查詢：會造成 N+1。
- `VenueOverview` 與介面放 `Domain`，與既有 Repository 相同；不擴充 `IApplicationDbContext`。
- 排序維持在 Handler（名稱 Ordinal，再依 Id）。
- 既有索引已涵蓋 `Events.VenueId`、`SeatMaps.VenueId` 與 `Seats.SeatMapId`，不需 migration。

### 2. 活動數只計目前主辦方

場館共用，若顯示全平台活動數會透露其他主辦方的營運量。`organizerId` 只取自 Token 的 Claim，由 Controller 的 `TryGetOrganizerId` 取得。Claim 無效時已由 `RequireOrganizerContext` Policy 先回 403；Controller 的 `Forbid()` 分支是與 `AdminEventsController` 一致的防禦寫法，HTTP 測試無法單獨觸及。座位數不屬於任何主辦方，且場館明細本來就可見，因此不限制。

### 3. 活動時間：跨年直接顯示年份

建議是把年份放在 tooltip。觸控裝置沒有 hover，且年底時「01/02」容易誤認年份，因此與目前年份不同時直接顯示年份；同年則省略，完整時間放原生 `title`。不引入 `el-tooltip`。

### 4. 販售狀態沿用既有推導

使用 `utils/salesWindow.ts` 的 `getSalesStatus`，以列表載入完成的時間判定，與買家端一致。系統沒有「草稿」狀態，灰色用於「尚未開賣」。`SalesStatusTag` 新增選用 prop 控制已停售的深色外觀，預設維持現狀，買家端不受影響。

### 5. 銷售進度

使用 `el-progress` 加文字。顏色依未滿 50%（info）、50% 以上未滿 90%（primary）、90% 以上（success）分級；數字固定顯示，不只靠顏色。百分比無條件捨去，避免未售完時顯示 100%。顏色判斷使用未捨去的比例。`el-progress` 的 `aria-label` 帶活動名稱。

### 6. 建立票種抽屜

- 分區使用 `el-radio-group`，呈現為標籤外觀。單選語意與方向鍵操作由元件提供，可點擊的 `el-tag` 沒有這些能力。
- 分區由座位彙整並以自然排序（A2 在 A10 前）。分區代碼以完全相同的字串比對，與後端一致。
- 停用只看座位制票種：計數制票種的名稱也存放在同一欄位，不能據此判斷分區已建立。
- 每次開啟重新查詢票種，不使用列表展開時的快取。其中一個查詢失敗就不可送出，否則會把已建立的分區誤判為可選。
- 請求以遞增序號識別，關閉或切換活動後抵達的回應一律捨棄。
- 建立成功後不關閉，方便連續建立多個分區；同時更新列表展開列的票種快取。成功後重新查詢票種若失敗，剛建立的分區仍以建立回應標為已建立，不可再次選取。
- 送出期間以 `before-close` 阻擋關閉。

### 7. 建立場館對話框與部分失敗

場館在最後一步才建立，因此第一步與返回都不會留下半成品。送出時先檢查座位內容，未通過則兩支 API 都不呼叫。

結果不明的失敗（逾時、斷線、閘道 502／504）與一般錯誤分開提示，因為後端可能已建立成功；座位圖與票種適用同一規則（AWU-CREATE-RESULT-001～003）。結果不明時，場館列表另在關閉對話框時刷新一次，而非失敗當下，降低後端仍在處理而查到舊資料的機會；票種則重新查詢並覆寫 `EventListPage` 的展開列快取，否則使用者會依舊資料誤判。結果不明的起因常是斷線，緊接的查詢也可能失敗，因此票種快取在重新查詢前就先清除，查詢成功前抽屜不可送出（AWU-CREATE-RESULT-006）。判斷依據：`fetch` 拋出非 `ApiError` 的例外，或 `ApiError` 狀態為 502／504。流程狀態只需保存 `createdVenueId`：

| 狀態 | 再次送出 |
| --- | --- |
| `createdVenueId` 為空 | 建立場館，成功後記錄 Id，再建立座位圖 |
| `createdVenueId` 有值 | 名稱鎖定、不能返回或略過，只重試座位圖 |

對話框關閉時清除全部狀態。列表在取得 `createdVenueId` 時就刷新，與座位圖結果無關。建立與刷新分開處理例外：刷新失敗不影響建立結果，另外顯示錯誤（AWU-CREATE-RESULT-004、005）。

### 8. 座位圖編輯元件共用

兩個對話框共用 `SeatMapEditor` 元件；範圍重疊、總數與送出檢查放在純函式 `utils/seatMapDraft.ts`。檢查以範圍運算進行，只有送出時才展開座位。手動座號只有在是正規十進位整數字串（沒有前導零）且落在範圍內時才算重複，因為後端以字串比對，「05」與「5」是不同座位。批次的起訖號碼須為安全整數（`Number.isSafeInteger`），否則視為輸入不完整；超出範圍時席數計算失真，展開迴圈也不會結束。

預覽採使用者指定的「A1~A100」。座位清單既有的「A-1」格式不在本次修改範圍，兩者刻意不同。

### 9. 共用版面

- 內容寬度由 `AdminLayout` 以路由名稱集合（`admin-venues`、`admin-events`）決定，不使用路由 `meta`。寬度沿用既有 `max-width` 的算法（`content-box`，不含左右各 16px 內距）；實測現有頁面外框為 1112px，若改以外框計算，其他後台頁會變窄 32px，違反「維持 1080px」。
- 目前頁由 `AdminLayout` 的單一計算屬性決定：完全相同或以「選單路徑 + `/`」開頭者，取最長的符合項目；水平導覽與抽屜共用。

### 10. 動效

對話框與抽屜為偶發操作，沿用 Element Plus 過場且不超過 300ms；步驟切換、分區選取與進度條不加動畫（`el-progress` 預設的寬度過場關閉）。自訂的按下回饋只用 `transform`，指定屬性而非 `all`；hover 效果限 `(hover: hover) and (pointer: fine)`；`prefers-reduced-motion` 時移除位移。

### 11. 跨模組慣例對照

對照 `docs/api-conventions.md`：

| 項目 | 結論 |
| --- | --- |
| 認證與授權 | 沿用 `/api/admin` 前綴與既有 Policy；`organizer_id` Claim 無效時回 403 |
| 錯誤格式 | 沿用 `ProblemDetails`，沒有新增 `ErrorType` 或 `Title` |
| 欄位命名 | camelCase：`eventCount`、`seatCount` |
| 列表分頁 | 沿用該文件對 `GET /api/admin/venues` 不分頁的判定 |

沒有偏離，不需更新該文件。

### 12. 安全確認

- **輸入驗證**：外部輸入由 Application 層的 FluentValidation 驗證，在 Handler 內執行：`CreateVenueRequestValidator`、`CreateSeatMapRequestValidator`、`CreateTicketTypeRequestValidator`；分區是否存在另由 `CreateTicketTypeHandler` 檢查。這些驗證不變，仍為最終把關；沒有任何輸入拼接進 SQL 或 shell。新增的前端檢查只為提早提示。場館列表沒有新增使用者輸入。
- **資料庫**：全部使用 EF Core LINQ，沒有 raw SQL；沒有 N+1（決策 1）。
- **權限**：授權 Policy 在 Controller 層，主辦方範圍在查詢條件，組織 Id 不接受請求參數。
- **前端**：場館名稱、分區代碼以 Vue 文字插值顯示，不使用 `v-html`；API 呼叫沿用統一攔截器帶入 Auth Header。

### 13. 測試種類例外

| 項目 | 內容 |
| --- | --- |
| 適用 AC | AWU-NAV-CURRENT-001 的底線與粗體樣式、AWU-NAV-CURRENT-004、AWU-ADMIN-LAYOUT-001、002、003、AWU-TICKET-ZONE-009 的方向鍵移動 |
| 偏離理由 | 需要實際版面計算、media query、計算樣式與原生 radio 的方向鍵行為，jsdom 不支援；專案沒有 E2E 框架 |
| 替代驗證 | tasks 5.2 的瀏覽器量測腳本，在 1440／721／375px 的同源 iframe 內量測（Chrome 視窗縮不到 375px），iframe 寬度或路徑不符即判為失敗；每條有明確的通過／失敗斷言，目標元素不存在或數量不足一律判為失敗；先對修改前的版本執行，並以注入錯誤樣式確認各類斷言都會失敗。方向鍵由 tasks 5.3 以真實按鍵操作並讀取選取值判定 |
| 剩餘風險 | 沒有自動回歸保護 |
| 解除條件 | 引入 E2E 框架後改寫為自動化測試 |
| 核准狀態 | 使用者已於 2026-12-22 核准 |

## Risks / Trade-offs

- [建立請求逾時但後端已成功，重送會重複建立場館、座位圖或票種] → 後端沒有唯一約束或冪等鍵，也沒有刪除端點，為既有限制；前端只能提示先確認（AWU-VENUE-WIZARD-006、AWU-CREATE-RESULT-001～003），使用者仍執意重送時無法阻止。
- [5 萬席的座位圖在開啟抽屜時載入完整座位清單] → 顯示載入中；只保存彙整後的分區，不把完整座位清單放進響應式狀態；重用既有 API，實際造成困擾時再新增分區彙總端點。
- [多人同時為同一分區建立票種] → 前端防呆無法涵蓋；後端規則另開 change 處理。票種查詢快取清除失敗時，已建立的分區也可能短暫顯示為可選，屬同一限制。
- [建立票種時連線中斷，票種已寫入但快取未清除] → `CreateTicketTypeHandler` 以請求的 Token 清快取，請求取消時不會清除，結果不明後立即重新查詢可能拿到舊清單，最長到快取 TTL（目前 10 秒）為止。本次不改後端；仍依提示先確認清單再重試。
- [前端請求沒有逾時，請求掛住時送出中的對話框無法關閉] → 既有限制，等瀏覽器或反向代理逾時（504）後依結果不明處理，或重新整理頁面。
- [場館列表每次都計算全部場館的座位數，活動列表頁與建立活動頁也呼叫此端點] → 以目前資料量接受；tasks 1.1 記錄大量座位時的查詢時間，過慢再拆分端點或快取。
- [導覽粗體增加寬度，在 721px 可能溢出] → AWU-NAV-CURRENT-004 量測；溢出時縮減項目間距，不改收合斷點。
- [首屏 bundle 增加] → 新元件只在後台路由的 chunk 載入，由既有 200 kB 上限測試把關。
- [部署順序] → 後端先於前端部署；前端先部署時缺少統計欄位，顯示「—」（AWU-VENUE-LIST-004）。回復時直接還原版本，沒有資料變更。
