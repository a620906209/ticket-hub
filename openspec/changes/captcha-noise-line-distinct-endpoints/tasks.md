在 worktree 內執行。測試命令為 `bash scripts/worktree-test.sh api test tests/ProjectC.Infrastructure.Tests --filter CaptchaImageGeneratorTests`。證據一律貼原文。還原驗證與 mutation 用 `bash scripts/verify-test-evidence.sh`，在正式程式碼尚未 commit 時執行。

## 1. 干擾線

- [ ] 1.1 每條干擾線的起點與終點必定不同（CAPTCHA-GEN-003）
  - 先加入 `design.md` 決策 2 的建構子，讓 `DrawImage` 改用傳入的亂數來源，取亂數的方式維持原樣。此時行為不變，只讓測試可編譯。
  - 測試：在 `CaptchaImageGeneratorTests` 新增 `Generate_WhenNoisePositionsAreExtreme_DrawsNoiseLinesWithoutThrowing`（Theory）。測試用的 `Random` 子類別覆寫 `Next(int)` 與 `Next(int, int)`，一個案例固定回傳可能範圍的最小值，另一個固定回傳最大值。斷言 `Generate()` 不拋例外，且干擾線經過的角落像素不是白色：最小值看 (0, 0)，最大值看 (158, 59)。角落沒有文字，像素變色代表干擾線確實畫出，跳過干擾線的做法無法通過。
  - 預期 RED：兩個案例都因起點與終點相同而拋出 `ClipperException`。
  - 實作：依 `design.md` 決策 1 選出終點。
  - GREEN：`CaptchaImageGeneratorTests` 全數通過，包含既有的 `GenerateContent_MethodBody_DoesNotUseGeneralPurposePseudoRandom`。
  - RED 紀錄（修改取亂數的方式之前；命令、失敗訊息原文、原因）：
  - GREEN 紀錄：
  - 重構後重跑（或 N/A）：
- [ ] 1.2 還原驗證與 mutation
  - 還原驗證：依 `design.md` 決策 3，以 `mutate` 把位移量改為固定 0，確認兩個案例都因 `ClipperException` 失敗。
  - mutation，一次一個：位移量下限由 1 改為 0，最小值案例必須失敗；位移量上限由 9600 改為 9601，最大值案例必須失敗；移除取餘數，最大值案例必須因 (158, 59) 為白色而失敗。
  - 紀錄（命令、失敗測試名稱與訊息、還原結果）：

## 2. 文件

- [ ] 2.1 移除 `README.md` 真實後端測試一節的「已知問題」段落，並勾選 `docs/todo/2026-12-30-captcha-zero-length-line-todo.md` 的待辦（TDD：N/A，純文件）
  - 驗證：`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：

## 3. 收尾

- [ ] 3.1 送審前檢查
  - hardener 最終檢查：N/A。變更只有純計算與記憶體內繪圖，沒有 I/O、資源管理或外部輸入；實作時若超出這個範圍須改為套用。
  - `ProjectC.Infrastructure.Tests` 與 `ProjectC.Architecture.Tests` 全部通過（後者包含 `DependencyInjectionValidationTests`，確認 DI 仍能建立產生器）；`ProjectC.WebApi.Tests` 中名稱含 `Captcha` 的測試（包含 CAPTCHA-GEN-001、002 的既有測試）與 `ServiceRegistrationSnapshotTests` 通過，確認註冊與端點行為沒有改變。
  - `openspec validate captcha-noise-line-distinct-endpoints` 與 `bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
- [ ] 3.2 審查：`strict-reviewer` 與對抗式審查都沒有 blocking，記錄每輪模型與 verdict
  - 紀錄：
