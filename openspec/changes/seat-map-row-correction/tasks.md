每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端

- [ ] 1.1 `FillSeatMapRows` 用例改名為 `UpdateSeatMapRows`（行為不變）
  - TDD：N/A，純改名；既有測試一併改名後須全數通過，並更新服務註冊快照。日誌操作種類的改變放在 1.3。
  - 紀錄：
- [ ] 1.2 `SeatMap.UpdateRows` 與 `SeatMapRowChange`（SME-ROW-001、005、008，SME-AUDIT-001）
  - 測試：`SeatMapTests` 斷言可補排與改排、排與目前相同時版本仍加 1 且有紀錄、大小寫不同的排分開記錄、回傳的紀錄依「分區、前後排」合併且欄位正確；不屬於該圖、重複、空白或過長的排丟例外且內容與版本不變。原本「已有排即丟例外」的測試改為可修改。
  - 預期 RED：既有 `FillRows` 對已有排的座位丟例外、沒有回傳紀錄。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 設定排的規則、紀錄與 migration（SME-ROW-001～010、SME-AUDIT-001～004、SME-CONCURRENCY-001、004、005，RBL-016、017）
  - 測試：`UpdateSeatMapRowsHandlerTests` 涵蓋檢查順序、整排鎖住、`409` 訊息、取消權杖傳遞、日誌操作種類；真實資料庫測試涵蓋兩個活動、三種訂單狀態、分區相異、紀錄內容、大小寫不同的排分開判斷、送出相同的排（鎖住時 `409`，否則 `204`、版本加 1、有紀錄）、紀錄寫入失敗時整批回復、整張修改後紀錄仍在；`SeatMapAdminEndpointTests` 涵蓋狀態碼、訊息、活動座位查詢與訂單明細不變，並更新整張修改 `409` 訊息的斷言（SME-REPLACE-003）。權限（SME-AUTHZ-001）沿用既有測試。
  - 行為不變、既有測試須維持通過：SME-REPLACE-001、002、004～007（`SeatMapAdminEndpointTests`、`SeatMapEditingPersistenceTests`），SME-CONCURRENCY-002、003（`SeatMapConcurrencyTests`）。逐一核對每個情境對應的測試名稱並寫入紀錄，找不到時補測試。
  - 預期 RED：已有排的座位一律回 `409`；沒有紀錄。
  - migration `AddSeatMapRowChanges` 只新增資料表、索引與外鍵。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 與下單的並發（SME-CONCURRENCY-006～009）
  - 1.3 不實作活動鎖；活動鎖與「只補空白時不取鎖」的測試在本項加入。
  - 測試：真實資料庫，以攔截點把其中一方停在提交前。006、008、009 斷言修改在對方提交前就有結果；006 另斷言訊息、版本不變、沒有紀錄，以及座位圖有兩個活動時任一活動有下單進行中都會拒絕；007 以 `pg_stat_activity` 或 `pg_locks` 確認下單確實在等鎖後才放行，不用固定等待時間。Repository 測試斷言沒有交易時丟例外、取不到鎖回 false；Handler 測試斷言回 false 時不查詢訂單、不儲存。
  - 預期 RED：未取活動鎖時，006、009 的修改會成功（006 是因為看不到未提交的訂單）。007 在沒有活動鎖時結果也可能正確，須斷言下單確實等待。008 加鎖前就會通過，由下方 `mutate` 佐證並照實註明。
  - 還原驗證另以 `mutate` 移除活動鎖、對調「取鎖」與「查詢訂單」的順序，兩者都須使測試失敗；再改成一律取活動鎖，008 須失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.5 明細的 `isRowLocked`（SME-QUERY-004、006）
  - 測試：Handler 測試與端點測試；端點測試斷言 JSON 欄位名稱；排只有大小寫不同時只鎖住其中一排（SME-ROW-010）。SME-QUERY-001～003、005 行為不變，既有測試（`SeatMapAdminEndpointTests`、`SeatMapEditingPersistenceTests`）須維持通過，並將對應的測試名稱寫入紀錄。重新產生前端 API 型別。
  - 預期 RED：欄位一律為 false。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 前端

- [ ] 2.1 草稿運算、編輯頁與清單（AWU-SEATMAP-EDIT-001、002、004、008、022～024；其餘 AWU-SEATMAP-EDIT 情境的既有測試須維持通過）
  - 測試：`seatMapEdit.test.ts`、`SeatMapEditPage.test.ts`、`SeatMapManagementPage.test.ts`、`seatMaps.test.ts`。
  - 預期 RED：使用中時已有排的座位仍被略過或唯讀；沒有「已有訂單」標籤；清空排時沒有原因。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 窄螢幕版面（AWU-SEATMAP-EDIT-014）
  - 測試：`web/browser-tests` 的既有測試保留未使用的座位圖，另加一個使用中且含鎖住座位的案例，斷言頁面沒有水平捲軸、控制項在視窗內、「已有訂單」標籤可捲動到完整可見。命令：`npm --prefix web run test:browser`（本機執行，web 容器無法啟動瀏覽器）。
  - 預期 RED：在 2.1 之前執行，找不到「已有訂單」標籤。
  - 紀錄（RED／GREEN）：

## 3. 收尾

- [ ] 3.1 文件
  - TDD：N/A，純文件。`docs/todo/2026-11-02-deployment-prerequisites.md` 寫升版順序、回滾、查詢修改紀錄的 SQL、開賣期間不要修改既有的排、紀錄表沒有清理機制、取不到鎖的 `409` 可能伴隨 EF Core 的 Error 日誌；`docs/todo/2026-12-24-buyer-ux-followup-todo.md` 更新使用中座位圖的規則並記錄完成，在排端點沒有限流的待辦註明改排會讓下單等待。歸檔時手動更新主規格 `seat-map-editing` 的 Purpose。
  - 紀錄：
- [ ] 3.2 50,000 席改排的時間與下單等待（design.md「Risks」）
  - TDD：N/A，效能量測。以 512Mi／0.5 CPU 的 API 容器與獨立資料庫執行 50,000 席全部改排兩次（合併成一筆紀錄、每席不同排而產生 50,000 筆紀錄），各記錄總時間與期間一筆下單的等待時間；總時間須低於 30 秒、容器不得因記憶體不足重啟。超過時先回報再決定作法。
  - 紀錄：
- [ ] 3.3 hardener 最終檢查：依 `.claude/skills/hardener/SKILL.md` 檢查本次的 Handler 與 Repository；發現缺漏時先補 RED。
  - 紀錄：
- [ ] 3.4 全套測試：後端各測試專案、前端 Vitest、lint、型別檢查、`npm run build`、`test:browser`，並以真實瀏覽器操作編輯頁一次（改排、鎖住的排、`409` 後重新載入）。
  - 紀錄：
