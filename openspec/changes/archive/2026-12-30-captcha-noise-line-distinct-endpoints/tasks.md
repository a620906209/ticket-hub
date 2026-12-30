在 worktree 內執行。測試命令為 `bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`。證據一律貼原文。還原驗證與 mutation 用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。

## 1. 干擾線

- [x] 1.1 每條干擾線的起點與終點必定不同（CAPTCHA-GEN-003）
  - 先加入 `design.md` 決策 2 的建構子，讓 `DrawImage` 改用傳入的亂數來源，取亂數的方式維持原樣。此時行為不變，只讓測試可編譯。
  - 測試：在 `CaptchaImageGeneratorTests` 新增 `Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing`（Theory）。測試用的 `Random` 子類別覆寫 `Next(int)` 與 `Next(int, int)`，一個案例固定回傳可能範圍的最小值，另一個固定回傳最大值。斷言 `Generate()` 不拋例外，且干擾線經過的角落像素不是白色：最小值看 (0, 0)，最大值看 (158, 59)。角落沒有文字，像素變色代表干擾線確實畫出，跳過干擾線的做法無法通過。
  - 預期 RED：兩個案例都因起點與終點相同而拋出 `ClipperException`。
  - 實作：依 `design.md` 決策 1 選出終點。
  - GREEN：`CaptchaImageGeneratorTests` 全數通過，包含既有的 `GenerateContent_MethodBody_DoesNotUseGeneralPurposePseudoRandom`。
  - RED 紀錄（建構子已加入、取亂數的方式未改；正式行為修改前）：`bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`。兩個案例的起點與終點都是同一點，`DrawLine` 拋出例外，正是要修正的行為。
    ```text
      Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: True, noisePixelX: 158, noisePixelY: 59) [102 ms]
       SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
      Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: False, noisePixelX: 0, noisePixelY: 0) [51 ms]
       SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
    Failed!  - Failed:     2, Passed:     4, Skipped:     0, Total:     6, Duration: 415 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
  - GREEN 紀錄（同一命令）：
    ```text
    Passed!  - Failed:     0, Passed:     6, Skipped:     0, Total:     6, Duration: 406 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    ```
  - 重構後重跑：N/A，沒有另外重構。
- [x] 1.2 還原驗證與 mutation
  - 還原驗證：依 `design.md` 決策 3，以 `mutate` 把位移量改為固定 0，確認兩個案例都因 `ClipperException` 失敗。
  - mutation，一次一個：位移量下限由 1 改為 0，最小值案例必須失敗；位移量上限由 9600 改為 9601，最大值案例必須失敗；移除取餘數，最大值案例必須因 (158, 59) 為白色而失敗。
  - 紀錄（在正式程式碼尚未 commit 時執行；測試命令同 1.1，每次結束碼都是 0，代表測試如預期失敗；每次結束後以 `cmp` 確認檔案與修改前相同）：
    - 還原驗證（位移量固定為 0；兩點必定相同，所以既有的 3 個產圖測試也失敗）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs --from '_noiseRandom.Next(1, PixelCount)' --to '0' -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: True, noisePixelX: 158, noisePixelY: 59) [96 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: False, noisePixelX: 0, noisePixelY: 0) [49 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_ReturnsFourCharacterContentExcludingConfusingCharacters [28 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_PngContainsNonBackgroundPixels_ProvingTextWasActuallyDrawn [40 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_ReturnsNonEmptyPngBytes [38 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
      Failed!  - Failed:     5, Passed:     1, Skipped:     0, Total:     6, Duration: 275 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 下限改為 0：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs --from '_noiseRandom.Next(1, PixelCount)' --to '_noiseRandom.Next(0, PixelCount)' -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: False, noisePixelX: 0, noisePixelY: 0) [52 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
      Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 408 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 上限改為 9601：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs --from '_noiseRandom.Next(1, PixelCount)' --to '_noiseRandom.Next(1, PixelCount + 1)' -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: True, noisePixelX: 158, noisePixelY: 59) [101 ms]
         SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException : An error occurred while attempting to clip the polygon. Check input for invalid entries.
      Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 419 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 移除取餘數：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs --from '(startIndex + endOffset) % PixelCount' --to 'startIndex + endOffset' -- bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Captcha.CaptchaImageGeneratorTests.Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing(returnsMaximum: True, noisePixelX: 158, noisePixelY: 59) [239 ms]
         Did not expect image[noisePixelX, noisePixelY] to be equal to Rgba32(255, 255, 255, 255) because 干擾線必須畫在這個位置.
      Failed!  - Failed:     1, Passed:     5, Skipped:     0, Total:     6, Duration: 421 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```

## 2. 文件

- [x] 2.1 移除 `README.md` 真實後端測試一節的「已知問題」段落，並勾選 `docs/todo/2026-12-30-captcha-zero-length-line-todo.md` 的待辦（TDD：N/A，純文件）
  - 驗證：`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：`OK: 所有 docs 路徑引用都存在`。

## 3. 收尾

- [x] 3.1 送審前檢查
  - hardener 最終檢查：N/A。變更只有純計算與記憶體內繪圖，沒有 I/O、資源管理或外部輸入；實作時若超出這個範圍須改為套用。
  - `ProjectC.Infrastructure.Tests` 與 `ProjectC.Architecture.Tests` 全部通過（後者包含 `DependencyInjectionValidationTests`，確認 DI 仍能建立產生器）；`ProjectC.WebApi.Tests` 中名稱含 `Captcha` 的測試（包含 CAPTCHA-GEN-001、002 的既有測試）與 `ServiceRegistrationSnapshotTests` 通過，確認註冊與端點行為沒有改變。
  - `openspec validate captcha-noise-line-distinct-endpoints` 與 `bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
    - hardener：N/A，實作沒有超出上述範圍。
    - 完整測試，`bash scripts/worktree-test.sh api test <專案>`；WebApi 加 `--filter "FullyQualifiedName~Captcha|FullyQualifiedName~ServiceRegistrationSnapshotTests"`：
      ```text
      Passed!  - Failed:     0, Passed:   530, Skipped:     0, Total:   530, Duration: 1 m 28 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 744 ms - ProjectC.Architecture.Tests.dll (net10.0)
        Failed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [41 ms]
         Npgsql.NpgsqlException : Name or service not known
      ---- System.Net.Sockets.SocketException : Name or service not known
      Failed!  - Failed:     1, Passed:    57, Skipped:     0, Total:    58, Duration: 17 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - WebApi 失敗的 1 個案例與本次變更無關：`Development` 環境啟動時會連資料庫，而 `worktree-test.sh` 刻意把連線字串設為無效主機。改連拋棄式 `postgres:16-alpine`（獨立的 internal network，用完已移除，未連開發資料庫）補跑整個類別，全部通過：
      ```text
        Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_WithEnforcedOrMissingMode_LogsNoDisabledWarning(verificationMode: "Enforced") [387 ms]
        Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_WithEnforcedOrMissingMode_LogsNoDisabledWarning(verificationMode: null) [63 ms]
        Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Development") [3 s]
        Passed ProjectC.WebApi.Tests.Startup.CaptchaAcceptAnyWarningTests.StartingHost_InNonProductionWithAcceptAny_LogsExactlyOneDisabledWarning(environmentName: "Testing") [41 ms]
      Test Run Successful.
      Total tests: 4
           Passed: 4
      ```
    - 補跑命令（資料庫容器 `cnl-verify-db` 以 `--internal` 網路啟動，`/tmp/cnl.yml` 只把預設網路指向它）：
      ```bash
      docker run -d --rm --name cnl-verify-db --network cnl-verify-net -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=verify -e POSTGRES_DB=verify --tmpfs /var/lib/postgresql/data postgres:16-alpine
      docker compose -p projectc-wt-captcha-noise-line-distinct-endpoints --env-file C:/AIArea/ProjectC/.env -f docker-compose.yml -f /tmp/cnl.yml run --rm --no-deps -T -e "ConnectionStrings__DefaultConnection=Host=cnl-verify-db;Database=verify;Username=verify" -e ConnectionStrings__Redis=disabled.invalid:6379,abortConnect=false --entrypoint dotnet -v projectc_nuget_packages:/root/.nuget/packages api test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CaptchaAcceptAnyWarningTests" --logger "console;verbosity=normal"
      ```
    - `openspec validate`：`Change 'captcha-noise-line-distinct-endpoints' is valid`；`check-doc-paths.sh`：`OK: 所有 docs 路徑引用都存在`。
- [x] 3.2 審查：`strict-reviewer` 與對抗式審查都沒有 blocking，記錄每輪模型與 verdict
  - 紀錄：
    - 第 1 輪 `strict-reviewer`：PASS，沒有 blocking；3 個紀錄面的 warning 已處理（ADR 狀態與核准日期記於 `design.md` 決策 3、補跑命令寫入 3.1）。`docs/adr/` 三個檔案的狀態更新屬於這次變更。
      模型：`sonnet`（agent 定義）。
    - 第 1 輪對抗式審查（全新 general-purpose，`claude-opus-5-6`）：PASS，沒有 blocking。另外實測 37960 種非零位移共 75920 次畫線、連續產生 40000 張圖，皆 0 次失敗。
    - 未處理的 warning：測試守不住干擾線的長度分布（位移固定為 1 仍通過）與數量（本次變更前就有的缺口）。CAPTCHA-GEN-003 只要求兩端點不同，兩者都不在本次範圍。
