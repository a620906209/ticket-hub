每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。還原驗證用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。因簽章改變而須修改的既有測試只調整呼叫方式，不改斷言，另有註明者除外。

## 1. 設定與資料

- [x] 1.1 新增寬限期設定與啟動時驗證（GRACE-012）
  - 先加入沒有預設值與驗證的屬性，讓測試可編譯。
  - 測試：新增 `Startup/AuthOptionsStartupTests`。`-1`、`601` 啟動失敗且訊息含 `RefreshTokenReuseGraceSeconds`；`0`、`600` 可啟動且值正確；`new AuthOptions()` 為 120。
  - 預期 RED：超出範圍仍成功啟動；預設值為 0。
  - 實作：design 決策 1；同步 `ServiceRegistrationSnapshot.baseline.txt`，確認差異只有 `AuthOptions` 的驗證註冊。
  - 紀錄（RED／GREEN／重構）：
    - RED（正式程式碼只加了沒有預設值與驗證的屬性）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter AuthOptionsStartupTests`
      ```
      Failed ProjectC.WebApi.Tests.Startup.AuthOptionsStartupTests.CreatingHost_WithGraceSecondsOutOfRange_FailsToStartNamingTheSetting(graceSeconds: "-1") [418 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.AuthOptionsStartupTests.CreatingHost_WithGraceSecondsOutOfRange_FailsToStartNamingTheSetting(graceSeconds: "601") [102 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.AuthOptionsStartupTests.NewAuthOptions_WithoutConfiguration_UsesOneHundredTwentyGraceSeconds [3 ms]
      Error Message:
       Expected value to be 120, but found 0 (difference of -120).
      Failed!  - Failed:     3, Passed:     2, Skipped:     0, Total:     5, Duration: 629 ms - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 服務註冊快照：以 `-e UPDATE_SERVICE_REGISTRATION_SNAPSHOT=1` 重新產生後，除既有行的排序變動外只多一行；排序變動未採用，以 HEAD 版本手動加入該行。`git diff --stat` 為 `1 file changed, 1 insertion(+)`，新增行為 `Singleton | Microsoft.Extensions.Options.IValidateOptions`1[ProjectC.Application.Common.AuthOptions] | instance`。
    - GREEN：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~AuthOptionsStartupTests|FullyQualifiedName~ServiceRegistrationSnapshotTests"`
      ```
      Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 592 ms - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 重構：N/A。

- [x] 1.2 `RefreshToken` 記錄輪替時間並判斷寬限期（GRACE-002、010、011 的 Entity 規則）
  - 先加入屬性、`MarkAsUsed(DateTime)` 簽章與固定回傳 `false` 的判斷方法，讓測試可編譯。
  - 測試：`RefreshTokenTests` 斷言 `MarkAsUsed` 寫入時間；判斷方法在差一個 tick 滿寬限期時為真、剛好等於與超過時為假；寬限期大於 0 且目前時間早於輪替時間為真；寬限期 0（含目前時間早於輪替時間）、沒有輪替時間、狀態為 Active 或 Revoked 時為假。
  - 預期 RED：`UsedAtUtc` 為 null；寬限期內判斷為假。
  - 實作：design 決策 2。
  - 紀錄（RED／GREEN／重構）：
    - RED（已加屬性、`MarkAsUsed(DateTime)` 簽章與固定回傳 `false` 的 `IsReusableWithinGrace`，尚未寫入時間）：`bash scripts/worktree-test.sh api test tests/ProjectC.Domain.Tests --filter RefreshTokenTests`
      ```
      Failed ProjectC.Domain.Tests.Authentication.RefreshTokenTests.MarkAsUsed_WhenActive_RecordsUsedTime
         Expected token.UsedAtUtc to be <2026-01-01>, but found <null>.
      Failed ProjectC.Domain.Tests.Authentication.RefreshTokenTests.IsReusableWithinGrace_WhenWithinGracePeriod_ReturnsTrue(elapsedTicks: 0)
         Expected token.IsReusableWithinGrace(Now.AddTicks(elapsedTicks), 120) to be True, but found False.
      Failed ProjectC.Domain.Tests.Authentication.RefreshTokenTests.IsReusableWithinGrace_WhenWithinGracePeriod_ReturnsTrue(elapsedTicks: 1199999999)
         Expected token.IsReusableWithinGrace(Now.AddTicks(elapsedTicks), 120) to be True, but found False.
      Failed ProjectC.Domain.Tests.Authentication.RefreshTokenTests.IsReusableWithinGrace_WhenNowIsBeforeUsedTime_ReturnsTrue
         Expected token.IsReusableWithinGrace(Now.AddSeconds(-1), 120) to be True, but found False.
      Failed!  - Failed:     4, Passed:    16, Skipped:     0, Total:    20, Duration: 94 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - GREEN：同一指令
      ```
      Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20, Duration: 48 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - 重構：N/A。既有測試只將 `MarkAsUsed()` 呼叫改為傳入時間。

- [x] 1.3 Migration `AddRefreshTokenUsedAtUtc`（GRACE-010）
  - 測試：新增 `RefreshTokenUsedAtUtcMigrationTests`，比照 `ExpiresAtUtcRenameMigrationTests`：停在前一支 migration 寫入已使用的 Token，套用後該列仍在且 `UsedAtUtc` 為 null；Down 後其他欄位不變。另驗證時間寫入 PostgreSQL 後讀回為 UTC 且值相同（使用固定的整秒值，PostgreSQL 只保留到微秒）。
  - 預期 RED：找不到該 migration，欄位不存在。
  - 實作：產生 migration；`dotnet ef migrations has-pending-model-changes` 無差異。
  - 紀錄（RED／GREEN／重構）：
    - RED（為了讓 fixture 的既有 `MigrateAsync` 不因 model 有未產生的 migration 而在初始化就失敗，執行 RED 時暫時以 `builder.Ignore(t => t.UsedAtUtc)` 讓 EF model 不含該欄位；取得 RED 後改為 `builder.Property(t => t.UsedAtUtc)`）：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter RefreshTokenUsedAtUtcMigrationTests`
      ```
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenUsedAtUtcMigrationTests.Down_AfterUp_DropsColumnAndKeepsOtherFields
         System.InvalidOperationException : The migration 'AddRefreshTokenUsedAtUtc' was not found.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenUsedAtUtcMigrationTests.Up_WhenUsedTokenExists_KeepsRowWithoutUsedTime
         System.InvalidOperationException : The migration 'AddRefreshTokenUsedAtUtc' was not found.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenUsedAtUtcMigrationTests.UsedAtUtc_AfterSavingToPostgres_ReadsBackAsSameUtcValue
         Expected stored.UsedAtUtc to be <2026-11-20 03:04:05>, but found <null>.
      Failed!  - Failed:     3, Passed:     0, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 產生 migration：`worktree-test.sh` 不支援 `migrations add`，以與腳本 `run` 相同參數的一次性 `docker compose -p projectc-wt-refresh-token-grace-period ... run --rm --no-deps ... api ef migrations add AddRefreshTokenUsedAtUtc --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` 產生 `20261229092353_AddRefreshTokenUsedAtUtc`（只新增可為空欄位），產出檔轉為 CRLF。
    - GREEN：同一測試指令
      ```
      Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - `bash scripts/worktree-test.sh api ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi`：`No changes have been made to the model since the last migration.`
    - 重構：N/A。

## 2. 換發

- [x] 2.1 寬限期內換發（GRACE-001～006、009～011、015、016）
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
    - RED（`RefreshTokenHandler` 只加了 `ILogger` 參數並更新既有呼叫處）
      ```
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenRefreshedWithinGracePeriod_LogsIdentifiersOnlyOnce
         Expected (RefreshAsync(rotated.OldPlainText)).IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WithJustRotatedToken_ReplacesUnusedSuccessor
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenRotatedTokenHasSinceExpired_StillRefreshesWithinGracePeriod
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: False, isSuspended: False, expectsOrganizer: False)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: True, isSuspended: False, expectsOrganizer: True)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: True, isSuspended: True, expectsOrganizer: False)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGraceRefreshLosesConcurrencyRace_ReturnsUnauthorizedWithoutRevokingAll
         Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : 並發衝突：接替者已被其他請求改寫。
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenReusedRepeatedly_KeepsOnlyLatestAndDoesNotExtendGracePeriod
         Expected first.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WithReplacedSuccessor_RevokesAllTokens
         Expected (RefreshAsync(rotated.OldPlainText)).IsSuccess to be True, but found False.
      Failed!  - Failed:     9, Passed:    19, Skipped:     0, Total:    28, Duration: 737 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - GREEN
      ```
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      Passed!  - Failed:     0, Passed:    28, Skipped:     0, Total:    28, Duration: 726 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - 重構：查詢接替者抽成 `FindReplaceableSuccessorAsync`（實作時即抽出，無另外的重構步驟）。
  - 紀錄（還原驗證與 mutate）：
    - 還原驗證：無法以 `restore` 完成。只還原 `RefreshTokenHandler.cs` 時舊版呼叫無參數的 `MarkAsUsed()`，屬編譯錯誤（退出碼 2，不算證據）；改以下方第一個 mutate 停用寬限期換發取代。實際輸出：
      ```
      $ git stash push -u -- src/ProjectC.Application/Authentication/Refresh/RefreshTokenHandler.cs
      Saved working directory and index state WIP on feature/refresh-token-grace-period: 42adb88 refresh-token-grace-period 規格：剛輪替的 Refresh Token 提供 120 秒寬限期
      $ git stash list
      stash@{0}: WIP on feature/refresh-token-grace-period: 42adb88 refresh-token-grace-period 規格：剛輪替的 Refresh Token 提供 120 秒寬限期
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      time="2026-12-29T17:27:08+08:00" level=warning msg="a network with name projectc_default exists but was not created for project \"projectc-wt-refresh-token-grace-period\".\nSet `external: true` to use an existing network"
       Container projectc-wt-refresh-token-grace-period-api-run-22ac5e43bb80 Creating 
       Container projectc-wt-refresh-token-grace-period-api-run-22ac5e43bb80 Created 
        Determining projects to restore...
        All projects are up-to-date for restore.
        ProjectC.Domain -> /src/src/ProjectC.Domain/bin/Debug/net10.0/ProjectC.Domain.dll
      /src/src/ProjectC.Application/Authentication/Refresh/RefreshTokenHandler.cs(57,23): error CS7036: There is no argument given that corresponds to the required parameter 'nowUtc' of 'RefreshToken.MarkAsUsed(DateTime)' [/src/src/ProjectC.Application/ProjectC.Application.csproj]
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      $ git stash pop
      On branch feature/refresh-token-grace-period
      Changes not staged for commit:
        (use "git add <file>..." to update what will be committed)
        (use "git restore <file>..." to discard changes in working directory)
      	modified:   docs/adr/0034-refresh-token-grace-length.md
      	modified:   docs/adr/0035-refresh-token-grace-reissue.md
      	modified:   docs/adr/0036-refresh-token-grace-storage.md
      	modified:   docs/adr/0037-logout-revokes-successor.md
      	modified:   docs/adr/README.md
      	modified:   openspec/changes/refresh-token-grace-period/tasks.md
      	modified:   src/ProjectC.Application/Authentication/Refresh/RefreshTokenHandler.cs
      	modified:   src/ProjectC.Application/Common/AuthOptions.cs
      	modified:   src/ProjectC.Domain/Authentication/RefreshToken.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/RefreshTokenConfiguration.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
      	modified:   src/ProjectC.WebApi/Extensions/AuthenticationServiceCollectionExtensions.cs
      	modified:   tests/ProjectC.Application.Tests/Authentication/Logout/LogoutHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Authentication/Refresh/RefreshTokenHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Members/Deactivate/DeactivateMemberHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Organizers/SwitchOrganizerContext/SwitchOrganizerContextHandlerTests.cs
      	modified:   tests/ProjectC.Domain.Tests/Authentication/RefreshTokenTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Authentication/LogoutConcurrencyTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Organizers/OrganizerRefreshSwitchConcurrencyTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Auth/AuthControllerTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
      Untracked files:
        (use "git add <file>..." to include in what will be committed)
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261229092353_AddRefreshTokenUsedAtUtc.Designer.cs
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261229092353_AddRefreshTokenUsedAtUtc.cs
      	tests/ProjectC.Infrastructure.Tests/Authentication/RefreshTokenUsedAtUtcMigrationTests.cs
      	tests/ProjectC.WebApi.Tests/Startup/AuthOptionsStartupTests.cs
      no changes added to commit (use "git add" and/or "git commit -a")
      Dropped refs/stash@{0} (94fa7a76540e22320576f7d017c05184c7457949)
      ```
    - mutate 1（停用寬限期換發）
      ```
      mutation: replacedSuccessor = await FindReplaceableSuccessorAsync(existingToken, cancellationToken); -> replacedSuccessor = null;
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenRefreshedWithinGracePeriod_LogsIdentifiersOnlyOnce
         Expected (RefreshAsync(rotated.OldPlainText)).IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WithJustRotatedToken_ReplacesUnusedSuccessor
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenRotatedTokenHasSinceExpired_StillRefreshesWithinGracePeriod
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: False, isSuspended: False, expectsOrganizer: False)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: True, isSuspended: False, expectsOrganizer: True)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorHasOrganizerContext_NewTokenFollowsSuccessorAfterRevalidation(isMember: True, isSuspended: True, expectsOrganizer: False)
         Expected result.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGraceRefreshLosesConcurrencyRace_ReturnsUnauthorizedWithoutRevokingAll
         Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : 並發衝突：接替者已被其他請求改寫。
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenReusedRepeatedly_KeepsOnlyLatestAndDoesNotExtendGracePeriod
         Expected first.IsSuccess to be True, but found False.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WithReplacedSuccessor_RevokesAllTokens
         Expected (RefreshAsync(rotated.OldPlainText)).IsSuccess to be True, but found False.
      Failed!  - Failed:     9, Passed:    19, Skipped:     0, Total:    28, Duration: 702 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutate 2（移除寬限期判斷，只要求狀態為 Used）
      ```
      mutation: !usedToken.IsReusableWithinGrace(_dateTimeProvider.UtcNow, _authOptions.RefreshTokenReuseGraceSeconds) -> usedToken.Status != RefreshTokenStatus.Used
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGraceIsDisabled_RevokesAllTokens(elapsedSeconds: 1)
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGraceIsDisabled_RevokesAllTokens(elapsedSeconds: -1)
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGracePeriodElapsed_RevokesAllTokens(elapsedSeconds: 120)
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenGracePeriodElapsed_RevokesAllTokens(elapsedSeconds: 121)
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenUsedTimeIsMissing_RevokesAllTokens
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenReusedRepeatedly_KeepsOnlyLatestAndDoesNotExtendGracePeriod
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenReuseRevokesAllTokens_DoesNotLogGraceRefresh
         Expected _logger.Entries to be empty, but found at least one item {
          ProjectC.Application.Tests.TestSupport.CapturedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Refresh token 8a5b6ca9-3281-4b31-b619-bd5658d65bfb of member a93d85c2-569b-434b-90c0-580391e1db3c was reused within the grace period; its unused successor was replaced",
              Properties = {["RefreshTokenId"] = {8a5b6ca9-3281-4b31-b619-bd5658d65bfb}, ["MemberId"] = {a93d85c2-569b-434b-90c0-580391e1db3c}, ["{OriginalFormat}"] = "Refresh token {RefreshTokenId} of member {MemberId} was reused within the grace period; its unused successor was replaced"}
          }
      }.
      Failed!  - Failed:     7, Passed:    21, Skipped:     0, Total:    28, Duration: 785 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutate 3（移除「接替者須為 Active」）
      ```
      mutation:  && t.Status == RefreshTokenStatus.Active, -> ,
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter RefreshTokenHandlerTests
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorRevoked_RevokesAllTokens
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenSuccessorAlreadyUsed_RevokesAllTokens
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Refresh.RefreshTokenHandlerTests.HandleAsync_WhenReusedRepeatedly_KeepsOnlyLatestAndDoesNotExtendGracePeriod
         Expected _dbContext.RefreshTokenData.Where(t => t.Status == RefreshTokenStatus.Active && t != rotated.Bystander) to contain a single item, but found {
          ProjectC.Domain.Authentication.RefreshToken
          {
              ExpiresAtUtc = <2026-01-15 00:00:40>,
              Id = {8989bad0-a559-4dc6-966e-c6fc5a25b36d},
              MemberId = {a4c1b4ea-37ca-4568-bc03-a3babab10e25},
              OrganizerId = <null>,
              PreviousTokenId = {e419e842-45bd-4c76-a94f-5d68822aec55},
              Status = RefreshTokenStatus.Active {value: 0},
              TokenHash = "hash:opaque-token-3",
              UsedAtUtc = <null>
          },
          ProjectC.Domain.Authentication.RefreshToken
          {
              ExpiresAtUtc = <2026-01-15 00:01:20>,
              Id = {3a2a2db0-f758-46d1-83d7-8abc61f2fc7c},
              MemberId = {a4c1b4ea-37ca-4568-bc03-a3babab10e25},
              OrganizerId = <null>,
              PreviousTokenId = {e419e842-45bd-4c76-a94f-5d68822aec55},
              Status = RefreshTokenStatus.Active {value: 0},
              TokenHash = "hash:opaque-token-4",
              UsedAtUtc = <null>
          }
      }.
      Failed!  - Failed:     3, Passed:    25, Skipped:     0, Total:    28, Duration: 735 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```

- [x] 2.2 重設密碼、停用帳號與切換操作情境（GRACE-007、014）
  - 測試：新增 `RefreshTokenGraceRevocationTests`（Application.Tests），以真實 Handler 依序執行「換發 → 重設密碼」與「換發 → 停用帳號（再重新啟用會員，以排除會員狀態檢查的影響）」後送出舊 Token，回 401 且沒有 Active Token；`SwitchOrganizerContextHandlerTests` 以剛輪替的 Token 切換，回 401 且所有 Token 不變。
  - 預期 RED：無，屬既有行為的回歸測試。以 `mutate` 讓重設密碼、停用帳號不撤銷 Token、讓切換接受已使用的 Token，逐一確認測試失敗。
  - 紀錄（mutate／GREEN）：
    - 新增測試後的 GREEN（回歸測試，依規劃沒有 RED）：
    ```
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter FullyQualifiedName~RefreshTokenGraceRevocationTests|FullyQualifiedName~SwitchOrganizerContextHandlerTests
    time="2026-12-29T17:31:29+08:00" level=warning msg="a network with name projectc_default exists but was not created for project \"projectc-wt-refresh-token-grace-period\".\nSet `external: true` to use an existing network"
     Container projectc-wt-refresh-token-grace-period-api-run-aea7bdeda1fe Creating 
     Container projectc-wt-refresh-token-grace-period-api-run-aea7bdeda1fe Created 
      Determining projects to restore...
      All projects are up-to-date for restore.
      ProjectC.Domain -> /src/src/ProjectC.Domain/bin/Debug/net10.0/ProjectC.Domain.dll
      ProjectC.Application -> /src/src/ProjectC.Application/bin/Debug/net10.0/ProjectC.Application.dll
    /src/tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapDetailHandlerTests.cs(98,9): warning CS8602: Dereference of a possibly null reference. [/src/tests/ProjectC.Application.Tests/ProjectC.Application.Tests.csproj]
    /src/tests/ProjectC.Application.Tests/Venues/GetAdminSeatMapDetailHandlerTests.cs(112,9): warning CS8602: Dereference of a possibly null reference. [/src/tests/ProjectC.Application.Tests/ProjectC.Application.Tests.csproj]
    /src/tests/ProjectC.Application.Tests/TestSupport/FakePosterImageDownloader.cs(7,26): warning CA1819: Properties should not return arrays (https://learn.microsoft.com/dotnet/fundamentals/code-analysis/quality-rules/ca1819) [/src/tests/ProjectC.Application.Tests/ProjectC.Application.Tests.csproj]
      ProjectC.Application.Tests -> /src/tests/ProjectC.Application.Tests/bin/Debug/net10.0/ProjectC.Application.Tests.dll
    Test run for /src/tests/ProjectC.Application.Tests/bin/Debug/net10.0/ProjectC.Application.Tests.dll (.NETCoreApp,Version=v10.0)
    A total of 1 test files matched the specified pattern.

    Passed!  - Failed:     0, Passed:    18, Skipped:     0, Total:    18, Duration: 367 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - mutate（重設密碼不撤銷 Token：ResetPasswordHandler.cs 的 token.Revoke(); 改為 ;），指令為 bash scripts/verify-test-evidence.sh mutate ...，exit=0，輸出（只留失敗與摘要）：
    ```
    mutation: token.Revoke(); -> ;
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter FullyQualifiedName~RefreshTokenGraceRevocationTests
      Failed ProjectC.Application.Tests.Authentication.RefreshTokenGraceRevocationTests.RefreshWithJustRotatedToken_AfterPasswordReset_ReturnsUnauthorized [70 ms]
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 247 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate（停用帳號不撤銷 Token：DeactivateMemberHandler.cs 的 token.Revoke(); 改為 ;），指令為 bash scripts/verify-test-evidence.sh mutate ...，exit=0，輸出（只留失敗與摘要）：
    ```
    mutation: token.Revoke(); -> ;
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter FullyQualifiedName~RefreshTokenGraceRevocationTests
      Failed ProjectC.Application.Tests.Authentication.RefreshTokenGraceRevocationTests.RefreshWithJustRotatedToken_AfterDeactivationAndReactivation_ReturnsUnauthorized [199 ms]
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 254 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate（切換接受已使用的 Token：SwitchOrganizerContextHandler.cs 的「Status != Active 或 !IsActive」兩行改為「Status == Revoked」），指令為 bash scripts/verify-test-evidence.sh mutate ...，exit=0，輸出（只留失敗與摘要）：
    ```
    mutation: refreshToken.Status != RefreshTokenStatus.Active
                || !refreshToken.IsActive(_dateTimeProvider.UtcNow)) -> refreshToken.Status == RefreshTokenStatus.Revoked)
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter FullyQualifiedName~SwitchOrganizerContextHandlerTests
      Failed ProjectC.Application.Tests.Organizers.SwitchOrganizerContext.SwitchOrganizerContextHandlerTests.HandleAsync_WithJustRotatedRefreshToken_ReturnsUnauthorizedAndLeavesAllTokensUnchanged [52 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Organizers.SwitchOrganizerContext.SwitchOrganizerContextHandlerTests.HandleAsync_WithExpiredRefreshToken_ReturnsUnauthorized [27 ms]
       Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Organizers.SwitchOrganizerContext.SwitchOrganizerContextHandlerTests.HandleAsync_WithAlreadyUsedRefreshToken_ReturnsUnauthorized [22 ms]
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     3, Passed:    13, Skipped:     0, Total:    16, Duration: 430 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - 三個 mutation 之後 git status 不含上述三個正式程式碼檔案（已還原）。m22c 另外讓兩個既有測試失敗（過期、已使用的 Token），因同一條件同時擋過期。

## 3. 登出

- [x] 3.1 以已輪替的 Token 登出時撤銷接替者（AUTH-LOGOUT-004、008，GRACE-004）
  - 測試（`LogoutHandlerTests`）：008 接替者 Revoked、送出的 Token 維持 Used、另一筆 Active Token 不變，且輪替已超過寬限期時結果相同；004 涵蓋已撤銷、已使用且接替者為 Used 或 Revoked、已使用且沒有接替者，皆成功且 `SaveChangesCallCount` 為 0；登出後以舊 Token 換發回 401。
  - 預期 RED：008 的接替者仍為 Active；登出後以舊 Token 換發成功。
  - 實作：design 決策 5。
  - 紀錄（RED／GREEN／重構）：
    - RED
      ```
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter LogoutHandlerTests
      Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_AfterLogoutWithRotatedToken_RefreshWithSameTokenIsUnauthorized
         Expected result.IsSuccess to be False, but found True.
      Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WithRotatedTokenHavingActiveSuccessor_RevokesSuccessorOnly(usedSecondsAgo: -3600)
         Expected successor.Status to be RefreshTokenStatus.Revoked {value: 2}, but found RefreshTokenStatus.Active {value: 0}.
      Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WithRotatedTokenHavingActiveSuccessor_RevokesSuccessorOnly(usedSecondsAgo: -5)
         Expected successor.Status to be RefreshTokenStatus.Revoked {value: 2}, but found RefreshTokenStatus.Active {value: 0}.
      Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WhenRevokingSuccessorLosesConcurrencyRace_ReturnsConflictAndLogsSuccessorId
         Expected result.IsSuccess to be False, but found True.
      Failed!  - Failed:     4, Passed:     7, Skipped:     0, Total:    11, Duration: 282 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - GREEN
      ```
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter LogoutHandlerTests
      Passed!  - Failed:     0, Passed:    11, Skipped:     0, Total:    11, Duration: 263 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - 重構：抽出 `FindTokenToRevokeAsync`（實作時即抽出）。
  - 紀錄（還原驗證）：
    - `bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Authentication/Logout/LogoutHandler.cs -- ...`（省略容器啟動、建置、git status 與 stack trace 行）：
      ```
      $ git stash push -u -- src/ProjectC.Application/Authentication/Logout/LogoutHandler.cs
      Saved working directory and index state WIP on feature/refresh-token-grace-period: 42adb88 refresh-token-grace-period 規格：剛輪替的 Refresh Token 提供 120 秒寬限期
      $ git stash list
      stash@{0}: WIP on feature/refresh-token-grace-period: 42adb88 refresh-token-grace-period 規格：剛輪替的 Refresh Token 提供 120 秒寬限期
      $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter LogoutHandlerTests
        Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_AfterLogoutWithRotatedToken_RefreshWithSameTokenIsUnauthorized [56 ms]
        Error Message:
         Expected result.IsSuccess to be False, but found True.
        Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WithRotatedTokenHavingActiveSuccessor_RevokesSuccessorOnly(usedSecondsAgo: -3600) [11 ms]
        Error Message:
         Expected successor.Status to be RefreshTokenStatus.Revoked {value: 2}, but found RefreshTokenStatus.Active {value: 0}.
        Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WithRotatedTokenHavingActiveSuccessor_RevokesSuccessorOnly(usedSecondsAgo: -5) [9 ms]
        Error Message:
         Expected successor.Status to be RefreshTokenStatus.Revoked {value: 2}, but found RefreshTokenStatus.Active {value: 0}.
        Failed ProjectC.Application.Tests.Authentication.Logout.LogoutHandlerTests.HandleAsync_WhenRevokingSuccessorLosesConcurrencyRace_ReturnsConflictAndLogsSuccessorId [10 ms]
        Error Message:
         Expected result.IsSuccess to be False, but found True.
      Failed!  - Failed:     4, Passed:     7, Skipped:     0, Total:    11, Duration: 280 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      $ git stash pop
      On branch feature/refresh-token-grace-period
      Dropped refs/stash@{0} (7047336832163f163c9de0c345390ed3a03554ba)
      ```

## 4. 併發與端點

- [x] 4.1 真實 PostgreSQL 併發測試（GRACE-008、013，AUTH-LOGOUT-009）
  - 測試：新增 `RefreshTokenGraceConcurrencyTests`，每個操作各用自己的 `DbContext`。以 `SaveChangesInterceptor`（`PostgresFixture.CreateDbContext` 可傳入）在敗方第一次儲存前執行對方的完整操作並提交。不可沿用 `OrganizerRefreshSwitchConcurrencyTests` 的預先追蹤：查接替者的條件含狀態，對方先提交後就查不到該列，不會產生衝突。每個案例另斷言敗方確實發生 `DbUpdateConcurrencyException`，避免因其他原因回 401 而假通過。切換案例的目標主辦方必須與接替者目前的值不同，否則 EF Core 不會寫入，也就沒有衝突。
    - 008：對方分別為另一次寬限期換發、以接替者換發、登出、切換操作情境、重設密碼、停用帳號，且先提交；寬限期換發回 401，對方寫入的狀態不變，除對方核發的以外沒有新增 Token，也沒有全面撤銷。
    - 009：對方分別為以接替者換發、寬限期換發、切換操作情境，且先提交；登出回 Conflict，對方結果不變，恰好一筆 Warning 且不含明文或雜湊。
    - 013：以兩組各自的 `DbContext` 與 Handler 執行第一次換發與寬限期換發，結果同 001。
  - 預期 RED：無，衝突處理由 2.1、3.1 沿用。以 `mutate` 分別移除換發與登出的衝突 `catch`，並另外移除「撤銷接替者」，確認對應測試失敗。
  - 紀錄（mutate／GREEN）：
    - 新增測試後的 GREEN（依規劃沒有 RED）：
    ```
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~RefreshTokenGraceConcurrencyTests
    Passed!  - Failed:     0, Passed:    10, Skipped:     0, Total:    10, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
    - mutate（移除換發的衝突 catch（改為攔不到的例外型別），RefreshTokenHandler.cs），指令為 bash scripts/verify-test-evidence.sh mutate --file ... -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~RefreshTokenGraceConcurrencyTests，exit=0：
    ```
    mutation: catch (DbUpdateConcurrencyException) -> catch (InvalidCastException)
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: RefreshWithSuccessor) [21 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: SwitchContext) [19 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: Logout) [16 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: GraceRefresh) [18 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: Deactivate) [29 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: ResetPassword) [244 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
    Failed!  - Failed:     6, Passed:     4, Skipped:     0, Total:    10, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate（移除登出的衝突 catch（改為攔不到的例外型別），LogoutHandler.cs），指令為 bash scripts/verify-test-evidence.sh mutate --file ... -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~RefreshTokenGraceConcurrencyTests，exit=0：
    ```
    mutation: catch (DbUpdateConcurrencyException) -> catch (InvalidCastException)
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.LogoutWithRotatedToken_WhenAnotherWriteCommitsFirst_ReturnsConflictAndKeepsTheOtherResult(competingWrite: SwitchContext) [596 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.LogoutWithRotatedToken_WhenAnotherWriteCommitsFirst_ReturnsConflictAndKeepsTheOtherResult(competingWrite: GraceRefresh) [24 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.LogoutWithRotatedToken_WhenAnotherWriteCommitsFirst_ReturnsConflictAndKeepsTheOtherResult(competingWrite: RefreshWithSuccessor) [17 ms]
       Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException : The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. See https://go.microsoft.com/fwlink/?LinkId=527962 for information on understanding and handling optimistic concurrency exceptions.
    Failed!  - Failed:     3, Passed:     7, Skipped:     0, Total:    10, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate（移除「撤銷接替者」，RefreshTokenHandler.cs），指令為 bash scripts/verify-test-evidence.sh mutate --file ... -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~RefreshTokenGraceConcurrencyTests，exit=0：
    ```
    mutation: replacedSuccessor.Revoke(); -> ;
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.LogoutWithRotatedToken_WhenAnotherWriteCommitsFirst_ReturnsConflictAndKeepsTheOtherResult(competingWrite: GraceRefresh) [42 ms]
       Expected interceptor.HasConcurrencyConflict to be True, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: RefreshWithSuccessor) [22 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: SwitchContext) [22 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: Logout) [19 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: GraceRefresh) [19 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: Deactivate) [28 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_WhenAnotherWriteCommitsFirst_ReturnsUnauthorizedAndKeepsTheOtherResult(competingWrite: ResetPassword) [268 ms]
       Expected interceptor.HasConcurrencyConflict to be True because 否則 401 可能來自其他原因, but found False.
      Failed ProjectC.Infrastructure.Tests.Authentication.RefreshTokenGraceConcurrencyTests.GraceRefresh_HandledByAnotherInstance_ReturnsNewTokenAndRevokesSuccessor [21 ms]
       Expected rows.Single(r => r.Id == session.SuccessorId).Status to be RefreshTokenStatus.Revoked {value: 2}, but found RefreshTokenStatus.Active {value: 0}.
    Failed!  - Failed:     8, Passed:     2, Skipped:     0, Total:    10, Duration: 1 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

- [x] 4.2 API 層行為（GRACE-001、003，AUTH-LOGOUT-008）
  - 測試（`AuthControllerTests`）：
    - 將 `Refresh_ReusingAlreadyRotatedToken_Returns401` 改為先用接替者換發，再送舊 Token，回 401（斷言改變的理由：立即重複使用已改為允許）。
    - 新增：立即以舊 Token 再換發回 200 且 Token 不同；以舊 Token 登出回 204 後，接替者換發回 401。
  - 預期 RED：在 2.1、3.1 實作前執行，新增的第一項得到 401、第二項得到 200。因此本項的測試須在 2.1 之前寫好並取得 RED。
  - 紀錄（RED／GREEN）：
    - RED（2.1、3.1 實作前執行）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter AuthControllerTests`
      ```
      Failed ProjectC.WebApi.Tests.Auth.AuthControllerTests.Refresh_ReusingJustRotatedToken_ReturnsAnotherNewToken
         Expected secondRefresh.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.Unauthorized {value: 401}.
      Failed ProjectC.WebApi.Tests.Auth.AuthControllerTests.Logout_WithJustRotatedToken_RevokesSuccessorAndReturns204
         Expected refreshResponse.StatusCode to be HttpStatusCode.Unauthorized {value: 401}, but found HttpStatusCode.OK {value: 200}.
      Failed!  - Failed:     2, Passed:    18, Skipped:     0, Total:    20, Duration: 6 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN（2.1、3.1 完成後）
      ```
      $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter AuthControllerTests
      Passed!  - Failed:     0, Passed:    20, Skipped:     0, Total:    20, Duration: 6 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```

## 5. 收尾

- [x] 5.1 設定檔與文件
  - 設定：`appsettings.json`、`docker-compose.yml`（帶預設值）、`.env.example`、`k8s/10-configmap.yaml`。
  - 文件：`docs/api-conventions.md` 認證表、`docs/2026-11-12-clock-dependencies.md` 時鐘依賴表、`docs/todo/2026-11-02-deployment-prerequisites.md` 的升版（含滾動期間的登出缺口）、回滾與緊急停用步驟（design「Risks」與「Migration Plan」），並勾選來源待辦。
  - TDD：N/A，純設定與文件。驗證：以本 change 重建映像後執行 `bash scripts/verify-k8s-manifests.sh`（需要本機 K8s；無法執行時記錄原因，不可視為通過）；在沒有該變數的情況下 `docker compose config` 顯示 120，只擷取該行，不輸出其他設定值。
  - 紀錄：
    - 設定與文件已修改：`appsettings.json`、`docker-compose.yml`、`.env.example`、`k8s/10-configmap.yaml`、`docs/api-conventions.md`、`docs/2026-11-12-clock-dependencies.md`、`docs/todo/2026-11-02-deployment-prerequisites.md`；來源待辦 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 已勾選。
    - TDD：N/A，純設定與文件。
    - compose 預設值（`.env` 沒有該變數：`grep -c '^AUTH_REFRESH_TOKEN_REUSE_GRACE_SECONDS='` 輸出 `0`，shell 亦已 unset）：
    ```
    $ docker compose -p projectc-wt-refresh-token-grace-period --env-file C:/AIArea/ProjectC/.env -f docker-compose.yml config 2>/dev/null | grep RefreshTokenReuseGraceSeconds
          Auth__RefreshTokenReuseGraceSeconds: "120"
    ```
    - `bash scripts/verify-k8s-manifests.sh`：**未執行，不視為通過**。本機 K8s（context `docker-desktop`）可連線，但腳本需要以本 change 重建的映像：migrator 目標的基底映像 `mcr.microsoft.com/dotnet/runtime-deps:10.0.16` 不在本機映像清單（需下載），建置中另會下載 `dotnet-ef` 工具；叢集節點上現有的 `projectc/*:local` 是舊內容，重建後還須匯入節點。解除方式：允許下載後重建 `projectc/api:local`、`projectc/api-migrator:local`、匯入節點再執行腳本。依本 task 的規定記錄原因後勾選，勾選不代表 K8s 清單已驗證；部署到 K8s 前仍須執行。

- [x] 5.2 hardener 最終檢查
  - 對照檢查清單確認 `RefreshTokenHandler` 與 `LogoutHandler`；有缺漏先補 RED 測試再修改。
  - 紀錄：
    - 套用前必答：
      - 輸入驗證位置：沒有 FluentValidation validator；`[ApiController]` 對不可為 null 的 `RefreshToken` 欄位做隱含必填檢查（本 change 未改請求型別與 Controller）。
      - 權限檢查位置：換發與登出為匿名端點，以持有 Refresh Token 為憑（既有決策）；接替者查詢限定同一 `MemberId` 與 `PreviousTokenId`。
      - N+1：無，查詢次數固定，沒有迴圈內查詢。
      - 悲觀鎖：不需要。寬限期換發與登出都寫入接替者那一列，以 `xmin` 樂觀併發互斥（design 決策 4），併發測試見 4.1。
    - `RefreshTokenHandler`、`LogoutHandler` 對照第 1–8 節：Token／會員／接替者查無都有明確分支（401、全面撤銷或回成功不寫入）；狀態 Active／Used／Revoked 皆有分支與測試；所有 `await` 都傳遞呼叫端的 `CancellationToken`，沒有新增 timeout；寫入衝突已捕捉（全面撤銷路徑遇衝突回 500 為 design 記載的既有行為）；log 只含識別碼；沒有新增吞掉的例外。
    - 取消：`HandleAsync_WhenGraceRefreshIsCanceled_PropagatesCancellation` 以儲存時拋出 `OperationCanceledException` 確認寬限期換發不吞掉取消；沒有直接傳入已取消 token 的測試，因兩個 Handler 只把 token 往下傳。
    - 結果：沒有缺漏，未修改程式碼。

- [x] 5.3 送審前檢查
  - 沿用未改的 Scenario 由既有測試覆蓋，確認仍通過：換發過期與停用（`RefreshTokenHandlerTests`）、換發與切換併發（`OrganizerRefreshSwitchConcurrencyTests`）、AUTH-LOGOUT-001～003、005～007（`LogoutHandlerTests`、`LogoutConcurrencyTests`、`AuthControllerTests`）。
  - 架構測試、`openspec validate`、`check-doc-paths.sh`、`has-pending-model-changes`、`verify-k8s-manifests.sh`，以及後端全套測試，貼各專案摘要行。
  - 紀錄：
    - 除 `verify-k8s-manifests.sh` 未執行（原因見下）外都已通過；勾選不代表該腳本通過。WebApi 有 3 個案例須另接資料庫，補跑結果見下。
    - 後端全套，命令皆為 `bash scripts/worktree-test.sh api test tests/<專案>`，各專案摘要行：

      ```text
      Passed!  - Failed:     0, Passed:   871, Skipped:     0, Total:   871, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 778 ms - ProjectC.Architecture.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   268, Skipped:     0, Total:   268, Duration: 129 ms - ProjectC.Domain.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   528, Skipped:     0, Total:   528, Duration: 1 m 33 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 9 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
      Failed!  - Failed:     3, Passed:  1134, Skipped:     0, Total:  1137, Duration: 6 m 35 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```

      上列已包含 `RefreshTokenHandlerTests`、`OrganizerRefreshSwitchConcurrencyTests`、`LogoutHandlerTests`、`LogoutConcurrencyTests`、`AuthControllerTests`，其中沒有失敗案例。
    - WebApi 3 個失敗的訊息原文：

      ```text
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development")
         Npgsql.NpgsqlException : Name or service not known
      ---- System.Net.Sockets.SocketException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development")
         Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
       ---> System.Net.Sockets.SocketException (00000005, 0xFFFDFFFF): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development")
         Npgsql.NpgsqlException : Name or service not known
      ---- System.Net.Sockets.SocketException : Name or service not known
      ```

      原因：`Development` 環境啟動時 `DevelopmentDataSeeder` 會連資料庫（`Program.cs`），而 `worktree-test.sh` 刻意把連線字串設為無效主機。本 change 未改這三個測試類別、`Program.cs` 與 seeder。同樣三個案例、同樣訊息已在 `password-reset-rate-limiting`（`openspec/changes/archive/2026-12-29-password-reset-rate-limiting/tasks.md` 4.2）於未改動的 master 重現。
    - 補跑這三個類別：同一個 worktree 專案、映像與 volume，連線字串改指向拋棄式 `postgres:16-alpine`（獨立的 internal network，用完即移除，未連開發資料庫），整批通過：

      ```text
      dotnet test tests/ProjectC.WebApi.Tests --no-restore --filter "FullyQualifiedName~MockServicesProductionGuardTests|FullyQualifiedName~AdminBootstrapOptionsFailFastTests|FullyQualifiedName~CaptchaAcceptAnyWarningTests" --logger "console;verbosity=normal"
        Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [3 s]
        Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [3 s]
        Passed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [3 s]
      Test Run Successful.
      Total tests: 35
           Passed: 35
      ```

      重現方式同 `openspec/changes/archive/2026-12-29-password-reset-rate-limiting/tasks.md` 4.2（網路與容器改名為 `rtgp-verify-net`、`rtgp-verify-db`）。
    - `openspec validate refresh-token-grace-period`（退出碼 0）：

      ```text
      Change 'refresh-token-grace-period' is valid
      ⚠ [WARNING] authentication/spec.md: ADDED "剛輪替的 Refresh Token 在寬限期內可以重新換發": Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
      ```

    - `bash scripts/check-doc-paths.sh`：`OK: 所有 docs 路徑引用都存在`
    - `has-pending-model-changes`（經 `worktree-test.sh`，退出碼 0）：`No changes have been made to the model since the last migration.`
    - `verify-k8s-manifests.sh`：未執行。migrator 的基底映像 `mcr.microsoft.com/dotnet/runtime-deps:10.0.16` 本機沒有、建置另需下載 `dotnet-ef`，且節點上的 `projectc/*:local` 映像是舊版。

- [x] 5.4 審查：`strict-reviewer` 與對抗式審查都沒有 blocking，記錄每輪模型與 verdict
  - 紀錄：
    - 第 1 輪 `strict-reviewer`（claude-opus-5-6，基底 `42adb88` 加未提交變更）：PASS，無 blocking。已依 warning 改正 `docs/api-conventions.md` 的換發次數敘述與 5.2 的取消測試紀錄；`verify-k8s-manifests.sh` 未執行仍待部署前補跑。
    - 第 1 輪對抗式審查（全新 general-purpose subagent，opus）：PASS，無 blocking。已依 warning 在部署手冊的回滾步驟補上「先設 0 再部署前一版」。
    - 第 2 輪 `strict-reviewer`（claude-opus-5-6，同基底，含部署手冊的回滾步驟）：PASS，無 blocking。摘要行：Infrastructure 相關類別 `Passed:    17`、Domain `Passed:    20`、Application 全專案 `Passed:   871`、Architecture `Passed:    15`、WebApi 相關類別 `Passed:    26`，皆 `Failed:     0`。
    - 第 2 輪對抗式審查（全新 general-purpose subagent，opus）：PASS，無 blocking。摘要行：Infrastructure 相關類別 `Passed:    23`、WebApi 相關類別 `Passed:    26`、Application 相關類別 `Passed:    79`、Domain `Passed:    20`，皆 `Failed:     0`。
    - 未處理的 warning：`verify-k8s-manifests.sh` 待部署到 K8s 前補跑；併發測試沒有「全面撤銷先提交」這個對手（與重設密碼同樣改寫接替者那一列）；三個測試檔新增的 using 未依既有順序排列。
