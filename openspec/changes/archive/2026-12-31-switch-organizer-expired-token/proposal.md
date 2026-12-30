# Proposal

## Why

Access Token 過期後，第一次按「切換」主辦方會失敗，再按一次才成功。前端收到 401 後會換發並重試，但重試沿用第一次的請求內容，其中的 Refresh Token 已在換發時輪替，後端因此再回 401，畫面顯示「Refresh token 無效或已過期，請重新登入。」，實際上使用者仍在登入狀態。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「Access Token 過期後第一次切換主辦方會失敗」。原因由讀碼得出，實作時以會失敗的測試先行重現。

## What Changes

- 切換主辦方的請求改在每次送出時讀取瀏覽器保存的 Refresh Token，換發後的重試因此帶新的 Token，一次即可成功。
- 送出時沒有保存的 Refresh Token，就不送出並提示「暫時無法確認登入狀態，請稍後再試一次。」。目前這個情況按「切換」沒有任何反應。
- 申請主辦方後的自動切換使用同一套邏輯，畫面結果不變。

不包含：後端與 API 契約、換發流程本身、同一帳號在另一個分頁切換主辦方後的重試行為（另列待辦）。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `admin-web-ui`：「使用者可透過介面查看與切換自己所屬的主辦方」補上每次送出使用的 Refresh Token，以及沒有保存時的行為；「使用者可透過介面申請建立主辦方」補上自動切換在沒有保存時不送出的例外。

規模：1 個 capability、5 項 task，未超過拆分門檻，不拆分。

## Impact

- 前端：`web/src/api/httpClient.ts`、`web/src/api/organizers.ts`、`MyOrganizersPage.vue`、`OrganizerApplyPage.vue` 與對應測試。
- 文件：`docs/api-conventions.md` 的前端換發說明。
- 後端、資料庫、設定：不修改。
