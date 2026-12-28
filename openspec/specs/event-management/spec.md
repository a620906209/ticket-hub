# event-management Specification

## Purpose
TBD - created by archiving change ticketing-event-management. Update Purpose after archive.

## Requirements

### Requirement: 後台管理 API 需要已切換至一個 Approved Organizer
系統 SHALL 要求呼叫後台管理端點者持有效 JWT，且該 JWT 帶有格式合法（可解析為非 `Guid.Empty` 的 `Guid`，見 `organizer-management` 能力「`RequireOrganizerContext` Authorization Policy MUST 驗證 claim 格式並 fail-closed」需求）的 `OrganizerId` claim（即已透過 `organizer-management` 能力的切換操作情境端點，切換至一個自己所屬且狀態為 `Approved` 的 Organizer）；未提供有效 Token 或 Token 未帶合法 `OrganizerId` claim MUST 被拒絕。單純持有 `MemberRole.Admin` 角色、但尚未切換至任何 Organizer 的請求，MUST 被視同未帶 `OrganizerId` claim，同樣被拒絕。

本 Requirement 涵蓋的「後台管理端點」，本次交付範圍內明確為以下 8 個既有端點（不含 `AdminEventsController` 上屬於其他能力的端點：銷售報表查詢屬 `sales-report` 能力、熱門搶購模式開關屬 `purchase-queue` 能力；兩者的授權規則、Scenario 與測試皆由各自能力定義，不屬於本 Requirement 與 `EVT-AUTHZ-001`～`EVT-AUTHZ-005` 的涵蓋範圍）：
1. 建立 Venue（`AdminVenuesController`）
2. 建立 SeatMap（`AdminVenuesController`）
3. 查詢場地列表（`AdminVenuesController`）
4. 查詢場地明細（`AdminVenuesController`）
5. 查詢座位圖明細（`AdminVenuesController`）
6. 建立 Event（`AdminEventsController`）
7. 建立 TicketType（`AdminEventsController`）
8. 後台專用活動列表查詢（`AdminEventsController`）

此 Policy（`RequireOrganizerContext`）驗證 claim 格式合法後即判定通過，不對每次請求即時查詢該 Organizer 目前的資料庫狀態，因此某個 Organizer 被停權後，其成員手上停權前已核發、尚未過期的 Access Token，在自然到期前仍可能通過本 Policy（見 `EVT-AUTHZ-004`；這是與既有 Role 變更延遲曝險同等級的既知取捨，非缺陷，詳見 design.md Decision 4）。

#### Scenario: EVT-AUTHZ-001 已切換至 Approved Organizer 的成員成功呼叫管理端點
- **WHEN** 持有效 JWT 且帶有 `OrganizerId` claim 的使用者呼叫任一後台管理端點
- **THEN** 系統受理該請求並依端點邏輯處理

#### Scenario: EVT-AUTHZ-002 已登入但尚未切換 Organizer 的使用者呼叫管理端點
- **WHEN** 持有效 JWT、但 Token 未帶 `OrganizerId` claim 的使用者（含單純角色為 `Admin` 但尚未切換 Organizer 者）呼叫任一後台管理端點
- **THEN** 系統回傳 403 拒絕存取，不執行任何變更

#### Scenario: EVT-AUTHZ-003 未帶 Token 呼叫管理端點
- **WHEN** 未提供 Authorization Header 或 Token 無效，呼叫任一後台管理端點
- **THEN** 系統回傳 401 未授權，不執行任何變更

#### Scenario: EVT-AUTHZ-004 停權前已核發、尚未過期的 Access Token 於過期前仍可通過既有請求（已知延遲視窗，非缺陷）
- **WHEN** 某 Member 持有一組停權前核發、尚未過期的 Access Token（帶有該 Organizer 的 `OrganizerId` claim），該 Organizer 隨後被停權（見 `organizer-management` 能力），該 Member 在 Access Token 過期前，於未重新換發、未重新切換的情況下呼叫本能力任一後台管理端點
- **THEN** 系統 SHALL 依既有 `RequireOrganizerContext` Policy 的既定行為受理該請求（不因為 Organizer 已被停權而在這個時間點被攔截）；該延遲曝險上限為 `AccessTokenExpirationMinutes`，一旦該 Access Token 過期或呼叫端嘗試換發／切換，MUST 依 `organizer-management` 能力的停權／換發規則被拒絕——**這條「一旦換發或切換即被拒絕」的負向路徑，由 `organizer-management` 能力自己的 Requirement 與測試完整負責，不在本能力範圍內重複驗證**：換發後 claim 被清空見該能力 `ORG-REFRESH-003` Scenario（對應測試 `organizer-management` tasks.md 7.24）；重新呼叫切換被拒絕見該能力 `ORG-SUSPEND-001` Scenario（對應測試 `organizer-management` tasks.md 7.11）；「過期後」本身則見本 spec `EVT-AUTHZ-005`。本 Scenario／`EVT-AUTHZ-004` 只負責驗證「過期前、未換發、未切換」這個延遲視窗內仍可通過的那一半行為，三條 Scenario（本篇 + `ORG-REFRESH-003`／`ORG-SUSPEND-001` + `EVT-AUTHZ-005`）合起來才是完整的正負向覆蓋

#### Scenario: EVT-AUTHZ-005 Access Token 過期後無法呼叫本能力後台管理端點
- **WHEN** 使用者持一組已過期的 Access Token（不論其是否曾帶有 `OrganizerId` claim）呼叫本能力任一後台管理端點
- **THEN** 系統 MUST 回傳 401 未授權，不執行該端點的查詢或寫入邏輯——此為既有 JWT Bearer 驗證的既定行為（見 `authentication` 能力「未攜帶或攜帶無效 Access Token」Scenario），本次是第一次針對本能力自己的端點明確驗證這條路徑，呼應 `EVT-AUTHZ-004` 對「過期後」的保證

### Requirement: 透過管理 API 建立場地與座位圖
系統 SHALL 提供已切換至一個 Approved Organizer 的使用者建立 `Venue` 與其下 `SeatMap`（含座位樣板 `Seat`）的端點，座位樣板的唯一性規則遵循既有 `event-catalog` 能力的規範。建立 `SeatMap` 前 MUST 先確認所屬 `Venue` 存在，不存在時 MUST 拒絕並回報找不到場地。`Venue`／`SeatMap` 為平台共用資源，不歸屬特定 Organizer，任何已切換至一個 Approved Organizer 的使用者皆可建立與查詢，不因所屬 Organizer 不同而受限。單一建立座位圖請求的座位數 MUST 不超過 50,000 席；超過時 MUST 回報驗證錯誤（400），只回報座位數超過上限，不逐筆驗證座位內容，也不查詢場地、不檢查座位重複、不建立任何座位。座位數恰為 50,000 席時不因座位數被拒。`Seats` 含 null 元素時 MUST 回傳 400，`detail` MUST 包含 `Seats must not contain null items.`，不得回傳 500，不建立任何座位。每個座位 MAY 以 `rowLabel` 提供所在的排；未提供或為 null 表示沒有排，提供時 MUST 為最長 10 字且不可只有空白，不符合時 MUST 回傳 400，不建立座位圖與任何座位。

#### Scenario: EVT-VENUE-001 建立場地與座位圖成功
- **WHEN** 已切換至一個 Approved Organizer 的使用者提供場地資訊與座位圖內容（含不重複的分區代碼與座位編號組合）建立
- **THEN** 系統成功建立，回傳可用於後續查詢的識別碼

#### Scenario: EVT-VENUE-002 座位圖內座位樣板重複
- **WHEN** 已切換至一個 Approved Organizer 的使用者建立座位圖時，其中兩個座位的分區代碼與座位編號組合相同
- **THEN** 系統 MUST 拒絕建立並回報座位重複錯誤，不建立任何座位

#### Scenario: EVT-VENUE-003 建立座位圖時場地不存在
- **WHEN** 已切換至一個 Approved Organizer 的使用者對不存在的 `Venue` 建立座位圖
- **THEN** 系統 MUST 拒絕建立並回報找不到場地，不建立任何座位

#### Scenario: EVT-VENUE-004 座位數超過上限
- **WHEN** 已切換至一個 Approved Organizer 的使用者對存在的場地建立含 50,001 席座位的座位圖（其中含重複座位與空白分區代碼）
- **THEN** 系統回傳 400 驗證錯誤，錯誤只有座位數超過上限一項（不含逐筆座位或重複座位的錯誤），不建立座位圖與任何座位

#### Scenario: EVT-VENUE-005 座位數恰為上限
- **WHEN** 建立座位圖請求含恰好 50,000 席欄位合法、不重複的座位
- **THEN** 驗證通過，不因座位數被拒

#### Scenario: EVT-VENUE-006 座位含 null 元素
- **WHEN** 已切換至一個 Approved Organizer 的使用者對存在的場地建立座位圖，`Seats` 含 null 元素（例如 `{"seats":[null]}`，或一筆合法座位加一個 null）
- **THEN** 系統回傳 400，`detail` 包含 `Seats must not contain null items.`，不回傳 500，不建立座位圖與任何座位

#### Scenario: EVT-VENUE-007 建立帶排的座位圖
- **WHEN** 已切換至一個 Approved Organizer 的使用者建立座位圖，A 區 1 號的 `rowLabel` 為 `1`，A 區 2 號的 `rowLabel` 為 null，A 區 3 號未提供 `rowLabel`
- **THEN** 系統成功建立；查詢該座位圖明細時，1 號的排為 `1`，2 號與 3 號的排為 null

#### Scenario: EVT-VENUE-008 排的內容不合法
- **WHEN** 已切換至一個 Approved Organizer 的使用者建立座位圖，某個座位的 `rowLabel` 為空字串、只有空白，或 11 個字
- **THEN** 系統回傳 400，不建立座位圖與任何座位；`rowLabel` 恰為 10 個字時可以建立

#### Scenario: EVT-VENUE-009 上限席數且每個欄位都達長度上限
- **WHEN** 已切換至一個 Approved Organizer 的使用者建立 50,000 席的座位圖，每席的分區代碼與座位編號各 50 個 ASCII 字元、排 10 個 ASCII 字元
- **THEN** 請求本文不超過建立座位圖端點的本文上限，不因本文大小或座位數被拒

### Requirement: 透過管理 API 查詢場地與座位圖
系統 SHALL 提供查詢場地（`Venue`）列表、單一場地明細（含其下座位圖摘要）、單一座位圖明細（含完整座位清單）的端點，沿用既有「後台管理 API 需要已切換至一個 Approved Organizer」的權限規則。場地列表 SHALL 依場地名稱排序，名稱相同時 SHALL 依場地 Id 排序，確保重複查詢時順序完全穩定（場地名稱目前沒有唯一性約束，只依名稱排序不足以保證順序）。場地列表的每筆場地 SHALL 包含活動數與座位總數：活動數只計目前 Organizer 在該場地的全部活動（不論活動是否已結束），MUST NOT 計入其他 Organizer 的活動；座位總數為該場地全部座位圖的座位數合計；沒有活動或座位時 SHALL 為 0。場地明細回傳的座位圖摘要、座位圖明細回傳的座位清單皆不保證順序，呼叫端不得依賴其回傳順序。場地明細回傳的座位圖摘要 SHALL 僅含座位圖 Id 與座位總數，不含每個座位的明細；場地下有多張座位圖時，每張座位圖摘要的座位總數 MUST 各自對應該座位圖實際的座位數。座位圖明細 SHALL 回傳該座位圖下每個座位的分區代碼、座位編號與排（沒有排時為 null）；座位圖目前沒有任何座位時（`Seats` 為空集合）MUST 視為成功，回傳空的座位清單，不得視同找不到。查詢不存在的場地或座位圖 MUST 回報找不到，不得回傳空物件或造成例外。查詢座位圖明細時，若指定的座位圖存在但不屬於指定的場地，MUST 視同找不到，不得回傳該座位圖的資料。

#### Scenario: EVT-VENUE-QUERY-001 查詢場地列表
- **WHEN** 已切換至一個 Approved Organizer 的使用者呼叫場地列表查詢端點
- **THEN** 系統回傳目前所有場地的基本資訊、活動數與座位總數，依名稱排序

#### Scenario: EVT-VENUE-QUERY-002 場地列表中有多個同名場地
- **WHEN** 已切換至一個 Approved Organizer 的使用者呼叫場地列表查詢端點，資料庫中有兩個以上名稱相同的場地
- **THEN** 系統 SHALL 依場地 Id 排序這些同名場地，確保重複查詢時順序完全一致，不因資料庫查詢的不確定順序而變動

#### Scenario: EVT-VENUE-QUERY-003 查詢場地明細
- **WHEN** 已切換至一個 Approved Organizer 的使用者對存在的場地呼叫場地明細查詢端點
- **THEN** 系統回傳該場地的基本資訊，以及其下每張座位圖的 Id 與座位總數

#### Scenario: EVT-VENUE-QUERY-004 場地下有多張座位圖
- **WHEN** 已切換至一個 Approved Organizer 的使用者對底下有多張座位圖、且各自座位數不同的場地呼叫場地明細查詢端點
- **THEN** 系統回傳的座位圖摘要清單中，每張座位圖的座位總數 MUST 各自對應其實際座位數，不得混淆或加總錯誤

#### Scenario: EVT-VENUE-QUERY-005 場地明細中某張座位圖目前沒有任何座位
- **WHEN** 已切換至一個 Approved Organizer 的使用者對底下有一張座位圖、但該座位圖目前沒有任何座位的場地呼叫場地明細查詢端點
- **THEN** 系統回傳的座位圖摘要中，該座位圖的座位總數 MUST 為 0，不得省略該筆座位圖或視同找不到

#### Scenario: EVT-VENUE-QUERY-006 查詢不存在的場地明細
- **WHEN** 已切換至一個 Approved Organizer 的使用者對不存在的場地 Id 呼叫場地明細查詢端點
- **THEN** 系統 MUST 回報找不到場地

#### Scenario: EVT-VENUE-QUERY-007 查詢座位圖明細
- **WHEN** 已切換至一個 Approved Organizer 的使用者對存在且屬於指定場地的座位圖呼叫座位圖明細查詢端點
- **THEN** 系統回傳該座位圖下每個座位的分區代碼、座位編號與排，沒有排的座位其 `rowLabel` 為 null

#### Scenario: EVT-VENUE-QUERY-008 查詢不屬於指定場地的座位圖明細
- **WHEN** 已切換至一個 Approved Organizer 的使用者呼叫座位圖明細查詢端點，指定的座位圖存在但實際屬於另一個場地
- **THEN** 系統 MUST 回報找不到，不回傳該座位圖的資料

#### Scenario: EVT-VENUE-QUERY-009 座位圖目前沒有任何座位
- **WHEN** 已切換至一個 Approved Organizer 的使用者對存在、但目前沒有任何座位的座位圖呼叫座位圖明細查詢端點
- **THEN** 系統 MUST 回傳成功，座位清單為空陣列，不得視同找不到

#### Scenario: EVT-VENUE-QUERY-010 活動數只計目前 Organizer
- **WHEN** 某場地有 Organizer A 的 2 筆活動（其中 1 筆已結束）與 Organizer B 的 3 筆活動，已切換至 Organizer A 的使用者查詢場地列表
- **THEN** 該場地的活動數為 2

#### Scenario: EVT-VENUE-QUERY-011 座位總數合計多張座位圖
- **WHEN** 某場地有座位數為 100 與 50 的兩張座位圖，且有 2 筆活動，使用者查詢場地列表
- **THEN** 該場地的座位總數為 150，不因活動數或座位圖數而重複計算

#### Scenario: EVT-VENUE-QUERY-012 沒有活動與座位圖的場地
- **WHEN** 某場地沒有任何活動與座位圖，使用者查詢場地列表
- **THEN** 該場地仍在列表中，活動數與座位總數皆為 0

### Requirement: 透過管理 API 建立活動與票種
系統 SHALL 提供已切換至一個 Approved Organizer 的使用者建立 `Event`（指定場地與座位圖）與 `TicketType`（指定分區代碼與票價，並指定是否綁座位 `RequiresSeat`）的端點，建立規則遵循既有 `event-catalog` 能力的規範（包含活動建立時自動產生對應 `EventSeat` 等）。建立前 MUST 先確認引用的場地／座位圖／活動存在，不存在時 MUST 拒絕並回報找不到對應資源。建立活動時，若指定的座位圖存在但不屬於指定的場地，MUST 視同找不到座位圖，拒絕建立（不得建立場地與座位圖不對應的活動）。建立活動的過程中座位圖被平台管理員修改時（見 `seat-map-editing` 能力），MUST 回傳 `409 Conflict`，說明座位圖剛被修改、請重新確認後再建立，不建立活動與任何 `EventSeat`。建立活動成功時，系統 SHALL 記錄呼叫端當下的登入身份（建立者）、當下時間（建立時間），以及呼叫端 Access Token 中的 `OrganizerId`（該活動所屬的主辦方）；建立者、建立時間、`OrganizerId` 三者皆由後端依 JWT 解析取得，不接受前端在建立活動的請求內容中指定或覆寫。建立票種時，該票種歸屬的 Organizer MUST 與其所屬 Event 的 `OrganizerId` 一致（票種透過 Event 間接歸戶，不需另外指定）；系統 SHALL 在確認活動存在後，額外核對該活動的 `OrganizerId` 是否等於呼叫端 Access Token 中的 `OrganizerId`，不一致時 MUST 視同活動不存在（找不到），不得回傳 403、不得建立任何票種——避免已核准的 Organizer 成員透過猜測或枚舉活動 Id，對其他 Organizer 名下的既有活動新增票種。

建立票種時，驗證規則依 `RequiresSeat` 分流：
- `RequiresSeat = true`（綁座位）：`ZoneCode` MUST 存在於該活動座位圖的分區中，不接受 `AvailableQuantity`
- `RequiresSeat = false`（純計數）：`ZoneCode` 僅作為票種顯示名稱，MUST NOT 驗證是否存在於座位圖分區中；`AvailableQuantity` MUST 為必填且為正整數

建立活動時，`StartAtUtc` 經請求反序列化後的 `DateTime.Kind` MUST 為 `Utc`，不論是否提供販售時間欄位。本系統的請求反序列化只對結尾為 `Z` 的時間字串給 `Utc`；不帶時區的字串（`Unspecified`）與帶任何偏移的字串（`Local`，包含 `+08:00`、`+00:00`）皆不符合。下列 Scenario 以這些字串作為規範性範例，執行環境的反序列化行為若改變，對應測試 MUST 失敗。`StartAtUtc` MUST NOT 為 `9999-12-31T23:59:59.9999999Z`（`DateTime.MaxValue`），理由：資料庫驅動把此值存成 `infinity`，讀回時不再是 UTC，前端會把不帶 `Z` 的時間當成本地時間解讀。違反任一規則時系統 MUST 回傳 400，錯誤說明（ProblemDetails 的 `detail`）MUST 包含對應規則的訊息：非 UTC 為 `StartAtUtc must be a UTC time (with 'Z' designator).`，最大值為 `StartAtUtc must not be the maximum date.`；MUST NOT 回傳 500，且不建立活動與任何 `EventSeat`。本規則生效前已建立、`StartAtUtc` 為一般 UTC 時間的活動，MUST 仍可正常查詢。

請求未提供 `RequiresSeat` 時，系統 MUST 視為 `true`（綁座位），維持本次變更前既有客戶端（未帶此欄位）的既有建立票種行為不受影響。

#### Scenario: EVT-CREATE-001 建立活動成功並自動產生座位庫存
- **WHEN** 已切換至 Approved Organizer 的使用者提供標題、開始時間、場地、座位圖建立活動
- **THEN** 系統成功建立活動，並依座位圖為每個座位樣板建立對應的 `EventSeat`（狀態皆為 Available）

#### Scenario: EVT-CREATE-002 建立活動成功記錄建立者、建立時間與所屬 Organizer
- **WHEN** 已切換至 Approved Organizer 的使用者成功建立活動
- **THEN** 系統記錄的建立者 MUST 是該次請求實際使用的登入身份，建立時間 MUST 是系統當下時間，`OrganizerId` MUST 是該次請求 Access Token 中的 `OrganizerId`，皆不得為空

#### Scenario: EVT-CREATE-003 建立活動缺少必要欄位
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動時未提供標題或開始時間
- **THEN** 系統 MUST 拒絕建立並回報錯誤

#### Scenario: EVT-CREATE-004 建立活動時場地或座位圖不存在
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動時指定不存在的場地或座位圖
- **THEN** 系統 MUST 拒絕建立並回報找不到對應資源，不建立活動也不產生 EventSeat

#### Scenario: EVT-CREATE-005 建立活動時場地與座位圖不對應
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動時指定的場地與座位圖都存在，但座位圖實際屬於另一個場地
- **THEN** 系統 MUST 拒絕建立並回報找不到對應資源，不建立活動也不產生 EventSeat

#### Scenario: EVT-TICKET-001 建立票種時票價無效
- **WHEN** 已切換至 Approved Organizer 的使用者為活動建立票種並指定票價為 0 或負數
- **THEN** 系統 MUST 拒絕建立並回報票價無效錯誤

#### Scenario: EVT-TICKET-002 建立綁座位票種時對應不存在的分區
- **WHEN** 已切換至 Approved Organizer 的使用者建立 `RequiresSeat = true` 的票種，指定的分區代碼不存在於該活動的座位圖中
- **THEN** 系統 MUST 拒絕建立並回報分區不存在錯誤

#### Scenario: EVT-TICKET-003 建立票種時活動不存在
- **WHEN** 已切換至 Approved Organizer 的使用者對不存在的活動建立票種
- **THEN** 系統 MUST 拒絕建立並回報找不到活動

#### Scenario: EVT-TICKET-004 建立票種時活動屬於其他 Organizer
- **WHEN** 已切換至 Organizer A 的使用者對存在、但 `OrganizerId` 屬於 Organizer B 的活動建立票種
- **THEN** 系統 MUST 拒絕建立並回報與「活動不存在」相同的找不到錯誤，不得回傳 403，不得建立任何票種

#### Scenario: EVT-TICKET-005 建立純計數票種成功
- **WHEN** 已切換至 Approved Organizer 的使用者建立 `RequiresSeat = false` 的票種，指定顯示名稱、票價與正整數的可售總量 `AvailableQuantity`
- **THEN** 系統成功建立票種，不驗證顯示名稱是否對應座位圖分區，票種初始可售數量為指定的 `AvailableQuantity`

#### Scenario: EVT-TICKET-006 建立純計數票種時未提供可售總量
- **WHEN** 已切換至 Approved Organizer 的使用者建立 `RequiresSeat = false` 的票種但未提供 `AvailableQuantity`，或提供 0 或負數
- **THEN** 系統 MUST 拒絕建立並回報可售總量無效錯誤

#### Scenario: EVT-TICKET-007 建立綁座位票種時提供可售總量
- **WHEN** 已切換至 Approved Organizer 的使用者建立 `RequiresSeat = true` 的票種，卻同時提供 `AvailableQuantity`
- **THEN** 系統 MUST 拒絕建立並回報驗證錯誤，綁座位票種的庫存數量須由座位圖決定，不接受額外指定總量

#### Scenario: EVT-TICKET-008 建立票種時未提供 RequiresSeat（既有客戶端相容）
- **WHEN** 已切換至 Approved Organizer 的使用者呼叫建立票種端點，請求內容比照本次變更前的既有格式，未包含 `RequiresSeat` 欄位
- **THEN** 系統 MUST 視為 `RequiresSeat = true`（綁座位），依既有的分區存在性規則驗證，行為與本次變更前完全一致

#### Scenario: EVT-CREATE-006 開始時間不帶時區被拒
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`StartAtUtc` 為不帶時區的時間字串（例如 `2026-12-01T10:00:00`，反序列化後 Kind 為 `Unspecified`），其餘欄位合法；分別測試不提供販售時間欄位，以及提供帶 `Z` 的合法 `SalesStartAtUtc`／`SalesEndAtUtc` 兩種情況
- **THEN** 系統回傳 400，錯誤說明包含 `StartAtUtc must be a UTC time (with 'Z' designator).`，不建立活動與任何 `EventSeat`；之後匿名查詢活動列表仍成功

#### Scenario: EVT-CREATE-007 開始時間帶偏移被拒
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`StartAtUtc` 為帶偏移的時間字串，分別測試 `2026-12-01T10:00:00+08:00` 與 `2026-12-01T10:00:00+00:00`（後者時間值等同 UTC，但反序列化後 Kind 為 `Local`），其餘欄位合法
- **THEN** 系統回傳 400，錯誤說明包含 `StartAtUtc must be a UTC time (with 'Z' designator).`，不建立活動與任何 `EventSeat`

#### Scenario: EVT-CREATE-008 開始時間為最大日期被拒
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`StartAtUtc` 為 `9999-12-31T23:59:59.9999999Z`，其餘欄位合法
- **THEN** 系統回傳 400，錯誤說明包含 `StartAtUtc must not be the maximum date.`，不建立活動與任何 `EventSeat`；之後匿名查詢活動列表仍成功

#### Scenario: EVT-CREATE-009 已儲存的一般 UTC 活動在守衛生效後仍可讀取
- **WHEN** 資料庫中已儲存一筆 `StartAtUtc` 為一般 UTC 時間的活動（不論在本規則生效前或後寫入，讀取路徑相同：由資料庫讀回後經 `Event` 建構子具現化），匿名查詢活動列表、匿名查詢該活動座位（`GET /api/events/{id}/seats`，會讀取該活動），以及已切換至該活動所屬 Organizer 的使用者查詢後台活動列表
- **THEN** 三者皆成功；兩個列表回傳的 `StartAtUtc` 與建立時一致且帶 `Z`

#### Scenario: EVT-CREATE-010 建立活動時座位圖被同時修改
- **WHEN** 建立活動已讀取座位圖、尚未寫入時，平台管理員對該座位圖的編輯先完成
- **THEN** 系統回傳 409，不建立活動與任何 `EventSeat`；重新送出後成功，活動的座位與修改後的座位圖一致

### Requirement: 透過管理 API 查詢活動列表時取得建立者與售票狀況統計
系統 SHALL 提供一個獨立於既有公開活動列表查詢端點（`event-catalog` 能力既有的公開端點，供買家瀏覽用）的後台專用活動列表查詢端點，沿用既有「後台管理 API 需要已切換至一個 Approved Organizer」的權限規則。這個端點 SHALL 只回傳呼叫端目前切換所在 Organizer 名下的活動，不回傳其他 Organizer 的活動，且 SHALL 採用 `list-pagination` 能力定義的分頁請求參數、驗證與回應結構（`{ items, page, pageSize, totalCount }`）；`totalCount` 只計入呼叫端目前 Organizer 名下的活動。活動 SHALL 依建立時間由新到舊排序、建立時間為 null 者排在最後、建立時間相同或同為 null 時依活動 Id 升冪。每筆活動 SHALL 附帶：建立者（Member 的 MemberId 與可辨識的顯示名稱，查無對應會員或活動未記錄建立者時顯示名稱為 null）、建立時間（未記錄時為 null）、座位依 Available／Held／Sold 分類的數量統計。統計與建立者資料 SHALL 只針對被回傳的該頁活動計算，其查詢次數 MUST NOT 隨活動總數或頁內活動數成長。統計 SHALL 反映查詢當下的即時狀態（依既有座位狀態計算邏輯，Held 若已過期 MUST 視為 Available，不得沿用過期前的分類）。查詢活動列表不需要另外呼叫其他端點才能取得這份統計。既有公開的活動列表查詢端點 MUST NOT 回傳建立者、建立時間、售票狀況統計或 `OrganizerId` 這幾項——這些是後台專用資訊，不對未登入的公開查詢揭露，且其回應結構與是否分頁不受本 Requirement 影響。

#### Scenario: EVT-LIST-001 查詢活動列表僅回傳目前所屬 Organizer 名下的活動
- **WHEN** 已切換至 Organizer A 的使用者呼叫後台專用的活動列表查詢端點，資料庫中同時存在 Organizer A 與 Organizer B 名下的活動
- **THEN** 系統只回傳 Organizer A 名下的活動，不包含 Organizer B 的活動，`totalCount` 只計 Organizer A 名下的活動筆數

#### Scenario: EVT-LIST-002 查詢活動列表取得建立者與售票狀況統計
- **WHEN** 已切換至一個 Approved Organizer 的使用者呼叫後台專用的活動列表查詢端點
- **THEN** 系統回傳的 `items` 中每筆活動 SHALL 附帶建立者、建立時間，以及 Available／Held／Sold 各自的座位數量

#### Scenario: EVT-LIST-003 活動座位有已過期的持有中狀態
- **WHEN** 活動的某些座位曾被持有（Held）但持有期限已過、尚未被查詢清理程序處理
- **THEN** 統計 MUST 把這些座位算入 Available，不得算入 Held

#### Scenario: EVT-LIST-004 活動沒有任何座位
- **WHEN** 已切換至一個 Approved Organizer 的使用者查詢一筆理論上不應存在但座位數為零的活動（例如資料異常）
- **THEN** 系統 MUST 回傳三個統計數字皆為 0，不得因此拒絕整筆查詢或造成例外

#### Scenario: EVT-LIST-005 既有公開活動列表查詢端點不回傳後台專用欄位
- **WHEN** 任何呼叫端（不論是否登入）呼叫既有的公開活動列表查詢端點
- **THEN** 回傳內容 MUST NOT 包含建立者、建立時間、售票狀況統計或 `OrganizerId`

#### Scenario: EVT-LIST-006 活動列表分頁回應結構
- **WHEN** Organizer A 名下共有 45 筆活動，使用者以 `page=2`、`pageSize=20` 呼叫後台專用的活動列表查詢端點
- **THEN** 回應的 `items` 為排序後第 21–40 筆、`page` 為 2、`pageSize` 為 20、`totalCount` 為 45；未帶分頁參數時 `page` 為 1、`pageSize` 為 20

#### Scenario: EVT-LIST-007 分頁參數越界或非整數
- **WHEN** 使用者帶 `pageSize=101`、`page=0`、`page=10001` 或 `page=abc` 呼叫後台專用的活動列表查詢端點
- **THEN** 系統回應 400 `Validation`，`errors` 含對應的 `page` 或 `pageSize` 欄位，不回傳任何活動

#### Scenario: EVT-LIST-008 排序確定且 null 建立時間排最後
- **WHEN** Organizer A 名下有建立時間不同的活動、建立時間相同的活動，以及建立時間為 null 的舊活動，使用者以相同 `pageSize` 由第 1 頁讀到最後一頁
- **THEN** 活動依建立時間新到舊排列，建立時間相同者依活動 Id 升冪，建立時間為 null 者排在所有有建立時間的活動之後；所有頁的 `items` 合併後每筆活動恰好出現一次

#### Scenario: EVT-LIST-009 統計與建立者只針對當頁計算
- **WHEN** Organizer A 名下有超過一頁的活動，使用者請求其中一頁
- **THEN** 該頁每筆活動的座位統計與建立者顯示名稱正確，且相關資料查詢次數與 Organizer A 名下活動總數、頁內活動數無關

### Requirement: 既有資料遷移時 SHALL 回填 Organizer 歸屬，加上完整性約束前 MUST 確認無殘留資料
本次為 `Event` 新增 `OrganizerId` 外鍵欄位時，系統 SHALL 透過資料庫遷移對既有資料執行下列回填（依賴 `organizer-management` 變更已存在的 `Organizer`／`OrganizerMember` 資料表），且加上 `NOT NULL` 約束的遷移 MUST 在確認回填完整後才可執行（見 design.md Migration Plan）：
- 以寫死在 migration 內的固定 GUID（而非查詢 `Name` 比對——`organizer-management` 不保證 `Organizer.Name` 全系統唯一）識別並建立一筆「既有資料轉入」用 `Organizer`（`Status = Approved`）
- 為**所有**既有 `MemberRole.Admin` 角色的 Member（不限於曾建立過活動者）各自建立一筆 `OrganizerMember`（`Role = Owner`），掛在該轉入用 Organizer 下
- 所有既有 `Event.OrganizerId` 設為該轉入用 Organizer 的 Id

上述三個步驟 SHALL 皆為冪等操作（資料庫層級的衝突處理，而非應用層「先查詢再寫入」）：轉入用 Organizer 依固定 GUID 衝突即略過插入；`OrganizerMember` 依 `organizer-management` 已建立的 `(OrganizerId, MemberId)` 複合唯一索引衝突即略過插入；`Event` 回填只處理 `OrganizerId IS NULL` 的既有列。回填腳本因故中途失敗後重新完整執行，MUST 能安全地只補完尚未完成的部分，不得因重跑而產生重複的 `Organizer`／`OrganizerMember` 記錄，也不得改寫已回填過的 `Event.OrganizerId`。

在為 `Events.OrganizerId` 加上 `NOT NULL` 約束的後續遷移執行前，該遷移本身 MUST 內建明確、可辨識的檢查，主動查詢確認資料庫中沒有 `OrganizerId IS NULL` 的殘留列；若有殘留列，該遷移 MUST 主動中止失敗（錯誤訊息可辨識為此檢查本身，而非仰賴資料庫對 `NOT NULL` 約束的底層檢查碰巧失敗），且 MUST 不產生部分套用的 schema 變更（約束與外鍵要嘛完全套用，要嘛完全不套用），不得略過此檢查直接套用約束、也不得僅由部署人員手動查詢代替（見 design.md「部署窗口風險」，可能因部署順序疏漏，在回填完成、新版後端尚未上線的窗口期由舊版後端建立不帶 `OrganizerId` 的活動）。

**Rollback 為部署運維程序，非本次自動化測試範圍**：若需回滾本次遷移，還原前 SHALL 先由執行者確認沒有新建立的 Organizer 資料依賴（例如新申請的 Organizer 下已有 Event），必要時先手動處理資料再降版；這是部署當下由人工核對的運維步驟，本次不強制要求對應的自動化測試。

#### Scenario: EVT-MIGRATE-001 遷移執行後所有既有 Admin 皆為轉入用 Organizer 的成員
- **WHEN** 針對已有既有 `MemberRole.Admin` 角色 Member（含從未建立過活動者）的資料庫執行本次遷移的回填邏輯
- **THEN** 每一位既有 Admin 角色 Member 皆各自擁有一筆掛在轉入用 Organizer 下、`Role = Owner` 的 `OrganizerMember` 記錄

#### Scenario: EVT-MIGRATE-002 遷移執行後所有既有 Event 皆歸屬轉入用 Organizer
- **WHEN** 針對已有既有 `Event` 資料的資料庫執行本次遷移的回填邏輯
- **THEN** 所有既有 `Event.OrganizerId` 皆等於轉入用 Organizer 的 Id，不遺漏任何一筆

#### Scenario: EVT-MIGRATE-003 加上 NOT NULL 約束前偵測到殘留 null 列時遷移中止
- **WHEN** 加上 `Events.OrganizerId` 的 `NOT NULL` 約束遷移執行，資料庫中仍存在至少一筆 `OrganizerId IS NULL` 的 `Event`（模擬部署窗口期殘留資料）
- **THEN** 該遷移內建的明確檢查 MUST 主動偵測並中止失敗（錯誤訊息可辨識為此檢查本身），不得略過檢查直接套用約束、也不得靜默忽略殘留列、也不得僅依賴資料庫底層 `NOT NULL` 違反錯誤碰巧失敗；該次遷移的 `NOT NULL` 約束與外鍵 MUST 完全未套用，不產生部分套用的 schema 變更

#### Scenario: EVT-MIGRATE-004 端到端部署驗證：既有 Admin 回填後只需切換一次即可恢復後台操作
- **WHEN** 對一個帶有既有 `MemberRole.Admin` Member 與既有 `Event` 資料、且尚未套用本次遷移的資料庫，依序套用：(1) EVT-MIGRATE-001／002 的回填遷移，(2) EVT-MIGRATE-003 的 `NOT NULL` 約束遷移；接著以該既有 Admin 的身份登入取得 Refresh Token，呼叫 `organizer-management` 能力的切換操作情境端點切換到回填產生的「既有資料轉入」Organizer，再以換發出的 Access Token 呼叫本能力的後台專用活動列表查詢端點查詢該回填 Event
- **THEN** 遷移全程成功，該 Admin SHALL 成功換發帶有轉入用 Organizer `OrganizerId` claim 的 Access Token（不需要任何額外的手動資料處理），並 SHALL 成功以該 Access Token 查詢到該筆回填的既有 Event——驗證 Migration Plan「回填完成後，既有 Admin 只需呼叫一次切換即可恢復操作」這項部署保證，不僅是資料列本身正確，而是整條「回填 → 切換 → 實際操作既有資料」的路徑皆可行

#### Scenario: EVT-MIGRATE-005 回填腳本重跑不產生重複資料
- **WHEN** 對已成功執行過一次回填的資料庫，完整重新執行整支回填腳本（模擬 migration 中途失敗後的人工重跑）
- **THEN** 資料庫中仍只有一筆固定 GUID 的轉入用 `Organizer`；每一位既有 Admin 角色 Member 仍各自只有一筆掛在該 Organizer 下的 `OrganizerMember`，不產生重複記錄；所有既有 `Event.OrganizerId` 維持不變（第一次回填的結果不被覆寫或改動）

### Requirement: 建立活動時可指定是否需實名，建立後不可變更
建立活動的管理 API SHALL 接受可選欄位 `IsRealNameRequired`（是否需實名）。未提供時 MUST 視為 false，既有客戶端（未帶此欄位）的建立行為不受影響。此設定 MUST 隨活動建立一併儲存；系統 MUST NOT 提供任何在活動建立後變更此設定的途徑。本次變更前已存在的活動一律視為不需實名。後台專用的活動列表查詢端點 SHALL 在每筆活動附帶 `IsRealNameRequired`。

#### Scenario: EVT-REALNAME-001 建立需實名的活動
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，指定 `IsRealNameRequired = true`
- **THEN** 系統成功建立活動，該活動的 `IsRealNameRequired` 為 true

#### Scenario: EVT-REALNAME-002 未提供此欄位時視為不需實名
- **WHEN** 已切換至 Approved Organizer 的使用者以本次變更前的既有格式建立活動，請求內容不含 `IsRealNameRequired`
- **THEN** 系統成功建立活動，該活動的 `IsRealNameRequired` 為 false

#### Scenario: EVT-REALNAME-003 後台活動列表顯示是否需實名
- **WHEN** 已切換至 Organizer A 的使用者查詢後台專用的活動列表，Organizer A 名下同時有需實名與不需實名的活動
- **THEN** 每筆活動附帶與建立時一致的 `IsRealNameRequired`

#### Scenario: EVT-REALNAME-004 既有活動遷移後為不需實名
- **WHEN** 套用本次資料庫遷移前已存在的活動，在遷移後被查詢
- **THEN** 該活動的 `IsRealNameRequired` 為 false

### Requirement: 建立活動時可指定販售期間，建立後不可變更
建立活動的管理 API SHALL 接受兩個選填欄位：`SalesStartAtUtc`（開賣時間）與 `SalesEndAtUtc`（停售時間）。兩者隨活動建立一併儲存；系統 MUST NOT 提供任何在活動建立後變更它們的途徑。

- **未提供時的語意**：
  - `SalesStartAtUtc` 未提供（null）代表不設開賣下界，建立後立即可售（仍受停售時間限制）
  - `SalesEndAtUtc` 未提供（null）代表停售時間沿用活動開始時間 `StartAtUtc`
  - 兩者皆未提供時，建立 API 的請求格式、驗證與資料儲存行為和本次變更前相容；但依下方實際販售期間規則，活動自 `StartAtUtc` 起即視為停售，這是本次變更引入的業務行為變更（本次變更前，活動開始後仍可購票）
- **實際販售期間**為左閉右開區間 `[SalesStartAtUtc, SalesEndAtUtc ?? StartAtUtc)`，`SalesStartAtUtc` 為 null 時沒有下界
- **驗證**：違反時 MUST 回 400 驗證錯誤，不建立活動與任何 `EventSeat`
  - `SalesEndAtUtc` 有值時 MUST 不晚於 `StartAtUtc`
  - `SalesStartAtUtc` 有值時 MUST 早於實際停售時間（`SalesEndAtUtc ?? StartAtUtc`）
  - `SalesStartAtUtc` 有值時 MUST 為 UTC 時間；`SalesEndAtUtc` 有值時 MUST 為 UTC 時間。兩欄位各自獨立判斷，不論另一欄位是否提供；請求時間字串須帶 `Z`，不帶時區或帶偏移（例如 `+08:00`）皆視為非 UTC
  - `SalesStartAtUtc`、`SalesEndAtUtc` 有值時 MUST 為整微秒（不得含次微秒的 100ns tick）；`SalesStartAtUtc` 有值時，`StartAtUtc` 也 MUST 為整微秒。理由：資料庫只保存到微秒，同一微秒內「開賣早於停售」的兩個值儲存後會變成相等，讀回活動時違反上述時間關係而失敗。未提供 `SalesStartAtUtc` 時不對 `StartAtUtc` 加此限制，維持與本次變更前相容
  - `SalesStartAtUtc`、`SalesEndAtUtc` 有值時 MUST NOT 為 `0001-01-01T00:00:00Z`（`DateTime.MinValue`）。理由：資料庫驅動把此值存成 `-infinity`，讀回時不再是 UTC，讀回活動時違反 UTC 規則而失敗
  - 系統 MUST NOT 要求開賣時間晚於現在：允許建立後立即開賣
- **列表**：後台專用的活動列表查詢端點 SHALL 在每筆活動附帶 `SalesStartAtUtc`、`SalesEndAtUtc` 的原始值（可為 null，不把 null 展開成其他值）
- **既有活動**：本次變更前已存在的活動，遷移後兩者皆為 null
- **回滾**：資料庫遷移的回滾（Down）在任何活動的兩欄位之一非 null 時 MUST 中止並報錯，不得靜默丟棄已設定的販售期間

#### Scenario: EVT-SALES-001 建立指定販售期間的活動
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`StartAtUtc` 為 T+10 天，`SalesStartAtUtc` 為 T+1 天，`SalesEndAtUtc` 為 T+9 天
- **THEN** 系統成功建立活動，儲存的兩欄位與請求一致

#### Scenario: EVT-SALES-002 未提供販售期間時兩欄位為 null
- **WHEN** 已切換至 Approved Organizer 的使用者以本次變更前的既有格式建立活動，請求不含兩個新欄位
- **THEN** 系統成功建立活動，`SalesStartAtUtc` 與 `SalesEndAtUtc` 皆為 null

#### Scenario: EVT-SALES-003 只提供開賣時間
- **WHEN** 使用者建立活動，只提供早於 `StartAtUtc` 的 `SalesStartAtUtc`
- **THEN** 系統成功建立活動，`SalesEndAtUtc` 為 null

#### Scenario: EVT-SALES-004 停售時間晚於活動開始時間被拒
- **WHEN** 使用者建立活動，`SalesEndAtUtc` 晚於 `StartAtUtc`
- **THEN** 系統回傳 400，不建立活動與任何 `EventSeat`

#### Scenario: EVT-SALES-005 開賣時間不早於停售時間被拒
- **WHEN** 使用者建立活動，`SalesStartAtUtc` 等於或晚於 `SalesEndAtUtc`
- **THEN** 系統回傳 400，不建立活動

#### Scenario: EVT-SALES-006 未提供停售時間時，開賣時間不早於活動開始時間被拒
- **WHEN** 使用者建立活動，未提供 `SalesEndAtUtc`，`SalesStartAtUtc` 等於或晚於 `StartAtUtc`
- **THEN** 系統回傳 400，不建立活動

#### Scenario: EVT-SALES-007 開賣時間在過去仍可建立
- **WHEN** 使用者建立活動，`SalesStartAtUtc` 為現在之前的時間，且早於 `StartAtUtc`
- **THEN** 系統成功建立活動

#### Scenario: EVT-SALES-008 非 UTC 時間被拒
- **WHEN** 使用者建立活動，只提供 `SalesStartAtUtc`，且為不帶 `Z` 的時間字串（例如 `2026-11-01T12:00:00`）；`StartAtUtc` 帶 `Z`
- **THEN** 系統回傳 400，不建立活動，不以 500 失敗

#### Scenario: EVT-SALES-009 後台活動列表附帶販售期間原始值
- **WHEN** 已切換至 Organizer A 的使用者查詢後台活動列表，名下同時有設定販售期間與未設定的活動
- **THEN** 每筆活動附帶與建立時一致的 `SalesStartAtUtc`、`SalesEndAtUtc`，未設定者為 null

#### Scenario: EVT-SALES-010 既有活動遷移後兩欄位為 null
- **WHEN** 套用本次資料庫遷移前已存在的活動，在遷移後被查詢
- **THEN** 該活動的 `SalesStartAtUtc` 與 `SalesEndAtUtc` 皆為 null

#### Scenario: EVT-SALES-011 有活動設定販售期間時回滾遷移被中止
- **WHEN** 資料庫中有活動的 `SalesStartAtUtc` 或 `SalesEndAtUtc` 任一非 null（包括只設定開賣時間、只設定停售時間兩種情況），執行本次遷移的 Down
- **THEN** 遷移以錯誤中止，`Events` 的兩欄位與資料保持不變

#### Scenario: EVT-SALES-012 沒有活動設定販售期間時可回滾遷移
- **WHEN** 資料庫中所有活動的兩欄位皆為 null，執行本次遷移的 Down
- **THEN** 遷移成功，兩欄位被移除

#### Scenario: EVT-SALES-013 只提供停售時間且非 UTC 被拒
- **WHEN** 使用者建立活動，只提供 `SalesEndAtUtc`，且為不帶 `Z` 的時間字串；`StartAtUtc` 帶 `Z`
- **THEN** 系統回傳 400，不建立活動，不以 500 失敗

#### Scenario: EVT-SALES-014 開賣時間帶時區偏移被拒
- **WHEN** 使用者建立活動，`SalesStartAtUtc` 為帶偏移的時間字串（例如 `2026-11-01T12:00:00+08:00`），不提供 `SalesEndAtUtc`；`StartAtUtc` 帶 `Z`
- **THEN** 系統回傳 400，不建立活動

#### Scenario: EVT-SALES-016 停售時間帶時區偏移被拒
- **WHEN** 使用者建立活動，`SalesEndAtUtc` 為帶偏移的時間字串（例如 `2026-11-01T12:00:00+08:00`），不提供 `SalesStartAtUtc`；`StartAtUtc` 帶 `Z`
- **THEN** 系統回傳 400，不建立活動

#### Scenario: EVT-SALES-015 一欄 UTC、另一欄非 UTC 被拒
- **WHEN** 使用者建立活動，`SalesStartAtUtc` 帶 `Z`，`SalesEndAtUtc` 不帶 `Z`
- **THEN** 系統回傳 400，不建立活動

#### Scenario: EVT-SALES-017 販售期間含次微秒精度被拒
- **WHEN** 使用者建立活動，`SalesStartAtUtc`、`SalesEndAtUtc`、或在提供 `SalesStartAtUtc` 時的 `StartAtUtc` 任一含次微秒精度（包括 `SalesStartAtUtc` 為 `2026-11-01T12:00:00.0000001Z`、`SalesEndAtUtc` 為 `2026-11-01T12:00:00.0000005Z` 這種以 100ns 精度比較合法、但兩者在同一微秒內的情況）
- **THEN** 系統回傳 400，錯誤指向每個含次微秒的欄位，不建立活動與任何 `EventSeat`；之後匿名查詢活動列表仍成功

#### Scenario: EVT-SALES-018 未提供開賣時間時不限制活動開始時間精度
- **WHEN** 使用者建立活動，未提供兩個販售欄位，`StartAtUtc` 含次微秒精度
- **THEN** 系統成功建立活動（與本次變更前相容）

#### Scenario: EVT-SALES-019 販售時間為最小日期被拒
- **WHEN** 使用者建立活動，`SalesStartAtUtc` 或 `SalesEndAtUtc` 為 `0001-01-01T00:00:00Z`（其餘欄位合法）
- **THEN** 系統回傳 400，錯誤指向該欄位，不建立活動與任何 `EventSeat`；之後匿名查詢活動列表仍成功

### Requirement: 建立活動時每筆訂單限購張數不得超過系統上限
建立活動時若提供每筆訂單限購張數（`MaxTicketsPerOrder`），其值 MUST ≤ 50（與 `ticket-purchase` 能力的建立訂單系統上限相同），避免買家頁顯示的限購值大於實際可下單的張數。超過時系統 MUST 回傳 400，ProblemDetails 的 `detail` MUST 包含 `MaxTicketsPerOrder must not exceed 50.`，不建立活動與任何 `EventSeat`。未提供時維持不設活動限購。本規則生效前已建立、限購值大於 50 的活動，讀取 MUST 不受影響。

#### Scenario: EVT-LIMIT-001 限購張數超過系統上限被拒
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`MaxTicketsPerOrder` 為 51，其餘欄位合法
- **THEN** 系統回傳 400，`detail` 包含 `MaxTicketsPerOrder must not exceed 50.`，不建立活動與任何 `EventSeat`

#### Scenario: EVT-LIMIT-002 限購張數恰為系統上限時成功
- **WHEN** 已切換至 Approved Organizer 的使用者建立活動，`MaxTicketsPerOrder` 為 50，其餘欄位合法
- **THEN** 系統成功建立活動，查詢後台活動列表時該活動的 `MaxTicketsPerOrder` 為 50

#### Scenario: EVT-LIMIT-003 既有限購高於系統上限的活動仍可讀取
- **WHEN** 資料庫中已有一筆 `MaxTicketsPerOrder` 為 100 的活動（本規則生效前寫入），匿名查詢活動列表，以及已切換至該活動所屬 Organizer 的使用者查詢後台活動列表
- **THEN** 兩者皆成功，回傳的 `MaxTicketsPerOrder` 為 100
