# 驗收閘門與端點授權自動化待辦（2027-01-02）

狀態：**未開始**。

## 背景

檢視 `CLAUDE.md`、`.claude/rules/`、`.github/workflows/ci.yml` 與現有測試後，確認專案在架構邊界測試、TDD 還原驗證（`scripts/verify-test-evidence.sh`）與 CI 基礎檢查已相當完整，但仍有三個驗收與收斂缺口尚未由機器強制把關：

1. 全域 Controller Action 的授權屬性與匿名白名單目前仍靠人工／review 檢查，缺少像 `ApiConventionRuleTests` 同等級的反射測試。
2. `.github/workflows/ci.yml` 的 `backend` job 未執行 `dotnet ef migrations has-pending-model-changes`，若本機或 worktree 遺漏檢查，CI 不會攔截漏建 migration。
3. 本機／worktree 缺少單一合併前總閘門腳本，收尾驗證分散在多條指令，容易漏跑部分測試專案或路徑檢查。

---

## 待辦清單（依優先順序）

### 1. 端點授權與匿名白名單測試（優先度：高）

目標：將 `CLAUDE.md`「新增 API 端點，或把既有端點改成匿名可用」的安全紅線升級為自動化回歸防線，杜絕漏掛 `[Authorize]` 或誤開匿名存取。

- [ ] **新增 `tests/ProjectC.WebApi.Tests/Common/EndpointAuthorizationRuleTests.cs`**（比照 `ApiConventionRuleTests.cs` 與 `ApplicationDbContextSurfaceTests.cs` 的反射＋雙向白名單風格）：
  - 掃描 `ProjectC.WebApi` 中所有非抽象 `ControllerBase` 子類的公開 Action（排除 `[NonAction]` 與非路由方法），並加上 `MinimumExpectedControllerCount` 下限防止掃描空過。
  - **禁止隱性匿名**：每個 Action 本身或其所屬 Controller 必須明確標註 `[Authorize]` 或 `[AllowAnonymous]`，兩者皆無時失敗。
  - **匿名端點雙向白名單**：所有實際生效為 `[AllowAnonymous]`（或未覆寫匿名狀態）的 Action，必須精確符合白名單（多出未核准端點失敗，白名單內出現已不存在的過期項目亦失敗）。
  - **管理端點 Policy 強制**：`api/admin/*` 路由底下的 Controller／Action 強制要求具備 Admin 相關 Policy，防止僅掛上一般登入 `[Authorize]`。
- [ ] **同步文件**：於 `CLAUDE.md`「架構強制規則」或「安全強制規則」簡短標註由 `EndpointAuthorizationRuleTests` 強制。

**完成條件**：
- 任意新增一個未標註授權屬性或標註 `[AllowAnonymous]` 的測試 Action 時，測試立即失敗並指出 `Controller.Action`。
- 既有 `ProjectC.WebApi.Tests` 全數通過，且白名單與 `docs/api-conventions.md` 一致。

---

### 2. CI 補齊 EF Core Pending Migration 檢查（優先度：高）

目標：防止修改 Entity 或 EF Core Fluent API 後遺漏產生 migration，卻仍通過 PR CI。

- [ ] **更新 `.github/workflows/ci.yml` 的 `backend` job**：
  - 在 `dotnet test ProjectC.slnx --no-restore` 之前或之後加入 `dotnet ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi`。
  - 確認 runner 安裝 `dotnet-ef` 的方式（優先檢查是否改用 `.config/dotnet-tools.json` 固定版本，或於 workflow 明確指定與 SDK 一致的 `dotnet-ef` 版本）。

**完成條件**：
- 模擬修改任一 Entity 欄位且不建立 migration 時，CI `backend` job 失敗。
- 正常程式碼下 CI `backend` job 通過，且不影響既有 Testcontainers 測試執行。

---

### 3. 本機／worktree 單一合併前驗收閘門腳本（優先度：中）

目標：將收尾時分散的驗收命令收斂成單一不可漏項的閘門，降低人工或 AI 僅跑部分測試就合併的風險。

- [ ] **新增 `scripts/verify-gate.sh`**（自動偵測主目錄使用 `docker compose exec`，或在 worktree 委派 `scripts/worktree-test.sh`）：
  - 依序執行：
    1. `dotnet ef migrations has-pending-model-changes`
    2. 全套後端測試（`ProjectC.slnx`，涵蓋單元、整合與架構測試）
    3. 前端 `lint`、`test`、`build`
    4. `bash scripts/check-doc-paths.sh`
  - 任一步驟失敗即以非零碼中止並明確印出失敗階段。
- [ ] **補上腳本自測**（比照 `scripts/tests/` 既有風格）並於 `CLAUDE.md` 更新合併前驗收指令說明。

**完成條件**：
- 在主目錄與 worktree 皆可一鍵跑完完整驗收，且任一檢查失敗時正確回傳非零退出碼。
- `bash scripts/check-doc-paths.sh` 通過。

---

## 動工前要確認

- **流程判定**：三項可拆成獨立改動逐一推進；動工前依 `CLAUDE.md` 先以 `small-change` 判斷走輕量流程或正式 OpenSpec。
- **匿名端點盤點**：實作項目 1 時，須確認現有 `[AllowAnonymous]` 端點清單（如登入、註冊、驗證碼、公開活動查詢、健康檢查等）是否皆為預期公開。
- **CI 工具版本**：實作項目 2 時，確認 `dotnet-ef` 要用 `dotnet-tools.json` 納入版控固定版本，還是在 `ci.yml` 指定版本安裝。

## 參考關聯

- 既有跨模組慣例測試：`tests/ProjectC.WebApi.Tests/Common/ApiConventionRuleTests.cs`
- 既有凍結白名單範本：`tests/ProjectC.Architecture.Tests/ApplicationDbContextSurfaceTests.cs`
- 既有 OWASP 安全自動化待辦：`docs/todo/2026-12-31-owasp-security-automation-todo.md`
