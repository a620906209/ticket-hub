## Context

- Validator 為 FluentValidation，由 Handler 呼叫，失敗以 `ToValidationError()` 轉為 `400 Validation`，含 `errors`。
- `RegisterRealNameRequestValidator` 已拒絕所有控制字元；其他文字欄位只檢查必填與長度。
- `RedisQueryCache.RemoveAsync` 一開始就 `ThrowIfCancellationRequested()`，Redis 例外則吸收並記錄。目前六處清除都在 `transaction.CommitAsync` 之後，傳入請求的 `cancellationToken`。
- `AuthController.RequestPasswordReset` 刻意忽略 Handler 的結果，一律回相同訊息。

## Goals / Non-Goals

**Goals：** 空字元回 `400` 而不是 `500`；提交成功後一定嘗試清除快取。

**Non-Goals：**
- 不拒絕其他控制字元（換行、tab 等）。活動說明本來就會有換行，其他欄位沒有出錯的情境。
- 不處理提交當下被取消（`CommitAsync` 執行中取消）而結果不明的情況。
- 不改 `IQueryCache` 的簽章，也不改讀取與寫入快取時的取消行為。
- 不為申請重設密碼加上限流：該端點目前沒有任何限流，已註冊的 Email 每次申請都會新增一筆重設 Token。此為既有缺口，列入待辦，不在本次處理。
- 不改 Redis 中斷時的處理：清除失敗仍只記錄，由 TTL 收斂。

## Decisions

### 1. 在 Validator 以共用規則拒絕空字元

`Application/Common/Validation` 新增擴充方法 `MustNotContainNullCharacter()`，訊息為「`{PropertyName}` must not contain null characters.」，值為 null 時通過（必填由既有規則負責）。套用欄位：

| 請求 | 欄位 |
| --- | --- |
| 註冊 | `Email`、`DisplayName` |
| 登入 | `Email` |
| 申請重設密碼 | `Email` |
| 更新個人資料 | `DisplayName` |
| 申請主辦方 | `Name` |
| 建立場館 | `Name` |
| 建立座位圖 | 每個座位的 `ZoneCode`、`SeatNumber`、`RowLabel` |
| 建立活動 | `Title`、`Description`、`PosterUrl` |
| 建立票種 | `ZoneCode` |

不套用的欄位：密碼、各種 Token 只以雜湊值進資料庫；驗證碼的 token 與答案只到 Redis；票券簽章驗證失敗時不查資料庫；實名欄位已有更嚴格的規則。

替代方案：在例外處理把 PostgreSQL 的編碼錯誤轉成 `400`。不採用，因為無法指出欄位，且會把程式錯誤一併當成輸入錯誤。在 JSON 反序列化階段全域拒絕也不採用，因為會改變密碼等欄位的既有行為。

### 2. 申請重設密碼的驗證失敗回 400

登入與重設密碼的 `Email` 是查詢條件，含空字元同樣使查詢失敗。申請重設密碼新增只檢查空字元的 Validator，Handler 驗證失敗時回失敗結果，Controller 只在失敗時回 `400`，成功時仍忽略 Handler 的值並回既有訊息。

不洩漏帳號是否存在：是否回 `400` 只取決於請求內容，發生在查詢會員之前。不加上必填或 Email 格式檢查，避免改變既有回應。

### 3. 提交後的清除傳 `CancellationToken.None`

提交已成立，清除是必須完成的後續動作。六處呼叫改傳 `CancellationToken.None` 並註明理由，這是「向下傳遞 `CancellationToken`」慣例的刻意例外。

- 時間上限：Redis 操作由 StackExchange.Redis 的逾時設定限制，逾時例外已被吸收，不會無限等待。
- 訂單完成後的 Redis 入場鏡像同步維持傳原本的 Token：它不檢查取消，行為不變。
- 清除後請求照常回成功；呼叫端已離線時回應會被丟棄。

替代方案：移除 `RemoveAsync` 的 `CancellationToken` 參數。不採用，因為公開的非同步方法一律接受取消是專案慣例，且介面日後可能有提交前的呼叫端。

## 跨模組慣例對照

- 錯誤格式：沿用 `400`、`title` 為 `Validation`、`errors` 以 camelCase 欄位路徑為鍵（座位為 `seats[0].zoneCode`），見 `docs/api-conventions.md`。沒有新增 `ErrorType`。
- 認證與授權：不變；申請重設密碼仍為匿名端點，目前沒有限流，本 change 不改變。
- 命名與列表端點：不變。

## 安全確認

- 輸入驗證：在 Application 的 Validator；沒有拼接 SQL，查詢仍由 EF Core 參數化。
- 資料庫：沒有新增查詢，沒有 N+1。
- 權限：各端點的 Policy 不變；驗證失敗不改變授權判定的順序。
- 日誌：驗證失敗不記錄欄位內容。

## Risks / Trade-offs

- [既有資料] → PostgreSQL 本來就存不了空字元，既有資料不受影響。
- [之後新增的文字欄位漏加規則] → 仍會回 `500`，與現況相同。以測試逐一列出端點，但無法自動涵蓋新欄位。
- [Redis 變慢時，已取消的請求多占用到 Redis 逾時為止] → 每次清除的上限為 Redis 的逾時設定（2 秒；建立票種清除兩次，約 4 秒），且訂單流程在清除前已歸還資料庫連線；其他三個 Handler 的連線由 `UnitOfWork.CommitAsync` 在提交後關閉。
