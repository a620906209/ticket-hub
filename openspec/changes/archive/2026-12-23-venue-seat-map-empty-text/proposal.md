# Proposal

## Why

「場館管理」頁的場館明細查詢失敗時，畫面除了錯誤提示，還會顯示「這個場館還沒有任何座位圖」。系統只是沒查到，並不代表沒有座位圖；管理員可能因此重複建立座位圖。查詢中的載入遮罩底下也有同一句話。

來源：`docs/todo/2026-12-22-venue-seat-map-empty-text-todo.md`。

## What Changes

- 場館明細查詢成功且沒有座位圖時，才顯示「這個場館還沒有任何座位圖」。
- 明細查詢中（含重新整理）或查詢失敗時，不顯示這句話；失敗時照舊顯示錯誤。
- 失敗後重新整理成功，錯誤消失，改為顯示查到的內容。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `admin-web-ui`：「Admin 可透過介面管理場館與座位圖」補上座位圖摘要空白訊息的顯示條件與情境；其餘內容不變。

## Impact

- 程式：`web/src/pages/admin/VenueListPage.vue`。
- 測試：`web/src/pages/admin/VenueListPage.test.ts`，另補上目前缺少的「展開座位圖」回歸測試。
- 不影響後端 API、資料庫、相依套件與其他頁面。
