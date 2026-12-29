每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。還原驗證用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。

## 1. 設定

- [x] 1.1 新增 `PasswordResetRateLimitingOptions`、註冊與啟動時驗證（PWRL-010、011）
  - 先建立只有兩個屬性、沒有預設值與驗證的空類別並註冊，讓測試可編譯；此時尚無目標行為。
  - 測試：新增 `Startup/PasswordResetRateLimitingOptionsStartupTests`，比照 `PosterImageOptionsStartupTests`。兩個設定鍵各以 `0`、`-1` 啟動，斷言失敗且訊息含類別名稱與設定鍵；未提供設定時斷言為 `(5, 300)`。主機不得套用 `TestHostConfiguration` 的放寬值。
  - 預期 RED：主機成功啟動沒有拋例外；預設值為 `(0, 0)`。
  - 實作：預設值、`[Range(1, int.MaxValue)]`、`ValidateDataAnnotations`、加入 `EagerOptionsValidationExtensions`。
  - 同步 `ServiceRegistrationSnapshot.baseline.txt`，確認差異只有新設定類別的註冊；`ServiceRegistrationSnapshotTests` 通過。
  - 紀錄（RED／GREEN／重構）：
  - RED（空類別已註冊，尚無預設值與驗證；正式行為修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingOptionsStartupTests"`。四個非正數案例主機成功啟動，預設值案例得到 `(0, 0)`。
    ```text
      Failed ProjectC.WebApi.Tests.Startup.PasswordResetRateLimitingOptionsStartupTests.CreatingHost_WithNonPositivePasswordResetRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "-1") [547 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.PasswordResetRateLimitingOptionsStartupTests.CreatingHost_WithNonPositivePasswordResetRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "0") [84 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.PasswordResetRateLimitingOptionsStartupTests.CreatingHost_WithNonPositivePasswordResetRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "0") [71 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.PasswordResetRateLimitingOptionsStartupTests.CreatingHost_WithNonPositivePasswordResetRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "-1") [47 ms]
      Error Message:
       Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed ProjectC.WebApi.Tests.Startup.PasswordResetRateLimitingOptionsStartupTests.CreatingHost_WithoutPasswordResetRateLimitSettings_UsesDefaults [52 ms]
      Error Message:
       Expected (options.PermitLimit, options.WindowSeconds) to be equal to {
        Item1 = 5,
        Item2 = 300
    }, but found {
        Item1 = 0,
        Item2 = 0
    }.
    Failed!  - Failed:     5, Passed:     0, Skipped:     0, Total:     5, Duration: 811 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - 快照差異確認（實作後、更新基準檔前）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingOptionsStartupTests|ServiceRegistrationSnapshotTests"`，多出的項目只有新類別的四筆註冊。
    ```text
      Failed ProjectC.WebApi.Tests.Startup.ServiceRegistrationSnapshotTests.ServiceRegistrations_MatchCommittedBaseline [543 ms]
      Error Message:
       Expected (missing.Count + unexpected.Count) to be 0 because DI 圖與基準檔不一致。缺少的項目：；多出的項目：Singleton | Microsoft.Extensions.Options.IConfigureOptions`1[ProjectC.Application.Common.PasswordResetRateLimitingOptions] | instance || Singleton | Microsoft.Extensions.Options.IOptionsChangeTokenSource`1[ProjectC.Application.Common.PasswordResetRateLimitingOptions] | instance || Singleton | Microsoft.Extensions.Options.IValidateOptions`1[ProjectC.Application.Common.PasswordResetRateLimitingOptions] | instance || Singleton | ProjectC.Application.Common.PasswordResetRateLimitingOptions | factory, but found 4 (difference of 4).
    Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 552 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - GREEN（基準檔加入上述四行後）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingOptionsStartupTests|ServiceRegistrationSnapshotTests"`
    ```text
    Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 468 ms - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - 重構：N/A。

## 2. 端點限流

- [x] 2.1 申請重設密碼套用 `password-reset-request` 政策（PWRL-001～009、012）
  - 測試：新增 `Auth/PasswordResetRateLimitingTests`，使用 `ClientIpRateLimitedWebApplicationFactory`（加入此政策的小額度，額度與時間窗都與登入不同，誤讀登入設定時測試會失敗），每個測試用不同來源 IP。
    - PWRL-001、002：以已註冊會員送出恰好等於額度的次數，斷言皆為 `200`、本文為既有的成功訊息，且該會員的 Token 筆數等於送出次數；下一次為 `429` 且筆數不變。
    - PWRL-003、004：超額後以已註冊與未註冊的 Email 各送一次，比對去除 `traceId` 的本文，並斷言 `Content-Type`、`status`、`title`、`traceId`、`Retry-After`。`Retry-After` 須能區分此政策與登入的時間窗；實際值先在 GREEN 時確認，再決定斷言相等或範圍。
    - PWRL-005：等於額度次數的含空字元申請皆為 `400`，下一次合法申請為 `429`。
    - PWRL-006、007：在 `ClientIpRateLimitingTests` 的兩個 Theory 加入 `password-reset-request` 案例。`SendAsync` 目前只分登入與驗證碼，須新增以格式正確的 Email 送 `POST /api/auth/password-reset/request` 的分支；`ExhaustQuotaAsync` 目前固定用登入的額度，須改為依端點取額度。此案例在耗用額度時與用戶端 B 都斷言回 `200`，不只斷言「不是 `429`」。
    - PWRL-008：兩個方向各一個案例，切換端點前先斷言前一個端點已回 `429`，後送出的申請重設密碼斷言 `200`、登入斷言密碼錯誤的 `401`。
    - PWRL-012：先斷言申請重設密碼已回 `429`，再對三個端點各送一次，斷言各自為該端點的預期狀態碼（無效 Token 的失敗、註冊成功），避免路徑打錯而得到 `404` 仍通過。
    - PWRL-009：依 `design.md` 決策 4 以輪詢等待恢復。
  - 預期 RED：PWRL-002～007、009 收到 `200`（或 `400`）而非 `429`。PWRL-008、012 因前置的 `429` 斷言失敗而為 RED，但這不能證明計數獨立；PWRL-001 修改前即通過。三者都須以 `mutate` 證明會失敗：PWRL-001 將政策的 `PermitLimit` 改為設定值減 1；PWRL-008 將端點改用 `login` 政策；PWRL-012 將屬性移到 `AuthController` 類別層級。
  - 實作：新增政策與分區函式，端點加上 `[EnableRateLimiting]`；`TestHostConfiguration` 放寬此額度。
  - GREEN：上述測試，加上既有 `PasswordResetRequestValidationTests`（AER-NUL-004、005）、`LoginRateLimitingTests`、`AuthControllerTests`。
  - 紀錄（RED／GREEN／重構）：
  - RED（端點尚未套用限流，正式程式碼修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests|ClientIpRateLimitingTests"`。通過的 6 個為 PWRL-001、PWRL-008「登入用完後申請重設密碼」方向，以及既有 login／captcha 的 4 個案例。PWRL-008 該方向的前置 `429` 是登入限流，修改前即成立，因此與 PWRL-001 一樣在修改前通過，其有效性由下方 mutate 證明。
    ```text
      Failed ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_FromUntrustedSourceWithForgedForwardedFor_SharesOnePartition(endpoint: "password-reset-request") [915 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [915 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [17 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited [15 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [109 ms]
      Error Message:
       Expected responses.Select(response => response.StatusCode)[1] to equal HttpStatusCode.TooManyRequests {value: 429} by value, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [206 ms]
      Error Message:
       Expected registered.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_ThroughTrustedProxy_CountsEachClientIpSeparately(endpoint: "password-reset-request") [17 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [196 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429 [27 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
    Failed!  - Failed:     9, Passed:     6, Skipped:     0, Total:    15, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - GREEN：`bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests|ClientIpRateLimitingTests|PasswordResetRequestValidationTests|LoginRateLimitingTests|AuthControllerTests|PasswordResetRateLimitingOptionsStartupTests|ServiceRegistrationSnapshotTests"`。PWRL-004 的 `Retry-After` 實測等於 1200 秒（此政策的測試時間窗；登入為 600），斷言採相等。
    ```text
    Passed!  - Failed:     0, Passed:    46, Skipped:     0, Total:    46, Duration: 19 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```
  - 重構：N/A（分區函式比照既有各政策的寫法，不另抽共用）。
  - 還原驗證（`restore`，移開 `AuthController.cs` 的變更）與 `mutate` 紀錄：
  - restore：`bash scripts/verify-test-evidence.sh restore --path src/ProjectC.WebApi/Controllers/AuthController.cs -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests|ClientIpRateLimitingTests"`，退出碼 0。完整輸出：
    ```text
    $ git stash push -u -- src/ProjectC.WebApi/Controllers/AuthController.cs
    Saved working directory and index state WIP on feature/password-reset-rate-limiting: 5889561 規格：申請重設密碼限流（password-reset-rate-limiting）
    $ git stash list
    stash@{0}: WIP on feature/password-reset-rate-limiting: 5889561 規格：申請重設密碼限流（password-reset-rate-limiting）
    $ bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter PasswordResetRateLimitingTests|ClientIpRateLimitingTests
    time="2026-12-29T11:33:04+08:00" level=warning msg="a network with name projectc_default exists but was not created for project \"projectc-wt-password-reset-rate-limiting\".\nSet `external: true` to use an existing network"
     Container projectc-wt-password-reset-rate-limiting-api-run-61958bf2402c Creating
     Container projectc-wt-password-reset-rate-limiting-api-run-61958bf2402c Created
      Determining projects to restore...
      All projects are up-to-date for restore.
      ProjectC.Domain -> /src/src/ProjectC.Domain/bin/Debug/net10.0/ProjectC.Domain.dll
      ProjectC.Application -> /src/src/ProjectC.Application/bin/Debug/net10.0/ProjectC.Application.dll
      ProjectC.Infrastructure -> /src/src/ProjectC.Infrastructure/bin/Debug/net10.0/ProjectC.Infrastructure.dll
      ProjectC.WebApi -> /src/src/ProjectC.WebApi/bin/Debug/net10.0/ProjectC.WebApi.dll
      ProjectC.WebApi.Tests -> /src/tests/ProjectC.WebApi.Tests/bin/Debug/net10.0/ProjectC.WebApi.Tests.dll
    Test run for /src/tests/ProjectC.WebApi.Tests/bin/Debug/net10.0/ProjectC.WebApi.Tests.dll (.NETCoreApp,Version=v10.0)
    A total of 1 test files matched the specified pattern.
    [xUnit.net 00:00:06.63]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [FAIL]
    [xUnit.net 00:00:06.64]     ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_FromUntrustedSourceWithForgedForwardedFor_SharesOnePartition(endpoint: "password-reset-request") [FAIL]
    [xUnit.net 00:00:06.65]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [FAIL]
    [xUnit.net 00:00:06.67]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited [FAIL]
      Failed ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_FromUntrustedSourceWithForgedForwardedFor_SharesOnePartition(endpoint: "password-reset-request") [860 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_FromUntrustedSourceWithForgedForwardedFor_SharesOnePartition(String endpoint) in /src/tests/ProjectC.WebApi.Tests/Auth/ClientIpRateLimitingTests.cs:line 105
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [860 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 153
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [17 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 91
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited [15 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 122
    --- End of stack trace from previous location ---
    [xUnit.net 00:00:07.75]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [FAIL]
    [xUnit.net 00:00:07.95]     ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_ThroughTrustedProxy_CountsEachClientIpSeparately(endpoint: "password-reset-request") [FAIL]
    [xUnit.net 00:00:07.95]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [FAIL]
    [xUnit.net 00:00:08.17]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [FAIL]
    [xUnit.net 00:00:08.19]     ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429 [FAIL]
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [134 ms]
      Error Message:
       Expected responses.Select(response => response.StatusCode)[1] to equal HttpStatusCode.TooManyRequests {value: 429} by value, but found HttpStatusCode.OK {value: 200}.

    With configuration:
    - Prefer the declared type of the members
    - Compare enums by value
    - Compare tuples by their properties
    - Compare anonymous types by their properties
    - Compare records by their members
    - Include non-browsable members
    - Include all non-private properties
    - Include all non-private fields
    - Match (JSON) member by name (or throw)
    - Be strict about the order of items in byte arrays
    - Without automatic conversion

      Stack Trace:
         at FluentAssertions.Collections.GenericCollectionAssertions`3.BeEquivalentTo[TExpectation](IEnumerable`1 expectation, Func`2 config, String because, Object[] becauseArgs)
       at FluentAssertions.Collections.GenericCollectionAssertions`3.BeEquivalentTo[TExpectation](IEnumerable`1 expectation, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 181
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_ThroughTrustedProxy_CountsEachClientIpSeparately(endpoint: "password-reset-request") [17 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.ClientIpRateLimitingTests.Request_ThroughTrustedProxy_CountsEachClientIpSeparately(String endpoint) in /src/tests/ProjectC.WebApi.Tests/Auth/ClientIpRateLimitingTests.cs:line 89
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [199 ms]
      Error Message:
       Expected registered.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 78
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [214 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 64
    --- End of stack trace from previous location ---
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429 [24 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Stack Trace:
         at FluentAssertions.Primitives.EnumAssertions`2.Be(TEnum expected, String because, Object[] becauseArgs)
       at ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429() in /src/tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs:line 113
    --- End of stack trace from previous location ---

    Failed!  - Failed:     9, Passed:     6, Skipped:     0, Total:    15, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)

    結果：測試如預期失敗
    $ git stash pop
    On branch feature/password-reset-rate-limiting
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   src/ProjectC.WebApi/Controllers/AuthController.cs
    	modified:   src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs
    	modified:   src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs
    	modified:   tests/ProjectC.WebApi.Tests/Auth/ClientIpRateLimitingTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/ClientIpRateLimitedWebApplicationFactory.cs
    	modified:   tests/ProjectC.WebApi.Tests/TestSupport/TestHostConfiguration.cs

    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	src/ProjectC.Application/Common/PasswordResetRateLimitingOptions.cs
    	tests/ProjectC.WebApi.Tests/Auth/PasswordResetRateLimitingTests.cs
    	tests/ProjectC.WebApi.Tests/Startup/PasswordResetRateLimitingOptionsStartupTests.cs

    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (451a675ba1a201c9a7e4e430bf86beae668d28ef)
    ```
  - mutate PWRL-001（`PermitLimit` 改為設定值減 1）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs --from <下方 mutation 行箭頭左側> --to <右側> -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests"`。PWRL-001 失敗；PWRL-009 的額度為 1，減 1 後為無效值而回 500，屬同一改動的結果
    ```text
    mutation: httpContext.RequestServices.GetRequiredService<PasswordResetRateLimitingOptions>(); -> httpContext.RequestServices.GetRequiredService<PasswordResetRateLimitingOptions>(); options = new PasswordResetRateLimitingOptions { PermitLimit = options.PermitLimit - 1, WindowSeconds = options.WindowSeconds };
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [687 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [74 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited [24 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_UpToThePermitLimit_SucceedsAndIssuesOneTokenEach [405 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [144 ms]
      Error Message:
       Expected responses.Select(response => response.StatusCode)[0] to equal HttpStatusCode.OK {value: 200} by value, but found HttpStatusCode.InternalServerError {value: 500}.
    Expected responses.Select(response => response.StatusCode)[1] to equal HttpStatusCode.TooManyRequests {value: 429} by value, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [204 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [183 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429 [16 ms]
      Error Message:
       Expected invalid.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     8, Passed:     1, Skipped:     0, Total:     9, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
  - mutate PWRL-008（端點改用 `login` 政策）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/AuthController.cs --from <下方 mutation 行箭頭左側> --to <右側> -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests"`。兩個方向都失敗，其中「登入用完後申請重設密碼」是在獨立性斷言失敗
    ```text
    mutation: [EnableRateLimiting("password-reset-request")] -> [EnableRateLimiting("login")]
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [774 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [23 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.Login_AfterPasswordResetQuotaIsExhausted_IsNotRateLimited [20 ms]
      Error Message:
       Expected exhausted.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterLoginQuotaIsExhausted_IsNotRateLimited [567 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [141 ms]
      Error Message:
       Expected responses.Select(response => response.StatusCode)[1] to equal HttpStatusCode.TooManyRequests {value: 429} by value, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [195 ms]
      Error Message:
       Expected registered.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [195 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterRejectedByValidationUpToTheLimit_Returns429 [22 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
    Failed!  - Failed:     8, Passed:     1, Skipped:     0, Total:     9, Duration: 2 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
  - mutate PWRL-012（屬性加在 `AuthController` 類別層級）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/AuthController.cs --from <下方 mutation 行箭頭左側> --to <右側> -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests"`。action 上的同名屬性保留，端點取得的政策與「移到類別層級」相同
    ```text
    mutation: [Route("api/auth")] -> [Route("api/auth")] [EnableRateLimiting("password-reset-request")]
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.OtherAnonymousAuthEndpoints_AfterPasswordResetQuotaIsExhausted_AreNotRateLimited [743 ms]
      Error Message:
       Expected confirm.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_UpToThePermitLimit_SucceedsAndIssuesOneTokenEach [332 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsSameBodyForRegisteredAndUnknownEmail [186 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_OverThePermitLimit_Returns429WithoutIssuingToken [181 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     4, Passed:     5, Skipped:     0, Total:     9, Duration: 12 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
  - mutate 時間窗（新政策的 `WindowSeconds` 改讀登入設定）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs --from <下方 mutation 行箭頭左側> --to <右側> -- bash scripts/worktree-test.sh api test tests/ProjectC.WebApi.Tests --filter "PasswordResetRateLimitingTests"`。PWRL-004 與 PWRL-009 失敗
    ```text
    mutation: httpContext.RequestServices.GetRequiredService<PasswordResetRateLimitingOptions>(); -> httpContext.RequestServices.GetRequiredService<PasswordResetRateLimitingOptions>(); options = new PasswordResetRateLimitingOptions { PermitLimit = options.PermitLimit, WindowSeconds = httpContext.RequestServices.GetRequiredService<LoginRateLimitingOptions>().WindowSeconds };
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_WhenRateLimited_ReturnsProblemDetailsWithRetryAfter [48 ms]
      Error Message:
       Expected 20m, but found 10m.
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRateLimitingTests.RequestPasswordReset_AfterTheWindowEnds_IsAllowedAgain [30 s]
      Error Message:
       Expected status to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.TooManyRequests {value: 429}.
    Failed!  - Failed:     2, Passed:     7, Skipped:     0, Total:     9, Duration: 32 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
  - mutate 後 `sha256sum -c` 兩個正式檔案皆 `OK`，`git stash list` 無輸出。

## 3. 文件

- [x] 3.1 更新文件。TDD：N/A（純文件）；以 `bash scripts/check-doc-paths.sh` 通過驗證
  - `docs/api-conventions.md`：新增此政策的條目，並將其加入 IP 分區鍵的共用清單。
  - `docs/todo/2026-11-02-deployment-prerequisites.md` 限流段：外層代理未還原位址時全站共用此額度，任何人用完額度就能讓其他人都無法申請重設密碼。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md`：勾選「申請重設密碼沒有限流」。
  - 紀錄：`bash scripts/check-doc-paths.sh`
    ```text
    OK: 所有 docs 路徑引用都存在
    ```

## 4. 最終檢查

- [x] 4.1 hardener 最終檢查：對本次變更逐項核對檢查清單，記錄結果；發現缺漏時先補 RED 測試
  - 紀錄：本次變更只有設定類別、限流政策註冊、啟動時解析與端點屬性，沒有新增或修改 Application／Repository／Domain 方法。結果：沒有缺漏，未新增程式碼。
    - 套用前必答：輸入驗證位置不變（`RequestPasswordResetHandler` 呼叫 `RequestPasswordResetRequestValidator`）；端點維持匿名，限流在 `UseRateLimiter` middleware 執行；沒有新增查詢，無 N+1；不需要悲觀鎖（沒有新增寫入路徑）。
    - 參數／設定驗證：兩個設定值 `[Range(1, int.MaxValue)]` 加啟動時解析（PWRL-010、011）。
    - Entity 存在性、狀態機：N/A（Handler 未改）。
    - `CancellationToken`：沒有新增 async 方法；超額回應沿用既有 `OnRejected` 的傳遞。
    - 並發：計數由 framework 的 `FixedWindowRateLimiter` 處理，`QueueLimit = 0`；沒有新增需釋放的資源。
    - 日誌遮蔽：沒有新增日誌。
    - 例外邊界：沒有新增 try／catch 或副作用。分區鍵取不到時沿用 `LoginRateLimiterPartitioning` 的共用分區。
- [x] 4.2 全套測試與靜態檢查：`tests/` 下所有後端測試專案全數通過（AER-NUL-001、002、003、006 行為不變，由其中的既有測試涵蓋）；`openspec validate password-reset-rate-limiting` 與 `bash scripts/check-doc-paths.sh` 通過；貼上各專案摘要行
  - 紀錄：命令皆為 `bash scripts/worktree-test.sh api test tests/<專案>`，各專案摘要行：

    ```text
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 778 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   256, Skipped:     0, Total:   256, Duration: 143 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   842, Skipped:     0, Total:   842, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   515, Skipped:     0, Total:   515, Duration: 1 m 28 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 9 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    [xUnit.net 00:00:54.75]     ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [FAIL]
    [xUnit.net 00:02:42.25]     ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [FAIL]
    [xUnit.net 00:03:25.44]     ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [FAIL]
    Failed!  - Failed:     3, Passed:  1127, Skipped:     0, Total:  1130, Duration: 6 m 9 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    WebApi 3 個失敗的訊息原文：

    ```text
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [29 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
    ---- System.Net.Sockets.SocketException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [37 ms]
      Error Message:
       Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
     ---> System.Net.Sockets.SocketException (00000005, 0xFFFDFFFF): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [28 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
    ---- System.Net.Sockets.SocketException : Name or service not known
    ```

    原因：`Development` 環境啟動時會連資料庫，而 `worktree-test.sh` 刻意把連線字串設為無效主機。未改動的 master（`8212691`）另開 worktree 跑同三個類別的結果：

    ```text
      Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [567 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
    ---- System.Net.Sockets.SocketException : Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [61 ms]
      Error Message:
       Did not expect any exception, but found Npgsql.NpgsqlException (0x80004005): Name or service not known
     ---> System.Net.Sockets.SocketException (00000005, 0xFFFDFFFF): Name or service not known
      Failed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [33 ms]
      Error Message:
       Npgsql.NpgsqlException : Name or service not known
    ---- System.Net.Sockets.SocketException : Name or service not known
    Failed!  - Failed:     3, Passed:    32, Skipped:     0, Total:    35, Duration: 13 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    在本 worktree 以相同映像與 volume 補跑這三個類別，連線字串改指向拋棄式 `postgres:16-alpine`（獨立的 internal network，用完即移除，未連開發資料庫），3 個案例與整批都通過：

    ```text
    dotnet test tests/ProjectC.WebApi.Tests --no-restore --filter "FullyQualifiedName~MockServicesProductionGuardTests|FullyQualifiedName~AdminBootstrapOptionsFailFastTests|FullyQualifiedName~CaptchaAcceptAnyWarningTests" --logger "console;verbosity=normal"
      Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [3 s]
      Passed ProjectC.WebApi.Tests.Startup.AdminBootstrapOptionsFailFastTests.CreatingHost_WithNeitherSettingConfigured_StartsNormally(environmentName: "Development") [3 s]
      Passed ProjectC.WebApi.Tests.Startup.MockServicesProductionGuardTests.StartingHost_InNonProductionWithMocks_StartsWithoutWarning(environmentName: "Development") [2 s]
    Test Run Successful.
    Total tests: 35
         Passed: 35
    ```

    重現方式：`docker network create --internal prt-verify-net`；`docker run -d --rm --name prt-verify-db --network prt-verify-net -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=verify -e POSTGRES_DB=verify --tmpfs /var/lib/postgresql/data postgres:16-alpine`；再以 `worktree-test.sh` 相同的 `docker compose run` 參數執行上面的命令，另加一個把 `default` 網路改成 `prt-verify-net`（external）的 override 檔，連線字串用 `Host=prt-verify-db;Database=verify;Username=verify`。

    `openspec validate`：`Change 'password-reset-rate-limiting' is valid`；`check-doc-paths.sh`：`OK: 所有 docs 路徑引用都存在`。
- [x] 4.3 審查：`strict-reviewer` 與對抗式審查都沒有 blocking，記錄每輪模型與 verdict
  - 紀錄：
    - 第 1 輪 `strict-reviewer`（sonnet，審查未 commit 的變更，基底 `5889561`）：FAIL。程式碼與測試無缺陷；2 項 blocking 都在 4.2 的紀錄：缺失敗訊息原文、3 個 `Development` 案例沒有通過結果。已補原文，並以拋棄式資料庫補跑通過，未改程式碼。
    - 第 2 輪 `strict-reviewer`（sonnet，自第 1 輪後只有 `tasks.md` 改過）：PASS，無 blocking。`Passed!  - Failed:     0, Passed:    21, Skipped:     0, Total:    21, Duration: 18 s - ProjectC.WebApi.Tests.dll (net10.0)`
    - 第 2 輪對抗式審查（全新 general-purpose subagent，opus）：PASS，無 blocking。`Passed!  - Failed:     0, Passed:    40, Skipped:     0, Total:    40, Duration: 22 s - ProjectC.WebApi.Tests.dll (net10.0)`
    - 未處理的 warning：主 spec `authentication` 的「申請密碼重設」沒有寫「未被限流拒絕」的條件；`Retry-After` 回的是整個時間窗而不是剩餘秒數（共用 `OnRejected` 的既有行為）；`README.md` 的限流說明本來就未列全部政策。
