## Why

主辦方建立活動時可填任意海報網址，活動建立後沒有任何方式更改或隱藏海報。網址內容失效、侵權或不當時，平台只能直接改資料庫。站外海報上線（`external-poster-images`）後，圖片由外站控制、內容可事後替換，風險更高，因此須先有下架手段。

## What Changes

- 平台管理員可下架任一活動的海報並填寫原因，也可恢復顯示。下架只隱藏海報，活動照常販售。
- 公開的活動列表與單一活動查詢在海報下架期間不回傳海報網址，買家端沿用既有「沒有海報」的樣式。
- 平台管理新增「海報管理」頁，列出有海報的活動，頁面與對話框都說明下架的用途與影響。
- 平台管理導覽列由一項改為兩項，窄螢幕時選單自成一列。

## Capabilities

### New Capabilities

- `event-poster-takedown`：海報下架與恢復的規則、端點與公開查詢的效果。

### Modified Capabilities

- `query-caching`：下架與恢復海報後清除活動列表快取，並說明與前一版共用 v4 key 的影響。
- `event-catalog`：單一活動查詢所列的失效操作。
- `organizer-management`：停權說明補上海報列表的例外。
- `admin-web-ui`：路由守衛、平台管理導覽列與切換選單位置、結果不明訊息、新頁面。
- `web-bundle-splitting`：延遲載入的頁面數量與預期路由樹。

## Impact

- 後端：`Event` 新增三個可為 null 的欄位與 migration、`IEventRepository` 新增一個分頁查詢、三個 Handler、`PostersController`（`api/admin/posters`）、`GetEventsHandler`。
- 前端：新頁面與 API 模組、`router/index.ts`、`PlatformLayout.vue`、重新產生的 API 型別。
- 文件：`docs/api-conventions.md` 的分頁「已套用」清單。
- 部署：須先套用 migration 再部署新版本。
- 顆粒度：影響六個 capability，超過三個，但不拆分。`event-catalog`、`organizer-management`、`web-bundle-splitting` 只是計數與列舉更新；只交付後端會讓平台管理員沒有操作入口，只交付前端則無法運作。task 共 13 項，未超過 30 項。
