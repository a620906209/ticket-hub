## MODIFIED Requirements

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
