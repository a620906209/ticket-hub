## MODIFIED Requirements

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
