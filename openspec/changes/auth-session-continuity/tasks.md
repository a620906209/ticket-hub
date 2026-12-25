> 每個 task 先寫測試並取得 RED，再改正式程式碼。測試命令：`docker compose exec -T web npx vitest run <檔案> -t "<編號>"`。紀錄一律貼輸出原文。還原驗證使用 `bash scripts/verify-test-evidence.sh`。

## 1. 換發 Token

- [ ] 1.1 換發結果三態與暫時失敗的處理（BW-RENEW-001、002、003、004、005，WRT-TIMEOUT-008，既有 Scenario「Access Token 過期但可成功換發」「Refresh Token 也已失效」）
  - 測試：`auth.test.ts`（各狀態碼、逾時、網路中斷的登入狀態與保存的 Token；`401`／`404` 仍清除）、`httpClient.test.ts`（原請求不重試、錯誤為 503 且訊息正確、不屬於結果不明；再次 401 會重新換發）、`EventDetailPage.test.ts`（005：以真實 `httpClient` 與 auth store 搭配模擬 `fetch`，或以該錯誤模擬下單 API）。既有 `[WRT-TIMEOUT-008]` 與 `auth.test.ts` 中「refreshSession 失敗清空登入狀態」依新規則改寫。
  - 預期 RED：暫時失敗後 Refresh Token 被刪除、登入狀態被清除；原請求以 401 結束。
  - 實作：`refreshSession()` 回傳三態，`httpClient` 依結果重試、丟回 401 或丟出 503。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 作廢的換發結果不改變登入狀態（BW-RENEW-006～014）
  - 測試：`auth.test.ts`，以可控制的 Promise 排出「換發未回應」與「會員資料查詢未回應」兩個時間點，分別登出、登入其他帳號、直接改寫 `localStorage`；`refreshSession()` 與 `bootstrapAsync()` 都要涵蓋；另含登入 API 已成功但會員資料查詢未回應時換發回應。斷言登入狀態、會員、保存的 Token、撤銷呼叫的參數、`refreshSession()` 的回傳值，以及撤銷失敗時沒有未處理的例外；009 與恢復期間保存的 Token 被另一分頁移除時斷言 `bootstrapError` 為 false，012 斷言為 true 且再次恢復會送出新 Token。013 分成兩個案例，登入 API 成功後分別呼叫 `bootstrapAsync()` 與 `refreshSession()`；`refreshSession()` 案例先設 `bootstrapError` 為 true 且不呼叫 `bootstrapAsync()`（它一開始就會清除該值，合在一起會假通過），斷言沒有以舊 Token 呼叫換發，登入完成後三項狀態都屬於後登入的帳號且 `bootstrapError` 為 false；014 含登入 API 回應前登出、會員資料查詢期間登出（查詢成功與失敗）三個案例，並斷言新舊 Refresh Token 都有撤銷，另在 `LoginPage.test.ts` 斷言訊息與未導向。另以真實 auth store 搭配 `httpClient` 與模擬 `fetch`，斷言 006、007、008、010、011 的原請求只送出一次，006、007、011 以 `401` 結束，008、010 以 `SessionRenewalUnavailable` 結束。
  - 預期 RED：登出後又變為已登入；後來登入的帳號被覆蓋或清除；登入途中以舊帳號的 Token 換發；沒有撤銷呼叫；原請求被送出第二次。
  - 實作：序號加上保存 Token 比對，作廢時撤銷新 Token；登入 API 成功時移除舊 Token，登入完成時重新寫入全部狀態。
  - 紀錄（RED／GREEN／重構／還原驗證；mutate 分別拿掉序號、Token 比對、撤銷、登入時移除舊 Token、登入完成時重新寫入 Access Token、登入完成時清除 `bootstrapError`、登入完成前的登出計數檢查，以及作廢時改回 `renewed`）：

## 2. 驗證碼

- [ ] 2.1 登入與註冊失敗後換發驗證碼（BW-AUTH-CAPTCHA-001、002，BW-AUTH-UNKNOWN-004，既有 Scenario「登入失敗顯示錯誤訊息」「LRL-009」）
  - 測試：`LoginPage.test.ts`（401、403、500 換發；429、`Validation` 不換發；其他欄位與訊息保留）、`RegisterPage.test.ts`（409、500 換發；429、`Validation` 不換發）。兩頁既有的 `[WRT-UNKNOWN-002]` 目前斷言 500 後驗證碼保留、`getCaptcha` 只呼叫一次，與新規則相反，須改寫。
  - 預期 RED：401、409、500 之後驗證碼輸入未清空、`getCaptcha` 未再次呼叫。
  - 實作：以共用函式判斷驗證碼是否確定未被使用，兩頁共用。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. redirect

- [ ] 3.1 共用安全檢查（BW-AUTH-REDIRECT-004、006）
  - 測試：新增 `utils/redirect.test.ts`（合法路徑含 query 與 hash；`//`、`/\`、`https:`、不以 `/` 開頭、夾帶 tab／換行、陣列、空字串、缺少）；`LoginPage.test.ts`（一般會員、平台管理員）；`RealNamePage.test.ts` 既有測試維持通過，並補 006 的 `/\` 與夾帶 tab。
  - 預期 RED：傳給路由的目標為 `//evil.example.com`（登入頁）與 `/\evil.example.com`（實名頁）；斷言傳給 `router.push`／`replace` 的值，不以真實路由的結果頁判斷。
  - 實作：`utils/redirect.ts`，`LoginPage`、`RealNamePage` 改用。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.2 登入與註冊之間保留 `redirect`（BW-AUTH-REDIRECT-001、002、003、005）
  - 測試：`BuyerLayout.test.ts`（詳情頁、首頁、登入頁、註冊頁的兩個連結；不安全值不沿用）、`LoginPage.test.ts` 與 `RegisterPage.test.ts`（頁內連結、註冊成功後的導向，各以安全值與 `//evil.example.com` 測試，不安全時兩者都不帶 `redirect`）；001 以真實路由串接註冊與登入兩頁。
  - 預期 RED：「註冊」連結沒有 `redirect`；註冊成功後導向的登入頁沒有 `redirect`。
  - 實作：頂列兩個連結共用同一組 query，頁內連結與註冊成功導向沿用。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 4. 收尾

- [ ] 4.1 更新 `docs/api-conventions.md` 的前端認證說明（含前端自建的兩個 `title`）；在 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 新增三項待辦（見 design Risks）：以 Web Locks 讓各分頁依序換發、換發後帳號不同時不重試原請求、切換主辦方的回應晚到時不覆蓋新帳號。TDD：N/A（純文件），以 `bash scripts/check-doc-paths.sh` 檢查。
- [ ] 4.2 hardener 最終檢查：並發換發、作廢結果、例外分支、Token 不出現在訊息或 log。
  - 紀錄：
- [ ] 4.3 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate auth-session-continuity`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
- [ ] 4.4 真實瀏覽器驗證：未登入時頂列與頁內連結的 `redirect`、登入失敗後驗證碼更新、不安全的 `redirect` 不傳遞；需要登入帳號的部分記錄限制。
  - 紀錄：
