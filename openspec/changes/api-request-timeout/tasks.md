# Tasks

> 所有指令在容器內執行。證據一律貼原文（每個失敗測試的名稱與訊息、`Test Files` 與 `Tests` 摘要行、還原驗證輸出）。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯或環境錯誤：先建立只有型別與既有行為的骨架（`RequestTimeoutError` 類別存在但沒有人拋出、`toWriteErrorMessage` 直接回傳 `toErrorMessage`、`unknown-result` 只加入型別與空白文字），讓測試可執行，再取得 RED。

## AC 與測試對應

測試檔縮寫（皆在 `web/src/`）：HC＝`api/httpClient.test.ts`、AU＝`stores/auth.test.ts`、ER＝`utils/errors.test.ts`、VL＝`pages/admin/VenueListPage.test.ts`、EDP＝`pages/buyer/EventDetailPage.test.ts`、ODP＝`pages/buyer/OrderDetailPage.test.ts`、RN＝`pages/buyer/RealNamePage.test.ts`、RG＝`pages/buyer/RegisterPage.test.ts`、LG＝`pages/buyer/LoginPage.test.ts`、TRO＝`utils/ticketRedemptionOutcome.test.ts`、URS＝`composables/useRedemptionScanner.test.ts`、RSP＝`pages/admin/RedemptionScannerPage.test.ts`、RSR＝`pages/admin/RedemptionScannerPage.realName.test.ts`、EC＝`pages/admin/EventCreatePage.test.ts`、AO＝`pages/admin/AdminOrganizersPage.test.ts`、OA＝`pages/organizers/OrganizerApplyPage.test.ts`、MO＝`pages/organizers/MyOrganizersPage.test.ts`。

「四種結果不明」指 `RequestTimeoutError`、`TypeError('Failed to fetch')`、`ApiError(502)`、`ApiError(504)`；「仍為失敗」指 400、409、500、503。

| AC | 測試 | 任務 |
| --- | --- | --- |
| WRT-TIMEOUT-001、002 | HC：假計時器，GET 於 29,999ms 仍未結束、30,000ms 以 `RequestTimeoutError` 結束；POST、PUT、PATCH、DELETE 各一組，89,999／90,000ms；`fetch` 只呼叫一次 | 1.1 |
| WRT-TIMEOUT-003 | HC：標頭已到、內容停住，JSON（`request`）與二進位（`requestBlob`）各一組；標頭於第 20 秒到達時仍在第 30 秒結束 | 1.1 |
| WRT-TIMEOUT-004、005 | HC：409 內容停住得到 `ApiError(409)`；401 內容停住後換發一次並重送 | 1.1 |
| WRT-TIMEOUT-006、007 | HC：20 秒 401＋換發＋重送 20 秒成功；重送逾時不再換發或重送 | 1.1 |
| WRT-TIMEOUT-008 | HC：換發處理回傳 `false` 時以原 401 結束、不重送；AU：`refreshSession` 的換發 API 以 `RequestTimeoutError` 失敗時清除登入狀態並回傳 `false` | 1.1 |
| WRT-TIMEOUT-009 | HC：成功與失敗後 `vi.getTimerCount()` 為 0 | 1.1 |
| WRT-SIGNAL-001、002 | HC：等待回應中、讀成功內容中、讀錯誤內容中取消，皆得到呼叫端的原因；401 內容讀取中取消時不換發；有 `signal` 但未取消時仍逾時；已逾時後才取消不影響結果 | 1.1 |
| WRT-MESSAGE-001、002 | ER：`toErrorMessage` 對逾時加說明、對網路錯誤與 `ApiError` 不變；VL：展開座位圖逾時後載入文字消失、顯示說明與重試、重試成功顯示座位 | 1.2 |
| WRT-UNKNOWN-001、002 | ER：`toWriteErrorMessage` 與 `isUnknownResult` 對四種結果不明與仍為失敗逐一斷言 | 1.2 |
| BW-ORDER-UNKNOWN-001、002 | EDP：四種結果不明各一組，1 個座位被移除、1 個保留，退回選位步驟，完整訊息一致且只下單一次；計數票降量也接說明；沒有失效時只有前句；500 仍顯示既有失敗訊息 | 2.1 |
| BW-ORDER-UNKNOWN-003 | EDP：重新查詢為 `NotJoined`、`Expired`、`Waiting` 時訊息在頁首、沒有到期訊息；仍為 `Admitted` 時訊息在結帳列，之後歸零查得 `Expired` 仍顯示到期訊息；重新查詢排隊狀態失敗、之後查得 `Expired` 時不顯示到期訊息 | 2.1 |
| BW-ORDER-UNKNOWN-004 | EDP：離頁中逾時，`ElMessage` 為前句、不導頁；離頁後失敗時留在本頁且結帳列有訊息 | 2.1 |
| BW-ORDER-UNKNOWN-005 | EDP：重新載入失敗，已選內容、頁首錯誤與「重試」、結帳列訊息並存 | 2.1 |
| BW-ORDER-UNKNOWN-006 | EDP：重新載入失敗後按「重試」成功且座位失效時，仍為未收到結果的訊息並接移除說明、沒有「請重新選擇」；沒有失效時訊息不變；重試再失敗後再重試仍延續；重試後改為加入排隊畫面時訊息在頁首；按「下一步」後再遇一般失敗與重試，顯示既有失效說明 | 2.1 |
| BW-KEEP-004、005 | EDP：既有測試沿用（一般失敗用 500）；結果不明由 BW-ORDER-UNKNOWN-001、005 涵蓋 | 2.1 |
| BW-QUEUE-UNKNOWN-001、002、003 | EDP：四種結果不明＋`Waiting`、`Admitted` 不顯示錯誤，`Waiting` 開始輪詢；`NotJoined`、查詢失敗顯示訊息、換發並清空驗證碼、只加入一次；模式已關閉時開放選位、沒有錯誤；500 仍顯示「加入排隊失敗」類訊息 | 2.2 |
| BW-PENDING-UNKNOWN-001～005 | ODP：確認與取消各以四種結果不明＋目標狀態、`Pending`、查詢失敗、其他終態斷言訊息、成功提示與按鈕，付款或取消 API 只呼叫一次；500＋`Paid` 仍顯示失敗訊息 | 2.3 |
| BW-RN-PAGE-013、014 | RN：四種結果不明＋已登記（帶 `redirect` 也不導頁）、未登記、查詢失敗；輸入保留、只送一次 | 2.4 |
| BW-AUTH-UNKNOWN-001、002 | RG、LG：四種結果不明的訊息、驗證碼清空並換發、其他欄位保留、不導頁，註冊／登入 API 只呼叫一次；500 維持既有訊息且不換發 | 2.4 |
| BW-AUTH-UNKNOWN-003、004 | AU：`login` 的個人資料查詢逾時與 500 時丟出原錯誤，Access Token、會員與已存的 Refresh Token 皆清除；個人資料查詢完成前不寫入新的 Refresh Token；LG：登入 API 成功、個人資料查詢逾時的訊息、換發與不導頁（使用真實 store） | 2.4 |
| ADMIN-REDEEM-SCAN-UNKNOWN、ADMIN-REDEEM-MANUAL-UNKNOWN、AWU-REDEEM-RN-UNKNOWN | TRO：四種結果不明為 `unknown-result`，500、503、其他 400 為 `system-error`；RSP：訊息、`role="alert"`、按鈕、警示樣式；掃描與手動輸入各一組，經過 60 秒核銷 API 仍只呼叫一次；手動輸入按「繼續手動輸入」後顯示手動輸入表單且 Ticket ID 仍在，成功與已核銷過時維持清空並回到相機；RSR：確認核銷結果不明關閉面板並顯示訊息，60 秒後仍只送出一次，掃描進入者按繼續後恢復掃描、手動進入者回到表單並保留 Ticket ID | 3.1 |
| ADMIN-REDEEM-UNKNOWN-STAY | URS：60 秒後仍為 `result`；切背景再回前景 60 秒後仍在；背景中完成、回前景後仍在；按繼續後恢復掃描且可再核銷同一張；`system-error` 仍於 4 秒後恢復 | 3.1 |
| AWU-WRITE-UNKNOWN-001 | EC：四種結果不明的訊息、輸入保留、不導頁、只呼叫一次；500 維持既有訊息 | 3.2 |
| AWU-WRITE-UNKNOWN-002 | OA：同上，且不嘗試自動切換 | 3.2 |
| AWU-WRITE-UNKNOWN-003 | AO：核准與駁回各一組，重新查詢清單後以警告提示，審核 API 只呼叫一次；清單查詢也失敗時提示與載入錯誤並存；409 維持既有訊息 | 3.2 |
| AWU-WRITE-UNKNOWN-004 | MO：訊息、不導頁、登入內容不變，切換 API 只呼叫一次；403 維持既有訊息 | 3.2 |
| MODIFIED Requirement 的既有 scenario | 既有測試沿用，不得刪改斷言；例外：以網路錯誤斷言「失敗」文字的案例依新規格改為結果不明，逐一列在該 task 證據 | 各 task |

## 1. 請求層

- [ ] 1.1 `httpClient.ts`：`RequestTimeoutError` 與 `withTimeout`（決策 1、2）。預期 RED：請求在 30／90 秒後仍未結束。GREEN：`docker compose exec -T web npx vitest run src/api/httpClient.test.ts src/stores/auth.test.ts`。防禦分支：呼叫端傳入已中止的 `signal`、內容讀取中逾時、逾時與取消先後。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：
- [ ] 1.2 `errors.ts`：逾時訊息、`toWriteErrorMessage`（決策 3），並以場館管理驗證畫面。預期 RED：訊息沒有逾時說明。GREEN：`npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts`。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：

## 2. 買家端

- [ ] 2.1 下單結果不明（決策 4）。預期 RED：顯示「下單失敗…」。GREEN：`npx vitest run src/pages/buyer/EventDetailPage.test.ts`。防禦分支：離頁、重新載入失敗後重試、停售、重新載入後沒有結帳列。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：
- [ ] 2.2 加入排隊結果不明（決策 6）。預期 RED：顯示「加入排隊失敗」且沒有重新查詢。GREEN：同 2.1。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：
- [ ] 2.3 付款與取消結果不明（決策 5）。預期 RED：已付款仍顯示「確認付款失敗」。GREEN：`npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts`。防禦分支：操作途中切換訂單或離頁不顯示訊息。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：
- [ ] 2.4 實名、註冊、登入結果不明（決策 7）。預期 RED：顯示「實名登記失敗」「註冊失敗…」「登入失敗…」。GREEN：`npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts`。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：

## 3. 後台與主辦方

- [ ] 3.1 核銷結果不明（決策 8）。預期 RED：結果為 `system-error`，4 秒後自動恢復。GREEN：`npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage`。防禦分支：背景中完成、離頁後才回應、未預期例外仍為系統錯誤。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：
- [ ] 3.2 建立活動、申請／審核／切換主辦方結果不明（決策 9）。預期 RED：顯示各自的失敗文字。GREEN：`npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers`。
  - RED：
  - GREEN：
  - 還原驗證與 mutation：
  - 重構：

## 4. 收尾

- [ ] 4.1 全套檢查：`npx vitest run`、`npx vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate --specs`、`openspec validate api-request-timeout`、`bash scripts/check-doc-paths.sh`，貼原文。
  - 結果：
- [ ] 4.2 真實瀏覽器驗證（claude-in-chrome，正式的 `httpClient` 與真實計時）：以頁內攔截 `fetch` 讓指定請求不回應，確認活動頁查詢約 30 秒後顯示逾時說明與「重試」、重試成功；下單約 90 秒後顯示結果不明訊息、送出按鈕恢復；確認付款在後端已完成但回應遺失時顯示已付款。數字以頁面文字與 DB 核對。
  - 結果：
- [ ] 4.3 hardener 最終檢查：套用 `.claude/skills/hardener/SKILL.md`；缺少的防禦分支先補 RED 再修改。
  - 結果：
- [ ] 4.4 審查：依序 `strict-reviewer` 與全新的對抗式 subagent，修正到兩者都沒有 blocking；每輪 verdict 記錄於此。
  - 結果：
