## Why

買家或主辦方人員在同一個瀏覽器開多個分頁，或途中換帳號時，登入狀態會錯亂：

- 兩個分頁同時換發 Refresh Token 時，可能兩個分頁都被登出。
- 另一個分頁改登入其他帳號後，本分頁以原帳號送出的操作（例如下單）會改用新帳號重試。
- 切換主辦方的回應在改登入其他帳號後才到達時，舊帳號的 Access Token 會蓋掉新帳號的。
- 登入途中會員資料查詢失敗時，會刪掉另一個分頁剛存入的 Refresh Token，使那個分頁之後被登出。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「登入狀態延續」中對應的四項，以及同節的「同一分頁恢復登入與換發重疊」（由依序換發一併解決）。

## What Changes

- 同一瀏覽器的各分頁依序換發；等候超過 30 秒時以既有的「暫時無法確認登入狀態」結束。
- 請求收到 `401` 時本分頁已改為其他帳號，或換發後變成其他帳號，不重試原請求，並提示帳號已變更；收到 `401` 時本分頁已登出，不換發；本分頁改為新帳號時，Access Token 與會員資料一起更換。
- 切換主辦方的回應到達時已登出或已換帳號，就不套用、不導向，並提示。
- 登入未完成時，不刪除另一個分頁保存的 Refresh Token。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `buyer-web-ui`：新增「多個分頁依序換發登入狀態」「帳號已變更時不重試原請求」「換發後的帳號與會員資料一起更換」「登入未完成時保留另一個分頁的登入狀態」；修改「Access Token 過期時前端自動換發，換發失敗導回登入頁」，讓換發成功的重試與保留會員資料以帳號未變為前提。
- `admin-web-ui`：修改「使用者可透過介面查看與切換自己所屬的主辦方」，加入過期切換回應的處理。

## Impact

- 前端：`stores/auth.ts`、`api/httpClient.ts`、`api/auth.ts`、`utils/jwt.ts`、新增的 `utils/crossTabLock.ts`、`MyOrganizersPage.vue`、`OrganizerApplyPage.vue` 與對應測試；新增一個雙分頁的瀏覽器測試。所有共用 `httpClient` 的買家端與後台頁面一併生效。
- 文件：`docs/api-conventions.md` 的前端認證與結果不明說明、`docs/adr/0030`～`0033`、來源待辦。
- 後端、API、資料庫、相依套件：無變更。
- 規模：2 個 capability、12 項 task，未達拆分門檻。後端對剛輪替的 Refresh Token 提供寬限期，依使用者選擇的拆法另開 change。
