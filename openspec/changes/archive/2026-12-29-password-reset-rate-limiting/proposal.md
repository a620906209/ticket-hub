## Why

`POST /api/auth/password-reset/request` 是匿名端點，沒有請求頻率限制。知道任一已註冊 Email 的人可以持續呼叫，每次都會在資料庫新增一筆重設 Token，而這些紀錄目前沒有清理機制。登入端點已有限流，這個端點應有相同等級的保護（待辦見 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 「密碼重設」段）。

## What Changes

- 申請重設密碼端點依來源 IP 限制頻率，預設 5 次／300 秒，超額回 `429`，不產生重設 Token。
- 額度可由設定調整，設定為 0 或負數時應用程式無法啟動。
- 既有規格「申請重設密碼一律回相同成功訊息」補上「未被限流拒絕」的條件；`429` 不透露帳號是否存在。

不在範圍內：

- 依 Email 或會員限制申請次數（`docs/adr/0029-password-reset-limit-by-ip-only.md`）。
- 清理已過期的重設 Token。
- 註冊、Refresh Token、登出、確認重設密碼等其他匿名驗證端點的限流。
- 前端：目前沒有重設密碼畫面。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `api-rate-limiting`：新增申請重設密碼端點的限流，以及其設定值規則。
- `api-error-responses`：「文字欄位不接受空字元」中，申請重設密碼的固定成功訊息加上「未被限流拒絕」的條件。

## Impact

- 程式：`AuthController`、限流註冊、啟動時的設定驗證、新增一個設定類別。沒有資料表、API 路徑或回應欄位的變更。
- 測試：共用測試主機放寬此額度；服務註冊快照加入新設定類別。
- 文件：`docs/api-conventions.md`、`docs/todo/2026-11-02-deployment-prerequisites.md`。
- 規模：2 個 capability、6 項 task，未達拆分門檻，不拆分。
