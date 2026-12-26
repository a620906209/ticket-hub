## Context

- `Event.PosterUrl` 只能在建立活動時設定，後端只檢查長度與空字元，不檢查網址格式。
- 公開的列表與單一活動查詢共用 `query-cache:events:list:v4`，內容由 `GetEventsHandler` 產生。
- `SetEventQueueModeHandler` 是目前唯一更新 `Event` 的操作，流程為驗證、交易、`FOR UPDATE` 讀取、更新、提交、清除快取。
- 平台管理區只有「主辦方審核」一頁，導覽列沒有收合設計。

## Goals / Non-Goals

**Goals：** 平台管理員能立即隱藏任一活動的海報、知道是誰在何時為何下架，並可恢復；介面說清楚下架只影響圖片。

**Non-Goals：**
- 不提供更換海報網址，也不讓主辦方自行下架；需要時另開 change。
- 不通知主辦方，也不在主辦方活動列表顯示已下架與原因，列入待辦。
- 不保存歷次下架紀錄，只保留目前這一次；歷次操作以日誌追查。
- 不提供搜尋與篩選。
- 不收回買家瀏覽器已載入或已快取的圖片，也不處理外站上的檔案。

## Decisions

### 1. 只有平台管理員能下架與恢復
使用既有 `AdminOnly` Policy，不要求切換 Organizer。下架用來處理不當內容，若主辦方能自行恢復就失去作用。

### 2. 保留原網址，另存下架狀態
`Event` 新增 `PosterTakenDownAtUtc`、`PosterTakenDownByMemberId`、`PosterTakedownReason`（長度 500），以 `TakeDownPoster`、`RestorePoster` 修改；`IsPosterTakenDown` 與 `PublicPosterUrl`（下架時為 null）由此推導，不對應欄位。操作者以外鍵參照 `Member`，刪除行為為 Restrict。
替代方案：直接清空網址。不採用，因為無法恢復，也沒有紀錄。

### 3. 重複操作回 409
重複下架若視為成功，會讓第二位管理員以為自己的原因已被記錄；覆寫則會失去原紀錄。並發以 `FOR UPDATE` 依序處理，與開關熱門搶購同一把鎖，兩者不會互相覆寫。狀態檢查在鎖定讀取之後進行。Domain 方法在狀態不符時丟例外作為最後防線，Handler 先判斷並回 `Conflict`。

### 4. 公開 DTO 欄位不變，快取 key 維持 v4
`GetEventsHandler` 改用 `PublicPosterUrl`。欄位與順序都沒有改變，依既有規則不換版本。提交後以 `CancellationToken.None` 清除快取。
下架後最遲生效時間：正常為立即；清除失敗或遇到既有的讀寫競態時，為 `EventListTtlSeconds`（30 秒）加上既有規格所述的差距。

### 5. 資源名稱為 `posters`
路由慣例只接受小寫複數單字，`event-posters` 不符合。`PostersController` 提供 `GET api/admin/posters`、`PATCH {eventId:guid}/take-down`、`PATCH {eventId:guid}/restore`。

### 6. 列表顯示所有有海報的活動
管理員需要先看到圖片才能判斷是否下架，因此不只列已下架者。`IEventRepository` 新增 `GetPageWithPosterAsync(skip, take, ct)`，主辦方與會員名稱以 `IApplicationDbContext` 依 Id 批次查詢。

### 7. 平台管理導覽列在窄螢幕分兩列
兩個選單項目、登出與切換鈕在 320px 放不進一列。W ≤ 720 時讓選單佔滿第一列，其餘在第二列靠右，元素順序不變，鍵盤順序與「區域切換選單在最後且靠右」仍成立。切換鈕會移到第二列，與其他區域的垂直位置不同，因此一併修改「其餘功能都在它左邊」的規則，把這個寬度列為例外。
替代方案：比照主辦方後台做抽屜。不採用，兩個項目不值得多一次點擊。

### 8. 海報網址只顯示文字
後端不檢查網址格式，既有資料可能是 `javascript:` 開頭。綁到 `<img src>` 不會執行，綁到 `href` 則會在管理員點擊時執行，因此不做成連結。縮圖使用 `referrerpolicy="no-referrer"` 與延遲載入。

## 跨模組慣例對照

- 錯誤格式：沿用 `ProblemDetails`；`Validation`、`NotFound`、`Conflict` 皆為既有 `ErrorType`。`Conflict` 的訊息會直接顯示，使用中文。
- 認證與授權：沿用 `AdminOnly`，管理端路由前綴 `api/admin/`，沒有新的 Policy 或 Claim。
- 欄位命名：時間欄位以 `Utc` 結尾；JSON 為 camelCase。
- 列表分頁：沿用 `PageRequest`／`PagedResultDto` 與預設排序；`docs/api-conventions.md` 的「已套用」清單加上 `GET /api/admin/posters`。

## 安全確認

- 輸入驗證：原因由 FluentValidation 在 Application 檢查；活動 Id 由路由限制為 GUID；沒有拼接 SQL。
- 資料庫：EF Core 參數化查詢；名稱批次查詢，沒有 N+1。
- 權限：Controller 套用 `AdminOnly`；操作者 Id 取自 Token，不接受請求本文指定。
- 前端：全部以文字插值顯示；請求經 `httpClient` 帶 Auth Header。
- 日誌：只記錄活動 Id 與操作者 Id，不記錄可能含個資的原因。

## 測試種類例外

- 適用範圍：AWU-AREA-NAV-OVERFLOW-001、AWU-AREA-LAYOUT-001、AWU-AREA-SWITCH-006、AWU-POSTER-011，以及 AWU-PLATFORM 導覽列在 W ≤ 720 與 W > 720 的分列。
- 理由：jsdom 不計算版面，也不套用 media query 與解析後的 CSS 變數，元件測試量不到寬度、換行與實際顏色。
- 替代驗證：tasks 3.2 的頁內量測腳本，有固定的通過條件；目標元素不存在或數量不符一律失敗，導覽列與海報頁各有對照組證明會失敗。
- 核准：依產品負責人對本批次「採推薦選項並記錄」的授權採用，列入完成後的回報。
- 解除條件：專案導入可在 CI 執行的真實瀏覽器測試後改為自動化測試。

## Risks / Trade-offs

- [管理員開啟海報管理頁會向外站請求縮圖，對方可得知 IP] → 不送 Referer；要判斷圖片內容就必須載入，接受此風險。
- [滾動升級期間，舊版實例忽略下架狀態] → 舊版停止後 30 秒內收斂；上線完成後再使用下架功能。
- [舊版實例更新活動時會覆寫下架欄位] → 舊版模型沒有這三個欄位，EF 不會更新它們，不受影響。
- [正式環境的內容安全政策目前不允許外站圖片] → 在 `external-poster-images` 完成前，外站縮圖在正式環境顯示「圖片無法載入」，下架功能不受影響。
- [熱賣中下單交易持續以 `FOR SHARE` 鎖定活動列，下架的 `FOR UPDATE` 可能等到命令逾時而回 `503`] → 開關熱門搶購有相同限制；下架紀錄不變，管理員重試即可。

## Migration Plan

1. 先套用 migration（新增三個可為 null 的欄位與外鍵），舊版可繼續運作。
2. 部署新版本。
3. 回滾時部署前一版即可，欄位可保留；但舊版會重新顯示已下架的海報，回滾前查詢 `PosterTakenDownAtUtc` 不為 null 的活動；需要維持隱藏者，依序備份 `Id` 與 `PosterUrl`、以參數化的更新將 `PosterUrl` 設為 null、部署前一版、刪除 `query-cache:events:list:v4`。升回新版後由備份寫回 `PosterUrl`（活動仍是下架狀態，之後可由介面恢復）；不寫回則該活動不會出現在海報管理頁。沒有對應的 API，由維運人員直接操作資料庫；步驟寫入 `docs/todo/2026-11-02-deployment-prerequisites.md`（tasks 3.3）。
