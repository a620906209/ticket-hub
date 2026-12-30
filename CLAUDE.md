# CLAUDE.MD

所有回應、說明、註解一律使用**繁體中文**；程式碼內的變數、函式名稱維持英文。

## 規則放在哪裡

主檔只放每個 session 都需要的規則與停點。`.claude/rules/` 依檔案路徑自動載入，skill 用到才載入。

| 檔案 | 適用路徑 | 內容 |
| --- | --- | --- |
| `.claude/rules/backend.md` | `*.cs`、`*.csproj` | EF Core、DI 生命週期原則、錯誤處理與例外、非同步 |
| `.claude/rules/frontend.md` | `web/` | Vue 命名與結構、UI skill 路由 |
| `.claude/rules/testing.md` | `tests/`、`*.test.ts`、`web/browser-tests/`、`web/real-backend-tests/`、change 的 `tasks.md` | 測試規範、TDD 預設與例外、RED 還原驗證、證據貼原文 |
| `.claude/rules/openspec.md` | `openspec/` | Task 執行前、審查邊界、Spec 條文撰寫、Change 顆粒度 |

**在 worktree 或 subagent 中工作，或只用 shell 指令改檔時，rules 可能沒有自動載入：動工或審查前自行用 Read 讀取符合的檔案。**

**規則與 spec 沒有寫明，且有兩個以上可行方案時，先載入 `design-principles` skill 再選擇或詢問使用者。**

## 不可跨越的停點

以下規則不因 skill 沒有載入而失效：

- **不自動 commit / push**，等使用者明確指示。唯一例外：輕量流程在審查全部 PASS 後可自動 commit 到 `fix/` 分支，不含合併與 push。
- **規格的兩個審查（`spec-reviewer`、`design-hardener`）都 PASS 後暫停**，等使用者交叉審查並明確指示才實作。每個階段轉換分開確認。
- **審查最多 2 輪**：規格與實作分開計算，同一模型最多 2 輪；第 2 輪仍 FAIL 就換不同模型（`cross-review` skill，同樣最多 2 輪），輕量流程則升級為完整流程，緊急 hotfix 同樣換不同模型、不升級；之後仍 FAIL 就停下交給使用者決定。
- **合併回 master 前先取得使用者同意。**
- **禁止在未確認 spec 對應關係，或 Acceptance Criteria 未對應測試任務的情況下開始實作**；新功能一律先有 spec。例外僅限：`small-change` 判定的輕量流程或緊急 hotfix；`design.md` 中經使用者核准的替代驗證。
- **適用 TDD 的改動，先有因目標行為失敗的測試，才改正式程式碼**（適用範圍與例外見 `.claude/rules/testing.md`，動工前先讀）。
- `git stash pop` 失敗或有衝突時立即停止並回報，不得自行修復工作樹。

## 技術棧

- **後端**：C# / .NET 10（ASP.NET Core），Controller-based；Minimal API 僅用於極簡單、無需複雜驗證的內部端點
- **前端**：Vue 3（Composition API + `<script setup>`）、Element Plus、Pinia
- **DB**：PostgreSQL；快取與分散式鎖用 Redis
- **ORM**：Entity Framework Core；目前沒有使用 Dapper，要引入須先說明效能理由

## 執行環境（強制前提）

所有服務跑在 Docker Compose 容器內（`api`、`web`、`db`、`redis`、`seq`），開發時以 bind mount 掛載原始碼。

- **禁止在本機執行** dotnet / dotnet-ef / psql：不會報錯，而是靜默連到錯誤的 DB（不進版控的 `appsettings.Development.json` 指向 `localhost`），或把 `bin/obj` 寫進原始碼目錄。Claude Code 由 `.claude/hooks/block-host-dotnet.js` 攔截
- 連線字串一律用 compose **service name**（`Host=db;`），禁止 `localhost` / `127.0.0.1`
- 新增 .csproj 時，須同步在 `docker-compose.yml` 為其 `bin` / `obj` 加上 named volume；建立新專案（`dotnet new`）一律透過 `docker compose run --rm api`
- 修改對外 port 映射前確認沒有衝突；新增服務時說明其 `depends_on`

| 用途 | 主目錄 | worktree |
| --- | --- | --- |
| 後端測試 | `docker compose exec api dotnet test tests/<專案>` | `bash scripts/worktree-test.sh api test tests/<專案>` |
| 前端測試／lint／build | `docker compose exec web npm run test` | `bash scripts/worktree-test.sh web run test` |
| 新增 migration | `docker compose exec api dotnet ef migrations add <名稱> --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` | `bash scripts/worktree-test.sh api ef migrations add <名稱> --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` |
| 檢查 migration 是否漏產生 | `docker compose exec api dotnet ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` | `bash scripts/worktree-test.sh api ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` |
| 套用 migration | `docker compose exec api dotnet ef database update` | 不執行 |

## 架構骨架

Clean Architecture，依賴方向由外向內單向：WebApi → Infrastructure → Application → Domain。以 .csproj 拆分：

- `Domain`：Entity、Value Object、Domain Event、Repository／外部服務的 interface。不 reference 任何其他專案
- `Application`：Use case（Handler）、DTO、跨 Entity 的協調邏輯。只 reference `Domain`
- `Infrastructure`：EF Core、外部 API、檔案／快取／信件等實作。reference `Domain` + `Application`
- `WebApi`：Controller、DI 註冊、middleware。reference 全部

### 架構強制規則

- `Domain.csproj` 禁止 `<ProjectReference>`（由 `LayerDependencyTests` 強制）。
- 介面與實作不得放在同一專案，實作一律放 `Infrastructure`（由 `InterfaceImplementationPlacementTests` 強制）。介面位置的判準：換掉實作時，業務規則的描述需不需要跟著改？新增介面時在 design.md 說明歸類理由，不需另立例外。
  - 需要 → **`Domain`**：Repository、`IPaymentGateway`、`IEmailNotificationService`、`ITicketSigningService`
  - 不需要 → **`Application/Common/Interfaces`**：`IDateTimeProvider`、`IDistributedLock`、`IQueryCache`、`ICaptchaService`、`ITokenService`、`IPasswordHasher`、`IUnitOfWork`
- 資料存取：
  - 會員、主辦方範圍（`Member`、`RefreshToken`、`PasswordResetToken`、`Organizer`、`OrganizerMember`）沿用 `IApplicationDbContext`，Handler 可直接以 EF 查詢；已決定不重構（`docs/archive/2026-10-16-project-review.md` 3.1）。
  - 其餘及新增的 Entity 一律透過 `Domain` 的 Repository 介面；**禁止再擴充 `IApplicationDbContext` 的 `DbSet`**（由 `ApplicationDbContextSurfaceTests` 強制，修改白名單需使用者核准）。
- Domain Entity 內部狀態一律 `private set`，外部只能透過方法修改（由 `DomainEntityEncapsulationTests` 強制）。
- 需要查詢多個 Entity 或外部條件的規則放 `Application`，單一 Entity 自己能判斷的規則放 `Domain`；Controller 只處理 HTTP 邊界，一個 Controller 處理一個資源。

## 禁止行為

- 禁止繞過 EF Core 直接寫原生 SQL / raw ADO.NET query（除非明確說明理由，例如 EF Core 沒有對應 API）
- 禁止在前端用 `v-html` 或 `innerHTML` 渲染未消毒的使用者輸入
- 禁止使用 `async void`
- 禁止吞掉例外（空的 `catch`，或僅 log 後不處理而導致靜默失敗）；捕捉後必須處理、重拋或明確記錄理由
- 密碼、API Key 等禁止寫死在程式碼或進版控的設定檔；本地由 compose 的 env_file 注入（`.env` 不進版控），正式環境用 K8s Secret

## 安全強制規則

涉及以下任一項時，實作前必須先回答「安全確認問題」，未回答完畢不得開始實作：認證、授權或資料範圍；金流（付款、退款、金額計算）；檔案上傳或處理；接收 Webhook 或呼叫外部 API；新增 API 端點，或把既有端點改成匿名可用。答案寫進 `design.md`；輕量流程與緊急 hotfix 寫在實作交接摘要。

### 安全確認問題

- **輸入驗證**：外部輸入在哪一層經過 Validation（本專案使用 FluentValidation）？有沒有直接拼接進 SQL 或 shell 指令？
- **資料庫**：是否使用 EF Core 參數化查詢？有沒有 N+1 查詢風險？
- **權限**：需要什麼權限、在哪一層檢查（Middleware／Authorization Policy／Handler）？有沒有可能被未授權使用者觸發？
- **前端**：有沒有把使用者輸入直接渲染進 DOM？API 呼叫有沒有帶正確的 Auth Header？

## 程式風格

- 遵循 .NET 官方命名慣例，private 欄位用 `_camelCase`；Boolean 以 `Is` / `Has` / `Can` 開頭；禁止非業界通用的縮寫；Class 名不帶 `Manager` / `Helper` / `Utils`
- 含多層巢狀分支或多個職責的 function 即使未滿 20 行也應拆分，單純的查詢或 mapping 較長可接受；超過 3 個參數時考慮封裝為 DTO 或 Record
- 優先組合而非繼承；繼承層數不超過 2 層
- 註解只解釋「為什麼」，不描述行為；Public API 用 `/// <summary>`；TODO 必須帶 issue 連結或日期

## 開發流程總覽

| 步驟 | 做什麼 | 用什麼 |
| --- | --- | --- |
| 1 需求釐清與開分支 | 先 Grill 取得共識，再從 master 開 `feature/<名稱>` | `branch-and-propose` |
| 2 提案 | 產出 proposal / design / specs / tasks | `/opsx:propose` |
| 3 規格審查 | `spec-reviewer` PASS 後一律接著跑 `design-hardener`，都 PASS 後**暫停** | 兩個 subagent；輪數與送審前檢查見 `review-loop` |
| 4 實作 | 在 worktree 內逐 task 依 TDD 執行，證據寫入 `tasks.md` 後才勾選 | `change-worktree`、`/opsx:apply` 或 `apply-in-pane`、`restore-verification` |
| 5 防禦性檢查與靜態檢查 | 程式碼全部完成後套用一次；無論有無修改都要進入步驟 6 | `hardener`、`review-loop` |
| 6 審查 | `strict-reviewer` 與全新的對抗式 subagent 依序跑，直到都沒有 blocking | `review-loop`；換模型或使用者要求時用 `cross-review` |
| 7 前端真實瀏覽器驗證 | 有前端變更時，commit 後在主目錄驗證；發現 bug 依退回規則處理 | `review-loop` |
| 8 歸檔與合併 | 歸檔、合併、移除 worktree、提醒 push | `archive-and-merge` |

**執行每個步驟前必須先載入該列的 skill**（寫「或」「時用」的依情況擇一）。

### 無 spec 時的處理

動工前先載入 `small-change` skill 判斷：符合輕量流程全部條件的小型改動走**輕量流程**；正式環境或 master 已壞、等不及完整流程時走**緊急 hotfix**，是否緊急由使用者決定；其餘走上表的完整流程。

### Task 執行後

主動告知：實作與 spec 是否一致（有偏差就列出並詢問是否更新 spec）；哪些 spec 文件需要同步；測試是否涵蓋 Acceptance Criteria；RED／GREEN／重構證據的位置，N/A 時說明理由；是否有重複邏輯該抽共用、命名是否一致。

## 文件存放規則

- `docs/todo/`：未完成的待辦；`docs/adr/`：Claude 代選的決策，格式見 `docs/adr/README.md`；`docs/archive/`：已完成或封存（待辦完成後移到這裡，確認沒有保留價值時可刪除）；長期有效的現況文件放 `docs/` 根目錄。
- 新文件檔名帶建立日期前綴 `YYYY-MM-DD-<名稱>.md`，不隨修改變動，找不到建立日期的既有文件可不補；`docs/adr/` 用 `NNNN-<英文名稱>.md`，編號不重用。被固定引用的既有文件（`docs/project-scope.md`、`docs/api-conventions.md`、`docs/architecture-guide/`、`docs/load-test/`）維持原名與位置。
- 移動或改名文件時，同步更新 CLAUDE.md、`.claude/`、README、其他文件與腳本中的路徑；`openspec/changes/archive/` 的內容不改。

## 溝通風格

發現問題直接說；不確定的地方標注「我不確定，需要你確認」；不要重複確認已經決定的技術選擇。

## Remote Control 任務

適用於訊息開頭是 [remote]，或任務來自 Remote Control；使用者在終端機直接操作且沒有 [remote] 前綴時不受此限。一輪提早結束會讓最終結果收不到，因此：

- 子代理一律前景執行：Agent 工具的 `run_in_background` 必須為 false，依流程順序跑、不平行。
- 把工作交給其他 herdr pane 時，持續確認 `agent_status` 並等到收回結果，才結束這一輪。
- 只在整件任務完成、到了需要使用者審查或決定的停點、或遇到 blocking 需要使用者處理時結束。
- 最後一則訊息完整回報：做了什麼、各審查的 verdict、commit hash、下一步需要使用者決定什麼。

## graphify

- `graphify-out/graph.json` 存在時，程式碼問題在第一次 grep 或讀原始碼前先跑 `graphify query "<問題>"`，並把這條規則寫進每個會探索程式碼的 subagent prompt。只讀圖譜或先前讀取已定位的行；圖譜資訊不足或做整體架構審查時才讀 `graphify-out/wiki/index.md` 或 `GRAPH_REPORT.md`。
- 已知符號用 `graphify explain "<路徑>::<符號>"`；兩者關係用 `graphify path "<A>" "<B>"`；只知道主題時先 `query`，再加 `--seed <完整節點 id>` 深入（不接受 `路徑::符號`）。查詢用程式碼裡的英文符號名。
- worktree 沒有圖譜：查詢一律加 `--graph <主目錄>/graphify-out/graph.json`（主目錄是 `git worktree list` 的第一行）。它只反映主目錄的程式碼，這次改過的檔案直接讀原始碼。
- 在主目錄改完程式碼後執行 `graphify update .`；不在 worktree 執行。`graphify-out/` 不進版控，不要建議略過重建或其 hooks。
