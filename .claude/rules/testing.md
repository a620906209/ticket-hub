---
paths:
  - "**/tests/**"
  - "**/*.test.ts"
  - "**/web/browser-tests/**"
  - "**/web/real-backend-tests/**"
  - "**/openspec/changes/*/tasks.md"
---

# 測試規範

- **命名**：`MethodName_Scenario_ExpectedResult`（例如 `GetUserById_WhenNotFound_ReturnsNull`）
- **層級界定**：單元測試不碰 DB／網路（以 mock 隔離）；整合測試才驗證真實 DB／API 邊界，一律用 Testcontainers 啟動獨立容器，禁止連線到開發用的 `db` 服務
- **涵蓋範圍**：每一條 Acceptance Criteria 至少對應一個測試；業務核心邏輯優先
- **測試框架**：xUnit、FluentAssertions、Moq；`ProjectC.Infrastructure.Tests` 沒有引用 Moq，不為單一斷言新增。前端用 Vitest

## TDD 預設

適用於涉及可觀察行為且適合自動化測試的 task：

1. **RED**：先新增或修改最小相關測試並執行，確認因目標行為不符而失敗，不是編譯或環境錯誤。
2. **GREEN**：最小實作使測試通過。
3. **重構**：重構後重跑相關測試；無需重構時記為 N/A。

- Application／Repository 方法的 RED，先對照 `hardener` 檢查清單列出應有的防禦分支（參數驗證、Entity 不存在、狀態不合法、取消、並發），一併測試先行，不要事後補。
- 相關測試通過且證據已記錄後才標記 task 完成。測試與實作可在同一個 task 內完成。

**證據內容**，記在 `tasks.md` 對應 task 下：

- RED：命令、失敗的測試與斷言、實際失敗訊息原文摘錄（例如 Expected／Actual，只寫「失敗」不算證據）、因目標行為失敗的原因，並註明發生在正式程式碼修改前
- GREEN 與重構後重跑（或 N/A）：命令與結果摘要
- 沒有 `tasks.md` 時記在實作交接摘要，呼叫 `strict-reviewer` 時把摘要完整附在 prompt（subagent 讀不到對話，未附上會判定 blocking）

## TDD 例外

- 純文件或沒有合理自動化行為測試的 task，可標 N/A 並說明原因，只豁免 RED／GREEN 流程。
- 若 task 對應 Acceptance Criteria，仍須依一般測試規範驗證，或使用 `design.md` 已正式核准的替代驗證。
- 不得把編譯、環境或測試設定失敗當成預期的 RED。

## RED 還原驗證

bug fix，以及下單、排隊、座位／庫存等核心業務邏輯的 task，GREEN 後另須證明「測試在沒有這次修改時會失敗」。由主 agent 執行，`strict-reviewer` 維持唯讀。步驟、`mutate` 例外與 stash 失敗的處理見 `restore-verification` skill，執行前必須載入。

## 證據貼原文

RED、還原驗證、全套測試的紀錄一律貼實際輸出：每個失敗測試的名稱與訊息、每個測試專案的摘要行、`git stash` 指令輸出。不得以數字、「全數通過」或「與 X 相同」代替。輸出沒擷取完整就不算驗證過。
