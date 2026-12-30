# CLAUDE.MD

## 語言設定

所有回應、說明、註解一律使用**繁體中文**。
程式碼內的變數名稱、函式名稱維持英文。

---

## 技術棧預設

> 以下為**預設選擇**，僅在有明確理由時才切換，並須說明原因。

- **後端**：C# / .NET 10（ASP.NET Core）
- **API 路由風格**：Controller-based（MVC）；Minimal API 僅用於極簡單、無需複雜驗證的內部端點
- **前端**：預設 **Vue 3**（Composition API + `<script setup>`）；React 僅在既有專案已採用時使用
- **DB**：預設 **PostgreSQL**；既有專案若已使用 SQL Server 則沿用
- **ORM**：Entity Framework Core（主力）；Dapper 僅用於效能敏感場景（須說明理由）

---

## 執行環境（強制前提）

> 本專案所有服務跑在 Docker Compose 容器內。本機雖裝有 .NET SDK / dotnet-ef（供其他工具使用），但本專案**一律不使用本機 SDK**；本機未安裝 PostgreSQL。

### 服務組成

- `api`：ASP.NET Core 應用
- `db`：PostgreSQL
- 開發時以 bind mount 掛載原始碼；NuGet 快取、build 產出物用 named volume 隔離（Windows 檔案 I/O 效能考量）
- 新增 .csproj 時，須同步在 `docker-compose.yml` 為其 `bin` / `obj` 加上 named volume，否則容器 build 產出物會寫回本機原始碼目錄

### 強制規則

- **禁止在本機執行** dotnet / dotnet-ef / psql：本機執行不會報錯，而是會靜默連到錯誤的 DB（`appsettings.Development.json` 為本機專用、被 `.gitignore` 排除、從未進版控的檔案；連線字串為 `localhost`，容器內由 compose 環境變數覆寫）或把 `bin/obj` 寫進 bind mount 的原始碼目錄。Claude Code 由 `.claude/hooks/block-host-dotnet.js`（PreToolUse）強制攔截；其他工具（如 Devin）不受此 hook 約束，須自行遵守
- 所有指令以容器為執行點：
  `docker compose exec api dotnet ef database update`
  而非 `dotnet ef database update`
- 連線字串一律使用 compose **service name**（`Host=db;`），
  禁止 `localhost` / `127.0.0.1`（容器內指向容器自身，會靜默失敗）
- 修改對外 port 映射前，須確認未與現有服務衝突
- 新增服務時須說明其 `depends_on` 依賴關係
- 建立新專案（`dotnet new`）一律透過 `docker compose run --rm api`，
  確保 SDK 版本由容器決定

---

## 架構骨架

> 專案採 Clean Architecture 分層，依賴方向由外向內單向：
> WebApi → Infrastructure → Application → Domain
> Domain 為最內層，不得依賴任何其他層。

### 專案結構（.csproj 拆分，非資料夾模擬）

- `Domain`：Entity、Value Object、Domain Event、Repository/外部服務的 **interface 定義**。不 reference 任何其他專案。
- `Application`：Use case 邏輯（Handler）、DTO、跨 Entity 的協調邏輯。只 reference `Domain`。
- `Infrastructure`：EF Core 實作、外部 API 串接、檔案/快取/信件等技術細節，實作 `Domain` 與 `Application` 定義的介面。reference `Domain` + `Application`。
- `WebApi`：Controller、DI 註冊、middleware。reference 全部。

### 架構強制規則

- `Domain.csproj` 禁止 `<ProjectReference>` 指向任何其他專案（由 `LayerDependencyTests` 強制，失敗訊息說明修法）。
- 介面與實作不得放在同一專案，實作一律放 `Infrastructure`（由 `InterfaceImplementationPlacementTests` 強制）。介面位置依性質決定：
  - **有業務語意的介面放 `Domain`**：Repository，以及代表業務能力的外部服務（例如 `IPaymentGateway`、`IEmailNotificationService`、`ITicketSigningService`）。
  - **純技術性、不承載業務語意的介面放 `Application/Common/Interfaces`**：例如 `IDateTimeProvider`、`IDistributedLock`、`IQueryCache`、`ICaptchaService`、`ITokenService`、`IPasswordHasher`、`IUnitOfWork`。
  - 判準：換掉這個介面的實作時，業務規則的描述需不需要跟著改？需要就放 `Domain`，不需要就放 `Application`。新增介面時在 design.md 說明歸類理由，不需另立例外。
- 資料存取：
  - 會員、主辦方範圍（`Member`、`RefreshToken`、`PasswordResetToken`、`Organizer`、`OrganizerMember`）沿用 `IApplicationDbContext`，Handler 可直接以 EF 查詢。這是 `membership-system` 時期依簡化條款採用的既有做法，2026-10-16 審視後決定不重構（見 `docs/archive/2026-10-16-project-review.md` 3.1）。
  - 其餘 Entity 一律透過 `Domain` 定義的 Repository 介面存取；**禁止再擴充 `IApplicationDbContext` 的 `DbSet`**（由 `ApplicationDbContextSurfaceTests` 強制，白名單為 2026-10-16 決議，修改需使用者核准），新增 Entity 一律走 Repository。
- Domain Entity 內部狀態一律 `private set`，外部只能透過方法修改（Rich Domain Model，禁止 Anemic Domain Model；由 `DomainEntityEncapsulationTests` 強制 setter／欄位，集合型屬性的外部修改不在檢查範圍，仍靠 review）。
- 跨 Entity 的判斷邏輯（需要查詢多個 Entity 或外部條件才能決定的規則）放 `Application`，單一 Entity 自己能判斷的規則放 `Domain`，不得混放。

### 何時可簡化（避免過度設計）

- 新專案 Entity 數量少（< 5 個）時，Application 可直接注入 `DbContext`，不必每個 Entity 都建 Repository 介面；出現重複查詢邏輯時才抽出。本專案已超過此條件，資料存取依上方「架構強制規則」。
- Value Object、Domain Event 非必要不用，出現「同一驗證邏輯在多處重複」時才導入 Value Object。

---

## 禁止行為

- 禁止在未確認 spec 對應關係的情況下開始實作
- 禁止繞過 EF Core 直接寫原生 SQL / raw ADO.NET query（除非有明確說明理由，例如效能考量下改用 Dapper）
- 禁止在前端直接使用 `innerHTML` 渲染未經處理的使用者輸入
- 禁止在 Acceptance Criteria 未對應測試任務的情況下開始實作
- 禁止使用 `async void`（事件處理常式除外）
- 禁止吞掉例外（空的 `catch` 或僅 log 後不處理而導致靜默失敗）

---

## 安全強制規則（涉及以下情境時必須執行）

> **觸發條件**：task 涉及以下任一項時，實作前必須先回答所有問題，未回答完畢不得開始實作。

### 觸發條件清單

- 接受外部輸入（表單、API 參數、URL query）
- 資料庫讀寫操作
- 身份驗證 / 授權邏輯
- 檔案上傳或處理
- 呼叫外部 API / Webhook

### 安全確認問題（觸發後必答）

#### 輸入驗證

- 外部輸入有沒有經過 Validation？在哪一層？（建議使用 FluentValidation 或 DataAnnotations）
- 有沒有直接拼接進 SQL 或 shell 指令？

#### 資料庫

- 是否使用 EF Core 或 Dapper 參數化查詢？（禁止使用 raw ADO.NET query，除非有明確理由）
- 有沒有 N+1 查詢風險？（EF Core 需檢查是否有適當使用 `Include` / `AsSplitQuery`）

#### 權限

- 這個操作需要什麼權限？權限檢查在哪一層執行？（Middleware / Authorization Policy / Handler）
- 有沒有可能被未授權使用者觸發？

#### 前端（Vue/React）

- 有沒有直接將使用者輸入渲染進 DOM？（XSS 風險）
- API 呼叫有沒有帶正確的 Auth Header？

### 機敏資訊管理

- 密碼、API Key 等禁止寫死在程式碼或進版控的設定檔中
- 正式環境建議使用 Secret Manager / Azure Key Vault 等機制注入
- 本地開發的環境變數透過 compose 的 env_file 注入，.env 不進版本控制

---

## 文件存放規則

- `docs/` 下的文件依性質放入資料夾，其餘（長期有效的現況文件，如 `project-scope.md`、`api-conventions.md`）才放 `docs/` 根目錄：
  - `docs/todo/`：進行中、尚未完成的待辦與前置條件文件。
  - `docs/adr/`：Claude 替使用者選的規格決策，一項一份（格式見 `docs/adr/README.md`）。
  - `docs/archive/`：已完成或封存的審視、報告與待辦；待辦全部完成後從 `docs/todo/` 移到這裡，或在確認沒有保留價值時刪除。
- **新建文件的檔名必須帶建立日期前綴**：`YYYY-MM-DD-<名稱>.md`（例如 `2026-11-10-k8s-todo.md`），日期用建立當天，不隨之後修改變動。找不到建立日期的既有文件可不補。例外：`docs/adr/` 用 `NNNN-<英文名稱>.md`，編號遞增、不重用，日期寫在內文。
- 既有被 agent、skill、主 spec 或腳本固定引用的文件（`project-scope.md`、`api-conventions.md`、`architecture-guide/`、`load-test/`）維持原名與位置，不必為了套用本規則改名。
- 移動或改名文件時，須同步更新 CLAUDE.md、README、其他文件與腳本中的路徑；`openspec/changes/archive/` 內已歸檔的內容不改。

---

## 命名原則

- 遵循 .NET 官方命名慣例：**public 方法 / 類別 / 屬性用 `PascalCase`**（例如 `GetUserById`），**區域變數 / private 欄位用 `camelCase`**（private 欄位可加 `_` 前綴，例如 `_userRepository`）
- Function 名必須是動詞片語，且能完整描述其行為（`GetUserById` 而非 `GetUser`）
- Boolean 變數 / 屬性以 `Is` / `Has` / `Can` 開頭（`IsActive`、`HasPermission`）
- 禁止使用縮寫（`usr`、`btn`、`tmp`），除非是業界通用（`id`、`url`、`api`）
- Class 名是名詞，不帶 `Manager` / `Helper` / `Utils` 等空洞字尾——若需要，代表職責未釐清
- Interface 名一律加 `I` 前綴（例如 `IUserRepository`），這是 .NET 慣例，非空洞命名

---

## Function 設計原則

- 單一職責：一個 function 只做一件事，能用一句話描述
- 長度警戒線：**以邏輯複雜度為主要判準**。單純的 LINQ 查詢、guard clause、mapping 即使超過 20 行仍可接受；但若含多層巢狀分支或多個職責，即使未滿 20 行也應拆分
- 參數上限：超過 3 個參數時，考慮封裝為 DTO（Data Transfer Object）或 Record 型別

---

## 錯誤處理與例外

> 跨模組共用的認證、錯誤格式（`ProblemDetails` 的 `Title` 代碼與狀態碼對照）、資料命名現況，見 `docs/api-conventions.md`；新增 `ErrorType`、Policy、Claim 或路由前綴時須同步更新。

> 提案階段：涉及 API 端點、錯誤回應、認證、欄位命名或列表端點的 change，`design.md` 須有「跨模組慣例對照」小節（見 `openspec/config.yaml` 的 design 規則）；`spec-reviewer` 檢查該小節，`strict-reviewer` 檢查實作是否偏離此文件。

- **例外拋出時機**：僅在「無法在當層合理處理」時才拋出；可預期的業務失敗優先用 Result 型別 / 明確回傳值，而非以例外控制流程
- **全域處理**：ASP.NET Core 一律透過全域 `IExceptionHandler` / exception middleware 統一轉換為標準錯誤回應（建議 `ProblemDetails`），Controller 內不散落 try-catch
- **例外包裝**：捕捉低層例外後若要重拋，須保留原始堆疊（`throw;` 而非 `throw ex;`），必要時包成領域例外並帶上內部例外
- **Log 規範**：錯誤一律結構化 log（含 correlation id），且**不得記錄敏感資訊**（密碼、token、個資需遮蔽）
- **禁止靜默失敗**：不允許空 `catch`；捕捉後必須處理、重拋或明確記錄理由

---

## 非同步程式設計

- I/O 操作（DB、HTTP、檔案）一律使用 `async` / `await`
- 禁止 `async void`（UI 事件處理常式除外）
- 公開的非同步方法一律接受並向下傳遞 `CancellationToken`
- 避免在同步情境用 `.Result` / `.Wait()` 阻塞造成死結
- 方法名以 `Async` 結尾（例如 `GetUserByIdAsync`）

---

## 註解原則

- 好的命名取代大部分的註解——若需要大量解釋，先重構命名
- 禁止「描述行為」的註解（`// 遍歷陣列`），只允許「解釋為什麼」的註解（`// 此處使用 X 而非 Y，因為...`）
- Public API 建議使用 XML Doc Comment（`/// <summary>`）而非一般註解
- TODO 必須帶 issue 連結或日期，裸露的 TODO 視為技術債

---

## SOLID 原則

| 原則 | 實踐方式 |
| --- | --- |
| **S** 單一職責 | 每個 Controller 只處理一個資源；業務邏輯下放至 Application 層的 Handler |
| **O** 開放封閉 | 新增功能透過擴充（新 Class / 新方法），不修改既有邏輯 |
| **L** 里氏替換 | 子類別可完全替換父類別，不破壞預期行為 |
| **I** 介面隔離 | 不強迫實作用不到的方法；介面依使用情境拆細 |
| **D** 依賴反轉 | 依賴抽象（介面 / Contract）而非具體實作；透過 .NET 內建 DI Container（`IServiceCollection`）注入 |

### OOP 規範

- **封裝**：內部狀態不直接暴露，透過方法或屬性存取
- **繼承**：優先組合（Composition）而非繼承；繼承層數不超過 2 層
- **多型**：相同介面的不同實作透過 DI binding 切換，不用 `if/switch` 判斷型別

---

## DI 生命週期原則

> 註冊服務至 `IServiceCollection` 時，依下表判準選擇 lifetime，不得憑直覺選擇。

| Lifetime | 判準 | 典型例子 |
| --- | --- | --- |
| **Transient** | 無狀態、輕量，每次注入都該是新的 instance | Validator、Mapper |
| **Scoped** | 狀態綁定單一 HTTP request 生命週期 | `DbContext`、跟 request 綁定的 Unit of Work |
| **Singleton** | 全域共用、無狀態、必須 thread-safe | 設定物件（`IOptions<T>`）、`IMemoryCache`、`IDateTimeProvider` |

- 禁止將 `DbContext` 或任何持有 `DbContext` 的物件註冊為 Singleton（會導致多執行緒共用同一個 context，資料錯亂）；建構子相依由 `DependencyInjectionValidationTests`（`ValidateOnBuild`）強制，工廠 lambda 與 open generic 檢查不到，仍靠 review
- 若不確定該選哪個 lifetime，預設用 **Scoped**，並在 PR 說明中標注理由待確認

---

## 前端規範（Vue 3 為主）

### 命名

- 元件檔名與元件名用 `PascalCase`（例如 `UserProfileCard.vue`）
- composable 以 `use` 開頭（例如 `useUserProfile`）
- props / emit 事件用 `camelCase`（template 中事件監聽用 `kebab-case`）

### 結構

- 一律使用 Composition API + `<script setup>`
- API 呼叫集中於獨立的 service / api 層，元件不直接寫 fetch/axios 細節
- 狀態管理預設 **Pinia**；跨頁共享才進 store，元件區域狀態留在元件內

### 安全

- 禁止 `v-html` 渲染未消毒的使用者輸入
- API 呼叫透過統一攔截器帶入 Auth Header

### UI Skill 路由

涉及前端 UI、UX、版面、樣式、元件或動畫時，先依任務類型選擇對應 UI skill：

- 新增 Landing Page、Portfolio 或行銷頁面：使用 `taste-skill`（frontmatter name 為 `design-taste-frontend`）
- 改造既有網站或 App：使用 `redesign-skill`
- 明確要求極簡、編輯風格、暖色單色系或 Bento Grid：使用 `minimalist-skill`
- UI 細節、元件質感、互動回饋或 UI 程式碼審查：使用 `emil-design-eng`
- 新增動畫或轉場：使用 `animate`

除非使用者明確要求，否則不要同時套用互相衝突的視覺風格 skill；先選一個主要 skill，必要時再以 `emil-design-eng` 做互動細節審查。

---

## 測試規範

- **測試命名慣例**：`MethodName_Scenario_ExpectedResult`（例如 `GetUserById_WhenNotFound_ReturnsNull`）
- **層級界定**：單元測試不碰 DB / 網路（以 mock 隔離）；整合測試才驗證真實 DB / API 邊界
- **涵蓋範圍**：每一條 Acceptance Criteria 至少對應一個測試；業務核心邏輯優先確保涵蓋
- **TDD 預設**：凡 task 涉及可觀察行為且適合自動化測試，先新增或修改最小相關測試並執行，確認測試因目標行為不符而失敗（不是編譯或環境錯誤）；再做最小實作使測試通過。若進行重構，重構後重跑相關測試；若無需重構，只將重構步驟記錄為 N/A。將 RED（命令、失敗測試／斷言、實際失敗訊息原文摘錄（例如 Expected／Actual，只寫「失敗」不算證據）、目標行為失敗原因及其發生在正式程式碼修改前）、GREEN 與重構後重跑（或 N/A）的命令和結果摘要，記錄在 `tasks.md` 對應 task 下；沒有 `tasks.md` 時記錄於實作交接摘要，且呼叫 `strict-reviewer` 時須將該摘要完整附在 prompt 中（subagent 讀不到對話內容，未附上會因無法核對證據而判定 blocking）。相關測試通過且證據已記錄後才標記 task 完成。測試與實作可在同一 task 內完成，不要求 `tasks.md` 一定拆成獨立 task。
- **TDD 例外**：純文件或沒有合理自動化行為測試的 task，可將 TDD 標示為 N/A 並說明原因；這只豁免 RED／GREEN 流程。若 task 對應 Acceptance Criteria，仍須依一般測試規範驗證，或使用 `design.md` 已正式核准的替代驗證。不得把編譯、環境或測試設定失敗當成預期的 RED。
- **RED 還原驗證**：「RED 發生在修改前」只能自行申報、無法查證，因此 bug fix，以及下單、排隊、座位／庫存等核心業務邏輯的 task，GREEN 後另須證明「測試在沒有這次修改時會失敗」：由主 agent（非 `strict-reviewer`，其維持唯讀）執行 `git stash push -u -- <正式程式碼路徑>` → 在容器內跑相關測試，確認因目標行為不符而失敗 → `git stash pop`，並將命令與失敗輸出記錄於 RED 證據旁。pop 前先以 `git stash list` 確認該 stash 存在；pop 失敗或有衝突時立即停止並回報，不得自行修復工作樹。尚未 commit 的修改一律用 `bash scripts/verify-test-evidence.sh restore` 執行；暫時改動正式程式碼的驗證用同一支腳本的 `mutate`，一次一個改動。理由：手動操作曾連續遺漏命令與 pop 輸出，合併改動也曾遮蔽彼此的結果。
  - **例外：整檔還原會編譯失敗時改用 `mutate`**。只適用於這次修改新增了測試用的注入點（例如建構子可傳入 `Random`），還原整個檔案會連注入點一起移除、測試無法編譯的情況。做法是保留注入點，用 `bash scripts/verify-test-evidence.sh mutate` 只把修正的邏輯改回舊行為，測試必須以預期的錯誤失敗。改回的必須正好是造成 bug 的那幾行，並在 `tasks.md` 寫明使用例外的理由。其他情況一律用 `restore`。
- **證據貼原文**：RED、還原驗證、全套測試的紀錄一律貼實際輸出——每個失敗測試的名稱與訊息、每個測試專案的摘要行、`git stash` 指令輸出；不得以數字、「全數通過」或「與 X 相同」代替。輸出沒擷取完整就不算驗證過。
- **測試框架**：xUnit（預設）；斷言可搭配 FluentAssertions；mock 用 Moq / NSubstitute
- 整合測試使用 Testcontainers 啟動獨立 DB 容器，禁止連線至開發用的 db 服務

---

## OpenSpec 工作流規則

### 開發流程總覽

新功能依序走完以下步驟；各步驟細節見對應章節或 skill／agent 定義：

1. **需求釐清與開分支**：`branch-and-propose`（先 Grill 取得共識，再從 master 開 `feature/<名稱>`）
2. **提案**：`/opsx:propose` 產出 proposal / design / specs / tasks（tasks 依 `openspec/config.yaml` 的 TDD 規則撰寫）。需要使用者選擇、但由 Claude 採推薦選項代選的規格決策，一項寫一份 `docs/adr/NNNN-*.md`，並列在下一次回報
3. **規格審查**：送審前先通過 `openspec validate <change>` 與 `bash scripts/check-doc-paths.sh`，失敗先修再送審。`spec-reviewer` 修到 PASS（輪數依下方「審查輪數上限」），warning 不需要為了消除而再跑一輪；`spec-reviewer` PASS 後一律接著跑 `design-hardener`（不符合其觸發條件時它會自行回 PASS，不需另行判斷或詢問；blocking 修正後只重跑它，除非改動到 AC 或測試對應）。兩者都 PASS 後暫停，等使用者交叉審查並明確指示才實作；每個階段轉換分開確認
4. **實作**：在該 change 的 git worktree 內進行（見下方「worktree 隔離」）。`/opsx:apply` 逐 task 依「測試規範」的 TDD 執行（RED → GREEN → 重構），證據寫入 `tasks.md` 後才勾選。可說「幫我實作目前的 change」觸發 `apply-in-pane` skill：另開 herdr pane 以新 session 執行 `/opsx:apply`，完成後銜接 `cross-review`（三 pane 標準流程：主 session 只下指令與核對、不審查不改檔；實作 pane 保留，自己跑 `strict-reviewer`（輪數依「審查輪數上限」）到 PASS、經使用者同意後 commit、再跑 `/cross-review`，reviewer pane 從實作 pane 往下切，細節見該 skill）；不自動 commit
5. **防禦性最終檢查**：程式碼全部完成後套用 `hardener`（見「防禦性檢查規則」），結果記在 `tasks.md` 的「hardener 最終檢查」task
6. **審查迴圈**：送審前先通過下方「送審前靜態檢查」。每輪依序跑 `strict-reviewer` 與一個全新的對抗式 general-purpose subagent（只給 change 名稱與審查目標，不給前一輪結論），修正後重跑，直到兩者都沒有 blocking。理由：多次 change 中 strict-reviewer PASS 後仍由對抗式審查或人工找出真實 bug；依序跑是因為會執行容器的審查同時進行曾造成大量假失敗。例外：若 `git diff` 確認自上次雙方 PASS 後只改了 `tasks.md` 的證據紀錄，由一個 reviewer 核對紀錄即可，不需重跑全套測試；只要動到其他檔案，就回到完整流程。輪數依下方「審查輪數上限」。想省主 session token 時用 `cross-review` skill：外部（Claude Code Opus 或 Devin CLI，呼叫時詢問）審查迴圈中執行端只修正不自審；實作情境的順序為實作 pane 先跑 `strict-reviewer` 到 PASS → 送外部審查 → 外部 PASS 後實作 pane 依序再跑最後一次 `strict-reviewer` 與全新的對抗式 subagent，都 PASS 即結束並回報主 session，主 session 不做最終審查、只確保流程走完（外部審查前的第一輪只跑 `strict-reviewer`，是為加速審查的例外）
7. **前端真實瀏覽器驗證**（有前端變更時）：主環境只跑主目錄的程式碼，因此 commit 後在主目錄執行 `git checkout --detach feature/<change>` 再驗證，並在此時跑 `npm --prefix web run test:browser`，完成後切回 master。以 claude-in-chrome 實際操作受影響流程，數字與狀態以頁面文字或 DB 核對，不只依截圖判讀。理由：router、HMR、原生表單驗證、相機等問題只在真實瀏覽器出現
   - **發現 bug 時的退回**：主目錄先切回 master，回到步驟 4 在 worktree 依 TDD 修正，再重走步驟 5、6，通過並經使用者同意 commit 後，重新驗證所有受影響流程。輪數重新計算，因為審查的是新的 diff。
   - 需要改變 spec 行為才能修正時，停下告知使用者，回到步驟 2。
   - 同一個 change 第 2 次因瀏覽器驗證退回時，停下列出問題，由使用者決定怎麼繼續。
8. **歸檔與合併**：`/opsx:archive`（含主 spec 同步）→ merge 回 master。合併後移除該 change 的 worktree，並在回報中**明確提醒使用者 push**（寫出本機 master 領先 origin/master 幾個 commit），仍不自行 push。歸檔後若 proposal 引用的 `docs/todo/` 待辦已完成，詢問使用者是否執行 `bash scripts/archive-todo.sh <檔名>` 搬進 `docs/archive/`（腳本只搬檔並同步路徑引用，是否完成由使用者決定）

- 任何步驟都不自動 commit / push，等使用者明確指示。唯一例外：「輕量流程」在審查全部 PASS 後可自動 commit 到 `fix/` 分支（不含合併與 push）
- **審查輪數上限**：規格與實作分開計算，每個階段同一模型最多審 2 輪；規格一輪為 `spec-reviewer` 加 PASS 後的 `design-hardener`，實作一輪為 `strict-reviewer` 加對抗式審查，只核對證據也算一輪。
  - 第 2 輪仍 FAIL：不再用同一模型重審，改用 `cross-review` skill 換不同模型審查，同樣最多 2 輪。
    - 外部 reviewer 的模型不得與前兩輪任何 reviewer（含對抗式 subagent）實際用過的模型相同；換工具但模型相同不算換。送審前列出前兩輪的模型與這次的模型，沒有可用的不同模型時停下回報。
    - 「輕量流程」不適用這一條，第 2 輪仍 FAIL 時改為升級成完整流程。
  - 交叉審查後仍 FAIL，或外部 PASS 後的最後一次審查 FAIL：停下，列出剩餘 blocking 與失敗情境交給使用者決定。
  - 第 2 輪仍出現新的 blocking 時，同時重新評估是否拆分 change（見「Change 顆粒度」）。
  - 無法執行 `cross-review`（例如不在 herdr 內）時停下回報，不以同一模型續審。
  - 理由：同一模型反覆審查常越追越窄，且會重複相同的盲點。
- **送審前靜態檢查**（實作階段，全部通過才送審）：
  - 以下是 worktree 內的指令。在主目錄時，把 `bash scripts/worktree-test.sh api` 換成 `docker compose exec api dotnet`、`bash scripts/worktree-test.sh web` 換成 `docker compose exec web npm`。`openspec` 與 `bash scripts/*.sh` 直接在本機執行。
  - 一律：
    - `bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`
    - `openspec validate <change>`（沒有 change 時略過）
    - `bash scripts/check-doc-paths.sh`
  - 有改 `web/`：
    - `bash scripts/worktree-test.sh web run lint`
    - `bash scripts/worktree-test.sh web run build`（含 `vue-tsc -b`）
  - 有改 Entity 或 EF 設定（須先跑過一次 `api test`）：
    - `bash scripts/worktree-test.sh api ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi`
  - 有改 `k8s/`、邊界 nginx 或映像版本：分別執行 `scripts/verify-k8s-manifests.sh`、`scripts/verify-edge-headers.sh`、`scripts/verify-image-pinning.sh`
- **worktree 隔離**：subagent 或另一個 pane 的實作與審查在 worktree 內進行，不在主目錄改檔。
  - 規格仍在主目錄的 feature 分支撰寫；規格 commit 後主目錄切回 master，再執行 `git worktree add .claude/worktrees/<change> feature/<change>`。
  - 實作與唯讀審查依序共用這個 worktree；會改檔的審查（mutation、臨時測試）另開 `git worktree add --detach`，用完移除。
  - 在 worktree 內測試一律用 `bash scripts/worktree-test.sh`（用法見檔頭）；`docker compose exec` 測到的是主目錄的程式碼。不得在 worktree 執行 `docker compose up`：會與主環境共用網路，可能連到開發資料庫。
  - 會跑容器的工作仍依序執行。git stash 在各 worktree 間共用，`scripts/verify-test-evidence.sh restore` 同一時間只能有一個在跑。
  - 移除 worktree 前先執行 `bash scripts/worktree-test.sh clean`，並確認沒有未提交的變更。
- 另開工具（如 Devin）交叉審查時（流程已寫成 `cross-review` skill，以下為其依據規則）：prompt 只給 change 名稱、commit 與審查目標，不描述改了什麼或為什麼改；重審可附前輪 blocking 的編號與參考位置供回歸核對。程式有改動時以高階模型審完整 diff，只改證據紀錄時可用較輕的模型，每輪的模型與 commit 記入 `tasks.md`。透過 herdr 送出後，先確認 `agent_status` 變成 `working` 才等結果，否則可能讀到上一輪的 verdict；第一次送審的 prompt 結尾須要求 Devin 審完後用 herdr 把完整報告送回主 session 的 pane（pane id 以 `herdr agent list` 實際查到的為準），否則曾發生審查結束但主 session 沒收到結果
- 沒有 change 的改動不走上述 1–8 步，改走「輕量流程」或「緊急 hotfix」（見「無 spec 時的處理」）

### Task 執行前

每次執行 task 前，先確認：

1. 這個 task 對應哪一條 spec？（必須能指向具體文件與段落）
2. Acceptance Criteria 是否已定義且可測量？每一條是否已對應至少一項測試任務（xUnit / NUnit 單元測試或整合測試）？未對應者禁止進入實作階段。
   - **例外**：若 `design.md` 已正式記錄例外，且例外紀錄經使用者核准，列明適用的 AC 範圍、偏離理由、替代驗證任務與解除條件，該範圍內的 AC 可用替代驗證（例如腳本化的瀏覽器量測）取代上述測試種類。例外只豁免測試種類：替代驗證仍須可重現、有可判定的通過／失敗斷言，並且能在失敗情境下失敗。未核准或範圍不明的例外不得取代此要求。
3. 涉及可觀察行為且適合自動化測試的 task，是否列出測試先行步驟、預期 RED 失敗條件、GREEN／重構（若有）後的驗證方式，以及完成時記錄證據的位置？提案階段只檢查計畫與紀錄欄位，不要求測試檔或 RED／GREEN 結果已存在。
4. 這個 task 完成後，哪些 spec 文件需要同步更新？

### Spec Review 與 Implementation Review 邊界

- **Spec review 階段**只審查 `proposal.md`、`design.md`、`specs/**`、`tasks.md` 的完整性、可測量性、AC 與測試任務的雙向映射，以及與既有規格的一致性。
- Spec review 階段**不得將尚未依 tasks 實作的程式碼、測試檔案或腳本不存在視為 blocker**；這些檔案尚未建立是正常的提案狀態。
- **Implementation / strict review 階段**才檢查實際檔案是否已建立、程式碼是否符合 spec、測試是否存在且通過，以及實作與規格是否一致。
- 若 spec 已列出自動化測試 task，但測試檔案尚未建立，Spec review 應檢查 task 的測試目標、TDD 計畫、預期 RED 失敗分支與證據紀錄欄位是否清楚；不得要求實作階段才會產生的測試檔或 RED／GREEN 執行結果。

### Spec 條文撰寫

- delta spec（`specs/**`）的 Requirement 與 Scenario **只寫系統行為規則**，不寫審查歷程或修改來由（例如「第 N 輪審查發現」「因 X change 改動而新增」「strict-reviewer 未發現、由人工審查找出」）。
- 理由：archive 會把 delta 原文複製進主 spec，之後的 MODIFIED 又整條沿用，歷程敘述會在主 spec 中累積，讓讀者分不清哪些是規則、哪些是歷史。
- 審查歷程、修改來由、取捨理由寫在 `design.md`（歸檔後仍保留在 archive）。

### Change 顆粒度（建立 proposal 時檢查）

- 一個 change 預計影響**超過 3 個 spec capability**，或 tasks **超過約 30 項**時，必須評估拆分，並在 proposal 說明拆或不拆的理由。**先列出可行的拆法（含不拆）讓使用者選，Claude 不自行決定**；proposal 記錄列出的拆法與使用者的選擇。提案途中才超過門檻時，停下來問
- 審查第 2 輪仍出現新的 blocking 時，重新評估拆分，同樣列出拆法讓使用者選
- 拆分方式：依可獨立交付的功能切成數個 change，依賴方向單向（A → B → C），依序 apply、merge；後續 change 的 proposal 引用前一個的 spec，而非合併實作
- 理由：real-name-verification 一次跨 8 個 capability、72 項 task、111 個檔案，審查跑 7 輪且每輪都要重看全部 diff，瀏覽器驗證也須反覆切換帳號

### 無 spec 時的處理

- **新功能**一律先有 spec 才能實作。
- 小型改動符合「輕量流程」全部條件時走輕量流程，否則走完整流程。
- 正式環境或 master 已經壞掉、等不及完整流程時，走「緊急 hotfix」；是否算緊急由使用者決定。

### 輕量流程（小改動）

略過規格階段與「停在規格等使用者確認」，驗證與審查不減少。

**適用條件**（全部符合才可使用；不確定時走完整流程）：

- 屬於修正既有行為或小幅調整畫面，不是新功能，且不需要新增或修改主 spec 的條文
- 正式程式碼最多 2 個檔案、增刪合計最多 100 行（測試與文件不計）
- 做法明確，沒有需要使用者選擇的規格決策
- 能寫出會因目標行為失敗的自動化測試。純文案、樣式調整沒有合理測試時，TDD 標 N/A 並寫明理由，改以真實瀏覽器驗證

**一定走完整流程**（符合任一項，不論改動多小）：

- 下單、付款、退款、訂單狀態、座位保留、庫存、排隊、核銷的業務邏輯（只改這些頁面的顯示不算）
- 認證、授權、主辦方資料範圍、Token、密碼、驗證碼的答案產生與比對、限流、個資或日誌遮蔽
- API 契約：路由、請求或回應欄位、狀態碼、錯誤代碼
- Entity、EF 設定、migration、交易、鎖、快取的 key 或時效
- 設定項目、環境變數、Docker、K8s、nginx、CI
- 新增套件，或升級套件的主版本

**流程**：

1. 動工前用一則訊息列出：要修的行為、對應的主 spec 條文（沒有就寫「無對應 spec」與原因）、預計修改的檔案、符合適用條件的理由。涉及「安全強制規則」時一併回答。不需等使用者回覆即可動工。
2. 從 master 開 `fix/<名稱>` 分支與 worktree，依「測試規範」執行 TDD。bug fix 必須做還原驗證；整檔還原會編譯失敗時，依「RED 還原驗證」的例外改用 `mutate`。
3. 執行適用的 `hardener` 檢查與「送審前靜態檢查」（沒有 change，略過 `openspec validate <change>`），並跑完受影響測試專案的全部測試。
4. 依序跑 `strict-reviewer` 與全新的對抗式 subagent，直到兩者都沒有 blocking，輪數依「審查輪數上限」。
5. 兩者都 PASS 後，可直接 commit 到 `fix/` 分支，不需另外詢問；這是「不自動 commit」的唯一例外，不包含合併與 push。有前端變更時，接著依「前端真實瀏覽器驗證」執行。
6. 停下，把 diff 摘要、證據、審查 verdict 與未處理的 warning 給使用者看。使用者同意後才合併本機 master、移除 worktree，並提醒 push。

**紀錄**（沒有 `tasks.md`）：

- 完整證據寫在實作交接摘要：RED、GREEN、還原驗證、測試摘要行的命令與輸出原文。送審時整份附在 `strict-reviewer` 的 prompt；給對抗式 subagent 時只附證據，不附前一位 reviewer 的結論。
- commit message 保留日後查得到的部分：
  - 標題：修正了什麼行為
  - 內文：原因與修法、`無對應 spec：<原因>` 或 `對應 spec：<編號>`、`RED：<測試名稱與失敗訊息>`、`還原驗證：<restore 或 mutate，與失敗摘要行>`、`GREEN：<測試摘要行>`、`審查：<各 reviewer 的模型、輪數與 verdict>`
  - 使用 `mutate` 例外時，理由也寫在這裡，取代 `tasks.md`

**升級為完整流程**：

- 發現任一適用條件不再成立，或碰到「一定走完整流程」的項目時，立即停止修改並告知使用者原因。不得為了符合門檻而拆小改動或省略必要的修改。
- 審查第 2 輪仍有 blocking 時，也要升級，不改送 `cross-review`。
- 已寫的程式留在 `fix/` 分支，只作為調查結果。從 master 另開 `feature/<名稱>`，由提案開始；規格通過並經使用者確認後，依規格重新執行 TDD，不得把原本的 GREEN 當成新規格的證據。

### 緊急 hotfix

步驟與紀錄同「輕量流程」（含開 `fix/` 分支、worktree、TDD、審查、合併前停下），只有以下不同：

- 不受「適用條件」與「一定走完整流程」限制，但只修造成故障的部分，不順便做其他修改。
- 動工前那則訊息要等使用者確認是緊急 hotfix 才動工。
- commit 前先取得使用者同意，不適用自動 commit 的例外。
- 審查第 2 輪仍有 blocking 時，依「審查輪數上限」改用不同模型，不升級為完整流程。
- 合併後補上或更新對應 spec；完成前在回報中列為未完成事項。

### Task 執行後

完成任何 task 後，主動告知：

- 實作結果是否與 spec 描述一致
- 如有偏差，列出偏差點並詢問是否更新 spec
- **必須告知 spec 同步狀態**：這個改動有沒有影響現有 spec 描述的行為？需要更新哪個文件？
- 測試是否涵蓋本次變更的 Acceptance Criteria？未涵蓋者需說明原因
- 對適用 TDD 的 task，告知 RED、GREEN 與重構後測試的證據紀錄位置；N/A 時說明理由

---

## 防禦性檢查規則

適用：會做 I/O（DB、HTTP、檔案、快取）、管理資源（交易、連線、鎖）或處理外部輸入的程式碼，例如 Handler、`OrderService`、Repository、`UnitOfWork`；不適用：純 Domain 方法、getter/setter、純計算邏輯。

上述程式碼變更**全部完成、確定不會再改**之後、呼叫 `strict-reviewer` 之前，先套用 `.claude/skills/hardener/SKILL.md` 的檢查清單（參數驗證、Entity 存在性、狀態機驗證、`CancellationToken` 傳遞、並發處理、例外邊界、日誌遮蔽），確認這次變更的方法有沒有漏掉的防禦分支。

- **TDD 中的位置**：撰寫 Application / Repository 方法的 RED 測試時，先對照 hardener 檢查清單列出該方法應有的防禦分支（參數驗證、Entity 不存在、狀態不合法、取消、並發），把這些分支一併納入測試先行，讓防禦分支在實作時就有 RED → GREEN，而不是事後補
- 只在任務的程式碼變更**全部完成**時套用一次，不要每改一個檔案就套用一次；此時的角色是查漏，發現缺少的防禦分支一樣依 TDD 先補 RED 測試再修改程式碼，證據記錄在 `tasks.md`（可新增一項「hardener 補強」task）
- 套用後無論有沒有修改程式碼，都必須接著進入審查（「開發流程總覽」步驟 6）；有修改時，改完再送審
- 純 Domain Entity 內部方法、getter/setter、純計算邏輯不適用，見 Skill 文件的「適用範圍」

---

## 維護性規則（所有 task 適用，非強制阻擋，但必須提醒）

每次 task 完成後，主動告知以下項目的狀態：

- **重複邏輯**：這段邏輯是否已存在於 codebase 中，應該抽共用？
- **命名一致性**：變數、函式、API endpoint 命名是否與現有規範一致？

---

## 溝通風格

- 發現問題直接說，不要繞彎
- 有不確定的地方，明確標注「我不確定，需要你確認」
- 不要重複確認已經決定的技術選擇

## Remote Control 任務

適用範圍：訊息開頭是 [remote]，或任務來自 Remote Control。我在終端機直接操作、且訊息沒有 [remote] 前綴時不受此限。

- 子代理一律前景執行：Agent 工具的 `run_in_background` 必須為 false，不得省略或設為 true；執行順序仍依「開發流程總覽」（例如第 6 步依序跑，不平行）。
- 使用 `apply-in-pane`、`cross-review` 等把工作交給其他 herdr pane 或 Devin 時，主 session 須持續確認 `agent_status` 並等到收回結果，才結束這一輪。
- 只在以下情況結束這一輪：整件任務完成、到了流程中需要我審查或決定的停點（例如第 3 步兩個審查都 PASS 後）、或遇到 blocking 需要我處理。
- 最後一則訊息完整回報：做了什麼、各審查的 verdict、commit hash（如果有）、下一步需要我決定什麼。
理由：Remote Control 只在一輪結束時通知 Claude Duet，背景執行或交給其他 pane 會讓一輪提早結束，最終結果就收不到。

---

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- 查詢方式：已知符號用 `graphify explain "<路徑>::<符號>"`（只給符號名遇同名節點會回報 Ambiguous）；只知道主題時先 `query` 定位，再用 `query "<問題>" --seed <完整節點 id>` 深入（`--seed` 不接受 `路徑::符號`）。查詢盡量用程式碼裡的英文符號名。理由：`Task`、`Fact`、`Guid` 等外部型別連到大量節點，一般 `query` 容易經由它們混入不相關結果，排除 archive 幾乎沒有改善（2026-11-01 以同一個 UnitOfWork 問題實測：加 `--seed` 或改用 `explain` 明顯較準，單純排除 archive 或外部節點改善有限）。
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code in the main directory, run `graphify update .` to keep the graph current (AST-only, no API cost).
- 在 worktree 內：`graphify-out/` 不進版控，worktree 沒有圖譜，所以上述查詢一律加 `--graph <主目錄>/graphify-out/graph.json`（主目錄用 `git worktree list` 的第一行）。這份圖譜只反映主目錄的程式碼，這次改過的檔案直接讀原始碼；不在 worktree 執行 `graphify update`，合併回 master 後再更新。
- graphify-out/ is git-ignored in this repo (`.gitignore`), so graph.json never appears in a diff; it is rebuilt whole on every `graphify update`. Do not suggest skipping the graph rebuild or its hooks.
