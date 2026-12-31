# Spec Delta

## ADDED Requirements

### Requirement: 編輯座位圖端點的請求頻率限制
系統 SHALL 對整張修改（`PUT /api/admin/seatmaps/{seatMapId}/seats`）與設定排（`PATCH /api/admin/seatmaps/{seatMapId}/rows`）端點套用獨立命名的 `edit-seat-map` Fixed Window 請求頻率限制，以呼叫端 Access Token 中的會員 Id 分區：同一位平台管理員對這兩個端點、對所有座位圖的請求共用一個額度，不同管理員各自計數，且不與其他限流 policy 共用計數。不排隊（QueueLimit 為 0），超過額度的請求 MUST 立即回傳 `429`，回應格式與既有限流拒絕相同（`ProblemDetails`，含 `status` 429、`title`、`traceId`，並附 `Retry-After` 標頭），且 MUST NOT 讀取本文或修改座位圖。限流在身分驗證與授權之後執行，未登入或不是平台管理員的請求依既有規則回傳 `401`／`403`，不消耗額度；通過授權的請求不論之後的結果都計入額度。座位圖的查詢端點不受此 policy 影響。

#### Scenario: SRL-006 超過額度時回 429 且不修改座位圖
- **WHEN** 同一位平台管理員在同一時間窗內送出超過額度的編輯座位圖請求，分別以整張修改與設定排作為超過額度的那一次
- **THEN** 超過額度的請求回傳 `429`，本文為含 `status` 429、`title`、`traceId` 的 `ProblemDetails`，並附 `Retry-After` 標頭；座位圖的座位、排與版本不變。額度用完後即使送出 JSON 語法錯誤的本文，仍回傳 `429`

#### Scenario: SRL-007 兩個端點與不同座位圖共用額度
- **WHEN** 額度為 2 次，同一位平台管理員在同一時間窗內對座位圖甲整張修改一次、對座位圖乙設定排一次，再對任一座位圖送出編輯請求
- **THEN** 前兩次成功，第三次回傳 `429`

#### Scenario: SRL-008 不同管理員各自計數
- **WHEN** 平台管理員甲用完額度後，平台管理員乙在同一時間窗內編輯同一張座位圖
- **THEN** 乙的請求成功，不受甲的額度影響

#### Scenario: SRL-009 失敗的請求計入額度
- **WHEN** 額度為 2 次，同一位平台管理員在同一時間窗內送出一次回 `400` 與一次回 `409` 的編輯請求，再送出一次有效的編輯請求
- **THEN** 第三次回傳 `429`，座位圖不變

#### Scenario: SRL-010 未授權的請求不消耗額度
- **WHEN** 額度為 2 次，同一位會員先以沒有平台管理員角色的 Access Token 送出 3 次編輯請求，另有未登入的請求 3 次，之後以平台管理員身分送出 2 次有效的編輯請求
- **THEN** 前述請求分別回傳 `403` 與 `401`，之後的 2 次皆成功

#### Scenario: SRL-011 不影響查詢與建立座位圖
- **WHEN** 平台管理員用完編輯座位圖的額度後，在同一時間窗內查詢座位圖清單與明細，並以已核准主辦方的身分建立座位圖
- **THEN** 查詢與建立皆成功

### Requirement: 編輯座位圖限流設定值須為正數，缺漏時採用預設值
系統 SHALL 以 `SeatMapEditRateLimiting:PermitLimit` 與 `SeatMapEditRateLimiting:WindowSeconds` 設定編輯座位圖的限流額度，缺漏時採用預設值 10 次／60 秒；設定為 0 或負數時 MUST 在應用程式啟動時擋下。

#### Scenario: SRL-012 設定缺漏時採用預設值
- **WHEN** 設定未提供 `SeatMapEditRateLimiting` 區段
- **THEN** 系統以 PermitLimit 10、WindowSeconds 60 運作，不視為錯誤

#### Scenario: SRL-013 設定值為 0 或負數時擋下
- **WHEN** `SeatMapEditRateLimiting:PermitLimit` 或 `SeatMapEditRateLimiting:WindowSeconds` 被設為 0 或負數
- **THEN** 應用程式啟動失敗，不以此設定值運作
