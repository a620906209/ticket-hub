## MODIFIED Requirements

### Requirement: 活動列表查詢採 Redis cache-aside 快取
系統 SHALL 為買家可匿名存取的公開活動列表查詢端點 `GET /api/events`（`EventsController.GetEvents`／`GetEventsHandler`）導入 cache-aside 快取：查詢時先讀取固定 key `query-cache:events:list:v3`（版本後綴規則見「活動列表快取 key 隨回應形狀版本化」）的快取內容，命中時以快取內容回應、不查詢資料庫；未命中時查詢資料庫取得完整活動列表，並在回傳前將結果寫入該快取 key。快取內容為完整的活動列表，MUST 依建立時間新到舊、建立時間為 null 者排最後、再依活動 Id 升冪排序，且尚未分頁；快取內的順序與回應順序無關，回應是每次請求依 `event-catalog` 能力「公開活動列表依販售狀態與日期排序」以當下時間重新排序後切出的一頁，同一時間點、同一頁的內容 MUST 與未快取時由資料庫查詢切出的同一頁一致（欄位、順序皆相同），所有頁碼與 `pageSize` 共用同一個快取 key。本 Requirement MUST NOT 適用於 `AdminEventsController.GetEvents`（`GetAdminEventsHandler`，`GET /api/admin/events`）——這是給 Admin 用的另一個獨立查詢端點，方法名稱雖然相同，但不在本次快取範圍內，不讀寫 `query-cache:events:list:v3`。

#### Scenario: QC-EVT-001 快取未命中時查詢資料庫並寫回快取
- **WHEN** 呼叫 `GET /api/events`，`query-cache:events:list:v3` 快取不存在
- **THEN** 系統查詢資料庫取得活動列表、回傳依當下時間排序後切出的一頁，並將依快取順序排序的完整列表寫入該快取 key

#### Scenario: QC-EVT-002 快取命中時直接回傳快取內容
- **WHEN** 呼叫 `GET /api/events`，`query-cache:events:list:v3` 快取存在且未過期
- **THEN** 系統以快取內容排序、切頁後回傳，不查詢資料庫

#### Scenario: QC-EVT-003 活動列表為空時仍寫入快取
- **WHEN** 資料庫目前沒有任何活動，呼叫 `GET /api/events`，`query-cache:events:list:v3` 快取不存在
- **THEN** 系統查詢資料庫得到空列表、回傳空列表，並將空列表寫入該快取 key（不因結果為空而略過寫入或視為錯誤），下一次查詢命中快取直接回傳空列表、不再查詢資料庫

#### Scenario: QC-EVT-004 快取未過期時活動停售，順序仍依當下狀態
- **WHEN** 活動 A、B 皆販售中且 A 的開始時間較早，`GET /api/events` 已寫入快取；A 在快取過期前停售後，再次呼叫 `GET /api/events`
- **THEN** 第一次 A 排在 B 之前，第二次 B 排在 A 之前；第二次不查詢資料庫，也不重寫快取

### Requirement: 活動列表快取 key 隨回應形狀版本化
活動列表快取內容（`EventDto` 列表）的欄位組成或元素順序語意改變時，活動列表快取 key MUST 改用新的版本後綴；程式只讀寫自身版本的 key，MUST NOT 讀取或清除其他版本的 key。目前版本為 `query-cache:events:list:v3`；先前版本的 key `query-cache:events:list`（無後綴，`event-sales-window` 之前）與 `query-cache:events:list:v2`（內容未排序）不再被讀取，其既有項目由 TTL 自然過期。

- **目的**：新舊版本實例重疊運行（滾動部署）或回滾時，各版本只讀寫自身形狀與順序語意的 key，舊版本 MUST NOT 能把未排序的內容寫入新版本讀取的 key，因此新版本讀到的快取內容與「未快取時資料庫查詢後依快取順序排序的結果」一致。此處的順序指快取內容本身的順序；回應順序由每次請求重新計算，回應順序的規則改變而快取內容不變時，不需改用新的版本後綴。
- **重疊期間的陳舊性**：明確失效只清除執行該操作的實例所屬版本的 key。新舊版本重疊期間，由舊版本實例建立活動或開關熱門搶購模式時，新版本 key 不會被明確清除，可能落後資料庫，最長為 `EventListTtlSeconds`，屬於「快取項目具備 TTL 安全網」Requirement 的既有陳舊上限，不另立例外。
- **v3 key 只會存有完整形狀且已排序的內容**：`query-cache:events:list:v3` 唯一的寫入者是新版本 `GetEventsHandler` 的未命中路徑，寫入值是從資料庫查詢、排序後轉成的完整 `EventDto` 列表；舊版本不寫入 v3。因此系統不在讀取時檢查形狀或順序。寫入 v3 的序列化結果 MUST 對每筆活動都包含 `SalesStartAtUtc` 與 `SalesEndAtUtc` 兩個屬性名稱，值為 null 時同樣寫出（不得以序列化設定省略 null 屬性），原因是兩欄位可合法為 null，省略後無法區分「值為 null」與「缺欄位」。日後 v3 的欄位組成或順序語意再改變時，依本 Requirement 改用新的版本後綴，不在 v3 內混存不同形狀。
- **新版本 MUST NOT 寫入或清除其他版本的 key**：這是回滾契約的前提，保證舊版本 key 內只會有舊版本寫入的內容。
- **回滾**（部署回本變更前的執行檔；資料庫不變）：
  - 舊版本依其既有規格只讀寫、只清除自身版本的 key（`query-cache:events:list:v2`）；本變更不修改舊版本。
  - v2 key 可能落後資料庫的範圍：新版本運行期間的異動不清除 v2 key，但新版本也不寫入它，因此回滾當下該 key 只可能殘留舊版本在重疊期間最後一次寫入的項目，最長在該次寫入後 `EventListTtlSeconds` 內過期；舊版本全部停止超過 `EventListTtlSeconds` 後才回滾時，該 key 必然不存在，回滾後第一次查詢即讀資料庫。此上限與「快取項目具備 TTL 安全網」Requirement 相同，不另立例外。
  - v3 key 的殘留項目不主動清除：舊版本不讀取它，由 TTL 自然過期。
  - 驗證分工：舊版本的行為由其自身既有測試涵蓋；本變更的自動化測試驗證新版本這一側的前提（QC-EVT-VER-001～005）；實際回滾以部署演練驗證，不屬自動化測試範圍。

#### Scenario: QC-EVT-VER-001 新版本不讀取舊版本 key 的內容
- **WHEN** 無後綴的舊版本 key `query-cache:events:list` 與 `query-cache:events:list:v2` 存有未排序的活動列表，`query-cache:events:list:v3` 不存在，呼叫 `GET /api/events`
- **THEN** 系統查詢資料庫，回傳依排序規則切出的頁面，將依快取順序排序的完整列表寫入 `query-cache:events:list:v3`；兩個舊版本 key 的內容不被讀取、修改或清除

#### Scenario: QC-EVT-VER-002 新版本的明確失效只清除自身版本 key
- **WHEN** `query-cache:events:list`、`query-cache:events:list:v2` 與 `query-cache:events:list:v3` 皆存在，已切換至 Approved Organizer 的使用者成功建立一場新活動，或成功切換自己名下活動的熱門搶購模式
- **THEN** 每一種操作後系統皆清除 `query-cache:events:list:v3`，`query-cache:events:list` 與 `query-cache:events:list:v2` 保持不變

#### Scenario: QC-EVT-VER-003 新版本不寫入舊版本 key
- **WHEN** `query-cache:events:list` 與 `query-cache:events:list:v2` 皆不存在，新版本依序處理：`GET /api/events`（未命中）、`GET /api/events`（命中）、建立活動、開關某活動的熱門搶購模式、再次 `GET /api/events`
- **THEN** 整個過程中 `query-cache:events:list` 與 `query-cache:events:list:v2` 始終不存在

#### Scenario: QC-EVT-VER-004 v2 key 寫入完整形狀內容
- **WHEN** `query-cache:events:list:v3` 不存在，資料庫有一場設定販售期間的活動與一場兩欄位皆為 null 的活動，呼叫 `GET /api/events`
- **THEN** 系統查詢資料庫並寫入 `query-cache:events:list:v3`；該 key 的原始內容中，兩場活動都包含 `SalesStartAtUtc` 與 `SalesEndAtUtc` 屬性，設定者的值與資料庫相同，未設定者的值為 null（屬性存在、未被省略）

#### Scenario: QC-EVT-VER-005 v3 key 寫入已排序的完整列表
- **WHEN** `query-cache:events:list:v3` 不存在，資料庫有多場活動（含建立時間為 null 者與建立時間相同者），呼叫 `GET /api/events`（任意 `page`／`pageSize`）
- **THEN** 寫入 `query-cache:events:list:v3` 的是全部活動（不因請求的頁碼而只含該頁），順序為建立時間新到舊、建立時間為 null 者排最後、再依活動 Id 升冪
