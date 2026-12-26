每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`，GREEN 條件為所列測試全數通過。改動後端檔案後 `dotnet watch` 可能因 hot reload 損壞而回 500，HTTP 測試以 `WebApplicationFactory` 執行，不依賴執行中的 `api`。

## 1. 空字元驗證

- [ ] 1.1 共用規則與寫入類、登入的 Validator（AER-NUL-001～003、006）
  - 測試：`ProjectC.Application.Tests` 對表列每個欄位各一個案例（Theory，含開頭、中間、結尾），斷言錯誤的欄位名稱只有該欄位；`Description` 含換行與 tab 通過；`RowLabel`、`Description`、`PosterUrl` 為 null 通過。登入另斷言 `ICaptchaService` 沒有被呼叫。
  - 預期 RED：驗證結果為通過，或登入時驗證碼服務被呼叫。AER-NUL-006 修改前即通過，以 `mutate`（規則改為拒絕所有控制字元）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 申請重設密碼的驗證與 Controller（AER-NUL-004、005）
  - 測試：Handler 測試斷言失敗結果且沒有新增重設 Token；HTTP 測試斷言含空字元回 `400`、`title` 為 `Validation`、`errors` 含 `email` 且沒有新增重設 Token；已註冊、未註冊、非 Email 格式三者的狀態碼與本文相同。
  - 預期 RED：Handler 回成功；HTTP 回 `500`。AER-NUL-005 修改前即通過，以 `mutate`（在 Validator 加上 Email 格式檢查）證明會失敗。
  - 建構子增加參數後，同步更新既有的 `RequestPasswordResetHandlerTests` 與 `ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt`（確認差異只有新 Validator）。還原整個 Handler 會因建構子不同而編譯失敗，不算有效證據，還原驗證改用 `mutate` 只拿掉驗證呼叫。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 以真實 PostgreSQL 的 HTTP 測試確認（AER-NUL-001～003、006）
  - 測試：`ProjectC.WebApi.Tests` 使用既有的 Testcontainers 測試基礎，每個端點至少一個案例；斷言狀態碼、`title`、`errors` 的鍵（座位為 `seats[1].zoneCode`）與資料筆數不變；更新個人資料另讀回 `DisplayName` 確認沒有改變；建立票種用 `requiresSeat=false`，登入與註冊都帶有效驗證碼，避免先被其他規則擋下；活動說明含換行可建立並原樣讀回。
  - 1.1 完成後才執行時會直接通過；RED 以 `verify-test-evidence.sh restore` 還原 1.1 的 Validator 取得，預期為 `500`。
  - 紀錄（RED／GREEN／重構）：

## 2. 提交後的快取清除

- [ ] 2.1 建立活動、開關熱門搶購、建立票種（QC-INV-CANCEL-001～003、006）
  - 測試：`ProjectC.Application.Tests`，以測試替身在 `CommitAsync` 完成時取消來源 Token；快取替身在收到已取消的 Token 時丟 `OperationCanceledException`，與 `RedisQueryCache` 相同，且須在記錄清除之前就丟出（現有 `FakeQueryCache` 不看 Token）。斷言清除的 key（建立票種為兩個）與回傳成功。提交前取消：在呼叫 `CommitAsync` 時取消，提交替身須遵守 Token 而丟出取消例外（現有 `FakeUnitOfWork` 忽略 Token，需調整或另寫替身），斷言交易沒有提交且沒有清除。
  - 預期 RED：丟出 `OperationCanceledException`，沒有清除紀錄。006 修改前即通過，以 `mutate`（把清除移到提交之前）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 訂單建立、取消、逾時釋放（QC-INV-CANCEL-004、005）
  - 測試：同上，訂單建立、買家取消、逾時釋放各一；建立時斷言回傳訂單 Id。
  - 預期 RED：丟出 `OperationCanceledException`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 收尾

- [ ] 3.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：
- [ ] 3.2 待辦：在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 新增「申請重設密碼沒有限流」（TDD：N/A，文件）
- [ ] 3.3 全套驗證：`docker compose exec -T api dotnet test`、`openspec validate backend-text-and-cache-robustness`、`bash scripts/check-doc-paths.sh`（TDD：N/A）
  - 紀錄：
