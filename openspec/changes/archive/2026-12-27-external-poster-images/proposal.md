## Why

主辦方以網址設定海報，但正式環境的內容安全政策（CSP）只允許同源圖片，填外站網址時買家看不到海報（`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「活動卡片資訊」）。開發環境沒有 CSP，問題只在部署後出現。活動詳情頁在圖片載入失敗時也會顯示破圖，列表頁則已處理。

## What Changes

- CSP 的 `img-src` 加上 `https:`，其餘指令不變。
- 買家端海報不送 `Referer`；詳情頁的海報載入失敗時移除圖片，與列表頁一致。海報管理頁縮圖的屬性順序一併調整，使 Safari 也不送 `Referer`。
- 建立活動表單的海報網址只接受 `https://` 網址或站內路徑，送出前即提示。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `edge-security-headers`：CSP 的 `img-src` 值。
- `buyer-web-ui`：新增「海報圖片的載入」。
- `admin-web-ui`：新增「海報網址的格式提示」。

## Impact

- `deploy/nginx/security-headers.conf`、`scripts/verify-edge-headers.sh`、`EventDetailPage.vue`、`EventListPage.vue`、`EventCreatePage.vue`、`PosterManagementPage.vue`、`web/src/utils/validators.ts`。
- 不改後端、資料庫與 API。
- 買家瀏覽器會向主辦方指定的圖床發出請求，圖床可得知買家 IP 與瀏覽器資訊；產品負責人已接受（見 design.md）。
- 外站圖片事後被換成不當內容時，由平台管理員在海報管理頁下架（`event-poster-takedown`，為本 change 的前置，須先歸檔）。該頁的縮圖在正式環境也會因本次變更而能顯示。
