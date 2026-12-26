## Context

- `Seat` 的欄位全部建構後不可變，`SeatPlacementImmutabilityTests`（TP-ORDER-031）要求 `SeatMapId`、`ZoneCode` 維持 getter-only，因為下單在交易外以未加鎖的資料比對分區。
- 訂單明細與活動座位查詢即時讀取座位圖，沒有自己的副本，也沒有快取座位的排。
- `CreateEventHandler` 在交易外讀取座位圖，再於交易內建立活動與活動座位。
- `EventSeat.SeatId`、`Event.SeatMapId` 皆有 Restrict 外鍵；座位有 (`SeatMapId`, `ZoneCode`, `SeatNumber`) 唯一索引。
- 場館與座位圖是平台共用資源，現有查詢端點要求已切換 Organizer。

## Goals / Non-Goals

**Goals：** 平台管理員能修正未使用的座位圖、替使用中的座位圖補排；已售出訂單的分區與座號不受影響。

**Non-Goals：**
- 不刪除座位圖，不修改場館，不替座位圖命名。
- 不允許修正使用中座位圖已填的排。填錯時只能另建座位圖，因此介面在儲存前要求確認。
- 不保存歷次修改內容，以日誌追查。

## Decisions

### 1. 兩個端點，而非一個通用的修改端點
`PUT …/seats` 取代整張、只限未使用；`PATCH …/rows` 只補空白的排。端點本身就限制能改什麼，不需要從差異反推使用中的座位圖改了哪些欄位。
替代方案：單一端點接收差異操作。不採用，驗證與錯誤情境較多。

### 2. 改分區或座號等於移除舊座位、建立新座位
只有排可以就地修改，`ZoneCode`、`SeatNumber` 維持 getter-only，TP-ORDER-031 的前提不變。未使用的座位圖沒有任何資料參照座位 Id，更換 Id 沒有影響；外鍵 Restrict 是最後防線。組合相同的座位保留 Id，避免唯一索引在同一批寫入中衝突，也減少寫入量。`SeatMap.ReplaceSeats` 以字典比對、以 `RemoveAll` 移除，不逐筆掃描。
`Seat.Id` 由建構式產生，但目前 EF 對映為 `ValueGeneratedOnAdd`：已追蹤的座位圖加入新座位時，EF 會因 key 已有值而當成既有資料送出更新。因此 `SeatConfiguration` 改為 `ValueGeneratedNever()`，只影響模型快照，資料表不變。

### 3. 以版本欄位偵測過期的編輯
`SeatMap.Version`（整數，既有資料為 0）每次成功編輯加 1，兩個編輯端點都必須帶版本；請求欄位為 `int?`，缺少時回 `Validation`，不可用 `int`，否則缺值會變成 0，正好等於既有座位圖的版本。結果不明時以原版本重送，若前一次已生效會得到 `409`，不會重複套用。
替代方案：PostgreSQL `xmin`。不採用，只修改座位時座位圖那一列不會變動。

### 4. 以座位圖列鎖處理編輯與建立活動的競態
編輯在交易內先以 `FOR UPDATE` 鎖定座位圖並讀取版本，再查是否有活動、載入座位。建立活動在交易內以 `FOR SHARE` 重讀版本，與先前讀到的不同就回 `409`。重讀的方法只回傳版本數值（no-tracking）：回傳實體會拿到同一個 DbContext 已追蹤的舊版本，永遠偵測不到差異。
- 建立活動先取得鎖：編輯等待，提交後查得到活動，回 `409`。
- 編輯先取得鎖：建立活動等待，讀到新版本，回 `409`；主辦方重新整理後看到新的座位圖再決定。
- `FOR SHARE` 彼此相容，多個主辦方可同時用同一張座位圖建立活動。

EF Core 沒有對應的 LINQ API，沿用既有 `FromSql` 參數化寫法與 `EnsureActiveTransaction`。每個交易只鎖一列座位圖，且都在其他寫入之前，沒有互鎖順序問題。
補排也會讓同時建立的活動回 `409`，雖非必要，但規則單一且極少發生。

### 5. 資源名稱為 `seatmaps`
路由慣例只接受小寫複數單字。平台管理員沒有 Organizer 情境，不能沿用 `api/admin/venues`，因此以 `AdminOnly` 的 `SeatMapsController` 提供四個端點。

### 6. 沿用 10MB 本文上限，不另設頻率限制
50,000 席的整張修改約 7.8MB，與建立相同；補排約 5MB。端點只開放給平台管理員，屬受信任的少數人，不設頻率限制。Nginx 的上限已是 10MB。

### 7. 前端先在草稿編輯，再一次儲存
編輯頁載入全部座位後在瀏覽器修改，儲存時才送出。座位表每頁 100 席，避免一次繪製數萬列。草稿運算放在 `utils/seatMapEdit.ts` 純函式。
使用中的座位圖只送出這次補上的排；未使用的送出整張。

### 8. 導覽列第三個項目
平台管理選單在 W ≤ 720 時已自成一列；三個項目在 320px 需縮小選單項目的左右內距，不改版面結構。

## 跨模組慣例對照

- 錯誤格式：沿用 `ProblemDetails`；`Validation`、`NotFound`、`Conflict` 皆為既有 `ErrorType`。`Conflict` 訊息會直接顯示，使用中文。座位重複沿用建立座位圖的 `409` 狀態碼，但訊息另寫中文；既有的英文訊息不在本次修改範圍。
- 認證與授權：沿用 `AdminOnly`，前綴 `api/admin/`，沒有新的 Policy 或 Claim。
- 欄位命名：JSON 為 camelCase；布林為 `isUsedByEvents`。
- 列表分頁：沿用 `PageRequest`／`PagedResultDto`；`docs/api-conventions.md` 的「已套用」清單加上 `GET /api/admin/seatmaps`。排序偏離預設的 `CreatedAtUtc` 新到舊：`SeatMap` 沒有建立時間，且管理員依場館尋找座位圖，因此依場館名稱、場館 Id、座位圖 Id 升冪；同一 change 把這條例外寫進該文件。

## 安全確認

- 輸入驗證：FluentValidation 在 Application 檢查；座位數超過上限時不逐筆驗證；座位圖 Id 由路由限制為 GUID。
- 資料庫：EF Core 與參數化的 `FromSqlInterpolated`；清單的統計與序號以頁面內場館 Id 批次查詢，沒有 N+1；座位數與缺排數在資料庫彙總，不載入座位。
- 權限：Controller 套用 `AdminOnly`；操作者 Id 取自 Token。
- 前端：分區、座號、排皆以文字插值顯示；請求經 `httpClient` 帶 Auth Header。
- 日誌：只記錄 Id、操作種類與數量。

## 測試種類例外

- 適用範圍：AWU-AREA-NAV-OVERFLOW-001、AWU-SEATMAP-EDIT-014。
- 理由：jsdom 不計算版面。
- 替代驗證：tasks 4.2 的頁內量測腳本，有固定的通過條件；目標元素不存在或數量不符一律失敗，並以加大選單內距的對照組證明會失敗。
- 核准：依產品負責人對本批次「採推薦選項並記錄」的授權採用，列入完成後的回報。
- 解除條件：專案導入可在 CI 執行的真實瀏覽器測試後改為自動化測試。

## Risks / Trade-offs

- [使用中的座位圖補錯排後無法修改] → 儲存前顯示筆數並說明無法再改；這是已定案規則的結果，列入回報。
- [滾動升級期間，舊版實例建立活動不檢查版本] → 可能在編輯同時以舊內容建立活動（編輯刪除座位時外鍵會擋下，只新增座位時會建出缺少座位的活動）；所有實例升級完成前不可使用編輯功能，規格的一致性保證以此為前提。限制寫入 `docs/todo/2026-11-02-deployment-prerequisites.md`（tasks 4.3）。
- [50,000 席整張取代的交易較長] → 期間只擋住以同一張座位圖建立活動；SME-REPLACE-006 以真實資料庫驗證可完成；超過 Nginx 預設的 60 秒會回 `504` 並回滾，tasks 4.2 以 50,000 席量測端到端時間，須低於 30 秒。
- [主辦方建立的座位圖被平台修改] → 座位圖為平台共用，且只有未被使用者可改內容；日誌留下操作者。

## Migration Plan

1. 套用 migration（`SeatMaps.Version`，不可為 null，預設 0），舊版可繼續運作。
2. 部署新版本，全部實例升級完成後才使用編輯功能。
3. 回滾時部署前一版即可，欄位可保留；已補上的排舊版也能顯示；舊版沒有編輯端點，`Version` 有預設值，不受影響。
