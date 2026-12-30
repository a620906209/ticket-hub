# Design

## Context

- `httpClient.ts` 的 `requestWithRefresh` 收到 401 後換發一次，再以相同的 `options`（含 `body`）重試。Access Token 在 `fetchResponse` 送出時才讀取，請求內容則在呼叫當下就固定。
- `switchOrganizerContext(organizerId, refreshToken)` 把 Refresh Token 放在請求內容。換發會輪替它，`SwitchOrganizerContextHandler` 只接受 `Active` 的 Token，重試因此回 401。
- 送出後會因換發而失效的請求內容只有這一處：`refresh` 與 `logout` 也帶 Refresh Token，但它們用 `request()`，不經換發重試。
- 兩個呼叫端 `MyOrganizersPage.vue`、`OrganizerApplyPage.vue` 目前在沒有保存 Token 時直接返回，不顯示任何訊息。

## Goals / Non-Goals

**Goals:**

- Access Token 過期後第一次切換即成功。

**Non-Goals:**

- 後端與 API 契約、換發與跨分頁鎖定的流程、同一帳號在另一個分頁切換主辦方後的重試行為。

## Decisions

### 決策 1：請求內容在每次送出時產生（ADR 0054）

- `RequestOptions` 新增選用欄位 `getBody?: () => unknown`，由 `fetchResponse` 在送出時呼叫，結果與 `body` 走相同的 JSON 序列化與 `Content-Type`。一個請求只使用 `body` 或 `getBody` 其中之一。
- `switchOrganizerContext` 的第二個參數改為 `getRefreshToken: () => string | null`，以 `getBody` 取得 Token。呼叫端傳入 `authStore.getCurrentRefreshToken`。
- API 層維持不 import auth store，與 `configureHttpClientAuth` 的注入做法一致。
- 既有保護不變：每個請求最多重試一次；帳號已變更時不重試（`throwIfAccountChanged`）；切換結果只套用於同一帳號（`applySwitchedAccessToken`）。

### 決策 2：沒有保存 Refresh Token 時不送出並提示（ADR 0055）

`switchOrganizerContext` 在 `getBody` 內取得 `null` 時，丟出 `ApiError(503, title: SessionRenewalUnavailable, detail: 「暫時無法確認登入狀態，請稍後再試一次。」)`，與換發暫時失敗時相同。這個錯誤：

- 在呼叫 `fetch` 之前丟出，請求確定沒有送出。
- 不是 401，不會再觸發換發；`isUnknownResult` 為 false，不會顯示「未收到切換結果」。

第一次送出與重試共用這個檢查，兩個頁面原本的提前返回因此移除。`OrganizerApplyPage` 的自動切換本來就忽略所有失敗，畫面不變。

`httpClient.ts` 內既有的同一個錯誤抽成共用函式，避免文案重複。

## 跨模組慣例對照

| 項目 | 依據 `docs/api-conventions.md` | 本次 |
|---|---|---|
| 前端 401 處理 | single-flight 換發一次並重放原請求 | 沿用；補上「請求內容含會隨換發改變的值時，以 `getBody` 在送出時取得」 |
| 前端自建錯誤 | `ApiError(503, title: SessionRenewalUnavailable)` | 沿用，適用情況增加「切換時沒有保存的 Refresh Token」，同步更新該文件 |
| 寫入結果不明 | 逾時、網路中斷、502、504 | 沿用，不變 |

API 端點、回應與欄位命名沒有改變。

## 安全確認

- **輸入驗證**：沒有新增外部輸入。請求內容的欄位不變，由 Application 層的 `SwitchOrganizerContextHandler` 在查詢資料庫前以既有的 FluentValidation 驗證；沒有拼接 SQL 或 shell 指令。
- **資料庫**：後端不修改。既有查詢為 EF Core LINQ（參數化），沒有逐筆查詢，本次不變。
- **權限**：端點要求登入，由 `OrganizerController` 的 `[Authorize]` 在授權 middleware 檢查；Token 屬於呼叫者、使用者是該主辦方成員、主辦方為 `Approved`，由 `SwitchOrganizerContextHandler` 檢查，兩層都不變。前端在重試前確認帳號未變更；即使之後另一個分頁改存其他帳號的 Token，後端也會因 Token 不屬於呼叫者而回 401，不會切換到錯誤的帳號。
- **前端**：Refresh Token 仍只放在請求內容，不寫入網址、畫面或日誌，儲存方式不變。訊息為固定文字，經 Element Plus 以文字顯示。Auth Header 由 `httpClient.ts` 帶入。

## 測試策略

重現需要經過真正的 auth store、`httpClient.ts` 與頁面，因此新增的測試不 mock 這三者，只以假的 `fetch` 模擬後端：Access Token 過期回 401、換發輪替 Refresh Token、切換端點只接受目前有效的 Token。既有頁面測試繼續 mock API，改為驗證傳入的函式回傳目前的 Token。

## Risks / Trade-offs

- `getBody` 與 `body` 同時存在時語意不明 → 型別註解寫明擇一，目前只有一個使用處。
- 另一個分頁已登出時，本分頁按「切換」會一直看到「暫時無法確認登入狀態」。單按「切換」不會改變這個狀態，要等本分頁另一個需驗證的請求收到 401，或重新整理頁面，才會更新登入狀態 → 比目前沒有反應清楚；分辨另一個分頁是登出還是正在登入不在本次範圍。
- 換發成功到重試送出之間，另一個分頁改存其他帳號的 Token 時，重試會回 401 並顯示後端訊息 → 時間極短，且不會切換到錯誤的帳號，不另外處理。

## 部署

只有前端變更，沒有資料異動；回復舊版即可還原。
