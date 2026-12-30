## MODIFIED Requirements

### Requirement: 系統提供圖形驗證碼產生端點
系統 SHALL 提供不需登入即可呼叫的端點 `GET /api/captcha`，每次呼叫產生一組獨立的驗證碼：4 碼英數字內容（排除 `0`/`O`、`1`/`I`/`l` 等易混淆字元，且答案字元 MUST 使用密碼學安全亂數產生，不得使用 `System.Random`／`Random.Shared`）、對應圖片（PNG，以 SixLabors.ImageSharp 純受管理程式碼繪製，不依賴 `System.Drawing`），以及代表此次驗證碼的隨機 token（GUID）。回應 SHALL 包含 token 與圖片內容（base64 編碼的 PNG），不回傳驗證碼答案明文。

圖片上干擾線的位置為隨機。每條干擾線的起點與終點 MUST 不同，圖片產生 MUST NOT 因隨機選出的位置而失敗。

#### Scenario: CAPTCHA-GEN-001 成功產生驗證碼
- **WHEN** 任何呼叫者（不論是否登入）呼叫 `GET /api/captcha`
- **THEN** 系統回傳一組新的 token 與對應的 base64 PNG 圖片，不回傳答案明文

#### Scenario: CAPTCHA-GEN-002 每次呼叫產生彼此獨立的驗證碼
- **WHEN** 同一呼叫者連續兩次呼叫 `GET /api/captcha`
- **THEN** 系統回傳兩組不同的 token，先前產生的 token 不因後一次呼叫而失效（各自依自身 TTL 獨立計算）

#### Scenario: CAPTCHA-GEN-003 干擾線位置的隨機結果不影響圖片產生
- **WHEN** 系統產生驗證碼圖片，且干擾線位置的亂數每次都落在可能範圍的最小值，或每次都落在最大值
- **THEN** 系統成功產生含有干擾線的 PNG 圖片，每條干擾線的起點與終點不同，不拋出例外
