# query-caching Specification

## Purpose
TBD - created by archiving change query-caching. Update Purpose after archive.

## Requirements

### Requirement: 活動列表查詢採 Redis cache-aside 快取
系統 SHALL 為買家可匿名存取的公開活動列表查詢端點 `GET /api/events`（`EventsController.GetEvents`／`GetEventsHandler`）導入 cache-aside 快取：查詢時先讀取固定 key `query-cache:events:list:v4`（版本後綴規則見「活動列表快取 key 以版本後綴區分形狀與順序」）的快取內容，命中時以快取內容回應、不查詢資料庫；未命中時查詢資料庫取得完整活動列表，並在回傳前將結果寫入該快取 key。快取內容為完整的活動列表，MUST 依建立時間新到舊、建立時間為 null 者排最後、再依活動 Id 升冪排序，且尚未分頁；快取內的順序與回應順序無關，回應是每次請求依 `event-catalog` 能力「公開活動列表依販售狀態與日期排序」以當下時間重新排序後切出的一頁，同一時間點、同一頁的內容 MUST 與未快取時由資料庫查詢切出的同一頁一致（欄位、順序皆相同），所有頁碼與 `pageSize` 共用同一個快取 key。本 Requirement MUST NOT 適用於 `AdminEventsController.GetEvents`（`GetAdminEventsHandler`，`GET /api/admin/events`）——這是給 Admin 用的另一個獨立查詢端點，方法名稱雖然相同，但不在本次快取範圍內，不讀寫 `query-cache:events:list:v4`。

#### Scenario: QC-EVT-001 快取未命中時查詢資料庫並寫回快取
- **WHEN** 呼叫 `GET /api/events`，`query-cache:events:list:v4` 快取不存在
- **THEN** 系統查詢資料庫取得活動列表、回傳依當下時間排序後切出的一頁，並將依快取順序排序的完整列表寫入該快取 key

#### Scenario: QC-EVT-002 快取命中時直接回傳快取內容
- **WHEN** 呼叫 `GET /api/events`，`query-cache:events:list:v4` 快取存在且未過期
- **THEN** 系統以快取內容排序、切頁後回傳，不查詢資料庫

#### Scenario: QC-EVT-003 活動列表為空時仍寫入快取
- **WHEN** 資料庫目前沒有任何活動，呼叫 `GET /api/events`，`query-cache:events:list:v4` 快取不存在
- **THEN** 系統查詢資料庫得到空列表、回傳空列表，並將空列表寫入該快取 key（不因結果為空而略過寫入或視為錯誤），下一次查詢命中快取直接回傳空列表、不再查詢資料庫

#### Scenario: QC-EVT-004 快取未過期時活動停售，順序仍依當下狀態
- **WHEN** 活動 A、B 皆販售中且 A 的開始時間較早，`GET /api/events` 已寫入快取；A 在快取過期前停售後，再次呼叫 `GET /api/events`
- **THEN** 第一次 A 排在 B 之前，第二次 B 排在 A 之前；第二次不查詢資料庫，也不重寫快取

### Requirement: 票種列表查詢採 Redis cache-aside 快取，依活動切分
系統 SHALL 為 `GET /api/events/{id}/ticket-types`（`GetTicketTypesHandler`）導入 cache-aside 快取，快取 key 為 `query-cache:ticket-types:event:{eventId}`，依活動 Id 切分，不同活動的快取彼此獨立。查詢時先讀取對應活動的快取內容，命中時直接回傳、不查詢資料庫；未命中時查詢資料庫取得該活動的完整票種列表（含 `AvailableQuantity`），並在回傳前寫入對應快取 key。活動不存在時 MUST 仍回傳既有的 `404 Not Found`，不因快取層而改變此行為，且不快取該次查詢結果（不存在的活動沒有可快取的內容）。

#### Scenario: QC-TT-001 快取未命中時查詢資料庫並寫回快取
- **WHEN** 呼叫 `GET /api/events/{id}/ticket-types`，該活動的快取 key 不存在
- **THEN** 系統查詢資料庫取得該活動的票種列表、回傳結果，並將結果寫入對應快取 key

#### Scenario: QC-TT-002 快取命中時直接回傳快取內容
- **WHEN** 呼叫 `GET /api/events/{id}/ticket-types`，該活動的快取 key 存在且未過期
- **THEN** 系統直接回傳快取內容，不查詢資料庫

#### Scenario: QC-TT-003 不同活動的快取互不影響
- **WHEN** 活動 A 的票種列表快取已存在，活動 B 首次查詢票種列表
- **THEN** 系統仍查詢資料庫取得活動 B 的票種列表，不受活動 A 快取內容影響，也不影響活動 A 既有的快取

#### Scenario: QC-TT-004 查詢不存在的活動不受快取層影響
- **WHEN** 呼叫 `GET /api/events/{id}/ticket-types`，指定的活動 Id 不存在
- **THEN** 系統回傳 `404 Not Found`，不查詢或寫入任何快取 key

#### Scenario: QC-TT-005 活動存在但票種列表為空時仍寫入快取
- **WHEN** 活動存在但尚未建立任何票種，呼叫 `GET /api/events/{id}/ticket-types`，該活動的快取 key 不存在
- **THEN** 系統查詢資料庫得到空列表、回傳空列表，並將空列表寫入對應快取 key（不因結果為空而略過寫入或視為錯誤），下一次查詢命中快取直接回傳空列表、不再查詢資料庫

### Requirement: 活動列表快取於相關異動時明確失效
系統 SHALL 在下列既有操作的資料庫交易提交成功後，明確清除 `query-cache:events:list:v4`：建立活動（`CreateEventHandler`）、開關活動的熱門搶購模式（`SetEventQueueModeHandler`）、為活動建立新票種（`CreateTicketTypeHandler`，票價區間會改變）、下架活動海報（`TakeDownPosterHandler`）、恢復活動海報（`RestorePosterHandler`）。訂單扣減或歸還庫存 MUST NOT 清除此 key，因為列表內容不含庫存。清除快取的呼叫 MUST NOT 影響觸發它的原操作本身是否成功——原操作的資料庫交易一旦提交成功即視為成功，快取清除是交易提交後的後續動作。

#### Scenario: QC-EVT-INV-001 建立活動後清除活動列表快取
- **WHEN** 已切換至一個 Approved Organizer 的使用者成功建立一場新活動，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 系統於建立交易提交成功後清除該快取 key，下一次查詢 `GET /api/events` 會重新查詢資料庫並看到新建立的活動

#### Scenario: QC-EVT-INV-002 開關熱門搶購模式後清除活動列表快取
- **WHEN** 已切換至一個 Approved Organizer 的使用者成功開啟或關閉自己名下某活動的熱門搶購模式，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 系統於該操作的資料庫交易提交成功後清除該快取 key，下一次查詢 `GET /api/events` 會看到更新後的 `IsQueueModeEnabled`

#### Scenario: QC-EVT-INV-003 建立票種後清除活動列表快取
- **WHEN** 已切換至一個 Approved Organizer 的使用者成功為自己名下活動建立一個新票種，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 系統於建立交易提交成功後清除該快取 key，也清除該活動的票種列表快取；下一次查詢 `GET /api/events` 會看到包含新票種的票價區間

#### Scenario: QC-EVT-INV-004 建立票種失敗時不清除活動列表快取
- **WHEN** 建立票種的請求因驗證失敗、分區不存在或活動不屬於該主辦方而被拒絕，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 該快取 key 保持不變

#### Scenario: QC-EVT-INV-005 下架或恢復海報後清除活動列表快取
- **WHEN** 平台管理員成功下架或恢復某活動的海報，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 系統於該操作的交易提交成功後清除該快取 key，下一次查詢 `GET /api/events` 會看到該活動最新的 `posterUrl`

#### Scenario: QC-EVT-INV-006 下架或恢復被拒絕時不清除活動列表快取
- **WHEN** 下架或恢復海報的請求因驗證失敗、活動不存在或狀態不符而被拒絕，且 `query-cache:events:list:v4` 快取當時存在
- **THEN** 該快取 key 保持不變

### Requirement: 票種列表快取於相關異動時明確失效
系統 SHALL 在下列既有操作的資料庫交易提交成功後，明確清除受影響活動對應的 `query-cache:ticket-types:event:{eventId}`：為活動建立新票種（`CreateTicketTypeHandler`）、純計數票種因訂單建立而扣減庫存（`TicketType.Reserve`）、純計數票種因訂單取消或逾時釋放而歸還庫存（`TicketType.Release`）。只清除實際受影響活動的快取 key，不影響其他活動的票種列表快取。

#### Scenario: QC-TT-INV-001 建立票種後清除該活動的票種列表快取
- **WHEN** 已切換至一個 Approved Organizer 的使用者成功為自己名下活動建立一個新票種，且該活動的票種列表快取當時存在
- **THEN** 系統於建立交易提交成功後清除該活動對應的快取 key

#### Scenario: QC-TT-INV-002 訂單成功建立扣減庫存後清除該活動的票種列表快取
- **WHEN** 買家成功建立一筆包含純計數票種的訂單，該票種的 `AvailableQuantity` 因此被扣減，且該活動的票種列表快取當時存在
- **THEN** 系統於扣減庫存的資料庫交易提交成功後清除該活動對應的快取 key

#### Scenario: QC-TT-INV-003 訂單取消或逾時歸還庫存後清除該活動的票種列表快取
- **WHEN** 純計數票種的訂單因取消或逾時未付款而歸還 `AvailableQuantity`，且該活動的票種列表快取當時存在
- **THEN** 系統於歸還庫存的資料庫交易提交成功後清除該活動對應的快取 key

#### Scenario: QC-TT-INV-004 只清除受影響活動的快取
- **WHEN** 活動 A 的票種發生扣減庫存的異動，活動 B 的票種列表快取當時也存在
- **THEN** 系統只清除活動 A 對應的快取 key，活動 B 的快取 key 不受影響、維持原有內容直到自身 TTL 到期或自身的異動觸發失效

### Requirement: 快取項目具備 TTL 安全網，且訂有明確的最大陳舊時間上限
系統 SHALL 為 `query-cache:events:list:v4` 與 `query-cache:ticket-types:event:{eventId}` 兩類快取 key 各自設定正數 TTL（透過設定檔 `QueryCache:EventListTtlSeconds`／`QueryCache:TicketTypesTtlSeconds`，非寫死於程式碼），確保即使明確失效的呼叫因程式邏輯疏漏而遺漏，快取內容仍會在 TTL 到期後自動失效，不會無限期地與資料庫實際內容不一致。

預設值：`EventListTtlSeconds = 30`、`TicketTypesTtlSeconds = 10`。活動列表變動頻率低（僅建立活動、開關熱門搶購模式、建立票種、下架海報、恢復海報五種操作），採較長的 30 秒；票種列表含 `AvailableQuantity`，其新鮮度直接影響買家的購買決策判斷，採較短的 10 秒，降低任一失效呼叫遺漏時的最大影響時間。此 TTL 值即為「在明確失效機制正常運作的前提下，快取內容落後資料庫實際內容的最大允許時間上限」——正常情況下失效呼叫會在資料異動當下立即觸發，TTL 只是理論上限，不是預期的一般延遲。

**已知的邊界例外（誠實揭露，非隱藏在設計文件裡的但書）**：一個並發查詢可能在資料庫交易提交前讀到舊資料，卻在交易提交且快取失效呼叫完成之後，才把這份舊資料寫入快取（帶著全新的 TTL；若寫入發生在失效呼叫之前，會被該次失效清除，不構成陳舊）；此時，該筆快取的實際陳舊時間上限是「原訂 TTL ＋ 這次重新寫入發生的時間點與交易提交時間點之間的差距」，而不是嚴格從交易提交那一刻起算的 TTL。**這個差距沒有本次改動另外設計或強制施加的上限**——它實際上等於一次「Handler 查詢資料庫→寫入快取」的完整耗時，其上限完全取決於既有、與本次改動無關的基礎設施層級限制（例如資料庫查詢本身的逾時設定，本次未新增或調整任何這類限制）；不得宣稱一個本次改動並未實作或測試強制施加的具體數值（例如「毫秒級」）。系統對這個例外情況做出兩項保證：(1) 該次重新寫入 MUST 套用設定的完整 TTL（`EventListTtlSeconds`／`TicketTypesTtlSeconds`），自該次寫入時刻重新起算，因此該筆舊資料自寫入起最多存活一個完整 TTL；(2) 因此陳舊時間是**有限**的，MUST NOT 因這個競態而導致快取內容永久停留在舊值。本 Requirement 不對「交易提交到重新寫入」之間的差距承諾具體數值上限。

#### Scenario: QC-TTL-004 交易提交與快取失效之間的競態不會造成無界陳舊
- **WHEN** 一個查詢請求在資料庫交易提交前已讀取到舊資料，且該請求在交易提交、快取失效呼叫完成之後，才把讀到的舊資料寫入快取（寫入若早於失效呼叫，會被該次失效清除，不屬本情境）
- **THEN** 該次寫入 MUST 重新套用設定的完整 TTL（自該次寫入時刻起算），該筆快取項目在寫入後的一個完整 TTL 內仍存在、之後自然過期，系統不會因為這個時序而讓該 key 無限期地不過期或無限期地陳舊

#### Scenario: QC-TTL-001 快取寫入時帶有設定的 TTL
- **WHEN** 系統因快取未命中而查詢資料庫並寫入快取
- **THEN** 寫入的快取項目 MUST 帶有設定檔中對應的正數 TTL（活動列表為 `EventListTtlSeconds`，票種列表為 `TicketTypesTtlSeconds`）

#### Scenario: QC-TTL-002 TTL 到期後快取自動失效
- **WHEN** 某快取 key 自**最後一次寫入**起經過的時間已超過其設定的 TTL，且期間未被任何明確失效操作清除，**且未發生 QC-TTL-004 所述的競態情況**（本 Scenario 限定在沒有競態的一般情況；競態情況下的陳舊時間保證見 QC-TTL-004，兩者的保證範圍不同，不可互相替代）
- **THEN** 系統視為快取未命中，重新查詢資料庫並寫回新的快取內容，該筆快取自最後一次寫入起的實際陳舊時間不超過其設定的 TTL 上限

#### Scenario: QC-TTL-003 TTL 尚未到期時持續命中
- **WHEN** 某快取 key 自寫入後經過的時間尚未超過其設定的 TTL，且期間未被任何明確失效操作清除
- **THEN** 系統在整個尚未到期的時間範圍內，每次查詢皆視為快取命中，直接回傳快取內容、不重新查詢資料庫，不因時間流逝但尚未達到 TTL 上限而提前視為未命中

### Requirement: TTL 設定值採啟動時 fail-fast 驗證
系統 SHALL 在應用程式啟動時驗證 `QueryCache:EventListTtlSeconds` 與 `QueryCache:TicketTypesTtlSeconds` 皆為正整數；任一值缺漏、無法解析為整數、為 `0` 或負數時，MUST 在應用程式啟動時失敗，不允許以無效設定值繼續運作。此規則的理由：`0` 或負數的 TTL 傳給 Redis 用戶端會在每次快取寫入時同步拋出未被既有 fail-open 機制捕捉的例外（見「Redis 無法連線時，查詢與快取失效皆 fail-open」Requirement——該 Requirement 只處理 `RedisConnectionException`／`RedisTimeoutException`，不包含設定錯誤導致的 `ArgumentException`），會讓每一次快取未命中的查詢都回應失敗，而非單純的效能降級，因此不能沿用「設定錯誤只是效能降級、可安全忽略」的處理方式。

#### Scenario: QC-TTL-CONFIG-001 設定值為正整數時正常啟動
- **WHEN** `EventListTtlSeconds` 與 `TicketTypesTtlSeconds` 皆設定為正整數
- **THEN** 應用程式正常啟動

#### Scenario: QC-TTL-CONFIG-002 設定值為 0、負數或無法解析時啟動失敗
- **WHEN** `EventListTtlSeconds` 或 `TicketTypesTtlSeconds` 任一被設定為 `0`、負數，或設定值無法解析為整數
- **THEN** 應用程式啟動時 MUST 失敗，不得以此設定值繼續運作

#### Scenario: QC-TTL-CONFIG-003 設定值缺漏時啟動失敗
- **WHEN** `EventListTtlSeconds` 或 `TicketTypesTtlSeconds` 任一完全未在設定檔中提供（缺漏，不落回任何預設值）
- **THEN** 應用程式啟動時 MUST 失敗，等同視為 `0`（不給予 C# 層級預設值，缺漏與明確設為 `0` 得到相同的 fail-fast 效果）

### Requirement: Redis 無法連線時，查詢與快取失效皆 fail-open
系統 SHALL 在快取讀取、寫入或失效操作因 Redis 無法連線而失敗時，記錄 Warning 等級的結構化 log，並視為快取未命中或失效已完成（不重試、不拋出例外中斷呼叫端）：查詢操作 MUST 照常查詢資料庫並回傳結果；異動操作（建立活動、建立票種、開關熱門搶購模式、下架或恢復海報、訂單扣減/歸還庫存）MUST NOT 因快取失效呼叫失敗而回報操作本身失敗——這些操作的正確性完全由其資料庫交易保證，快取層故障只降低查詢效能與新鮮度，不影響任何操作的成功與否。

此 fail-open 原則同樣適用於快取內容本身無法反序列化的情況——具體是「不合法 JSON」或「JSON 值與目標型別不相容」導致 `System.Text.Json` 拋出 `JsonException`（`System.Text.Json` 預設對單純新增/缺少/多出欄位這類 DTO 演進是寬容的，不會因此拋出例外，此處不涵蓋那種情況）：查詢操作 SHALL 將此視為快取未命中，記錄 Warning 等級的結構化 log，照常查詢資料庫並回傳結果，不得讓反序列化例外往外拋出。

#### Scenario: QC-FAIL-003 快取內容無法反序列化時查詢照常回傳資料庫結果
- **WHEN** 呼叫 `GET /api/events` 或 `GET /api/events/{id}/ticket-types`，此時對應快取 key 存在，但內容無法反序列化為預期的型別
- **THEN** 系統記錄 Warning 等級的結構化 log，視為快取未命中，照常查詢資料庫並回傳結果，不回報查詢失敗

#### Scenario: QC-FAIL-001 Redis 無法連線時查詢照常回傳資料庫結果
- **WHEN** 呼叫 `GET /api/events` 或 `GET /api/events/{id}/ticket-types`，此時 Redis 無法連線
- **THEN** 系統記錄 Warning 等級的結構化 log，照常查詢資料庫並回傳結果，不回報查詢失敗

#### Scenario: QC-FAIL-002 Redis 無法連線時異動操作不受影響
- **WHEN** 已切換至一個 Approved Organizer 的使用者建立活動、建立票種或開關熱門搶購模式，或平台管理員下架或恢復海報，或買家的訂單異動觸發庫存扣減/歸還，此時 Redis 無法連線導致快取失效呼叫失敗
- **THEN** 系統記錄 Warning 等級的結構化 log，原操作仍視為成功（依其資料庫交易結果判斷），不因快取失效失敗而回報該操作失敗

### Requirement: 查詢端點的匿名存取範圍與快取共享安全性維持既有行為
`GET /api/events` 與 `GET /api/events/{id}/ticket-types` 本次改動前後皆維持既有的匿名可存取行為，MUST NOT 因導入快取而新增、收緊或放寬任何身份驗證或授權檢查。兩端點的回應內容（`EventDto`／`TicketTypeDto` 所含欄位）不依呼叫者身份、角色或所屬主辦方而異——回應對所有呼叫者皆相同，因此可安全地在所有呼叫者之間共享同一份快取內容：活動列表使用全站共用的單一 key `query-cache:events:list:v4`；票種列表依活動 Id 切分（`query-cache:ticket-types:event:{eventId}`），同一活動的快取內容對所有呼叫者共用同一份。若未來這兩個端點的回應需要依身份或權限個人化（例如依主辦方顯示不同的管理資訊），MUST 在該次改動中重新設計快取 key（納入身份或權限維度），不得沿用本次的全站/單一活動共用 key 設計；本次改動不處理個人化情境。

`{id:guid}` 路由參數限制（既有行為，非本次改動新增）：`eventId` 不是合法 GUID 格式時，請求在路由層即被拒絕，MUST NOT 進入 `GetTicketTypesHandler`、不觸碰快取或資料庫。

#### Scenario: QC-ACCESS-001 兩端點維持既有的匿名可存取行為
- **WHEN** 未帶任何身份驗證資訊呼叫 `GET /api/events` 或 `GET /api/events/{id}/ticket-types`
- **THEN** 系統正常回應（快取命中或未命中皆同），不因本次導入快取而要求身份驗證

#### Scenario: QC-ACCESS-002 快取內容在所有呼叫者間安全共享
- **WHEN** 兩個不同呼叫者（不論是否登入、角色為何）分別查詢 `GET /api/events`（活動列表）與 `GET /api/events/{id}/ticket-types`（同一活動的票種列表）——**此保證分別適用於這兩個端點,不是驗證其中一個就代表另一個也成立**
- **THEN** 系統回傳的快取內容對兩者完全相同,不因呼叫者不同而回傳不同內容，也不需要為不同呼叫者建立各自獨立的快取；兩個端點各自都要能觀察到這個保證成立

#### Scenario: QC-ACCESS-003 eventId 格式錯誤時請求在路由層被拒絕
- **WHEN** 呼叫 `GET /api/events/{id}/ticket-types`，路徑中的 `id` 不是合法的 GUID 格式
- **THEN** 系統回傳 `404 Not Found`（既有 `{id:guid}` 路由限制行為）——這是 ASP.NET Core 路由層的框架保證：不匹配路由樣板的請求不會解析出 Controller/Action，`GetTicketTypesHandler` 與其依賴的 Repository／`IQueryCache` 因此不可能被呼叫，此為框架機制本身提供的保證，不需要額外的執行期監測手段才能確認

### Requirement: 活動列表快取 key 以版本後綴區分形狀與順序
活動列表快取內容（`EventDto` 列表）的欄位組成或元素順序語意改變時，活動列表快取 key MUST 改用新的版本後綴；程式只讀寫自身版本的 key，MUST NOT 讀取或清除其他版本的 key。目前版本為 `query-cache:events:list:v4`；先前版本的 key `query-cache:events:list`（無後綴，不含販售期間）、`query-cache:events:list:v2`（內容未排序）與 `query-cache:events:list:v3`（不含場館名稱與票價區間）不再被讀取，其既有項目由 TTL 自然過期。

- **目的**：新舊版本實例重疊運行（滾動部署）或回滾時，各版本只讀寫自身形狀與順序語意的 key，舊版本 MUST NOT 能把欄位不足或未排序的內容寫入新版本讀取的 key，因此新版本讀到的快取內容與「未快取時資料庫查詢後依快取順序排序的結果」一致。此處的順序指快取內容本身的順序；回應順序由每次請求重新計算，回應順序的規則改變而快取內容不變時，不需改用新的版本後綴。
- **重疊期間的陳舊性**：明確失效只清除執行該操作的實例所屬版本的 key。新舊版本重疊期間，由舊版本實例建立活動、建立票種或開關熱門搶購模式時，新版本 key 不會被明確清除，可能落後資料庫，最長為 `EventListTtlSeconds`，屬於「快取項目具備 TTL 安全網」Requirement 的既有陳舊上限，不另立例外。不支援海報下架的版本與支援的版本共用 v4 key（見下方「共用 v4 的版本」）。
- **以下「舊版本」指使用 v3 以前 key 的版本，「新版本」指使用 v4 的版本。**
- **共用 v4 的版本**：支援與不支援海報下架的版本都使用 v4，形狀與順序相同，兩者之間的差別只在後者不套用下架狀態。兩者重疊期間，後者可能把已下架海報的網址寫入 v4，該內容最遲在後者全部停止後 `EventListTtlSeconds` 內過期。回滾到不支援海報下架的版本時，它讀寫並清除同一個 v4 key，殘留內容可直接使用；其重新查詢資料庫後會再次回傳已下架海報的原網址，因此回滾前 MUST 先處理因內容不當而下架的海報。
- **海報存到本站前後的版本也共用 v4**：形狀與順序相同，差別只在 `posterUrl` 的值；前一版寫入主辦方填寫的外站網址，本版寫入本站網址或 null。兩者重疊期間，任一版本都可能回傳對方寫入的值：外站網址在內容安全政策已移除外站圖片時會被擋下，否則照常顯示；本站網址由前一版處理時回 `404`。圖片無法載入時頁面顯示為沒有海報。該內容最遲在另一版全部停止後 `EventListTtlSeconds` 內過期，回滾時亦同。
- **v4 key 只會存有完整形狀且已排序的內容**：`query-cache:events:list:v4` 唯一的寫入者是使用 v4 的版本中 `GetEventsHandler` 的未命中路徑，寫入值是從資料庫查詢、排序後轉成的完整 `EventDto` 列表；舊版本不寫入 v4。因此系統不在讀取時檢查形狀或順序。寫入 v4 的序列化結果 MUST 對每筆活動都包含 `SalesStartAtUtc`、`SalesEndAtUtc`、`VenueName`、`MinTicketPrice` 與 `MaxTicketPrice` 屬性名稱，值為 null 時同樣寫出（不得以序列化設定省略 null 屬性），原因是販售期間與票價欄位可合法為 null，省略後無法區分「值為 null」與「缺欄位」。日後 v4 的欄位組成或順序語意再改變時，依本 Requirement 改用新的版本後綴，不在 v4 內混存不同形狀。
- **新版本 MUST NOT 寫入或清除其他版本的 key**：這是回滾契約的前提，保證舊版本 key 內只會有舊版本寫入的內容。
- **回滾到舊版本**（部署回使用 v3 的執行檔；資料庫不變）：
  - 舊版本依其既有規格只讀寫、只清除自身版本的 key（`query-cache:events:list:v3`）；新版本不修改舊版本。
  - v3 key 可能落後資料庫的範圍：新版本運行期間的異動不清除 v3 key，但新版本也不寫入它，因此回滾當下該 key 只可能殘留舊版本在重疊期間最後一次寫入的項目，最長在該次寫入後 `EventListTtlSeconds` 內過期；舊版本全部停止超過 `EventListTtlSeconds` 後才回滾時，該 key 必然不存在，回滾後第一次查詢即讀資料庫。此上限與「快取項目具備 TTL 安全網」Requirement 相同，不另立例外。
  - v4 key 的殘留項目不主動清除：舊版本不讀取它，由 TTL 自然過期。
  - 驗證分工：舊版本的行為由其自身既有測試涵蓋；自動化測試驗證新版本這一側的前提（QC-EVT-VER-001～005，006 驗證共用 v4 的版本重疊）；實際回滾以部署演練驗證，不屬自動化測試範圍。

#### Scenario: QC-EVT-VER-001 新版本不讀取舊版本 key 的內容
- **WHEN** `query-cache:events:list`、`query-cache:events:list:v2` 與 `query-cache:events:list:v3` 皆存有舊版本寫入的活動列表，`query-cache:events:list:v4` 不存在，呼叫 `GET /api/events`
- **THEN** 系統查詢資料庫，回傳依排序規則切出的頁面，將依快取順序排序的完整列表寫入 `query-cache:events:list:v4`；三個舊版本 key 的內容不被讀取、修改或清除

#### Scenario: QC-EVT-VER-002 新版本的明確失效只清除自身版本 key
- **WHEN** `query-cache:events:list`、`query-cache:events:list:v2`、`query-cache:events:list:v3` 與 `query-cache:events:list:v4` 皆存在，已切換至 Approved Organizer 的使用者成功建立一場新活動、成功切換自己名下活動的熱門搶購模式，或成功為自己名下活動建立票種；或平台管理員成功下架或恢復某活動的海報
- **THEN** 每一種操作後系統皆清除 `query-cache:events:list:v4`，`query-cache:events:list`、`query-cache:events:list:v2` 與 `query-cache:events:list:v3` 保持不變

#### Scenario: QC-EVT-VER-003 新版本不寫入舊版本 key
- **WHEN** `query-cache:events:list`、`query-cache:events:list:v2` 與 `query-cache:events:list:v3` 皆不存在，新版本依序處理：`GET /api/events`（未命中）、`GET /api/events`（命中）、建立活動、開關某活動的熱門搶購模式、為某活動建立票種、下架某活動的海報、恢復該海報、再次 `GET /api/events`
- **THEN** 整個過程中 `query-cache:events:list`、`query-cache:events:list:v2` 與 `query-cache:events:list:v3` 始終不存在

#### Scenario: QC-EVT-VER-004 v4 key 寫入完整形狀內容
- **WHEN** `query-cache:events:list:v4` 不存在，資料庫有一場設定販售期間且有票種的活動，與一場未設定販售期間、沒有票種的活動，呼叫 `GET /api/events`
- **THEN** 系統查詢資料庫並寫入 `query-cache:events:list:v4`；該 key 的原始內容中，兩場活動都包含 `SalesStartAtUtc`、`SalesEndAtUtc`、`VenueName`、`MinTicketPrice` 與 `MaxTicketPrice` 屬性；有值者與資料庫相同，未設定的販售期間與沒有票種的票價為 null（屬性存在、未被省略）

#### Scenario: QC-EVT-VER-005 v4 key 寫入已排序的完整列表
- **WHEN** `query-cache:events:list:v4` 不存在，資料庫有多場活動（含建立時間為 null 者與建立時間相同者），呼叫 `GET /api/events`（任意 `page`／`pageSize`）
- **THEN** 寫入 `query-cache:events:list:v4` 的是全部活動（不因請求的頁碼而只含該頁），順序為建立時間新到舊、建立時間為 null 者排最後、再依活動 Id 升冪

#### Scenario: QC-EVT-VER-006 前一版寫入的外站海報網址隨快取到期消失
- **WHEN** `query-cache:events:list:v4` 存有前一版寫入、`posterUrl` 為外站網址的列表，該海報已存到本站；快取到期前後各呼叫一次 `GET /api/events`
- **THEN** 到期前回傳快取內容；到期後重新查詢資料庫，`posterUrl` 為本站網址，寫入 v4 的內容不含外站網址

### Requirement: 提交後的快取清除不受請求取消影響

建立活動、開關熱門搶購模式、建立票種、下架或恢復活動海報，以及訂單建立、取消或逾時釋放造成的庫存異動，在資料庫交易提交成功之後、快取清除之前，若請求已被取消，系統 SHALL 仍清除依本能力其他 Requirement 應清除的每一個快取 key，且操作 SHALL 回報成功，MUST NOT 因該取消而以例外結束。提交之前的取消維持既有行為：不提交，也不清除快取。

#### Scenario: QC-INV-CANCEL-001 建立活動提交後請求被取消
- **WHEN** 建立活動的交易提交成功後，請求在清除快取之前被取消
- **THEN** `query-cache:events:list:v4` 仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-002 開關熱門搶購模式提交後請求被取消
- **WHEN** 開啟或關閉熱門搶購模式的交易提交成功後，請求在清除快取之前被取消
- **THEN** `query-cache:events:list:v4` 仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-003 建立票種提交後請求被取消
- **WHEN** 建立票種的交易提交成功後，請求在清除快取之前被取消
- **THEN** 該活動的票種列表快取與 `query-cache:events:list:v4` 都被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-004 含純計數票種的訂單建立後請求被取消
- **WHEN** 含純計數票種的訂單建立交易提交成功後，請求在清除快取之前被取消
- **THEN** 該活動的票種列表快取仍被清除，操作回報成功並回傳訂單 Id

#### Scenario: QC-INV-CANCEL-005 歸還庫存後請求被取消
- **WHEN** 含純計數票種的訂單取消或逾時釋放的交易提交成功後，該次呼叫在清除快取之前被取消
- **THEN** 該活動的票種列表快取仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-006 提交前被取消
- **WHEN** 建立活動在交易提交之前被取消
- **THEN** 活動沒有建立，快取沒有被清除

#### Scenario: QC-INV-CANCEL-007 下架或恢復海報提交後請求被取消
- **WHEN** 下架或恢復海報的交易提交成功後，請求在清除快取之前被取消
- **THEN** `query-cache:events:list:v4` 仍被清除，操作回報成功
