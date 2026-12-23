# Design

## Context

- `GetEventsHandler.HandleAsync` 從 `GetAllOrderedAsync` 取得整份列表（快取 key `query-cache:events:list:v3`，內容依建立時間排序），再於記憶體切頁。`GetEventByIdHandler` 也用同一份列表，只取單筆，與順序無關。
- `Event.GetSalesStatus(nowUtc)` 是販售狀態的唯一規則：左閉右開區間 `[SalesStartAtUtc ?? -∞, SalesEndAtUtc ?? StartAtUtc)`。快取命中時只有 `EventDto`，沒有 `Event`。
- 活動總數少，整份列表原本就在記憶體中處理。

## Goals / Non-Goals

**Goals**：買家先看到現在能買且最近的活動；順序與卡片上的狀態一致；分頁仍不重複、不遺漏。

**Non-Goals**：不隱藏已停售活動、不提供排序或篩選參數、不改後台列表順序、不改前端。

## Decisions

### 決策 1：讀出快取後依當下時間排序

`HandleAsync` 取得整份列表後，以 `IDateTimeProvider.UtcNow` 取一次時間，對整份列表排序再切頁。整個請求只用這一個時間點，避免同一次排序中同一活動被判成兩種狀態。

快取內容的順序仍為「建立時間新到舊」，欄位也不變，因此不需要換 key 版本，滾動部署與回滾時新舊版本共用 v3 都正確：舊版本讀到新版本寫入的內容，順序與它自己寫入的相同。

替代方案：把新順序寫進快取並改用 v4。狀態跨越開賣或停售時間點後，順序最多落後 `EventListTtlSeconds`，且要多一次版本遷移，不採用。

### 決策 2：販售狀態規則抽成 Domain 靜態方法

`Event` 新增 `public static EventSalesStatus CalculateSalesStatus(DateTime startAtUtc, DateTime? salesStartAtUtc, DateTime? salesEndAtUtc, DateTime nowUtc)`，既有的 `GetSalesStatus` 改為呼叫它。Handler 以 `EventDto` 的三個時間呼叫，不在 Application 重寫邊界規則。

替代方案：在 `EventDto` 加狀態欄位。會改變 API 回應，且快取後會過時，不採用。

### 決策 3：排序鍵

1. 狀態順序：Open → NotOpen → Closed（以明確對照決定，不依賴 enum 數值）。
2. Open、NotOpen：`StartAtUtc` 升冪；Closed：`StartAtUtc` 降冪。
3. `Id` 升冪。

三個鍵合起來是全序，因此同一時間點的順序唯一。

### 決策 4：跨頁期間狀態改變

買家翻頁途中若有活動剛好開賣或停售，順序會變，同一活動可能在兩頁都出現或被略過。這與翻頁途中新增活動的既有限制相同，規格只保證「資料與各活動販售狀態都沒有變動」時不重複、不遺漏。

## 跨模組慣例對照

依 `docs/api-conventions.md`：

- 列表分頁：沿用（參數、預設值、上限、錯誤與回應外殼都不變）。
- 列表排序：「`CreatedAtUtc` 新到舊、`Id` 升冪」由本端點**偏離**，理由是公開列表給買家選購，依販售狀態與日期才有意義；仍為確定性排序。同步更新該文件的 `GET /api/events` 說明，其他列表端點不受影響。
- 錯誤回應、認證、欄位命名：沒有變動。端點維持匿名。

## 安全確認

**輸入驗證**
- 外部輸入在哪一層驗證：只有既有的 `page`／`pageSize`，在 Application 層由 `GetEventsHandler` 以 FluentValidation（`PageRequestValidator`）驗證，先於快取與資料庫；沒有新增參數，不能指定排序欄位。
- 是否拼接 SQL 或 shell：沒有。

**資料庫**
- 參數化查詢：未命中快取時沿用 `IEventRepository.GetAllAsync`（EF Core），沒有新增查詢。
- N+1 風險：沒有，排序只用已讀出的欄位，不逐筆查詢。

**權限**
- 需要什麼權限、在哪一層檢查：公開端點，刻意允許匿名，不檢查權限；類別層級的 `public-read` 限流不變。
- 未授權使用者能否觸發：可以，屬設計；只回傳原本就公開的欄位，順序也只由公開的時間欄位與 Id 決定。

**前端**
- XSS、Auth Header：N/A，不改前端。

## Risks / Trade-offs

- 每次請求多一次整份列表排序：活動數量級為數十到數百，成本可忽略；列表若成長到需在資料庫切頁時須另案處理。
- 滾動部署期間，舊版實例回傳建立時間順序、新版回傳新順序，買家跨實例翻頁可能看到重複或漏掉活動；部署結束即恢復，可接受。
- 前端卡片狀態以瀏覽器時間計算，後端以伺服器時間排序；兩者時鐘不同時，剛好在邊界的活動可能順序與標籤短暫不一致，既有的下單檢查不受影響。
