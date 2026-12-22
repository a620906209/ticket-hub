# Proposal

## Why

「活動管理」與「場館管理」的建立表單都在頁面最下方，要捲過整個列表才找得到，也看不出和哪一列有關。建立票種時還要自己記得並手動輸入座位圖早已設定的分區代碼；批次產生座位輸入錯誤時沒有任何反應。列表本身則以 UUID、過長的日期與沒有數字的橫條圖呈現，難以判讀。

需求來源：`docs/todo/2026-12-22-admin-ux-todo.md` 與 2026-12-22 使用者確認的決策。

## What Changes

**第一階段：列表與視覺**

- 活動列表：時間改為一行精簡格式；新增販售狀態標籤；售票狀況改為進度條加「座位 已售 120 / 500（24%）」。
- 場館列表：移除 Id 欄，改顯示活動數（只計目前主辦方）與座位數；Id 移到選定場館的明細。
- 場館列表 API 新增 `eventCount`、`seatCount` 兩個欄位（只新增，不改既有欄位）。
- 兩頁內容區由 1080px 放寬為 1280px，內容字級不小於 14px。
- 空狀態提供建立入口。
- 導覽列標示目前頁。**導覽列是共用元件，此項會出現在所有後台頁**，其他頁的內容不變。

**第二階段：建立流程**

- 移除兩頁底部的內嵌表單。
- 「建立票種」移到活動列，以側邊抽屜開啟；分區由座位圖帶出供點選並顯示席數，已建立者停用。
- 「建立場館」為標題列的主要按鈕，以兩步驟對話框（名稱 → 座位圖）進行，座位圖可略過；場館列另有「新增座位圖」。
- 批次產生提供即時預覽、輸入檢查、已加入分區表格與總席數；手動新增改為收合區塊。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `admin-web-ui`：場館與活動管理兩頁的列表、建立流程與導覽標示。
- `event-management`：場地列表查詢新增活動數與座位總數。
- `web-bundle-splitting`：BS-012 以活動列表頁底部表單的元件作為檢查對象，表單移入抽屜後，改為開啟抽屜再檢查；另把 BS-004、BS-005、BS-014 的路由元件數由 20 個更正為 19 個（訂單結果頁先前已改為 redirect，規格與 BS-004 測試未同步；使用者於 2026-12-22 同意併入）。

## Impact

- 前端：`VenueListPage.vue`、`EventListPage.vue`、`AdminLayout.vue`、`SalesStatusTag.vue`，以及新增的抽屜、對話框、座位圖編輯元件與格式化函式；`types/apiResponses.ts` 的 `VenueSummary`；`build-checks/bundle-splitting.test.ts`（元件對照表）與 `pages/elementPlusOnDemand.test.ts`（BS-012）。
- 後端：`IVenueRepository`、`VenueRepository`、`GetVenuesHandler`、`VenueSummaryDto`、`AdminVenuesController`。沒有 migration、新端點、新套件或新設定。
- 相容性：場館列表回應只新增欄位；建立活動頁也使用此 API，不受影響。
- UI 套件沿用 Element Plus，不導入 ant-design-vue。

**顆粒度評估**：影響 3 個 capability（未超過 3）、tasks 少於 30 項，不拆分。其中 `event-management` 只有一個查詢、`web-bundle-splitting` 只有一個 Scenario 與一處數字更正，都無法獨立交付價值；兩階段都修改同樣的兩個頁面，拆成兩個 change 會讓同一段規格改兩次。

**不在範圍**：編輯場館名稱或既有座位圖（後端沒有更新 API）；後端拒絕同活動重複分區；計數制票種納入銷售進度；其他後台頁改版。
