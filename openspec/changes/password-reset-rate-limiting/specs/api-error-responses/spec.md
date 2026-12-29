## MODIFIED Requirements

### Requirement: 文字欄位不接受空字元

註冊的 `email`、`displayName`，登入的 `email`，申請重設密碼的 `email`，更新個人資料的 `displayName`，申請主辦方的 `name`，建立場館的 `name`，建立座位圖每個座位的 `zoneCode`、`seatNumber`、`rowLabel`，建立活動的 `title`、`description`、`posterUrl`，以及建立票種的 `zoneCode`，任一欄位的值含空字元（U+0000）時，系統 SHALL 回 `400`，`title` 為 `Validation`，`errors` 含該欄位，且 MUST NOT 寫入或查詢資料庫中的對應資料。空字元的位置（開頭、中間、結尾）MUST NOT 影響判定。換行、tab 等其他控制字元不因本 Requirement 被拒絕。

申請重設密碼超過請求頻率限制時以 `429` 為準，不進行本 Requirement 的檢查。申請重設密碼因本 Requirement 回 `400` 時 MUST 只取決於請求內容；其他通過模型繫結且未被請求頻率限制拒絕的請求 MUST 維持不論帳號是否存在都回相同的成功訊息。

#### Scenario: AER-NUL-001 寫入類端點的文字欄位含空字元
- **WHEN** 上列寫入類端點（註冊、更新個人資料、申請主辦方、建立場館、建立活動、建立票種）的請求其餘內容合法，其中一個文字欄位含空字元
- **THEN** 回應為 `400`，`title` 為 `Validation`，`errors` 的鍵只有該欄位，資料庫沒有新增或修改資料

#### Scenario: AER-NUL-002 座位圖的座位欄位含空字元
- **WHEN** 建立座位圖的請求中，第二個座位的 `zoneCode`、`seatNumber` 或 `rowLabel` 含空字元，其餘合法
- **THEN** 回應為 `400`，`errors` 的鍵為 `seats[1]` 下的該欄位，沒有建立座位圖

#### Scenario: AER-NUL-003 登入的 Email 含空字元
- **WHEN** 登入請求的 `email` 含空字元，其餘欄位格式合法
- **THEN** 回應為 `400`，`title` 為 `Validation`，`errors` 含 `email`，驗證碼沒有被使用

#### Scenario: AER-NUL-004 申請重設密碼的 Email 含空字元
- **WHEN** 在請求頻率限制的額度內，申請重設密碼的 `email` 含空字元
- **THEN** 回應為 `400`，`title` 為 `Validation`，`errors` 含 `email`，沒有產生重設 Token

#### Scenario: AER-NUL-005 申請重設密碼的既有回應不變
- **WHEN** 在請求頻率限制的額度內，申請重設密碼的 `email` 不含空字元，分別為已註冊、未註冊與不是 Email 格式的值
- **THEN** 三者的狀態碼與回應本文相同，都是既有的成功訊息

#### Scenario: AER-NUL-006 換行不被拒絕
- **WHEN** 建立活動的 `description` 含換行與 tab，不含空字元
- **THEN** 活動建立成功，`description` 原樣保存
