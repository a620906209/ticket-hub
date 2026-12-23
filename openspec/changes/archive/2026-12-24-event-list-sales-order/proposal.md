# Proposal：公開活動列表依販售狀態與日期排序

## Why

買家活動列表目前依「建立時間新到舊」排序，已停售的活動會排在販售中的活動前面，也看不出哪一場最近（`docs/todo/2026-12-22-buyer-purchase-ux-todo.md` N4，2026-12-22 實測屬實）。列表由後端切頁，前端無法自行修正順序，須改後端。

## What Changes

- `GET /api/events` 的順序改為：販售中 → 尚未開賣 → 已停售；販售中與尚未開賣依活動開始時間由近到遠，已停售依活動開始時間由新到舊；同值再依活動 Id 升冪。
- 順序依請求當下的時間計算，不寫進快取；快取內容、key 與 TTL 不變。
- 販售狀態的判斷規則仍只有一份（Domain），列表與下單共用。
- 不變：回應欄位、分頁參數、`GET /api/admin/events` 的順序、買家列表頁的畫面。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `event-catalog`：移除「公開活動列表排序」（依建立時間），新增「公開活動列表依販售狀態與日期排序」取代。
- `query-caching`：「活動列表查詢採 Redis cache-aside 快取」與「活動列表快取 key 隨回應形狀版本化」中，快取內的順序與回應順序分開定義；key 維持 v3。

## 規格決定（Hank 授權先採推薦方案）

| 決定 | 選擇 | 理由 | 其他選項 |
| --- | --- | --- | --- |
| 已停售活動 | 保留，排最後 | 買家可能要查已購票活動的資訊；隱藏會改變總筆數與既有連結的預期 | 從列表隱藏、另開分頁籤 |
| 尚未開賣的位置 | 在販售中之後、已停售之前 | 現在能買的最優先，尚未開賣仍有參考價值 | 與販售中混排，只看日期 |
| 已停售的日期順序 | 新到舊 | 最近結束的活動較可能被查詢；由近到遠會先列出最舊的活動 | 與其他組相同，由近到遠 |
| 日期依據 | 活動開始時間 | 卡片上顯示的就是這個日期 | 開賣時間、停售時間 |
| 計算時機 | 讀出快取後，依請求當下時間 | 狀態隨時間變動；寫進快取會最多落後一個 TTL，且快取失效前順序與卡片狀態不一致 | 排序後寫入快取並改用 v4 |

## Impact

- 程式：`GetEventsHandler`、`Event`（Domain，抽出可重用的狀態判斷）。
- 測試：`GetEventsHandlerTests`、`EventTests`、`EventsListPagingTests`、`QueryCachingComponentTests`（QC-EVT-VER-001、005 的回應順序斷言）；`GetEventByIdHandlerTests`（建構子參數，並讓「不在第 1 頁」的活動改以開始時間排在最後）；`QueryCacheTtlSafetyNetTests`、`QueryCacheEventInvalidationOrderingTests` 只配合建構子參數調整。
- 文件：`docs/api-conventions.md` 列表分頁列。
- 不涉及 migration、設定或前端程式。影響 2 個 capability，不需拆分。
