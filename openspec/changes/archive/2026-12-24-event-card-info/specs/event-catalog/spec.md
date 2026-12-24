## MODIFIED Requirements

### Requirement: 公開單一活動查詢端點
系統 SHALL 提供匿名可存取的 `GET /api/events/{id}`（`id` 為 GUID），回傳該活動的 `EventDto`（欄位與 `GET /api/events` 列表中的每一筆完全相同，不含後台專用欄位）。活動不存在時 MUST 回傳 `404 Not Found` 的 ProblemDetails，不回傳空內容或 `200`。`id` 不是合法 GUID 時請求在路由層即被拒絕（`404`），不進入 Handler。端點 MUST NOT 要求身份驗證，回應不依呼叫者身份而異。

單一活動的內容 SHALL 取自與 `GET /api/events` 相同的整份活動列表（含其快取），不另設單一活動的快取 key，也不另設單筆查庫路徑：快取命中時不查詢資料庫；未命中時依既有列表路徑查庫、寫回列表快取後取出該筆。因此單一活動內容落後資料庫的時間不超過 `GET /api/events` 既有的快取 TTL 上限，且在列表快取被明確失效（建立活動、開關熱門搶購模式、建立票種）時同步更新。快取內容落後時，剛建立且尚未出現在快取列表的活動，在 TTL 內可能回傳 `404`（與 `GET /api/events` 列表看不到該活動一致）；「存在的活動回傳 `200`」以快取內容已包含該活動為前提。

#### Scenario: EVT-DETAIL-001 查詢存在的活動
- **WHEN** 匿名呼叫 `GET /api/events/{id}`，`id` 為資料庫中存在且已出現在列表快取內容（或快取未命中而由資料庫取得）的活動
- **THEN** 系統回傳 `200` 與該活動的 `EventDto`，每個欄位值與 `GET /api/events` 列表中同一活動的對應欄位相同

#### Scenario: EVT-DETAIL-002 查詢不存在的活動
- **WHEN** 呼叫 `GET /api/events/{id}`，`id` 為合法 GUID 但資料庫中沒有該活動
- **THEN** 系統回傳 `404` ProblemDetails（`Title` 為既有 NotFound 對應代碼），不回傳活動內容

#### Scenario: EVT-DETAIL-003 id 格式錯誤
- **WHEN** 呼叫 `GET /api/events/not-a-guid`
- **THEN** 系統回傳 `404`，`GetEventsHandler` 與其依賴的 Repository／`IQueryCache` 不被呼叫

#### Scenario: EVT-DETAIL-004 快取命中時不查詢資料庫
- **WHEN** 整份活動列表快取（`query-cache:events:list:v4`）存在且未過期，呼叫 `GET /api/events/{id}`
- **THEN** 系統從快取內容取出該活動回傳，不查詢資料庫

#### Scenario: EVT-DETAIL-005 快取未命中時沿用列表路徑
- **WHEN** 整份活動列表快取不存在，呼叫 `GET /api/events/{id}`
- **THEN** 系統查詢資料庫取得完整活動列表（查詢次數與未命中時的 `GET /api/events` 相同），將完整列表寫入 `query-cache:events:list:v4`，回傳該活動；之後的 `GET /api/events` 命中該快取

#### Scenario: EVT-DETAIL-006 列表快取失效後反映最新值
- **WHEN** 活動的熱門搶購模式被切換並使 `query-cache:events:list:v4` 被明確失效後，呼叫 `GET /api/events/{id}`
- **THEN** 回傳的 `IsQueueModeEnabled` 為切換後的值

#### Scenario: EVT-DETAIL-007 匿名可存取且回應不依身份而異
- **WHEN** 未登入與已登入（不同角色）的呼叫者分別查詢同一活動
- **THEN** 皆回傳 `200`，內容完全相同

#### Scenario: EVT-DETAIL-008 Redis 無法連線時仍可查詢
- **WHEN** Redis 無法連線，呼叫 `GET /api/events/{id}`
- **THEN** 系統依 `query-caching` 既有 fail-open 行為查詢資料庫並回傳該活動（活動不存在仍為 `404`）

## ADDED Requirements

### Requirement: 公開活動資料附帶場館名稱與票價區間
`GET /api/events` 的每筆活動與 `GET /api/events/{id}` SHALL 附帶下列欄位，供買家不進入詳情頁就能判斷地點與價位：

- `VenueName`：活動所屬場館的名稱。
- `MinTicketPrice`、`MaxTicketPrice`：該活動所有票種（座位票種與計數票種）票價的最小值與最大值，不論票種是否售完。活動沒有任何票種時兩者 MUST 皆為 null，不得以 0 表示。

這些欄位 SHALL 由伺服器批次查詢取得：快取未命中時，活動、場館、票種資料表各只查詢一次，次數 MUST NOT 隨活動數或票種數增加；快取命中時不查詢資料庫。沒有任何活動時不查詢場館與票種。

活動所屬的場館查不到時（外鍵約束下不應發生，代表資料損毀），系統 MUST 以非預期錯誤失敗（500），錯誤訊息記錄活動與場館 Id，不得以空白名稱回應，也不得寫入快取。

#### Scenario: EVT-INFO-001 附帶場館名稱與票價區間
- **WHEN** 活動 A 位於場館甲，有票價 1,500 的座位票種與 2,000 的計數票種；活動 B 位於場館乙，只有票價 800 的票種；匿名呼叫 `GET /api/events`
- **THEN** A 的場館名稱為甲、最低票價 1,500、最高票價 2,000；B 的場館名稱為乙、最低與最高票價皆為 800；`GET /api/events/{id}` 對同一活動回傳相同的值

#### Scenario: EVT-INFO-002 活動尚未建立票種
- **WHEN** 活動沒有任何票種，呼叫 `GET /api/events`
- **THEN** 該活動的最低與最高票價皆為 null（屬性存在），場館名稱照常回傳

#### Scenario: EVT-INFO-003 售完的票種仍計入票價區間
- **WHEN** 活動有票價 500 且可售數量為 0 的計數票種，以及票價 900 仍可售的計數票種
- **THEN** 最低票價為 500，最高票價為 900

#### Scenario: EVT-INFO-004 查詢次數不隨活動數增加
- **WHEN** 列表快取不存在，分別在資料庫有 1 場與 3 場活動（各有不同場館與多個票種）時呼叫 `GET /api/events`
- **THEN** 兩次請求對活動、場館、票種資料表的查詢次數相同，各為 1 次

#### Scenario: EVT-INFO-005 場館資料不存在
- **WHEN** 列表快取不存在，某活動參照的場館查不到
- **THEN** 請求以非預期錯誤失敗，不寫入列表快取
