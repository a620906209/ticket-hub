# Ticket-Hub — 高效能高併發售票系統

[![CI](https://github.com/a620906209/ticket-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/a620906209/ticket-hub/actions/workflows/ci.yml)

![Ticket-Hub](docs/images/banner.png)

> 個人作品專案，主軸情境為「熱門活動搶票」：抗高併發、防超賣、防黃牛，並涵蓋建立活動 → 選位/購票 → Mock 付款 → 出票（QR Code）→ 現場核銷的完整流程。
>
> 本 README 為求職 / 面試展示用途，說明專案範疇、技術棧、目前完成度，以及開發過程中如何與 AI 協作（含實際使用的工具與工作流程，而非僅是「有用 AI 寫程式」的空泛說明）。
>
> GitHub Repository：[github.com/a620906209/ticket-hub](https://github.com/a620906209/ticket-hub)
>
> 專案內的 C# 命名空間沿用開發初期代號 `ProjectC.*`（`ProjectC.Domain`／`ProjectC.Application` 等），對外產品名稱統一為 **Ticket-Hub**，兩者指同一個專案。

---

## 1. 專案定位

以「情境 B：高併發防黃牛」為主軸的售票系統，核心目標依優先順序：

1. **抗高併發與庫存一致性**（不超賣、開賣不當機）
2. **防黃牛 / 防機器人搶票**（Rate limiting、排隊機制）
3. **售票效率**（主辦方自助上架、買家流暢結帳）

技術驗證指標：模擬 **500 併發**搶購同一場次 **50 張票**，目標 **0% 超賣**、**P95 回應時間 < 500ms**。

完整範疇規劃見 [`docs/project-scope.md`](docs/project-scope.md)。

## 2. 技術棧

| 分類 | 選型 |
|---|---|
| 後端 | C# / .NET 10（ASP.NET Core，Controller-based MVC） |
| 前端 | Vue 3（Composition API + `<script setup>`）+ TypeScript + Vite + Element Plus + Pinia |
| 資料庫 | PostgreSQL 16 |
| ORM | Entity Framework Core |
| 快取 / 分散式鎖 / 排隊 | Redis（查詢快取、Leader Election、排隊入場 Sorted Set） |
| 可觀測性 | Serilog + Seq（結構化 log、TraceId） |
| 壓力測試 | k6（`loadtest` profile，只在壓測時單次執行） |
| 認證 | JWT（Access Token + Refresh Token） |
| 限流 | `Microsoft.AspNetCore.RateLimiting`（分區限流，搶購端點 + 登入端點各自獨立 policy） |
| 電子票券 | QRCoder（本地產生 QR Code，內容為 HMAC 簽章過的 Ticket ID，防偽造） |
| 驗證 | FluentValidation |
| 測試 | xUnit + FluentAssertions + Moq + Testcontainers（PostgreSQL 整合測試） |
| 靜態分析 | SonarAnalyzer.CSharp + Microsoft.CodeAnalysis.NetAnalyzers |
| 容器化 | Docker Compose（本機開發全流程容器化，不需在主機安裝 .NET SDK / Node.js / PostgreSQL） |

## 3. 架構

![架構總覽](docs/images/architecture-overview.png)

本機以 Docker Compose 部署五個常駐 service（`web` / `api` / `db` / `redis` / `seq`），另有只在壓測時執行的 `k6`。`api` 內部採 Clean Architecture 分層，依賴方向由外向內單向：

```
WebApi → Infrastructure → Application → Domain
```

- **Domain**：Entity、狀態機、有業務語意的介面（Repository、`IPaymentGateway`、`IEmailNotificationService` 等）；不參照任何專案或套件。
- **Application**：Use case 協調邏輯、DTO、純技術性介面（`IDateTimeProvider`、`IDistributedLock`、`IQueryCache` 等）；專案參照只有 Domain。
- **Infrastructure**：EF Core 實作、Redis、Mock 金流、QR Code 產生等技術細節。
- **WebApi**：Controller、DI 註冊、middleware（含全域例外處理、JWT 驗證、限流）。

資料存取有兩套寫法並存：售票側（活動、票種、座位、訂單、票券、排隊）走 Domain 定義的 Repository；會員與主辦方側的 Handler 直接使用 `IApplicationDbContext`（暴露 EF Core `DbSet`），因此 Application 參照了 EF Core 套件。這是早期會員系統沿用下來的寫法，評估後決定不重構，改為規定不再擴充、新 Entity 一律走 Repository，詳見 [`docs/archive/2026-10-16-project-review.md`](docs/archive/2026-10-16-project-review.md)。

核心實體關係：

```
Organizer → Event → TicketType（RequiresSeat 開關：座位制／純計數制）
                          ↓（座位制才存在）
                        Seat
Order → OrderItem → Ticket（電子票券，核銷用）
```

座位鎖定採**悲觀鎖**（資料庫交易鎖 + 固定順序取鎖避免死鎖），純計數票種庫存扣減沿用同一套模式。

## 4. 功能完成度

依 MoSCoW 分級（完整規劃見 [`docs/project-scope.md`](docs/project-scope.md) 第 2 節）：

**Phase 1（Must）— 已全數完成**，核心流程可 end-to-end 跑通：

- 活動 / 票種建立與上架（座位制、純計數制兩種模式）
- 座位選擇與鎖定（悲觀鎖，防死鎖）
- 訂單建立與結帳流程（`IPaymentGateway` 抽象化 + Mock 實作，展示依賴反轉）
- 電子票券產出（QR Code + HMAC 簽章防偽造）
- 核銷 API（`PATCH /api/admin/tickets/{id}/redeem`，併發防重複核銷、狀態機驗證）
- 會員系統整合登入（JWT）
- 前端 RWD（買家購票/訂單查詢、主辦方管理後台）

**Phase 2（Should）— 已全數完成**：

- 主辦方銷售報表（依票種彙總營收/售出張數）
- Rate limiting / 排隊機制（搶購端點分區限流）
- 登入 Rate limiting（防暴力破解）
- Email 通知（`IEmailNotificationService` 介面 + Mock 實作，結構化 log 記錄）
- 可觀測性（Serilog + Seq、HTTP／背景服務 TraceId 與結構化 log）

**Phase 3（Could）— 已全數完成**：

- Redis Queue Leader Election：透過 Redis 分散式鎖確保多實例下每輪僅由一個實例推進排隊
- 排隊入場推進改用 Redis Sorted Set + Lua 原子操作（Postgres 仍為持久化真相來源）
- Redis 一般查詢快取（cache-aside，寫入時明確失效 + TTL 安全網）
- 現場核銷掃碼前端：支援相機掃描與手動輸入備援
- 多租戶主辦方管理介面：申請、平台審核、切換主辦方，活動／訂單／核銷／報表依主辦方隔離
- 實名制驗證：一次性登記、需實名活動的下單與核銷比對
- CAPTCHA：註冊、登入、加入排隊三個端點

**Phase 3 完成後的補強**（見 [`docs/project-scope.md`](docs/project-scope.md) 第 8 節）：

- 開賣時間：活動可設定開賣／停售時間，下單與加入排隊在販售期間外拒絕
- k6 壓力測試與兩輪下單 P95 優化（結果見下方「已知限制」）
- 下單請求上限：每筆訂單最多 50 張、請求 body 大小限制，前端同步提示上限
- 活動開始時間驗證：未帶 UTC 時區或為極端值時回 400（原本回 500）
- 登出撤銷 Refresh Token、訂單確認頁、待付款訂單可在明細頁付款／取消
- 前端：手機版版面、色彩對比 WCAG AA、bundle 拆分、後台手機版導覽

### 已知限制

- **P95 < 500ms 只有部分達成**：500 併發搶 50 張、0% 超賣在 k6 實測中全數達成。下單 P95 經兩輪優化，暖機後兩種票種都在 500ms 內（數量票約 370–415ms、座位票約 241ms）；但驗收規則要求「api 重建後第一次執行（冷啟動）也要通過」，數量票冷啟動約 918ms，**判定未達成**；座位票正式流程沒有在冷啟動下驗收，以量測組態補測冷啟動，5 次中有 4 次 ≥ 500ms。冷啟動多出的時間大半花在開資料庫連線（推測與 JIT、從零建立連線有關，未驗證）。候選解法是 Redis 預扣閘門（售完後的請求不進資料庫），但需要重新驗證超賣保證，收尾時決定暫緩。完整數據見 [`docs/load-test/p95-phase2-report.md`](docs/load-test/p95-phase2-report.md)
- **量測環境是本機 Docker Compose**（WSL2），不是正式部署環境；數字只代表相對改善幅度
- **金流、Email 都是 Mock 實作**，沒有串接真實第三方服務；只提供電子票券，不處理活動取消／退款（範疇決策見 [`docs/project-scope.md`](docs/project-scope.md) 第 2 節 Won't）。Mock 在所有環境無條件註冊，密碼重設因此也沒有投遞管道。Production 預設拒絕以 Mock 付款／Email 啟動（`OptionsValidationException`），僅限展示／驗證時須設定 `Mocks__AllowInProduction=true` 明示放行（啟動時記一筆 Warning），**不得用於收費**
- **尚未達可對外收費上線的狀態**：2026-11-12 的 Production Readiness Review 判定 No-Go（Mock 金流、反向代理後登入限流分區失效、無 TLS、無備份等），完整發現與上線最低必要條件見 [`docs/review/production-readiness-report-2026-11-12.md`](docs/review/production-readiness-report-2026-11-12.md)，待辦見 [`docs/review/TODO.md`](docs/review/TODO.md)
- **前端 UI 審視的 P2 項目與買家探索頁改版暫緩**，見 [`docs/archive/2026-10-08-ui-ux-review.md`](docs/archive/2026-10-08-ui-ux-review.md) 第 6 節
- **部分平台管理功能只有後端**：會員停用／啟用、主辦方停權只有 API，沒有前端入口；平台 Admin 帳號沒有註冊或管理介面，只能由啟動時的機制建立（非 Development 環境由 `ProductionAdminBootstrapper` 依 `AdminBootstrap__*` 設定建立首位 Admin，Development 由 `DevelopmentDataSeeder`），該機制不提供密碼輪替
- **商業模式中的買家服務費不實作**：僅為範疇規劃時的示意，與高併發／防黃牛主軸無關，已列入 Won't
- 以上缺口與架構偏差的完整盤點見 [`docs/archive/2026-10-16-project-review.md`](docs/archive/2026-10-16-project-review.md)

## 5. 本機執行

所有服務跑在 Docker Compose 容器內，**不需要在本機安裝 .NET SDK / Node.js / PostgreSQL**。

```bash
# 1. 複製環境變數範本並依需要調整（JWT/HMAC 簽章金鑰務必自行更換）
cp .env.example .env

# 2. 啟動全部服務
docker compose up -d

# 3. 套用資料庫 migration（API 啟動時不會自動執行）
docker compose exec api dotnet ef database update --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi

# API：http://localhost:8080（Swagger UI 見 /swagger）
# 前端：http://localhost:5173
```

修改 `src`／`web/src` 下的原始碼會透過 bind mount 觸發 hot reload，不需重啟容器；新增 NuGet 套件或 npm 套件才需要 `docker compose restart api` / `web`。

### 示範帳號

平台沒有對外開放的 Admin 註冊管道，第一個 Admin 由啟動時的機制建立：非 Development 環境由 `ProductionAdminBootstrapper` 依 `AdminBootstrap__Email`／`AdminBootstrap__Password` 在資料庫尚無 Admin 時建立（設定方式見 [`docs/archive/2026-11-10-deployment-env-vars.md`](docs/archive/2026-11-10-deployment-env-vars.md)）；Development 環境則由開發用的 `DevelopmentDataSeeder` 建立，以下為本機示範的步驟（見「已知限制」）：

1. 在 `.env` 取消註解並設定 `DEV_SEED_ADMIN_EMAIL`、`DEV_SEED_ADMIN_PASSWORD`（範例見 [`.env.example`](.env.example)，密碼請自行設定）
2. 套用 migration 後執行 `docker compose restart api`；seeder 會在啟動時建立該 Admin 帳號，以及一個由它擁有、已核准的主辦方（名稱預設 `Demo Organizer`）。若啟動當下還有未套用的 migration，seeder 會略過並在 log 留下警告

買家帳號不預先建立，直接在前端「註冊」頁自行註冊（需輸入圖形驗證碼）。

### Demo 流程

以下流程用兩個瀏覽器視窗（或一般視窗 + 無痕視窗）分別登入 Admin 與買家，較容易觀察雙方畫面：

1. **主辦方上架**（Admin 帳號）
   - 登入後從會員選單的「我的主辦方」按「切換」，進入主辦方後台
   - 「場館管理」：建立場館，再於同頁「建立座位圖」（可批次產生，例如 A 區 1–20 號）
   - 「活動管理」→「建立活動」：選擇場館與座位圖，可設定開賣時間、是否需實名；建立後回到活動列表，於頁面下方「建立票種」為活動加上票種（座位制以分區代碼對應座位圖，或關閉「是否綁座位」改為純計數制）

   ![主辦方上架流程：建立場館與座位圖、建立活動、為活動建立票種](docs/images/ticket-hub-demo-organizer.gif)
2. **買家購票**（買家帳號）
   - 首頁活動列表 → 活動明細 → 選座位（或數量）→「下一步」→ 勾選注意事項後「確認訂單」，訂單進入待付款，保留 10 分鐘
   - 訂單成立後直接進入訂單明細，顯示付款期限與剩餘時間；按「確認付款」（Mock 金流）後出票，明細的每張票會顯示 Ticket ID 與「查看 QR Code」
   - 若活動設定需實名，下單前需先在會員選單的「實名資料」登記一次

   ![買家購票流程：選座位、確認訂單、付款後出票並顯示 QR Code](docs/images/ticket-hub-demo-buyer.gif)

   （此動畫錄製於改版前：下單後先回到活動列表、再由提示前往付款，現在會直接進入訂單明細。）
3. **現場核銷**（Admin 帳號）
   - 主辦方後台「票券核銷」：進入後會啟用相機掃描 QR Code；沒有第二台裝置時按「改用手動輸入」，貼上訂單明細的 Ticket ID。同一張票再次送出會顯示「此票券已核銷過」
4. **報表與訂單**（Admin 帳號）
   - 「訂單管理」查看主辦方範圍內的訂單；「活動管理」列表每列的「銷售報表」顯示依票種彙總的售出張數與營收

   ![主辦方後台：手動輸入 Ticket ID 核銷、重複核銷被拒、查看銷售報表（錄製時相機畫面以空白畫面代替）](docs/images/ticket-hub-demo-admin.gif)
5. **平台審核**（選用）
   - 用另一個買家帳號在「我的主辦方」頁前往申請建立主辦方，Admin 由右上角的區域切換進入平台管理，在「主辦方審核」核准後，該帳號即可切換到新主辦方操作後台

排隊機制、限流與 CAPTCHA 的觸發條件見各自的規格（[`openspec/specs/`](openspec/specs/)）；高併發行為以 k6 驗證，見 [`docs/load-test/`](docs/load-test/)。

### 測試

```bash
# 後端（xUnit，含 Testcontainers 整合測試）
docker compose exec api dotnet test

# 前端（Vitest）
docker compose exec web npm run test
```

版面測試（Playwright，真實 Chromium、後端 API 以假資料代替）在本機執行，方式見 [`web/README.md`](web/README.md) 的「測試」。

GitHub Actions（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 push 到 master 與 PR 時自動執行同一組後端測試，以及前端 lint、Vitest、build、版面測試。

#### 真實後端瀏覽器測試（不進 CI，需手動執行）

用真實的後端、資料庫、Redis、nginx 與瀏覽器，確認「寫入結果不明」（前端逾時、閘道 504、連線中斷）時畫面顯示的訊息與後端實際狀態相符，以及海報下架與恢復在買家端生效。腳本另外建立一套用完即刪的 Compose 環境（專案名 `projectc-real-backend`，不掛載原始碼、不使用開發資料庫），測試期間會暫停其中的後端。

```bash
# 全部四組
bash scripts/run-real-backend-tests.sh

# 只跑一組：timeout（前端逾時）、gateway（504）、reload（重新載入的時序）、poster（海報下架）
bash scripts/run-real-backend-tests.sh poster
```

所需時間（2026-12-30 實測，映像已建置過）：全部約 12 分鐘（696～704 秒）；單組約 timeout 6 分鐘、reload 5 分鐘、gateway 2～3 分鐘、poster 1～2 分鐘。

前置需求：

- Docker Desktop 已啟動，在 Git Bash（或其他 bash）執行
- 本機已有 `redis:7-alpine` 與 `postgres:16-alpine` 映像。腳本不會下載這兩個，缺少時請自行 `docker pull`
- `web/node_modules` 已安裝（`npm --prefix web ci`）與 Playwright 的 Chromium（`cd web && npx playwright install chromium`）
- 第一次建置映像時會下載 [`deploy/api.Dockerfile`](deploy/api.Dockerfile)、[`deploy/web.Dockerfile`](deploy/web.Dockerfile) 指定的基底映像與 NuGet、npm 套件，需要網路，時間較長

清除：正常結束、測試失敗或按 Ctrl+C 時腳本自行清除（清除中請勿連續再按；清不完時會印出清除指令）。同一時間只能有一次執行。若前次執行被強制終止（關閉終端機、關機），腳本會拒絕開始並印出清除指令；確認沒有另一次執行正在進行後，在專案根目錄執行：

```bash
docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api
docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans
docker container rm -v projectc-real-backend-lock
```

失敗時的頁面快照可能含測試帳號的密碼，產物目錄 `web/node_modules/.tmp/real-backend-test-results` 仍存在時請刪除。

## 6. 開發流程：Spec-First + AI 協作

這個專案刻意採用**先寫規格、審查通過再實作**的流程，而非直接讓 AI 產生程式碼——目的是控制 AI 輔助開發常見的風險（規格漂移、審查盲點、樣板程式碼掩蓋邏輯錯誤）。以下是實際使用的工具與分工，不是通用的「有用 Copilot」描述。

### 6.1 使用的 AI 工具

- **Claude Code**：主要的 pair-programming 工具，負責規格撰寫、程式碼實作、測試撰寫、程式碼審查。
- **Devin**：`.agents/agents/` 放置對應 `.claude/agents/` 的審查規則，作為第二個 AI 工具的交叉查核（兩者規則需人工同步，非自動鏡射）。

### 6.2 規格驅動流程（OpenSpec）

功能開發不是「描述需求後直接生成程式碼」，而是走固定流程：

```
branch-and-propose → openspec-propose（產出 proposal/design/tasks/specs）
    → spec-reviewer 審查規格
    → design-hardener 設計加固（視需要）
    → openspec-apply-change（依 tasks 逐項實作）
    → strict-reviewer 審查程式碼變更
    → openspec-archive-change（歸檔並同步正式 specs）
```

每個階段對應一個自訂 Claude Code Skill 或 Subagent：

| 元件 | 類型 | 職責 |
|---|---|---|
| `spec-scope` | Skill | 專案初期一次性宏觀需求盤點，產出 `docs/project-scope.md` |
| `branch-and-propose` | Skill | 從 master 同步、開新分支、進入提案流程 |
| `openspec-propose` | Skill | 產出單一功能的 proposal / design / tasks / specs |
| `spec-reviewer` | Subagent | **實作前**審查規格文件：需求完整性、邊界情況、安全與權限需求、AC 與測試任務雙向對應、與既有規格一致性 |
| `design-hardener` | Subagent | spec-reviewer 通過後、實作前，依條件審查安全、容器 runtime、第三方相依性、加密與失效模式 |
| `openspec-apply-change` | Skill | 依 tasks 清單逐項實作 |
| `apply-in-pane` | Skill | 說「幫我實作目前的 change」時另開 herdr pane，在該 change 的 git worktree 內以新 session 執行 `/opsx:apply`，完成後銜接 `cross-review`（實作 pane 保留、自己跑 strict-reviewer 與 cross-review，reviewer pane 往下切；主 session 只下指令與核對） |
| `cross-review` | Skill | 以 herdr 另開 pane，用 Claude Code (Opus) 或 Devin CLI 跑 spec-reviewer / strict-reviewer；同一模型審 2 輪仍未通過時也改走這裡，外部最多 2 輪；執行端只修正，外部 PASS 後才做最後一次審查（實作情境由實作 pane 跑 strict-reviewer，主 session 不審） |
| `hardener` | Skill | Application / Repository 層程式碼變更完成後，套用防禦性檢查清單（參數驗證、Entity 存在性、狀態機驗證、並發處理、`CancellationToken` 傳遞、例外邊界、日誌遮蔽） |
| `strict-reviewer` | Subagent | **實作後**審查 git 變更：測試覆蓋、Clean Architecture 分層、EF Core 使用、安全性、命名慣例，並在容器內實際執行測試 |
| `review-loop` | Skill | 送審流程：靜態檢查、審查順序與輪數上限、真實瀏覽器驗證與退回規則 |
| `restore-verification` | Skill | 還原修改後重跑測試，證明測試在沒有這次修改時會失敗 |
| `change-worktree` | Skill | git worktree 的建立、使用與移除 |
| `small-change` | Skill | 沒有 OpenSpec change 的小改動與緊急 hotfix 流程 |
| `openspec-archive-change` | Skill | 完成後歸檔提案、同步正式 specs |
| `archive-and-merge` | Skill | 歸檔、合併回本機 master、清理 worktree、提醒 push |

規格文件保留在 [`openspec/changes/archive/`](openspec/changes/archive/)（每個功能一份 proposal/design/tasks/specs），可對照 git 歷史逐一檢視每個功能從規劃到實作的完整過程。由 Claude 代選的規格決策另記在 [`docs/adr/`](docs/adr/README.md)。

### 6.3 AI 審查的實際限制（誠實揭露）

多輪自動化審查（`spec-reviewer` + `strict-reviewer` 兩層，甚至同一功能審過多次都回報 PASS）**不代表沒有問題**。開發過程中多次是由人工複審才抓到自動化審查漏掉的問題，例如：

- 併發情境下 `ChangeTracker` 快取與資料庫實際狀態不一致
- Mock 實作掩蓋了真實資料庫層級的邊界情況
- 同一個修正 pattern 沒有同步套用到相似的另一處
- 測試 fixture 的影響範圍未完整列舉，改動波及未預期的測試

因此實際流程是「AI 兩層自動審查 + 人工複審」為最終把關，AI 審查降低了人工複審的工作量，但不能取代它。這點刻意寫在這裡，是因為它是這個專案在「如何負責任地使用 AI 輔助開發」上最真實的心得，而不是行銷話術。

## 7. 專案結構

```
src/
  ProjectC.Domain/          # Entity、狀態機、業務語意介面（Repository 等）
  ProjectC.Application/     # Use case 協調邏輯、DTO、技術性介面
  ProjectC.Infrastructure/  # EF Core、Redis、Mock 金流、QR Code、Email 等實作
  ProjectC.WebApi/          # Controller、DI 註冊、middleware
tests/                      # 對應四層各自的測試專案（xUnit）
web/                        # Vue 3 前端（買家 + 主辦方後台）
openspec/
  changes/archive/          # 已完成功能的規格文件（proposal/design/tasks/specs）
  specs/                    # 目前正式規格（單一事實來源）
loadtest/                   # k6 壓測腳本
docs/
  project-scope.md          # 專案宏觀範疇盤點
  api-conventions.md        # 跨模組共用慣例（認證、錯誤格式、資料命名、列表分頁）
  architecture-guide/       # 架構導覽（單一 HTML，瀏覽器直接開 index.html）
  adr/                      # 由 Claude 代選的決策與流程規則的理由
  todo/                     # 進行中、尚未完成的待辦與前置條件文件
  archive/                  # 已完成或封存的審視與報告（檔名含建立日期）
  load-test/                # 壓測與 P95 優化報告
.github/workflows/ci.yml    # GitHub Actions：後端測試 + 前端 lint／測試／build
.claude/agents/             # spec-reviewer / design-hardener / strict-reviewer 審查規則定義
.claude/rules/              # 依檔案路徑自動載入的規範（後端、前端、測試、OpenSpec）
.claude/skills/             # 自訂 OpenSpec 工作流 Skill
.agents/agents/             # Devin 對應的審查規則（人工同步 .claude/agents）
```
