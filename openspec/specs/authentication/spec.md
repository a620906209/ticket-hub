# authentication Specification

## Purpose
TBD - created by archiving change membership-system. Update Purpose after archive.

## Requirements

### Requirement: 會員可以使用 Email 與密碼登入
系統 SHALL 允許已註冊且帳號狀態為啟用的會員以 Email 與密碼登入，登入成功後核發 Access Token（JWT）與 Refresh Token。**登入請求 MUST 附帶驗證碼 token 與使用者填寫的驗證碼文字，系統 SHALL 先呼叫 `captcha-verification` 能力驗證兩者，驗證失敗時 MUST 拒絕登入（不判斷帳密是否正確），回傳明確的驗證錯誤；驗證碼檢查與既有登入請求頻率限制（`api-rate-limiting`）各自獨立生效，任一項失敗皆拒絕登入，不互相取代。**

#### Scenario: 帳密正確且帳號啟用時登入成功
- **WHEN** 會員送出正確的 Email 與密碼、正確的驗證碼，且帳號狀態為啟用
- **THEN** 系統回傳 Access Token（含會員 ID 與角色 Claim）與 Refresh Token，Access Token 效期依系統設定（預設 30 分鐘）

#### Scenario: 密碼錯誤時登入失敗
- **WHEN** 會員送出存在的 Email、正確的驗證碼，但密碼錯誤
- **THEN** 系統回傳 401 未授權錯誤，不透露是 Email 不存在還是密碼錯誤

#### Scenario: Email 不存在時登入失敗
- **WHEN** 會員送出系統中不存在的 Email，且驗證碼正確
- **THEN** 系統回傳 401 未授權錯誤，訊息與密碼錯誤情境一致（避免帳號枚舉攻擊）

#### Scenario: CAPTCHA-AUTH-001 驗證碼錯誤時登入失敗，不判斷帳密
- **WHEN** 會員送出的 Email 與密碼皆正確，但驗證碼文字與對應 token 的正確答案不符
- **THEN** 系統 MUST 拒絕登入，回傳驗證碼錯誤的驗證錯誤，不核發任何 Token，不因帳密正確而略過驗證碼檢查

#### Scenario: CAPTCHA-AUTH-002 未提供驗證碼 token 或文字時登入失敗
- **WHEN** 登入請求缺漏驗證碼 token 或使用者填寫的驗證碼文字任一欄位
- **THEN** 系統回傳 400 驗證錯誤，不核發任何 Token，不呼叫驗證碼核對邏輯（缺漏本身即為請求格式錯誤）

### Requirement: 使用者可以使用 Refresh Token 換發新的 Access Token
系統 SHALL 允許持有效 Refresh Token 的使用者換發新的 Access Token，並輪替（Rotation）Refresh Token。**若該筆 Refresh Token 記錄帶有非空的 `OrganizerId`（由 `organizer-management` 能力的「切換操作情境」機制寫入），系統 SHALL 依 `organizer-management` 能力定義的規則重新驗證其資格（呼叫者是否仍是該 Organizer 的成員、該 Organizer 是否仍為 `Approved`），決定新換發的 Access Token 是否延續該 `OrganizerId` claim；驗證通過則延續、新 Refresh Token 記錄延續同一個 `OrganizerId`，驗證未通過則新 Access Token 不帶該 claim、新 Refresh Token 記錄的 `OrganizerId` 清空。完整規則、驗證未通過的判斷條件與對應測試情境，見 `organizer-management` 能力「切換操作情境時同步記錄於 Refresh Token，換發 Access Token 時重新驗證其有效性」Requirement（`ORG-REFRESH-001`～`004`）。此重新驗證與既有 Refresh Token 輪替（本 Requirement 既有行為）各自獨立執行，不互相取代。**

#### Scenario: 使用有效且未使用過的 Refresh Token 換發成功
- **WHEN** 使用者送出尚未過期且尚未被使用過的 Refresh Token
- **THEN** 系統核發新的 Access Token 與新的 Refresh Token，舊 Refresh Token 變為已使用並記錄輪替時間；之後只能依「剛輪替的 Refresh Token 在寬限期內可以重新換發」使用

#### Scenario: 使用已過期的 Refresh Token
- **WHEN** 使用者送出狀態為 Active、但已超過有效期限的 Refresh Token
- **THEN** 系統拒絕換發，回傳 401 錯誤，要求重新登入

#### Scenario: 偵測 Refresh Token 重複使用（疑似遭竊）
- **WHEN** 使用者送出已撤銷的 Refresh Token，或已使用（已輪替）且不符合「剛輪替的 Refresh Token 在寬限期內可以重新換發」條件的 Refresh Token
- **THEN** 系統判定為疑似 Token 遭竊，撤銷該會員名下所有 Refresh Token，並回傳 401 錯誤要求重新登入

#### Scenario: 帳號已停用時使用 Refresh Token 換發失敗
- **WHEN** 帳號狀態為停用的會員，使用其（停用前核發、理論上已被同步撤銷的）Refresh Token 呼叫換發端點
- **THEN** 系統拒絕換發，回傳 401 錯誤，不核發新的 Access Token

#### Scenario: 換發時與另一操作併發競爭同一筆 Refresh Token 記錄
- **WHEN** 換發請求與 `organizer-management` 能力的「切換操作情境」請求併發作用於同一筆 `RefreshToken` 資料列，且對方的寫入先提交成功
- **THEN** 換發請求因樂觀併發衝突失敗，MUST 被捕捉並回傳 401，不核發任何新 Token；完整規則見 `organizer-management` 能力「切換操作情境與 Refresh Token 換發併發競爭同一筆記錄時 MUST 有明確定義的失敗行為」Requirement（`ORG-CONCURRENCY-001`）

### Requirement: 使用者可以重設忘記的密碼
系統 SHALL 允許使用者透過 Email 觸發密碼重設流程，取得一次性且具時效性的重設 Token，並用該 Token 設定新密碼。

#### Scenario: 申請密碼重設
- **WHEN** 使用者以已註冊的 Email 申請密碼重設
- **THEN** 系統產生一次性、具時效性（預設 15 分鐘）的重設 Token 並記錄於系統中（實際寄送方式不在本次範圍內）

#### Scenario: 使用有效重設 Token 設定新密碼成功
- **WHEN** 使用者攜帶尚未過期且尚未使用過的重設 Token，並提供符合強度規則的新密碼
- **THEN** 系統更新該會員密碼雜湊，重設 Token 立即失效，且撤銷該會員所有既有 Refresh Token（強制重新登入）

#### Scenario: 使用過期或已使用過的重設 Token
- **WHEN** 使用者攜帶已過期或已使用過的重設 Token
- **THEN** 系統拒絕重設，回傳 400 錯誤，密碼維持不變

### Requirement: 系統依角色限制 API 存取權限
系統 SHALL 依會員角色（Member / Admin）限制特定 API 端點的存取，未具備所需角色者不得呼叫該端點。

#### Scenario: 具備所需角色時允許存取
- **WHEN** 已登入使用者的 Access Token 角色 Claim 符合端點所需角色（如 Admin）
- **THEN** 系統允許該請求執行

#### Scenario: 不具備所需角色時拒絕存取
- **WHEN** 已登入使用者的 Access Token 角色 Claim 不符合端點所需角色
- **THEN** 系統回傳 403 禁止存取錯誤，不執行該端點邏輯

#### Scenario: 未攜帶或攜帶無效 Access Token
- **WHEN** 請求未攜帶 Access Token，或 Token 已過期／簽章驗證失敗
- **THEN** 系統回傳 401 未授權錯誤

### Requirement: 持有 Refresh Token 者可以登出並撤銷該 Token
系統 SHALL 允許呼叫者只憑 Refresh Token 明文登出，登出端點 MUST NOT 要求 Access Token。登出後該 Refresh Token 立即失效，無法再用於換發新 Access Token。撤銷 MUST 只依 Refresh Token 雜湊比對，MUST NOT 以 Access Token 的會員身分作為條件。Token 不存在、已使用或已撤銷時，系統 SHALL 回傳與成功相同的回應，MUST NOT 揭露 Token 是否存在。Token 已使用且直接接替它的 Refresh Token 仍為 Active 時，系統 SHALL 撤銷該接替者，不論是否在寬限期內，避免登出後仍能以舊 Token 重新換發；其餘情況 MUST NOT 修改任何 Token 狀態。

#### Scenario: AUTH-LOGOUT-001 攜帶有效 Access Token 登出成功
- **WHEN** 已登入使用者攜帶有效 Access Token 與其 Active Refresh Token 呼叫登出端點
- **THEN** 系統回傳 204，該 Refresh Token 狀態變為已撤銷，之後用它呼叫換發端點回傳 401

#### Scenario: AUTH-LOGOUT-002 未攜帶或攜帶無效 Access Token 仍可登出
- **WHEN** 呼叫者未攜帶 Authorization header，或攜帶已過期／簽章無效的 Access Token，並送出 Active Refresh Token 呼叫登出端點
- **THEN** 系統回傳 204，該 Refresh Token 狀態變為已撤銷，之後用它呼叫換發端點回傳 401

#### Scenario: AUTH-LOGOUT-003 Token 不存在時回傳相同結果
- **WHEN** 呼叫者送出不存在於系統中的 Refresh Token 呼叫登出端點
- **THEN** 系統回傳 204，不修改任何 Refresh Token 狀態

#### Scenario: AUTH-LOGOUT-004 Token 已使用或已撤銷時不修改狀態
- **WHEN** 呼叫者送出已撤銷，或已使用（已輪替）且沒有 Active 直接接替者的 Refresh Token 呼叫登出端點
- **THEN** 系統回傳 204，該 Token 狀態維持不變，同一會員名下其他 Refresh Token 狀態也不變（登出不觸發重複使用偵測的全面撤銷）

#### Scenario: AUTH-LOGOUT-005 登出與另一操作併發競爭同一筆 Refresh Token 記錄
- **WHEN** 登出請求已讀到送出的 Refresh Token 為 Active，在寫入之前，換發或切換操作情境請求更新同一筆 `RefreshToken` 資料列並提交成功
- **THEN** 登出請求因樂觀併發衝突失敗，MUST 被捕捉並回傳 409，MUST NOT 回傳 500；記錄恰好一筆 Warning log，log 的訊息與結構化屬性 MUST NOT 包含 Refresh Token 明文或雜湊

#### Scenario: AUTH-LOGOUT-006 未提供 Refresh Token 欄位
- **WHEN** 呼叫者送出不含 `refreshToken` 欄位（或值為 null）的登出請求
- **THEN** 系統回傳 400，不修改任何 Refresh Token 狀態

#### Scenario: AUTH-LOGOUT-007 Active 但已過有效期限的 Token 仍被撤銷
- **WHEN** 呼叫者送出狀態為 Active、但有效期限已過的 Refresh Token 呼叫登出端點
- **THEN** 系統回傳 204，該 Token 狀態變為已撤銷

#### Scenario: AUTH-LOGOUT-008 以已輪替的 Token 登出時撤銷接替者
- **WHEN** 呼叫者送出已使用的 Refresh Token 呼叫登出端點，且直接接替它的 Refresh Token 為 Active
- **THEN** 系統回傳 204，接替者變為已撤銷，送出的 Token 維持已使用，該會員其他登入狀態的 Refresh Token 不變

#### Scenario: AUTH-LOGOUT-009 撤銷接替者時與其他寫入併發
- **WHEN** 以已輪替的 Token 登出已讀到接替者為 Active，在寫入之前，另一個操作（以接替者換發、寬限期內的換發或切換操作情境）更新該接替者並提交成功
- **THEN** 登出回傳 409，不覆寫對方的結果；記錄恰好一筆 Warning log，不含任何 Refresh Token 明文或雜湊

### Requirement: 剛輪替的 Refresh Token 在寬限期內可以重新換發
換發已在伺服器完成、但呼叫者沒有收到回應時，呼叫者只剩已輪替的舊 Refresh Token。系統 SHALL 在下列條件全部成立時接受舊 Refresh Token 換發，不視為重複使用：

- 舊 Refresh Token 的狀態為已使用，且系統記錄了它的輪替時間。
- 距離輪替時間未滿寬限期。寬限期從第一次輪替起算，MUST NOT 因寬限期內的換發而延長。
- 直接接替它的 Refresh Token 中，有一筆狀態為 Active（尚未用於換發，也未被撤銷）。
- 會員存在且帳號為啟用。

寬限期內換發 SHALL 核發一組新的 Access Token 與 Refresh Token，並在同一次寫入撤銷原本的接替者，使同一個舊 Refresh Token 最多只有一個 Active 的直接接替者。系統 MUST NOT 回傳先前核發過的 Refresh Token，也 MUST NOT 儲存 Refresh Token 明文或可還原的內容。舊 Refresh Token 只須在輪替當時有效，寬限期內剛好超過有效期限不影響換發。

會員不存在或帳號停用時，SHALL 直接回傳 401。其他條件不成立時，SHALL 依「使用者可以使用 Refresh Token 換發新的 Access Token」的重複使用規則處理。寬限期只適用於換發端點，切換操作情境 MUST NOT 接受已輪替的 Refresh Token。

寬限期 SHALL 可由設定調整，預設 120 秒，允許 0 到 600 秒；0 代表停用。超出範圍時應用程式 MUST 無法啟動。輪替時間 SHALL 存在各執行個體共用的資料庫，換發與重新換發由不同執行個體處理時規則相同。

每次寬限期內換發成功 SHALL 記錄恰好一筆 Information log，含會員與舊 Refresh Token 的識別碼，MUST NOT 含任何 Token 明文或雜湊。

#### Scenario: AUTH-REFRESH-GRACE-001 寬限期內以舊 Token 重新換發成功
- **WHEN** 換發成功後未滿寬限期，呼叫者再次送出已輪替的舊 Refresh Token，且接替者尚未使用
- **THEN** 系統回傳 200 與一組新的 Access Token、Refresh Token；原接替者變為已撤銷，舊 Token 維持已使用，該會員其他登入狀態的 Refresh Token 不變

#### Scenario: AUTH-REFRESH-GRACE-002 達到寬限期後視為重複使用
- **WHEN** 距離輪替時間剛好等於或超過寬限期，呼叫者送出舊 Refresh Token，且接替者尚未使用
- **THEN** 系統撤銷該會員名下所有 Refresh Token 並回傳 401，不核發任何 Token

#### Scenario: AUTH-REFRESH-GRACE-003 接替者已使用時視為重複使用
- **WHEN** 仍在寬限期內，但接替者已用於換發，呼叫者送出舊 Refresh Token
- **THEN** 系統撤銷該會員名下所有 Refresh Token 並回傳 401，不核發任何 Token

#### Scenario: AUTH-REFRESH-GRACE-004 接替者已撤銷時視為重複使用
- **WHEN** 仍在寬限期內，但接替者已因登出而撤銷，且沒有其他 Active 的直接接替者，呼叫者送出舊 Refresh Token
- **THEN** 系統撤銷該會員名下所有 Refresh Token 並回傳 401，不核發任何 Token

#### Scenario: AUTH-REFRESH-GRACE-005 寬限期內多次重新換發
- **WHEN** 呼叫者在寬限期內連續送出同一個舊 Refresh Token
- **THEN** 每次都成功並核發不同的 Refresh Token，直接接替者中只有最後核發的一筆為 Active；從第一次輪替起算達到寬限期後再送出，依 AUTH-REFRESH-GRACE-002 處理

#### Scenario: AUTH-REFRESH-GRACE-006 使用被取代的接替者視為重複使用
- **WHEN** 寬限期內的換發已撤銷原接替者，之後有人送出原接替者
- **THEN** 系統撤銷該會員名下所有 Refresh Token（含寬限期內核發的那一筆）並回傳 401

#### Scenario: AUTH-REFRESH-GRACE-007 重設密碼或停用帳號後不適用寬限期
- **WHEN** 換發成功後、仍在寬限期內，會員重設密碼或帳號被停用，之後有人送出舊 Refresh Token
- **THEN** 系統回傳 401，不核發任何 Token，該會員沒有任何 Active 的 Refresh Token

#### Scenario: AUTH-REFRESH-GRACE-008 與同一接替者的其他寫入併發
- **WHEN** 寬限期內的換發已讀到接替者為 Active，在寫入之前，另一個會更新同一接替者的操作（另一次寬限期內的換發、以接替者換發、登出、切換操作情境、重設密碼或停用帳號）提交成功
- **THEN** 寬限期內的換發回傳 401，不核發任何 Token，不覆寫對方的結果，也不觸發全面撤銷

#### Scenario: AUTH-REFRESH-GRACE-009 寬限期內換發延續操作情境
- **WHEN** 接替者帶有操作中的主辦方，呼叫者在寬限期內送出舊 Refresh Token
- **THEN** 系統以接替者記錄的主辦方，依 `organizer-management` 能力「切換操作情境時同步記錄於 Refresh Token，換發 Access Token 時重新驗證其有效性」的規則重新驗證；通過則新的 Access Token 與 Refresh Token 記錄帶相同主辦方，未通過則不帶

#### Scenario: AUTH-REFRESH-GRACE-010 沒有輪替時間的舊 Token
- **WHEN** 呼叫者送出沒有輪替時間記錄的已使用 Refresh Token（此規則上線前已輪替）
- **THEN** 系統視為重複使用，撤銷該會員名下所有 Refresh Token 並回傳 401

#### Scenario: AUTH-REFRESH-GRACE-011 停用寬限期
- **WHEN** 寬限期設為 0，呼叫者在輪替後立即送出舊 Refresh Token，包含處理請求的執行個體時鐘略早於輪替時間的情況
- **THEN** 系統視為重複使用，撤銷該會員名下所有 Refresh Token 並回傳 401

#### Scenario: AUTH-REFRESH-GRACE-012 寬限期設定值
- **WHEN** 應用程式啟動時寬限期設為負數或大於 600
- **THEN** 啟動失敗，訊息指出設定名稱；未提供設定時採用 120 秒，設為 0 或 600 時可正常啟動

#### Scenario: AUTH-REFRESH-GRACE-013 不同執行個體處理
- **WHEN** 第一次換發由一個執行個體處理，寬限期內的重新換發由另一個共用同一資料庫的執行個體處理
- **THEN** 結果與 AUTH-REFRESH-GRACE-001 相同

#### Scenario: AUTH-REFRESH-GRACE-014 切換操作情境不接受舊 Token
- **WHEN** 呼叫者在寬限期內以舊 Refresh Token 切換操作情境
- **THEN** 系統回傳 401，不修改任何 Refresh Token

#### Scenario: AUTH-REFRESH-GRACE-015 寬限期內換發的紀錄
- **WHEN** 寬限期內的換發成功
- **THEN** 系統記錄恰好一筆 Information log，含會員與舊 Refresh Token 的識別碼，訊息與結構化屬性不含任何 Token 明文或雜湊；一般換發不記錄此 log

#### Scenario: AUTH-REFRESH-GRACE-016 舊 Token 在寬限期內超過有效期限
- **WHEN** 舊 Refresh Token 在有效期限前輪替，之後超過有效期限但仍在寬限期內，且接替者尚未使用
- **THEN** 系統依 AUTH-REFRESH-GRACE-001 換發成功
