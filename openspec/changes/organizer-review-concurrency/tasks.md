# Tasks

在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh api test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。還原驗證用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行。

第 1 組的測試與實作互相依賴，順序為：1.1 與 1.4 寫測試並取得 RED → 1.2 → 1.3 → 1.1 與 1.4 確認 GREEN → 1.5。

## 1. 併發控制

- [ ] 1.1 以整合測試重現問題（ORG-REVIEW-007、ORG-REVIEW-008、ORG-SUSPEND-004）
  - 測試：`ProjectC.Infrastructure.Tests` 新增 `Organizers/OrganizerReviewConcurrencyTests`，以攔截器讓勝方在敗方讀取後、寫入前提交。
    - 勝方核准、敗方駁回；勝方駁回、敗方核准；兩者都核准：勝方成功、敗方為 `ErrorType.Conflict` 且訊息為 design 決策 3 的文字；以新的 DbContext 讀回，狀態、審核者、審核時間皆為勝方的值。兩方使用不同的審核者與不同的固定時間。
    - 兩者都停權：勝方成功、敗方為 `ErrorType.Conflict`，讀回狀態為 `Suspended`。
    - 最後斷言攔截器觀察到併發衝突，避免因狀態檢查先擋下而誤通過。敗方 `IsSuccess` 的斷言必須排在前面，RED 與還原驗證才會顯示目標行為的失敗訊息。
  - 預期 RED（不改任何正式程式碼）：敗方 `IsSuccess` 預期為 False，實際為 True。
  - 實作：無，由 1.2 與 1.3 完成。1.3 完成後在此記錄 GREEN。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.2 `Organizer` 加入併發權杖與 migration（design 決策 1、5）
  - 實作：修改 `OrganizerConfiguration`，以 `bash scripts/worktree-test.sh api ef migrations add AddOrganizerConcurrencyToken --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` 產生 migration，再以 `has-pending-model-changes` 確認沒有差異。
  - 測試：新增 `Organizers/OrganizerConcurrencyTokenMigrationTests`，以 `IMigrator.GenerateScript` 產生 `AddRefreshTokenUsedAtUtc` 與本 migration 之間 Up、Down 兩個方向的 SQL，斷言都不含 `ALTER TABLE`；並在獨立資料庫實際執行 Up 與 Down，既有的 Organizer 資料不變。
  - TDD：migration 測試的 RED 標 N/A，因為 migration 不存在時只會得到找不到 migration 的環境錯誤。權杖的行為由 1.1 的 RED 涵蓋。
  - 中間結果：只完成本項時，1.1 的測試應改以未處理的 `DbUpdateConcurrencyException` 失敗，記錄該輸出。
  - 紀錄（中間結果／GREEN／重構）：

- [ ] 1.3 兩個 Handler 將併發衝突轉為 409（ORG-REVIEW-007、ORG-REVIEW-008、ORG-SUSPEND-004；design 決策 2、3）
  - 測試：`ReviewOrganizerHandlerTests`（核准、駁回）與 `SuspendOrganizerHandlerTests` 以 `FakeApplicationDbContext.ExceptionToThrowOnNextSaveChanges` 拋出 `DbUpdateConcurrencyException`，斷言回傳 `ErrorType.Conflict` 與固定訊息；另以一般的 `DbUpdateException` 斷言例外照常往外拋。
  - 預期 RED：併發衝突的測試以未處理的 `DbUpdateConcurrencyException` 失敗。一般 `DbUpdateException` 的測試在修改前後都通過，屬防止捕捉範圍過大的保護測試。
  - 實作：只在 `SaveChangesAsync` 外捕捉 `DbUpdateConcurrencyException`；訊息由兩個 Handler 共用同一個定義。
  - GREEN：本項與 1.1 的測試全數通過。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.4 HTTP 回應為 409（ORG-REVIEW-007、ORG-SUSPEND-004）
  - 測試：`ProjectC.WebApi.Tests` 新增 `Organizers/OrganizerReviewConcurrencyEndpointTests`，以攔截器在請求寫入前提交另一筆更新；攔截器只在存檔內容含被修改的 `Organizer` 時觸發，避免被建立資料、登入或背景服務的存檔先消耗，且只觸發一次，勝方的更新不得再次觸發；`reject` 與 `suspend` 端點各一案，斷言狀態碼 409、`title` 為 `Conflict`、`detail` 為固定訊息。
  - 預期 RED（與 1.1 同時撰寫，在 1.2 之前執行）：預期 409，實際為成功狀態碼。
  - 實作：無額外程式碼，由 1.2 與 1.3 涵蓋。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.5 還原驗證
  - 一次還原 `OrganizerConfiguration`、兩個 Handler、共用訊息定義、migration（含 `.Designer.cs`）與 `ApplicationDbContextModelSnapshot.cs`，逐一列在 `--path`，執行 1.1 的測試，必須以「預期 False，實際 True」失敗；只還原部分檔案會因 model 與 snapshot 不一致而在初始化就失敗，不算證據。
  - 測試檔若因共用訊息定義被還原而無法編譯，斷言改用字面文字，不使用 `mutate`。
  - `OrganizerConcurrencyTokenMigrationTests` 不在此次執行範圍。
  - 紀錄（命令、失敗輸出、`git stash` 輸出）：

## 2. 收尾

- [ ] 2.1 核對文件與註解（純文件，TDD 標 N/A）
  - 確認 `web/src/pages/admin/AdminOrganizersPage.vue` 中「再審核一次不會重複生效」的註解與新行為相符，不符才修改。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 對應項目勾選並註明本 change。
  - 紀錄：

- [ ] 2.2 hardener 最終檢查
  - 依 `hardener` skill 檢查兩個 Handler；補強的分支先寫測試並取得 RED。
  - 紀錄：

- [ ] 2.3 送審前檢查
  - `ProjectC.Domain.Tests`、`ProjectC.Application.Tests`、`ProjectC.Infrastructure.Tests`、`ProjectC.WebApi.Tests`、`ProjectC.LoadTest.Seeder.Tests`、`ProjectC.Architecture.Tests` 全部測試通過，貼上每個專案的摘要行；`has-pending-model-changes` 無差異；`openspec validate organizer-review-concurrency` 與 `bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
