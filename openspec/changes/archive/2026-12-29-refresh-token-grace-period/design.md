## Context

- `RefreshTokenHandler`：Token 狀態不是 Active 就撤銷該會員所有未撤銷的 Token 並回 `401`；狀態判斷先於有效期限。兩個換發同時寫入時，敗方因資料列版本（`xmin`）衝突回 `401`，不觸發全面撤銷。
- `RefreshToken` 有 `PreviousTokenId` 指向前一個 Token，但沒有輪替時間；資料庫只存 `TokenHash`。
- `LogoutHandler` 只撤銷 Active 的 Token，其他狀態回成功且不寫入。
- 重設密碼與停用帳號會撤銷該會員所有未撤銷的 Token；切換操作情境只接受 Active 的 Token，並直接更新該列的 `OrganizerId`。
- 前端換發逾時為 90 秒；暫時失敗時保留 Refresh Token，之後以同一個 Token 再試。

## Goals / Non-Goals

**Goals:** 換發的回應遺失後，用戶端在寬限期內重試可以延續登入，不影響其他裝置；仍能偵測 Token 被竊用；多副本下規則一致。

**Non-Goals:** 見 proposal「不在範圍內」。

## Decisions

### 1. 寬限期長度與設定（ADR 0034）

`AuthOptions` 新增 `RefreshTokenReuseGraceSeconds`，預設 120，`[Range(0, 600)]`。`AuthOptions` 的註冊改為 `AddOptions().Bind().ValidateDataAnnotations().ValidateOnStart()`，與 `JwtOptions` 相同；既有的 singleton 註冊保留，其他兩個設定不加驗證。

`docker-compose.yml` 使用 `${AUTH_REFRESH_TOKEN_REUSE_GRACE_SECONDS:-120}`：既有的 `.env` 沒有這個變數，不給預設值會傳入空字串而無法啟動。

### 2. 記錄輪替時間（ADR 0036）

`RefreshToken` 新增可為 null 的 `UsedAtUtc`，由 `MarkAsUsed(DateTime nowUtc)` 寫入。Migration 只加欄位，不補既有資料。`RefreshToken` 提供單一 Entity 可判斷的規則：狀態為已使用、有輪替時間、寬限期大於 0，且 `nowUtc - UsedAtUtc` 小於寬限期。

- 寬限期為 0 時直接不適用，不比較時間；否則其他副本的時鐘較早時，差值為負也會被接受。
- 寬限期大於 0 時接受負的差值：時鐘稍慢的副本收到重試屬正常情況。副本時鐘落後多少，寬限期就延長多少，由 NTP 要求限制。

滾動升級期間由舊版標記的 Token 沒有輪替時間，不適用寬限期，維持目前行為。

### 3. 寬限期內換發（ADR 0035）

`RefreshTokenHandler` 在查到會員且啟用後：

1. Token 為 Active：流程不變，`MarkAsUsed` 改傳目前時間。
2. Token 為已使用且在寬限期內：以 `MemberId`、`PreviousTokenId` 與狀態 Active 查直接接替者。找到就撤銷它，發新 Token，其 `PreviousTokenId` 仍指向送出的舊 Token。
3. 其他情況：維持全面撤銷並回 `401`。

「重新驗證主辦方、發新 Token、儲存、併發衝突回 `401`」由 1 與 2 共用，差別只在 `OrganizerId` 的來源（1 為送出的 Token，2 為接替者）。`organizer-management` 所稱「該次換發所依據的那一筆」Refresh Token，在 2 即為接替者。撤銷接替者與新增 Token 在同一次 `SaveChanges`，不會只完成一半。不檢查舊 Token 的有效期限：它在輪替時已驗證過，寬限期上限為 10 分鐘（加上副本時鐘差）。

`PreviousTokenId` 不加索引：查詢帶 `MemberId`（已有索引），每位會員的筆數少。

### 4. 併發與多副本（ADR 0036）

寬限期換發一定會更新接替者那一列，因此與下列操作由同一列的 `xmin` 互斥：

| 先完成的操作 | 寬限期換發的結果 |
|---|---|
| 另一個寬限期換發、以接替者換發、登出、切換操作情境 | 衝突，回 `401`，不全面撤銷 |
| 重複使用偵測的全面撤銷、重設密碼、停用帳號 | 衝突回 `401`；之後再送也因 Token 已撤銷而被拒絕 |

上表指對方在本次讀到接替者之後、寫入之前提交。對方在讀取之前就已提交時，本次看到的是最新狀態，依一般規則處理：接替者已使用或撤銷就全面撤銷（GRACE-003、004），已被另一次寬限期換發取代就以新的接替者繼續（GRACE-005）。

反過來由寬限期換發先完成時，以接替者換發或切換回 `401`，登出回 `409`，全面撤銷、重設密碼與停用帳號回 `500` 且不寫入任何變更，需重試（既有的併發行為）。不需要 Redis 鎖。

### 5. 登出（ADR 0037）

`LogoutHandler` 決定要撤銷的 Token：Active 就是送出的那一筆；已使用則為其 Active 的直接接替者；沒有就回成功且不寫入。後續的撤銷、`409` 與 Warning log 沿用，log 記錄實際要撤銷的 Token 識別碼。

### 6. 紀錄

`RefreshTokenHandler` 新增 `ILogger`，寬限期換發**儲存成功後**記一筆 Information，只含舊 Token 與會員的識別碼，供觀察頻率與調查。

## 跨模組慣例對照

| 項目 | `docs/api-conventions.md` 現況 | 本次 |
|---|---|---|
| 認證 | Refresh Token 效期 14 天；前端收到 401 換發一次 | 沿用；認證表新增寬限期一列 |
| 錯誤格式 | 換發失敗 `401`、登出衝突 `409`，皆為 `ProblemDetails` | 沿用，不新增 `ErrorType`，訊息不變 |
| 資料命名 | UTC 時間欄位以 `AtUtc` 結尾 | 沿用：`UsedAtUtc` |
| 路由、DTO、列表端點、Policy、Claim | — | 不涉及 |

沒有新增介面。

## 安全確認

- **輸入驗證**：輸入仍只有 Refresh Token 字串，沿用既有的請求驗證；只用來計算雜湊，不拼接 SQL 或 shell。
- **資料庫**：EF Core 參數化查詢，沿用 `IApplicationDbContext` 既有的 `RefreshTokens`，不新增 `DbSet`。寬限期換發多一次查詢，沒有 N+1。
- **權限**：換發與登出為匿名端點，持有 Refresh Token 即為憑證；會員啟用與主辦方資格由 Handler 檢查，寬限期換發同樣檢查。未持有 Token 者無法觸發。
- **前端**：不變更。
- **機敏資訊**：不保存可還原的 Token；log 不含明文與雜湊；新設定不是機密。
- **安全性放寬的範圍**：竊得舊 Token 的人，只有在寬限期內且接替者尚未使用時能換到 Token；使用者下次換發會送出已撤銷的接替者，觸發全面撤銷。使用者不再換發時不會偵測到，與目前 Active Token 被竊的情況相同。使用者改為登出也一樣：送出已撤銷的接替者登出只回成功，不會撤銷竊用者的 Token（既有的登出規則，ADR 0037）。

## Risks / Trade-offs

- [寬限期被濫用] → 條件限制為接替者未使用；Information log 可觀察；設為 0 並重新啟動所有副本即可停用（K8s 套用 ConfigMap 後須 `rollout restart`）。停用不會撤銷已換到的 Token，受影響的會員仍須重設密碼或停用帳號。
- [新版先於 migration 部署] → 查詢不存在的欄位，登入與換發全部失敗。升版順序寫入部署文件。
- [回滾] → 部署上一版即可，舊版忽略該欄位並恢復嚴格行為，不需退回 migration。
- [副本時鐘不同步] → 寬限期等量變動，列入時鐘依賴表。

## Migration Plan

1. 套用 migration `AddRefreshTokenUsedAtUtc`（只新增可為 null 的欄位，舊版可繼續運作）。
2. 部署新版。滾動期間由舊版處理的重試仍依嚴格規則撤銷所有 Token。
   - 滾動期間的缺口：以舊 Token 登出若由舊版處理，不會撤銷接替者，寬限期內仍可由新版以舊 Token 換發。要完全避免時，先以寬限期 0 部署，舊版全部停止後再改為 120 並重新啟動。
