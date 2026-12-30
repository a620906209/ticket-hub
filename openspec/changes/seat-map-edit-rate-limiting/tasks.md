# Tasks

在 worktree 內執行。後端測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，前端為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。

## 1. 後端限流

- [ ] 1.1 設定類別與啟動驗證（SRL-012、013，design 決策 3）
  - 測試：
    - 新增 `tests/ProjectC.Application.Tests/Common/SeatMapEditRateLimitingOptionsTests.cs`：預設值為 10／60；0 與負數驗證失敗（SRL-012、013）。
    - `Startup/RateLimitingOptionsFailFastTests.cs` 新增一組：`SeatMapEditRateLimiting` 的兩個值各為 0 與負數時，啟動丟出 `OptionsValidationException`（SRL-013）。
  - 預期 RED：先建立只有兩個屬性、沒有預設值與驗證的類別，讓測試能編譯。預設值測試得到 0 而不是 10；驗證測試得到通過而不是失敗；啟動測試沒有丟出例外。
  - 實作：補上預設值與 `[Range]`；註冊設定並加入 `EagerOptionsValidationExtensions`；`appsettings.json` 新增設定節；更新 `Startup/ServiceRegistrationSnapshot.baseline.txt`。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.2 兩個修改端點套用 `edit-seat-map`（SRL-006～011，design 決策 1、2、3）
  - 測試：新增 `Admin/SeatMapEditRateLimitingTests.cs`，比照 `SeatMapRateLimitingTests`，以額度 2 次、時間窗 300 秒的 factory 啟動；每個測試使用各自的管理員帳號，避免互相消耗額度。
    - SRL-006：整張修改與設定排各一個案例，超過額度的請求使用目前版本並含實際變更，沒有限流時會成功。斷言 429、`ProblemDetails` 的 `status`／`title`／`traceId`、`Retry-After`；從資料庫讀回的座位、排與版本和第 2 次成功後相同，設定排的案例另確認沒有新增排的異動紀錄；JSON 語法錯誤的本文仍回 429。
    - SRL-007：對兩張座位圖各用一個端點，前兩次成功，第三次 429。
    - SRL-008：甲用完額度並確認下一次請求回 429，再由乙編輯同一張座位圖成功。
    - SRL-009：依序送出回 400（座位清單為空）與 409（版本不符）的請求，第三次有效請求回 429，座位圖不變。
    - SRL-010：同一會員 Id 先用沒有 `Admin` 角色的 Token 送 3 次得 403，未帶 Token 送 3 次得 401，再以 `Admin` Token 送 2 次皆成功。
    - SRL-011：用完編輯額度後，查詢清單、明細與建立座位圖皆成功。
  - 預期 RED：SRL-006、007、008（甲）、009 的第三次請求沒有回 429。SRL-010、011 在修改前就會通過，RED 標 N/A，用途是防止套用範圍或順序錯誤，另以下列 mutate 證明會失敗。
  - 實作：`RateLimitingServiceCollectionExtensions` 新增政策，兩個 action 加上 `[EnableRateLimiting]`；`TestHostConfiguration.cs` 將額度放寬為 1000，`deploy/docker-compose.real-backend.yml` 放寬為 100000，避免既有測試被限流。
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path src/ProjectC.WebApi/Controllers/SeatMapsController.cs -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests`，SRL-006～009 應失敗。
  - mutate（一次一項）：分區鍵改為固定字串 → SRL-008 失敗；`[EnableRateLimiting]` 移到類別層級 → SRL-011 的查詢失敗；兩個 action 改用 `create-seat-map` 政策 → SRL-006～009 至少一項失敗；`UseRateLimiter` 移到 `UseAuthentication` 之後、`UseAuthorization` 之前 → SRL-010 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證／mutate）：

- [ ] 1.3 既有座位圖編輯測試維持通過
  - 執行 `SeatMapAdminEndpointTests`、`SeatMapConcurrencyTests`、`RequestBodyLimitsKestrelTests`、`SeatMapRateLimitingTests`。
  - TDD：N/A，沒有新增行為，確認放寬設定生效且建立座位圖的限流不變。
  - 紀錄：

## 2. 前端

- [ ] 2.1 編輯頁顯示 429 訊息（AWU-SEATMAP-EDIT-025，design 決策 4）
  - 測試：`SeatMapEditPage.test.ts` 新增 `[AWU-SEATMAP-EDIT-025]`，未使用與使用中的座位圖各一個案例：第一次儲存回 429，斷言訊息為「請求過於頻繁，請稍後再試」、變更數不變、沒有「重新載入」、「儲存」可按；第二次儲存送出的內容與第一次相同，API 共呼叫 2 次，成功後顯示儲存成功且錯誤訊息消失。
  - 預期 RED：畫面沒有「請求過於頻繁，請稍後再試」。
  - 實作：`showSaveFailure` 新增 429 分支。
  - 既有 AWU-SEATMAP-EDIT-001～024 的行為不變，由既有測試驗證，須維持通過：001 在 `SeatMapManagementPage.test.ts`；002～013、015～024 在 `SeatMapEditPage.test.ts` 與 `web/src/utils/seatMapEdit.test.ts`；014 在 `web/browser-tests/narrowScreen.spec.ts`。
  - 紀錄（RED／GREEN／重構）：

## 3. 文件與收尾

- [ ] 3.1 更新 `docs/api-conventions.md` 的限流清單，並勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的對應待辦
  - TDD：N/A，純文件。以 `bash scripts/check-doc-paths.sh` 確認路徑。
  - 紀錄：

- [ ] 3.2 hardener 最終檢查與全套驗證
  - 程式碼全部完成後套用一次 `hardener`，逐項寫明適用或不適用。
  - 執行 `ProjectC.Application.Tests`、`ProjectC.WebApi.Tests`、`ProjectC.Architecture.Tests`、前端全套測試、lint、build、`npm --prefix web run test:browser`（在本機執行，容器內沒有瀏覽器）、`openspec validate seat-map-edit-rate-limiting`。
  - 紀錄：
