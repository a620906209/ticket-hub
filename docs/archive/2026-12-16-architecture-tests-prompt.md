# 任務：為 ProjectC 建立架構測試專案（把 CLAUDE.md 的文字規則改成會失敗的測試）

你在 `C:\AIArea\ProjectC`（Ticket-Hub，.NET 10 Clean Architecture）。開始前完整讀過根目錄 `CLAUDE.md`，以下內容不重複它的通用規則，只補這個任務的具體事實與要求。所有回覆、註解、commit 以外的文件一律繁體中文。

## 0. 為什麼做這件事（決定取捨時以此為準）

- 原則：同一條指示第二次出現，就改寫成測試／型別／API 設計，而不是再加文字。目前 CLAUDE.md 的架構規則**沒有任何一條被機制擋住**（沒有架構測試，`TreatWarningsAsErrors=false`），全靠 reviewer 記得檢查。
- 測試失敗訊息要**指向根因與正確修法**，讓下一個 agent 照著修，而不是改白名單或改測試繞過。
- 先止血再清理：現存違規如果合理，放進測試內的**具名白名單**（附理由），不放寬規則本身；白名單只能縮小。

## 1. 已查證的專案事實（直接使用，不要重新猜）

| 項目 | 實際值 |
| --- | --- |
| 方案檔 | `ProjectC.slnx`（XML 格式，`/tests/` 資料夾下列測試專案） |
| 正式專案 | `src/ProjectC.Domain`、`src/ProjectC.Application`、`src/ProjectC.Infrastructure`、`src/ProjectC.WebApi` |
| 既有 ProjectReference | Domain：無；Application → Domain；Infrastructure → Domain + Application；WebApi → 三者 |
| 套件版本 | `Directory.Packages.props`（CPM，`ManagePackageVersionsCentrally=true`）。測試套件已有：`xunit 2.9.3`、`xunit.runner.visualstudio 3.1.4`、`Microsoft.NET.Test.Sdk 17.14.1`、`FluentAssertions 8.10.0`、`coverlet.collector 6.0.4`、`Microsoft.AspNetCore.Mvc.Testing 10.0.11`。**NetArchTest.Rules 尚未存在**，需新增 `<PackageVersion>`（到 nuget.org 確認最新穩定版，放在測試 ItemGroup） |
| 測試專案範本 | 照抄 `tests/ProjectC.Domain.Tests/ProjectC.Domain.Tests.csproj` 的格式（`IsPackable=false`、`<Using Include="Xunit" />`） |
| `Program` | 已有 `public partial class Program;`（`src/ProjectC.WebApi/Program.cs` 結尾），**不用改** |
| `IApplicationDbContext` | `src/ProjectC.Application/Common/Interfaces/IApplicationDbContext.cs`，namespace `ProjectC.Application.Common.Interfaces`。DbSet：`Members`(`ProjectC.Domain.Members.Member`)、`RefreshTokens`(`ProjectC.Domain.Authentication.RefreshToken`)、`PasswordResetTokens`(`ProjectC.Domain.Authentication.PasswordResetToken`)、`Organizers`(`ProjectC.Domain.Organizers.Organizer`)、`OrganizerMembers`(`ProjectC.Domain.Organizers.OrganizerMember`) |
| `ApplicationDbContext` | `src/ProjectC.Infrastructure/Persistence/ApplicationDbContext.cs`，`ProjectC.Infrastructure.Persistence`；另有 Venues、SeatMaps、Seats、Events、EventSeats、TicketTypes、Orders、OrderItems、Tickets、PurchaseQueueEntries 這些 DbSet **刻意不在介面上** |
| Domain 介面 | `IEventRepository`、`IEventSeatRepository`、`IMemberDisplayNameReader`、`IMemberRealNameRepository`、`IEmailNotificationService`、`IOrderRepository`、`IPaymentGateway`、`IPurchaseQueueRepository`、`ITicketQrCodeGenerator`、`ITicketRepository`、`ITicketSigningService`、`ITicketTypeRepository`、`ISeatMapRepository`、`IVenueRepository`（以反射實際掃描為準，這份清單只供核對） |
| Application 介面 | `Common/Interfaces/`：`IApplicationDbContext`、`ICaptchaService`、`IDateTimeProvider`、`IDistributedLock`、`IPasswordHasher`、`IPurchaseQueueAdmissionMirror`、`IQueryCache`、`ITokenService`、`IUnitOfWork`、`IUnitOfWorkConnection`、`IUnitOfWorkTransaction` |
| internal 實作 | `UnitOfWorkConnection`、`UnitOfWorkTransaction` 是 Infrastructure 內的 `internal sealed class`，掃描必須涵蓋非 public 型別 |
| Domain 裡的 record | `EventPage`、`OrderPage`、`RedemptionContext`、`OrderItemSalesGroup` 等是 positional record（編譯後有 public `init` setter），**不是 Entity**，不能被規則 2 誤判 |
| 現有 Domain setter | 初步 grep 未見 `{ get; set; }`，Entity 皆為 `{ get; private set; }`——仍須以測試實際結果為準 |
| Testing 環境 | `AddBackgroundServices` 在 `Testing` 環境不註冊 `ExpiredOrderCleanupService`、`PurchaseQueueAdmissionService`；Program.cs 在非 Development 環境會呼叫 `ProductionAdminBootstrapper.BootstrapAsync`，但未設定 `AdminBootstrap:Email/Password` 時直接 return、不碰 DB；`DevelopmentDataSeeder` 只在 Development 執行；不會跑 migration |
| 不連 DB 啟動 host 的先例 | `tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshotTests.cs` 的 `CaptureProjectServiceRegistrations()`：`UseEnvironment("Testing")` + in-memory 設定 `Jwt:Issuer`、`Jwt:Audience`、`Jwt:SigningKey`、`TicketSigning:SigningKey`（32 字元以上）後 `_ = factory.Server;`。**照這個組態**，不要啟動 Testcontainers |
| CI | `.github/workflows/ci.yml` 跑 `dotnet test ProjectC.slnx`，新專案加進 slnx 即自動納入 |

## 2. 執行環境（強制）

- 本機 `dotnet` 會被 `.claude/hooks/block-host-dotnet.js` 擋下，也禁止繞過。一律：`docker compose exec api dotnet test tests/ProjectC.Architecture.Tests`（容器工作目錄 `/src` 即 repo 根）。
- 新增 `.csproj` 時，**先**在 `docker-compose.yml` 的 `api` 服務 volumes 與檔尾頂層 `volumes:` 各加上 `architecture_tests_bin` / `architecture_tests_obj`（掛 `/src/tests/ProjectC.Architecture.Tests/bin`、`/obj`，照既有 `domain_tests_bin` 寫法），然後 `docker compose up -d api` 重建容器讓 volume 生效，**之後才第一次 build**。順序錯了 bin/obj 會寫進本機原始碼目錄。
- 第一次 build 前確認 bin/obj 掛載生效：`docker compose exec api sh -c "mount | grep Architecture"`。

## 3. 交付內容

### 3.1 新測試專案 `tests/ProjectC.Architecture.Tests`

- 命名沿用既有 `ProjectC.<X>.Tests` 慣例，namespace `ProjectC.Architecture.Tests`。
- 參考：四個 src 專案（WebApi 會帶入其他層，但明確列出四個讓意圖清楚）；套件：`NetArchTest.Rules`、`xunit`、`xunit.runner.visualstudio`、`Microsoft.NET.Test.Sdk`、`FluentAssertions`、`coverlet.collector`、`Microsoft.AspNetCore.Mvc.Testing`。版本只寫在 `Directory.Packages.props`。
- 加入 `ProjectC.slnx` 的 `/tests/` 資料夾。
- 測試命名 `MethodName_Scenario_ExpectedResult`。每個測試類別開頭用一段註解說明**為什麼**有這條規則（引用 CLAUDE.md 段落名稱），符合 CLAUDE.md「只寫為什麼」的註解原則。
- 取 assembly 用錨點型別（例如 `typeof(ProjectC.Domain.Members.Member).Assembly`、`typeof(IApplicationDbContext).Assembly`、`typeof(ApplicationDbContext).Assembly`、`typeof(Program).Assembly`），集中在一個 `internal static class LayerAssemblies`，不要用字串載入。

### 3.2 五條規則

**規則 1：依賴方向**（`LayerDependencyTests`）
- NetArchTest：Domain 不得依賴 `ProjectC.Application`、`ProjectC.Infrastructure`、`ProjectC.WebApi`；Application 不得依賴 `ProjectC.Infrastructure`、`ProjectC.WebApi`；Infrastructure 不得依賴 `ProjectC.WebApi`。
- 另以 `Assembly.GetReferencedAssemblies()` 驗證同樣的方向（NetArchTest 看型別使用，assembly 參考看編譯期連結，兩者互補）。
- `Domain.csproj` 不得含任何 `<ProjectReference>`：解析 csproj XML（從 `AppContext.BaseDirectory` 往上找到 `ProjectC.slnx` 定位 repo 根）。理由：未被使用的 ProjectReference 不會出現在編譯後的 assembly 參考，只有讀 csproj 才擋得住 CLAUDE.md 寫的那條規則。
- 失敗訊息須列出違規型別與其依賴的型別，並說明：介面放 Domain／Application、實作放 Infrastructure，透過 DI 反轉依賴；不得新增反向 ProjectReference。

**規則 2：Domain Entity 沒有 public setter**（`DomainEntityEncapsulationTests`）
- 「Entity」的定義：以 `ApplicationDbContext` 的 EF 模型為準——用 `new DbContextOptionsBuilder<ApplicationDbContext>().UseNpgsql("Host=unused;Database=unused")` 建立 context，取 `context.Model.GetEntityTypes()` 中 `ClrType.Assembly` 為 Domain assembly 的型別（建模型不會連線；請實測確認）。這樣 positional record 不會被誤判，新 Entity 一進 DbContext 就自動納入。
- 違規判定：任何屬性的 setter（含 `init`）為 public 或 internal。用 `BindingFlags.Instance | Public | NonPublic | DeclaredOnly` 並沿繼承鏈檢查。
- 另加一條防漏規則：Domain assembly 中有 `Id` 屬性、非 record、非 abstract 的 class 若**不在** EF 模型中，測試失敗並要求確認（避免 Entity 定義漏掉型別）。若這條產生現存誤報，寫進白名單附理由，不刪規則。
- 失敗訊息：指出型別與屬性，說明改成 `private set` 並新增表達業務意圖的方法（Rich Domain Model），EF Core 透過 private setter／建構子繫結即可運作（本專案 EF ctor-binding 需在設定中明確 `Property()`）。

**規則 3：Domain／Application 的介面，實作只能在 Infrastructure**（`InterfaceImplementationPlacementTests`）
- 掃描 Domain、Application 兩個 assembly 宣告的所有 interface（含 internal、巢狀），在四個 src assembly 中找實作者（排除 interface 本身、編譯器產生型別）。實作者所在 assembly 不是 Infrastructure → 違規。
- 只掃 src assembly；測試專案的 Fake（如 `FakeUnitOfWorkConnection`）不在範圍內。
- 失敗訊息：列出「介面 → 實作型別（所在 assembly）」，說明實作移到 `ProjectC.Infrastructure` 並在 Infrastructure／WebApi 的 DI 擴充方法註冊；若只是想在 Application 共用邏輯，改用不實作介面的一般類別。

**規則 4：`IApplicationDbContext` 的 DbSet 等於白名單**（`ApplicationDbContextSurfaceTests`）
- 以反射取 `IApplicationDbContext` 所有型別為 `DbSet<>` 的屬性，名稱與泛型參數**雙向相等**比對白名單：`Members`、`RefreshTokens`、`PasswordResetTokens`、`Organizers`、`OrganizerMembers`。多出與缺少都失敗，且分開列出。
- 失敗訊息：「新增 Entity 一律走 Repository：在 Domain 定義 `I<Entity>Repository`，在 Infrastructure 實作；DbSet 只加在 `ApplicationDbContext` 本身。白名單是 2026-10-16 決議凍結的既有範圍（docs/archive/2026-10-16-project-review.md 3.1），修改需使用者核准，不是讓測試通過的手段。」

**規則 5：DI 圖可完整建置**（`DependencyInjectionValidationTests`）
- 建一個 `WebApplicationFactory<Program>` 子類別，覆寫 `CreateHost(IHostBuilder builder)`，在呼叫 `base.CreateHost` 前 `builder.UseDefaultServiceProvider(o => { o.ValidateScopes = true; o.ValidateOnBuild = true; })`；組態照第 1 節的 `ServiceRegistrationSnapshotTests` 先例（Testing 環境 + JWT／TicketSigning in-memory 設定），不啟動 Testcontainers、不設 `AdminBootstrap`。
- 正向測試：`factory.Services` 取得成功（host 能 build 並啟動）。
- **反向控制測試（必做）**：同一 factory 加 `ConfigureTestServices` 註冊一個 singleton，建構子依賴一個 scoped 服務（例如 `IApplicationDbContext`），斷言建置時拋出例外且訊息含 `Cannot consume scoped service`。理由：沒有這條，無法證明 `ValidateOnBuild` 真的生效，正向測試可能永遠是綠的（CLAUDE.md 規則 9）。
- 若啟動時嘗試連 DB 或 Redis 而失敗，**先找出是哪個服務在啟動時連線**並回報，不要為了讓測試過而在 factory 裡 `RemoveAll` 正式服務。只有在確認該服務本就不該在 Testing 啟動時才調整，並說明。

### 3.3 白名單與既有違規

- 每條規則若在現有程式碼上失敗：**不要改正式程式碼**，也不要放寬規則。先把違規清單原文記下，在測試內建立 `private static readonly IReadOnlySet<string>` 具名白名單，每筆附「理由／預計清理方式」註解。
- 白名單要能「縮小」：白名單中某筆已不再違規時測試也要失敗（提示刪除該筆），避免白名單腐爛。
- 規則 5 無法白名單：若 DI 驗證抓到現存問題，**停止並回報**完整例外訊息，等使用者決定，不自行修改 src。

## 4. 流程要求

此為無對應 OpenSpec 的測試基礎建設改動（CLAUDE.md「無 spec 時的處理」）。從 master 開 `feature/architecture-tests` 分支。不 commit、不 push，等使用者指示。

1. **TDD 證據**：這些規則在現有程式碼上預期為綠，所以 RED 的意義是「規則抓得到違規」。每條規則至少一次用 `bash scripts/verify-test-evidence.sh mutate --file <檔> --from <原字串> --to <新字串> -- docker compose exec api dotnet test tests/ProjectC.Architecture.Tests --filter <測試名>` 暫時植入違規並確認失敗。一次一個 mutation，exit code 必須是 0（2 代表編譯或環境錯誤，不算 RED）。建議的植入點：
   - 規則 1：在 `src/ProjectC.Domain/ProjectC.Domain.csproj` 加入指向 Application 的 `<ProjectReference>`（測 csproj 檢查）；
   - 規則 2：把某個 Entity（例如 `Member.DisplayName`）的 `private set` 改為 `set`；
   - 規則 3：在 WebApi 新增一個實作 Domain／Application 介面的類別（mutation 字串要能編譯）；
   - 規則 4：在 `IApplicationDbContext` 加一行 `DbSet<ProjectC.Domain.Orders.Order> Orders { get; }`（`ApplicationDbContext` 已有同名屬性，可編譯）；
   - 規則 5：反向控制測試本身即為證據；另以 mutate 把 `ValidateOnBuild = true` 改為 `false`，確認反向控制測試失敗。
2. 全部完成後跑整套：`docker compose exec api dotnet test ProjectC.slnx`，確認既有測試沒有被影響（特別是 `ServiceRegistrationSnapshotTests`）。
3. `graphify update .`。
4. 審查迴圈：依序跑 `strict-reviewer`（prompt 內附完整實作交接摘要與證據原文，subagent 讀不到對話）與一個全新的對抗式 general-purpose subagent（只給目標「找出這些架構測試會漏抓或誤判的情境」，不給前輪結論）。兩者都沒有 blocking 才結束。subagent prompt 須包含 CLAUDE.md 的 graphify 規則。
5. **CLAUDE.md 收斂**：測試綠燈且審查 PASS 後，把下列文字縮成一行並指向對應測試類別（保留無法機械化的判準與決策來源）：
   - 「`Domain.csproj` 禁止 `<ProjectReference>`…PR review 時檢查此點」→ 指向 `LayerDependencyTests`；
   - 「介面與實作不得放在同一專案，實作一律放 `Infrastructure`」這一句 → 指向 `InterfaceImplementationPlacementTests`（介面放 Domain 或 Application 的判準**保留**，那是判斷題）；
   - 「禁止再擴充 `IApplicationDbContext` 的 `DbSet`」→ 指向 `ApplicationDbContextSurfaceTests`（保留 2026-10-16 決議出處）；
   - 「Domain Entity 內部狀態一律 `private set`」→ 指向 `DomainEntityEncapsulationTests`；
   - DI 生命週期段落的「禁止將 `DbContext`…註冊為 Singleton」→ 指向 `DependencyInjectionValidationTests`（lifetime 判準表保留）。
   - `.claude/agents/strict-reviewer.md`、`.devin/` 內若有重複這些檢查的文字，**只列出、不修改**，於回報中提出建議。

## 5. 完成時回報（缺任何一項視為未完成）

1. **檔案清單**：新增／修改的每個檔案路徑與一句用途（含 `Directory.Packages.props`、`ProjectC.slnx`、`docker-compose.yml`、`CLAUDE.md`）。
2. **NetArchTest.Rules 版本**與選用依據。
3. **架構測試結果原文**：`dotnet test tests/ProjectC.Architecture.Tests` 的完整摘要行與每個測試名稱（`--logger "console;verbosity=normal"`）。
4. **全套測試結果原文**：每個測試專案的摘要行，不得以「全數通過」代替；若有失敗，貼失敗測試名稱與訊息並說明是否與本次改動有關（本專案有已知時間相關 flaky，須貼原文後判斷，不可直接歸類為 flaky）。
5. **Mutation 證據原文**：每條規則的 `verify-test-evidence.sh` 命令、失敗測試名稱、失敗訊息全文、exit code、還原結果。
6. **現存違規**：每條規則抓到的現存違規（型別／屬性／介面→實作），放入白名單的每一筆及理由；若無，明確寫「規則 N：0 筆現存違規」。規則 5 若有 DI 問題，貼完整例外。
7. **失敗訊息樣本**：每條規則各貼一則實際的失敗訊息，供使用者確認它是否指向根因。
8. **CLAUDE.md diff** 與建議同步修改但未動的其他檔案清單。
9. **審查紀錄**：strict-reviewer 與對抗式 subagent 每輪的 blocking 項目與處理方式。
10. **偏離本 prompt 之處**：任何沒照做或改做法的地方與理由；不確定的地方標明「需要使用者確認」。
