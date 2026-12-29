每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。還原驗證用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。

## 1. 設定

- [ ] 1.1 新增 `PasswordResetRateLimitingOptions`、註冊與啟動時驗證（PWRL-010、011）
  - 先建立只有兩個屬性、沒有預設值與驗證的空類別並註冊，讓測試可編譯；此時尚無目標行為。
  - 測試：新增 `Startup/PasswordResetRateLimitingOptionsStartupTests`，比照 `PosterImageOptionsStartupTests`。兩個設定鍵各以 `0`、`-1` 啟動，斷言失敗且訊息含類別名稱與設定鍵；未提供設定時斷言為 `(5, 300)`。主機不得套用 `TestHostConfiguration` 的放寬值。
  - 預期 RED：主機成功啟動沒有拋例外；預設值為 `(0, 0)`。
  - 實作：預設值、`[Range(1, int.MaxValue)]`、`ValidateDataAnnotations`、加入 `EagerOptionsValidationExtensions`。
  - 同步 `ServiceRegistrationSnapshot.baseline.txt`，確認差異只有新設定類別的註冊；`ServiceRegistrationSnapshotTests` 通過。
  - 紀錄（RED／GREEN／重構）：

## 2. 端點限流

- [ ] 2.1 申請重設密碼套用 `password-reset-request` 政策（PWRL-001～009、012）
  - 測試：新增 `Auth/PasswordResetRateLimitingTests`，使用 `ClientIpRateLimitedWebApplicationFactory`（加入此政策的小額度，額度與時間窗都與登入不同，誤讀登入設定時測試會失敗），每個測試用不同來源 IP。
    - PWRL-001、002：以已註冊會員送出恰好等於額度的次數，斷言皆為 `200`、本文為既有的成功訊息，且該會員的 Token 筆數等於送出次數；下一次為 `429` 且筆數不變。
    - PWRL-003、004：超額後以已註冊與未註冊的 Email 各送一次，比對去除 `traceId` 的本文，並斷言 `Content-Type`、`status`、`title`、`traceId`、`Retry-After`。`Retry-After` 須能區分此政策與登入的時間窗；實際值先在 GREEN 時確認，再決定斷言相等或範圍。
    - PWRL-005：等於額度次數的含空字元申請皆為 `400`，下一次合法申請為 `429`。
    - PWRL-006、007：在 `ClientIpRateLimitingTests` 的兩個 Theory 加入 `password-reset-request` 案例。`SendAsync` 目前只分登入與驗證碼，須新增以格式正確的 Email 送 `POST /api/auth/password-reset/request` 的分支；`ExhaustQuotaAsync` 目前固定用登入的額度，須改為依端點取額度。此案例在耗用額度時與用戶端 B 都斷言回 `200`，不只斷言「不是 `429`」。
    - PWRL-008：兩個方向各一個案例，切換端點前先斷言前一個端點已回 `429`，後送出的申請重設密碼斷言 `200`、登入斷言密碼錯誤的 `401`。
    - PWRL-012：先斷言申請重設密碼已回 `429`，再對三個端點各送一次，斷言各自為該端點的預期狀態碼（無效 Token 的失敗、註冊成功），避免路徑打錯而得到 `404` 仍通過。
    - PWRL-009：依 `design.md` 決策 4 以輪詢等待恢復。
  - 預期 RED：PWRL-002～007、009 收到 `200`（或 `400`）而非 `429`。PWRL-008、012 因前置的 `429` 斷言失敗而為 RED，但這不能證明計數獨立；PWRL-001 修改前即通過。三者都須以 `mutate` 證明會失敗：PWRL-001 將政策的 `PermitLimit` 改為設定值減 1；PWRL-008 將端點改用 `login` 政策；PWRL-012 將屬性移到 `AuthController` 類別層級。
  - 實作：新增政策與分區函式，端點加上 `[EnableRateLimiting]`；`TestHostConfiguration` 放寬此額度。
  - GREEN：上述測試，加上既有 `PasswordResetRequestValidationTests`（AER-NUL-004、005）、`LoginRateLimitingTests`、`AuthControllerTests`。
  - 紀錄（RED／GREEN／重構）：
  - 還原驗證（`restore`，移開 `AuthController.cs` 的變更）與 `mutate` 紀錄：

## 3. 文件

- [ ] 3.1 更新文件。TDD：N/A（純文件）；以 `bash scripts/check-doc-paths.sh` 通過驗證
  - `docs/api-conventions.md`：新增此政策的條目，並將其加入 IP 分區鍵的共用清單。
  - `docs/todo/2026-11-02-deployment-prerequisites.md` 限流段：外層代理未還原位址時全站共用此額度，任何人用完額度就能讓其他人都無法申請重設密碼。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md`：勾選「申請重設密碼沒有限流」。

## 4. 最終檢查

- [ ] 4.1 hardener 最終檢查：對本次變更逐項核對檢查清單，記錄結果；發現缺漏時先補 RED 測試
  - 紀錄：
- [ ] 4.2 全套測試與靜態檢查：`tests/` 下所有後端測試專案全數通過（AER-NUL-001、002、003、006 行為不變，由其中的既有測試涵蓋）；`openspec validate password-reset-rate-limiting` 與 `bash scripts/check-doc-paths.sh` 通過；貼上各專案摘要行
  - 紀錄：
- [ ] 4.3 審查：`strict-reviewer` 與對抗式審查都沒有 blocking，記錄每輪模型與 verdict
  - 紀錄：
