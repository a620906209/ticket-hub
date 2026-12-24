## Why

活動列表的卡片只有名稱、時間與販售狀態。買家要逐一點進詳情頁才知道在哪裡、多少錢；主辦方設定的海報在列表也看不到。

來源：`docs/todo/2026-12-22-buyer-purchase-ux-todo.md` 第 6 項。

## What Changes

- 公開活動列表與單一活動 API 每筆新增：場館名稱、最低票價、最高票價。
- 活動列表快取 key 由 v3 換成 v4；建立票種後一併清除活動列表快取。
- 活動卡片顯示海報（有設定且載得到才顯示）、場館、票價區間。

只新增回應欄位，既有欄位不變，不是破壞性變更。不改資料庫結構。

## 規格決定（Hank 授權先採推薦方案）

完整理由見 design.md。

| 決定 | 選擇 | 其他選項 |
| --- | --- | --- |
| 場館與票價的來源 | 後端批次查詢，放進列表快取 | 前端逐活動查票種（N+1） |
| 售完票種 | 仍計入票價區間 | 只算還買得到的票種 |
| 沒有票種 | 「票價尚未公布」 | 不顯示票價列 |
| 沒有海報或載入失敗 | 不顯示圖片區塊 | 預設佔位圖 |
| 票價格式 | 「NT$1,500～NT$2,000」 | 「NT$1,500 起」 |
| 建立票種後 | 立即清除活動列表快取 | 等 TTL（最多 30 秒）過期 |
| 手機版面驗證 | AC 以元件測試驗證不截斷；實際版面另以瀏覽器量測 | 把版面寫成 AC 並申請測試例外；引入瀏覽器測試框架 |

## 不包含

- 活動詳情頁顯示場館名稱（記入後續待辦）。
- 海報上傳、海報網址格式驗證，以及放寬正式環境的圖片來源限制：正式環境的內容安全政策只允許同站圖片，外站海報會被瀏覽器擋下，畫面會依「載入失敗」處理。此為既有限制，記入後續待辦。
- 依票價或場館篩選、排序。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `event-catalog`：公開活動資料新增場館名稱與票價區間。
- `query-caching`：活動列表 key 換成 v4；建立票種也清除列表快取。
- `ticket-purchase`：只更新引用的快取 Requirement 名稱與 key 版本。
- `real-name-verification`：只更新引用的快取 Requirement 名稱與 key 版本。
- `buyer-web-ui`：活動卡片顯示內容。

影響 5 個 capability，超過 3 個，評估後不拆：`ticket-purchase` 與 `real-name-verification` 只改引用文字，行為不變；`query-caching` 的換版與失效是新增欄位的必要條件，拆開會出現「新欄位已上線但快取仍是舊形狀」的中間狀態；前端只有一個頁面。tasks 共 9 項。

## Impact

- 後端：`EventDto`、`GetEventsHandler`、`CreateTicketTypeHandler`、`IVenueRepository`、`ITicketTypeRepository` 與其實作。
- 前端：`apiResponses.ts`、`EventListPage.vue`。
- 文件：`docs/api-conventions.md` 的快取 key 版本。
