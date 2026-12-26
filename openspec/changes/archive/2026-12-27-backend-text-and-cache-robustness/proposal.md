## Why

`docs/todo/2026-12-24-buyer-ux-followup-todo.md` 記錄了兩個後端問題：

- 文字欄位含空字元（`\u0000`）時會通過驗證，PostgreSQL 的 `text` 無法存放而丟例外，API 回 `500`。呼叫端的輸入錯誤被回報成伺服器錯誤。
- 建立活動、建立票種、開關熱門搶購與訂單異動在資料庫提交後才被呼叫端取消時，快取清除沿用同一個 `CancellationToken` 而略過，買家要等 TTL 到期才看到新內容；請求也會以取消例外結束。

## What Changes

- 會送進資料庫（寫入或作為查詢條件）的文字欄位含空字元時，於 Validator 拒絕，回 `400 Validation` 並標示欄位。
- 申請重設密碼的端點原本沒有 Validator，新增只檢查空字元的 Validator。
- 交易提交後的快取清除不再接受請求的取消。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `api-error-responses`：新增「文字欄位不接受空字元」。
- `query-caching`：新增「提交後的快取清除不受請求取消影響」。

## Impact

- `src/ProjectC.Application`：共用驗證規則、九個請求 Validator、`RequestPasswordResetHandler`、四個呼叫快取清除的檔案。
- `src/ProjectC.WebApi`：`AuthController` 的申請重設密碼、新 Validator 由既有的組件掃描註冊，不需另外加註冊程式碼。
- 不改資料庫結構、前端與端點路徑。
- 顆粒度：兩個 capability、8 項 task，不拆分。
