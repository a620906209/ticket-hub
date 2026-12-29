## ADDED Requirements

### Requirement: 申請重設密碼端點的請求頻率限制

系統 SHALL 對 `POST /api/auth/password-reset/request` 套用以來源 IP 分區的固定時間窗請求頻率限制，且 MUST NOT 與其他端點共用計數。來源 IP 為還原後的用戶端位址，取不到時所有此類請求共用同一個分區。超過額度的請求 MUST 立即回 `429`，且 MUST NOT 產生重設 Token。所有到達此端點的請求都計入額度，不論回應為成功或驗證失敗。是否回 `429` MUST 只取決於來源 IP 的請求次數，與 Email 是否已註冊無關。

#### Scenario: PWRL-001 額度內的請求正常處理
- **WHEN** 同一來源 IP 在同一時間窗內，以已註冊的 Email 送出恰好等於次數上限的申請
- **THEN** 每次都回 `200` 與既有的成功訊息，並各產生一筆重設 Token

#### Scenario: PWRL-002 超過額度時拒絕且不產生 Token
- **WHEN** 同一來源 IP 用完額度後，再以已註冊的 Email 送出申請
- **THEN** 回應為 `429`，該會員的重設 Token 筆數不變

#### Scenario: PWRL-003 超額回應不透露帳號是否存在
- **WHEN** 同一來源 IP 用完額度後，分別以已註冊與未註冊的 Email 送出申請
- **THEN** 兩者都回 `429`，本文除 `traceId` 外相同

#### Scenario: PWRL-004 超額回應格式
- **WHEN** 申請被限流拒絕
- **THEN** 回應的 `Content-Type` 為 `application/problem+json`，本文 `status` 為 `429`、`title` 為 `TooManyRequests` 並含 `traceId`，且帶 `Retry-After` 標頭

#### Scenario: PWRL-005 驗證失敗的請求也計入額度
- **WHEN** 同一來源 IP 以含空字元的 Email 送出等於次數上限的申請（各回 `400`），再送出一次合法申請
- **THEN** 最後一次申請回 `429`

#### Scenario: PWRL-006 反向代理後不同用戶端各自計數
- **WHEN** 請求經受信任代理送達，用戶端 A 已用完額度，用戶端 B 送出申請
- **THEN** 用戶端 A 的下一次申請回 `429`，用戶端 B 的申請回 `200`

#### Scenario: PWRL-007 非信任來源無法以偽造標頭繞過
- **WHEN** 不在信任網段的來源每次申請都帶不同的 `X-Forwarded-For`，送出超過次數上限的申請
- **THEN** 超過上限後的申請回 `429`

#### Scenario: PWRL-008 與登入的限流互不影響
- **WHEN** 同一來源 IP 用完申請重設密碼的額度後送出登入請求，或用完登入的額度後送出申請重設密碼
- **THEN** 後送出的請求不因前者的用量而回 `429`

#### Scenario: PWRL-012 不影響其他匿名驗證端點
- **WHEN** 同一來源 IP 用完申請重設密碼的額度後，送出確認重設密碼、註冊與 Refresh Token 請求
- **THEN** 這些請求都不回 `429`

#### Scenario: PWRL-009 時間窗重置後恢復
- **WHEN** 同一來源 IP 用完額度，且該時間窗已結束
- **THEN** 下一次申請回 `200`

### Requirement: 申請重設密碼限流設定值須為正數，缺漏時採用預設值

系統 SHALL 以 `PasswordResetRateLimiting:PermitLimit` 與 `PasswordResetRateLimiting:WindowSeconds` 設定申請重設密碼的限流額度，缺漏時採用預設值 5 次／300 秒；設定為 0 或負數時 MUST 在應用程式啟動時擋下。

#### Scenario: PWRL-010 設定缺漏時採用預設值
- **WHEN** 設定未提供 `PasswordResetRateLimiting` 區段
- **THEN** 系統以 `PermitLimit` 5、`WindowSeconds` 300 運作，不視為錯誤

#### Scenario: PWRL-011 設定值為 0 或負數時擋下
- **WHEN** `PasswordResetRateLimiting:PermitLimit` 或 `PasswordResetRateLimiting:WindowSeconds` 被設為 0 或負數
- **THEN** 應用程式啟動失敗，錯誤訊息指出該設定
