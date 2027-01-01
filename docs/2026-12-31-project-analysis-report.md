# Ticket-Hub（ProjectC）專案深度分析報告

> **報告基準日期**：2026-12-31  
> **分析基準 Commit**：`2fbbf28`（`master`）  
> **涵蓋維度**：技術棧、系統架構、工具鏈、開發與業務流程、專案特色、功能完整度、資訊安全

---

## 1. 執行摘要與專案總覽

**Ticket-Hub**（原始碼命名空間為 `ProjectC.*`）是一個以「**高併發搶票、防超賣、防黃牛**」為核心場景的全端電子售票系統，涵蓋「場館與座位圖管理 → 活動與票種上架 → 排隊/驗證碼/選位購票 → 付款確認 → HMAC 簽章 QR Code 出票 → 現場相機掃碼核銷 → 主辦方銷售報表與多租戶平台管理」的端到端業務閉環。

### 1.1 專案規模量化指標（截至 2026-12-31）

| 指標類別 | 統計數據 | 備註 |
|---|---|---|
| 開發歷程 | 2026-08-13 ～ 2026-12-31 | 共 **732 個 Commits**，持續演進超過 4.5 個月 |
| 後端原始碼（`src/` + `tools/`） | **370 個 `.cs` 檔** | Domain 67、Application 172、Infrastructure 62、WebApi 64、LoadTest Seeder 5 |
| 資料庫遷移（EF Migrations） | **24 個 Migration** | 皆含 `Up()` / `Down()`，搭配 PostgreSQL 16 |
| 後端 API 資源控制器 | **17 個 Controller** + **3 個背景服務** | 涵蓋買家端、主辦方後台、平台管理、驗證碼、排隊、海報代管 |
| 後端自動化測試 | **395 個測試檔**（6 個測試專案） | Domain 14、Architecture 6、Application 95、Infrastructure 94、WebApi 183、Seeder 3 |
| 前端原始碼（`web/src/`） | **37 個 `.vue`** + **54 個 `.ts`** | 涵蓋買家前台、主辦方後台、平台管理員後台 |
| 前端自動化測試 | **75 個單元測試檔** + **10 個 Playwright E2E/版面規格** | 含 Vitest 亂序測試、Bundle 檢查、真實瀏覽器版面與真實後端容錯測試 |
| 規格與架構決策文件 | **44 份正式 OpenSpec** / **104 個歸檔 Change** / **52 篇 ADR** | 規格為單一事實來源（SSOT），CI 自動驗證規格結構 |

### 1.2 整體評價結論

- **工程品質與架構紀律**：顯著高於一般個人或同規模商業作品，具備完整的 Clean Architecture 自動化架構測試、嚴謹的併發鎖定與壓測實證、高規格的資安縱深防禦（含 SSRF 防護、細粒度限流、安全標頭、Refresh Token 重用偵測）與極具特色的 Spec-First AI 協作治理體系。
- **商業上線就緒度（Go / No-Go）**：
  - **展示 / 技術驗證環境**：**可達標（Go）**（需依環境設定 `Mocks__AllowInProduction=true` 或於非 Production 展示）。2026-11-12 Production Readiness Review（PRR）指出的多數高風險基礎設施漏洞（反向代理 IP 還原與限流失效、Edge 安全標頭與 CSP、Mock 服務 Production 啟動守門、過期訂單清理 Leader Lock、DB 逾時與連線池控制、登入時間差枚舉防護等）皆已於 11–12 月間修復。
  - **正式對外收費上線**：**尚未就緒（No-Go）**，主因為金流與 Email 通知仍為 Mock 實作、密碼重設缺乏投遞管道，且尚缺真實 TLS 終結點、PostgreSQL 備份與還原演練、Prometheus/OpenTelemetry 指標與告警，以及台灣個資法當事人權利（刪除/匯出）機制。

---

## 2. 技術棧分析（Technology Stack）

專案採用現代化、強型別且高生態成熟度的技術組合，並落實版本集中管理與開源授權風險控管。

| 層級 / 分類 | 選型與版本 | 關鍵用途與工程考量 |
|---|---|---|
| **後端框架** | **C# / .NET 10**（ASP.NET Core Controller-based MVC） | 採用最新 LTS/現行世代 .NET 10；控制器處理 HTTP 邊界，僅健康檢查探針採 Minimal API 風格 |
| **前端框架** | **Vue 3.5**（`<script setup>`）+ **TypeScript 6.0** + **Vite 8.2** | 搭配 **Element Plus 2.14**、**Pinia 4.0**、**Vue Router 5.2**、`unplugin-vue-components` 自動按需引入、`jsqr` 現場掃碼 |
| **主資料庫** | **PostgreSQL 16**（`postgres:16-alpine`） | 強一致性交易真相來源；利用 `FOR UPDATE` / `FOR SHARE` 列鎖與 `xmin` 系統欄位做併發控制 |
| **ORM** | **Entity Framework Core 10** + **Npgsql 10** | 透過 `Directory.Packages.props` 集中管理版本；禁止隨意手寫原生 SQL，僅於列鎖需求使用參數化 `FromSqlInterpolated` |
| **快取 / 鎖 / 排隊** | **Redis 7**（`redis:7-alpine` + `StackExchange.Redis 3.1`） | 負責查詢快取（Cache-Aside）、多副本 Leader Election 分散式鎖、排隊入場 Sorted Set + Lua 原子推進、圖形驗證碼狀態 |
| **驗證與加密** | **JWT**（`System.IdentityModel.Tokens.Jwt 8.22`）、**BCrypt.Net-Next 4.2**、**HMAC-SHA256** | Access Token + Refresh Token 輪替與寬限期；票券內容以 HMAC-SHA256 簽章防偽造；**FluentValidation 12.1** 處理輸入驗證 |
| **票券與驗證碼影像** | **QRCoder 1.8**、**SixLabors.ImageSharp 2.1.11** + **Drawing/Fonts 1.0.0** | **刻意釘選 ImageSharp 2.1.x / Drawing 1.0.0（Apache 2.0）**，避免 3.x 起改為 Split License 的授權合規問題 |
| **限流機制** | `Microsoft.AspNetCore.RateLimiting` | 9 種獨立命名分區策略（會員 / 來源 IP / 主辦方）＋全域海報圖片並行限流器 |
| **可觀測性** | **Serilog 4.4** + **Seq 2026.1** | 結構化日誌、`TraceIdLoggingMiddleware`、異常訊息遮罩（`ExceptionMaskingSink`）；透過純量 `Seq__ServerUrl` 控制啟用 |
| **測試框架** | **xUnit 2.9** + **FluentAssertions 8.10** + **Moq** + **Testcontainers 4.14** + **NetArchTest.Rules** | 後端支援真實 PostgreSQL/Redis 容器整合測試與架構規則測試；前端使用 **Vitest 4.1** + **Playwright 1.66** |
| **靜態分析** | **SonarAnalyzer.CSharp** + **Microsoft.CodeAnalysis.NetAnalyzers** + **ESLint 10** + **vue-tsc** | 程式碼品質、安全性規則與型別檢查 |
| **壓力測試** | **Grafana k6 2.3.0** + 自建 `ProjectC.LoadTest.Seeder` | 獨立 `loadtest` profile，專用於 500 併發搶票與 P95 分段剖析 |
| **容器與編排** | **Docker Compose** + **Nginx** + **Kubernetes Manifests** | 開發期全容器化（含 Windows Named Volume 效能優化）；正式映像採多階段建置與 `@sha256` Digest 釘版 |

### 2.1 套件與授權治理亮點

- **中央套件管理（CPM）**：根目錄 `Directory.Packages.props` 啟用 `ManagePackageVersionsCentrally` 與 `CentralPackageTransitivePinningEnabled`，能直接釘選傳遞相依修補漏洞（例如釘選 `Microsoft.Bcl.Cryptography 10.0.16` 以修補 `GHSA-jhxf-6qff-p2jg` DoS 漏洞）。
- **API 型別自動同步**：前端提供 `generate:api-types`（`openapi-typescript`），直接從後端 `/openapi/v1.json` 生成 TypeScript 型別定義。

---

## 3. 系統架構分析（System Architecture）

### 3.1 系統部署拓樸與元件互動

```mermaid
flowchart LR
    Client["買家 / 主辦方 / 管理員瀏覽器"]
    Proxy["前置反向代理 / Ingress (TLS 終結)"]
    Nginx["Web 容器 (Nginx :8080)<br/>靜態資源 + CSP/HSTS + 反向代理"]
    API["API 容器 (.NET 10 :8080)<br/>K8s Replicas: 2"]
    DB[("PostgreSQL 16<br/>持久化真相來源 + 列鎖")]
    Redis[("Redis 7<br/>排隊 ZSET / 分散式鎖 / 快取 / CAPTCHA")]
    Seq["Seq (:5341)<br/>集中結構化日誌"]
    Ext["外部海報來源<br/>(PublicAddressConnector SSRF 防護)"]

    Client -->|HTTPS| Proxy
    Proxy -->|HTTP + X-Forwarded-Proto| Nginx
    Nginx -->|"/api/* (覆寫 X-Forwarded-For)"| API
    API -->|EF Core / Npgsql| DB
    API -->|StackExchange.Redis / Lua| Redis
    API -->|Serilog Sink| Seq
    API -.->|海報代管下載| Ext
```

### 3.2 後端 Clean Architecture 分層設計

後端嚴格遵循單向依賴的 Clean Architecture，並以獨立 `.csproj` 切分四層：

```
ProjectC.WebApi  ──▶  ProjectC.Infrastructure  ──▶  ProjectC.Application  ──▶  ProjectC.Domain
```

1. **Domain 層（`ProjectC.Domain`）**：
   - 包含核心 Entity、狀態機、領域例外（`DomainException` 及子類）與具業務語意的介面（各 `I*Repository`、`IPaymentGateway`、`IEmailNotificationService`、`ITicketSigningService`、`ITicketQrCodeGenerator`）。
   - **零外部專案參照**；所有 Entity 狀態屬性皆為 `private set`，僅能透過領域方法變更狀態以保證不變量（Invariants）。
2. **Application 層（`ProjectC.Application`）**：
   - 依業務功能垂直切分資料夾（`Authentication`、`Captcha`、`Events`、`Members`、`Orders`、`Organizers`、`Posters`、`PurchaseQueue`、`Tickets`、`Venues`），採 Request / Validator / Handler 模式組織 Use Case。
   - 定義純技術性介面（`IDateTimeProvider`、`IDistributedLock`、`IQueryCache`、`ICaptchaService`、`ITokenService`、`IPasswordHasher`、`IUnitOfWork`、`IPosterImageDownloader`）與統一的 `Result` / `Error` 錯誤模型。
3. **Infrastructure 層（`ProjectC.Infrastructure`）**：
   - 實作 EF Core `DbContext`、Fluent API Entity Configurations、24 個 Migrations、Repository、Redis 服務（含 Lua 腳本）、BCrypt、JWT、HMAC 簽章、QR Code 與 CAPTCHA 影像產生、安全海報下載器、以及 Mock 金流/Email 服務。
4. **WebApi 層（`ProjectC.WebApi`）**：
   - 負責 HTTP 邊界（17 個單一資源 Controller）、模組化 DI 擴充方法（19 個 `*ServiceCollectionExtensions.cs`）、Middleware Pipeline、全域例外處理（RFC 7807 `ProblemDetails`）、健康檢查（`/health/live`、`/health/ready`）與 3 個背景服務（`PurchaseQueueAdmissionService`、`ExpiredOrderCleanupService`、`PosterImageBackfillService`）。

#### 程式碼層級強制驗證（Architecture Tests）
專案最具價值的設計之一，是透過 `tests/ProjectC.Architecture.Tests`（基於 `NetArchTest.Rules`）將架構規範轉為 **CI 會失敗的自動化測試**：
- `LayerDependencyTests`：強制 `Domain` 無外部專案參考、依賴方向不可逆轉。
- `DomainEntityEncapsulationTests`：強制 Domain Entity 不得出現 `public set`。
- `InterfaceImplementationPlacementTests`：強制介面與實作不得放在同一專案，實作一律歸屬 `Infrastructure`。
- `ApplicationDbContextSurfaceTests`：鎖死 `IApplicationDbContext` 的 `DbSet` 白名單，防止開發者繞過 Repository。
- `DependencyInjectionValidationTests`：驗證 DI 註冊完整性與生命週期正確性。

#### 資料存取雙軌制（已文件化的技術債邊界）
- **售票與核心活動側**（`Event`、`TicketType`、`EventSeat`、`Order`、`Ticket`、`PurchaseQueueEntry`、`PosterImage`、`PosterTakedownRecord` 等）：完全走 Domain Repository 介面。
- **早期會員與主辦方側**（`Member`、`RefreshToken`、`PasswordResetToken`、`Organizer`、`OrganizerMember`）：直接注入 `IApplicationDbContext` 使用 EF Core 查詢。專案在檢視後明文決策「不重構舊程式，但以 `ApplicationDbContextSurfaceTests` 凍結白名單，所有新 Entity 一律走 Repository」，展現務實的技術債治理。

### 3.3 核心領域模型關係

```mermaid
erDiagram
    Organizer ||--o{ OrganizerMember : "has"
    Member ||--o{ OrganizerMember : "belongs to"
    Member ||--o| MemberRealName : "registers"
    Member ||--o{ RefreshToken : "owns"
    Organizer ||--o{ Venue : "manages"
    Venue ||--o{ SeatMap : "defines"
    Organizer ||--o{ Event : "hosts"
    Event ||--o| PosterImage : "rehosts"
    Event ||--o{ PosterTakedownRecord : "audits"
    Event ||--o{ TicketType : "offers"
    TicketType ||--o{ EventSeat : "has (when RequiresSeat=true)"
    Event ||--o{ PurchaseQueueEntry : "queues"
    Member ||--o{ Order : "places"
    Order ||--|{ OrderItem : "contains"
    OrderItem ||--o{ Ticket : "issues"
```

### 3.4 高併發防超賣與效能架構

1. **悲觀鎖定與防死鎖順序**：
   - 座位制票種：透過 `SELECT ... FOR UPDATE ORDER BY "Id"` 以固定 ID 順序取得列鎖，徹底消除多座位同時鎖定時的資料庫死鎖（Deadlock）。
   - 純計數制票種：鎖定對應的 `TicketType` 列進行原子庫存扣減。
   - 票券核銷與訂單狀態變更：同樣採列鎖 + `ReloadAsync` 重新載入最新狀態，防止併發重複核銷或過期清理與買家取消/付款之間的競態條件。
   - 主辦方審核與停權：2026-12-31 最新合併的 `organizer-review-concurrency` 確保併發審核/停權同一筆主辦方時僅先完成者生效，後完成者回傳 `409 Conflict`。
2. **兩輪 P95 效能優化（B1 + B2）**：
   - **B1（降級活動列鎖）**：下單時對 `Event` 列由排他鎖 `FOR UPDATE` 改為共享鎖 `FOR SHARE`，解除不同座位/票種下單在 `Event` 列上的全體序列化瓶頸（同時維持與主辦方切換排隊模式 `FOR UPDATE` 的互斥一致性）。
   - **B2（單連線交易生命週期）**：每筆下單請求僅向連線池借用一次連線（顯式 `OpenConnectionAsync`），大幅降低交易前查詢與開啟交易之間的連線池重複排隊等待，並使售完後的「提早 409」在交易外即時生效。
3. **分散式排隊與多副本協調**：
   - **Redis Sorted Set + Lua 原子推進**：將排隊名額控制與入場推進移至 Redis 透過 Lua 腳本原子執行，PostgreSQL 仍保留為持久化真相來源，背景服務定期校正一致性。
   - **Leader Election**：`PurchaseQueueAdmissionService` 與 `ExpiredOrderCleanupService` 皆透過 `IDistributedLock`（Redis 分散式鎖）確保 K8s 多副本環境下每輪僅由單一 Leader 執行；兩者失效模式刻意區分——排隊入場推進採 **Fail-Closed**（Redis 不可用時跳過推進，避免超發入場資格），過期訂單清理採 **Fail-Open**（Redis 不可用仍可清理，正確性由資料庫列鎖兜底）。

### 3.5 前端架構設計

- **技術分層**：`src/api/`（請求封裝與逾時控制）、`src/stores/auth.ts`（Pinia 認證狀態）、`src/router/`（權限守衛與路由懶載入）、`src/layouts/`（買家/後台/平台管理版面）、`src/pages/`（`buyer/`、`admin/`、`organizers/` 共 37 個元件）。
- **工程韌性設計**：
  - **多分頁 Session 一致性（`multi-tab-session-consistency`）**：跨分頁協調 Refresh Token 換發，避免多分頁同時刷新引發 token 撤銷或切換帳號後的身分混用。
  - **寫入結果不明（Unknown Outcome）容錯**：針對前端逾時、閘道 504 或連線中斷，精準區分「確定失敗」與「結果不明」，提示買家先查詢訂單狀態而非盲目重送。
  - **WCAG AA 無障礙與行動端適配**：座位按鈕對比度達 3:1、排隊狀態語音朗讀（a11y）、手機版跳轉選位與後台行動導覽、Vite Bundle Splitting 與自動化體積檢查（`test:bundle`）。

---

## 4. 工具鏈與工程基礎設施（Tooling & Infrastructure）

### 4.1 容器化與編排配置

| 環境 / 檔案 | 設計重點 |
|---|---|
| **本機開發**（`docker-compose.yml`） | 5 個常駐服務（`db`、`redis`、`seq`、`api`、`web`）＋ `loadtest` profile（`k6`）。針對 Windows bind mount I/O 效能問題，將 NuGet 快取、各 `.csproj` 的 `bin/` `obj/` 及 `web/node_modules` 全數配置為獨立 **Named Volumes**。透過掛載 `/var/run/docker.sock`（DooD）與固定網路名稱 `projectc_default`，讓容器內的 Testcontainers 可正確啟動臨時 DB/Redis 容器。 |
| **正式映像**（`deploy/api.Dockerfile`、`deploy/web.Dockerfile`） | 多階段建置，所有基底映像皆釘選精確版本與 **`@sha256` 多架構 Digest**。後端產出兩個獨立 target：`runtime`（基於 `aspnet:10.0.16`，非 root `USER $APP_UID`）與 `migrator`（自包含單檔 `efbundle`，基於 `runtime-deps:10.0.16`，正式環境無需安裝 SDK）。 |
| **Kubernetes**（`k8s/00` ～ `60`） | 完整涵蓋 Namespace、ConfigMap、Secret 範本、Postgres、Redis、Seq、Migrator Job、API Deployment（`replicas: 2`、`maxUnavailable: 0`、`preStop: sleep 5`、`terminationGracePeriodSeconds: 30`、對應 Host Header 的 `startupProbe`/`livenessProbe`/`readinessProbe`）、Web Service 與細粒度 **NetworkPolicy**（限制 DB 僅 `api`/`migrator` 可連、Redis/Seq 僅 `api` 可連、API 僅 `web` 可連）。 |

### 4.2 CI/CD 與多層次測試金字塔

GitHub Actions（`.github/workflows/ci.yml`）在每次 `push` 至 `master` 或建立 PR 時執行 4 個並行 Job（固定 `ubuntu-24.04` 與版本化 Runner 避免環境漂移）：

1. **`backend`**：執行全方案 6 個測試專案（單元測試 + `NetArchTest` 架構測試 + Testcontainers 真實 PostgreSQL/Redis 整合測試）。
2. **`openspec`**：執行 `@fission-ai/openspec@1.14.1 validate --all` 確保所有規格結構合法。
3. **`frontend`**：執行 ESLint → Vitest 正常順序 → **Vitest 隨機順序（`--sequence.shuffle.tests`）**以揪出狀態洩漏測試 → `vue-tsc` + Vite build → Playwright Chromium 真實瀏覽器版面與 CSP 測試（`browser-tests/`）。
4. **`docs`**：執行 `scripts/check-doc-paths.sh` 驗證所有文件引用路徑無失效連結，並對維運腳本本身執行單元測試（`scripts/tests/*.test.sh`）。

此外，專案另備有 **手動觸發的真實後端瀏覽器容錯測試**（`scripts/run-real-backend-tests.sh`）：建立用完即刪的隔離 Compose 環境（`deploy/docker-compose.real-backend.yml`），透過實際暫停後端容器（`docker compose pause api`）與雙 Nginx 配置，在真實 Chromium 中驗證前端逾時、閘道 504、重載競態與海報下架行為。

### 4.3 壓力測試與自動化維運腳本

- **壓測工具鏈（`loadtest/` + `tools/ProjectC.LoadTest.Seeder`）**：包含 `count-ticket.js`、`seat-ticket.js`、`baseline.js`、`aggregate.js` 等 k6 腳本，以及資料庫等待事件採樣（`sample-db-waits.sh`）、分段延遲匯出（`export-measure-phases.sh`）、基準報告防篡改驗證（`check-baseline-reports.sh`）。
- **資安與維運驗證腳本（`scripts/`）**：涵蓋 `verify-edge-headers.sh`、`verify-image-pinning.sh`、`verify-k8s-manifests.sh`、`verify-production-images.sh`、`verify-test-evidence.sh`、`worktree-test.sh` 與海報下架稽核查詢腳本（`list-taken-down-posters.sh`）。

### 4.4 AI 協作與程式碼圖譜工具

- **Claude Code 客製化治理體系（`.claude/`）**：
  - **Rules（4 份）**：依路徑自動載入 `backend.md`、`frontend.md`、`testing.md`、`openspec.md`。
  - **Subagents（3 個）**：`spec-reviewer`（實作前規格審查）、`design-hardener`（安全與失效模式加固審查）、`strict-reviewer`（實作後程式碼與容器測試審查）。
  - **Skills（22 個）**：涵蓋 OpenSpec 全生命週期、Worktree 隔離、跨模型審查（`cross-review`）、防禦性檢查（`hardener`）、RED 還原驗證（`restore-verification`）等。
  - **Hooks（`block-host-dotnet.js`）**：於工具呼叫前主動攔截本機 `dotnet` 指令，強制所有編譯與測試均在 Docker 容器內執行。
- **Graphify 程式碼知識圖譜（`graphify-out/`）**：建立程式碼符號與呼叫關係圖譜，加速 AI 探索與架構影響範圍評估。

---

## 5. 開發與業務流程分析（Workflows & Business Flows）

### 5.1 核心端到端業務流程

```mermaid
sequenceDiagram
    actor Org as 主辦方 (Admin/Organizer)
    actor Buyer as 買家
    participant API as Ticket-Hub API
    participant Redis as Redis
    participant DB as PostgreSQL

    Note over Org,DB: 1. 上架階段
    Org->>API: 建立場館與批次座位圖 / 建立活動(開賣時間、實名制、海報) / 建立票種
    API->>DB: 持久化活動與座位資料（必要時安全下載代管海報）

    Note over Buyer,DB: 2. 搶票與排隊階段（熱門模式開啟時）
    Buyer->>API: 取得 CAPTCHA → 加入排隊 (POST /queue)
    API->>Redis: 驗證 CAPTCHA（Fail-Closed）並加入 ZSET 排隊
    loop 背景服務 (Leader Election)
        API->>Redis: Lua 原子推進名額 → 授予入場資格 (TTL)
    end

    Note over Buyer,DB: 3. 下單鎖定階段
    Buyer->>API: 送出訂單 (POST /api/orders，受限流與上限 50 張保護)
    API->>DB: 單一連線交易：Event FOR SHARE → Seat/TicketType FOR UPDATE ORDER BY Id
    DB-->>API: 鎖定成功（保留 10 分鐘）或 409 Conflict（0% 超賣）
    API-->>Buyer: 建立待付款訂單（逾時由背景服務釋放庫存）

    Note over Buyer,DB: 4. 付款與出票階段
    Buyer->>API: 確認付款 (POST /api/orders/{id}/confirm)
    API->>DB: 呼叫 IPaymentGateway (Mock) → 訂單轉已付款 → 產生票券
    API-->>Buyer: 產出含 HMAC-SHA256 簽章的電子票券 QR Code

    Note over Org,DB: 5. 現場核銷階段
    Org->>API: 相機掃碼或手動輸入 Ticket ID (PATCH /api/admin/tickets/{id}/redeem)
    API->>DB: 驗證簽章、主辦方歸屬、實名比對與列鎖防重複核銷
    DB-->>Org: 核銷成功 / 重複核銷拒絕
```

### 5.2 Spec-First + AI 協作開發流程

本專案將 AI 輔助開發制度化為一套可稽核的 **8 階段 Spec-First 工程流程**：

```mermaid
flowchart LR
    S1["1. 需求釐清與開分支<br/>(branch-and-propose)"] --> S2["2. OpenSpec 提案<br/>(proposal/design/specs/tasks)"]
    S2 --> S3["3. 雙層規格審查<br/>(spec-reviewer + design-hardener)<br/>【人工停點】"]
    S3 --> S4["4. Worktree 隔離 TDD 實作<br/>(RED 還原驗證 + 貼證據)"]
    S4 --> S5["5. 防禦性與靜態檢查<br/>(hardener + lint/analyzers)"]
    S5 --> S6["6. 對抗式 / 跨模型程式碼審查<br/>(strict-reviewer + cross-review)"]
    S6 --> S7["7. 真實瀏覽器驗證<br/>(Playwright / 實機畫面)"]
    S7 --> S8["8. 歸檔規格與合併<br/>(archive-and-merge)<br/>【人工核准】"]
```

- **不可跨越的治理停點（Guardrails）**：
  - 規格審查與實作審查各自上限 2 輪，若仍未通過則強制透過 `cross-review` 切換不同 AI 模型審查，再失敗即交由人工裁決。
  - 凡涉及認證授權、金流、檔案處理、外部 API 或新增/匿名化端點，實作前強制在 `design.md` 回答「安全確認問題」。
  - 強制 TDD 與 RED 還原驗證（`restore-verification`）：證明測試在還原正式碼修改後確實會失敗，杜絕無效測試。
  - 不自動 `commit` / `push` / 合併 `master`，保留最終人工把關權。
- **誠實揭露的 AI 審查限制**：專案在 `README.md` 坦誠記錄，即便經過多輪 AI 自動審查全數 PASS，開發過程仍多次仰賴人工複審才發現如 EF `ChangeTracker` 與資料庫併發狀態不一致、Mock 掩蓋真實 DB 邊界、修補未同步套用至相似路徑等問題——證明流程定位是「**AI 降低人工審查負載，而非取代人工把關**」。

---

## 6. 專案特色與技術亮點（Key Highlights）

1. **架構規則「程式碼化」與自動化強制執行**：不依賴口頭約定或文件約束，直接透過 `ProjectC.Architecture.Tests` 鎖死分層依賴、Domain 封裝性、介面位置與 `IApplicationDbContext` 白名單。
2. **科學實證導向的效能調校文化**：面對高併發 P95 目標，不靠猜測最佳化，而是建立分段計時（`ConnectionOpen` / `PreTransaction` / `BeginTransaction` / `EventLockWait` / `InLock` / `Commit`）、資料庫等待採樣與基準防篡改檢查，並誠實記錄冷啟動未達標的數據與推論邊界。
3. **極高規格的 SSRF 與外部內容防禦**：在 2026-12 月新增的海報本機代管功能（`PosterDownloadHandlerFactory` + `PosterImageDownloader`）中，透過自訂 `PublicAddressConnector` 在 Socket 連線層阻擋私網位址（防 DNS Rebinding）、停用自動轉址並逐跳驗證 URL、停用自動解壓縮防 Gzip Bomb、串流上限控制、以及不記完整 URL 避免日誌洩漏 Query Token。
4. **真實故障注入式的全端容錯驗證**：不滿足於 Mock API 的前端測試，另建一次性完整 Compose 環境（`scripts/run-real-backend-tests.sh`），透過實際暫停 API 容器驗證「寫入結果不明（逾時 / 504 / 重載）」的使用者體驗與資料一致性。
5. **細粒度、不互相污染的限流架構**：設計 9 條獨立命名 Policy（如刻意將 `password-reset-request` 與 `login` 拆分，避免輸錯密碼被鎖的使用者連重設密碼都被擋；將海報圖片讀取與 `public-read` 拆分並另設全域並行限流器），且皆具備正確的反向代理 IP 還原與 Fail-Closed 保護。
6. **高度透明的工程誠信與決策留痕**：104 份歸檔 Change、52 篇 ADR、完整保留的 PRR No-Go 報告與未達標壓測數據，讓每一項妥協（例如 ImageSharp 釘版理由、冷啟動未解原因、Mock 服務邊界）都有跡可循。

---

## 7. 功能完整度與效能現況（Completeness & Performance）

### 7.1 功能模組完成度盤點

| 階段 / 模組 | 完成狀態 | 涵蓋功能明細 |
|---|---|---|
| **Phase 1（Must）核心購票** | ✅ 100% 完成 | 場館與座位圖批次建立/編輯、活動與票種（座位制 / 純計數制）、悲觀鎖選位與下單、10 分鐘保留與自動釋放、Mock 付款、HMAC-SHA256 QR Code 出票、現場核銷 API、JWT 認證與買家/主辦方 RWD 介面 |
| **Phase 2（Should）防護與營運** | ✅ 100% 完成 | 主辦方銷售報表、搶購/登入/驗證碼/公開讀取/重設密碼等多維度分區限流、Mock Email 通知、Serilog + Seq 結構化日誌與 TraceId |
| **Phase 3（Could）進階與多租戶** | ✅ 100% 完成 | Redis Queue Leader Election、Redis Sorted Set + Lua 排隊推進、Cache-Aside 查詢快取、現場相機掃碼與手動備援核銷、多租戶主辦方申請/審核/切換與資料隔離、實名制登記與核銷比對、圖形驗證碼（CAPTCHA） |
| **Phase 3 後重大補強（11–12 月）** | ✅ 持續交付 | 開賣/停售時間控管、海報安全代管與平台下架/恢復稽核、使用中座位圖無訂單排編輯、Refresh Token 120 秒輪替寬限期與多分頁一致性、主辦方審核併發保護（409）、API 逾時與寫入結果不明容錯、WCAG AA 無障礙與 Bundle 拆分 |
| **明確排除（Won't）與部分缺口** | ⚠️ 已知限制 | 真實第三方金流與 Email 投遞、退款/活動取消/改票、買家服務費、部分平台管理功能（會員停用/主辦方停權）僅有後端 API 尚無前端操作入口、無 Admin 註冊與密碼輪替介面 |

### 7.2 2026-11-12 PRR 之後的關鍵修復對照（截至 2026-12-31）

| 11/12 PRR 原始問題 | 嚴重度 | 2026-12-31 現況 | 對應變更 / 證據 |
|---|---|---|---|
| **C-2 反向代理後登入/驗證碼限流全站共用失效** | 🔴 Critical | ✅ **已修復** | Nginx 覆寫 `X-Forwarded-For` + API `UseForwardedHeaders` + 公開讀取加 `public-read` 限流（`reverse-proxy-forwarded-headers`） |
| **C-1(b) Production 靜默啟動 Mock 金流/Email** | 🔴 Critical | ✅ **已緩解** | 新增 `MockServicesOptionsValidator`，Production 預設啟動失敗，須明確設定 `Mocks__AllowInProduction=true` 才放行（`production-guard-for-mocks`） |
| **H-3 無安全標頭、CSP、HSTS、`AllowedHosts: "*"`、無 gzip** | 🟠 High | ✅ **已修復**（TLS 仍依賴前置代理） | Nginx 新增 `security-headers.conf`（CSP/XFO/nosniff/Referrer/Permissions/條件式 HSTS）與 gzip、API 限制 `AllowedHosts`（`edge-security-headers`） |
| **H-6 多副本 `ExpiredOrderCleanupService` 無 Leader Lock** | 🟠 High | ✅ **已修復** | 導入 `IDistributedLock`（`order-cleanup:lock`，Fail-Open + DB 列鎖兜底）與並發取消測試（`order-cleanup-leader-lock`） |
| **M-1 DB 無逾時與連線池上限** | 🟡 Medium | ✅ **部分修復** | 已加入 `CommandTimeout`、連線逾時與 `MaxPoolSize`（`db-timeout-pool-tuning`）；`EnableRetryOnFailure` 仍待後續獨立處理 |
| **M-8 無真實瀏覽器端對端測試** | 🟡 Medium | ✅ **已大幅補強** | 新增 Playwright 瀏覽器版面/CSP/多分頁測試（進 CI）與真實後端逾時/504/海報下架測試（手動腳本） |
| **M-9 登入帳號枚舉時間差** | 🟡 Medium | ✅ **已修復** | 未知 Email 亦執行一次固定 dummy hash 驗證 |
| **M-17 無 Graceful Shutdown 超時設定** | 🟡 Medium | ✅ **已修復** | `HostOptions.ShutdownTimeout = 20s` 搭配 K8s `preStop: sleep 5` 與 `terminationGracePeriodSeconds: 30` |
| **L-5 Production 基底映像未釘 `@sha256` Digest** | 🔵 Low | ✅ **已修復** | `deploy/api.Dockerfile` 與 `deploy/web.Dockerfile` 全面釘選多架構 Digest 並具自動檢查腳本 |

### 7.3 高併發壓測表現（500 併發搶 50 張票，WSL2 本機 Docker 環境）

| 測試場景（Release 組態） | 超賣數 | 5xx 錯誤 | 暖機後 P95 | 冷啟動（第 1 次）P95 | 目標（P95 < 500ms）判定 |
|---|---|---|---|---|---|
| **座位票（seat-ticket）** | **0** | **0** | **203 ～ 267 ms**（中位數 241.28ms） | 497 ～ 594 ms（量測組態補測，5 次中 4 次 ≥ 500ms） | 暖機達標；冷啟動未穩定達標 |
| **數量票（count-ticket）** | **0** | **0** | **369 ～ 415 ms**（中位數 414.61ms） | **918.34 ms** | **未達標**（依 3 次皆須通過規則） |

- **瓶頸根因**：分段剖析顯示，冷啟動多出的延遲主要集中在 `ConnectionOpen`（從零建立實體連線與連線池排隊，受 `max_connections = 100` 與 JIT 影響）；數量票因所有請求競爭同一筆 `TicketType` 列鎖，熱點仍存在。候選解法為導入「Redis 預扣閘門」，因需重新驗證 0% 超賣保證而暫緩。

---

## 8. 資訊安全深度分析（Information Security）

### 8.1 已落實的縱深防禦機制

1. **身份認證與 Session 安全**：
   - **JWT + Refresh Token 旋轉機制**：強制驗證 Issuer / Audience / Lifetime / SigningKey（`ClockSkew = 30s`），金鑰於啟動時 Fail-Fast 驗證。
   - **Refresh Token 重用偵測與 120 秒寬限期**：實作 Token 輪替與盜用重用偵測（搭配 PostgreSQL `xmin` 樂觀鎖防併發競態），同時給予 120 秒寬限期避免多分頁或網路重試誤殺正常使用者；登出時同步撤銷後續 token。
   - **防帳號枚舉**：登入時若帳號不存在仍對固定 dummy hash 執行 BCrypt 驗證，消除回應時間差；重設密碼不論信箱是否存在均回傳一致回應。
   - **電子票券防偽造**：以獨立 `TicketSigning__SigningKey` 進行 **HMAC-SHA256** 簽章，掃碼核銷時驗證簽章與所屬主辦方，防止竄改或跨場核銷。
2. **授權與多租戶隔離**：
   - 嚴格區分買家、主辦方上下文（`RequireOrganizerContext` Fail-Closed Policy）與平台管理員（`AdminOnly`）。
   - 所有查單、查 QR Code、管理活動/核銷皆做資源擁有者與主辦方歸屬檢查，且「不存在」與「無權存取」回傳一致錯誤，有效阻絕 BOLA / IDOR。
   - 實名資料採資料最小化（僅存身分證末四碼 `NationalIdLast4`）、輸出遮罩（`RealNameMasking`）、含個資端點標記 `Cache-Control: no-store`，且日誌不記錄敏感個資。
3. **防濫用與多層限流**：
   - 9 種獨立命名 Fixed Window 限流 Policy（`place-order`、`confirm-order`、`login`、`password-reset-request`、`captcha`、`public-read`、`create-seat-map`、`create-event`、`poster-image`）＋ 全域海報圖片並行限流器，拒絕時統一回傳 `429 Too Many Requests`、`Retry-After` 與 RFC 7807 `ProblemDetails`。
   - Kestrel 全域請求本文上限限制（`RequestBodyLimits.GlobalBytes`，1 MiB），僅建立座位圖端點依需求放寬至 10 MiB（Nginx 同步設 `client_max_body_size 10m`）。
   - 反向代理層由 Nginx **覆寫**（而非附加）`X-Forwarded-For`，徹底封堵外部偽造來源 IP 繞過限流的攻擊。
4. **Edge Security Headers 與前端防護**：
   - Nginx 透過 `security-headers.conf` 在所有 `location` 強制注入嚴格 **CSP**（`default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'`）、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy: camera=(self), microphone=(), geolocation=()` 及條件式 `Strict-Transport-Security`（僅在前端代理明確傳遞單一 `https` 時輸出）。
   - 前端禁止 `v-html` / `innerHTML`，並有 Playwright 自動化測試（`contentSecurityPolicy.spec.ts`）持續驗證 CSP 不被破壞。
5. **SSRF 與外部內容隔離（海報代管）**：
   - 透過自訂 `PublicAddressConnector` 於 TCP 連線建立前驗證 DNS 解析結果必為公網 IP、停用代理與自動轉址（最多 3 跳且逐跳重驗 URL 規則）、停用自動解壓縮防解壓炸彈、嚴格串流大小上限與並行數控制（`SemaphoreSlim(4)`）。
6. **容器、基礎設施與供應鏈安全**：
   - Production 映像非 root 執行（`USER $APP_UID`）、K8s Pod 啟用 `runAsNonRoot: true`、`allowPrivilegeEscalation: false`、`capabilities.drop: ["ALL"]`、基底映像釘選 `@sha256` Digest、NetworkPolicy 最小權限隔離。
   - NuGet 漏洞治理透過 `.security/vulnerability-allowlist.txt` 明確記錄接受風險的理由與解除條件（僅針對 ImageSharp 2.1.11 不觸及之 TIFF/ICC 漏洞）。

### 8.2 OWASP Top 10 / API Security 現況評估總表

| 風險類別 | 現行狀態 | 摘要說明 |
|---|---|---|
| **A01 / API1 / API5 存取控制與 BOLA** | ✅ 良好 | 多租戶隔離、資源擁有權檢查、Fail-Closed Policy 完整 |
| **A02 加密與傳輸安全** | 🟠 需補強 | 內部 HMAC/BCrypt/JWT 良好；但 K8s 仍缺實際 TLS 終結點（Ingress/cert-manager），且 `RealName` 未欄位加密 |
| **A03 注入攻擊（SQL / XSS）** | ✅ 良好 | 全參數化 EF Core / `FromSqlInterpolated`、Redis Lua KEYS/ARGV、前端無 `v-html` 且有嚴格 CSP |
| **A04 / API6 不安全設計與商業流程** | 🔴 未上線前阻擋 | 金流與 Email 仍為 Mock（雖已有 Production Guard 防止誤上線，但尚未接真實服務） |
| **A05 / API8 安全設定錯誤** | 🟡 尚可（已大幅改善） | Edge Headers、AllowedHosts、ForwardedHeaders 已補齊；但 **Seq 無認證/API Key**、**Redis 無密碼（`requirepass`）**、K8s Secret 尚無外部密鑰管理 |
| **A06 易受攻擊元件** | 🟡 可控 | NuGet 僅 5 個已評估接受的 ImageSharp advisory；前端 `web/.npmrc` 啟用 `legacy-peer-deps=true` 且曾有 devDependency 鏈 moderate 漏洞需持續追蹤 |
| **A07 / API2 身份驗證失效** | 🟡 良好（有進階優化空間） | 限流分區已修復、具 Token 旋轉與時間差防護；但前端 Refresh Token 仍存於 `localStorage`（受 CSP 緩解，尚未遷移至 `HttpOnly Cookie`） |
| **A08 軟體與資料完整性** | 🟡 尚可 | 票券 HMAC、基底映像 `@sha256` 釘版皆已落實；CI 已有 Secret 掃描（TruffleHog，ADR 0059）；但尚缺容器弱點掃描（Trivy）與 SBOM |
| **A09 日誌與監控不足** | 🟠 需補強 | 有結構化日誌、TraceId 與異常遮罩；但缺 OpenTelemetry Metrics、安全事件告警（登入失敗暴增、Token 重用）與 Seq 持久化/認證 |
| **A10 / API7 SSRF** | ✅ 良好 | 海報下載器在 Socket 層驗證公網 IP、禁代理與自動轉址、防 Gzip Bomb，防護嚴密 |

### 8.3 殘餘資安風險清單（依嚴重度排序）

1. **🔴 真實金流與通知鏈路缺失**：`MockPaymentGateway` 與 `MockEmailNotificationService` 尚未替換，密碼重設流程目前無法將重設權杖送達使用者。
2. **🟠 基礎設施傳輸與內部元件認證不足**：
   - K8s 清單缺乏 TLS Ingress 終結點（目前 `50-web.yaml` 為純 HTTP NodePort）。
   - `Seq` 未啟用認證與 API Key 且無持久化儲存（日誌含 Email/訂單資訊，目前僅靠 NetworkPolicy 保護）。
   - `Redis` 未啟用密碼認證（`requirepass`）與 AOF 持久化。
   - `k8s/30-migrator-job.yaml` 將資料庫連線字串傳入命令列參數，可能透過行程列表或 `kubectl describe` 暴露密碼；`AdminBootstrap__Email` 寫死在 ConfigMap 而非 Secret。
3. **🟠 個資法合規與資料生命週期缺口**：缺乏當事人刪除（匿名化）與資料匯出端點、缺乏過期 `RefreshToken` / `PasswordResetToken` 定期清理排程、缺乏隱私權蒐集告知文件。
4. **🟡 前端 Refresh Token 存放於 `localStorage`**：14 天效期之 Refresh Token 存於 `localStorage`，雖有嚴格 CSP 降低 XSS 風險，高安全等級場景仍建議改用 `HttpOnly + Secure + SameSite` Cookie 搭配 CSRF 防護。
5. **🟡 CI 安全掃描閘道不完整且缺乏全方案靜態分析**：`SonarAnalyzer` 僅掛載於 `WebApi.csproj`（尚未以 `Directory.Build.props` 推廣至 Domain/Application/Infrastructure），且 CI 尚未納入覆蓋率門檻與 Trivy 映像掃描（Git Secret 掃描已於 2026-12-31 以 TruffleHog 加入）。

---

## 9. 總結與分階段改善建議

**Ticket-Hub（ProjectC）** 是一份展現高度工程紀律、架構思維與資安意識的標竿級專案。其「Clean Architecture + 架構測試強制化」、「k6 分段剖析實證調校」、「SSRF/限流/CSP 縱深防禦」與「OpenSpec + AI 審查治理」均已達到極高水準。

考量安全優先於效能與可讀性，建議依專案目標採取以下重點推進路線（精選前 3 項最高投資報酬率的關鍵行動）：

1. **【安全優先】補強基礎設施認證、密鑰與可觀測性閉環**：
   - 在 K8s 層補齊 TLS Ingress、Seq 認證/API Key 與 PVC、Redis `requirepass` 與持久化，並將 Migrator 連線字串改由環境變數注入、導入 Secret 管理方案（如 Sealed Secrets / External Secrets），同時加入 PostgreSQL 定期備份與還原演練。
2. **【功能上線門檻】串接真實 Email 與金流閘道，並補齊個資生命週期**：
   - 優先實作真實 `IEmailNotificationService` 打通密碼重設與出票通知，再整合具備 Webhook 驗簽、冪等性與對帳機制的真實 `IPaymentGateway`；同步補上過期 Token 清理排程與個資刪除/匯出機制。
3. **【品質與效能最後一哩】完善 CI 安全閘道與冷啟動效能**：
   - 於 CI 整合 `Directory.Build.props` 全方案分析器、合併測試覆蓋率報告與 Trivy 映像掃描（Secret 掃描已完成）；若需對外承接瞬間冷啟動流量，再評估導入連線池預熱或 Redis 預扣閘門以消除冷啟動 P95 尖峰。
