每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。改動後端檔案後 `dotnet watch` 可能因 hot reload 損壞而回 500，HTTP 測試以 `WebApplicationFactory` 執行，不依賴執行中的 `api`。

## 1. 空字元驗證

- [x] 1.1 共用規則與寫入類、登入的 Validator（AER-NUL-001～003、006）
  - 測試：`ProjectC.Application.Tests` 對表列每個欄位各一個案例（Theory，含開頭、中間、結尾），斷言錯誤的欄位名稱只有該欄位；`Description` 含換行與 tab 通過；`RowLabel`、`Description`、`PosterUrl` 為 null 通過。登入另斷言 `ICaptchaService` 沒有被呼叫。
  - 預期 RED：驗證結果為通過，或登入時驗證碼服務被呼叫。AER-NUL-006 修改前即通過，以 `mutate`（規則改為拒絕所有控制字元）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（正式程式碼修改前）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter NullCharacterValidationTests`。共用規則尚未建立、Validator 未改；失敗原因是目標行為不符（驗證通過、驗證碼服務被呼叫），不是編譯或環境錯誤。下列省略堆疊與建置警告。

    ```
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "ApplyForOrganizer.Name", position: "start") [66 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Login.Email", position: "end") [14 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateTicketType.ZoneCode", position: "start") [13 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.ZoneCode", position: "middle") [15 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.DisplayName", position: "end") [5 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.ZoneCode", position: "end") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.Email", position: "start") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.Email", position: "end") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateVenue.Name", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.PosterUrl", position: "middle") [20 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"PosterUrl"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "ApplyForOrganizer.Name", position: "end") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Title", position: "end") [8 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Title"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.RowLabel", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].RowLabel"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateVenue.Name", position: "end") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Title", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Title"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "UpdateMyProfile.DisplayName", position: "end") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateTicketType.ZoneCode", position: "middle") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Description", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Description"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "ApplyForOrganizer.Name", position: "middle") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Description", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Description"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.PosterUrl", position: "end") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"PosterUrl"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.SeatNumber", position: "end") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].SeatNumber"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Login.Email", position: "start") [4 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Title", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Title"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateVenue.Name", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Name"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.RowLabel", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].RowLabel"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.Email", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "UpdateMyProfile.DisplayName", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Login.Email", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Email"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.RowLabel", position: "end") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].RowLabel"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "UpdateMyProfile.DisplayName", position: "middle") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.DisplayName", position: "start") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.Description", position: "end") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Description"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateEvent.PosterUrl", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"PosterUrl"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateTicketType.ZoneCode", position: "end") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.ZoneCode", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].ZoneCode"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.SeatNumber", position: "middle") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].SeatNumber"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "Register.DisplayName", position: "middle") [3 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"DisplayName"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(field: "CreateSeatMap.SeatNumber", position: "start") [2 ms]
      Error Message:
       Expected result.Errors.Select(error => error.PropertyName).Distinct() to be equal to {"Seats[1].SeatNumber"}, but found empty collection.
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Login_WhenEmailContainsNullCharacter_DoesNotCallCaptchaService [219 ms]
      Error Message:
       Expected captchaService.VerifyCallCount to be 0, but found 1 (difference of 1).
    Failed!  - Failed:    40, Passed:     2, Skipped:     0, Total:    42, Duration: 485 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN：同一命令（新增 `Common/Validation/TextValidationRules.cs` 並套用到 8 個 Validator 後）。

    ```
    Passed!  - Failed:     0, Passed:    42, Skipped:     0, Total:    42, Duration: 284 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證（AER-NUL-006）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Common/Validation/TextValidationRules.cs --from "!value.Contains('\0')" --to "!value.Any(char.IsControl)" -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter NullCharacterValidationTests`，結束碼 0。

    ```
    mutation: !value.Contains('\0') -> !value.Any(char.IsControl)
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter NullCharacterValidationTests
      Failed ProjectC.Application.Tests.Common.NullCharacterValidationTests.Validate_WhenDescriptionContainsNewLineAndTab_IsValid [21 ms]
      Error Message:
       Expected result.IsValid to be True, but found False.
    Failed!  - Failed:     1, Passed:    41, Skipped:     0, Total:    42, Duration: 257 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.2 申請重設密碼的驗證與 Controller（AER-NUL-004、005）
  - 測試：Handler 測試斷言失敗結果且沒有新增重設 Token；HTTP 測試斷言含空字元回 `400`、`title` 為 `Validation`、`errors` 含 `email` 且沒有新增重設 Token；已註冊、未註冊、非 Email 格式三者的狀態碼與本文相同。
  - 預期 RED：Handler 回成功；HTTP 回 `500`。AER-NUL-005 修改前即通過，以 `mutate`（在 Validator 加上 Email 格式檢查）證明會失敗。
  - 建構子增加參數後，同步更新既有的 `RequestPasswordResetHandlerTests` 與 `ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt`（確認差異只有新 Validator）。還原整個 Handler 會因建構子不同而編譯失敗，不算有效證據，還原驗證改用 `mutate` 只拿掉驗證呼叫。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（HTTP，正式程式碼完全未改）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PasswordResetRequestValidationTests`。AER-NUL-005 修改前即通過。下列省略堆疊、建置警告與應用程式記錄。

    ```
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRequestValidationTests.RequestPasswordReset_WhenEmailContainsNullCharacter_Returns400WithoutIssuingToken [98 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
    Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    RED（Handler）：Handler 測試需要新建構子參數，先只加入空的 `RequestPasswordResetRequestValidator`（無任何規則）與建構子注入（未呼叫）讓測試可編譯，此時執行 `docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter RequestPasswordResetHandlerTests`：

    ```
      Failed ProjectC.Application.Tests.Authentication.PasswordReset.RequestPasswordResetHandlerTests.HandleAsync_WhenEmailContainsNullCharacter_FailsWithoutIssuingToken [37 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 207 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN：Handler 測試同一命令；HTTP 為 `docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "PasswordResetRequestValidationTests|ServiceRegistrationSnapshot|AuthControllerTests"`。快照基準檔只多新 Validator 的兩行（介面與自身註冊；第一次執行 GREEN 時快照測試先失敗並指出這兩項，更新後通過）。

    ```
    Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 212 ms - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    21, Skipped:     0, Total:    21, Duration: 11 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證（只拿掉驗證呼叫）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Authentication/PasswordReset/RequestPasswordResetHandler.cs --from "await _validator.ValidateAsync(request, cancellationToken)" --to "new FluentValidation.Results.ValidationResult()" -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter RequestPasswordResetHandlerTests`，結束碼 0。

    ```
    mutation: await _validator.ValidateAsync(request, cancellationToken) -> new FluentValidation.Results.ValidationResult()
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter RequestPasswordResetHandlerTests
      Failed ProjectC.Application.Tests.Authentication.PasswordReset.RequestPasswordResetHandlerTests.HandleAsync_WhenEmailContainsNullCharacter_FailsWithoutIssuingToken [40 ms]
      Error Message:
       Expected result.IsSuccess to be False, but found True.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 206 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證（AER-NUL-005）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Authentication/PasswordReset/RequestPasswordResetRequestValidator.cs --from "RuleFor(x => x.Email).MustNotContainNullCharacter();" --to "RuleFor(x => x.Email).MustNotContainNullCharacter().EmailAddress();" -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PasswordResetRequestValidationTests`，結束碼 0。

    ```
    mutation: RuleFor(x => x.Email).MustNotContainNullCharacter(); -> RuleFor(x => x.Email).MustNotContainNullCharacter().EmailAddress();
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PasswordResetRequestValidationTests
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRequestValidationTests.RequestPasswordReset_ForRegisteredUnknownAndMalformedEmail_ReturnsIdenticalResponse [1 s]
      Error Message:
       Expected field responses[2].Item1 to equal HttpStatusCode.OK {value: 200} by value, but found HttpStatusCode.BadRequest {value: 400}.
    **WARNING** failure message 'Expected field responses[2].Item2 to be a match with the expectation, but it differs at index 2:
         ↓ (actual)
      "{"title":"Validation","status":400,"detail":"'Email' is not a valid email addres…"
      "{"message":"如果該 Email 已註冊，密碼重設說明已經產生。"}"
         ↑ (expected)' could not be formatted with string.Format
       at System.Text.ValueStringBuilder.AppendFormatHelper(IFormatProvider provider, String format, ReadOnlySpan`1 args)
       at System.String.FormatHelper(IFormatProvider provider, String format, ReadOnlySpan`1 args)
       at FluentAssertions.Execution.FailureMessageFormatter.FormatArgumentPlaceholders(String failureMessage, Object[] failureArgs)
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
    - Be strict about the order of collections when IsNullOrEmpty(s.Path)
    - Without automatic conversion
    Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```

    還原驗證（Controller 忽略 Handler 結果；strict-reviewer 建議後補做）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/AuthController.cs --from 'return result.ToActionResult(_ => Ok(new { message = "如果該 Email 已註冊，密碼重設說明已經產生。" }));' --to 'return Ok(new { message = "如果該 Email 已註冊，密碼重設說明已經產生。" });' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PasswordResetRequestValidationTests`，結束碼 0；前後檔案雜湊相同。下列省略建置輸出、堆疊與應用程式記錄。

    ```
    mutation: return result.ToActionResult(_ => Ok(new { message = "如果該 Email 已註冊，密碼重設說明已經產生。" })); -> return Ok(new { message = "如果該 Email 已註冊，密碼重設說明已經產生。" });
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter PasswordResetRequestValidationTests
      Failed ProjectC.WebApi.Tests.Auth.PasswordResetRequestValidationTests.RequestPasswordReset_WhenEmailContainsNullCharacter_Returns400WithoutIssuingToken [51 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.OK {value: 200}.
    Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 1 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 1.3 以真實 PostgreSQL 的 HTTP 測試確認（AER-NUL-001～003、006）
  - 測試：`ProjectC.WebApi.Tests` 使用既有的 Testcontainers 測試基礎，每個端點至少一個案例；斷言狀態碼、`title`、`errors` 的鍵（座位為 `seats[1].zoneCode`）與資料筆數不變；更新個人資料另讀回 `DisplayName` 確認沒有改變；建立票種用 `requiresSeat=false`，登入與註冊都帶有效驗證碼，避免先被其他規則擋下；活動說明含換行可建立並原樣讀回。
  - 1.1 完成後才執行時會直接通過；RED 以 `verify-test-evidence.sh restore` 還原 1.1 的 Validator 取得，預期為 `500`。
  - 紀錄（RED／GREEN／重構）：

    RED（1.1 完成後測試直接通過，以還原 8 個 Validator 取得；共用規則與 `RequestPasswordResetRequestValidator` 為未追蹤檔案，保留原位）：`bash scripts/verify-test-evidence.sh restore --path <1.1 的 8 個 Validator> -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter NullCharacterRejectionTests`，結束碼 0。下列省略堆疊、建置警告、應用程式記錄與 `git stash pop` 列出的未追蹤檔案清單。通過的 1 項是換行原樣讀回的測試。

    ```
    $ git stash push -u -- src/ProjectC.Application/Authentication/Login/LoginRequestValidator.cs src/ProjectC.Application/Events/CreateEvent/CreateEventRequestValidator.cs src/ProjectC.Application/Members/Register/RegisterMemberRequestValidator.cs src/ProjectC.Application/Members/UpdateMyProfile/UpdateMyProfileRequestValidator.cs src/ProjectC.Application/Organizers/ApplyForOrganizer/ApplyForOrganizerRequestValidator.cs src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeRequestValidator.cs src/ProjectC.Application/Venues/CreateSeatMap/CreateSeatMapRequestValidator.cs src/ProjectC.Application/Venues/CreateVenue/CreateVenueRequestValidator.cs
    Saved working directory and index state WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ git stash list
    stash@{0}: WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter NullCharacterRejectionTests
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateEvent_WhenTextFieldContainsNullCharacter_Returns400WithoutCreatingEvent(title: "Concert", description: "Line\0one", posterUrl: null, expectedErrorKey: "description") [2 s]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateEvent_WhenTextFieldContainsNullCharacter_Returns400WithoutCreatingEvent(title: "Concert", description: null, posterUrl: "https://example.com/\0.png", expectedErrorKey: "posterUrl") [489 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateEvent_WhenTextFieldContainsNullCharacter_Returns400WithoutCreatingEvent(title: "Con\0cert", description: null, posterUrl: null, expectedErrorKey: "title") [499 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.Login_WhenEmailContainsNullCharacter_Returns400WithoutIssuingToken [21 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.Register_WhenDisplayNameContainsNullCharacter_Returns400WithoutCreatingMember [231 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.UpdateMyProfile_WhenDisplayNameContainsNullCharacter_Returns400AndKeepsDisplayName [466 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateTicketType_WhenZoneCodeContainsNullCharacter_Returns400WithoutCreatingTicketType [532 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateSeatMap_WhenSeatFieldContainsNullCharacter_Returns400WithoutCreatingSeats(zoneCode: "A", seatNumber: "2\0", rowLabel: "R1", expectedErrorKey: "seats[1].seatNumber") [488 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateSeatMap_WhenSeatFieldContainsNullCharacter_Returns400WithoutCreatingSeats(zoneCode: "A\0", seatNumber: "2", rowLabel: "R1", expectedErrorKey: "seats[1].zoneCode") [458 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateSeatMap_WhenSeatFieldContainsNullCharacter_Returns400WithoutCreatingSeats(zoneCode: "A", seatNumber: "2", rowLabel: "R\01", expectedErrorKey: "seats[1].rowLabel") [416 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.CreateVenue_WhenNameContainsNullCharacter_Returns400WithoutCreatingVenue [390 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
      Failed ProjectC.WebApi.Tests.Common.NullCharacterRejectionTests.ApplyForOrganizer_WhenNameContainsNullCharacter_Returns400WithoutCreatingOrganizer [383 ms]
      Error Message:
       Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.InternalServerError {value: 500}.
    Failed!  - Failed:    12, Passed:     1, Skipped:     0, Total:    13, Duration: 7 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/backend-text-and-cache-robustness
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   openspec/changes/backend-text-and-cache-robustness/tasks.md
    	modified:   src/ProjectC.Application/Authentication/Login/LoginRequestValidator.cs
    	modified:   src/ProjectC.Application/Authentication/PasswordReset/RequestPasswordResetHandler.cs
    	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventRequestValidator.cs
    	modified:   src/ProjectC.Application/Members/Register/RegisterMemberRequestValidator.cs
    	modified:   src/ProjectC.Application/Members/UpdateMyProfile/UpdateMyProfileRequestValidator.cs
    	modified:   src/ProjectC.Application/Organizers/ApplyForOrganizer/ApplyForOrganizerRequestValidator.cs
    	modified:   src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeRequestValidator.cs
    	modified:   src/ProjectC.Application/Venues/CreateSeatMap/CreateSeatMapRequestValidator.cs
    	modified:   src/ProjectC.Application/Venues/CreateVenue/CreateVenueRequestValidator.cs
    	modified:   src/ProjectC.WebApi/Controllers/AuthController.cs
    	modified:   tests/ProjectC.Application.Tests/Authentication/PasswordReset/RequestPasswordResetHandlerTests.cs
    	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (ecdf12206278e76de21d1eca8879191a27dba67d)
    ```

    GREEN：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter NullCharacterRejectionTests`。

    ```
    Passed!  - Failed:     0, Passed:    13, Skipped:     0, Total:    13, Duration: 6 s - ProjectC.WebApi.Tests.dll (net10.0)
    ```

    重構：N/A。

## 2. 提交後的快取清除

- [x] 2.1 建立活動、開關熱門搶購、建立票種（QC-INV-CANCEL-001～003、006）
  - 測試：`ProjectC.Application.Tests`，以測試替身在 `CommitAsync` 完成時取消來源 Token；快取替身在收到已取消的 Token 時丟 `OperationCanceledException`，與 `RedisQueryCache` 相同，且須在記錄清除之前就丟出（現有 `FakeQueryCache` 不看 Token）。斷言清除的 key（建立票種為兩個）與回傳成功。提交前取消：在呼叫 `CommitAsync` 時取消，提交替身須遵守 Token 而丟出取消例外（現有 `FakeUnitOfWork` 忽略 Token，需調整或另寫替身），斷言交易沒有提交且沒有清除。
  - 預期 RED：丟出 `OperationCanceledException`，沒有清除紀錄。006 修改前即通過，以 `mutate`（把清除移到提交之前）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（正式程式碼修改前；測試替身先調整：`FakeQueryCache.RemoveAsync` 在記錄前檢查 Token，`FakeUnitOfWork` 增加提交前後的回呼並在提交時遵守 Token）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter CommittedEventCacheInvalidationTests`。通過的 1 項是提交前取消（006，修改前即通過）。下列省略堆疊與建置警告；還原驗證輸出另省略 `git stash pop` 印出的工作樹檔案清單。

    ```
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.SetEventQueueMode_WhenCanceledAfterCommit_StillRemovesEventListCache(enabled: True) [23 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.SetEventQueueMode_WhenCanceledAfterCommit_StillRemovesEventListCache(enabled: False) [< 1 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.CreateTicketType_WhenCanceledAfterCommit_StillRemovesBothCaches [24 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.CreateEvent_WhenCanceledAfterCommit_StillRemovesEventListCache [< 1 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
    Failed!  - Failed:     4, Passed:     1, Skipped:     0, Total:     5, Duration: 105 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN：同一命令。

    ```
    Passed!  - Failed:     0, Passed:     5, Skipped:     0, Total:     5, Duration: 125 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證（001～003）：`bash scripts/verify-test-evidence.sh restore --path <CreateEventHandler、SetEventQueueModeHandler、CreateTicketTypeHandler> -- <同上測試命令>`，結束碼 0。

    ```
    $ git stash push -u -- src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs src/ProjectC.Application/Events/SetEventQueueMode/SetEventQueueModeHandler.cs src/ProjectC.Application/Tickets/CreateTicketType/CreateTicketTypeHandler.cs
    Saved working directory and index state WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ git stash list
    stash@{0}: WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter CommittedEventCacheInvalidationTests
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.SetEventQueueMode_WhenCanceledAfterCommit_StillRemovesEventListCache(enabled: True) [31 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.SetEventQueueMode_WhenCanceledAfterCommit_StillRemovesEventListCache(enabled: False) [< 1 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.CreateTicketType_WhenCanceledAfterCommit_StillRemovesBothCaches [32 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.CreateEvent_WhenCanceledAfterCommit_StillRemovesEventListCache [< 1 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
    Failed!  - Failed:     4, Passed:     1, Skipped:     0, Total:     5, Duration: 107 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/backend-text-and-cache-robustness
    Dropped refs/stash@{0} (7e99d468c7ccab52b5afb1fdb1fce499a22dabe9)
    ```

    還原驗證（006，把清除移到提交之前）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from <CommitAsync 後接 RemoveAsync（CRLF）> --to <RemoveAsync 後接 CommitAsync> -- <同上測試命令>`，結束碼 0。

    ```
    mutation: await transaction.CommitAsync(cancellationToken);
            // 資料已提交，請求取消不得讓快取停留在舊資料，因此不沿用請求的 Token。
            await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None); -> await _queryCache.RemoveAsync(GetEventsHandler.CacheKey, CancellationToken.None);
            await transaction.CommitAsync(cancellationToken);
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter CommittedEventCacheInvalidationTests
      Failed ProjectC.Application.Tests.Common.CommittedEventCacheInvalidationTests.CreateEvent_WhenCanceledBeforeCommit_NeitherCommitsNorRemovesCache [47 ms]
      Error Message:
       Expected _queryCache.RemoveCalls to be empty, but found at least one item {"query-cache:events:list:v4"}.
    Failed!  - Failed:     1, Passed:     4, Skipped:     0, Total:     5, Duration: 131 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    ```
- [x] 2.2 訂單建立、取消、逾時釋放（QC-INV-CANCEL-004、005）
  - 測試：同上，訂單建立、買家取消、逾時釋放各一；建立時斷言回傳訂單 Id。
  - 預期 RED：丟出 `OperationCanceledException`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（`OrderService` 修改前）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~OrderServiceTests&FullyQualifiedName~CanceledAfterCommit"`。下列省略堆疊與建置警告；還原驗證輸出另省略 `git stash pop` 印出的工作樹檔案清單。

    ```
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.CancelOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCache [181 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.PlaceOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCacheAndReturnsOrderId [8 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.CancelExpiredOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCache [4 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
    Failed!  - Failed:     3, Passed:     0, Skipped:     0, Total:     3, Duration: 205 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    GREEN：同一命令。

    ```
    Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 192 ms - ProjectC.Application.Tests.dll (net10.0)
    ```

    重構：N/A。

    還原驗證：`bash scripts/verify-test-evidence.sh restore --path src/ProjectC.Application/Orders/OrderService.cs -- <同上測試命令>`，結束碼 0。

    ```
    $ git stash push -u -- src/ProjectC.Application/Orders/OrderService.cs
    Saved working directory and index state WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ git stash list
    stash@{0}: WIP on feature/backend-text-and-cache-robustness: f0b13e5 spec：backend-text-and-cache-robustness（拒絕空字元、提交後清除快取不受取消影響）提案文件
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~OrderServiceTests&FullyQualifiedName~CanceledAfterCommit
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.CancelOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCache [218 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.PlaceOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCacheAndReturnsOrderId [5 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
      Failed ProjectC.Application.Tests.Orders.OrderServiceTests.CancelExpiredOrderAsync_WhenCanceledAfterCommit_StillRemovesTicketTypeCache [5 ms]
      Error Message:
       System.OperationCanceledException : The operation was canceled.
    Failed!  - Failed:     3, Passed:     0, Skipped:     0, Total:     3, Duration: 243 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/backend-text-and-cache-robustness
    Dropped refs/stash@{0} (9b6de26691c341a32ec04e3e0fe9086001cc6f23)
    ```

## 3. 收尾

- [x] 3.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：依 `.claude/skills/hardener/SKILL.md` 檢查本次變更的方法，沒有需要補強的防禦分支，未修改程式碼。
    - 套用前必答：輸入驗證在 Application 層的 FluentValidation Validator（本次新增 `RequestPasswordResetRequestValidator`）；權限沒有變更（申請重設密碼本為匿名端點）；沒有新增查詢，無 N+1；不需要新的悲觀鎖。
    - 參數驗證：`RequestPasswordResetHandler.HandleAsync` 在任何資料庫存取前驗證，失敗回 `Validation`（有測試確認未發出 Token）。空的 request body 與缺少 `email` 由 MVC model binding 回 400，沿用既有 Handler 慣例，不另加 null guard。
    - Entity 存在性、狀態機、並發：本次未改動這些邏輯。
    - CancellationToken：驗證與查詢照常傳遞請求 Token；6 處提交後的快取清除刻意使用 `CancellationToken.None`（design.md 決策 3）。
    - 例外邊界與日誌：`RedisQueryCache.RemoveAsync` 既有行為是吸收 Redis 連線與逾時例外並記 Warning（情境 B，best-effort），未沿用請求 Token 時等待時間仍受 Redis 用戶端逾時限制；沒有新增日誌。
- [x] 3.2 待辦：在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 新增「申請重設密碼沒有限流」（TDD：N/A，文件）
  - 紀錄：已在該文件新增「密碼重設」一節與該項待辦（未勾選）。TDD：N/A（文件）。
- [x] 3.3 全套驗證：`docker compose exec -T api dotnet test`、`openspec validate backend-text-and-cache-robustness`、`bash scripts/check-doc-paths.sh`（TDD：N/A）
  - 紀錄：
    - `docker compose exec -T api dotnet test`（結束碼 0，沒有失敗測試），各測試專案摘要行：

      ```
      Passed!  - Failed:     0, Passed:   163, Skipped:     0, Total:   163, Duration: 146 ms - ProjectC.Domain.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   715, Skipped:     0, Total:   715, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 13 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   322, Skipped:     0, Total:   322, Duration: 1 m 24 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:  1029, Skipped:     0, Total:  1029, Duration: 4 m 56 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```

    - `openspec validate backend-text-and-cache-robustness`（結束碼 0）：`Change 'backend-text-and-cache-robustness' is valid`
    - `bash scripts/check-doc-paths.sh`（結束碼 0）：`OK: 所有 docs 路徑引用都存在`
    - 實作期間 `api` 容器曾因 `dotnet watch` 的 `PollingDirectoryWatcher` 例外結束（exit 134），以 `docker compose restart api` 重啟一次。

## 審查紀錄

- strict-reviewer：PASS，全套後端測試 0 失敗 0 略過；建議的 Controller 還原驗證已補在 1.2。
- 對抗式審查：PASS，另以 4 個 mutate 確認測試會失敗。
