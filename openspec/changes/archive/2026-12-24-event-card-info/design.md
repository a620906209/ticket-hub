## Context

- `GET /api/events` 與 `GET /api/events/{id}` 共用同一份整份列表快取（`GetEventsHandler.GetAllOrderedAsync`），未命中時目前只查 `Events` 一次。
- `Event` 只有 `VenueId`，沒有導覽屬性；`TicketTypes.Price` 為 `decimal(18,2)`、`TicketTypes.EventId` 有外鍵索引；`Events.VenueId` 為外鍵且禁止連帶刪除。
- 票種只能新增，沒有修改價格或刪除的端點；場館沒有改名的端點。
- 正式環境 nginx 的內容安全政策為 `img-src 'self' data: blob:`。

## Goals / Non-Goals

**Goals**：在列表就看得到地點、價位與海報；未命中時的查詢次數固定；快取不出現缺欄位的內容。

**Non-Goals**：詳情頁顯示場館、海報上傳與來源限制、票價篩選。

## Decisions

### 決策 1：後端批次查詢，結果放進列表快取
未命中時依序查三次：活動、場館（依去重後的場館 Id）、票價區間（依活動 Id，資料庫端 `GROUP BY` 取 min／max）。沒有活動時只查第一次。
- 其他選項：前端逐活動呼叫票種端點，每頁最多 20 個請求，不採用。
- 其他選項：以一個 JOIN 查詢投影成 DTO。要在 Repository 介面定義跨聚合的列表模型，還要重寫既有排序與快取路徑，收益只有少兩次往返且每 30 秒才發生一次，不採用。

新增的介面方法都放在既有的 `Domain` Repository 介面（有業務語意，與既有歸類一致）：
- `IVenueRepository.GetByIdsAsync(ids)`
- `ITicketTypeRepository.GetPriceRangesByEventIdsAsync(eventIds)`，回傳 `TicketPriceRange(EventId, MinPrice, MaxPrice)`；沒有票種的活動不在結果內。

兩者收到空清單時直接回傳空清單、不查資料庫，與 `EventRepository.GetByIdsAsync` 一致。

### 決策 2：票價區間不看庫存
區間代表這場活動的票價，不代表目前可買。看庫存的話，每次下單都要清列表快取，列表快取形同失效。
- 其他選項：只算可售票種，不採用。

### 決策 3：快取 key 換成 v4，建立票種時清除
依既有規則，欄位組成改變就要換 key。建立票種會改變區間，因此 `CreateTicketTypeHandler` 在交易提交後同時清除票種快取與活動列表快取；清除失敗沿用既有 fail-open。建立活動與切換熱門搶購模式的清除點引用同一個常數，自動跟著換版。
- 其他選項：等 TTL 過期。主辦方剛建好票種，買家列表最多 30 秒仍顯示「票價尚未公布」，只為省一行清除，不採用。

### 決策 4：場館查不到視為資料損毀
拋出帶活動與場館 Id 的 `InvalidOperationException`，由全域處理轉為 500，與 `GetMyOrdersHandler` 處理活動不存在的做法一致。外鍵保證正常情況不會發生。
- 其他選項：該筆回傳空字串。會把損毀資料寫進快取並顯示空白，屬於靜默失敗，不採用。

### 決策 5：海報只在有圖時顯示
沒有海報的活動維持純文字卡片。圖片設 `alt=""`（資訊都已在文字中）、`loading="lazy"`、固定 16:9 裁切；載入失敗以事件處理移除該張圖片，並記住失敗的活動，避免重新算繪時又出現破圖；新資料寫入時才清空紀錄再試一次（不在送出請求時清空，否則等待期間會又出現破圖）。
- 其他選項：預設佔位圖。目前大多數活動沒有海報，整頁會是相同的灰圖，且違反既有規格「活動未設定海報時不顯示空白佔位」的原則，不採用。

### 決策 6：票價文字
不同價用「NT$1,500～NT$2,000」，同價只顯示一個金額，沒有票種顯示「票價尚未公布」。以 `== null` 判斷，舊版 api 回應缺少欄位時也顯示「票價尚未公布」而不是壞掉的金額。
- 其他選項：「NT$1,500 起」看不出上限，不採用。
- 其他選項：沒有票種時不顯示該列。買家分不清是免費還是尚未公布，不採用。

### 決策 7：介面細節（emil-design-eng）
場館與票價沿用既有次要文字樣式，票價使用等寬數字並以主要文字色加重，因為它是比較卡片時最常掃視的資訊；不加進場動畫；圖片區在載入前以固定比例保留空間，避免版面跳動。

## 跨模組慣例對照

- 認證：兩個端點維持匿名可存取；回應不依身份而異，可繼續共用快取。
- 錯誤格式：沒有新增錯誤類型；場館查不到走既有未預期例外（500）。
- 資料命名：JSON 為 camelCase（`venueName`、`minTicketPrice`、`maxTicketPrice`）；沒有新增時間欄位。
- 列表分頁：信封與排序不變。`docs/api-conventions.md`「列表分頁」列寫有快取 key 版本，須同步改為 v4 並把 v3 加入不讀不寫的舊鍵。

## 安全確認

- 輸入驗證：沒有新增輸入。分頁參數由 `GetEventsHandler` 以 FluentValidation 驗證，活動 Id 由路由約束 `{id:guid}` 限制；`CreateTicketTypeRequest` 的既有驗證不變。
- 資料庫：新查詢皆為 EF Core LINQ（參數化、`AsNoTracking`），沒有字串拼接 SQL 或 shell 指令；三次固定查詢，沒有 N+1，由整合測試量測。
- 權限：`GET /api/events` 與 `GET /api/events/{id}` 維持匿名可存取，本來就公開活動、票種與票價，場館名稱不屬機敏資料。建立票種（`POST /api/admin/events/{eventId}/ticket-types`）由 `AdminEventsController` 的 `RequireOrganizerContext` Authorization Policy 擋下未登入或沒有主辦方身分的呼叫；活動是否屬於該主辦方由 `CreateTicketTypeHandler` 檢查，不符回 404。兩者都不變，快取只在提交成功後清除，未授權者無法觸發清除。
- 前端：文字以插值呈現，不使用 `v-html`；海報網址只綁定到 `<img src>`，不會執行腳本，與詳情頁既有用法相同。
- Auth Header：前端沒有新增 API 呼叫，沿用既有活動列表呼叫與統一攔截器；該端點不要求 Auth Header。
- 手寫型別：回應型別在 `web/src/types/apiResponses.ts` 手寫；`api.generated.ts` 只使用請求型別，本次請求不變，不需重新產生。
- 跨站圖片：正式環境的內容安全政策維持不變。

## 版面驗證

每條 AC 都有自動化測試，不使用測試例外。BW-CARD-006 以元件測試檢查完整文字與樣式宣告；jsdom 沒有排版引擎，測不出實際的橫向捲動，因此另依 CLAUDE.md 流程第 7 步，以 tasks 3.2 的頁內量測腳本在 375px 寬度確認。腳本有固定的通過條件，並以對照組證明會失敗。

## Risks / Trade-offs

- 三次查詢不在同一個交易快照：讀活動之後才建立的票種可能被算進區間，結果只會更新、不會錯；讀票價之後才提交的票種由提交後的清除處理，剩下的競態由 TTL 限制，與既有規格的邊界例外相同。
- 滾動部署期間，舊版本建立票種不會清除 v4 key → 最多落後 `EventListTtlSeconds`。
- 前端先於後端更新時讀不到新欄位 → 等 api 滾動更新完成後再更新 web（新欄位是附加的，舊前端不受影響）。

## Migration Plan

沒有資料庫變更。回復方式為還原此 commit；回復後使用 v3 key，不會讀到 v4 內容。
