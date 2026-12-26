每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別造成的編譯失敗不算 RED：先建立可編譯的空殼（例如回傳預設值），再取得斷言失敗。

## 1. 後端

- [ ] 1.1 `Event` 的下架與恢復（EPT-TAKEDOWN-001～005）
  - 測試：`EventTests` 斷言三個欄位、`IsPosterTakenDown`、`PublicPosterUrl` 與 `PosterUrl`；重複下架、未下架卻恢復、沒有海報（null 與空字串）丟 `InvalidOperationException` 且紀錄不變；時間非 UTC、操作者為空、原因空白丟 `ArgumentException`。
  - 預期 RED：下架後 `PublicPosterUrl` 仍為原網址。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 EF 對映、migration 與分頁查詢（EPT-LIST-001、003）
  - 測試：`ProjectC.Infrastructure.Tests`（Testcontainers）斷言下架與恢復後重新讀回的欄位；`GetPageWithPosterAsync` 的範圍、總數與排序。Migration 以容器內 `dotnet ef migrations add` 產生，確認只新增三個可為 null 的欄位、外鍵與其索引，且沒有待產生的模型變更。
  - 預期 RED：查詢空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 下架與恢復 Handler（EPT-TAKEDOWN-001～008、012；QC-EVT-INV-005、006；QC-INV-CANCEL-007）
  - 測試：`ProjectC.Application.Tests` 斷言回傳結果、儲存內容、清除的 key 與次數；各拒絕情境不提交也不清除；下架與恢復各以呼叫順序紀錄斷言 `RemoveAsync` 被呼叫時提交已完成；提交後取消仍清除並回成功；日誌含活動 Id 與操作者 Id、不含原因。
  - 預期 RED：Handler 空殼沒有更新活動，也沒有清除快取。`mutate`：把清除移到提交之前，應使順序斷言失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 列表 Handler（EPT-LIST-002、004）
  - 測試：`ProjectC.Application.Tests` 斷言名稱對應、未下架時後三欄為 null、分頁參數錯誤、每種名稱只批次查詢一次。
  - 預期 RED：Handler 空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.5 `PostersController` 與公開查詢（EPT-TAKEDOWN-001～011、013；EPT-PUBLIC-001～003；EPT-LIST-001、004、005；QC-EVT-VER-002、003；QC-FAIL-002）
  - 測試：`ProjectC.WebApi.Tests` 以 HTTP 與真實資料庫驗證狀態碼、`title`、`errors`、權限（未登入、一般會員、已切換至該 Organizer 者，三個端點各驗證）；下架前先查詢一次使快取存在，下架後兩個公開端點的 `posterUrl` 為 null、恢復後為原網址；下架後下單成功；主辦方列表仍為原網址。查詢次數（EPT-LIST-005）以 `TestSupport/QueryCountingInterceptor.cs` 比較 1 筆與 3 筆時的命令數。
  - 快取故障（QC-FAIL-002）：擴充 `QueryCachingFailOpenTests`，Redis 無法連線時下架與恢復皆回 `204`、資料庫狀態正確，且有 Warning 日誌。
  - 舊版 key（QC-EVT-VER-002、003）：擴充 `QueryCachingComponentTests`，預置 v1～v3 key 後下架與恢復，斷言 v4 被清除、其餘內容不變；未預置時整個過程始終不存在。
  - 同時下架（009）：測試先以獨立交易對該活動列取得 `FOR UPDATE`，再送出兩個請求，輪詢 `pg_stat_activity` 確認兩者都在等待鎖後才釋放，斷言一個 `204`、一個 `409`，紀錄的原因屬於成功者；等不到兩者都在等待即判定測試失敗；輪詢只計目前資料庫中鎖定 `Events` 的查詢，且須在 API 命令逾時前釋放。013 以同樣方式讓下架與開啟熱門搶購同時等待。
  - 預期 RED：端點回 `404`；公開查詢仍回原網址。`mutate`：`GetEventsHandler` 改回 `PosterUrl`、`GetForUpdateAsync` 改為 `GetByIdAsync`，各自應使對應測試失敗。
  - 同步更新 `ServiceRegistrationSnapshot.baseline.txt` 與 `docs/api-conventions.md` 的分頁「已套用」清單。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 前端

- [ ] 2.1 API 模組與型別
  - 重新啟動 `api` 後執行 `docker compose exec -T web npm run generate:api-types`；新增 `web/src/api/posters.ts` 與測試（方法、路徑、本文、分頁參數）。
  - 預期 RED：空殼沒有送出請求。
  - 紀錄（RED／GREEN／重構）：
- [ ] 2.2 路由與守衛（AWU-GUARD-001、004、005；BS-005、BS-014）
  - 測試：`router/index.test.ts`、`router/lazyRoutes.test.ts` 更新為 20 個延遲載入元件與 21 筆對照。
  - 預期 RED：`/platform/posters` 被導向首頁（未知網址）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.3 平台管理導覽列（AWU-PLATFORM-NAV-001、002；AWU-AREA-SWITCH-001～005、007 維持通過）
  - 測試：`PlatformLayout.test.ts` 斷言兩個項目的順序與路徑、`aria-current` 恰一項且隨路由改變、元素順序為選單、登出、切換鈕。版面分列在 3.2 量測。
  - 預期 RED：只有一個項目、沒有 `aria-current`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.4 海報管理頁（AWU-POSTER-001～010；AWU-WRITE-UNKNOWN-006、007）
  - 測試：新增 `PosterManagementPage.test.ts`，每個 Scenario 至少一個案例；縮圖另斷言 `referrerpolicy="no-referrer"`；請求進行中按鈕停用，API 只呼叫一次。實作前先以 `emil-design-eng` 檢查對話框與狀態呈現。
  - 預期 RED：頁面空殼沒有清單與按鈕。
  - `mutate`：拿掉請求序號、把網址改為 `href`，各自應使 009、008 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 收尾

- [ ] 3.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：
- [ ] 3.2 真實瀏覽器驗證（AWU-AREA-NAV-OVERFLOW-001、AWU-AREA-LAYOUT-001、AWU-AREA-SWITCH-006、AWU-POSTER-011；TDD：N/A，jsdom 不計算版面）
  - 前置：在開發資料庫套用 migration（`docker compose exec -T api dotnet ef database update`，參數依專案既有用法）。
  - 替代驗證：頁內量測腳本，隱藏捲軸使 media query 寬度等於 W；選擇器命中數不符、前置資料不存在或任一斷言不符即失敗。
    - 導覽列（AREA-NAV-OVERFLOW-001）：逐條量測該 Scenario 列出的寬度、頁面、30 字元會員名稱與全部斷言，包含 `.area-switcher` 恰 1 個且可見、兩個選單項目完整可見、名稱單行且 `scrollHeight` 不大於 `clientHeight`、頂列元素不超出底緣、品牌與連結單行、W ≤ 720 分列與 W > 720 同列。切換選單右緣與導覽列內容區（扣除 padding）右緣相差不超過 1px。對照組：移除換行樣式、把第二列改為靠左，各自須失敗。
    - 區域外觀（AREA-LAYOUT-001、AREA-SWITCH-006）：以計算樣式與可見文字逐條斷言兩個 Scenario 的背景色、4px 色條、白底導覽列與觸發按鈕文字。
    - 海報頁（POSTER-011，W = 320）：先確認清單含 500 字元無斷點網址的列恰 1 個；斷言頁面 `scrollWidth` 不大於 `clientWidth`、對話框四邊都在視窗內、原因欄位與兩個按鈕完整可見，且其中心點以 `elementFromPoint` 命中自身或其子元素。對照組：分別移除清單容器的捲動樣式、把對話框固定為 600px 寬，各自須失敗。
    - 另實際走一次下架、買家端看不到海報、恢復、買家端看到海報，以頁面文字與資料庫核對。
  - 紀錄（量測輸出原文）：
- [ ] 3.3 待辦：在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的站外圖片項目下註記海報下架已完成，並新增「主辦方活動列表顯示海報已下架與原因」；`docs/todo/2026-11-02-deployment-prerequisites.md` 加上回滾前處理已下架海報與升回新版後寫回網址的步驟（TDD：N/A，文件）
- [ ] 3.4 全套驗證（TDD：N/A），並涵蓋 delta 沿用的既有 Scenario（QC-EVT-INV-001～004、QC-TTL-001～004、QC-INV-CANCEL-001～006、QC-FAIL-001～003、QC-EVT-VER-001～005、EVT-DETAIL-001～008、AWU-GUARD-002、003、007、008、AWU-AREA-NAV-OVERFLOW-002、AWU-WRITE-UNKNOWN-001～005、ORG-SUSPEND、BS-010）：`docker compose exec -T api dotnet test`、`npx vitest run`、`npx vue-tsc -b --noEmit`、`npx eslint .`、`npm run test:bundle`（BS-001～004）、`openspec validate event-poster-takedown --strict`、`bash scripts/check-doc-paths.sh`
  - 紀錄：
