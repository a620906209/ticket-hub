## Context

申請重設密碼的 Handler 對已註冊的 Email 每次新增一筆 `PasswordResetToken`，沒有上限也沒有清理。Token 不會出現在回應中，Email 寄送尚未實作，因此目前的風險是資料表成長與資料庫負載；日後接上寄信後，還會成為對他人信箱的轟炸管道。

專案已有以 IP 分區的 `login`、`captcha`、`public-read`、`poster-image` 政策，`UseForwardedHeaders` 早於 `UseRateLimiter`，超額回應由共用的 `OnRejected` 產生。

## Goals / Non-Goals

**Goals:** 限制單一來源申請重設密碼的頻率；不改變額度內的既有行為；不增加帳號枚舉的管道。

**Non-Goals:** 擋下分散來源的攻擊、清理過期 Token、替其他匿名驗證端點加限流、多副本共用計數。

## Decisions

### 1. 新增獨立政策 `password-reset-request`

使用 Fixed Window、`QueueLimit = 0`，分區鍵重用 `LoginRateLimiterPartitioning.GetPartitionKey`。端點加上 `[EnableRateLimiting("password-reset-request")]`，拒絕發生在模型繫結與 action 之前，因此不會查會員，也不會寫入 Token。

替代方案：直接套用 `login` 政策。不採用，因為兩者會共用計數，使用者登入失敗幾次後就無法申請重設密碼，而這正是最需要它的時候。

### 2. 預設 5 次／300 秒

見 `docs/adr/0028-password-reset-rate-limit-quota.md`。設定節為 `PasswordResetRateLimiting`，類別 `PasswordResetRateLimitingOptions` 放在 `Application/Common`，比照 `LoginRateLimitingOptions`：有安全預設值、`[Range(1, int.MaxValue)]`，並加入 `EagerOptionsValidationExtensions` 於啟動時驗證。比照 `LoginRateLimiting`，不在 `appsettings.json` 重複寫預設值。

### 3. 只依來源 IP 限制

見 `docs/adr/0029-password-reset-limit-by-ip-only.md`。

### 4. 測試主機

- `TestHostConfiguration` 將 `PasswordResetRateLimiting:PermitLimit` 設為 1000，避免共用主機的既有測試因執行次數被擋。
- 限流測試用 `ClientIpRateLimitedWebApplicationFactory`（登入時間窗 600 秒；此政策的額度與時間窗都與登入設為不同數值，且同樣遠長於測試時間），各測試使用不同來源 IP，不依賴時間。
- 只有 PWRL-009 需要時間窗結束：以額度 1、時間窗 10 秒的主機平行送出兩次取得 `429`，再以輪詢（上限 30 秒，短於登入預設的 60 秒，誤讀登入時間窗時會失敗）等待恢復，不用固定等待時間。

## 跨模組慣例對照

- 錯誤格式：沿用限流條目，`429`、`title` 為 `TooManyRequests`、`traceId`、`Retry-After`。沒有新增 `ErrorType`。
- 認證與授權：端點維持匿名，沒有新增 Policy 或 Claim。
- 限流分區鍵：沿用還原後的用戶端 IP；`docs/api-conventions.md` 的共用清單加入此政策並新增一條說明。
- 命名與列表端點：不涉及。

## 安全確認

- 輸入驗證：不變，`email` 由 Application 層 `RequestPasswordResetHandler` 呼叫的 FluentValidation 檢查；沒有拼接 SQL 或 shell 指令。
- 資料庫：既有查詢為 EF Core 參數化查詢；沒有新增查詢，沒有 N+1；超額請求不碰資料庫。
- 權限：任何人都能呼叫，限流在 middleware 執行。
- 帳號枚舉：`429` 只取決於來源 IP 的次數；額度內的回應不變。
- 日誌：不新增日誌，不記錄 Email。
- 前端：不涉及。

## Risks / Trade-offs

- [共用對外 IP 的使用者共用額度] → 5 分鐘後恢復，`Retry-After` 告知等待時間；可用設定調高。
- [web nginx 前有外層代理而未還原用戶端位址時，全站共用 5 次／300 秒] → 既有部署前置條件已要求先還原位址；在同一份文件補上此端點的影響。
- [各 API 副本各自計數，實際額度最多為設定值乘以副本數] → 與其他限流相同，可接受。
- [攻擊者更換 IP] → 仍可對同一 Email 產生 Token，見 ADR 0029。IPv6 用戶端可在自己的網段內換位址，與既有 IP 政策的限制相同。

## Migration Plan

沒有資料庫變更，直接部署；回滾退回前一版即可。
