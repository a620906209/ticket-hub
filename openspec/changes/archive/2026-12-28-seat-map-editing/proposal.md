## Why

座位圖建立後無法修改。支援「排」之前建立的座位圖補不上排，買家看不到座位在第幾排；輸入錯誤的分區或座號也只能另建一張。產品負責人已於 2026-12-27 定案編輯規則（見 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`「座位圖分排」）。

## What Changes

- 平台管理員可編輯座位圖，主辦方不能。
- 沒有活動使用的座位圖：可改分區、座號、排，也可增刪座位。
- 已有活動使用的座位圖：只能替沒有排的座位補上排；分區、座號、既有的排與座位增刪都鎖住。需要大改時另建新座位圖。
- 平台管理新增「座位圖管理」清單頁與編輯頁。
- 建立活動時，若座位圖在讀取後被修改，回 `409` 請主辦方重新確認，不以舊內容建立。

## Capabilities

### New Capabilities

- `seat-map-editing`：座位圖編輯的規則、端點與並發處理。

### Modified Capabilities

- `event-management`：建立活動時確認座位圖未被同時修改。
- `request-body-limits`：編輯座位圖的兩個端點套用 10MB 上限。
- `admin-web-ui`：路由守衛、平台管理導覽列、兩個新頁面。
- `web-bundle-splitting`：延遲載入的頁面數量與預期路由樹。

## Impact

- 後端：`SeatMap` 新增 `Version` 欄位與 migration、`Seat.RowLabel` 改為可由 Domain 方法設定、`ISeatMapRepository` 與 `IEventRepository` 新增方法、四個 Handler、`SeatMapsController`（`api/admin/seatmaps`）、`CreateEventHandler`。
- 前端：兩個新頁面、API 模組、編輯草稿的純函式、`router/index.ts`、`PlatformLayout.vue`、重新產生的 API 型別。
- 文件：`docs/api-conventions.md`。
- 部署：須先套用 migration 再部署；新舊版本並存期間不可使用編輯功能。
- 相依：須在 `event-poster-takedown` 合併後進行，導覽列與路由數量以其結果為基準。
- 顆粒度：影響五個 capability，超過三個，但不拆分。`event-management` 的修改是安全開放編輯的前提，`request-body-limits` 與 `web-bundle-splitting` 只是上限與計數更新。task 共 16 項，未超過 30 項。
