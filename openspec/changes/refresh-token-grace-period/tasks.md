每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。還原驗證用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。因簽章改變而須修改的既有測試只調整呼叫方式，不改斷言，另有註明者除外。

## 1. 設定與資料

- [ ] 1.1 新增寬限期設定與啟動時驗證（GRACE-012）
  - 先加入沒有預設值與驗證的屬性，讓測試可編譯。
  - 測試：新增 `Startup/AuthOptionsStartupTests`。`-1`、`601` 啟動失敗且訊息含 `RefreshTokenReuseGraceSeconds`；`0`、`600` 可啟動且值正確；`new AuthOptions()` 為 120。
  - 預期 RED：超出範圍仍成功啟動；預設值為 0。
  - 實作：design 決策 1；同步 `ServiceRegistrationSnapshot.baseline.txt`，確認差異只有 `AuthOptions` 的驗證註冊。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.2 `RefreshToken` 記錄輪替時間並判斷寬限期（GRACE-002、010、011 的 Entity 規則）
  - 先加入屬性、`MarkAsUsed(DateTime)` 簽章與固定回傳 `false` 的判斷方法，讓測試可編譯。
  - 測試：`RefreshTokenTests` 斷言 `MarkAsUsed` 寫入時間；判斷方法在差一個 tick 滿寬限期時為真、剛好等於與超過時為假；寬限期大於 0 且目前時間早於輪替時間為真；寬限期 0（含目前時間早於輪替時間）、沒有輪替時間、狀態為 Active 或 Revoked 時為假。
  - 預期 RED：`UsedAtUtc` 為 null；寬限期內判斷為假。
  - 實作：design 決策 2。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.3 Migration `AddRefreshTokenUsedAtUtc`（GRACE-010）
  - 測試：新增 `RefreshTokenUsedAtUtcMigrationTests`，比照 `ExpiresAtUtcRenameMigrationTests`：停在前一支 migration 寫入已使用的 Token，套用後該列仍在且 `UsedAtUtc` 為 null；Down 後其他欄位不變。另驗證時間寫入 PostgreSQL 後讀回為 UTC 且值相同（使用固定的整秒值，PostgreSQL 只保留到微秒）。
  - 預期 RED：找不到該 migration，欄位不存在。
  - 實作：產生 migration；`dotnet ef migrations has-pending-model-changes` 無差異。
  - 紀錄（RED／GREEN／重構）：

## 2. 換發

- [ ] 2.1 寬限期內換發（GRACE-001～006、009～011、015、016）
  - 第一步先寫好 4.2 的 API 測試並取得 RED，紀錄寫在 4.2。
  - `RefreshTokenHandler` 先加入 `ILogger` 參數並更新既有呼叫處，不改行為。
  - 測試（`RefreshTokenHandlerTests`，可控制時間；斷言資料列狀態，不只看回傳）：
    - 001：換發成功、原接替者 Revoked、舊 Token 維持 Used 且 `UsedAtUtc` 不變、新 Token 的 `PreviousTokenId` 為舊 Token、同會員另一筆 Active Token 不變。
    - 002：剛好 120 秒與超過時全面撤銷並 401，沒有新增 Token。
    - 003、004：接替者 Used、Revoked 時全面撤銷並 401。
    - 005：連續兩次成功且 Token 不同，只剩最後一筆 Active；第一次輪替滿 120 秒後再送出則全面撤銷（證明不延長）。
    - 006：送出被取代的接替者後，該會員沒有 Active Token。
    - 009：接替者有主辦方而舊 Token 沒有時，新 Token 與 Access Token 帶接替者的主辦方；主辦方停權或不再是成員時不帶。
    - 010、011：沒有輪替時間、寬限期 0（含目前時間早於輪替時間）時全面撤銷。
    - 015：恰好一筆 Information，含兩個識別碼，訊息與結構化屬性不含明文或雜湊；一般換發、全面撤銷與併發衝突時沒有這筆 log。
    - 016：舊 Token 已過有效期限但在寬限期內時成功。
    - 一般換發：舊 Token 變為 Used，且 `UsedAtUtc` 等於目前時間。
    - 防禦分支：會員停用時 401；儲存時發生併發衝突回 401 且不全面撤銷（實作前會走全面撤銷而直接拋出例外，屬 RED）；取消時拋出 `OperationCanceledException`，不吞掉。
  - 預期 RED：001、005、006、009、015、016 因舊 Token 被全面撤銷並回 401 而失敗；併發衝突案例拋出例外。其餘案例在實作前即通過，完成後以 `mutate` 分別移除「寬限期判斷」與「接替者須為 Active」，確認對應測試失敗。
  - 實作：design 決策 3、6。
  - 紀錄（RED／GREEN／重構）：
  - 紀錄（還原驗證與 mutate）：

- [ ] 2.2 重設密碼、停用帳號與切換操作情境（GRACE-007、014）
  - 測試：新增 `RefreshTokenGraceRevocationTests`（Application.Tests），以真實 Handler 依序執行「換發 → 重設密碼」與「換發 → 停用帳號（再重新啟用會員，以排除會員狀態檢查的影響）」後送出舊 Token，回 401 且沒有 Active Token；`SwitchOrganizerContextHandlerTests` 以剛輪替的 Token 切換，回 401 且所有 Token 不變。
  - 預期 RED：無，屬既有行為的回歸測試。以 `mutate` 讓重設密碼、停用帳號不撤銷 Token、讓切換接受已使用的 Token，逐一確認測試失敗。
  - 紀錄（mutate／GREEN）：

## 3. 登出

- [ ] 3.1 以已輪替的 Token 登出時撤銷接替者（AUTH-LOGOUT-004、008，GRACE-004）
  - 測試（`LogoutHandlerTests`）：008 接替者 Revoked、送出的 Token 維持 Used、另一筆 Active Token 不變，且輪替已超過寬限期時結果相同；004 涵蓋已撤銷、已使用且接替者為 Used 或 Revoked、已使用且沒有接替者，皆成功且 `SaveChangesCallCount` 為 0；登出後以舊 Token 換發回 401。
  - 預期 RED：008 的接替者仍為 Active；登出後以舊 Token 換發成功。
  - 實作：design 決策 5。
  - 紀錄（RED／GREEN／重構）：
  - 紀錄（還原驗證）：

## 4. 併發與端點

- [ ] 4.1 真實 PostgreSQL 併發測試（GRACE-008、013，AUTH-LOGOUT-009）
  - 測試：新增 `RefreshTokenGraceConcurrencyTests`，每個操作各用自己的 `DbContext`。以 `SaveChangesInterceptor`（`PostgresFixture.CreateDbContext` 可傳入）在敗方第一次儲存前執行對方的完整操作並提交。不可沿用 `OrganizerRefreshSwitchConcurrencyTests` 的預先追蹤：查接替者的條件含狀態，對方先提交後就查不到該列，不會產生衝突。每個案例另斷言敗方確實發生 `DbUpdateConcurrencyException`，避免因其他原因回 401 而假通過。切換案例的目標主辦方必須與接替者目前的值不同，否則 EF Core 不會寫入，也就沒有衝突。
    - 008：對方分別為另一次寬限期換發、以接替者換發、登出、切換操作情境、重設密碼、停用帳號，且先提交；寬限期換發回 401，對方寫入的狀態不變，除對方核發的以外沒有新增 Token，也沒有全面撤銷。
    - 009：對方分別為以接替者換發、寬限期換發、切換操作情境，且先提交；登出回 Conflict，對方結果不變，恰好一筆 Warning 且不含明文或雜湊。
    - 013：以兩組各自的 `DbContext` 與 Handler 執行第一次換發與寬限期換發，結果同 001。
  - 預期 RED：無，衝突處理由 2.1、3.1 沿用。以 `mutate` 分別移除換發與登出的衝突 `catch`，並另外移除「撤銷接替者」，確認對應測試失敗。
  - 紀錄（mutate／GREEN）：

- [ ] 4.2 API 層行為（GRACE-001、003，AUTH-LOGOUT-008）
  - 測試（`AuthControllerTests`）：
    - 將 `Refresh_ReusingAlreadyRotatedToken_Returns401` 改為先用接替者換發，再送舊 Token，回 401（斷言改變的理由：立即重複使用已改為允許）。
    - 新增：立即以舊 Token 再換發回 200 且 Token 不同；以舊 Token 登出回 204 後，接替者換發回 401。
  - 預期 RED：在 2.1、3.1 實作前執行，新增的第一項得到 401、第二項得到 200。因此本項的測試須在 2.1 之前寫好並取得 RED。
  - 紀錄（RED／GREEN）：

## 5. 收尾

- [ ] 5.1 設定檔與文件
  - 設定：`appsettings.json`、`docker-compose.yml`（帶預設值）、`.env.example`、`k8s/10-configmap.yaml`。
  - 文件：`docs/api-conventions.md` 認證表、`docs/2026-11-12-clock-dependencies.md` 時鐘依賴表、`docs/todo/2026-11-02-deployment-prerequisites.md` 的升版（含滾動期間的登出缺口）、回滾與緊急停用步驟（design「Risks」與「Migration Plan」），並勾選來源待辦。
  - TDD：N/A，純設定與文件。驗證：以本 change 重建映像後執行 `bash scripts/verify-k8s-manifests.sh`（需要本機 K8s；無法執行時記錄原因，不可視為通過）；在沒有該變數的情況下 `docker compose config` 顯示 120，只擷取該行，不輸出其他設定值。
  - 紀錄：

- [ ] 5.2 hardener 最終檢查
  - 對照檢查清單確認 `RefreshTokenHandler` 與 `LogoutHandler`；有缺漏先補 RED 測試再修改。
  - 紀錄：

- [ ] 5.3 送審前檢查
  - 沿用未改的 Scenario 由既有測試覆蓋，確認仍通過：換發過期與停用（`RefreshTokenHandlerTests`）、換發與切換併發（`OrganizerRefreshSwitchConcurrencyTests`）、AUTH-LOGOUT-001～003、005～007（`LogoutHandlerTests`、`LogoutConcurrencyTests`、`AuthControllerTests`）。
  - 架構測試、`openspec validate`、`check-doc-paths.sh`、`has-pending-model-changes`、`verify-k8s-manifests.sh`，以及後端全套測試，貼各專案摘要行。
  - 紀錄：
