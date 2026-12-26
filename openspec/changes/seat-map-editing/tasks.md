每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端：編輯規則

- [ ] 1.1 `SeatMap` 的整張取代與補排（SME-REPLACE-001、002、005；SME-ROW-001～003）
  - 測試：`SeatMapTests` 斷言保留的 Id、移除、新增、清除排、版本加 1；重複組合、已有排、不屬於該座位圖、空白或過長的排丟例外且內容與版本不變。`SeatPlacementImmutabilityTests` 不修改且仍通過。
  - 預期 RED：空殼沒有改變座位。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 EF 對映、migration 與 Repository（SME-QUERY-001、002、005；SME-REPLACE-006）
  - 測試：`ProjectC.Infrastructure.Tests`（Testcontainers）斷言取代與補排後重新讀回的內容、50,000 席取代、分頁排序與序號、版本鎖定讀取沒有交易時拋例外、是否已有活動使用。Migration 以容器內 `dotnet ef migrations add` 產生，確認只新增 `Version`（`Seat.Id` 改為 `ValueGeneratedNever()` 只影響快照），且沒有待產生的模型變更。
  - 預期 RED：查詢空殼回傳空頁；`RowLabel` 的修改未寫入。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 整張取代 Handler 與驗證（SME-REPLACE-001～005；SME-CONCURRENCY-001、004、005）
  - 測試：`ProjectC.Application.Tests` 斷言檢查順序、三種 `409`（版本、使用中、重複）各自的中文訊息、各拒絕情境不提交、超過上限只有一項錯誤、日誌內容、傳遞 `CancellationToken`。
  - 預期 RED：Handler 空殼沒有更新座位圖。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 補排 Handler 與驗證（SME-ROW-001～005；SME-CONCURRENCY-001、004、005）
  - 測試：同 1.3，另斷言不屬於該座位圖優先於已有排、同一座位重複回 `Validation`、整批不變。
  - 預期 RED：Handler 空殼沒有更新座位圖。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.5 清單與明細 Handler（SME-QUERY-001～004）
  - 測試：`ProjectC.Application.Tests` 斷言欄位對應、分頁參數錯誤、找不到。
  - 預期 RED：空殼回傳空頁。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 後端：端點與競態

- [ ] 2.1 `SeatMapsController`（SME-QUERY-001～005、SME-REPLACE-001～005、SME-ROW-001～005、SME-CONCURRENCY-005、SME-AUTHZ-001；RBL-016、017）
  - 測試：`ProjectC.WebApi.Tests` 以 HTTP 與真實資料庫驗證狀態碼、`title`、權限（四個端點各三種身分）、本文上限；SME-ROW-001 以實際下單付款後的訂單明細與活動座位查詢斷言排，並比對補排前後的分區代碼、座位編號、座位狀態與票券皆不變；查詢次數（SME-QUERY-005）以 `TestSupport/QueryCountingInterceptor.cs` 比較 1 張與 3 張時的命令數，並斷言清單查詢沒有逐列讀取座位（檢查命令文字為彙總）。本文上限的 `413` 以真實 Kestrel 驗證（擴充 `RequestBodyLimitsKestrelTests`）。
  - 預期 RED：端點回 `404`。
  - 同步更新 `ServiceRegistrationSnapshot.baseline.txt`、路由慣例測試涉及的清單與 `docs/api-conventions.md` 的分頁「已套用」清單與排序例外。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 建立活動時確認座位圖版本（EVT-CREATE-010；SME-REPLACE-007；SME-CONCURRENCY-002、003）
  - 測試：`CreateEventHandlerTests` 斷言版本不同時回 `Conflict`、不新增也不提交；`ProjectC.WebApi.Tests` 以真實資料庫控制先後：建立活動持有鎖時送出整張修改、編輯持有鎖時建立活動，斷言等待後的結果與座位一一對應；兩個整張修改並行時恰一個成功。交錯一律強制：由測試的獨立交易先持有座位圖列的 `FOR UPDATE`，依序送出請求，輪詢 `pg_stat_activity` 確認前一個已在等待後才送下一個，全部等待後才釋放，等不到即判定失敗。
  - 預期 RED：版本不同仍建立活動。`mutate`：把 `FOR UPDATE` 與 `FOR SHARE` 各自移除，應使對應測試失敗；移除 `FOR SHARE` 時只有「編輯先持有鎖」的案例會失敗，另一案例仍被外鍵的鎖擋住，屬預期。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 前端

- [ ] 3.1 API 模組與型別
  - 重新啟動 `api` 後執行 `docker compose exec -T web npm run generate:api-types`；新增 `web/src/api/seatMaps.ts` 與測試（方法、路徑、本文、分頁參數）。
  - 預期 RED：空殼沒有送出請求。
  - 紀錄（RED／GREEN／重構）：
- [ ] 3.2 編輯草稿純函式 `utils/seatMapEdit.ts`（AWU-SEATMAP-EDIT-003～007、015～018）
  - 測試：介面到不了的情況（例如 50,001 席、超長文字）以模擬明細或純函式測試；設定排（固定名稱、每 N 席、略過已有排）、改分區名稱、刪除範圍、新增批次、儲存前檢查的每一種情況、新增／修改／刪除席數、單席修改與刪除、補排的差異清單。
  - 預期 RED：空殼回傳原草稿。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.3 路由與守衛（AWU-GUARD-001、004、005；BS-005、BS-014）
  - 測試：`router/index.test.ts`、`router/lazyRoutes.test.ts` 更新為 22 個延遲載入元件與 23 筆對照。
  - 預期 RED：`/platform/seat-maps` 被導向首頁（未知網址）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.4 平台管理導覽列第三個項目（AWU-PLATFORM-NAV-001～003）
  - 測試：`PlatformLayout.test.ts` 斷言三個項目的順序與路徑；開啟編輯頁時「座位圖管理」為目前項目。
  - 預期 RED：只有兩個項目。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.5 座位圖管理清單與編輯頁（AWU-SEATMAP-EDIT-001～013、015～018）
  - 測試：新增 `SeatMapManagementPage.test.ts`、`SeatMapEditPage.test.ts`，每個 Scenario 至少一個案例。實作前先以 `emil-design-eng` 檢查鎖定狀態與確認對話框的呈現。
  - 預期 RED：頁面空殼沒有清單與編輯操作。
  - `mutate`：拿掉離開確認、把補排改為送出全部座位，各自應使 012、008 失敗；拿掉儲存前檢查應使 015 失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 4. 收尾

- [ ] 4.1 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：
- [ ] 4.2 真實瀏覽器驗證（AWU-AREA-NAV-OVERFLOW-001、AWU-SEATMAP-EDIT-014；TDD：N/A，jsdom 不計算版面）
  - 前置：在開發資料庫套用 migration。
  - 替代驗證：頁內量測腳本，隱藏捲軸使 media query 寬度等於 W；選擇器命中數不符、前置資料不存在或任一斷言不符即失敗。
    - 導覽列：逐條量測 AREA-NAV-OVERFLOW-001 的寬度、頁面、30 字元會員名稱與全部斷言，三個選單項目皆完整可見。對照組：加大選單內距後須失敗。
    - 編輯頁（W = 320）：先確認明細為 50,000 席；斷言頁面 `scrollWidth` 不大於 `clientWidth`、每個操作欄位與按鈕的左右緣在視窗內、座位表資料列為 1 至 100 列。對照組：移除座位表容器的捲動樣式後須失敗。
    - 另實際走一次補排（買家端看得到排）與 50,000 席的整張修改，以頁面文字與資料庫核對；記錄整張修改從送出到回應的秒數，30 秒以上即失敗。
  - 紀錄（量測輸出原文）：
- [ ] 4.3 待辦：勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的「既有座位圖沒有編輯端點」，並在 `docs/todo/2026-11-02-deployment-prerequisites.md` 加上升級完成前不可使用編輯功能與其後果（可能建出缺少座位的活動）（TDD：N/A，文件）
- [ ] 4.4 全套驗證（TDD：N/A），並涵蓋 delta 沿用的既有 Scenario（EVT-CREATE-001～009、EVT-TICKET-001～008、AWU-GUARD-002、003、007、008、AWU-AREA-NAV-OVERFLOW-002、BS-010）：`docker compose exec -T api dotnet test`、`npx vitest run`、`npx vue-tsc -b --noEmit`、`npx eslint .`、`npm run test:bundle`（BS-001～004）、`openspec validate seat-map-editing --strict`、`bash scripts/check-doc-paths.sh`
  - 紀錄：
