# purchase-queue Specification

## Purpose
TBD - created by change rate-limiting-queue. Update Purpose after archive.

## Requirements

### Requirement: 買家可加入活動的購票排隊
系統 SHALL 提供已登入會員加入指定活動排隊的端點 `POST /api/events/{id}/queue/entries`；僅限該活動 `IsQueueModeEnabled = true` 時可加入，`IsQueueModeEnabled = false` 的活動 MUST 拒絕加入請求（回傳 `409 Conflict`）。活動 Id 不存在時 MUST 回傳 `404 Not Found`。此端點只要求已登入（比照既有 `POST /api/orders` 的 `[Authorize]`），不限制會員角色——`MemberRole.Member` 與 `MemberRole.Admin` 皆可呼叫。排隊紀錄綁定的會員身份 MUST 完全取自呼叫者的 JWT Claims，不接受請求 Body 或任何其他輸入指定/覆寫為其他會員 Id。

**加入排隊請求 MUST 附帶驗證碼 token 與使用者填寫的驗證碼文字，系統 SHALL 先呼叫 `captcha-verification` 能力驗證兩者，驗證失敗時 MUST 拒絕加入排隊（不執行下述任何查詢或交易），回傳明確的驗證錯誤。此檢查在**每一次呼叫 `POST /api/events/{id}/queue/entries`（加入排隊 HTTP 請求）時都執行一次，不論該次請求最終是否真的建立新紀錄**——即使是 PQ-JOIN-002 這種因既有進行中紀錄而回傳既有紀錄（不建立新紀錄）的 idempotent 路徑，仍須先通過驗證碼才會執行下述任何查詢（含判斷是否已有進行中紀錄），不得倒過來先查詢再決定要不要驗證；查詢排隊狀態端點（`GET`，輪詢用途）不受影響、不需要驗證碼。

系統資料庫層 MUST 保證同一會員對同一活動同時最多只有一筆進行中（`Waiting` 或未逾時 `Admitted`）的排隊紀錄。加入排隊的處理 MUST 在單一交易內完成以下判斷，確保「逾時後可重新加入」與「唯一性約束」兩者不互相矛盾：
1. 鎖定並查詢該會員在該活動目前「進行中」（`Status IN (Waiting, Admitted)`）的紀錄（依唯一性約束，最多一筆）
2. 若查得一筆且狀態為 `Admitted` 但已逾時（`AdmissionExpiresAtUtc <= 目前時間`）：系統 MUST 先將該筆紀錄轉為 `Expired` 並與後續操作一起提交，視同「查無進行中紀錄」繼續下一步——這一步是必要的，因為「已逾時」只是查詢時的推導結果，資料庫的唯一性約束只認實際落地的 `Status` 欄位，若不先把它寫成 `Expired`，該筆逾時紀錄仍會佔用約束名額，導致同一會員的重新加入請求被自己過去的逾時紀錄擋下
3. 若查得一筆且仍為 `Waiting` 或未逾時的 `Admitted`：回傳該筆既有紀錄，不建立新紀錄（Idempotent）
4. 若查無進行中紀錄（原本就沒有，或第 2 步剛轉為 `Expired`）：建立一筆新的 `Waiting` 紀錄

已逾時（`Expired`）或已完成（`Completed`）的歷史紀錄不影響重新加入，會員可在資格逾時或完成後對同一活動再次加入排隊，產生新的一筆紀錄。新加入的排隊紀錄初始狀態為 `Waiting`，依加入時間先後排序。

即使上述交易內已先做了鎖定查詢，仍可能有另一個完全獨立的加入排隊請求，在本次交易查詢「查無進行中紀錄」之後、提交之前，也各自判斷「查無進行中紀錄」並嘗試建立新紀錄——此時資料庫的唯一性約束會讓其中一個提交失敗。系統 MUST 明確處理這種提交衝突：偵測到違反唯一性約束時，MUST NOT 讓該次請求以未預期錯誤（如 500）結束；系統 SHALL 改為重新查詢該會員目前進行中的紀錄並回傳，讓兩個並發請求最終都成功、且回傳同一筆紀錄的 Id。若重新查詢仍查無進行中紀錄（極端情況），系統 SHALL 至多重試一次完整的加入流程，仍失敗則回傳明確、可觀察的錯誤，不得無限重試、不得靜默失敗。

#### Scenario: PQ-JOIN-001 首次加入排隊
- **WHEN** 已登入會員對已開啟熱門搶購模式的活動首次呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統建立一筆 `Waiting` 狀態的排隊紀錄，記錄加入時間

#### Scenario: PQ-JOIN-002 重複加入排隊
- **WHEN** 已登入會員對同一活動已有 `Waiting` 或未逾時的 `Admitted` 排隊紀錄，再次呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳既有的排隊紀錄，不建立新紀錄

#### Scenario: PQ-JOIN-003 資格逾時後重新加入排隊
- **WHEN** 已登入會員先前在該活動的排隊紀錄狀態為 `Admitted` 但已超過入場逾時時間（尚未被背景服務標記為 `Expired`），會員再次對同一活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統將原本的紀錄轉為 `Expired`，並在同一次處理中建立一筆新的 `Waiting` 狀態排隊紀錄，加入時間為本次呼叫的時間；不因該筆逾時紀錄仍在資料庫中而拒絕本次加入

#### Scenario: PQ-JOIN-004 兩個請求同時首次加入排隊
- **WHEN** 已登入會員對同一活動、尚無任何排隊紀錄，幾乎同時送出兩次加入排隊請求，皆各自提供正確的驗證碼
- **THEN** 系統最終只留存一筆進行中的排隊紀錄，兩次請求皆成功回應且回傳同一筆紀錄的 Id，不產生重複紀錄、不回傳非預期錯誤

#### Scenario: PQ-JOIN-005 對未開啟熱門搶購模式的活動加入排隊
- **WHEN** 已登入會員對 `IsQueueModeEnabled = false` 的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統 MUST 拒絕，回傳 `409 Conflict`，不建立排隊紀錄

#### Scenario: PQ-JOIN-006 對不存在的活動加入排隊
- **WHEN** 已登入會員對不存在的活動 Id 呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 `404 Not Found`

#### Scenario: PQ-JOIN-007 Admin 角色帳號也可加入排隊
- **WHEN** 已登入且角色為 `Admin` 的帳號，對已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統依一般會員的既定規則處理，成功建立排隊紀錄，不因呼叫者角色為 `Admin` 而拒絕

#### Scenario: PQ-JOIN-008 未登入呼叫加入排隊
- **WHEN** 未登入的使用者呼叫加入排隊端點
- **THEN** 系統 MUST 拒絕，不建立排隊紀錄

#### Scenario: PQ-JOIN-009 排隊紀錄的會員身份一律取自 JWT
- **WHEN** 已登入會員呼叫加入排隊端點，並提供正確的驗證碼
- **THEN** 系統建立的排隊紀錄，其 `MemberId` 為呼叫者 JWT Claims 中的會員 Id，不受請求中任何其他輸入影響（端點本身也不接受帶入會員 Id 的參數）

#### Scenario: CAPTCHA-QUEUE-001 驗證碼錯誤時拒絕加入排隊，不執行任何查詢或交易
- **WHEN** 已登入會員對已開啟熱門搶購模式的活動呼叫加入排隊，但驗證碼文字與對應 token 的正確答案不符
- **THEN** 系統 MUST 拒絕加入排隊，回傳驗證碼錯誤的驗證錯誤，不查詢或鎖定該會員既有的排隊紀錄、不建立任何新紀錄

#### Scenario: CAPTCHA-QUEUE-002 未提供驗證碼 token 或文字時拒絕加入排隊
- **WHEN** 加入排隊請求缺漏驗證碼 token 或使用者填寫的驗證碼文字任一欄位
- **THEN** 系統回傳 400 驗證錯誤，不建立排隊紀錄，不呼叫驗證碼核對邏輯

#### Scenario: CAPTCHA-QUEUE-003 查詢排隊狀態端點不需要驗證碼
- **WHEN** 已登入會員呼叫查詢自己排隊狀態的端點（輪詢用途）
- **THEN** 系統正常回應查詢結果，不要求提供任何驗證碼 token 或文字

### Requirement: 買家可查詢自己的排隊狀態
系統 SHALL 提供已登入會員查詢自己在指定活動排隊狀態的端點 `GET /api/events/{id}/queue/entries/me`；活動 Id 不存在時回傳 `404 Not Found`。比照加入排隊端點，此端點只要求已登入、不限制角色，且只回傳呼叫者本人（依 JWT Claims 判斷）的排隊紀錄，不支援查詢或代入其他會員 Id（端點路徑 `/me` 即代表僅限本人）。查詢時，系統只在該會員對該活動狀態為 `Waiting`／`Admitted`／`Expired` 的紀錄中取加入時間最新的一筆作為代表；查無此範圍內的紀錄時（含從未加入，或僅有的歷史紀錄皆為 `Completed`）回傳「尚未加入排隊」狀態，即使該會員過去對此活動曾有 `Completed` 的歷史紀錄，也視為可重新加入排隊。狀態為 `Waiting` 時，回應 SHALL 包含目前排在自己之前的等待人數（依 `JoinedAtUtc ASC, Id ASC` 排序後，早於自己的 `Waiting` 紀錄數，此計算 **完全透過 Postgres 查詢完成，不經過 Redis**，見下方精確化說明）；狀態為 `Admitted` 且未逾時時，回應 SHALL 標示已可送出訂單；狀態為 `Expired` 時，回應 SHALL 標示入場名額已逾時。此端點為查詢操作，MUST 於查詢當下依 `AdmissionExpiresAtUtc` 與目前時間比對即時推導是否已逾時（比照既有訂單逾時「查詢時推導」的既定慣例），不得只依賴背景服務尚未執行完成的 `Expired` 標記——資料庫紀錄狀態仍為 `Admitted` 但已超過 `AdmissionExpiresAtUtc` 時，查詢回應 SHALL 視為已逾時，不落地寫回 `Expired`（落地寫回由背景服務或下一次加入排隊時的自我修復流程處理，維持單一寫入來源）。

回應 SHALL 額外附帶 `queueModeEnabled` 欄位，反映該活動當下的 `Event.IsQueueModeEnabled`，讓前端在每次輪詢排隊狀態時，能一併得知活動是否仍處於熱門搶購模式，不需另外呼叫活動列表 API 確認——買家在排隊等待畫面（`Waiting`）停留期間，若活動所屬 Organizer 的成員將該活動的熱門搶購模式關閉，前端的下一次輪詢即可從 `queueModeEnabled = false` 得知，據以停止排隊流程、開放正常購票操作（見 `buyer-web-ui` 能力）；若已在 `Waiting` 或 `Admitted` 但 `IsQueueModeEnabled` 已被關閉，回應的排隊狀態欄位（`status`／`waitingCount` 等）SHALL 仍依實際紀錄內容如實回傳，由前端依 `queueModeEnabled` 決定是否據以停止排隊流程，後端本身不因 `IsQueueModeEnabled = false` 而改變這筆排隊紀錄的狀態或提前清理。

**排序一致性範圍精確化**：本 Requirement 的 Handler「目前排在自己之前的等待人數」持續透過純 Postgres 查詢（`JoinedAtUtc ASC, Id ASC`）計算，未改用 Redis。但 `PQ-ADMIT-004`／`PQ-ADMIT-005` 已將入場推進機制的同毫秒 tie-break 改為 Redis member 字串順序，與本 Requirement 使用的 `Id ASC` 不保證一致——這代表在極少數「多筆紀錄 `JoinedAtUtc` 完全相同」的情況下，本查詢回報的「前方等待人數排名」與入場推進機制實際採用的順序可能有微小偏差（僅限同毫秒紀錄彼此之間，不影響與非同毫秒紀錄的相對順序，也不影響「不超額入場」等 MUST 級保證）。此為 `purchase-queue-redis-admission` 改動範圍內、誠實記錄的已知限制，不修正本 Requirement 的計算方式（修正需要讓此查詢也改用 Redis）。

#### Scenario: PQ-STATUS-001 查詢時即時推導已逾時但尚未被背景服務標記的紀錄
- **WHEN** 已登入會員查詢自己的排隊狀態，該筆紀錄的資料庫狀態仍為 `Admitted`，但 `AdmissionExpiresAtUtc <=` 目前時間（背景服務尚未執行下一輪推進）
- **THEN** 系統回應視為已逾時狀態，不因資料庫紀錄尚未被背景服務改寫為 `Expired` 而回傳「已可送出訂單」

#### Scenario: PQ-STATUS-002 查詢等待中的排隊狀態
- **WHEN** 已登入會員查詢自己狀態為 `Waiting` 的排隊紀錄
- **THEN** 系統回傳 `Waiting` 狀態與目前前方等待人數

#### Scenario: PQ-STATUS-003 查詢已入場的排隊狀態
- **WHEN** 已登入會員查詢自己狀態為 `Admitted` 且尚未逾時的排隊紀錄
- **THEN** 系統回傳已入場狀態，標示可送出訂單

#### Scenario: PQ-STATUS-004 查詢已逾時的排隊狀態
- **WHEN** 已登入會員查詢自己狀態為 `Admitted` 但已超過入場逾時時間的排隊紀錄
- **THEN** 系統回傳已逾時狀態

#### Scenario: PQ-STATUS-005 查詢尚未加入排隊的活動
- **WHEN** 已登入會員查詢自己在某活動的排隊狀態，但從未加入過排隊
- **THEN** 系統回傳「尚未加入排隊」狀態

#### Scenario: PQ-STATUS-006 查詢時僅有已完成的歷史紀錄
- **WHEN** 已登入會員對某活動僅有的排隊紀錄狀態為 `Completed`（過去已成功透過排隊建立訂單），此後未再加入排隊
- **THEN** 系統回傳「尚未加入排隊」狀態，而非回報已完成或錯誤

#### Scenario: PQ-STATUS-007 查詢不存在的活動的排隊狀態
- **WHEN** 已登入會員以不存在的活動 Id 查詢排隊狀態
- **THEN** 系統回傳 `404 Not Found`

#### Scenario: PQ-STATUS-008 查詢回應附帶當下的 queueModeEnabled
- **WHEN** 已登入會員查詢自己在某活動的排隊狀態，該活動的 `IsQueueModeEnabled` 於查詢當下為 `false`（例如活動所屬 Organizer 的成員已在該會員排隊等待期間關閉熱門搶購模式）
- **THEN** 系統回應的 `queueModeEnabled` 欄位為 `false`，排隊紀錄本身的狀態（如仍為 `Waiting`）如實回傳、不因活動已關閉熱門搶購模式而被清理或竄改

### Requirement: 排隊入場名額依先後順序推進，且有名額上限
系統 SHALL 以週期性背景處理，針對每個 `IsQueueModeEnabled = true` 的活動，計算目前有效入場名額（**定義為狀態恰為 `Admitted` 且未逾時的紀錄數**——一筆紀錄只要離開 `Admitted` 狀態（轉為 `Completed` 或 `Expired`），即刻不再計入有效入場名額，不論轉出的原因或時間點）與設定的上限值；有剩餘名額時，依 `JoinedAtUtc ASC`（由舊到新）依序將 `Waiting` 紀錄推進為 `Admitted` 並設定入場逾時時間，直到補滿上限或無更多 `Waiting` 紀錄。同一活動的名額計算與推進 MUST 具備原子性，不得因併發處理而超額入場。已入場但超過入場逾時時間仍未完成訂單的紀錄，系統 SHALL 標記為 `Expired`，該名額自狀態轉換的當下起不再計入有效名額，供下一輪推進使用。

**Tie-break 契約變更（因 `purchase-queue-redis-admission` 改動而修改，取代原先的 `Id ASC`）**：`JoinedAtUtc` 完全相同的多筆紀錄之間的推進順序，由原先的「`Id ASC`（Postgres `uuid` 型別比較規則）」改為「Redis `waiting` zset member 字串（`entryId` 的 `Guid` 標準字串表示）的 lexicographic 順序」——這是正式的契約修改，不是實作細節。此變更僅影響 `JoinedAtUtc` 精確到毫秒完全相同的紀錄彼此間的相對順序，MUST 仍保持排序結果穩定、可重現（同一組輸入每次得出相同順序），不影響與其他非同毫秒紀錄的相對順序，也不影響「不超額入場」「不遺漏」等 MUST 級保證。

#### Scenario: PQ-ADMIT-001 有剩餘名額時推進等待中的排隊
- **WHEN** 某活動目前有效入場名額未達上限，且存在 `Waiting` 狀態的排隊紀錄
- **THEN** 系統依 `JoinedAtUtc ASC` 排序最前的 `Waiting` 紀錄開始，依序推進為 `Admitted`，直到補滿上限或無更多等待紀錄

#### Scenario: PQ-ADMIT-002 名額已滿時不推進
- **WHEN** 某活動目前有效入場名額已達上限
- **THEN** 系統不將任何 `Waiting` 紀錄推進為 `Admitted`，維持其等待狀態

#### Scenario: PQ-ADMIT-003 入場逾時釋放名額
- **WHEN** 某筆 `Admitted` 排隊紀錄已超過入場逾時時間，且該筆紀錄對應的訂單未完成建立
- **THEN** 系統將該紀錄標記為 `Expired`，釋放的名額於下一輪推進提供給依 `JoinedAtUtc ASC` 排序最前的 `Waiting` 紀錄

#### Scenario: PQ-ADMIT-004 併發推進不超額入場
- **WHEN** 背景處理同時間針對同一活動計算名額與推進排隊
- **THEN** 系統 MUST 確保同一活動同時只有一個推進決策真正生效並寫入排隊紀錄，最終有效入場名額不超過設定上限。**機制說明（因 `purchase-queue-redis-admission` 改動而更新，取代原先依賴 Postgres `PurchaseQueueRepository.GetForAdmissionAsync` 批次悲觀鎖的論證；此處不涉及 `IEventRepository.GetForUpdateAsync`——後者用於 Queue Mode 切換的線性化）**：入場推進的互斥與決策改由 Redis Lua Script 的原子執行提供——Redis 對單一 Script 的執行為單執行緒、序列化，即使多個背景服務實例重疊呼叫推進邏輯（見 `purchase-queue-leader-election` 能力，分散式鎖租約到期時可能發生重疊呼叫），Redis 仍保證同一時刻只有一個 Script 執行在修改同一活動的排隊資料，後一次執行必定讀到前一次執行後的最新狀態，不會重複推進、不會超額。推進決策確定後才批次寫回 Postgres 持久化，此寫回動作不需要（也不依賴）`PurchaseQueueRepository.GetForAdmissionAsync` 悲觀鎖，但 MUST 為**條件式寫回**（`WHERE Id = entryId AND Status = 期望的前置狀態`，以 `Status` 欄位本身作為版本判定依據），確保被延遲或重試的寫回不會覆寫已經流轉到更新狀態的紀錄。逾時清除與新推進兩份決策清單 MUST 分開批次寫回（逾時→`Expired`、推進→`Admitted`），任一清單寫回失敗 MUST NOT 混用另一清單的補償方式（見 `purchase-queue-leader-election` 能力對應 Requirement）

**Lua Script 對跨集合重複推進的下游防禦（見 `purchase-queue-leader-election` 能力 `PQLE-REBUILD-005`）**：一致性校正機制的 gap-fill 決策與其實際寫入之間存在時間差，理論上仍可能讓同一個 entryId 短暫同時存在於 `waiting` 與 `admitted` 兩個鏡像。入場推進 Lua Script 從 `waiting` 彈出候選 entryId、寫入 `admitted` 前，MUST 先確認該 entryId 是否已存在於 `admitted` 鏡像；已存在者 MUST 只視為清除其 `waiting` 端殘留，不得計入本輪新推進名單、不得重設其既有的入場逾時時間，並繼續從 `waiting` 補取下一位候選，直到補滿名額或無更多候選（見 `PQ-ADMIT-007`）。

**入場逾時時間的計算基準**：Script 使用的「目前時間」與「設定入場逾時時間」的計算基準，MUST 是「實際呼叫入場推進 Lua Script 當下」取得的時間，不得沿用同一輪推進流程中、在此之前執行的一致性校正步驟開始前所取得的舊時間戳——校正本身可能耗時，若沿用舊時間戳計算入場逾時時間，會讓實際入場者拿到的有效入場視窗短於設計的入場逾時秒數。

#### Scenario: PQ-ADMIT-005 同毫秒加入的紀錄，推進順序具確定性與可重現性
- **WHEN** 兩筆以上排隊紀錄的 `JoinedAtUtc` 精確到毫秒完全相同，且都在 `Waiting` 狀態等待推進
- **THEN** 系統依這些紀錄的 `entryId` 字串 lexicographic 順序決定彼此的相對推進順序，同一組輸入的推進結果每次執行都相同（確定性、可重現），此順序不要求與 Postgres `Id ASC` 一致

#### Scenario: PQ-ADMIT-007 已入場的 entry 因鏡像暫時不一致被重複選中時，不重設其入場逾時
- **WHEN** 入場推進 Lua Script 從 `waiting` 彈出某 entryId 作為候選，但該 entryId 因一致性校正機制的暫時性不一致（見 `purchase-queue-leader-election` 能力 `PQLE-REBUILD-005` 的修正說明）已經存在於 `admitted` 鏡像
- **THEN** 系統 MUST NOT 將此 entryId 計入本輪新推進名單、MUST NOT 重設其既有的入場逾時時間，只清除其在 `waiting` 鏡像的殘留成員，並繼續從 `waiting` 補取下一位候選，直到補滿名額或無更多候選

#### Scenario: PQ-ADMIT-006 持有推進決策的程序於寫回 Postgres 前中止或延遲，名額由校正機制安全補完
- **WHEN** 某筆 `Waiting` 紀錄已被 Redis 的原子操作決定推進為 `Admitted`，但執行該決策的程序在對應的 Postgres `UPDATE` 完成前中止（例如程序當機）或被長時間延遲，且超過放棄判定的寬限時間
- **THEN** 系統 MUST 由下一次執行的一致性校正機制（見 `purchase-queue-leader-election` 能力對應 Requirement）以條件式 `UPDATE`（`WHERE Id = entryId AND Status = 'Waiting'`）代為完成該筆紀錄的落地，不重新競爭推進資格、不因程序中止而永久遺漏這個名額；若原程序其實已經成功寫入（延遲而非真正中止），這次條件式 `UPDATE` MUST 為 0 列受影響的安全 no-op，MUST NOT 覆寫該紀錄後續已經流轉到的任何更新狀態（例如已被標記 `Completed` 或 `Expired`）

### Requirement: 等待中的排隊紀錄沒有自身逾時機制
`Waiting` 狀態的排隊紀錄 SHALL NOT 因等待時間長短而自動失效或被清理；只有在被背景推進機制依序推進為 `Admitted` 後才會開始計算入場逾時。系統 MUST 保證同一活動的 `Waiting` 紀錄之間的推進順序恆依 `JoinedAtUtc ASC` 由舊到新（同毫秒 tie-break 見「排隊入場名額依先後順序推進」Requirement 的契約變更），不因等待過久而被跳過或重新排序。

#### Scenario: PQ-WAIT-001 長時間等待不會被自動清理
- **WHEN** 某筆 `Waiting` 排隊紀錄已等待相當長的時間，但活動仍持續有其他 `Admitted` 名額被 `Completed`／`Expired` 釋放
- **THEN** 系統依然依 `JoinedAtUtc ASC` 順序（含同毫秒 tie-break 規則）將其推進為 `Admitted`，不因等待時間過長而跳過或標記為 `Expired`

### Requirement: 入場名額上限、逾時時間與推進間隔須為正數設定
系統 SHALL 在啟動時驗證排隊機制的設定值（`MaxConcurrentAdmittedBuyers`、`AdmissionTtl`、`PollingInterval`）皆為正數；任一值設定為 0 或負數，會導致開啟熱門搶購模式的活動永遠無人能入場、或背景推進機制無法有效運作（買家全數卡在 `Waiting`，形同下單功能完全失效），MUST 在應用程式啟動時 fail-fast 阻止啟動，不允許以無效設定值靜默運作。

#### Scenario: PQ-CONFIG-001 設定值為正數時正常啟動
- **WHEN** `MaxConcurrentAdmittedBuyers`、`AdmissionTtl`、`PollingInterval` 皆設定為正數
- **THEN** 應用程式正常啟動

#### Scenario: PQ-CONFIG-002 設定值為 0 或負數時啟動失敗
- **WHEN** `MaxConcurrentAdmittedBuyers`、`AdmissionTtl` 或 `PollingInterval` 任一被設定為 0 或負數
- **THEN** 應用程式啟動時 MUST 失敗，不得以此設定值繼續運作

### Requirement: 建立訂單成功後標記排隊紀錄為已完成，名額即時釋放
系統 SHALL 在買家透過已入場（`Admitted` 且未逾時）的排隊資格成功建立訂單後，於建立訂單的同一次資料庫交易內，將對應的排隊紀錄標記為 `Completed`；依「排隊入場名額依先後順序推進」需求對有效名額的定義，該筆紀錄的狀態一離開 `Admitted`，即刻不再計入有效名額——名額在交易提交的當下即視為釋放，供下一輪背景推進使用，不需等待該紀錄原本的 `AdmissionExpiresAtUtc` 到期。「標記完成」的判斷（該會員當下是否仍持有有效的 `Admitted` 資格）MUST 在與座位/庫存鎖定相同的交易內重新確認，避免發生「檢查時資格有效、實際扣減時資格已被背景服務標記逾時」的競態。

**條件式收斂例外**：Postgres 交易本身仍在 commit 當下就把紀錄標記為 `Completed`，這部分不變。但「名額隨即可供下一位使用」這件事，在入場推進機制改為依賴 Redis `admitted` 鏡像（見 `PQ-ADMIT-004` 機制說明）後，實際上依賴交易 commit 後對 Redis 鏡像的 best-effort 同步動作（見 `purchase-queue-leader-election` 能力 `PQLE-REBUILD-004`）。該同步動作正常情況下與交易 commit 幾乎同時完成，名額依然即時釋放；僅在該同步動作失敗（例如 Redis 當下不可用）時，名額釋放會延遲到 **Redis 恢復連線後、下一次成功取得鎖且處理到該活動的一致性校正**偵測並修復為止（精確邊界見 `purchase-queue-leader-election` 能力對應 Requirement 的說明：鎖競爭不構成額外延遲，因為持鎖實例的該輪校正涵蓋全部活動；但單輪內個別活動的處理失敗會被隔離，不影響其他活動——若 Redis 持續故障，此延遲會持續到 Redis 恢復為止，不是固定的輪詢次數）。**契約語意（見 `purchase-queue-leader-election` 能力 design.md Decision 6「契約語意的明確選擇」）**：本保證採 **eventual consistency** 語意，不是「有界修復」語意——系統 MUST 保證「只要 Redis 最終恢復連線、且存在至少一次成功處理到本活動的校正執行，該次執行 MUST 完成收斂」，且 MUST NOT 因本設計自身的邏輯（例如不必要的重試上限或退避）額外拖延收斂；但若 Redis 本身永久不可用，名額釋放確實會跟著永久延遲——這是外部依賴故障的直接後果，不是本設計能夠迴避、也不是本 Requirement 承諾要迴避的情況。

#### Scenario: PQ-COMPLETE-001 成功建立訂單後標記排隊紀錄完成
- **WHEN** 已入場（`Admitted` 且未逾時）的會員成功建立訂單
- **THEN** 系統在同一交易內將該筆排隊紀錄標記為 `Completed`；Redis 鏡像同步動作正常成功時，於交易提交後的下一輪背景推進即可將名額提供給下一位等待者，不需等待原本的入場逾時時間（同步失敗時的條件式收斂例外見 `PQ-COMPLETE-003`）

#### Scenario: PQ-COMPLETE-002 名額於交易提交後立即可供下一位使用
- **WHEN** 某活動的有效入場名額已達上限，其中一筆 `Admitted` 紀錄因成功建立訂單而在交易內轉為 `Completed`，且交易提交後對 Redis 鏡像的同步動作正常成功
- **THEN** 該筆紀錄轉為 `Completed` 後，有效入場名額隨即減少一筆，下一輪背景推進得以將名額提供給最早的 `Waiting` 紀錄，不受該筆紀錄原訂的 `AdmissionExpiresAtUtc` 影響

#### Scenario: PQ-COMPLETE-003 Redis 鏡像同步失敗時，名額釋放延遲至 Redis 恢復後的校正完成
- **WHEN** 某筆 `Admitted` 紀錄因成功建立訂單而在交易內轉為 `Completed`，但交易提交後對 Redis `admitted` 鏡像的同步動作失敗（例如 Redis 當下不可用）
- **THEN** 該筆紀錄在 Postgres 的狀態立即為 `Completed`（不受影響），但 Redis 端的有效名額計算短暫仍計入這筆紀錄，直到 **Redis 恢復連線後、下一次成功執行的一致性校正**（`purchase-queue-leader-election` 能力 `PQLE-REBUILD-004`，精確邊界見該能力「Redis 不可用時的降級行為」Requirement 的說明，涵蓋鎖競爭、持鎖實例中止、校正本身逾時三個因素——本 Scenario 與 `PQLE-REBUILD-004` 共用同一套邊界定義，不各自表述）偵測到該筆紀錄已為 `Completed` 並從 `admitted` 鏡像移除，名額才實際釋放；若 Redis 持續故障，或取得鎖的實例在處理到本活動前即中止、或該輪只處理了部分活動，此延遲會持續到「真正處理到本活動且該次 `ZREM` 實際執行成功」的校正為止，不是固定的輪詢次數。**契約語意（eventual consistency，非「有界修復」，見 design.md Decision 6「契約語意的明確選擇」）**：系統 MUST 保證「只要 Redis 最終恢復連線、且存在至少一次成功處理到本活動的校正執行，該次執行 MUST 完成收斂」，且 MUST NOT 因本設計自身邏輯額外拖延收斂；若 Redis 本身永久不可用，名額釋放確實會跟著永久延遲，這是外部依賴故障的直接後果，不是本 Scenario 承諾要迴避的情況。**重試與觀測性（見 design.md Decision 8 的重試與升級策略，本 Scenario 沿用同一套定義）**：系統不設重試次數上限、不需要人工介入即可自動收斂（每一輪校正本身即是一次自動重試）；同一筆紀錄連續多輪仍無法完成清除時，MUST 將對應 log 從 Warning 升級為 Error 以利可觀測性，但升級本身不影響、不中止重試

### Requirement: 已切換至一個 Approved Organizer 的成員可針對自己名下活動開關熱門搶購模式
系統 SHALL 提供後台端點 `PATCH /api/admin/events/{id}/queue-mode`，Body 為 `{ "enabled": bool }`，允許 Access Token 帶有效 `OrganizerId` claim（即已切換至一個 Approved Organizer）的使用者開啟或關閉指定活動的「熱門搶購模式」（`Event.IsQueueModeEnabled`）；未帶該 claim 呼叫 MUST 被拒絕（`403`），未登入呼叫 MUST 被拒絕（`401`），皆不變更任何活動狀態。`enabled` 欄位缺漏或非 boolean 時 MUST 回傳 `400` 驗證錯誤，不變更活動狀態；活動 Id 不存在時 MUST 回傳 `404`。系統 SHALL 在確認活動存在後，額外核對該活動的 `OrganizerId` 是否等於呼叫端目前 Organizer，不一致時 MUST 視同活動不存在（`404`），不得回傳 `403`、不得變更任何活動狀態；此 404 的回應 body MUST 與活動不存在時逐字相同（含錯誤訊息），不得另寫可區分的訊息——避免已核准的 Organizer 成員對其他 Organizer 名下的活動開關熱門搶購模式，或藉由不同的錯誤結果得知「這個活動存在、只是不屬於自己」。此授權同樣適用 `RequireOrganizerContext` Policy 不即時查表的既知取捨（見 `organizer-management` 能力與 `event-management` 能力 `EVT-AUTHZ-004`）：Organizer 被停權後，其成員手上停權前已核發、尚未過期的 Access Token，在自然到期前仍可開關該 Organizer 名下活動的熱門搶購模式；延遲上限為 `AccessTokenExpirationMinutes`，停權後的換發與切換由 `organizer-management` 能力立即阻擋。成功時 HTTP 回應 MUST 為 `204 No Content`（比照既有 `PATCH /api/admin/tickets/{id}/redeem` 的回應慣例，不回傳 body）。活動的熱門搶購模式預設為關閉，不影響既有活動的既定下單行為。

#### Scenario: PQ-ADMIN-001 開啟熱門搶購模式
- **WHEN** 已切換至一個 Approved Organizer 的使用者對自己名下活動呼叫開啟熱門搶購模式
- **THEN** 系統將該活動的 `IsQueueModeEnabled` 設為 `true`

#### Scenario: PQ-ADMIN-002 關閉熱門搶購模式
- **WHEN** 已切換至一個 Approved Organizer 的使用者對自己名下、已開啟熱門搶購模式的活動呼叫關閉
- **THEN** 系統將該活動的 `IsQueueModeEnabled` 設為 `false`

#### Scenario: PQ-ADMIN-003 未帶 OrganizerId claim 嘗試開關熱門搶購模式
- **WHEN** 已登入但 Access Token 未帶 `OrganizerId` claim 的使用者（含一般 `Member`，以及角色為 `Admin` 但尚未切換 Organizer 者）呼叫開關熱門搶購模式端點
- **THEN** 系統回傳 403，不變更任何活動狀態

#### Scenario: PQ-ADMIN-003a 未登入嘗試開關熱門搶購模式
- **WHEN** 未登入的使用者呼叫開關熱門搶購模式端點
- **THEN** 系統回傳 401，不變更任何活動狀態

#### Scenario: PQ-ADMIN-004 請求 Body 完全缺漏 enabled 欄位
- **WHEN** 已切換至一個 Approved Organizer 的使用者對自己名下活動呼叫開關熱門搶購模式端點，請求 Body 為 `{}`（完全未包含 `enabled` 欄位）
- **THEN** 系統回傳 `400` 驗證錯誤，不變更任何活動狀態，不得將缺漏誤判為 `false` 並執行關閉

#### Scenario: PQ-ADMIN-005 對不存在的活動開關熱門搶購模式
- **WHEN** 已切換至一個 Approved Organizer 的使用者對不存在的活動 Id 呼叫開關熱門搶購模式端點
- **THEN** 系統回傳 `404 Not Found`

#### Scenario: PQ-ADMIN-006 請求明確指定 enabled 為 false
- **WHEN** 已切換至一個 Approved Organizer 的使用者對自己名下活動呼叫開關熱門搶購模式端點，請求 Body 為 `{ "enabled": false }`
- **THEN** 系統成功將該活動的 `IsQueueModeEnabled` 設為 `false`，視為與 PQ-ADMIN-004（完全缺漏）不同的兩種情形，不得混淆處理

#### Scenario: PQ-ADMIN-007 請求的 enabled 型別錯誤
- **WHEN** 已切換至一個 Approved Organizer 的使用者對自己名下活動呼叫開關熱門搶購模式端點，請求 Body 為 `{ "enabled": "false" }`（字串而非 boolean）
- **THEN** 系統回傳 `400`，不變更任何活動狀態

#### Scenario: PQ-ADMIN-008 對其他 Organizer 名下的活動開關熱門搶購模式
- **WHEN** 已切換至 Organizer A 的使用者對存在、但 `OrganizerId` 屬於 Organizer B 的活動呼叫開關熱門搶購模式端點
- **THEN** 系統 MUST 回傳 404，回應 body 與以不存在的活動 Id 呼叫時逐字相同（含錯誤訊息），不得回傳 403，不變更該活動的 `IsQueueModeEnabled`

#### Scenario: PQ-ADMIN-009 停權前已核發、尚未過期的 Access Token 於過期前仍可開關熱門搶購模式（已知延遲視窗，非缺陷）
- **WHEN** 某 Member 持有一組停權前核發、尚未過期、帶有 Organizer 的 `OrganizerId` claim 的 Access Token，該 Organizer 隨後被停權，該 Member 在未重新換發、未重新切換的情況下，對屬於該 Organizer 的活動呼叫開關熱門搶購模式端點
- **THEN** 系統 SHALL 依 `RequireOrganizerContext` Policy 的既定行為受理該請求並變更 `IsQueueModeEnabled`；延遲上限為 `AccessTokenExpirationMinutes`，換發或切換即被拒絕的負向路徑由 `organizer-management` 能力 `ORG-REFRESH-003`／`ORG-SUSPEND-001` 負責

### Requirement: 關閉熱門搶購模式後，既有排隊紀錄不主動清理
系統 SHALL 在活動的熱門搶購模式被關閉（`IsQueueModeEnabled = false`）後，停止對該活動的 `Waiting` 紀錄執行入場推進，但 MUST NOT 主動刪除或重置既有的 `PurchaseQueueEntry` 紀錄；`ticket-purchase` 能力的排隊資格檢查僅在活動 `IsQueueModeEnabled = true` 時執行，關閉後即不再檢查排隊資格。若之後重新開啟熱門搶購模式，系統 SHALL 依既有 `JoinedAtUtc ASC` 順序（含同毫秒 tie-break 規則）繼續推進尚未處理的 `Waiting` 紀錄，不重新排序或要求會員重新加入排隊。

#### Scenario: PQ-TOGGLE-001 關閉熱門搶購模式後既有 Waiting 紀錄停止推進
- **WHEN** 活動所屬 Organizer 的成員將已有多筆 `Waiting` 排隊紀錄的活動關閉熱門搶購模式
- **THEN** 背景推進機制不再處理該活動，既有排隊紀錄維持原狀態不被刪除，該活動的建立訂單請求不再檢查排隊資格

#### Scenario: PQ-TOGGLE-002 重新開啟熱門搶購模式後沿用既有排隊順序
- **WHEN** 活動所屬 Organizer 的成員將先前關閉、仍存有 `Waiting` 紀錄的活動重新開啟熱門搶購模式
- **THEN** 背景推進機制依既有 `JoinedAtUtc ASC` 順序（含同毫秒 tie-break 規則）繼續推進這些 `Waiting` 紀錄，不要求會員重新加入排隊、不重置加入時間

### Requirement: 需實名的活動加入排隊前買家須已登記實名
加入排隊端點 `POST /api/events/{id}/queue/entries` 處理時，若活動 `IsRealNameRequired = true` 而呼叫者尚未登記實名，系統 MUST 拒絕加入，不建立、不修改任何排隊紀錄（含不將逾時的 `Admitted` 紀錄轉為 `Expired`）。拒絕回應為 403，ProblemDetails `Title` 為 `RealNameRequired`。

- **檢查時機**：MUST 在驗證碼驗證通過、確認活動存在且已開啟熱門搶購模式之後，在開啟加入排隊交易之前。驗證碼仍是第一道檢查（既有規則「驗證碼先於任何查詢」不變）。
- **與 PQ-JOIN-002 的關係**：已有進行中紀錄的會員也同樣先經過此檢查。由於實名登記不可撤銷，已登記者不會因此被擋。
- **讀取來源**：以交易外讀到的活動判斷（活動不存在時既有流程已提前回 404，不會跳過檢查）。交易內鎖定重讀的活動 `IsRealNameRequired` 與交易外不同時，MUST 以非預期錯誤失敗（500），不建立或修改任何排隊紀錄。
- **定位**：此檢查只是提早告知；建立訂單時 `ticket-purchase` 能力的實名檢查才是最終把關。
- **不需實名的活動**：加入排隊行為與本次變更前完全一致。

#### Scenario: PQ-RN-JOIN-001 未登記實名的會員加入需實名活動排隊被拒
- **WHEN** 尚未登記實名的已登入會員，對 `IsRealNameRequired = true` 且已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 403、`Title = "RealNameRequired"`，不建立排隊紀錄

#### Scenario: PQ-RN-JOIN-002 已登記實名的會員可加入需實名活動排隊
- **WHEN** 已登記實名的會員，對 `IsRealNameRequired = true` 且已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統建立一筆 `Waiting` 排隊紀錄

#### Scenario: PQ-RN-JOIN-003 驗證碼錯誤時先回報驗證碼錯誤
- **WHEN** 尚未登記實名的會員，對需實名活動呼叫加入排隊，但驗證碼錯誤
- **THEN** 系統回報驗證碼錯誤（既有 `CaptchaInvalid` 行為），不回報 `RealNameRequired`

#### Scenario: PQ-RN-JOIN-004 不需實名的活動不受影響
- **WHEN** 尚未登記實名的會員，對 `IsRealNameRequired = false` 且已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統建立一筆 `Waiting` 排隊紀錄

#### Scenario: PQ-RN-JOIN-005 活動不存在時先回報找不到
- **WHEN** 尚未登記實名的會員，對不存在的活動 Id 呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳既有的 404，不回報 `RealNameRequired`

#### Scenario: PQ-RN-JOIN-006 未開啟熱門搶購模式時先回報衝突
- **WHEN** 尚未登記實名的會員，對 `IsRealNameRequired = true` 但 `IsQueueModeEnabled = false` 的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳既有的 409（未開啟熱門搶購模式），不回報 `RealNameRequired`

#### Scenario: PQ-RN-JOIN-007 兩次讀取的實名設定不一致時失敗
- **WHEN** 已登記實名的會員加入排隊；交易外讀到的活動 `IsRealNameRequired = false`，交易內鎖定重讀的同一活動為 true（以測試替身模擬不變量被破壞）
- **THEN** 系統以非預期錯誤失敗（500），不建立排隊紀錄

#### Scenario: PQ-RN-JOIN-008 兩次讀取不一致（交易外為需實名、交易內為不需實名）時同樣失敗
- **WHEN** 已登記實名的會員加入排隊；交易外讀到的活動 `IsRealNameRequired = true`，交易內鎖定重讀的同一活動為 false（以測試替身模擬不變量被破壞）
- **THEN** 系統以非預期錯誤失敗（500），不建立排隊紀錄

### Requirement: 加入排隊須在活動販售期間內
加入排隊端點 `POST /api/events/{id}/queue/entries` 處理時，若當下時間不在活動的實際販售期間 `[SalesStartAtUtc, SalesEndAtUtc ?? StartAtUtc)` 內（語意見 `event-management` 能力），系統 MUST 拒絕加入：
- 早於開賣時間：回 409，ProblemDetails `Title = "SalesNotOpen"`
- 已到或超過停售時間：回 409，`Title = "SalesClosed"`

拒絕時 MUST NOT 建立、回傳或修改任何排隊紀錄，包含不將逾時的 `Admitted` 紀錄轉為 `Expired`。沒有開賣前的預先等候室。

- **檢查時機**：
  - **交易外**：在驗證碼驗證通過、確認活動存在之後，熱門搶購模式檢查與實名檢查之前先檢查一次。驗證碼仍是第一道檢查。
  - **交易內**：以鎖定重讀的活動、交易內重新取得的當下時間，再檢查一次。這次為最終判斷，在熱門搶購模式重驗與任何排隊紀錄查詢或寫入之前執行。
  - 兩次結果不同是合法情形，以交易內為準，系統 MUST NOT 因此以非預期錯誤失敗。
- **與 PQ-JOIN-002 的關係**：已有進行中紀錄的會員，在販售期間外呼叫同樣被拒，不回傳既有紀錄。
- **不受影響**：查詢排隊狀態端點（`GET`）不檢查販售期間，且查詢本身 MUST NOT 新增、刪除或修改任何排隊紀錄，也 MUST NOT 新增、移除或改動 Redis `waiting`／`admitted` 鏡像的成員與 score（停售前後皆同）；入場推進服務不因停售而停止，被放行者建立訂單時由 `ticket-purchase` 能力的販售期間檢查把關。

#### Scenario: PQ-SALES-JOIN-001 開賣前加入排隊被拒
- **WHEN** 已登入會員對已開啟熱門搶購模式、`SalesStartAtUtc` 在當下時間之後的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 409、`Title = "SalesNotOpen"`，不建立排隊紀錄

#### Scenario: PQ-SALES-JOIN-002 停售後加入排隊被拒
- **WHEN** 已登入會員對已開啟熱門搶購模式、已停售的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 409、`Title = "SalesClosed"`，不建立排隊紀錄

#### Scenario: PQ-SALES-JOIN-003 販售期間內可加入排隊
- **WHEN** 已登入會員在販售期間內，對已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統建立一筆 `Waiting` 排隊紀錄

#### Scenario: PQ-SALES-JOIN-004 驗證碼錯誤時先回報驗證碼錯誤
- **WHEN** 會員對尚未開賣的活動呼叫加入排隊，但驗證碼錯誤
- **THEN** 系統回報既有的 `CaptchaInvalid`，不回報 `SalesNotOpen`

#### Scenario: PQ-SALES-JOIN-005 尚未開賣且未開啟熱門搶購模式時回報尚未開賣
- **WHEN** 會員對尚未開賣、`IsQueueModeEnabled = false` 的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 409、`Title = "SalesNotOpen"`，不回報「未開啟熱門搶購模式」

#### Scenario: PQ-SALES-JOIN-006 尚未開賣且未登記實名時回報尚未開賣
- **WHEN** 未登記實名的會員，對尚未開賣、需實名且已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 409、`Title = "SalesNotOpen"`，不回報 `RealNameRequired`

#### Scenario: PQ-SALES-JOIN-007 停售後已有進行中紀錄者再次呼叫被拒，紀錄不變
- **WHEN** 會員在販售期間內已有一筆已逾時的 `Admitted` 紀錄，停售後再次呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統回傳 409、`Title = "SalesClosed"`，該紀錄仍為 `Admitted`（未被轉為 `Expired`），不建立新紀錄

#### Scenario: PQ-SALES-JOIN-008 交易外可售、交易內已停售時以交易內為準
- **WHEN** 會員加入排隊；交易外檢查時在販售期間內，交易內重新取得的當下時間已到停售時間（以測試替身模擬）
- **THEN** 系統回傳 409、`Title = "SalesClosed"`，不建立排隊紀錄，不以 500 失敗

#### Scenario: PQ-SALES-JOIN-009 停售後仍可查詢排隊狀態
- **WHEN** 會員在販售期間內加入排隊後，停售時間已過，查詢自己的排隊狀態
- **THEN** 系統照常回傳該會員的排隊紀錄狀態（不回 `SalesClosed`）；查詢前後資料庫中該會員在此活動仍只有原本那一筆排隊紀錄，其 Id、`JoinedAtUtc`、`Status`、`AdmittedAtUtc`、`AdmissionExpiresAtUtc` 皆未因查詢而改變；Redis `waiting` 與 `admitted` 鏡像的成員集合與每個成員的 score 皆與查詢前相同（該會員紀錄仍在 `waiting` 鏡像、score 不變；查詢前已在 `admitted` 鏡像的成員仍存在、score 不變），查詢未新增或移除任一鏡像的成員（入場推進服務仍可能依既有規則改變紀錄狀態，那與查詢及停售無關，不在本 Scenario 範圍）

#### Scenario: PQ-SALES-JOIN-010 未設定停售時間、活動尚未開始時可加入排隊
- **WHEN** 已登入會員對 `SalesStartAtUtc` 與 `SalesEndAtUtc` 皆為 null、`StartAtUtc` 在當下時間之後、已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼
- **THEN** 系統建立一筆 `Waiting` 排隊紀錄

#### Scenario: PQ-SALES-JOIN-011 未設定停售時間、活動已開始時加入排隊被拒
- **WHEN** 會員對 `SalesEndAtUtc` 為 null、`StartAtUtc` 等於或早於當下時間、已開啟熱門搶購模式的活動呼叫加入排隊，並提供正確的驗證碼；該會員在此活動有一筆已逾時的 `Admitted` 紀錄
- **THEN** 系統回傳 409、`Title = "SalesClosed"`，不建立新紀錄，既有紀錄仍為 `Admitted`（未被轉為 `Expired`）

### Requirement: 排隊狀態查詢回應附帶入場到期時間
`GET /api/events/{id}/queue/entries/me` 的回應 SHALL 包含 `admissionExpiresAtUtc`。回應的 `status` 為 `Admitted` 時，值為該筆排隊紀錄的入場資格到期時間（UTC）；`status` 為 `NotJoined`、`Waiting` 或 `Expired` 時 MUST 為 `null`，包含資料庫仍為 `Admitted` 但查詢時已推導為 `Expired` 的紀錄。此欄位不受 `queueModeEnabled` 影響。

#### Scenario: PQ-STATUS-009 已入場時回傳到期時間
- **WHEN** 已登入會員查詢自己狀態為 `Admitted` 且尚未逾時的排隊紀錄
- **THEN** 回應的 `admissionExpiresAtUtc` 等於該筆紀錄入場時設定的到期時間，並以 UTC 格式序列化

#### Scenario: PQ-STATUS-010 未入場或已逾時時不回傳到期時間
- **WHEN** 已登入會員的排隊狀態為尚未加入、等待中、已標記逾時，或資料庫仍為 `Admitted` 但到期時間已過
- **THEN** 回應的 `admissionExpiresAtUtc` 為 `null`

#### Scenario: PQ-STATUS-011 熱門搶購模式關閉後仍如實回傳
- **WHEN** 會員已入場且尚未逾時，活動的熱門搶購模式被關閉後查詢排隊狀態
- **THEN** 回應的 `queueModeEnabled` 為 `false`，`status` 為 `Admitted`，`admissionExpiresAtUtc` 為該筆紀錄的到期時間
