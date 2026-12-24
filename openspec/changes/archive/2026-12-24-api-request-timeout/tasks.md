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
| BW-ORDER-UNKNOWN-007 | EDP：重新載入失敗後畫面改為加入排隊，重試再失敗時「重試」仍在、頁首同時有載入失敗訊息與未收到結果的訊息且不重複累加；重試成功後「重試」與載入失敗訊息消失 | 4.5 |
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

- [x] 1.1 `httpClient.ts`：`RequestTimeoutError` 與 `withTimeout`（決策 1、2）。預期 RED：請求在 30／90 秒後仍未結束。GREEN：`docker compose exec -T web npx vitest run src/api/httpClient.test.ts src/stores/auth.test.ts`。防禦分支：呼叫端傳入已中止的 `signal`、內容讀取中逾時、逾時與取消先後。
  - RED：（在修改正式程式碼之前執行）
    ```text
    $ docker compose exec -T web npx vitest run src/api/httpClient.test.ts src/stores/auth.test.ts
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'GET' 在 30000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'POST' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PUT' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PATCH' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'DELETE' 在 90000 毫秒時才逾時，且不自動重送
    AssertionError: expected null to deeply equal { error: Any<RequestTimeoutError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001] 沒有指定 method 時視為 GET
    AssertionError: expected null to deeply equal { error: Any<RequestTimeoutError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-003] 第 20 秒收到標頭、'JSON' 內容停住時，仍在送出後 30 秒逾時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-003] 第 20 秒收到標頭、'二進位' 內容停住時，仍在送出後 30 秒逾時
    AssertionError: expected null to deeply equal { error: Any<RequestTimeoutError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-004] 409 的內容停住時以狀態碼 409 結束，不視為逾時
    AssertionError: expected null to deeply equal { error: Any<ApiError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-005] 401 的內容停住時，到達上限後換發一次並重送
    AssertionError: expected null to deeply equal { value: { ok: true } }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-007] 重送的請求逾時後不再換發或重送
    AssertionError: expected null to deeply equal { error: Any<RequestTimeoutError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-008] 換發請求逾時時，原請求以 401 結束且不重送
    AssertionError: expected null to match object { error: { status: 401 } }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'成功'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'失敗'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'網路中斷'後沒有殘留的計時
    AssertionError: expected undefined to be an instance of AbortSignal
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 409 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected { …(1) } to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 401 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected null to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-002] 沒有取消時仍會逾時，逾時後才取消不影響結果
    AssertionError: expected null to deeply equal { error: Any<RequestTimeoutError> }
     Test Files  1 failed | 1 passed (2)
          Tests  18 failed | 33 passed (51)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/api/httpClient.test.ts src/stores/auth.test.ts
     Test Files  2 passed (2)
          Tests  51 passed (51)
    exit 0
    ```
  - 還原驗證與 mutation：第一次（「還原驗證 1.1」）stash push 後遇到 `.git/index.lock` 而中止（exit 2），沒有跑到測試，作廢；以下第一段是作廢紀錄原文，第二段是重跑。
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/api/httpClient.ts -- docker compose exec -T web npx vitest run src/api/httpClient.test.ts
    $ git stash push -u -- web/src/api/httpClient.ts
    Saved working directory and index state WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    fatal: Unable to create 'C:/AIArea/ProjectC/.git/index.lock': File exists.
    Another git process seems to be running in this repository, e.g.
    an editor opened by 'git commit'. Please make sure all processes
    are terminated then try again. If it still fails, a git process
    may have crashed in this repository earlier:
    remove the file manually to continue.
    exit 2
    ```
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/api/httpClient.ts -- docker compose exec -T web npx vitest run src/api/httpClient.test.ts
    $ git stash push -u -- web/src/api/httpClient.ts
    Saved working directory and index state WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ docker compose exec -T web npx vitest run src/api/httpClient.test.ts
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'GET' 在 30000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'POST' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PUT' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PATCH' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'DELETE' 在 90000 毫秒時才逾時，且不自動重送
    TypeError: any() expects to be passed a constructor function. Please pass one or use anything() to match any object.
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001] 沒有指定 method 時視為 GET
    TypeError: any() expects to be passed a constructor function. Please pass one or use anything() to match any object.
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-003] 第 20 秒收到標頭、'JSON' 內容停住時，仍在送出後 30 秒逾時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-003] 第 20 秒收到標頭、'二進位' 內容停住時，仍在送出後 30 秒逾時
    TypeError: any() expects to be passed a constructor function. Please pass one or use anything() to match any object.
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-004] 409 的內容停住時以狀態碼 409 結束，不視為逾時
    AssertionError: expected null to deeply equal { error: Any<ApiError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-005] 401 的內容停住時，到達上限後換發一次並重送
    AssertionError: expected null to deeply equal { value: { ok: true } }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-007] 重送的請求逾時後不再換發或重送
    TypeError: any() expects to be passed a constructor function. Please pass one or use anything() to match any object.
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-008] 換發請求逾時時，原請求以 401 結束且不重送
    AssertionError: expected null to match object { error: { status: 401 } }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'成功'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'失敗'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'網路中斷'後沒有殘留的計時
    AssertionError: expected undefined to be an instance of AbortSignal
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 409 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected { …(1) } to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 401 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected null to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-002] 沒有取消時仍會逾時，逾時後才取消不影響結果
    TypeError: any() expects to be passed a constructor function. Please pass one or use anything() to match any object.
     Test Files  1 failed (1)
          Tests  18 failed | 22 passed (40)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (a212d2099ed1e304cebeb80039204cd5272e9c2f)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/api/httpClient.test.ts

    == mutation 1.1①不清計時器
    mutation:     clearTimeout(timer) ->     void timer
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'成功'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'失敗'後沒有殘留的計時
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-009] 期限內'網路中斷'後沒有殘留的計時
    AssertionError: expected 1 to be +0 // Object.is equality
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '等待回應'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取成功內容'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 409 內容'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 401 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected 1 to be +0 // Object.is equality
     Test Files  1 failed (1)
          Tests  7 failed | 33 passed (40)
    結果：測試如預期失敗
    exit 0

    == mutation 1.1②寫入也用 30 秒
    mutation: : WRITE_TIMEOUT_MILLISECONDS, -> : QUERY_TIMEOUT_MILLISECONDS,
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'POST' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PUT' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'PATCH' 在 90000 毫秒時才逾時，且不自動重送
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-001][WRT-TIMEOUT-002] 'DELETE' 在 90000 毫秒時才逾時，且不自動重送
    AssertionError: expected { …(1) } to be null
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-008] 換發請求逾時時，原請求以 401 結束且不重送
    AssertionError: expected { error: ApiError: expired { …(2) } } to be null
     Test Files  1 failed (1)
          Tests  5 failed | 35 passed (40)
    結果：測試如預期失敗
    exit 0

    == mutation 1.1③錯誤內容停住視為逾時
    mutation: signal.aborted && !(error instanceof ApiError) -> signal.aborted
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-004] 409 的內容停住時以狀態碼 409 結束，不視為逾時
    AssertionError: expected { …(1) } to deeply equal { error: Any<ApiError> }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-005] 401 的內容停住時，到達上限後換發一次並重送
    AssertionError: expected { …(1) } to deeply equal { value: { ok: true } }
     Test Files  1 failed (1)
          Tests  2 failed | 38 passed (40)
    結果：測試如預期失敗
    exit 0

    == mutation 1.1④不理會呼叫端取消原因
    mutation: signal.aborted && signal.reason !== timeoutError -> false
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '等待回應'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取成功內容'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 401 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected { …(1) } to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 409 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected { …(1) } to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] 傳入時已取消，以呼叫端的原因結束
    AssertionError: expected RequestTimeoutError: 等候伺服器回應逾時 to be Error: 呼叫端取消 // Object.is equality
     Test Files  1 failed (1)
          Tests  5 failed | 35 passed (40)
    結果：測試如預期失敗
    exit 0

    == mutation 1.1⑤忽略呼叫端 signal
    mutation: options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal -> controller.signal
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '等待回應'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取成功內容'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 409 內容'時取消，立即以呼叫端的原因結束且不換發
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] '讀取 401 內容'時取消，立即以呼叫端的原因結束且不換發
    AssertionError: expected null to deeply equal { error: Error: 呼叫端取消 }
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > 呼叫端傳入取消訊號 > [WRT-SIGNAL-001] 傳入時已取消，以呼叫端的原因結束
    TypeError: Cannot read properties of null (reading 'error')
     Test Files  1 failed (1)
          Tests  5 failed | 35 passed (40)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。
- [x] 1.2 `errors.ts`：逾時訊息、`toWriteErrorMessage`（決策 3），並以場館管理驗證畫面。預期 RED：訊息沒有逾時說明。GREEN：`npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts`。
  - RED：（在修改正式程式碼之前執行）
    ```text
    $ docker compose exec -T web npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [WRT-MESSAGE-001] 座位清單查詢逾時後載入文字消失，說明逾時並可重試
    AssertionError: expected '載入座位清單失敗' to contain '載入座位清單失敗（等候伺服器回應逾時）'
     FAIL  src/utils/errors.test.ts > toErrorMessage > [WRT-MESSAGE-001] 逾時時在失敗說明後加上原因
    AssertionError: expected '載入座位清單失敗' to be '載入座位清單失敗（等候伺服器回應逾時）' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '逾時'視為結果不明，顯示專屬訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '網路中斷'視為結果不明，顯示專屬訊息
    AssertionError: expected '建立失敗' to be '未收到建立結果' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '502'視為結果不明，顯示專屬訊息
    AssertionError: expected 'Bad Gateway' to be '未收到建立結果' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '504'視為結果不明，顯示專屬訊息
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to be '未收到建立結果' // Object.is equality
     Test Files  2 failed (2)
          Tests  6 failed | 48 passed (54)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts
     Test Files  2 passed (2)
          Tests  54 passed (54)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/utils/errors.ts -- docker compose exec -T web npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts
    $ git stash push -u -- web/src/utils/errors.ts
    Saved working directory and index state WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ docker compose exec -T web npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts
     FAIL  src/utils/errors.test.ts > toErrorMessage > [WRT-MESSAGE-001] 逾時時在失敗說明後加上原因
    AssertionError: expected '載入座位清單失敗' to be '載入座位清單失敗（等候伺服器回應逾時）' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '逾時'視為結果不明，顯示專屬訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '網路中斷'視為結果不明，顯示專屬訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '502'視為結果不明，顯示專屬訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '504'視為結果不明，顯示專屬訊息
    TypeError: toWriteErrorMessage is not a function
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-002] 400 仍為失敗，顯示後端訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-002] 409 仍為失敗，顯示後端訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-002] 500 仍為失敗，顯示後端訊息
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-002] 503 仍為失敗，顯示後端訊息
    TypeError: toWriteErrorMessage is not a function
     FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [WRT-MESSAGE-001] 座位清單查詢逾時後載入文字消失，說明逾時並可重試
    AssertionError: expected '載入座位清單失敗' to contain '載入座位清單失敗（等候伺服器回應逾時）'
     Test Files  2 failed (2)
          Tests  10 failed | 44 passed (54)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (92dba0730357cda15e413afa1e7f01e383ff5cc8)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/utils/errors.test.ts src/pages/admin/VenueListPage.test.ts

    == mutation 1.2①寫入一律顯示失敗文字
    mutation: isUnknownResult(error) ? unknownResultMessage : toErrorMessage(error, fallback) -> toErrorMessage(error, fallback)
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '逾時'視為結果不明，顯示專屬訊息
    AssertionError: expected '建立失敗（等候伺服器回應逾時）' to be '未收到建立結果' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '網路中斷'視為結果不明，顯示專屬訊息
    AssertionError: expected '建立失敗' to be '未收到建立結果' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '502'視為結果不明，顯示專屬訊息
    AssertionError: expected 'Bad Gateway' to be '未收到建立結果' // Object.is equality
     FAIL  src/utils/errors.test.ts > 寫入結果 > [WRT-UNKNOWN-001] '504'視為結果不明，顯示專屬訊息
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to be '未收到建立結果' // Object.is equality
     Test Files  1 failed | 1 passed (2)
          Tests  4 failed | 50 passed (54)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 2. 買家端

- [x] 2.1 下單結果不明（決策 4）。預期 RED：顯示「下單失敗…」。GREEN：`npx vitest run src/pages/buyer/EventDetailPage.test.ts`。防禦分支：離頁、重新載入失敗後重試、停售、重新載入後沒有結帳列。
  - RED：（在修改正式程式碼之前執行）。2.1 與 2.2 同一輪。調整的既有測試（`EventDetailPage.test.ts`，原本以非 `ApiError` 代表「下單失敗」，新規格下屬於結果不明）：`[BW-DETAIL-004]` 下單座位被搶改用 `ApiError(409)`，斷言由「下單失敗」改為「A 區 1 號已無法購買，已從選擇中移除」；`mountWithPageAndActionErrors`、`[BW-FLOW-003] (h)`、座位方向鍵 `(d)` 由 `new Error` 改為 409；`reloadSeatsByFailedOrder` 改為 `ApiError(500, null)`。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'逾時'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'連線失敗'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇 A 區 1 號已無法購…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Admitted'）
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'NotJoined'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'查詢失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  29 failed | 274 passed (303)
    ```
  - GREEN：第一段為首次通過，第二段為移除冗餘清除後重跑。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     Test Files  1 passed (1)
          Tests  303 passed (303)
    exit 0
    ```
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     Test Files  1 passed (1)
          Tests  305 passed (305)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'逾時'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'連線失敗'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇 A 區 1 號已無法購…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Admitted'）
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'NotJoined'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'查詢失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  29 failed | 274 passed (303)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (ac388bdea2d3608f12f45d144b8a9646cc8f68c8)
    exit 0
    ```
    ```text
    == mutation mutation 2.1①不設 isAdmissionUsedByOrder
    mutation:   isOrderResultUnknown = true
      isAdmissionUsedByOrder = true
     ->   isOrderResultUnknown = true

     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
     Test Files  1 failed (1)
          Tests  3 failed | 300 passed (303)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.1②查得 Admitted 不恢復
    mutation: if (latestStatus.status === 'Admitted') isAdmissionUsedByOrder = false -> 
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 302 passed (303)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.1③重試不沿用結果不明
    mutation: if (isOrderResultUnknown) { -> if (false) {
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  3 failed | 300 passed (303)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.1⑤沒有結帳列時仍寫結帳列
    mutation: if (event.value === null || showJoinPrompt.value || showQueueWaiting.value) { -> if (event.value === null) {
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 299 passed (303)
    結果：測試如預期失敗
    exit 0

    == mutation 2.1④（重做）送出訂單時不清除結果不明旗標
    mutation:   isOrderResultUnknown = false
      try { ->   try {
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterBuyerMovedOnToAnotherOrder_ShowsNormalInvalidSelections
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 304 passed (305)
    結果：測試如預期失敗
    exit 0
    ```
    先前的 2.1④ 沒有任何測試失敗（實際只改到三處清除中的一處，三處互相遮蔽），原文如下。該旗標只有 `handleRetryLoad` 會讀，`handleJoinQueue`、`handleNextStep` 的清除是冗餘，已移除，保留送出訂單處的清除，上面的「2.1④（重做）」證明移除它會失敗。
    ```text
    == mutation mutation 2.1④下一步與送出都不清除旗標
    mutation:   actionErrorMessage.value = ''
      isOrderResultUnknown = false
      try { ->   actionErrorMessage.value = ''
      try {
     Test Files  1 passed (1)
          Tests  303 passed (303)
    結果：測試仍通過，證據不成立
    ```
  - 移除冗餘清除後重跑的還原驗證與 mutation（上方①②③⑤是移除前的結果）：

    ```text
    == 還原驗證 2.1／2.2（移除冗餘清除後重跑）
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'逾時'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'連線失敗'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇 A 區 1 號已無法購…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Admitted'）
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'NotJoined'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'查詢失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoinedAfterExpiry_DropsOldExpiredPrompt
    AssertionError: expected '加入排隊失敗（等候伺服器回應逾時）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     Test Files  1 failed (1)
          Tests  30 failed | 275 passed (305)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (b576517ae0a9d75fae371a3f83d1e1e90b9f71f6)
    exit 0
    == mutation 2.1①（移除冗餘清除後重跑）
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from   isOrderResultUnknown = true
    mutation:   isOrderResultUnknown = true
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    AssertionError: expected '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' not to contain '入場資格已到期，請重新加入排隊'
     Test Files  1 failed (1)
          Tests  3 failed | 302 passed (305)
    結果：測試如預期失敗
    exit 0
    == mutation 2.1②（移除冗餘清除後重跑）
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from if (latestStatus.status === 'Admitted') isAdmissionUsedByOrder = false --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation: if (latestStatus.status === 'Admitted') isAdmissionUsedByOrder = false ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected '' to be '入場資格已到期，請重新加入排隊' // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 303 passed (305)
    結果：測試如預期失敗
    exit 0
    == mutation 2.1③（移除冗餘清除後重跑）
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from if (isOrderResultUnknown) { --to if (false) { -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation: if (isOrderResultUnknown) { -> if (false) {
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  3 failed | 302 passed (305)
    結果：測試如預期失敗
    exit 0
    == mutation 2.1⑤（移除冗餘清除後重跑）
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from if (event.value === null || showJoinPrompt.value || showQueueWaiting.value) { --to if (event.value === null) { -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation: if (event.value === null || showJoinPrompt.value || showQueueWaiting.value) { -> if (event.value === null) {
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  4 failed | 301 passed (305)
    結果：測試如預期失敗
    exit 0
    ```

  - 重構：移除 `handleJoinQueue`、`handleNextStep` 中冗餘的 `isOrderResultUnknown = false`，以上方第二段 GREEN 重跑。design.md 決策 4 已同步改為只在送出訂單時清除。
- [x] 2.2 加入排隊結果不明（決策 6）。預期 RED：顯示「加入排隊失敗」且沒有重新查詢。GREEN：同 2.1。
  - RED：與 2.1 同一輪（「RED 2.1／2.2」），以下為同一份輸出。調整的既有測試（`EventDetailPage.test.ts`，原本以非 `ApiError` 代表「下單失敗」，新規格下屬於結果不明）：`[BW-DETAIL-004]` 下單座位被搶改用 `ApiError(409)`，斷言由「下單失敗」改為「A 區 1 號已無法購買，已從選擇中移除」；`mountWithPageAndActionErrors`、`[BW-FLOW-003] (h)`、座位方向鍵 `(d)` 由 `new Error` 改為 409；`reloadSeatsByFailedOrder` 改為 `ApiError(500, null)`。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'逾時'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'連線失敗'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇 A 區 1 號已無法購…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Admitted'）
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'NotJoined'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'查詢失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  29 failed | 274 passed (303)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     Test Files  1 passed (1)
          Tests  305 passed (305)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 5ca201b 合併：mobile-jump-to-purchase（手機活動頁加「前往選位」按鈕）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'逾時'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'連線失敗'）
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇 A 區 1 號已無法購…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504） A 區 1 號已無法購買，已從選擇中移…' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時） …' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（NotJoined）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Expired）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（Waiting）
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater
    AssertionError: expected 'API 請求失敗（狀態碼 500）Concert2099/12/31（週四…' not to contain '入場資格已到期，請重新加入排隊'
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast
    AssertionError: expected "Mock" to be called 1 times, but got 0 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage
    AssertionError: expected 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單…' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded
    AssertionError: expected '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇（等候伺服器回應逾時）' to be '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。' // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'逾時'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'連線失敗'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'502'，'Admitted'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Waiting'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（'504'，'Admitted'）
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'NotJoined'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（'查詢失敗'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  29 failed | 274 passed (303)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (ac388bdea2d3608f12f45d144b8a9646cc8f68c8)
    exit 0
    ```
    先前的 2.2① ② 沒有任何測試失敗，原文如下。
    ```text
    == mutation mutation 2.2①加入成功時不重設旗標
    mutation:   hasAdmissionExpiredDuringStay.value = false
      isAdmissionUsedByOrder = false
    } -> }
     Test Files  1 passed (1)
          Tests  303 passed (303)
    結果：測試仍通過，證據不成立

    == mutation mutation 2.2②不清空舊驗證碼 token
    mutation:   captchaToken.value = ''
      await refreshQueueStatus()
      if (showJoinPrompt.value) {
        // 查詢 ->   await refreshQueueStatus()
      if (showJoinPrompt.value) {
        // 查詢
     Test Files  1 passed (1)
          Tests  303 passed (303)
    結果：測試仍通過，證據不成立
    ```
    處理方式：`hasAdmissionExpiredDuringStay` 的重設與清空 `captchaToken` 都有可達情境，各補一個測試（`[BW-QUEUE-UNKNOWN-001]`）；這兩個測試是在實作之後補的，沒有 RED，只以下列 mutation 證明會失敗。`isAdmissionUsedByOrder = false` 是冗餘，已移除。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
     Test Files  1 passed (1)
          Tests  305 passed (305)
    ```
    ```text
    == mutation 2.2①（重做）加入結果不明但已加入時不重設到期旗標
    mutation:   hasAdmissionExpiredDuringStay.value = false
    } -> }
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoinedAfterExpiry_DropsOldExpiredPrompt
    AssertionError: expected 'Concert2099/12/31（週四） 20:00前往選位 販售期間：…' not to contain '入場資格已到期，請重新加入排隊'
     Test Files  1 failed (1)
          Tests  1 failed | 304 passed (305)
    結果：測試如預期失敗
    exit 0

    == mutation 2.2②（重做）不清空舊驗證碼 token
    mutation:   captchaToken.value = ''
      await refreshQueueStatus()
      if (showJoinPrompt.value) {
        //  ->   await refreshQueueStatus()
      if (showJoinPrompt.value) {
        // 
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 加入排隊 > [BW-QUEUE-UNKNOWN-001] join_AfterUnknownResultAndAdmissionExpires_UsesNewCaptcha
    AssertionError: expected last "vi.fn()" call to have been called with [ Array(3) ]
     Test Files  1 failed (1)
          Tests  1 failed | 304 passed (305)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：移除冗餘的 `isAdmissionUsedByOrder = false`，以上方 GREEN 重跑。
- [x] 2.3 付款與取消結果不明（決策 5）。預期 RED：已付款仍顯示「確認付款失敗」。GREEN：`npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts`。防禦分支：操作途中切換訂單或離頁不顯示訊息。
  - RED：（在修改正式程式碼之前執行）。首次 RED 的 it.each 標題顯示成 `undefined`，修正標題後在改正式程式碼之前重跑，以下為重跑結果。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '付款成功，票券已出票' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '訂單已取消' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'逾時'）
    AssertionError: expected [ '確認付款失敗（等候伺服器回應逾時）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'連線失敗'）
    AssertionError: expected [ '確認付款失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'逾時'）
    AssertionError: expected [ '取消訂單失敗（等候伺服器回應逾時）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'連線失敗'）
    AssertionError: expected [ '取消訂單失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'逾時'）
    AssertionError: expected [ '載入訂單明細失敗', '確認付款失敗（等候伺服器回應逾時）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'連線失敗'）
    AssertionError: expected [ '載入訂單明細失敗', '確認付款失敗' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'502'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 502）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 504）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'逾時'）
    AssertionError: expected [ '載入訂單明細失敗', '取消訂單失敗（等候伺服器回應逾時）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'連線失敗'）
    AssertionError: expected [ '載入訂單明細失敗', '取消訂單失敗' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'502'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 502）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 504）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'逾時'）
    AssertionError: expected [ '確認付款失敗（等候伺服器回應逾時）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'逾時'）
    AssertionError: expected [ '取消訂單失敗（等候伺服器回應逾時）' ] to deeply equal [ '取消訂單失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ '取消訂單失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ '取消訂單失敗' ]
     Test Files  1 failed | 1 passed (2)
          Tests  36 failed | 76 passed (112)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts
     Test Files  2 passed (2)
          Tests  112 passed (112)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/composables/usePendingOrderActions.ts -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts
    $ git stash push -u -- web/src/composables/usePendingOrderActions.ts
    Saved working directory and index state WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '付款成功，票券已出票' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '訂單已取消' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'逾時'）
    AssertionError: expected [ '確認付款失敗（等候伺服器回應逾時）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'連線失敗'）
    AssertionError: expected [ '確認付款失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'逾時'）
    AssertionError: expected [ '取消訂單失敗（等候伺服器回應逾時）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'連線失敗'）
    AssertionError: expected [ '取消訂單失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'逾時'）
    AssertionError: expected [ '載入訂單明細失敗', '確認付款失敗（等候伺服器回應逾時）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'連線失敗'）
    AssertionError: expected [ '載入訂單明細失敗', '確認付款失敗' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'502'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 502）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 504）' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'逾時'）
    AssertionError: expected [ '載入訂單明細失敗', '取消訂單失敗（等候伺服器回應逾時）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'連線失敗'）
    AssertionError: expected [ '載入訂單明細失敗', '取消訂單失敗' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'502'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 502）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', 'API 請求失敗（狀態碼 504）' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'逾時'）
    AssertionError: expected [ '確認付款失敗（等候伺服器回應逾時）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'逾時'）
    AssertionError: expected [ '取消訂單失敗（等候伺服器回應逾時）' ] to deeply equal [ '取消訂單失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'502'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 502）' ] to deeply equal [ '取消訂單失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'504'）
    AssertionError: expected [ 'API 請求失敗（狀態碼 504）' ] to deeply equal [ '取消訂單失敗' ]
     Test Files  1 failed | 1 passed (2)
          Tests  36 failed | 76 passed (112)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (a449f42377f93973777014c6ebe3d157d33f01d3)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables/usePendingOrderActions.test.ts

    == mutation mutation 2.3①達成目標狀態不顯示成功
    mutation:       ElMessage.success(definition.successMessage)
          return '' ->       return ''
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'確認付款'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '付款成功，票券已出票' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（'取消訂單'，'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '訂單已取消' ]
     Test Files  1 failed | 1 passed (2)
          Tests  8 failed | 104 passed (112)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.3②仍為 Pending 時顯示失敗文字
    mutation: status === 'Pending' ? definition.unknownResultMessage -> status === 'Expired' ? definition.unknownResultMessage
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'確認付款'，'504'）
    AssertionError: expected [ '確認付款失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（'取消訂單'，'504'）
    AssertionError: expected [ '取消訂單失敗' ] to deeply equal [ Array(1) ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'確認付款'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', '確認付款失敗' ] to include '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（'取消訂單'，'504'）
    AssertionError: expected [ '載入訂單明細失敗', '取消訂單失敗' ] to include '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否…'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'504'）
    AssertionError: expected [ Array(1) ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'504'）
    AssertionError: expected [ Array(1) ] to deeply equal [ '取消訂單失敗' ]
     Test Files  1 failed | 1 passed (2)
          Tests  24 failed | 88 passed (112)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.3③其他終態也顯示結果不明訊息
    mutation: ? definition.unknownResultMessage : definition.failureFallback -> ? definition.unknownResultMessage : definition.unknownResultMessage
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Expired'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'確認付款'，'Cancelled'，'504'）
    AssertionError: expected [ Array(1) ] to deeply equal [ '確認付款失敗' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'逾時'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'連線失敗'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'502'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Paid'，'504'）
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（'取消訂單'，'Expired'，'504'）
    AssertionError: expected [ Array(1) ] to deeply equal [ '取消訂單失敗' ]
     Test Files  1 failed | 1 passed (2)
          Tests  16 failed | 96 passed (112)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.3④任何失敗都視為結果不明
    mutation: isResultUnknown = isUnknownResult(error) -> isResultUnknown = true
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-003] 確認付款失敗且重新查詢為 Expired：顯示「已逾時」，失敗訊息在重新查詢完成後仍存在
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '訂單已逾時'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-003] 確認付款失敗且重新查詢為 Cancelled：顯示「已取消」，失敗訊息在重新查詢完成後仍存在
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '訂單已逾時'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-008] 取消失敗（409）且重新查詢為 Paid：顯示已付款與失敗訊息，無操作
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '訂單狀態已變更'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-011] 確認付款遭頻率限制（429）：重新查詢並顯示固定文案
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '請求過於頻繁，請稍後再試'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-011] 取消訂單遭頻率限制（429）：重新查詢並顯示固定文案
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '請求過於頻繁，請稍後再試'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-012] 付款被拒（409）且仍為 Pending：顯示失敗訊息、保留至與可用的操作，可再次嘗試
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '付款被拒'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > 結果不明 > [WRT-UNKNOWN-002] confirmPayment_WhenServerRepliesFailureButOrderPaid_StillShowsFailure
    AssertionError: expected [] to deeply equal [ '伺服器發生錯誤' ]
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'確認付款' 失敗且仍待付款時查詢一次並保留失敗訊息
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '操作被拒'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'取消訂單' 失敗且仍待付款時查詢一次並保留失敗訊息
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '操作被拒'
     FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhenActionFailsDuringDelay_StillRefetchesOnce
    AssertionError: expected '訂單明細活動Spring Concert活動時間2028/5/1（週一） …' to contain '付款被拒'
     Test Files  1 failed | 1 passed (2)
          Tests  10 failed | 102 passed (112)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：移除多餘的 `hasRefreshFailed` 判斷（查詢失敗時訂單仍是操作前的 `Pending`，結果相同），以 GREEN 重跑。
- [x] 2.4 實名、註冊、登入結果不明（決策 7）。預期 RED：顯示「實名登記失敗」「註冊失敗…」「登入失敗…」。GREEN：`npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts`。
  - RED：（在修改正式程式碼之前執行）。`LoginPage.test.ts` 原本整個 mock auth store，改為可切換真實 store（`authStoreMode.isReal`），既有斷言未改。
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（逾時）
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（500）
    AssertionError: expected 'access-1' to be null
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003] login_WhileProfileQueryIsPending_HasNotStoredRefreshToken
    AssertionError: expected 'refresh-1' to be null
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確（等候伺服器回應逾時）Email密碼驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確Email密碼驗證碼看不清楚？換一張驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
    AssertionError: expected '登入API 請求失敗（狀態碼 502）Email密碼驗證碼看不清楚？換一張…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected '登入API 請求失敗（狀態碼 504）Email密碼驗證碼看不清楚？換一張…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-003] submit_WhenProfileQueryTimesOut_ShowsUnknownMessageAndKeepsNoToken
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確（等候伺服器回應逾時）Email密碼驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（逾時）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗（等候伺服器回應逾…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（連線失敗）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗真實姓名身分證末四…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（502）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（504）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（逾時）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（連線失敗）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（502）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（504）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（逾時）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗（等候伺服器回應逾…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（連線失敗）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗真實姓名身分證末四…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（502）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（504）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
    AssertionError: expected '註冊註冊失敗，請確認輸入內容（等候伺服器回應逾時）Email顯示名稱密碼驗…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
    AssertionError: expected '註冊註冊失敗，請確認輸入內容Email顯示名稱密碼驗證碼看不清楚？換一張驗…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
    AssertionError: expected '註冊API 請求失敗（狀態碼 502）Email顯示名稱密碼驗證碼看不清楚…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected '註冊API 請求失敗（狀態碼 504）Email顯示名稱密碼驗證碼看不清楚…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     Test Files  4 failed (4)
          Tests  24 failed | 63 passed (87)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts
     Test Files  4 passed (4)
          Tests  87 passed (87)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/RealNamePage.vue --path web/src/pages/buyer/RegisterPage.vue --path web/src/pages/buyer/LoginPage.vue --path web/src/stores/auth.ts -- docker compose exec -T web npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts
    $ git stash push -u -- web/src/pages/buyer/RealNamePage.vue web/src/pages/buyer/RegisterPage.vue web/src/pages/buyer/LoginPage.vue web/src/stores/auth.ts
    Saved working directory and index state WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（逾時）
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（500）
    AssertionError: expected 'access-1' to be null
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003] login_WhileProfileQueryIsPending_HasNotStoredRefreshToken
    AssertionError: expected 'refresh-1' to be null
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確（等候伺服器回應逾時）Email密碼驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確Email密碼驗證碼看不清楚？換一張驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
    AssertionError: expected '登入API 請求失敗（狀態碼 502）Email密碼驗證碼看不清楚？換一張…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected '登入API 請求失敗（狀態碼 504）Email密碼驗證碼看不清楚？換一張…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-003] submit_WhenProfileQueryTimesOut_ShowsUnknownMessageAndKeepsNoToken
    AssertionError: expected '登入登入失敗，請確認帳號密碼是否正確（等候伺服器回應逾時）Email密碼驗…' to contain '未收到登入結果，請輸入新的驗證碼後再登入一次。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（逾時）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗（等候伺服器回應逾…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（連線失敗）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗真實姓名身分證末四…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（502）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（504）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '已登記過實名'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（逾時）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（連線失敗）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（502）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（504）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（逾時）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗（等候伺服器回應逾…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（連線失敗）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符實名登記失敗真實姓名身分證末四…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（502）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（504）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符API 請求失敗（狀態碼 50…' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
    AssertionError: expected '註冊註冊失敗，請確認輸入內容（等候伺服器回應逾時）Email顯示名稱密碼驗…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
    AssertionError: expected '註冊註冊失敗，請確認輸入內容Email顯示名稱密碼驗證碼看不清楚？換一張驗…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
    AssertionError: expected '註冊API 請求失敗（狀態碼 502）Email顯示名稱密碼驗證碼看不清楚…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected '註冊API 請求失敗（狀態碼 504）Email顯示名稱密碼驗證碼看不清楚…' to contain '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。'
     Test Files  4 failed (4)
          Tests  24 failed | 63 passed (87)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (30dc9414ce791373ee424c0c4b79f57e762ce9d9)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/pages/buyer/RealNamePage.test.ts src/pages/buyer/RegisterPage.test.ts src/pages/buyer/LoginPage.test.ts src/stores/auth.test.ts

    == mutation mutation 2.4①已登記時不顯示已登記狀態
    mutation: if (latest.hasRegisteredRealName) { -> if (!latest) {
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（逾時）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（連線失敗）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（502）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-013] confirm_WhenResultUnknownButRegistered_ShowsRegisteredState（504）
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符未收到登記結果，實名可能已登記…' to contain '已登記過實名'
     Test Files  1 failed | 3 passed (4)
          Tests  4 failed | 83 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4②重查失敗時當成載入錯誤
    mutation:     const latest = await getMyProfile() ->     await loadProfile()
        const latest = await getMyProfile()
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（逾時）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（連線失敗）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（502）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndStillUnregistered_KeepsInputAndShowsUnknownMessage（504）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 3 times
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（逾時）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（連線失敗）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（502）
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-RN-PAGE-014] confirm_WhenResultUnknownAndProfileQueryFails_KeepsFormAndShowsUnknownMessage（504）
    AssertionError: expected '實名資料API 請求失敗（狀態碼 500）' to contain '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。'
     Test Files  1 failed | 3 passed (4)
          Tests  8 failed | 79 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4③實名任何失敗都重查
    mutation:     if (isUnknownResult(error)) { ->     if (error) {
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > 登記回 400 時顯示格式錯誤並保留輸入內容
    AssertionError: expected '實名資料登記後無法自行修改，請確認與證件相符未收到登記結果，實名可能已登記…' to contain '實名資料格式不正確'
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [WRT-UNKNOWN-002] confirm_WhenServerRepliesFailure_DoesNotQueryProfileAgain
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     Test Files  1 failed | 3 passed (4)
          Tests  2 failed | 85 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4④註冊結果不明不清空驗證碼
    mutation: UNKNOWN_RESULT_MESSAGE
          form.captchaAnswer = '' -> UNKNOWN_RESULT_MESSAGE
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected 'TEST' to be '' // Object.is equality
     Test Files  1 failed | 3 passed (4)
          Tests  4 failed | 83 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑤註冊任何失敗都視為不明
    mutation: if (isUnknownResult(error)) { -> if (error) {
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [WRT-UNKNOWN-002] submit_WhenServerRepliesFailure_KeepsMessageAndCaptcha
    AssertionError: expected '註冊未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。E…' to contain 'API 請求失敗（狀態碼 500）'
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 86 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑥登入結果不明不換發驗證碼
    mutation: UNKNOWN_RESULT_MESSAGE
          form.captchaAnswer = ''
          void refreshCaptcha() -> UNKNOWN_RESULT_MESSAGE
          form.captchaAnswer = ''
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（逾時）
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（連線失敗）
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（502）
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（504）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-003] submit_WhenProfileQueryTimesOut_ShowsUnknownMessageAndKeepsNoToken
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     Test Files  1 failed | 3 passed (4)
          Tests  5 failed | 82 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑦登入任何失敗都視為不明
    mutation: if (isUnknownResult(error)) { -> if (error) {
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [WRT-UNKNOWN-002] submit_WhenServerRepliesFailure_KeepsMessageAndCaptcha
    AssertionError: expected '登入未收到登入結果，請輸入新的驗證碼後再登入一次。Email密碼驗證碼看不…' to contain 'API 請求失敗（狀態碼 500）'
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 86 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑧個人資料失敗不清除 session
    mutation:       clearSession()
          clearStoredRefreshToken()
          throw error ->       clearStoredRefreshToken()
          throw error
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（逾時）
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（500）
    AssertionError: expected 'access-1' to be null
     Test Files  1 failed | 3 passed (4)
          Tests  2 failed | 85 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑨個人資料失敗不清除已存 token
    mutation:       clearStoredRefreshToken()
          throw error ->       throw error
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（逾時）
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（500）
    AssertionError: expected 'refresh-old' to be null
     Test Files  1 failed | 3 passed (4)
          Tests  2 failed | 85 passed (87)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 2.4⑩查詢前就寫入 refresh token
    mutation:     try {
          member.value = await authApi.getMyProfile()
        } catch (error) { ->     storeRefreshToken(tokens.refreshToken)
        try {
          member.value = await authApi.getMyProfile()
        } catch (error) {
     FAIL  src/stores/auth.test.ts > auth store > [BW-AUTH-UNKNOWN-003] login_WhileProfileQueryIsPending_HasNotStoredRefreshToken
    AssertionError: expected 'refresh-1' to be null
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 86 passed (87)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 3. 後台與主辦方

- [x] 3.1 核銷結果不明（決策 8）。預期 RED：結果為 `system-error`，4 秒後自動恢復。GREEN：`npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage`。防禦分支：背景中完成、離頁後才回應、未預期例外仍為系統錯誤。
  - RED：（在修改正式程式碼之前執行）；之前只先加了型別骨架 `{ kind: 'unknown-result' }`。調整的既有測試：`ticketRedemptionOutcome.test.ts` 的 `[ADMIN-REDEEM-SCAN-SYSTEM-ERROR] 網路例外（非 ApiError）回傳 system-error，不自動重試` 依新規格改為 `[ADMIN-REDEEM-SCAN-UNKNOWN]` 回傳 `unknown-result`。`useRedemptionScanner.test.ts` 既有案例不需調整（mock 掉 `performRedemption`，其拋出仍走系統錯誤）。
    ```text
    $ docker compose exec -T web npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 超過自動恢復時間仍停留；按繼續後恢復掃描且可再核銷同一張
    AssertionError: expected 'scanning' to be 'result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 切到背景再切回前景後仍停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 在背景中完成，回到前景後顯示並停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明，按繼續後回到手動輸入；之後的恢復不再切到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 切背景再回前景後按繼續（需重新取得相機）仍回到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 掃描進入的確認核銷結果不明，按繼續後手動輸入為 false
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明，按繼續後手動輸入為 true
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 逾時 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 網路中斷 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 502 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 504 回傳 unknown-result，不自動重送
    AssertionError: expected { kind: 'system-error' } to deeply equal { kind: 'unknown-result' }
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  4 failed | 1 passed (5)
          Tests  15 failed | 104 passed (119)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage
     Test Files  5 passed (5)
          Tests  119 passed (119)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/utils/ticketRedemptionOutcome.ts --path web/src/composables/useRedemptionScanner.ts --path web/src/pages/admin/RedemptionScannerPage.vue -- docker compose exec -T web npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage
    $ git stash push -u -- web/src/utils/ticketRedemptionOutcome.ts web/src/composables/useRedemptionScanner.ts web/src/pages/admin/RedemptionScannerPage.vue
    Saved working directory and index state WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ docker compose exec -T web npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 超過自動恢復時間仍停留；按繼續後恢復掃描且可再核銷同一張
    AssertionError: expected 'scanning' to be 'result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 切到背景再切回前景後仍停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 在背景中完成，回到前景後顯示並停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明，按繼續後回到手動輸入；之後的恢復不再切到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 切背景再回前景後按繼續（需重新取得相機）仍回到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 掃描進入的確認核銷結果不明，按繼續後手動輸入為 false
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明，按繼續後手動輸入為 true
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 逾時 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 網路中斷 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 502 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 504 回傳 unknown-result，不自動重送
    AssertionError: expected { kind: 'system-error' } to deeply equal { kind: 'unknown-result' }
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  4 failed | 1 passed (5)
          Tests  15 failed | 104 passed (119)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (5f888b007a1c34beb4f4f79479c7800a996d2751)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/utils/ticketRedemptionOutcome.test.ts src/composables/useRedemptionScanner.test.ts src/pages/admin/RedemptionScannerPage

    == mutation mutation 3.1①結果不明仍啟動計時
    mutation: if (scanResult.value === 'unknown-result') return -> 
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 超過自動恢復時間仍停留；按繼續後恢復掃描且可再核銷同一張
    AssertionError: expected 'scanning' to be 'result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 切到背景再切回前景後仍停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 在背景中完成，回到前景後顯示並停留
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 掃描進入的確認核銷結果不明，按繼續後手動輸入為 false
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明，按繼續後手動輸入為 true
    AssertionError: expected null to be 'unknown-result' // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  3 failed | 2 passed (5)
          Tests  9 failed | 110 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1②手動送出不記 Ticket ID
    mutation: unknownManualTicketId.value = ticketId -> void ticketId
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明，按繼續後回到手動輸入；之後的恢復不再切到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 切背景再回前景後按繼續（需重新取得相機）仍回到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    AssertionError: expected DOMWrapper{ …(3) } to be undefined
     Test Files  2 failed | 3 passed (5)
          Tests  3 failed | 116 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1③手動持票人確認不記 Ticket ID
    mutation: unknownManualTicketId.value = current.ticketId -> void current
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明，按繼續後手動輸入為 true
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: 找不到「繼續手動輸入」按鈕
     Test Files  2 failed | 3 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1④掃描路徑也記 Ticket ID
    mutation: outcome.kind === 'unknown-result' && signature === null -> outcome.kind === 'unknown-result'
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-UNKNOWN-STAY] 超過自動恢復時間仍停留；按繼續後恢復掃描且可再核銷同一張
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    TypeError: Cannot read properties of undefined (reading 'trigger')
     Test Files  2 failed | 3 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑤掃描持票人確認也記 Ticket ID
    mutation: kind === 'unknown-result' && current.isManualEntry -> kind === 'unknown-result'
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 掃描進入的確認核銷結果不明，按繼續後手動輸入為 false
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: 找不到「立即繼續掃描」按鈕
     Test Files  2 failed | 3 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑥恢復時不清除記下的值
    mutation:     unknownManualTicketId.value = null -> 
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明，按繼續後回到手動輸入；之後的恢復不再切到手動輸入
    AssertionError: expected '3fa85f64-5717-4562-b3fc-2c963f66afa6' to be null
     Test Files  1 failed | 4 passed (5)
          Tests  1 failed | 118 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑦恢復後不切回手動輸入
    mutation: if (isResumingManualEntry) { -> if (false) {
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明，按繼續後回到手動輸入；之後的恢復不再切到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 切背景再回前景後按繼續（需重新取得相機）仍回到手動輸入
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/composables/useRedemptionScanner.test.ts > 核銷結果不明（api-request-timeout） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明，按繼續後手動輸入為 true
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: Cannot call element on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    Error: Cannot call element on an empty DOMWrapper.
     Test Files  3 failed | 2 passed (5)
          Tests  5 failed | 114 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑧對映一律系統錯誤
    mutation: isUnknownResult(error) ? 'unknown-result' : 'system-error' -> 'system-error'
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 逾時 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 網路中斷 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 502 回傳 unknown-result，不自動重送
     FAIL  src/utils/ticketRedemptionOutcome.test.ts > performRedemption > [ADMIN-REDEEM-SCAN-UNKNOWN] 504 回傳 unknown-result，不自動重送
    AssertionError: expected { kind: 'system-error' } to deeply equal { kind: 'unknown-result' }
     Test Files  3 failed | 2 passed (5)
          Tests  8 failed | 111 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑨不填回 Ticket ID
    mutation: manualTicketId.value = ticketId -> void ticketId
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    AssertionError: expected '' to be '3fa85f64-5717-4562-b3fc-2c963f66afa6' // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    AssertionError: expected '' to be '3f2504e0-4f89-41d3-9a0c-0305e82c3301' // Object.is equality
     Test Files  2 failed | 3 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑩非警示樣式
    mutation:     case 'unknown-result': -> 
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    AssertionError: expected false to be true // Object.is equality
     Test Files  1 failed | 4 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑪不屬於 alert
    mutation: 'system-error', 'unknown-result'] -> 'system-error']
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 掃碼進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: 找不到「立即繼續掃描」按鈕
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: 找不到「繼續手動輸入」按鈕
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-SCAN-UNKNOWN] 掃描核銷結果不明時顯示警示訊息並停留，按「立即繼續掃描」才回到相機
    AssertionError: expected 'status' to be 'alert' // Object.is equality
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    AssertionError: expected 'status' to be 'alert' // Object.is equality
     Test Files  2 failed | 3 passed (5)
          Tests  4 failed | 115 passed (119)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.1⑫按鈕文字固定
    mutation: unknownManualTicketId ? '繼續手動輸入' : '立即繼續掃描' -> '立即繼續掃描'
     FAIL  src/pages/admin/RedemptionScannerPage.realName.test.ts > RedemptionScannerPage 持票人確認（real-name-verification） > [AWU-REDEEM-RN-UNKNOWN] 手動輸入進入的確認核銷結果不明：關閉面板、停留並顯示訊息、不重送
    Error: 找不到「繼續手動輸入」按鈕
     FAIL  src/pages/admin/RedemptionScannerPage.test.ts > RedemptionScannerPage 核銷結果不明（api-request-timeout） > [ADMIN-REDEEM-MANUAL-UNKNOWN] 手動輸入結果不明時停留，按「繼續手動輸入」回到表單並保留 Ticket ID
    AssertionError: expected DOMWrapper{ …(3) } to be undefined
     Test Files  2 failed | 3 passed (5)
          Tests  2 failed | 117 passed (119)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：實作時把兩處自動恢復計時收斂為 `startResumeTimer()`，已包含在上述 GREEN。
- [x] 3.2 建立活動、申請／審核／切換主辦方結果不明（決策 9）。預期 RED：顯示各自的失敗文字。GREEN：`npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers`。
  - RED：（在修改正式程式碼之前執行）
    ```text
    $ docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'逾時'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在（等候伺服器回應逾時）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'網路中斷'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'逾時'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'網路中斷'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'502'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'逾時'）
    AssertionError: expected '申請建立主辦方失敗（等候伺服器回應逾時）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'網路中斷'）
    AssertionError: expected '申請建立主辦方失敗' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     Test Files  4 failed (4)
          Tests  22 failed | 45 passed (67)
    ```
  - GREEN：
    ```text
    $ docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers
     Test Files  4 passed (4)
          Tests  67 passed (67)
    exit 0
    ```
  - 還原驗證與 mutation：
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/EventCreatePage.vue --path web/src/pages/organizers/OrganizerApplyPage.vue --path web/src/pages/organizers/MyOrganizersPage.vue --path web/src/pages/admin/AdminOrganizersPage.vue -- docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers
    $ git stash push -u -- web/src/pages/admin/EventCreatePage.vue web/src/pages/organizers/OrganizerApplyPage.vue web/src/pages/organizers/MyOrganizersPage.vue web/src/pages/admin/AdminOrganizersPage.vue
    Saved working directory and index state WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ git stash list
    stash@{0}: WIP on feature/api-request-timeout: 2e06e04 spec：api-request-timeout（API 逾時與寫入結果不明）提案文件
    $ docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'逾時'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在（等候伺服器回應逾時）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'網路中斷'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'逾時'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'網路中斷'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'502'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到切換結果，請再切換一次。' ]
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'逾時'）
    AssertionError: expected '申請建立主辦方失敗（等候伺服器回應逾時）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'網路中斷'）
    AssertionError: expected '申請建立主辦方失敗' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to contain '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…'
     Test Files  4 failed (4)
          Tests  22 failed | 45 passed (67)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (f3df842c4655481f678082b7634ddd90ea5b469c)
    exit 0
    ```
    ```text
    每一項皆以 bash scripts/verify-test-evidence.sh mutate 一次套用一個改動，測試命令：$ docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts src/pages/admin/AdminOrganizersPage.test.ts src/pages/organizers

    == mutation mutation 3.2①建立活動用一般失敗訊息
    mutation: toWriteErrorMessage(error, '建立活動失敗，請確認場館/座位圖是否存在', UNKNOWN_RESULT_MESSAGE) -> toErrorMessage(error, '建立活動失敗，請確認場館/座位圖是否存在')
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'逾時'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在（等候伺服器回應逾時）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'網路中斷'）
    AssertionError: expected '建立活動失敗，請確認場館/座位圖是否存在' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'502'）
    AssertionError: expected 'API 請求失敗（狀態碼 502）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 建立結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（'504'）
    AssertionError: expected 'API 請求失敗（狀態碼 504）' to contain '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'
     Test Files  1 failed | 3 passed (4)
          Tests  4 failed | 63 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2②申請用固定結果不明訊息
    mutation: toWriteErrorMessage(submitError, '申請建立主辦方失敗', UNKNOWN_RESULT_MESSAGE) -> UNKNOWN_RESULT_MESSAGE
     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-002] apply_When500_KeepsExistingFailureMessage
    AssertionError: expected '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申…' to contain '伺服器錯誤。'
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 66 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2③切換用固定結果不明訊息
    mutation: toWriteErrorMessage(switchError, '切換主辦方失敗', '未收到切換結果，請再切換一次。') -> '未收到切換結果，請再切換一次。'
     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 切換結果不明（api-request-timeout） > [AWU-WRITE-UNKNOWN-004] switch_When403_KeepsExistingFailureMessage
    AssertionError: expected "Mock" to be called once with arguments: [ '沒有權限。' ]
     Test Files  1 failed | 3 passed (4)
          Tests  1 failed | 66 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2④審核一律當結果不明
    mutation: if (!isUnknownResult(actError)) { -> if (false) {
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_When409_KeepsExistingFailureMessage
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_When409_KeepsExistingFailureMessage
    AssertionError: expected "Mock" to be called once with arguments: [ '申請已處理。' ]
     Test Files  1 failed | 3 passed (4)
          Tests  2 failed | 65 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2⑤審核結果不明不重新查詢
    mutation:   await loadPending()
      ElMessage.warning ->   ElMessage.warning
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed | 3 passed (4)
          Tests  10 failed | 57 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2⑥核准沿用舊錯誤處理
    mutation: await handleActionFailure(actError, '核准失敗') -> ElMessage.error(toErrorMessage(actError, '核准失敗'))
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '核准' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     Test Files  1 failed | 3 passed (4)
          Tests  5 failed | 62 passed (67)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2⑦駁回沿用舊錯誤處理
    mutation: await handleActionFailure(actError, '駁回失敗') -> ElMessage.error(toErrorMessage(actError, '駁回失敗'))
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'逾時'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'網路中斷'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'502'）
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（'504'）
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     FAIL  src/pages/admin/AdminOrganizersPage.test.ts > AdminOrganizersPage 審核結果不明（api-request-timeout） > '駁回' > [AWU-WRITE-UNKNOWN-003] review_WhenResultUnknownAndReloadFails_ShowsWarningAndLoadError
    AssertionError: expected "Mock" to be called once with arguments: [ '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。' ]
     Test Files  1 failed | 3 passed (4)
          Tests  5 failed | 62 passed (67)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 4. 收尾

- [x] 4.1 全套檢查：`npx vitest run`、`npx vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate --specs`、`openspec validate api-request-timeout`、`bash scripts/check-doc-paths.sh`，貼原文。
  - 結果：全部通過（`openspec validate --specs` 不加 `--strict`，有既有的長 Requirement 警告）。
    ```text
    $ docker compose exec -T web npx vitest run
     Test Files  65 passed (65)
          Tests  1378 passed (1378)
    exit 0

    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0

    $ docker compose exec -T web npm run lint
    > eslint .
    exit 0

    $ docker compose exec -T web npm run test:bundle
    ✓ built in 2.82s
     Test Files  1 passed (1)
          Tests  25 passed (25)
    exit 0

    $ openspec validate --specs
    Totals: 39 passed, 0 failed (39 items)
    exit 0

    $ openspec validate api-request-timeout
    Change 'api-request-timeout' is valid
    exit 0

    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    ```
- [x] 4.2 真實瀏覽器驗證（claude-in-chrome，正式的 `httpClient` 與真實計時）：以頁內攔截 `fetch` 讓指定請求不回應，確認活動頁查詢約 30 秒後顯示逾時說明與「重試」、重試成功；下單約 90 秒後顯示結果不明訊息、送出按鈕恢復；確認付款在後端已完成但回應遺失時顯示已付款。數字以頁面文字與 DB 核對。
  - 結果：2026-12-24 於 `https://localhost:5173` 執行（主 session）。`httpClient`、頁面與計時都是實際執行的程式，只替換 `window.fetch`。
    - 查詢逾時：`/events/0d5e0000-…0011` 的三個查詢不回應，三個請求皆在 30,006ms 被中止，30,014ms 時頁面為「載入活動資訊失敗（等候伺服器回應逾時）」與「重試」；恢復後按「重試」，取得後端真實資料（剩 425／30／12 位），「重試」消失。
    - 下單逾時：選 A-305、A-343 後送出，90,704ms 被中止，91,709ms 時（含重新查詢）回到選位步驟，結帳列為「未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。」，保留 A-343，「下一步」可按；下單請求只有 1 次。
    - 確認付款回應遺失：90,484ms 被中止，重新查詢後顯示「已付款」「付款成功，票券已出票」與「查看 QR Code」，沒有錯誤訊息；付款請求只有 1 次。
    - **與計畫不同**：測試帳號的登入已失效，重新登入需要密碼與驗證碼，由使用者本人才能輸入。因此下單與付款兩項的登入狀態、下單／付款請求的後端處理、訂單明細與座位 `Held` 都是頁面內模擬的，請求沒有送到後端，**沒有以 DB 核對**。後端在本 change 沒有修改。
- [x] 4.3 hardener 最終檢查：套用 `.claude/skills/hardener/SKILL.md`；缺少的防禦分支先補 RED 再修改。
  - 結果：套用 `.claude/skills/hardener/SKILL.md`。清單以 C# 為對象，前端對照檢查：呼叫端中止與逾時、離頁後回應、背景中完成、未預期例外、登入失敗時的狀態清除、訊息與日誌不含 Token 或 Ticket ID。這些分支在各 task 已有測試，沒有發現缺少的分支，未修改程式碼。
- [x] 4.4 審查：依序 `strict-reviewer` 與全新的對抗式 subagent，修正到兩者都沒有 blocking；每輪 verdict 記錄於此。
  - 結果：
    - 第 1 輪 `strict-reviewer`：PASS，沒有 blocking（自行重跑 Vitest 1378 passed、vue-tsc 通過）。
    - 第 1 輪對抗式：FAIL，blocking 1 項：下單結果不明且載入失敗後，畫面改為加入排隊時按「重試」再次失敗，「重試」與載入失敗訊息會被結果不明訊息取代。修正見 4.5。
    - 第 2 輪 `strict-reviewer`（4.5 修正後）：PASS，沒有 blocking（自行重跑 Vitest 1379 passed、vue-tsc 通過）。
    - 第 2 輪對抗式（全新 subagent）：PASS，沒有 blocking（自行重跑 Vitest 1379 passed）。兩輪的 warning 記於 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`。
- [x] 4.5 修正 4.4 第 1 輪 blocking（BW-ORDER-UNKNOWN-007）：先補 RED 測試，預期失敗條件為第二次重試失敗後找不到「重試」；GREEN 後執行還原驗證與 mutation，並重跑全套測試。
  - 結果：完成。
    - RED（在修改正式程式碼之前執行）：
      ```text
      $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected undefined to be defined
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      exit 1
      ```
      第一版修改只判斷 `isLoadFailed`，測試仍失敗：成功載入後該旗標不會重設，「重試」沒有消失。改為同時判斷 `errorMessage` 非空（與 `refreshQueueStatus` 的 `isShowingLoadError` 相同）。第一版的 GREEN 失敗原文：
      ```text
      $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected DOMWrapper{ …(3) } to be undefined
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      exit 1
      ```
    - GREEN：
      ```text
      $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
       Test Files  1 passed (1)
            Tests  306 passed (306)
      exit 0
      ```
    - 還原驗證與 mutation：整個 change 尚未 commit 且改在同一檔，`restore` 會把其他 task 的實作一併還原，測試失敗無法歸因於本項修正，因此以 mutation ①（移除新分支，等於修正前）作為還原驗證。第一版寫法上跑的 mutation 因當時 GREEN 未通過而作廢，以下為修正後重跑。
      ```text
      測試命令：$ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts

      == 4.5 mutation①移除新分支（等於修正前）
      mutation:     if (isLoadFailed.value && errorMessage.value !== '') errorMessage.value = `${errorMessage.value} ${message}`
          else showPageError(message) ->     showPageError(message)
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected undefined to be defined
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      結果：測試如預期失敗
      exit 0

      == 4.5 mutation②接訊息但把 isLoadFailed 設回 false
      mutation:     if (isLoadFailed.value && errorMessage.value !== '') errorMessage.value = `${errorMessage.value} ${message}` ->     if (isLoadFailed.value && errorMessage.value !== '') showPageError(`${errorMessage.value} ${message}`)
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected undefined to be defined
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      結果：測試如預期失敗
      exit 0

      == 4.5 mutation③只保留載入錯誤不接結果不明訊息
      mutation:     if (isLoadFailed.value && errorMessage.value !== '') errorMessage.value = `${errorMessage.value} ${message}` ->     if (isLoadFailed.value && errorMessage.value !== '') errorMessage.value = errorMessage.value
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected '載入活動資訊失敗' to be '載入活動資訊失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，…' // Object.is equality
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      結果：測試如預期失敗
      exit 0

      == 4.5 mutation④不檢查是否仍有載入錯誤
      mutation: if (isLoadFailed.value && errorMessage.value !== '') errorMessage -> if (isLoadFailed.value) errorMessage
       FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 寫入結果不明（api-request-timeout） > 下單 > [BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages
      AssertionError: expected DOMWrapper{ …(3) } to be undefined
       Test Files  1 failed (1)
            Tests  1 failed | 305 passed (306)
      結果：測試如預期失敗
      exit 0
      ```
    - 重構：N/A。
    - 全套驗證：
      ```text
      $ docker compose exec -T web npx vitest run
       Test Files  65 passed (65)
            Tests  1379 passed (1379)
      exit 0

      $ docker compose exec -T web npx vue-tsc -b --noEmit
      exit 0

      $ docker compose exec -T web npm run lint
      > eslint .
      exit 0

      $ docker compose exec -T web npm run test:bundle
      ✓ built in 2.90s
       Test Files  1 passed (1)
            Tests  25 passed (25)
      exit 0

      $ openspec validate api-request-timeout
      Change 'api-request-timeout' is valid
      exit 0

      $ openspec validate --specs
      Totals: 39 passed, 0 failed (39 items)
      exit 0

      $ bash scripts/check-doc-paths.sh
      OK: 所有 docs 路徑引用都存在
      exit 0
      ```
