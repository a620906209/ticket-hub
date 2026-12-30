# Design

## Context

- `ReviewOrganizerHandler` 與 `SuspendOrganizerHandler` 以 `FirstOrDefaultAsync` 讀取後呼叫 Domain 方法，再直接 `SaveChangesAsync`。Domain 方法只檢查記憶體中的狀態，擋不住讀取後才發生的更新。
- 會更新既有 `Organizers` 資料列的只有這兩個 Handler；申請與開發用種子資料只新增。
- `RefreshToken` 已用 `xmin` 作為併發權杖（`RefreshTokenConfiguration`），由 Handler 捕捉 `DbUpdateConcurrencyException`。
- 核准與停權不會互相覆蓋：停權要求 `Approved`，讀到 `Pending` 時在狀態檢查就會以既有的狀態訊息回 409，不會走到寫入；核准提交後才讀取的停權則正常成功。

## Goals / Non-Goals

**Goals:**

- 後完成的審核或停權不覆蓋先完成的結果，並以 409 告知。

**Non-Goals:**

- 前端行為調整、審核歷程紀錄、其他資料表的併發控制。

## Decisions

### 決策 1：以 `xmin` 作為併發權杖（Hank 已同意）

`OrganizerConfiguration` 加入 `builder.Property<uint>("xmin").HasColumnName("xmin").IsRowVersion();`，與 `RefreshTokenConfiguration` 相同。`UPDATE` 會帶上讀取時的 `xmin`，資料列已被更新時影響 0 列，EF Core 拋出 `DbUpdateConcurrencyException`。兩個 `UPDATE` 真正同時執行時，後者等前者提交後重新比對條件，結果相同。

這會套用到所有經 EF 更新 `Organizer` 的程式碼，日後新增的寫入者也受保護，但必須自行處理衝突。

未採用：悲觀鎖（`FOR UPDATE`）需要交易與新的查詢方法，審核的衝突機率低，不值得；條件式 `UPDATE`（`ExecuteUpdate`）會繞過 Domain 方法。

### 決策 2：衝突回 409，不自動重試，停權一併處理（Hank 已同意）

兩個 Handler 只在 `SaveChangesAsync` 外捕捉 `DbUpdateConcurrencyException`，回傳 `Result.Failure(Error.Conflict(...))`；其他 `DbUpdateException` 照常往外拋。不自動重試，因為審核是人的判斷，應由管理員看到最新狀態後再決定。停權若不處理，加上權杖後會變成 500。

### 決策 3：衝突訊息沿用 `Conflict`，使用固定文字（ADR 0051）

兩個 Handler 共用同一個定義：「這筆主辦方資料剛被其他操作更新，請重新整理後確認最新狀態。」不重新查詢最新狀態，不新增 `ErrorType`。

### 決策 4：衝突不另外記錄日誌（ADR 0052）

請求日誌已有路徑、狀態碼 409 與 TraceId。

### 決策 5：Migration

- 名稱 `AddOrganizerConcurrencyToken`。`xmin` 是 PostgreSQL 每張表都有的系統欄位，不需建立。仍需要 migration，因為 model snapshot 與設定不一致時 `MigrateAsync` 會失敗。
- 預期 Npgsql 產生 SQL 時略過系統欄位，Up 與 Down 都不含 `ALTER TABLE`。這一點未經驗證，由 task 1.2 的測試確認；若產生的 SQL 會動到 `xmin`，把 Up／Down 內容改為空，保留 Designer 與 snapshot。
- 部署沒有資料異動。滾動更新期間，舊版實例不檢查權杖，仍可能覆蓋；全部更新後即受保護。回復舊版不需處理資料。

## 跨模組慣例對照

| 項目 | 依據 `docs/api-conventions.md` | 本次 |
|---|---|---|
| 錯誤類型 | `Conflict` → 409 | 沿用，不新增 `ErrorType` |
| 錯誤格式 | `ResultExtensions` 產生 ProblemDetails（`title`、`detail`、`traceId`） | 沿用 |
| 授權 | `/api/admin/*` 使用 `AdminOnly` | 不變 |

`RefreshToken` 的併發衝突回 401，是因為 Token 已失效；審核與停權是資源狀態衝突，因此回 409，與既有的 ORG-REVIEW-005、ORG-SUSPEND-002 一致。該文件不需修改。

## 安全確認

- **輸入驗證**：外部輸入只有路由的 `{id:guid}`，審核者取自 Token，本次沒有新增輸入。沒有拼接 SQL 或 shell 指令。
- **資料庫**：全部經 EF Core 參數化查詢；每個請求一次讀取、一次更新，沒有 N+1。
- **權限**：沿用 `AdminOrganizersController` 的 `AdminOnly` Policy，未授權者無法觸發。409 訊息是固定文字，不含其他管理員的身分或主辦方資料。
- **前端**：不修改。既有頁面以文字插值顯示 `detail`，API 呼叫經 `httpClient.ts` 帶入 Auth Header。

## 測試策略

- 整合測試（Testcontainers 的 PostgreSQL）以 `SaveChangesInterceptor` 在敗方讀取之後、寫入之前，讓勝方以另一個 DbContext 執行真正的 Handler 並提交，順序固定，不依賴時間。做法同 `RefreshTokenGraceConcurrencyTests`。
- HTTP 測試以同樣方式確認回應是 409 而不是 500，做法參考 `QueryCountingWebApplicationFactory` 的攔截器註冊。
- `ReviewedByMemberId` 有外鍵，兩位審核者都必須是實際存在的 Member。

## Risks / Trade-offs

- 日後新增更新 `Organizer` 的程式碼若沒有處理衝突，會回 500 → 決策 1 已寫明；以失敗呈現，不會默默覆蓋。
- 兩位管理員同時做出相同決定時，後者也會看到 409 → 訊息請對方確認最新狀態；不視為成功，才能讓審核者紀錄與畫面一致。
- 審核頁收到 409 後不會自動重新載入清單，管理員需手動重新整理 → 既有行為，不在本次範圍，訊息已提示。
