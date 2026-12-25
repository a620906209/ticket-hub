## Why

登入狀態的維持與登入流程有幾個會讓買家白做一次或被誤登出的問題：

- 換發 Token 只要遇到暫時性錯誤（逾時、5xx）就清除登入狀態並刪除 Refresh Token，排隊等待中的買家須重新登入。
- 換發期間登出，換發完成後又恢復登入；共用電腦上的下一位使用者可取得帳號。
- 驗證碼在比對帳密之前就會被用掉，但登入、註冊失敗後畫面仍留著舊驗證碼，買家再送一次必定先遇到驗證碼錯誤。
- 從活動頁先註冊再登入的買家回不到原本的活動頁；登入頁對 `redirect` 只檢查是字串，站外網址也會交給路由，登入後停在無效頁面。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`（第 7、8、93、94、95 行的項目）。

## What Changes

- 只有伺服器明確拒絕（`401`、`404`）時才清除登入狀態；暫時無法換發時維持登入，原請求以可重試的錯誤結束。
- 換發期間登出、登入或其他分頁改變 Refresh Token 時，捨棄這次換發結果，並撤銷剛取得的 Token。
- 登入與註冊送出後失敗時換發驗證碼，確定未被使用的 `429` 與欄位驗證失敗除外。
- 登入與註冊之間保留 `redirect`；登入頁與實名登記頁共用同一套安全檢查。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `buyer-web-ui`：新增「登入與註冊之間保留原本要前往的頁面」；修改「買家可透過介面註冊與登入」「Access Token 過期時前端自動換發，換發失敗導回登入頁」；另四條 Requirement 只調整用語或引用新規則：「買家可選位並送出訂單」（`401` 限定為換發被明確拒絕）、「買家可透過「實名資料」頁查看與登記實名」與「未登入使用者存取需登入頁面或執行需登入操作時導向登入頁」（`redirect` 安全條件）、「等待中查詢排隊狀態失敗時自動重試」。
- `web-request-timeout`：換發請求逾時的處理改為暫時無法換發。

## Impact

- 前端：`stores/auth.ts`、`api/httpClient.ts`、`LoginPage.vue`、`RegisterPage.vue`、`RealNamePage.vue`、`BuyerLayout.vue`、新的 `redirect` 檢查函式與對應測試。後台頁面共用 `httpClient`，換發規則一併生效。
- 文件：`docs/api-conventions.md` 的前端認證說明。
- 後端、API、資料庫：無變更。
- 規模：2 個 capability，不需拆分。
