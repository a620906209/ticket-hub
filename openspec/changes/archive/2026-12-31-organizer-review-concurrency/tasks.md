# Tasks

在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。還原驗證用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行。

第 1 組的測試與實作互相依賴，順序為：1.1 與 1.4 寫測試並取得 RED → 1.2 → 1.3 → 1.1 與 1.4 確認 GREEN → 1.5。

## 1. 併發控制

- [x] 1.1 以整合測試重現問題（ORG-REVIEW-007、ORG-REVIEW-008、ORG-SUSPEND-004）
  - 測試：`ProjectC.Infrastructure.Tests` 新增 `Organizers/OrganizerReviewConcurrencyTests`，以攔截器讓勝方在敗方讀取後、寫入前提交。
    - 勝方核准、敗方駁回；勝方駁回、敗方核准；兩者都核准：勝方成功、敗方為 `ErrorType.Conflict` 且訊息為 design 決策 3 的文字；以新的 DbContext 讀回，狀態、審核者、審核時間皆為勝方的值。兩方使用不同的審核者與不同的固定時間。
    - 兩者都停權：勝方成功、敗方為 `ErrorType.Conflict`，讀回狀態為 `Suspended`。
    - 最後斷言攔截器觀察到併發衝突，避免因狀態檢查先擋下而誤通過。敗方 `IsSuccess` 的斷言必須排在前面，RED 與還原驗證才會顯示目標行為的失敗訊息。
  - 預期 RED（不改任何正式程式碼）：敗方 `IsSuccess` 預期為 False，實際為 True。
  - 實作：無，由 1.2 與 1.3 完成。1.3 完成後在此記錄 GREEN。
  - 紀錄（RED／GREEN／重構）：
    - RED（正式程式碼修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~OrganizerReviewConcurrencyTests"`。失敗原因為目標行為：敗方的寫入覆蓋勝方並回報成功。
    ```text
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: False) [450 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: True) [41 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: False, loserApproves: True) [9 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Suspend_WhenAnotherSuspendCommitsFirst_ReturnsConflictAndKeepsSuspended [14 ms]
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     4, Passed:     0, Skipped:     0, Total:     4, Duration: 519 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - GREEN（1.3 完成後）：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~OrganizerReviewConcurrencyTests|FullyQualifiedName~OrganizerConcurrencyTokenMigrationTests"`（4 個併發測試加 1.2 的 3 個 migration 測試）
    ```text
    Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 803 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - 重構：N/A。

- [x] 1.2 `Organizer` 加入併發權杖與 migration（design 決策 1、5）
  - 實作：修改 `OrganizerConfiguration`，以 `bash scripts/worktree-test.sh api ef migrations add AddOrganizerConcurrencyToken --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` 產生 migration，再以 `has-pending-model-changes` 確認沒有差異。
  - 測試：新增 `Organizers/OrganizerConcurrencyTokenMigrationTests`，以 `IMigrator.GenerateScript` 產生 `AddRefreshTokenUsedAtUtc` 與本 migration 之間 Up、Down 兩個方向的 SQL，斷言都不含 `ALTER TABLE`；並在獨立資料庫實際執行 Up 與 Down，既有的 Organizer 資料不變。
  - TDD：migration 測試的 RED 標 N/A，因為 migration 不存在時只會得到找不到 migration 的環境錯誤。權杖的行為由 1.1 的 RED 涵蓋。
  - 中間結果：只完成本項時，1.1 的測試應改以未處理的 `DbUpdateConcurrencyException` 失敗，記錄該輸出。
  - 紀錄（中間結果／GREEN／重構）：
    - 產生的 Up 為 `AddColumn<uint>("xmin", table: "Organizers", type: "xid", rowVersion: true, ...)`，Down 為 `DropColumn("xmin")`。實際 SQL 只寫入／刪除 `__EFMigrationsHistory`，不含 `ALTER TABLE`，因此保留產生內容。
    - `has-pending-model-changes` 輸出：`No changes have been made to the model since the last migration.`
    - 中間結果（只完成本項時）：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~OrganizerReviewConcurrencyTests"`
    ```text
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: False) [434 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: True) [8 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: False, loserApproves: True) [6 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Suspend_WhenAnotherSuspendCommitsFirst_ReturnsConflictAndKeepsSuspended [13 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
    Failed!  - Failed:     4, Passed:     0, Skipped:     0, Total:     4, Duration: 467 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - GREEN：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~OrganizerConcurrencyTokenMigrationTests"`
    ```text
    Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 707 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - 重構：N/A。

- [x] 1.3 兩個 Handler 將併發衝突轉為 409（ORG-REVIEW-007、ORG-REVIEW-008、ORG-SUSPEND-004；design 決策 2、3）
  - 測試：`ReviewOrganizerHandlerTests`（核准、駁回）與 `SuspendOrganizerHandlerTests` 以 `FakeApplicationDbContext.ExceptionToThrowOnNextSaveChanges` 拋出 `DbUpdateConcurrencyException`，斷言回傳 `ErrorType.Conflict` 與固定訊息；另以一般的 `DbUpdateException` 斷言例外照常往外拋。
  - 預期 RED：併發衝突的測試以未處理的 `DbUpdateConcurrencyException` 失敗。一般 `DbUpdateException` 的測試在修改前後都通過，屬防止捕捉範圍過大的保護測試。
  - 實作：只在 `SaveChangesAsync` 外捕捉 `DbUpdateConcurrencyException`；訊息由兩個 Handler 共用同一個定義。
  - GREEN：本項與 1.1 的測試全數通過。
  - 紀錄（RED／GREEN／重構）：
    - RED（Handler 修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~ReviewOrganizerHandlerTests|FullyQualifiedName~SuspendOrganizerHandlerTests"`。併發衝突測試因例外未被處理而失敗；一般 `DbUpdateException` 的保護測試通過。
    ```text
      Failed ProjectC.Application.Tests.Organizers.SuspendOrganizer.SuspendOrganizerHandlerTests.HandleAsync_WhenSaveHitsConcurrencyConflict_ReturnsConflict [145 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : 並發衝突
      Failed ProjectC.Application.Tests.Organizers.ReviewOrganizer.ReviewOrganizerHandlerTests.ReviewAsync_WhenSaveHitsConcurrencyConflict_ReturnsConflict(isApprove: False) [5 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : 並發衝突
      Failed ProjectC.Application.Tests.Organizers.ReviewOrganizer.ReviewOrganizerHandlerTests.ReviewAsync_WhenSaveHitsConcurrencyConflict_ReturnsConflict(isApprove: True) [5 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : 並發衝突
    Failed!  - Failed:     3, Passed:    17, Skipped:     0, Total:    20, Duration: 237 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - GREEN：同一命令
    ```text
    Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20, Duration: 224 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - 1.1 的測試：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~OrganizerReviewConcurrencyTests|FullyQualifiedName~OrganizerConcurrencyTokenMigrationTests"`
    ```text
    Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 803 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - 共用訊息定義在 `src/ProjectC.Application/Organizers/OrganizerErrors.cs`。
    - 重構：N/A。

- [x] 1.4 HTTP 回應為 409（ORG-REVIEW-007、ORG-SUSPEND-004）
  - 測試：`ProjectC.WebApi.Tests` 新增 `Organizers/OrganizerReviewConcurrencyEndpointTests`，以攔截器在請求寫入前提交另一筆更新；攔截器只在存檔內容含被修改的 `Organizer` 時觸發，避免被建立資料、登入或背景服務的存檔先消耗，且只觸發一次，勝方的更新不得再次觸發；`reject` 與 `suspend` 端點各一案，斷言狀態碼 409、`title` 為 `Conflict`、`detail` 為固定訊息。
  - 預期 RED（與 1.1 同時撰寫，在 1.2 之前執行）：預期 409，實際為成功狀態碼。
  - 實作：無額外程式碼，由 1.2 與 1.3 涵蓋。
  - 紀錄（RED／GREEN／重構）：
    - RED（正式程式碼修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~OrganizerReviewConcurrencyEndpointTests"`。失敗原因為目標行為：敗方請求回報成功。
    ```text
      Failed ProjectC.WebApi.Tests.Organizers.OrganizerReviewConcurrencyEndpointTests.Reject_WhenApprovalCommitsFirst_Returns409 [1 s]
       Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Organizers.OrganizerReviewConcurrencyEndpointTests.Suspend_WhenAnotherSuspendCommitsFirst_Returns409 [380 ms]
       Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - GREEN：同一命令
    ```text
    Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 重構：N/A。

- [x] 1.5 還原驗證
  - 一次還原 `OrganizerConfiguration`、兩個 Handler、共用訊息定義、migration（含 `.Designer.cs`）與 `ApplicationDbContextModelSnapshot.cs`，逐一列在 `--path`，執行 1.1 的測試，必須以「預期 False，實際 True」失敗；只還原部分檔案會因 model 與 snapshot 不一致而在初始化就失敗，不算證據。
  - 測試檔若因共用訊息定義被還原而無法編譯，斷言改用字面文字，不使用 `mutate`。
  - `OrganizerConcurrencyTokenMigrationTests` 不在此次執行範圍。
  - 紀錄（命令、失敗輸出、`git stash` 輸出）：
    - 結果為測試如預期失敗（腳本 exit 0），失敗原因為目標行為；pop 成功，工作樹與執行前相同。以下省略建置輸出、stack trace 與 LF／CRLF 警告。
    ```text
    $ git stash push -u -- src/ProjectC.Application/Organizers/OrganizerErrors.cs src/ProjectC.Application/Organizers/ReviewOrganizer/ReviewOrganizerHandler.cs src/ProjectC.Application/Organizers/SuspendOrganizer/SuspendOrganizerHandler.cs src/ProjectC.Infrastructure/Persistence/Configurations/OrganizerConfiguration.cs src/ProjectC.Infrastructure/Persistence/Migrations/20261230191456_AddOrganizerConcurrencyToken.cs src/ProjectC.Infrastructure/Persistence/Migrations/20261230191456_AddOrganizerConcurrencyToken.Designer.cs src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    Saved working directory and index state WIP on feature/organizer-review-concurrency: 8f7d51e 新增規格：同時審核或停權同一筆主辦方時只有先完成的操作生效
    $ git stash list
    stash@{0}: WIP on feature/organizer-review-concurrency: 8f7d51e 新增規格：同時審核或停權同一筆主辦方時只有先完成的操作生效
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter OrganizerReviewConcurrencyTests
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: False) [443 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: True, loserApproves: True) [33 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Review_WhenAnotherReviewCommitsFirst_ReturnsConflictAndKeepsTheWinnerResult(winnerApproves: False, loserApproves: True) [10 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Infrastructure.Tests.Organizers.OrganizerReviewConcurrencyTests.Suspend_WhenAnotherSuspendCommitsFirst_ReturnsConflictAndKeepsSuspended [16 ms]
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     4, Passed:     0, Skipped:     0, Total:     4, Duration: 507 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (6d96b29a1085ee55606f805a369d6609d890350b)
    ```

## 2. 收尾

- [x] 2.1 核對文件與註解（純文件，TDD 標 N/A）
  - 確認 `web/src/pages/admin/AdminOrganizersPage.vue` 中「再審核一次不會重複生效」的註解與新行為相符，不符才修改。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 對應項目勾選並註明本 change。
  - 紀錄：TDD N/A（純文件）。`AdminOrganizersPage.vue` 的註解「已處理的申請後端回 409，再審核一次不會重複生效」與新行為相符，未修改。`docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的併發控制項目已勾選並註明本 change。

- [x] 2.2 hardener 最終檢查
  - 依 `hardener` skill 檢查兩個 Handler；補強的分支先寫測試並取得 RED。
  - 紀錄：依 `hardener` 清單檢查 `ReviewOrganizerHandler` 與 `SuspendOrganizerHandler`，安全確認問題的答案見 design.md「安全確認」；不需悲觀鎖（design 決策 1）。無新增補強，因此沒有新的 RED。
    - 存在性（`NotFound`）、狀態機（`Conflict`）、`CancellationToken` 向下傳遞：既有程式已符合。
    - 並發與例外邊界：本 change 只捕捉 `DbUpdateConcurrencyException`，其他例外照常往外拋，皆有 1.3 的測試。
    - 日誌：依 ADR 0052 不另外記錄。
    - 未加 `Guid.Empty` 守衛：`organizerId` 為空值時回 `NotFound`，審核者 Id 取自已驗證的 Token，不屬本 change 範圍。

- [x] 2.3 送審前檢查
  - `ProjectC.Domain.Tests`、`ProjectC.Application.Tests`、`ProjectC.Infrastructure.Tests`、`ProjectC.WebApi.Tests`、`ProjectC.LoadTest.Seeder.Tests`、`ProjectC.Architecture.Tests` 全部測試通過，貼上每個專案的摘要行；`has-pending-model-changes` 無差異；`openspec validate organizer-review-concurrency` 與 `bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
    - 各專案以 `bash scripts/worktree-test.sh api test tests/<專案>` 依序執行：
    ```text
    Passed!  - Failed:     0, Passed:   268, Skipped:     0, Total:   268, Duration: 133 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   877, Skipped:     0, Total:   877, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 808 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 9 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   537, Skipped:     0, Total:   537, Duration: 1 m 30 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [35 ms]
       Npgsql.NpgsqlException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [31 ms]
       Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [30 ms]
       Npgsql.NpgsqlException : Name or service not known
    Failed!  - Failed:     3, Passed:  1136, Skipped:     0, Total:  1139, Duration: 5 m 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - WebApi 的 3 個失敗是既有的環境限制：`Development` 環境啟動時會連資料庫，而 `worktree-test.sh` 刻意把連線字串設為無效主機。以 `verify-test-evidence.sh restore`（`--path` 同 1.5）移開本次修改後，執行同三個類別的結果：
    ```text
    $ git stash push -u -- src/ProjectC.Application/Organizers/OrganizerErrors.cs src/ProjectC.Application/Organizers/ReviewOrganizer/ReviewOrganizerHandler.cs src/ProjectC.Application/Organizers/SuspendOrganizer/SuspendOrganizerHandler.cs src/ProjectC.Infrastructure/Persistence/Configurations/OrganizerConfiguration.cs src/ProjectC.Infrastructure/Persistence/Migrations/20261230191456_AddOrganizerConcurrencyToken.cs src/ProjectC.Infrastructure/Persistence/Migrations/20261230191456_AddOrganizerConcurrencyToken.Designer.cs src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
    Saved working directory and index state WIP on feature/organizer-review-concurrency: 8f7d51e 新增規格：同時審核或停權同一筆主辦方時只有先完成的操作生效
    $ git stash list
    stash@{0}: WIP on feature/organizer-review-concurrency: 8f7d51e 新增規格：同時審核或停權同一筆主辦方時只有先完成的操作生效
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CaptchaAcceptAnyWarningTests|FullyQualifiedName~AdminBootstrapOptionsFailFastTests|FullyQualifiedName~MockServicesProductionGuardTests"
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [576 ms]
       Npgsql.NpgsqlException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [58 ms]
       Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [27 ms]
       Npgsql.NpgsqlException : Name or service not known
    Failed!  - Failed:     3, Passed:    32, Skipped:     0, Total:    35, Duration: 15 s - ProjectC.WebApi.Tests.dll (net10.0)
    $ git stash pop
    Dropped refs/stash@{0} (623dbec4b020f8e025035a4bd637ee1705185a06)
    ```
    - 含本次修改，連線字串改指向拋棄式 `postgres:16-alpine`（獨立的 internal network，用完已移除，未連開發資料庫；做法同 `2026-12-29-password-reset-rate-limiting` 的 tasks.md）補跑同三個類別：
    ```text
    $ docker network create --internal orc-verify-net
    $ docker run -d --rm --name orc-verify-db --network orc-verify-net -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=verify -e POSTGRES_DB=verify --tmpfs /var/lib/postgresql/data postgres:16-alpine
    $ docker compose -p projectc-wt-organizer-review-concurrency --env-file C:/AIArea/ProjectC/.env -f docker-compose.yml -f <把 default 網路改為 orc-verify-net 的 override 檔> run --rm --no-deps -T -e "ConnectionStrings__DefaultConnection=Host=orc-verify-db;Database=verify;Username=verify" -e ConnectionStrings__Redis=disabled.invalid:6379,abortConnect=false --entrypoint dotnet -v projectc_nuget_packages:/root/.nuget/packages api test tests/ProjectC.WebApi.Tests --no-restore --filter "FullyQualifiedName~MockServicesProductionGuardTests|FullyQualifiedName~AdminBootstrapOptionsFailFastTests|FullyQualifiedName~CaptchaAcceptAnyWarningTests" --logger "console;verbosity=normal"
      Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [3 s]
      Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [3 s]
      Passed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [3 s]
    Test Run Successful.
    Total tests: 35
         Passed: 35
    ```
    - `has-pending-model-changes`：`No changes have been made to the model since the last migration.`
    - `openspec validate`：`Change 'organizer-review-concurrency' is valid`；`check-doc-paths.sh`：`OK: 所有 docs 路徑引用都存在`。

- [x] 2.4 審查：`strict-reviewer` 與對抗式審查都沒有 blocking
  - 紀錄：
    - 第 1 輪 `strict-reviewer`（Sonnet 5.6）：PASS，無 blocking。依建議補上 2.3 的 `git stash push` 輸出與拋棄式資料庫的指令；migration 不加註解，理由已在 design 決策 5 並由測試固定。
    - 第 1 輪對抗式審查（全新 general-purpose subagent，Sonnet 5.6）：PASS，無 blocking。另以臨時測試驗證敗方等待列鎖後得到 `Conflict`，以及 100 輪同時核准與駁回每輪恰好一個成功；臨時測試未留在專案。
    - 未處理的建議：未固定「兩個 UPDATE 同時執行」的測試；HTTP 層沒有 `approve` 案例（與 `reject` 共用同一個 Handler 方法）；審核頁收到 409 後不會自動重新載入清單（design 已列為取捨）。
