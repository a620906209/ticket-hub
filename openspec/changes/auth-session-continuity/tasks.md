> 每個 task 先寫測試並取得 RED，再改正式程式碼。測試命令：`docker compose exec -T web npx vitest run <檔案> -t "<編號>"`。紀錄一律貼輸出原文。還原驗證使用 `bash scripts/verify-test-evidence.sh`。

## 1. 換發 Token

- [x] 1.1 換發結果三態與暫時失敗的處理（BW-RENEW-001、002、003、004、005，WRT-TIMEOUT-008，既有 Scenario「Access Token 過期但可成功換發」「Refresh Token 也已失效」）
  - 測試：`auth.test.ts`（各狀態碼、逾時、網路中斷的登入狀態與保存的 Token；`401`／`404` 仍清除）、`httpClient.test.ts`（原請求不重試、錯誤為 503 且訊息正確、不屬於結果不明；再次 401 會重新換發）、`EventDetailPage.test.ts`（005：以真實 `httpClient` 與 auth store 搭配模擬 `fetch`，或以該錯誤模擬下單 API）。既有 `[WRT-TIMEOUT-008]` 與 `auth.test.ts` 中「refreshSession 失敗清空登入狀態」依新規則改寫。
  - 預期 RED：暫時失敗後 Refresh Token 被刪除、登入狀態被清除；原請求以 401 結束。
  - 實作：`refreshSession()` 回傳三態，`httpClient` 依結果重試、丟回 401 或丟出 503。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/EventDetailPage.test.ts -t "BW-RENEW-00[1-5]|WRT-TIMEOUT-008|換發失敗|refreshSession"`（失敗原因：暫時失敗後 Token 被刪除、原請求以 401 結束、下單導向登入頁）
    ```text
         × refreshSession 成功更新 access token 9ms
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 401 時清除登入狀態 3ms
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 404 時清除登入狀態 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（逾時）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（網路中斷）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（429）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（500）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（502）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（503）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（504）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-002] 暫時失敗後再次換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（逾時）時視為換發成功 0ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（網路中斷）時視為換發成功 0ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（500）時視為換發成功 0ms
         × [BW-RENEW-004] 會員資料查詢回應 401 時清除登入狀態 0ms
         × [BW-RENEW-004] 會員資料查詢回應 404 時清除登入狀態 1ms
         × 換發失敗時直接把原始 401 錯誤丟出去，不重放請求 12ms
         × [WRT-TIMEOUT-008] 換發請求逾時時，保留 Refresh Token，原請求不重送並以暫時無法確認登入狀態結束 12ms
         × [BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發 3ms
         × [BW-RENEW-005] 下單收到 401、換發逾時：頁面顯示無法確認登入狀態，不導向登入頁 96ms
     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > 換發失敗時直接把原始 401 錯誤丟出去，不重放請求
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-008] 換發請求逾時時，保留 Refresh Token，原請求不重送並以暫時無法確認登入狀態結束
    AssertionError: expected { error: ApiError: expired { …(2) } } to match object { error: { status: 503, …(2) } }
    - Expected
    + Received
    -   "error": {
    -     "message": "暫時無法確認登入狀態，請稍後再試一次。",
    +   "error": ApiError {
    -       "title": "SessionRenewalUnavailable",
    +       "detail": "expired",
    +       "status": 401,
    -     "status": 503,
    +     "status": 401,
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發
    AssertionError: expected ApiError: expired { status: 401, …(1) } to match object { status: 503, …(1) }
    - Expected
    + Received
    - {
    -   "message": "暫時無法確認登入狀態，請稍後再試一次。",
    -   "status": 503,
    + ApiError {
    +   "status": 401,
     FAIL  src/stores/auth.test.ts > auth store > refreshSession 成功更新 access token
    AssertionError: expected true to be 'renewed' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001] Refresh Token 也已失效：換發回應 401 時清除登入狀態
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001] Refresh Token 也已失效：換發回應 404 時清除登入狀態
    AssertionError: expected false to be 'rejected' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（逾時）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（網路中斷）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（429）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（500）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（502）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（503）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（504）時維持登入並保留 Refresh Token
    AssertionError: expected false to be 'unavailable' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-002] 暫時失敗後再次換發成功
    AssertionError: expected false to be 'unavailable' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（逾時）時視為換發成功
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（網路中斷）時視為換發成功
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（500）時視為換發成功
    AssertionError: expected false to be 'renewed' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-004] 會員資料查詢回應 401 時清除登入狀態
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-004] 會員資料查詢回應 404 時清除登入狀態
    AssertionError: expected false to be 'rejected' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 下單時換發暫時失敗（BW-RENEW-005） > [BW-RENEW-005] 下單收到 401、換發逾時：頁面顯示無法確認登入狀態，不導向登入頁
    AssertionError: expected "vi.fn()" to not be called with arguments: [ ObjectContaining {"path": "/login"} ]
    Received:
    -   ObjectContaining {
    -     "path": "/login",
    +   {
    +     "query": {
    +       "step": "confirm",
    +     },
    -   ObjectContaining {
    +   {
    +     "query": {
    +       "redirect": "/events/event-1",
    +     },
    Number of calls: 2
     Test Files  3 failed (3)
          Tests  20 failed | 1 passed | 452 skipped (473)
    ```
    - GREEN：同三個測試檔整檔執行
    ```text
     ✓ src/stores/auth.test.ts (27 tests) 21ms
     ✓ src/api/httpClient.test.ts (41 tests) 74ms
     ✓ src/pages/buyer/EventDetailPage.test.ts (405 tests) 16368ms
     Test Files  3 passed (3)
          Tests  473 passed (473)
    ```
    - 重構：N/A（實作時即抽出 `renewSession`，GREEN 後未再調整）
    - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/stores/auth.ts --path web/src/api/httpClient.ts -- <同 RED 命令>`，退出碼 0；執行前後 `git stash list` 皆無內容
    ```text
    $ git stash push -u -- web/src/stores/auth.ts web/src/api/httpClient.ts
    Saved working directory and index state WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ git stash list
    stash@{0}: WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
         × refreshSession 成功更新 access token 9ms
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 401 時清除登入狀態 3ms
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 404 時清除登入狀態 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（逾時）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（網路中斷）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（429）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（500）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（502）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（503）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（504）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-002] 暫時失敗後再次換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（逾時）時視為換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（網路中斷）時視為換發成功 0ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（500）時視為換發成功 0ms
         × [BW-RENEW-004] 會員資料查詢回應 401 時清除登入狀態 0ms
         × [BW-RENEW-004] 會員資料查詢回應 404 時清除登入狀態 1ms
         × 換發失敗時直接把原始 401 錯誤丟出去，不重放請求 12ms
         × [WRT-TIMEOUT-008] 換發請求逾時時，保留 Refresh Token，原請求不重送並以暫時無法確認登入狀態結束 11ms
         × [BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發 3ms
         × [BW-RENEW-005] 下單收到 401、換發逾時：頁面顯示無法確認登入狀態，不導向登入頁 97ms
     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > 換發失敗時直接把原始 401 錯誤丟出去，不重放請求
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [WRT-TIMEOUT-008] 換發請求逾時時，保留 Refresh Token，原請求不重送並以暫時無法確認登入狀態結束
    AssertionError: expected { error: ApiError: expired { …(2) } } to match object { error: { status: 503, …(2) } }
    - Expected
    + Received
    -   "error": {
    -     "message": "暫時無法確認登入狀態，請稍後再試一次。",
    +   "error": ApiError {
    -       "title": "SessionRenewalUnavailable",
    +       "detail": "expired",
    +       "status": 401,
    -     "status": 503,
    +     "status": 401,
     FAIL  src/api/httpClient.test.ts > 請求逾時與取消 > [BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發
    AssertionError: expected ApiError: expired { status: 401, …(1) } to match object { status: 503, …(1) }
    - Expected
    + Received
    - {
    -   "message": "暫時無法確認登入狀態，請稍後再試一次。",
    -   "status": 503,
    + ApiError {
    +   "status": 401,
     FAIL  src/stores/auth.test.ts > auth store > refreshSession 成功更新 access token
    AssertionError: expected true to be 'renewed' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001] Refresh Token 也已失效：換發回應 401 時清除登入狀態
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001] Refresh Token 也已失效：換發回應 404 時清除登入狀態
    AssertionError: expected false to be 'rejected' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（逾時）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（網路中斷）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（429）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（500）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（502）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（503）時維持登入並保留 Refresh Token
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（504）時維持登入並保留 Refresh Token
    AssertionError: expected false to be 'unavailable' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-002] 暫時失敗後再次換發成功
    AssertionError: expected false to be 'unavailable' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（逾時）時視為換發成功
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（網路中斷）時視為換發成功
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（500）時視為換發成功
    AssertionError: expected false to be 'renewed' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-004] 會員資料查詢回應 401 時清除登入狀態
     FAIL  src/stores/auth.test.ts > auth store > [BW-RENEW-004] 會員資料查詢回應 404 時清除登入狀態
    AssertionError: expected false to be 'rejected' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 下單時換發暫時失敗（BW-RENEW-005） > [BW-RENEW-005] 下單收到 401、換發逾時：頁面顯示無法確認登入狀態，不導向登入頁
    AssertionError: expected "vi.fn()" to not be called with arguments: [ ObjectContaining {"path": "/login"} ]
    Received:
    -   ObjectContaining {
    -     "path": "/login",
    +   {
    +     "query": {
    +       "step": "confirm",
    +     },
    -   ObjectContaining {
    +   {
    +     "query": {
    +       "redirect": "/events/event-1",
    +     },
    Number of calls: 2
     Test Files  3 failed (3)
          Tests  20 failed | 1 passed | 452 skipped (473)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (d9807612948ede7817c5b3514d4fe970731d374e)
    結果：測試如預期失敗
    ```
- [x] 1.2 作廢的換發結果不改變登入狀態（BW-RENEW-006～014）
  - 測試：`auth.test.ts`，以可控制的 Promise 排出「換發未回應」與「會員資料查詢未回應」兩個時間點，分別登出、登入其他帳號、直接改寫 `localStorage`；`refreshSession()` 與 `bootstrapAsync()` 都要涵蓋；另含登入 API 已成功但會員資料查詢未回應時換發回應。斷言登入狀態、會員、保存的 Token、撤銷呼叫的參數、`refreshSession()` 的回傳值，以及撤銷失敗時沒有未處理的例外；009 與恢復期間保存的 Token 被另一分頁移除時斷言 `bootstrapError` 為 false，012 斷言為 true 且再次恢復會送出新 Token。013 分成兩個案例，登入 API 成功後分別呼叫 `bootstrapAsync()` 與 `refreshSession()`；`refreshSession()` 案例先設 `bootstrapError` 為 true 且不呼叫 `bootstrapAsync()`（它一開始就會清除該值，合在一起會假通過），斷言沒有以舊 Token 呼叫換發，登入完成後三項狀態都屬於後登入的帳號且 `bootstrapError` 為 false；014 含登入 API 回應前登出、會員資料查詢期間登出（查詢成功與失敗）三個案例，並斷言新舊 Refresh Token 都有撤銷，另在 `LoginPage.test.ts` 斷言訊息與未導向。另以真實 auth store 搭配 `httpClient` 與模擬 `fetch`，斷言 006、007、008、010、011 的原請求只送出一次，006、007、011 以 `401` 結束，008、010 以 `SessionRenewalUnavailable` 結束。
  - 預期 RED：登出後又變為已登入；後來登入的帳號被覆蓋或清除；登入途中以舊帳號的 Token 換發；沒有撤銷呼叫；原請求被送出第二次。
  - 實作：序號加上保存 Token 比對，作廢時撤銷新 Token；登入 API 成功時移除舊 Token，登入完成時重新寫入全部狀態。
  - 紀錄（RED／GREEN／重構／還原驗證；mutate 分別拿掉序號、Token 比對、撤銷、登入時移除舊 Token、登入完成時重新寫入 Access Token、登入完成時清除 `bootstrapError`、登入完成前的登出計數檢查，以及作廢時改回 `renewed`）：
    - RED（stores/auth.ts 為 1.1 完成時的內容、1.2 尚未實作）：`docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t "BW-RENEW-0(0[6-9]|1[0-4])"`（第一次執行時 auth.test.ts 缺 `flushPromises` import，屬測試錯誤，不採計；下列為補上 import 後、暫時把 auth.ts 放回 1.1 內容的重跑結果）
    ```text
           × [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token 12ms
           × [BW-RENEW-006][BW-RENEW-007] 會員資料查詢未回應時登出：維持登出並撤銷這次取得的 Token 2ms
           × [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復成功：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復401：維持這次登入且不顯示提示 2ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復成功：維持這次登入且不顯示提示 3ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復401：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
           × [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 0ms
           × [BW-RENEW-011] 恢復登入狀態換發未回應時另一個分頁登出：不顯示提示 1ms
           × [BW-RENEW-011] 恢復登入狀態會員資料查詢未回應時另一個分頁登出：不顯示提示 0ms
           × [BW-RENEW-012] 恢復登入狀態換發未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 1ms
           × [BW-RENEW-012] 恢復登入狀態會員資料查詢未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 1ms
           × [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號 1ms
           × [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號 1ms
           × [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token 1ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token 1ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token 2ms
         × [BW-RENEW-006] 換發途中登出：原請求只送一次並以 401 結束 66ms
         × [BW-RENEW-007] 換發途中登出：原請求只送一次並以 401 結束 54ms
         × [BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束 56ms
         × [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束 53ms
         × [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束 51ms
         × [BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating 80ms
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-006] 換發途中登出：原請求只送一次並以 401 結束
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-007] 換發途中登出：原請求只送一次並以 401 結束
    AssertionError: expected 2 to be 1 // Object.is equality
    - Expected
    + Received
    - 1
    + 2
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束
    AssertionError: expected ApiError: API 請求失敗（狀態碼 401） { …(2) } to match object { status: 503, …(1) }
    - Expected
    + Received
    - {
    + ApiError {
    -     "title": "SessionRenewalUnavailable",
    +     "status": 401,
    -   "status": 503,
    +   "status": 401,
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束
    AssertionError: expected ApiError: API 請求失敗（狀態碼 401） { …(2) } to match object { status: 503, …(1) }
    - Expected
    + Received
    - {
    + ApiError {
    -     "title": "SessionRenewalUnavailable",
    +     "status": 401,
    -   "status": 503,
    +   "status": 401,
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束
    AssertionError: expected 2 to be 1 // Object.is equality
    - Expected
    + Received
    - 1
    + 2
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006][BW-RENEW-007] 會員資料查詢未回應時登出：維持登出並撤銷這次取得的 Token
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
    Expected: "rejected"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
    Expected: "rejected"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後成功：維持新帳號
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
    Expected: "unavailable"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後回應 401：維持新帳號
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後回應 401：維持新帳號
    AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
    Expected: "unavailable"
    Received: "rejected"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復成功：維持這次登入且不顯示提示
    AssertionError: expected 'access-2' to be 'access-b' // Object.is equality
    Expected: "access-b"
    Received: "access-2"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復401：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復逾時：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復401：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復逾時：維持這次登入且不顯示提示
    AssertionError: expected null to be 'access-b' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復成功：維持這次登入且不顯示提示
    AssertionError: expected { id: 'm1', …(7) } to deeply equal { id: 'm2', …(7) }
    - Expected
    + Received
    -   "displayName": "B",
    -   "email": "b@example.com",
    +   "displayName": "A",
    +   "email": "a@example.com",
    -   "id": "m2",
    +   "id": "m1",
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
    Expected: "unavailable"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
    AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
    Expected: "unavailable"
    Received: "rejected"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
    Expected: "rejected"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 恢復登入狀態換發未回應時另一個分頁登出：不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 恢復登入狀態會員資料查詢未回應時另一個分頁登出：不顯示提示
    AssertionError: expected 'access-2' to be null
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-012] 恢復登入狀態換發未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-012] 恢復登入狀態會員資料查詢未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
    Received:
    Number of calls: 1
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
    Expected: "rejected"
    Received: "renewed"
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token
    AssertionError: promise resolved "undefined" instead of rejecting
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token
    AssertionError: promise resolved "undefined" instead of rejecting
    - Expected:
    + Received:
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token
    AssertionError: expected ApiError: API 請求失敗（狀態碼 500） { …(2) } to match object { status: 409, …(2) }
    - Expected
    + Received
    - {
    -   "message": "登入期間已登出，請重新登入。",
    -   "problem": {
    -     "title": "LoginCancelled",
    -   },
    -   "status": 409,
    + ApiError {
    +   "problem": null,
    +   "status": 500,
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating
    AssertionError: expected '登入Email密碼驗證碼看不清楚？換一張驗證碼輸入登入' to contain '登入期間已登出，請重新登入。'
    Expected: "登入期間已登出，請重新登入。"
    Received: "登入Email密碼驗證碼看不清楚？換一張驗證碼輸入登入"
     Test Files  3 failed (3)
          Tests  34 failed | 83 skipped (117)
    ```
    - GREEN：auth、httpClient、LoginPage、EventDetailPage 四個測試檔整檔執行
    ```text
     ✓ src/stores/auth.test.ts (55 tests) 54ms
     ✓ src/api/httpClient.test.ts (46 tests) 320ms
     ✓ src/pages/buyer/LoginPage.test.ts (16 tests) 435ms
     ✓ src/pages/buyer/EventDetailPage.test.ts (405 tests) 15955ms
     Test Files  4 passed (4)
          Tests  522 passed (522)
    ```
    - 重構：N/A
    - 還原驗證（stash 正式程式碼，會一併移開 1.1 的修改）：`bash scripts/verify-test-evidence.sh restore --path web/src/stores/auth.ts --path web/src/api/httpClient.ts -- docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW`，退出碼 0；執行前後 `git stash list` 皆無內容
    ```text
    $ git stash push -u -- web/src/stores/auth.ts web/src/api/httpClient.ts
    Saved working directory and index state WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ git stash list
    stash@{0}: WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 401 時清除登入狀態 10ms
         × [BW-RENEW-001] Refresh Token 也已失效：換發回應 404 時清除登入狀態 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（逾時）時維持登入並保留 Refresh Token 2ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（網路中斷）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（429）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（500）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（502）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（503）時維持登入並保留 Refresh Token 0ms
         × [BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（504）時維持登入並保留 Refresh Token 1ms
         × [BW-RENEW-002] 暫時失敗後再次換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（逾時）時視為換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（網路中斷）時視為換發成功 1ms
         × [BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（500）時視為換發成功 1ms
         × [BW-RENEW-004] 會員資料查詢回應 401 時清除登入狀態 1ms
         × [BW-RENEW-004] 會員資料查詢回應 404 時清除登入狀態 0ms
           × [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token 1ms
           × [BW-RENEW-006][BW-RENEW-007] 會員資料查詢未回應時登出：維持登出並撤銷這次取得的 Token 1ms
           × [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復成功：維持這次登入且不顯示提示 2ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復401：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復成功：維持這次登入且不顯示提示 3ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復401：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 0ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 0ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 0ms
           × [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 0ms
           × [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 0ms
           × [BW-RENEW-011] 恢復登入狀態換發未回應時另一個分頁登出：不顯示提示 1ms
           × [BW-RENEW-011] 恢復登入狀態會員資料查詢未回應時另一個分頁登出：不顯示提示 1ms
           × [BW-RENEW-012] 恢復登入狀態換發未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 2ms
           × [BW-RENEW-012] 恢復登入狀態會員資料查詢未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 1ms
           × [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號 3ms
           × [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號 2ms
           × [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token 2ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token 1ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token 2ms
         × [BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發 29ms
         × [BW-RENEW-006] 換發途中登出：原請求只送一次並以 401 結束 54ms
         × [BW-RENEW-007] 換發途中登出：原請求只送一次並以 401 結束 52ms
         × [BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束 54ms
         × [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束 52ms
         × [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束 52ms
         × [BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating 87ms
     Test Files  3 failed (3)
          Tests  50 failed | 67 skipped (117)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (f99bbadc1681e31aca387a224258ab5b6923946e)
    ```
    - mutate（一次一個改動，檔案 web/src/stores/auth.ts，測試命令同上，每次之後 touch 該檔；全部退出碼 0）

      1. 拿掉序號
    ```text
    mutation: sessionEpoch !== epochAtStart -> false
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復成功：維持這次登入且不顯示提示 7ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復401：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復成功：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復401：維持這次登入且不顯示提示 1ms
           × [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復逾時：維持這次登入且不顯示提示 1ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復成功：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復401：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態換發未回應時登入，之後恢復逾時：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復成功：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復401：維持這次登入且不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-009] 恢復登入狀態會員資料查詢未回應時登入，之後恢復逾時：維持這次登入且不顯示提示
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed | 2 passed (3)
          Tests  6 failed | 44 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      2. 拿掉Token比對
    ```text
    mutation: getStoredRefreshToken() !== expectedToken -> false
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 8ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
           × [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
           × [BW-RENEW-011] 恢復登入狀態換發未回應時另一個分頁登出：不顯示提示 1ms
           × [BW-RENEW-011] 恢復登入狀態會員資料查詢未回應時另一個分頁登出：不顯示提示 1ms
           × [BW-RENEW-012] 恢復登入狀態換發未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 1ms
           × [BW-RENEW-012] 恢復登入狀態會員資料查詢未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復 1ms
         × [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束 61ms
         × [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束 51ms
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束
    AssertionError: expected ApiError: API 請求失敗（狀態碼 401） { …(2) } to match object { status: 503, …(1) }
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束
    AssertionError: expected 2 to be 1 // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
    AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 恢復登入狀態換發未回應時另一個分頁登出：不顯示提示
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 恢復登入狀態會員資料查詢未回應時另一個分頁登出：不顯示提示
    AssertionError: expected 'access-2' to be null
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-012] 恢復登入狀態換發未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-012] 恢復登入狀態會員資料查詢未回應時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復
    AssertionError: expected false to be true // Object.is equality
     Test Files  2 failed | 1 passed (3)
          Tests  12 failed | 38 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      3. 拿掉作廢時的撤銷
    ```text
    mutation: void revokeRefreshToken(issuedToken) -> void issuedToken
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token 10ms
           × [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 5ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
           × [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token
    AssertionError: expected [ 'refresh-1' ] to include 'refresh-2'
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤
    AssertionError: expected [ 'refresh-1' ] to include 'refresh-2'
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號
    AssertionError: expected [ 'refresh-1' ] to include 'refresh-2'
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
    AssertionError: expected [] to deeply equal [ 'refresh-2' ]
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
    AssertionError: expected [] to deeply equal [ 'refresh-2' ]
     Test Files  1 failed | 2 passed (3)
          Tests  7 failed | 43 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      4. 拿掉取消登入時的撤銷
    ```text
    mutation: for (const token of issuedTokens) void revokeRefreshToken(token) -> void issuedTokens
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token 8ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token 2ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token 1ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token
    AssertionError: expected [ 'refresh-1' ] to deeply equal ArrayContaining{…}
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token
    AssertionError: expected [] to deeply equal ArrayContaining{…}
     Test Files  1 failed | 2 passed (3)
          Tests  3 failed | 47 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      5. 拿掉登入時移除舊Token
    ```text
    mutation: const previousRefreshToken = getStoredRefreshToken()
        clearStoredRefreshToken() -> const previousRefreshToken = getStoredRefreshToken()
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號 7ms
           × [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號 3ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
     Test Files  1 failed | 2 passed (3)
          Tests  2 failed | 48 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      6. 拿掉登入完成時重新寫入AccessToken
    ```text
    mutation: 以這次登入的結果為準
        accessToken.value = tokens.accessToken -> 以這次登入的結果為準
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號 7ms
           × [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號 1ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected null to be 'access-b' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected null to be 'access-b' // Object.is equality
     Test Files  1 failed | 2 passed (3)
          Tests  2 failed | 48 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      7. 拿掉登入完成時清除bootstrapError
    ```text
    mutation: storeRefreshToken(tokens.refreshToken)
        bootstrapError.value = false -> storeRefreshToken(tokens.refreshToken)
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號 6ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed | 2 passed (3)
          Tests  1 failed | 49 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      8. 拿掉登出計數檢查
    ```text
    mutation: logoutCount !== logoutCountAtStart -> false
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token 6ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token 1ms
           × [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token 3ms
         × [BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating 81ms
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token
    AssertionError: promise resolved "undefined" instead of rejecting
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢成功：不完成登入並撤銷新舊 Token
    AssertionError: promise resolved "undefined" instead of rejecting
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-014] 會員資料查詢期間登出、之後查詢失敗：不完成登入並撤銷新舊 Token
    AssertionError: expected ApiError: API 請求失敗（狀態碼 500） { …(2) } to match object { status: 409, …(2) }
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating
    AssertionError: expected '登入Email密碼驗證碼看不清楚？換一張驗證碼輸入登入' to contain '登入期間已登出，請重新登入。'
     Test Files  2 failed | 1 passed (3)
          Tests  4 failed | 46 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

      9. 作廢時改回renewed
    ```text
    mutation: if (outcome === 'stale') { -> if (outcome === 'stale') { return 'renewed'
    $ docker compose exec -T web npx vitest run src/stores/auth.test.ts src/api/httpClient.test.ts src/pages/buyer/LoginPage.test.ts -t BW-RENEW
           × [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token 12ms
           × [BW-RENEW-006][BW-RENEW-007] 會員資料查詢未回應時登出：維持登出並撤銷這次取得的 Token 2ms
           × [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後成功：維持新帳號 1ms
           × [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後回應 401：維持新帳號 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入 1ms
           × [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入 1ms
           × [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
           × [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token 1ms
         × [BW-RENEW-006] 換發途中登出：原請求只送一次並以 401 結束 63ms
         × [BW-RENEW-007] 換發途中登出：原請求只送一次並以 401 結束 53ms
         × [BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束 55ms
         × [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束 53ms
         × [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束 52ms
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-006] 換發途中登出：原請求只送一次並以 401 結束
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-007] 換發途中登出：原請求只送一次並以 401 結束
    AssertionError: expected 2 to be 1 // Object.is equality
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束
    AssertionError: expected ApiError: API 請求失敗（狀態碼 401） { …(2) } to match object { status: 503, …(1) }
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束
    AssertionError: expected ApiError: API 請求失敗（狀態碼 401） { …(2) } to match object { status: 503, …(1) }
     FAIL  src/api/httpClient.test.ts > 換發期間登入狀態改變時的原請求（BW-RENEW-006～011） > [BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束
    AssertionError: expected 2 to be 1 // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006][BW-RENEW-007] 換發未回應時登出：維持登出並撤銷這次取得的 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006][BW-RENEW-007] 會員資料查詢未回應時登出：維持登出並撤銷這次取得的 Token
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後成功：維持新帳號
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後成功：維持新帳號
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 換發未回應時登出並以另一帳號登入，之後回應 401：維持新帳號
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-008] 會員資料查詢未回應時登出並以另一帳號登入，之後回應 401：維持新帳號
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 換發未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-010] 會員資料查詢未回應時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入
    AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 換發未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
     FAIL  src/stores/auth.test.ts > auth store > 作廢的換發結果（BW-RENEW-006～014） > [BW-RENEW-011] 會員資料查詢未回應時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token
    AssertionError: expected 'renewed' to be 'rejected' // Object.is equality
     Test Files  2 failed | 1 passed (3)
          Tests  18 failed | 32 passed | 67 skipped (117)
    結果：測試如預期失敗
    ```

## 2. 驗證碼

- [x] 2.1 登入與註冊失敗後換發驗證碼（BW-AUTH-CAPTCHA-001、002，BW-AUTH-UNKNOWN-004，既有 Scenario「登入失敗顯示錯誤訊息」「LRL-009」）
  - 測試：`LoginPage.test.ts`（401、403、500 換發；429、`Validation` 不換發；其他欄位與訊息保留）、`RegisterPage.test.ts`（409、500 換發；429、`Validation` 不換發）。兩頁既有的 `[WRT-UNKNOWN-002]` 目前斷言 500 後驗證碼保留、`getCaptcha` 只呼叫一次，與新規則相反，須改寫。
  - 預期 RED：401、409、500 之後驗證碼輸入未清空、`getCaptcha` 未再次呼叫。
  - 實作：以共用函式判斷驗證碼是否確定未被使用，兩頁共用。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/pages/buyer/LoginPage.test.ts src/pages/buyer/RegisterPage.test.ts -t "BW-AUTH-CAPTCHA|BW-AUTH-UNKNOWN-004|LRL-009"`（BW-AUTH-CAPTCHA-002 與 LRL-009 為既有行為的保護案例，修改前即通過）
    ```text
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies409_KeepsMessageAndRenewsCaptcha 94ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha 35ms
         × [BW-AUTH-UNKNOWN-004] submit_WhenProfileQueryReplies500_RenewsCaptchaAndKeepsNoToken 40ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies401_KeepsMessageAndRenewsCaptcha 27ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies403_KeepsMessageAndRenewsCaptcha 30ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha 32ms
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-UNKNOWN-004] submit_WhenProfileQueryReplies500_RenewsCaptchaAndKeepsNoToken
    AssertionError: expected 'TEST' to be '' // Object.is equality
    - Expected
    + Received
    + TEST
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies401_KeepsMessageAndRenewsCaptcha
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies403_KeepsMessageAndRenewsCaptcha
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha
    AssertionError: expected 'TEST' to be '' // Object.is equality
    - Expected
    + Received
    + TEST
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies409_KeepsMessageAndRenewsCaptcha
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha
    AssertionError: expected { email: 'user@example.com', …(3) } to deeply equal { email: 'user@example.com', …(3) }
    - Expected
    + Received
    -   "captchaAnswer": "",
    +   "captchaAnswer": "TEST",
     Test Files  2 failed (2)
          Tests  6 failed | 5 passed | 24 skipped (35)
    ```
    - GREEN：兩個測試檔整檔執行
    ```text
     ✓ src/pages/buyer/RegisterPage.test.ts (14 tests) 557ms
     ✓ src/pages/buyer/LoginPage.test.ts (21 tests) 677ms
     Test Files  2 passed (2)
          Tests  35 passed (35)
    ```
    - 重構：N/A（共用函式 `utils/captcha.ts` 於實作時即抽出；兩頁 catch 中原本各自換發的分支併為單一判斷）
    - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/LoginPage.vue --path web/src/pages/buyer/RegisterPage.vue --path web/src/utils/captcha.ts -- <同 RED 命令>`，退出碼 0；執行前後 `git stash list` 皆無內容
    ```text
    $ git stash push -u -- web/src/pages/buyer/LoginPage.vue web/src/pages/buyer/RegisterPage.vue web/src/utils/captcha.ts
    Saved working directory and index state WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ git stash list
    stash@{0}: WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/LoginPage.test.ts src/pages/buyer/RegisterPage.test.ts -t BW-AUTH-CAPTCHA|BW-AUTH-UNKNOWN-004|LRL-009
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies409_KeepsMessageAndRenewsCaptcha 127ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha 33ms
         × [BW-AUTH-UNKNOWN-004] submit_WhenProfileQueryReplies500_RenewsCaptchaAndKeepsNoToken 43ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies401_KeepsMessageAndRenewsCaptcha 24ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies403_KeepsMessageAndRenewsCaptcha 27ms
         × [BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies500_KeepsMessageAndRenewsCaptcha 26ms
    AssertionError: expected 'TEST' to be '' // Object.is equality
    AssertionError: expected 'TEST' to be '' // Object.is equality
    AssertionError: expected { email: 'user@example.com', …(3) } to deeply equal { email: 'user@example.com', …(3) }
     Test Files  2 failed (2)
          Tests  6 failed | 5 passed | 24 skipped (35)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (6012f99f95f1bb4c26d04587e8c85ee9e7843510)
    ```

## 3. redirect

- [x] 3.1 共用安全檢查（BW-AUTH-REDIRECT-004、006）
  - 測試：新增 `utils/redirect.test.ts`（合法路徑含 query 與 hash；`//`、`/\`、`https:`、不以 `/` 開頭、夾帶 tab／換行、陣列、空字串、缺少）；`LoginPage.test.ts`（一般會員、平台管理員）；`RealNamePage.test.ts` 既有測試維持通過，並補 006 的 `/\` 與夾帶 tab。
  - 預期 RED：傳給路由的目標為 `//evil.example.com`（登入頁）與 `/\evil.example.com`（實名頁）；斷言傳給 `router.push`／`replace` 的值，不以真實路由的結果頁判斷。
  - 實作：`utils/redirect.ts`，`LoginPage`、`RealNamePage` 改用。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（修改正式程式碼前）：`docker compose exec -T web npx vitest run src/utils/redirect.test.ts src/pages/buyer/LoginPage.test.ts src/pages/buyer/RealNamePage.test.ts -t "BW-AUTH-REDIRECT|BW-RN-PAGE"`。此時 `utils/redirect.ts` 為只重現原行為（字串原樣回傳）的空殼，讓單元測試以斷言失敗而非匯入錯誤失敗；兩個頁面尚未修改。既有 BW-RN-PAGE 與合法路徑案例通過
    ```text
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（protocol-relative） 4ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（反斜線） 1ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（絕對網址） 0ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（不以 / 開頭） 0ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶 tab） 1ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶換行） 1ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶歸位） 0ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（空字串） 1ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 91ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 36ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 27ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 24ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 20ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 24ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 20ms
         × [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（反斜線） 34ms
         × [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（夾帶 tab） 24ms
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（protocol-relative）
    AssertionError: expected '//evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（反斜線）
    AssertionError: expected '/\evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（絕對網址）
    AssertionError: expected 'https://evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（不以 / 開頭）
    AssertionError: expected 'orders' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶 tab）
    AssertionError: expected '/\t/evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶換行）
    AssertionError: expected '/\n/evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶歸位）
    AssertionError: expected '/\r/evil.example.com' to be null
    - Expected:
    + Received:
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（空字串）
    AssertionError: expected '' to be null
    - Expected:
    + Received:
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（一般會員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative）
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    - Expected
    + Received
    -     "/",
    +     "//evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（一般會員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線）
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    - Expected
    + Received
    -     "/",
    +     "/\\evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（一般會員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址）
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    - Expected
    + Received
    -     "/",
    +     "https://evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（一般會員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab）
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    - Expected
    + Received
    -     "/",
    +     "/	/evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（一般會員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行）
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    - Expected
    + Received
    -     "/",
    +     "/
    + /evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（平台管理員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative）
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    - Expected
    + Received
    -     "/admin",
    +     "//evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（平台管理員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線）
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    - Expected
    + Received
    -     "/admin",
    +     "/\\evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（平台管理員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址）
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    - Expected
    + Received
    -     "/admin",
    +     "https://evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（平台管理員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab）
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    - Expected
    + Received
    -     "/admin",
    +     "/	/evil.example.com",
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > 不安全的 redirect（平台管理員） > [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行）
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    - Expected
    + Received
    -     "/admin",
    +     "/
    + /evil.example.com",
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（反斜線）
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal []
    - Expected
    + Received
    - []
    + [
    +   [
    +     "/\\evil.example.com",
    +   ],
    + ]
     FAIL  src/pages/buyer/RealNamePage.test.ts > RealNamePage 實名資料頁 > [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（夾帶 tab）
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal []
    - Expected
    + Received
    - []
    + [
    +   [
    +     "/	/evil.example.com",
    +   ],
    + ]
     Test Files  3 failed (3)
          Tests  20 failed | 36 passed | 41 skipped (97)
    ```
    - GREEN：三個測試檔整檔執行
    ```text
     ✓ src/utils/redirect.test.ts (14 tests) 5ms
     ✓ src/pages/buyer/LoginPage.test.ts (33 tests) 796ms
     ✓ src/pages/buyer/RealNamePage.test.ts (50 tests) 972ms
     Test Files  3 passed (3)
          Tests  97 passed (97)
    ```
    - 重構：N/A（共用函式 `utils/redirect.ts` 即本 task 的實作；`RealNamePage` 的 `readSafeRedirect` 已移除）
    - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/LoginPage.vue --path web/src/pages/buyer/RealNamePage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/LoginPage.test.ts src/pages/buyer/RealNamePage.test.ts -t "BW-AUTH-REDIRECT"`（`redirect.ts` 為新檔，移除只會造成匯入錯誤，改以下方 mutate 驗證），退出碼 0；執行後 `git stash list` 無內容
    ```text
    $ git stash push -u -- web/src/pages/buyer/LoginPage.vue web/src/pages/buyer/RealNamePage.vue
    Saved working directory and index state WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ git stash list
    stash@{0}: WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/LoginPage.test.ts src/pages/buyer/RealNamePage.test.ts -t BW-AUTH-REDIRECT
         × [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（反斜線） 36ms
         × [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（夾帶 tab） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 84ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 29ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 23ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 24ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 21ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 21ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 23ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 19ms
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal []
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal []
     Test Files  2 failed (2)
          Tests  12 failed | 3 passed | 68 skipped (83)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (2138fd630ea3a98a29d33f4bd254d4f22e97e52b)
    ```
    - mutate（移除來源相同檢查）：`bash scripts/verify-test-evidence.sh mutate --file web/src/utils/redirect.ts --from "new URL(value, window.location.origin).origin === window.location.origin ? value : null" --to "value" -- docker compose exec -T web npx vitest run src/utils/redirect.test.ts src/pages/buyer/RealNamePage.test.ts -t "BW-AUTH-REDIRECT"`，退出碼 0
    ```text
    $ docker compose exec -T web npx vitest run src/utils/redirect.test.ts src/pages/buyer/RealNamePage.test.ts -t BW-AUTH-REDIRECT
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶 tab） 4ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶換行） 1ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（夾帶歸位） 0ms
         × [BW-AUTH-REDIRECT-006] confirm_WhenRedirectUnsafe_StaysOnPage（夾帶 tab） 30ms
    AssertionError: expected '/\t/evil.example.com' to be null
    AssertionError: expected '/\n/evil.example.com' to be null
    AssertionError: expected '/\r/evil.example.com' to be null
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal []
     Test Files  2 failed (2)
          Tests  4 failed | 13 passed | 47 skipped (64)
    結果：測試如預期失敗
    ```
- [x] 3.2 登入與註冊之間保留 `redirect`（BW-AUTH-REDIRECT-001、002、003、005）
  - 測試：`BuyerLayout.test.ts`（詳情頁、首頁、登入頁、註冊頁的兩個連結；不安全值不沿用）、`LoginPage.test.ts` 與 `RegisterPage.test.ts`（頁內連結、註冊成功後的導向，各以安全值與 `//evil.example.com` 測試，不安全時兩者都不帶 `redirect`）；001 以真實路由串接註冊與登入兩頁。
  - 預期 RED：「註冊」連結沒有 `redirect`；註冊成功後導向的登入頁沒有 `redirect`。
  - 實作：頂列兩個連結共用同一組 query，頁內連結與註冊成功導向沿用。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（修改本 task 的正式程式碼前）：`docker compose exec -T web npx vitest run src/layouts/BuyerLayout.test.ts src/pages/buyer/LoginPage.test.ts src/pages/buyer/RegisterPage.test.ts -t "BW-AUTH-REDIRECT|BW-LOGIN-REDIRECT|導向登入頁"`（BW-AUTH-REDIRECT-004 已由 3.1 實作，此時通過；首頁不帶的案例為保護案例）
    ```text
         × 提供正確 Email／密碼／驗證碼送出後呼叫註冊 API 成功並導向登入頁 104ms
         × [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_安全值沿用 23ms
         × [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_不安全值不沿用 19ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_安全值沿用 17ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_不安全值不沿用 16ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_活動頁帶目前網址 41ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_登入頁沿用既有 redirect 13ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_註冊頁沿用既有 redirect 8ms
         × [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（登入頁） 6ms
         × [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（註冊頁） 4ms
         × [BW-AUTH-REDIRECT-001] registerThenLogin_FromEventPage_ReturnsToThatEvent 1134ms
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_活動頁帶目前網址
    AssertionError: expected '/register' to be '/register?redirect=/events/event-1' // Object.is equality
    Expected: "/register?redirect=/events/event-1"
    Received: "/register"
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_登入頁沿用既有 redirect
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_註冊頁沿用既有 redirect
    AssertionError: expected '/register' to be '/register?redirect=/orders' // Object.is equality
    Expected: "/register?redirect=/orders"
    Received: "/register"
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（登入頁）
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（註冊頁）
    AssertionError: expected '/login?redirect=//evil.example.com' to be '/login' // Object.is equality
    Expected: "/login"
    Received: "/login?redirect=//evil.example.com"
     FAIL  src/layouts/BuyerLayout.test.ts > BuyerLayout 未登入時的「登入」連結 > [BW-AUTH-REDIRECT-001] registerThenLogin_FromEventPage_ReturnsToThatEvent
    AssertionError: expected '/' to be '/events/event-1' // Object.is equality
    Expected: "/events/event-1"
    Received: "/"
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_安全值沿用
    AssertionError: expected '/register' to deeply equal { name: 'register', …(1) }
    - Expected:
    + Received:
     FAIL  src/pages/buyer/LoginPage.test.ts > LoginPage > [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_不安全值不沿用
    AssertionError: expected '/register' to deeply equal { name: 'register', query: {} }
    - Expected:
    + Received:
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > 提供正確 Email／密碼／驗證碼送出後呼叫註冊 API 成功並導向登入頁
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'login', query: {} } ]
    Received:
    -   {
    -     "name": "login",
    -     "query": {},
    -   },
    +   "/login",
    Number of calls: 1
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_安全值沿用
    AssertionError: expected '/login' to deeply equal { name: 'login', …(1) }
    - Expected:
    + Received:
     FAIL  src/pages/buyer/RegisterPage.test.ts > RegisterPage > [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_不安全值不沿用
    AssertionError: expected '/login' to deeply equal { name: 'login', query: {} }
    - Expected:
    + Received:
     Test Files  3 failed (3)
          Tests  11 failed | 21 passed | 42 skipped (74)
    ```
    - GREEN：三個測試檔與 `redirect.test.ts` 整檔執行
    ```text
     ✓ src/utils/redirect.test.ts (14 tests) 5ms
     ✓ src/pages/buyer/RegisterPage.test.ts (16 tests) 568ms
     ✓ src/pages/buyer/LoginPage.test.ts (35 tests) 872ms
     ✓ src/layouts/BuyerLayout.test.ts (23 tests) 1698ms
     Test Files  4 passed (4)
          Tests  88 passed (88)
    ```
    - 重構：N/A（三處共用的 query 組法於實作時即抽成 `toRedirectQuery`）
    - 還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/layouts/BuyerLayout.vue --path web/src/pages/buyer/LoginPage.vue --path web/src/pages/buyer/RegisterPage.vue -- <同 RED 命令>`，退出碼 0；執行後 `git stash list` 無內容（`LoginPage` 一併退回 3.1 之前，故 004 案例也失敗）
    ```text
    $ git stash push -u -- web/src/layouts/BuyerLayout.vue web/src/pages/buyer/LoginPage.vue web/src/pages/buyer/RegisterPage.vue
    Saved working directory and index state WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ git stash list
    stash@{0}: WIP on feature/auth-session-continuity: bef01ea spec：auth-session-continuity（登入狀態延續與登入註冊返回原頁）提案文件
    $ docker compose exec -T web npx vitest run src/layouts/BuyerLayout.test.ts src/pages/buyer/LoginPage.test.ts src/pages/buyer/RegisterPage.test.ts -t BW-AUTH-REDIRECT|BW-LOGIN-REDIRECT|導向登入頁
         × 提供正確 Email／密碼／驗證碼送出後呼叫註冊 API 成功並導向登入頁 102ms
         × [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_安全值沿用 24ms
         × [BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_不安全值不沿用 21ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 89ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 30ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 28ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 26ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（protocol-relative） 25ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（反斜線） 21ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（絕對網址） 24ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶 tab） 27ms
           × [BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（夾帶換行） 21ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_安全值沿用 16ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_不安全值不沿用 14ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_活動頁帶目前網址 38ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_登入頁沿用既有 redirect 14ms
         × [BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-003] registerLink_註冊頁沿用既有 redirect 8ms
         × [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（登入頁） 6ms
         × [BW-AUTH-REDIRECT-005] headerLinks_WhenRedirectUnsafe_DropIt（註冊頁） 5ms
         × [BW-AUTH-REDIRECT-001] registerThenLogin_FromEventPage_ReturnsToThatEvent 1136ms
    AssertionError: expected '/register' to be '/register?redirect=/events/event-1' // Object.is equality
    AssertionError: expected '/register' to be '/register?redirect=/orders' // Object.is equality
    AssertionError: expected '/login?redirect=//evil.example.com' to be '/login' // Object.is equality
    AssertionError: expected '/' to be '/events/event-1' // Object.is equality
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/' ] ]
    AssertionError: expected [ [ '//evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ 'https://evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\t/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected [ [ '/\n/evil.example.com' ] ] to deeply equal [ [ '/admin' ] ]
    AssertionError: expected '/register' to deeply equal { name: 'register', …(1) }
    AssertionError: expected '/register' to deeply equal { name: 'register', query: {} }
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'login', query: {} } ]
    AssertionError: expected '/login' to deeply equal { name: 'login', …(1) }
    AssertionError: expected '/login' to deeply equal { name: 'login', query: {} }
     Test Files  3 failed (3)
          Tests  21 failed | 11 passed | 42 skipped (74)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (c9b0242de4bf88e9aed27941adaf7207b3fffbf6)
    ```

## 4. 收尾

- [x] 4.1 更新 `docs/api-conventions.md` 的前端認證說明（含前端自建的兩個 `title`）；在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 新增三項待辦（見 design Risks）：以 Web Locks 讓各分頁依序換發、換發後帳號不同時不重試原請求、切換主辦方的回應晚到時不覆蓋新帳號。TDD：N/A（純文件），以 `bash scripts/check-doc-paths.sh` 檢查。
    - TDD：N/A（純文件）
    - `docs/api-conventions.md` 前端認證列已更新（含 `SessionRenewalUnavailable`、`LoginCancelled`）；待辦檔新增「登入狀態延續」小節三項
    - `bash scripts/check-doc-paths.sh`
    ```text
    OK: 所有 docs 路徑引用都存在
    ```
- [x] 4.2 hardener 最終檢查：並發換發、作廢結果、例外分支、Token 不出現在訊息或 log。
  - 紀錄：
    - 依 `.claude/skills/hardener/SKILL.md` 檢查清單（該清單以 C# 為主，前端套用參數驗證、狀態驗證、並發、例外邊界、日誌遮蔽五項；Entity 存在性、CancellationToken、交易鎖定不適用：本 change 沒有後端程式碼，換發流程沒有可傳遞的取消訊號）
    - 套用前必答：輸入驗證位置為 `utils/redirect.ts`（URL 參數）與既有表單規則；權限仍由後端 Policy 判定，未變更；無資料庫查詢、無悲觀鎖
    - 並發換發：single-flight 沿用；序號與保存的 Token 比對在每個 await 之後都有檢查；登入期間登出以登出計數判定。作廢結果：不寫入登入狀態、撤銷新 Token（1.2 的案例與 mutate 覆蓋）
    - 例外分支：換發、會員資料查詢失敗分為拒絕／暫時兩類；撤銷失敗為盡力而為並註明理由。Token 不出現在訊息或 log：錯誤訊息皆為固定字串，`console.` 在 `auth.ts`、`httpClient.ts`、`redirect.ts`、`captcha.ts` 與四個改動的 .vue 中沒有任何呼叫
    - 缺漏一項並補上：`toSafeRedirect` 對 `/<tab>/`、`/<tab>/[` 這類移除 tab 後不合法的值會丟出 `TypeError`（版面渲染與登入後導向會失敗）
    - RED：`docker compose exec -T web npx vitest run src/utils/redirect.test.ts`
    ```text
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後不是合法網址） 4ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後主機名稱不合法） 0ms
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後不是合法網址）
     FAIL  src/utils/redirect.test.ts > toSafeRedirect > [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後主機名稱不合法）
    TypeError: Invalid URL
     Test Files  1 failed (1)
          Tests  2 failed | 14 passed (16)
    TypeError: Invalid URL
    ```
    - GREEN（同一命令）
    ```text
     ✓ src/utils/redirect.test.ts (16 tests) 5ms
     Test Files  1 passed (1)
          Tests  16 passed (16)
    ```
    - 重構：N/A
    - 還原驗證：`bash scripts/verify-test-evidence.sh mutate --file web/src/utils/redirect.ts --from "    return null" --to "    throw new TypeError('Invalid URL')" -- <同 RED 命令>`（`redirect.ts` 為新檔，以 mutate 代替 restore），退出碼 0
    ```text
    mutation:     return null ->     throw new TypeError('Invalid URL')
    $ docker compose exec -T web npx vitest run src/utils/redirect.test.ts
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後不是合法網址） 2ms
         × [BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（移除 tab 後主機名稱不合法） 0ms
    TypeError: Invalid URL
     Test Files  1 failed (1)
          Tests  2 failed | 14 passed (16)
    結果：測試如預期失敗
    ```
- [x] 4.3 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate auth-session-continuity`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
    - `docker compose exec -T web npx vitest run`（單獨執行）
    ```text
     Test Files  66 passed (66)
          Tests  1591 passed (1591)
       Duration  39.78s (transform 158.16s, setup 0ms, import 268.44s, tests 151.00s, environment 97.08s)
    ```
    - `docker compose exec -T web npx vue-tsc -b --noEmit`：退出碼 0，沒有任何輸出
    - `docker compose exec -T web npm run lint`：退出碼 0
    ```text
    > web@0.0.0 lint
    > eslint .
    ```
    - `docker compose exec -T web npm run test:bundle`
    ```text
     ✓ build-checks/bundle-splitting.test.ts (25 tests) 6493ms
     Test Files  1 passed (1)
          Tests  25 passed (25)
       Duration  6.73s (transform 94ms, setup 0ms, import 121ms, tests 6.49s, environment 0ms)
    ```
    - `openspec validate auth-session-continuity` 與 `bash scripts/check-doc-paths.sh`
    ```text
    Change 'auth-session-continuity' is valid
    OK: 所有 docs 路徑引用都存在
    ```
  - 第 1 輪 strict-reviewer（PASS）後補測試：登出後登入 API 才回應失敗時保留原本的失敗原因（正式程式碼未改，屬既有行為的保護，RED 為 N/A，以 mutate 證明測試擋得住）；另於 `docs/todo/` 補記後端寬限期。
    - `bash scripts/verify-test-evidence.sh mutate --file web/src/stores/auth.ts --from "    const tokens = await authApi.login(email, password, captchaToken, captchaAnswer)" --to "    const tokens = await authApi.login(email, password, captchaToken, captchaAnswer).catch((error) => { if (isCancelled()) cancelLogin([]); throw error })" -- docker compose exec -T web npx vitest run src/stores/auth.test.ts`
    ```text
     × [BW-RENEW-014] 登出後登入 API 才回應失敗：保留登入 API 的失敗原因 9ms
    AssertionError: expected ApiError: 登入期間已登出，請重新登入。 { …(2) } to be ApiError: 帳號或密碼錯誤。 { status: 401, …(1) } // Object.is equality
     Test Files  1 failed (1)
          Tests  1 failed | 55 passed (56)
    結果：測試如預期失敗
    ```
    - 還原後同一測試檔：
    ```text
     ✓ src/stores/auth.test.ts (56 tests) 33ms
     Test Files  1 passed (1)
          Tests  56 passed (56)
    ```
  - 對抗式審查（PASS）重跑全套 `docker compose exec -T web npx vitest run`：
    ```text
     Test Files  66 passed (66)
          Tests  1592 passed (1592)
       Duration  40.78s
    ```
  - 審查後只改 `auth.test.ts` 一個測試名稱（拿掉不符 Scenario 的編號 `BW-RENEW-001`，斷言未改）與待辦文字。
- [x] 4.4 真實瀏覽器驗證：未登入時頂列與頁內連結的 `redirect`、登入失敗後驗證碼更新、不安全的 `redirect` 不傳遞；需要登入帳號的部分記錄限制。
  - 紀錄：
    - 環境：Chrome、`https://localhost:15173`、未登入，結果以頁面內腳本讀取 `href`／`location` 取得
    - `/events/{id}?from=x`：頂列「登入」為 `/login?redirect=/events/{id}?from=x`、「註冊」為 `/register?redirect=/events/{id}?from=x`；點「註冊」→「已經有帳號？登入」後網址仍帶同一個 `redirect`
    - `/login?redirect=//evil.example/a` 與 `/login?redirect=/%09/evil.example`：頁面上的登入、註冊連結為 `/login`、`/register`、`/register`，不帶 `redirect`
    - 登入失敗：在頁面內把登入 API 換成固定回應（假帳號，請求沒有送到後端），驗證碼 API 為真實後端
    ```text
    401 InvalidCredentials  重新取得驗證碼、圖片改變、輸入清空
    500 ServerError         重新取得驗證碼、圖片改變、輸入清空
    400 CaptchaInvalid      重新取得驗證碼、圖片改變、輸入清空
    429 TooManyRequests     不重新取得，保留輸入，顯示「登入嘗試過於頻繁，請稍後再試」
    400 Validation          不重新取得，保留輸入
    ```
    - 未在瀏覽器驗證（需要登入帳號與驗證碼）：登入成功後返回原頁、換發暫時失敗維持登入、換發期間登出、`RealNamePage` 返回原頁；這些只有元件與 store 測試
