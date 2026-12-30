# Tasks

在 worktree 內執行。後端測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，前端為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。

## 1. 後端限流

- [x] 1.1 設定類別與啟動驗證（SRL-012、013，design 決策 3）
  - 測試：
    - 新增 `tests/ProjectC.Application.Tests/Common/SeatMapEditRateLimitingOptionsTests.cs`：預設值為 10／60；0 與負數驗證失敗（SRL-012、013）。
    - `Startup/RateLimitingOptionsFailFastTests.cs` 新增一組：`SeatMapEditRateLimiting` 的兩個值各為 0 與負數時，啟動丟出 `OptionsValidationException`（SRL-013）。
  - 預期 RED：先建立只有兩個屬性、沒有預設值與驗證的類別，讓測試能編譯。預設值測試得到 0 而不是 10；驗證測試得到通過而不是失敗；啟動測試沒有丟出例外。
  - 實作：補上預設值與 `[Range]`；註冊設定並加入 `EagerOptionsValidationExtensions`；`appsettings.json` 新增設定節；更新 `Startup/ServiceRegistrationSnapshot.baseline.txt`。
  - 紀錄（RED／GREEN／重構）：
    - RED（正式程式碼修改前，只有無預設值、無驗證的空類別）：預設值與 `[Range]` 尚未存在，啟動也沒有驗證。
    - `bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter SeatMapEditRateLimitingOptionsTests`
    ```text
    Failed ProjectC.Application.Tests.Common.SeatMapEditRateLimitingOptionsTests.Validate_WhenValueIsZeroOrNegative_Fails(permitLimit: 10, windowSeconds: -1)
      Expected isValid to be False, but found True.
    Failed ProjectC.Application.Tests.Common.SeatMapEditRateLimitingOptionsTests.Validate_WhenValueIsZeroOrNegative_Fails(permitLimit: -1, windowSeconds: 60)
      Expected isValid to be False, but found True.
    Failed ProjectC.Application.Tests.Common.SeatMapEditRateLimitingOptionsTests.Validate_WhenValueIsZeroOrNegative_Fails(permitLimit: 0, windowSeconds: 60)
      Expected isValid to be False, but found True.
    Failed ProjectC.Application.Tests.Common.SeatMapEditRateLimitingOptionsTests.Validate_WhenValueIsZeroOrNegative_Fails(permitLimit: 10, windowSeconds: 0)
      Expected isValid to be False, but found True.
    Failed ProjectC.Application.Tests.Common.SeatMapEditRateLimitingOptionsTests.Bind_WhenSectionMissing_UsesDefaults
      Expected options.PermitLimit to be 10, but found 0 (difference of -10).
    Failed!  - Failed:     5, Passed:     0, Skipped:     0, Total:     5, Duration: 50 ms - ProjectC.Application.Tests.dll (net10.0)
    ```
    - `bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapEditRateLimitingValues"`
    ```text
    Failed ProjectC.WebApi.Tests.Startup.RateLimitingOptionsFailFastTests.CreatingHost_WithNonPositiveSeatMapEditRateLimitingValues_ThrowsOptionsValidationException(permitLimit: 10, windowSeconds: -1)
      Expected a <System.Exception> to be thrown, but no exception was thrown.
    Failed ProjectC.WebApi.Tests.Startup.RateLimitingOptionsFailFastTests.CreatingHost_WithNonPositiveSeatMapEditRateLimitingValues_ThrowsOptionsValidationException(permitLimit: -1, windowSeconds: 60)
      Expected a <System.Exception> to be thrown, but no exception was thrown.
    Failed ProjectC.WebApi.Tests.Startup.RateLimitingOptionsFailFastTests.CreatingHost_WithNonPositiveSeatMapEditRateLimitingValues_ThrowsOptionsValidationException(permitLimit: 10, windowSeconds: 0)
      Expected a <System.Exception> to be thrown, but no exception was thrown.
    Failed ProjectC.WebApi.Tests.Startup.RateLimitingOptionsFailFastTests.CreatingHost_WithNonPositiveSeatMapEditRateLimitingValues_ThrowsOptionsValidationException(permitLimit: 0, windowSeconds: 60)
      Expected a <System.Exception> to be thrown, but no exception was thrown.
    Failed!  - Failed:     4, Passed:     0, Skipped:     0, Total:     4, Duration: 559 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - GREEN：`bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests --filter SeatMapEditRateLimitingOptionsTests`，以及 `bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapEditRateLimitingValues|FullyQualifiedName~ServiceRegistrationSnapshotTests"`
    ```text
    Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5, Duration: 25 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5, Duration: 406 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 重構：N/A。

- [x] 1.2 兩個修改端點套用 `edit-seat-map`（SRL-006～011，design 決策 1、2、3）
  - 測試：新增 `Admin/SeatMapEditRateLimitingTests.cs`，比照 `SeatMapRateLimitingTests`，以額度 2 次、時間窗 300 秒的 factory 啟動；每個測試使用各自的管理員帳號，避免互相消耗額度。
    - SRL-006：整張修改與設定排各一個案例，超過額度的請求使用目前版本並含實際變更，沒有限流時會成功。斷言 429、`ProblemDetails` 的 `status`／`title`／`traceId`、`Retry-After`；從資料庫讀回的座位、排與版本和第 2 次成功後相同，設定排的案例另確認沒有新增排的異動紀錄；JSON 語法錯誤的本文仍回 429。
    - SRL-007：對兩張座位圖各用一個端點，前兩次成功，第三次 429。
    - SRL-008：甲用完額度並確認下一次請求回 429，再由乙編輯同一張座位圖成功。
    - SRL-009：依序送出回 400（座位清單為空）與 409（版本不符）的請求，第三次有效請求回 429，座位圖不變。
    - SRL-010：同一會員 Id 先用沒有 `Admin` 角色的 Token 送 3 次得 403，未帶 Token 送 3 次得 401，再以 `Admin` Token 送 2 次皆成功。
    - SRL-011：用完編輯額度後，查詢清單、明細與建立座位圖皆成功。
  - 預期 RED：SRL-006、007、008（甲）、009 的第三次請求沒有回 429。SRL-010、011 在修改前就會通過，RED 標 N/A，用途是防止套用範圍或順序錯誤，另以下列 mutate 證明會失敗。
  - 實作：`RateLimitingServiceCollectionExtensions` 新增政策，兩個 action 加上 `[EnableRateLimiting]`；`TestHostConfiguration.cs` 將額度放寬為 1000，`deploy/docker-compose.real-backend.yml` 放寬為 100000，避免既有測試被限流。
  - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path src/ProjectC.WebApi/Controllers/SeatMapsController.cs -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests`，SRL-006～009 應失敗。
  - mutate（一次一項）：分區鍵改為固定字串 → SRL-008 失敗；`[EnableRateLimiting]` 移到類別層級 → SRL-011 的查詢失敗；兩個 action 改用 `create-seat-map` 政策 → SRL-006～009 至少一項失敗；`UseRateLimiter` 移到 `UseAuthentication` 之後、`UseAuthorization` 之前 → SRL-010 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證／mutate）：
    - RED（正式程式碼修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests`。兩個端點尚未限流，超過額度的請求回 204。
    ```text
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.EditSeatMaps_WhenTwoEndpointsOnDifferentSeatMaps_ShareOneQuota [1 s]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenAdminExceedsLimit_Returns429AndKeepsSeatMap [464 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsFailed_CountsThemAgainstLimit [418 ms]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.UpdateRows_WhenAdminExceedsLimit_Returns429AndKeepsSeatMapAndRowChanges [432 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds [370 ms]
      Error Message:
       Expected (ReplaceAsync(firstAdmin, seatMapId, version: 2, "1", "4")).StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     5, Passed:     2, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - SRL-010、SRL-011 在修改前通過，RED 為 N/A。第一次 RED 時 SRL-011 也失敗，原因是測試自己多寫了「第 3 次編輯回 429」的前置斷言；移除該斷言（額度 2 次的兩個請求已用完額度）後重跑，即為上列結果。
    - GREEN：同一命令。重構：N/A。
    ```text
    Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
    - 還原驗證（主 session 執行，退出碼 0；省略建置輸出與堆疊）：SRL-006～009 因端點沒有限流而失敗，還原後工作樹與執行前相同。
    ```text
    $ git stash push -u -- src/ProjectC.WebApi/Controllers/SeatMapsController.cs
    Saved working directory and index state WIP on feature/seat-map-edit-rate-limiting: a1d06c4 新增規格：編輯座位圖的兩個端點加上請求頻率限制
    $ git stash list
    stash@{0}: WIP on feature/seat-map-edit-rate-limiting: a1d06c4 新增規格：編輯座位圖的兩個端點加上請求頻率限制
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.EditSeatMaps_WhenTwoEndpointsOnDifferentSeatMaps_ShareOneQuota [1 s]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenAdminExceedsLimit_Returns429AndKeepsSeatMap [396 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsFailed_CountsThemAgainstLimit [379 ms]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.UpdateRows_WhenAdminExceedsLimit_Returns429AndKeepsSeatMapAndRowChanges [413 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds [355 ms]
      Error Message:
       Expected (ReplaceAsync(firstAdmin, seatMapId, version: 2, "1", "4")).StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     5, Passed:     2, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/seat-map-edit-rate-limiting
    Changes not staged for commit:
            modified:   deploy/docker-compose.real-backend.yml
            modified:   docs/api-conventions.md
            modified:   docs/todo/2026-12-24-buyer-ux-followup-todo.md
            modified:   openspec/changes/seat-map-edit-rate-limiting/tasks.md
            modified:   src/ProjectC.WebApi/Controllers/SeatMapsController.cs
            modified:   src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs
            modified:   src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs
            modified:   src/ProjectC.WebApi/appsettings.json
            modified:   tests/ProjectC.WebApi.Tests/Startup/RateLimitingOptionsFailFastTests.cs
            modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
            modified:   tests/ProjectC.WebApi.Tests/TestSupport/TestHostConfiguration.cs
            modified:   web/src/pages/admin/SeatMapEditPage.test.ts
            modified:   web/src/pages/admin/SeatMapEditPage.vue
    Untracked files:
            src/ProjectC.Application/Common/SeatMapEditRateLimitingOptions.cs
            tests/ProjectC.Application.Tests/Common/SeatMapEditRateLimitingOptionsTests.cs
            tests/ProjectC.WebApi.Tests/Admin/SeatMapEditRateLimitingTests.cs
            tests/ProjectC.WebApi.Tests/TestSupport/SeatMapEditRateLimitedWebApplicationFactory.cs
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (c5fb99b2f1f0fc7cb052cff2826d028f1c45f9ec)
    ```
    - mutate：皆以 `bash scripts/verify-test-evidence.sh mutate --file <檔> --from <原> --to <改> -- <測試命令>` 執行；多行取代內容由暫存檔讀入以保留 CRLF。建置警告與堆疊省略，mutate 2、3 的 `mutation:` 回顯是整段 Controller 原始碼，亦省略。
    - mutate 1：分區鍵改為固定字串 `"all-admins"`（整個類別），檔案 `src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs`
    ```text
    mutation: GetRequiredService<SeatMapEditRateLimitingOptions>();
                    var partitionKey = httpContext.User.GetMemberId().ToString(); -> GetRequiredService<SeatMapEditRateLimitingOptions>();
                    var partitionKey = "all-admins";
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenAdminExceedsLimit_Returns429AndKeepsSeatMap [403 ms]
      Error Message:
       Expected (ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsFailed_CountsThemAgainstLimit [354 ms]
      Error Message:
       Expected (ReplaceAsync(admin, seatMapId, version: 0)).StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.UpdateRows_WhenAdminExceedsLimit_Returns429AndKeepsSeatMapAndRowChanges [353 ms]
      Error Message:
       Expected (UpdateRowsAsync(admin, seatMapId, version: 0, seatId, "1")).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsWereUnauthorized_DoesNotConsumeLimit [559 ms]
      Error Message:
       Expected (ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.QueryAndCreateSeatMap_WhenEditLimitExhausted_StillSucceed [448 ms]
      Error Message:
       Expected (ReplaceAsync(admin, seatMapId, version: 0, "1", "2")).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds [365 ms]
      Error Message:
       Expected (ReplaceAsync(firstAdmin, seatMapId, version: 0, "1", "2")).StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     6, Passed:     1, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate 1 補充：整個類別執行時各測試共用同一額度，因此另外只跑 SRL-008（`--filter FullyQualifiedName~ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds`），檔案 `src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs`
    ```text
    mutation: GetRequiredService<SeatMapEditRateLimitingOptions>();
                    var partitionKey = httpContext.User.GetMemberId().ToString(); -> GetRequiredService<SeatMapEditRateLimitingOptions>();
                    var partitionKey = "all-admins";
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds [1 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.NoContent {value: 204}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate 2：`[EnableRateLimiting("edit-seat-map")]` 由兩個 action 移到類別層級，檔案 `src/ProjectC.WebApi/Controllers/SeatMapsController.cs`
    ```text
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.QueryAndCreateSeatMap_WhenEditLimitExhausted_StillSucceed [492 ms]
      Error Message:
       Expected (admin.GetAsync(SeatMapsPath)).StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     1, Passed:     6, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate 3：兩個 action 改用 `create-seat-map` 政策，檔案 `src/ProjectC.WebApi/Controllers/SeatMapsController.cs`
    ```text
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.EditSeatMaps_WhenTwoEndpointsOnDifferentSeatMaps_ShareOneQuota [1 s]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenAdminExceedsLimit_Returns429AndKeepsSeatMap [396 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsFailed_CountsThemAgainstLimit [378 ms]
      Error Message:
       Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.UpdateRows_WhenAdminExceedsLimit_Returns429AndKeepsSeatMapAndRowChanges [400 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenOtherAdminExhaustedLimit_StillSucceeds [366 ms]
      Error Message:
       Expected (ReplaceAsync(firstAdmin, seatMapId, version: 2, "1", "4")).StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.NoContent {value: 204}.
    Failed!  - Failed:     5, Passed:     2, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
    - mutate 4：`UseRateLimiter` 移到 `UseAuthorization` 之前，檔案 `src/ProjectC.WebApi/Program.cs`
    ```text
    mutation: app.UseAuthorization();
        app.UseRateLimiter(); -> app.UseRateLimiter();
        app.UseAuthorization();
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter SeatMapEditRateLimitingTests
      Failed ProjectC.WebApi.Tests.Admin.SeatMapEditRateLimitingTests.ReplaceSeats_WhenEarlierRequestsWereUnauthorized_DoesNotConsumeLimit [364 ms]
      Error Message:
       Expected (ReplaceAsync(member, seatMapId, version: 0, "1", "2")).StatusCode to be HttpStatusCode.Forbidden {value: 403}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     1, Passed:     6, Skipped:     0, Total:     7, Duration: 4 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

- [x] 1.3 既有座位圖編輯測試維持通過
  - 執行 `SeatMapAdminEndpointTests`、`SeatMapConcurrencyTests`、`RequestBodyLimitsKestrelTests`、`SeatMapRateLimitingTests`。
  - TDD：N/A，沒有新增行為，確認放寬設定生效且建立座位圖的限流不變。
  - 紀錄：
    - `bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~SeatMapAdminEndpointTests|FullyQualifiedName~SeatMapConcurrencyTests|FullyQualifiedName~RequestBodyLimitsKestrelTests|FullyQualifiedName~SeatMapRateLimitingTests"`
    ```text
    Passed!  - Failed:     0, Passed:    39, Skipped:     0, Total:    39, Duration: 34 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

## 2. 前端

- [x] 2.1 編輯頁顯示 429 訊息（AWU-SEATMAP-EDIT-025，design 決策 4）
  - 測試：`SeatMapEditPage.test.ts` 新增 `[AWU-SEATMAP-EDIT-025]`，未使用與使用中的座位圖各一個案例：第一次儲存回 429，斷言訊息為「請求過於頻繁，請稍後再試」、變更數不變、沒有「重新載入」、「儲存」可按；第二次儲存送出的內容與第一次相同，API 共呼叫 2 次，成功後顯示儲存成功且錯誤訊息消失。
  - 預期 RED：畫面沒有「請求過於頻繁，請稍後再試」。
  - 實作：`showSaveFailure` 新增 429 分支。
  - 既有 AWU-SEATMAP-EDIT-001～024 的行為不變，由既有測試驗證，須維持通過：001 在 `SeatMapManagementPage.test.ts`；002～013、015～024 在 `SeatMapEditPage.test.ts` 與 `web/src/utils/seatMapEdit.test.ts`；014 在 `web/browser-tests/narrowScreen.spec.ts`。
  - 紀錄（RED／GREEN／重構）：
    - RED（`SeatMapEditPage.vue` 修改前）：`bash scripts/worktree-test.sh web run test -- src/pages/admin/SeatMapEditPage.test.ts`。畫面顯示 `ApiError` 的預設訊息，沒有限流訊息。
    ```text
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-025] 超過限流（未使用的座位圖）顯示訊息並保留變更，可直接再次儲存
     FAIL  src/pages/admin/SeatMapEditPage.test.ts > SeatMapEditPage 編輯座位圖 > [AWU-SEATMAP-EDIT-025] 超過限流（使用中的座位圖）顯示訊息並保留變更，可直接再次儲存
    AssertionError: expected 'API 請求失敗（狀態碼 429）' to contain '請求過於頻繁，請稍後再試'
    Expected: "請求過於頻繁，請稍後再試"
    Received: "API 請求失敗（狀態碼 429）"
     Test Files  1 failed (1)
          Tests  2 failed | 54 passed (56)
    ```
    - GREEN：`bash scripts/worktree-test.sh web run test -- src/pages/admin/SeatMapEditPage.test.ts src/utils/seatMapEdit.test.ts src/pages/admin/SeatMapManagementPage.test.ts`。重構：N/A。
    ```text
     ✓ src/utils/seatMapEdit.test.ts (51 tests) 76ms
     ✓ src/pages/admin/SeatMapManagementPage.test.ts (4 tests) 323ms
     ✓ src/pages/admin/SeatMapEditPage.test.ts (56 tests) 13668ms
     Test Files  3 passed (3)
          Tests  111 passed (111)
    ```

## 3. 文件與收尾

- [x] 3.1 更新 `docs/api-conventions.md` 的限流清單，並勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的對應待辦
  - TDD：N/A，純文件。以 `bash scripts/check-doc-paths.sh` 確認路徑。
  - 紀錄：
    - `docs/api-conventions.md` 新增「座位圖編輯限流」一條，並勾選待辦。`bash scripts/check-doc-paths.sh`
    ```text
    OK: 所有 docs 路徑引用都存在
    ```

- [x] 3.2 hardener 最終檢查
  - 程式碼全部完成後套用一次 `hardener`，逐項寫明適用或不適用。
  - 紀錄：
    - hardener（2026-12-31，程式碼全部完成後套用一次，沒有修改程式碼）：
      - 參數驗證：適用於設定值，`[Range]` 加啟動驗證，見 1.1。請求本文驗證沒有改動。
      - Entity 存在性、狀態機：不適用，沒有改動 handler 與 Entity。
      - `CancellationToken`：不適用，沒有新增非同步方法；拒絕回應沿用既有 `OnRejected`，已傳遞 token。
      - 並發：不適用，計數由框架的 `FixedWindowRateLimiter` 處理，`QueueLimit = 0`，不排隊等待。
      - 例外邊界：分區鍵用 `GetMemberId()`，`sub` 缺漏時會丟例外；限流在授權之後執行，未登入與非 Admin 的請求到不了這裡（SRL-010），與 `place-order` 等既有政策一致。
      - 日誌：不適用，沒有新增日誌。

- [x] 3.3 全套驗證
  - 執行 `ProjectC.Application.Tests`、`ProjectC.WebApi.Tests`、`ProjectC.Architecture.Tests`、前端全套測試、lint、build、`npm --prefix web run test:browser`（在本機執行，容器內沒有瀏覽器）、`openspec validate seat-map-edit-rate-limiting`。
  - 紀錄：
    - worktree 內：
    ```text
    $ openspec validate seat-map-edit-rate-limiting
    Change 'seat-map-edit-rate-limiting' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 798 ms - ProjectC.Architecture.Tests.dll (net10.0)
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   882, Skipped:     0, Total:   882, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [42 ms]
      Error Message:
       Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [29 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [24 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
    Failed!  - Failed:     3, Passed:  1147, Skipped:     0, Total:  1150, Duration: 4 m 57 s - ProjectC.WebApi.Tests.dll (net10.0)
    $ bash scripts/worktree-test.sh web run lint
    exit=0
    $ bash scripts/worktree-test.sh web run build
    ✓ built in 2.17s
    exit=0
    $ bash scripts/worktree-test.sh web run test
     Test Files  75 passed (75)
          Tests  1991 passed (1991)
    ```
    - WebApi 的 3 個失敗：以 `Development` 環境啟動時會連開發資料庫的 `db` 主機，worktree 的測試容器不在該網路內，所以解析不到主機名稱，與本次修改無關。commit 後已在主目錄補跑通過，見下方。
    - `npm --prefix web run test:browser`：worktree 沒有 `node_modules`，commit 後已在主目錄執行，見下方。
    - 主目錄（切到 `e563109`；`test:browser` 在 `web/` 執行）：
    ```text
    $ npm run test:browser
      46 passed (15.0s)
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --logger "console;verbosity=normal" --filter "FullyQualifiedName~AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally|FullyQualifiedName~MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning|FullyQualifiedName~CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning"
      Passed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Testing") [504 ms]
      Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Production") [1 s]
      Passed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [740 ms]
      Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [1 s]
      Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [155 ms]
      Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Testing") [49 ms]
      Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Testing") [33 ms]
    Test Run Successful.
    Total tests: 7
         Passed: 7
     Total time: 2.0137 Seconds
    ```
    - Chrome 實際操作（`https://127.0.0.1:15173`，以假的 `fetch` 回應代替 API 與登入，沒有連到真正的後端限流）：把座位 A-1 的排改成 B 後儲存，第 1 次回 429、第 2 次回 204。從頁面讀出的結果：
    ```text
    第 1 次：{"error":"請求過於頻繁，請稍後再試","count":"未儲存的變更：1","reload":false,"saveDisabled":false,"row":"B"}
    第 2 次：{"toast":["已儲存座位圖"],"error":null,"statuses":[429,204],"sameBody":true,"count":"未儲存的變更：0"}
    ```
