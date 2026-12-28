# seat-map-editing Specification

## Purpose
定義平台管理員查詢與編輯既有座位圖的規則：未被活動使用時可整張修改，使用中只能替沒有排的座位補上排，並以版本比對與鎖定避免與其他編輯或建立活動互相覆蓋。

## Requirements

### Requirement: 平台管理員可查詢座位圖
系統 SHALL 提供下列端點，僅限角色為 `Admin` 的使用者呼叫，不要求已切換 Organizer：

- `GET /api/admin/seatmaps`：分頁規則依 `list-pagination` 能力，範圍為全部場館的座位圖，依場館名稱、場館 Id、座位圖 Id 升冪排序。每筆 SHALL 包含座位圖 Id、場館 Id、場館名稱、序號、座位數、沒有排的座位數、是否已有活動使用。序號 SHALL 以同一場館全部座位圖依 Id 升冪由 1 起編，不受分頁影響，與 `admin-web-ui` 的座位圖標籤一致。
- `GET /api/admin/seatmaps/{seatMapId}`：SHALL 回傳上述各項、版本，以及全部座位的 Id、分區代碼、座位編號與排。座位圖不存在時 SHALL 回 `404`。

「已有活動使用」指任一主辦方有活動指定該座位圖，不論活動是否已結束。清單的查詢次數 MUST NOT 隨筆數增加。

#### Scenario: SME-QUERY-001 清單內容
- **WHEN** 場館甲有兩張座位圖，其中一張有已結束的活動使用、3 席中 2 席沒有排，`Admin` 查詢清單
- **THEN** 該筆的座位數為 3、沒有排的座位數為 2、標示已有活動使用；另一張標示沒有活動使用；兩張的序號依 Id 升冪為 1 與 2

#### Scenario: SME-QUERY-002 分頁不影響序號與順序
- **WHEN** 兩個同名場館共有 5 張座位圖，以 `pageSize=2` 逐頁查詢
- **THEN** 每張恰好出現一次，順序為場館名稱、場館 Id、座位圖 Id 升冪，序號與一次查詢全部時相同，`totalCount` 為 5

#### Scenario: SME-QUERY-003 分頁參數越界
- **WHEN** `Admin` 帶 `page=0` 或 `pageSize=101` 查詢清單
- **THEN** 回應 `400 Validation`，`errors` 指出對應欄位

#### Scenario: SME-QUERY-004 明細
- **WHEN** `Admin` 分別查詢存在與不存在的座位圖
- **THEN** 前者回傳版本、是否已有活動使用與全部座位，沒有排的座位其排為 null；後者回 `404`

#### Scenario: SME-QUERY-005 查詢次數固定
- **WHEN** 分別在有 1 張與 3 張座位圖（不同場館）時查詢清單
- **THEN** 兩次的資料庫查詢次數相同

### Requirement: 沒有活動使用的座位圖可整張修改
系統 SHALL 提供 `PUT /api/admin/seatmaps/{seatMapId}/seats`，僅限角色為 `Admin` 的使用者呼叫，以請求的完整座位清單取代座位圖內容，成功時回 `204`。請求 SHALL 帶查詢明細時取得的版本。座位內容的驗證規則與建立座位圖相同：1 至 50,000 席、不含 null 元素、欄位長度、空白與空字元規則；不符時回 `400 Validation`。分區代碼與座位編號的組合重複時回 `409 Conflict`。

分區代碼與座位編號都相同的座位 SHALL 保留原 Id，只更新排；其餘原有座位移除，新的組合建立為新座位。

座位圖不存在時回 `404`；已有活動使用時回 `409`，說明只能補上空白的排，或另建新座位圖。被拒絕時 MUST NOT 改變任何座位與版本。

#### Scenario: SME-REPLACE-001 修改、新增與刪除
- **WHEN** 沒有活動使用的座位圖有 A-1、A-2、A-3（皆無排），`Admin` 送出 A-1（排 1）、B-2（排 2）、A-4
- **THEN** 回應 `204`；座位圖恰有 A-1（排 1）、B-2（排 2）、A-4（無排）三席，A-1 的 Id 不變，版本加 1

#### Scenario: SME-REPLACE-002 清除既有的排
- **WHEN** 沒有活動使用的座位圖有 A-1（排 1），`Admin` 送出不帶排的 A-1
- **THEN** 回應 `204`，A-1 的排為 null

#### Scenario: SME-REPLACE-003 已有活動使用
- **WHEN** 座位圖已有活動使用，`Admin` 以相同版本送出任何座位清單
- **THEN** 回應 `409`，座位與版本不變

#### Scenario: SME-REPLACE-004 內容不符規則
- **WHEN** `Admin` 分別送出空清單、50,001 席、含 null 元素、分區代碼空白、座位編號 51 字、排 11 字、含空字元的內容、缺少版本
- **THEN** 皆回 `400`，`title` 為 `Validation`，座位與版本不變

#### Scenario: SME-REPLACE-005 座位重複
- **WHEN** `Admin` 送出兩個 A-1
- **THEN** 回應 `409`，座位與版本不變

#### Scenario: SME-REPLACE-006 上限席數
- **WHEN** 沒有活動使用的座位圖有 50,000 席，`Admin` 以 50,000 個不同組合取代
- **THEN** 回應 `204`，座位圖恰有新的 50,000 席

#### Scenario: SME-REPLACE-007 修改後建立活動
- **WHEN** `Admin` 修改座位圖後，主辦方以該座位圖建立活動
- **THEN** 活動的座位與修改後的座位圖一致

### Requirement: 可替沒有排的座位補上排
系統 SHALL 提供 `PATCH /api/admin/seatmaps/{seatMapId}/rows`，僅限角色為 `Admin` 的使用者呼叫，不論座位圖是否已有活動使用皆可使用，成功時回 `204`。請求 SHALL 帶版本與 1 至 50,000 筆「座位 Id 與排」；排 SHALL 為 1 至 10 字、不可只有空白、不含空字元；同一座位 MUST NOT 出現兩次；不符時回 `400 Validation`。

座位圖不存在，或任一座位不屬於該座位圖時回 `404`；任一座位已有排時回 `409`；兩種情況同時存在時回 `404`。整批 SHALL 全部成功或全部不變，MUST NOT 改變分區代碼、座位編號、座位 Id 或其他座位。

已建立的活動不需同步：活動座位查詢 SHALL 直接回傳補上的排。訂單明細不含排，其分區代碼與座位編號 MUST NOT 因補排改變。

#### Scenario: SME-ROW-001 已有活動使用時補上排
- **WHEN** 座位圖已有活動與已售出的訂單，A-1、A-2 沒有排，`Admin` 將兩席的排設為 1
- **THEN** 回應 `204`，版本加 1；活動座位查詢的這些座位皆顯示排 1；座位狀態不變，該訂單明細的分區代碼、座位編號與票券不變

#### Scenario: SME-ROW-002 其中一席已有排
- **WHEN** A-1 沒有排、A-2 的排為 2，`Admin` 同時補 A-1 與 A-2
- **THEN** 回應 `409`；A-1 仍沒有排，A-2 的排仍為 2，版本不變

#### Scenario: SME-ROW-003 座位不屬於該座位圖
- **WHEN** 請求同時包含該座位圖的座位與另一張座位圖的座位
- **THEN** 回應 `404`，兩張座位圖皆不變

#### Scenario: SME-ROW-004 內容不符規則
- **WHEN** `Admin` 分別送出空清單、含 null 元素、排為 null、空字串、只有空白、11 字或含空字元、同一座位兩次、缺少版本
- **THEN** 皆回 `400`，`title` 為 `Validation`，座位不變

#### Scenario: SME-ROW-005 沒有活動使用時也可補上排
- **WHEN** 座位圖沒有活動使用，`Admin` 替沒有排的座位補上排
- **THEN** 回應 `204`，排已儲存

### Requirement: 座位圖編輯不得覆蓋他人的修改或與建立活動交錯
每次成功編輯 SHALL 將座位圖版本加 1。請求的版本與目前版本不同時 SHALL 回 `409`，說明座位圖已被修改、請重新載入。檢查順序 SHALL 為：內容驗證、座位圖存在、版本、是否已有活動使用、座位層級的檢查。

編輯與建立活動同時進行時，結果 SHALL 等同兩者先後執行：建立活動先完成時，整張修改回 `409`；編輯先完成時，建立活動依 `event-management` 能力處理。任何順序下，活動的座位 MUST 與其座位圖的座位一一對應。

成功編輯 SHALL 記錄座位圖 Id、操作者 Id、操作種類與座位數（整張修改為送出的座位總數，補排為補上排的座位數）。

#### Scenario: SME-CONCURRENCY-001 版本已過期
- **WHEN** 管理員甲、乙載入同一版本，甲儲存成功後乙分別以原版本送出整張修改與補排
- **THEN** 乙的兩個請求皆回 `409`，座位圖維持甲的內容

#### Scenario: SME-CONCURRENCY-005 座位圖不存在
- **WHEN** `Admin` 對不存在的座位圖分別送出內容有效的整張修改與補排
- **THEN** 兩者皆回 `404`

#### Scenario: SME-CONCURRENCY-002 同時編輯
- **WHEN** 兩個整張修改的請求以相同版本同時送出
- **THEN** 恰有一個回 `204`、另一個回 `409`，座位圖為成功者的內容

#### Scenario: SME-CONCURRENCY-003 建立活動進行中
- **WHEN** 建立活動的交易已鎖定座位圖但尚未提交，`Admin` 送出整張修改，之後建立活動提交
- **THEN** 整張修改等待後回 `409`，活動的座位與座位圖一致

#### Scenario: SME-CONCURRENCY-004 操作留下日誌
- **WHEN** `Admin` 成功完成一次整張修改與一次補排
- **THEN** 兩次操作各有一筆含座位圖 Id、操作者 Id、操作種類與座位數的日誌

### Requirement: 只有平台管理員可編輯座位圖
座位圖的查詢與編輯端點（`/api/admin/seatmaps` 之下）MUST 拒絕角色非 `Admin` 的使用者，包含已切換至 Approved Organizer 者。

#### Scenario: SME-AUTHZ-001 權限
- **WHEN** 未登入者、一般會員、已切換至 Approved Organizer 但角色非 `Admin` 的使用者分別呼叫四個端點
- **THEN** 未登入者皆回 `401`，其餘皆回 `403`，座位圖不變
