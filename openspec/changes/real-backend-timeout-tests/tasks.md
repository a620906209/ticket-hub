證據貼原文。執行腳本的 task 依序：寫測試取得 RED、最小實作、GREEN。瀏覽器測試驗證既有行為，沒有自然的 RED（design 決策 10），改以 `bash scripts/verify-test-evidence.sh mutate` 一次改壞一處產品程式，確認測試因該行為而失敗，再還原。還原驗證（`restore`）全部 N/A：本 change 不改產品程式。

腳本自我測試命令：`bash scripts/tests/run-real-backend-tests.test.sh`，GREEN 為全部 PASS、結束碼 0；有失敗時最後單獨輸出一行 `  N failed`，`verify-test-evidence.sh mutate` 才能判定。瀏覽器測試命令：`bash scripts/run-real-backend-tests.sh <組別>`，GREEN 為全部通過、沒有略過、結束碼 0。

## 1. 執行腳本

- [ ] 1.1 組別檢查與前置檢查（RBT-RUN-002、RBT-RUN-003 的缺少瀏覽器）
  - 測試：以假的 `docker`、`npm` 記錄呼叫。不存在的組別結束碼非 0、列出四個組別，且沒有呼叫 docker；Docker 無法使用、缺 `web/node_modules`、缺 Chromium 各自結束碼非 0 並指出原因，且沒有建立環境與鎖。
  - 先建立只印出用法並回 0 的腳本骨架。預期 RED：錯誤組別回 0。
  - 實作：design 決策 1 步驟 1。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.2 已有同名環境或另一次執行時拒絕（RBT-ENV-004）
  - 先建立最小流程骨架：`build`、migration、`up`、執行 Playwright、正常結束時 `down -v`，任一步失敗就以非 0 結束；沒有鎖、殘留檢查、就緒檢查與中斷處理。骨架只供取得 RED，不算完成。
  - 測試：分別只剩容器、網路、資料卷時都以非 0 結束碼拒絕並顯示清除方式，且從未呼叫 `down`、`unpause`、`up`、`build`；查詢指令失敗時也以非 0 結束碼拒絕。這些情況只移除自己建立的鎖。
  - 測試：假的 `docker` 讓第一次執行停在 `build`，此時沒有任何專案資源；啟動第二次，斷言第二次以非 0 結束碼拒絕並顯示清除方式，沒有呼叫 `build`、`up`、`unpause`、`down`，也沒有移除鎖。放行後第一次正常完成，鎖在 `down` 之後才移除。鎖因其他原因建立失敗時同樣拒絕，並顯示該原因。
  - 測試：清除方式包含提醒、三個指令與產物目錄路徑，compose 檔為絕對路徑，移除鎖的指令帶 `-v`。
  - 預期 RED（對骨架）：有殘留資源時仍繼續執行；第二次執行沒有被拒絕，並呼叫 `build` 與 `down`；沒有顯示清除方式。
  - 實作：design 決策 1 步驟 2～3，以及鎖的取得與移除（正常結束時在 `down` 之後以 `docker container rm -v` 移除）；拒絕時不執行環境清除。失敗、中斷與清除失敗的處理留給 1.3，不在此提前實作。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.3 就緒檢查、失敗與中斷時的恢復與清除（RBT-CLEAN-001／002、RBT-ENV-003、RBT-RUN-001、RBT-RUN-003）
  - 測試：成功、建置失敗、migration 失敗、服務未就緒、測試失敗、收到 INT 與 TERM 時，都依序 `unpause`、`down -v`、刪除測試產物目錄、移除鎖；`unpause` 失敗仍執行 `down`；除成功外，每一種情況即使清除成功，結束碼都非 0，輸出並指出是哪一步失敗或已中斷；測試通過但 `down` 失敗時結束碼非 0、保留鎖並顯示清除方式；測試通過但產物目錄刪除失敗時結束碼非 0；機密缺少或為空時在建置前失敗；就緒檢查請求的是 `api` 的埠而不是 `web`，`api` 未就緒但 `web` 回 200 時仍判定未就緒，`web` 的 `/api/events` 回 HTML 時判定失敗；指定組別正確傳給 Playwright；所有 compose 呼叫都帶固定的專案名與檔案。等待就緒的上限可用環境變數縮短，供測試使用。
  - 預期 RED（對 1.2 完成後的腳本）：失敗或中斷後沒有呼叫 `unpause` 與 `down`，鎖仍在；`down` 失敗時沒有顯示清除方式；結束後產物目錄仍在；服務未就緒仍執行 Playwright；機密缺少或為空仍開始建置；沒有指出失敗的步驟。
  - 骨架已滿足的斷言（失敗時結束碼非 0、`down` 失敗時保留鎖、組別傳遞、compose 固定參數）沒有自然的 RED，不得記為 RED；GREEN 後以 `verify-test-evidence.sh mutate` 各改壞一次證明會失敗，其中一次必須是「清除成功後改回 0」。
  - 實作：design 決策 1 步驟 4 的其餘部分（EXIT／INT／TERM、`unpause`、產物目錄刪除、清除失敗）與步驟 5～6 的就緒檢查、機密檢查及失敗步驟輸出；機密隨機產生，只以環境變數傳入，不使用 `set -x` 與 `compose config`。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.4 把腳本自我測試加入 CI 的 docs job
  - TDD：N/A（CI 設定）。驗證：在 Linux 容器內執行同一指令通過；確認 job 沒有加入四組瀏覽器測試。
  - 紀錄：

## 2. 環境與測試骨架

- [ ] 2.1 compose 檔與延長逾時的 nginx 設定（RBT-ENV-001／004）
  - 實作：design 決策 1～3。
  - TDD：N/A（環境設定）。驗證：開發環境執行中時啟動並清除一次，前後比對開發環境各容器的 ID、啟動時間、`RestartCount` 與暫停狀態不變，且測試環境沒有加入 `projectc_default`；開發資料庫各資料表的筆數，以及 `pg_stat_user_tables` 的新增、更新、刪除累計數前後相同，且查不到這次測試專用的 Email 網域（期間不操作開發環境；背景清理造成的差異須逐筆說明，不可直接略過；比對用的指令與前後輸出都貼在紀錄，供 7.3 重複使用）；`web` 內的 nginx 設定與 `deploy/nginx/default.conf` 相同；`nginx -T` 顯示只有 `web-direct` 有 `proxy_read_timeout 180s`；暫停 `api` 後，`web` 約 60 秒回 504，`web-direct` 在 100 秒時仍在等待。
  - 驗證同名拒絕與清除指令（RBT-ENV-004）：以真實 Docker 啟動環境並保持 `api` 暫停、鎖存在，再執行一次腳本，確認被拒絕且環境不變；移除鎖但保留環境，再執行一次，確認仍因殘留資源被拒絕、環境不變，且沒有留下新的鎖（環境不變以容器 ID 與暫停狀態前後比對）；重新建立鎖後，開一個沒有任何相關環境變數的新終端機，從其他目錄逐字貼上顯示的清除指令，確認全部成功且容器、網路、資料卷與鎖都沒有殘留。
  - 紀錄：
- [ ] 2.2 Playwright 設定、npm script 與略過偵測（RBT-ENV-002、RBT-RUN-003）
  - 先建立可執行的最小設定檔（尚無位址檢查與 reporter），避免 RED 只是找不到檔案。
  - 測試：新增 `scripts/tests/real-backend-playwright-config.test.sh`，直接執行 Playwright，加入 CI 的 frontend job（docs job 沒有安裝 Playwright）。沒有位址、位址為 `http://localhost:18080` 或外部主機時失敗並提到執行指令；以暫時目錄內含略過測試、或沒有測試的設定執行時失敗。
  - 預期 RED：有測試被略過時結束碼為 0；位址錯誤時仍開始執行。
  - 實作：design 決策 4；`vite.config.ts` 的 `exclude`、`tsconfig.browser.json` 的 `include`、`package.json` 的 script。
  - GREEN 另含：`npm --prefix web run lint`、`npm --prefix web run build`、`npm --prefix web run test` 通過，且 vitest 沒有執行新目錄。
  - 紀錄（RED／GREEN／重構）：
- [ ] 2.3 種子資料、登入與環境控制的共用程式（RBT-ENV-003）
  - 實作：design 決策 5「資料一致」與決策 9。暫停時一律以 `finally` 恢復。
  - 測試：煙霧測試建立一個買家、一個活動、一張待付款訂單，並以頁面與資料庫各讀到一次；另有六個故意失敗的案例：斷言失敗、登入表單的密碼欄填入失敗、密碼欄已填入時頁面層級的斷言失敗（例如標題）、密碼欄已填入時 locator 斷言失敗、帶 Token 的 API 請求失敗、migration 失敗。七種情況都以這次實際產生與取得的值（資料庫密碼、簽章金鑰、測試帳號密碼、Access Token、Refresh Token）逐一比對，執行腳本的完整輸出（含建置與啟動）都不得出現，且結束後測試產物目錄不存在。兩個密碼欄已填入的案例另外直接執行 Playwright、略過腳本的刪除：頁面層級的案例產物不得含密碼，移除 `PLAYWRIGHT_NO_COPY_PROMPT` 後必須含有，證明設定有作用；locator 的案例記錄產物是否含密碼，作為必須刪除目錄的依據。驗證後刪除這些產物。比對用的值只在這項驗證時寫入系統暫存目錄的檔案，比對後立即刪除，驗證失敗或中斷時也以 trap 刪除，不顯示內容；先放入一個已知值確認比對會失敗，避免假通過。
  - TDD：N/A（測試用程式，沒有獨立的產品行為）。
  - 紀錄：

## 3. 逾時

- [ ] 3.1 下單、付款、取消（RBT-TIMEOUT-001／002、RBT-CONSIST-001／002）
  - 測試：design 決策 5 斷言表中下單、付款、取消的每一列（含選位步驟、重新載入逾時後訊息仍在、「重試」可按、沒有成功或失敗文字）；付款與取消都在訂單詳情頁操作。
  - 測試：恢復後先確認「我的訂單」載入結束（列表或空狀態可見），再比對頁面與資料庫的筆數、狀態與品項數量，並依 design 決策 5「出票數」比對資料庫 `Tickets` 的實際列數（已付款等於購買張數，待付款與已取消為 0）。下單用沒有任何訂單的專用買家，只按一次「確認訂單」，資料庫與頁面的訂單筆數各自斷言不超過 1（RBT-CONSIST-001）。
  - 測試：design 決策 5「付款後的兩種實際結果」各一個情境，斷言再付款一次的結果，以及資料庫 `Tickets` 的實際列數等於購買張數。
  - mutation：`isUnknownResult` 不認前端逾時；重新查詢失敗時 `resolveUnknownResult` 改回成功訊息；「我的訂單」的訂單狀態顯示錯誤，與資料庫的比對失敗（RBT-CONSIST-001）；`ConfirmOrderHandler` 付款時多建立一張票，兩個付款固定情境都因 `Tickets` 列數不符而失敗，且「我的訂單」張數仍不變（RBT-CONSIST-002）。一次一個。
  - 紀錄（GREEN／mutation）：
- [ ] 3.2 其他 11 個操作（RBT-TIMEOUT-003／004／005）
  - 測試：design 決策 5 的表，每項寫死完整訊息，一次列出所有失敗項目；恢復後依訊息指示確認結果，並依 design 決策 5 的表逐項先取得後端實際狀態，再斷言畫面相同；11 項都必須執行到這個比對。
  - 測試：design 決策 5「其他 11 項未生效時再執行一次」，11 項逐一執行，每項都必須走到第二次執行並斷言成功、只生效一次；任一項沒有執行第二次即失敗。
  - 切換與審核主辦方的訊息會自動消失，須在出現當下記錄文字與時間；審核用「待審核清單也更新失敗」的那一則；建立場館以略過座位圖送出，座位圖用獨立的新增對話框。
  - mutation：`isUnknownResult` 不認前端逾時，輸出須逐項列出 11 個操作都失敗，證明每一項都有自己的斷言；`LoginPage.vue` 失敗後不解除送出中狀態，登入的第二次執行失敗（RBT-TIMEOUT-005）；`VenueListPage.vue` 的「座位數」多顯示 1，訊息斷言仍通過，只有建立座位圖的恢復後比對失敗（RBT-TIMEOUT-004）。分三次。
  - 紀錄（GREEN／mutation）：

## 4. 閘道 504

- [ ] 4.1 下單、付款、取消（RBT-GATEWAY-001／002／003）
  - 測試：與 3.1 相同的暫停流程與恢復後比對，改用 `web`；斷言收到 504、完整訊息、沒有該操作的成功或失敗文字，以及 design 決策 5 的時間（量的是訊息出現的時間）。付款的兩種實際結果與閘道無關，由 3.1 驗證，不重複。
  - mutation：`isUnknownResult` 不認 504。
  - 紀錄（GREEN／mutation）：

## 5. 重新查詢期間

- [ ] 5.1 時序控制與遮罩實測
  - 實作：design 決策 6 的扣住、放行、丟棄；超過 25 秒時以「時序問題」失敗；不提供改寫回應的功能。
  - 驗證：首次與重試兩套順序各以一個最小流程做到訊息在頂端且加入排隊畫面出現；以真實滑鼠座標點擊「加入排隊」與關閉鈕各一次，記錄是否有反應。
  - TDD：N/A（測試用程式）。
  - 紀錄（含遮罩實測結果）：
- [ ] 5.2 重新加入排隊（RBT-RELOAD-001：025-a～c）
  - 測試：025-c 斷言「沒有提示訊息」前，先離開活動頁、放行或中斷座位請求，待目的頁標題可見且載入結束後再等 2 秒。
  - mutation：`resolveUnknownOrderByJoining` 不作用。
  - 紀錄（GREEN／mutation）：
- [ ] 5.3 關閉訊息（RBT-RELOAD-002：026-a～d）
  - 測試：026-c 的否定斷言同 5.2。026-a、026-d 的下一筆請求在送達後端前中斷，座位仍可買，重新載入不會移除選擇，訊息只能來自這一筆的結果不明。
  - mutation：`dismissPageError` 不設定 `isUnknownReminderDismissed`（026-b、c、d 失敗）；`handleUnknownOrderResult` 不重設它（026-d 的下一筆訊息沒有出現），分兩次。
  - 紀錄（GREEN／mutation）：
- [ ] 5.4 結帳列又出現（RBT-RELOAD-003：027-a～c）
  - mutation：`showCheckoutMessage` 移回結帳列時不從頂端移除。
  - 紀錄（GREEN／mutation）：
- [ ] 5.5 加入排隊結果不明（RBT-RELOAD-004：028-a～d）
  - 測試：028-d 的下一筆請求在送達後端前中斷，先確認重新載入的排隊查詢已結束且仍為已入場，再丟棄加入的回應；否則以時序問題失敗。
  - mutation：`resolveUnknownOrderIfJoined` 不作用；加入確認時連下一筆的訊息也移除，分兩次。
  - 紀錄（GREEN／mutation）：

## 6. 海報下架

- [ ] 6.1 下架與恢復（RBT-POSTER-001／002）
  - 測試：design 決策 8；列表與詳情都檢查，對照活動的海報全程都在。
  - 列表與詳情的斷言獨立收集，一處失敗仍檢查另一處。斷言「不顯示海報」前，先確認該活動的標題可見且載入結束。
  - mutation：`GetEventsHandler` 下架時仍回傳海報網址（詳情取自同一份列表，只有這一處判斷），輸出須分別列出列表與詳情都失敗；`Event` 恢復海報時不清除下架時間，POSTER-002 失敗。分兩次。
  - 紀錄（GREEN／mutation）：

## 7. 文件與收尾

- [ ] 7.1 README 說明用途、指令、所需時間（以實測填寫）、前置需求與清除方式；在既有測試段落標明不進 CI
  - TDD：N/A（文件）。驗證：照 README 從頭執行一次；`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
- [ ] 7.2 更新來源待辦：四個項目依實測結果勾選並附日期與指令，沒有涵蓋的部分保留（包含取消訂單「實際已生效」「實際未生效」沒有各自的固定情境，只驗證恢復後一致）；5.1 確認遮罩擋住時，新增產品待辦
  - TDD：N/A（文件）。驗證：待辦的每一步都能對應到測試或「未涵蓋」；`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
- [ ] 7.3 全部四組連續執行兩次都通過，結束後沒有殘留容器、網路與資料卷，開發環境以 2.1 的方式前後比對不變；另在後端真的處於暫停時按 Ctrl+C 一次，結束碼非 0 且同樣沒有殘留（RBT-CLEAN-001）；輸出逐項列出每個測試的名稱與成敗（RBT-ENV-001、RBT-RUN-001）
  - TDD：N/A（整體驗證）。
  - 紀錄：
- [ ] 7.4 hardener 最終檢查：執行腳本與環境控制程式的參數檢查、失敗與中斷路徑、逾時、輸出遮蔽
  - 紀錄：

## Workflow follow-up

- 送審前靜態檢查：架構測試、`openspec validate`、`check-doc-paths.sh`、lint、build。
- `strict-reviewer` 與對抗式審查。
- commit、歸檔、合併依使用者指示。
