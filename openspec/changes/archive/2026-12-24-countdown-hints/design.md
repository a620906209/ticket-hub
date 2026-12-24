# Design

## Context

- `GetMyQueueStatusHandler` 已取得 `PurchaseQueueEntry`，其 `AdmissionExpiresAtUtc` 在入場時寫入；逾時但尚未落地的紀錄由 Handler 推導為 `Expired`。
- `EventDetailPage.vue` 的 `refreshQueueStatus()` 在狀態不是 `Waiting` 時停止輪詢，入場後不再查詢。
- `useHoldCountdown(getDeadline)` 以期限與目前時間相減產生「MM:SS」，回到前景立即更正，期限為 `null` 時停止；訂單明細已使用。

## Goals / Non-Goals

**Goals**：買家看得到剩餘時間；逾時在送出前就知道；背景分頁能發現已放行。

**Non-Goals**：不改逾時秒數與放行規則；不做瀏覽器通知或音效；不處理等待人數的朗讀（待辦第 10 項）；不改日期格式（待辦第 7 項）。

## Decisions

### 決策 1：回應新增 `admissionExpiresAtUtc`

`QueueStatusDto` 新增 `DateTime? AdmissionExpiresAtUtc`，只有推導後狀態為 `Admitted` 時有值，其他狀態一律 `null`，避免前端拿到過去的時間又誤以為仍有資格。`queueModeEnabled = false` 時仍如實回傳，由前端決定是否顯示，與既有 `status` 的處理一致。

### 決策 2：入場狀態集中在 `useQueueAdmission`

新增 `web/src/composables/useQueueAdmission.ts`，輸入「目前有效的入場到期時間」（未入場、排隊模式關閉或非販售中時為 `null`）、是否正在送出訂單、重新查詢函式；輸出剩餘時間文字、是否歸零。它負責：

- 歸零後 2 秒查詢一次（規格上限 3 秒；延遲理由與 `EXPIRY_REFETCH_DELAY_MS` 相同）。
- 訂單送出中或頁面正在重新載入時先不查，等結束且仍在入場狀態才查。重新載入本身會查一次排隊狀態，若同時觸發，`refreshQueueStatus()` 會直接略過後到的查詢，那一次就白白用掉。
- 每個到期時間只查一次；到期時間改變（重新排隊後再次入場）才重新計。
- 離開頁面時取消計時。

`EventDetailPage.vue` 已超過 1400 行，不再把計時邏輯寫進去。頁面只提供查詢函式。離開導覽尚未完成時（目標頁載入中）買家仍在本頁，照常查詢：查詢沒有副作用，若因此略過，導覽失敗後就不會再查；退回選位已由既有的 `resyncAfterFailedLeave` 補做。

### 決策 3：查詢結果的處理

沿用 `refreshQueueStatus()`：

- `Expired`：既有的 `canPurchase` 轉為 false，確認步驟由既有 watcher 退回選位並移除 `step`，畫面改為加入排隊。已選內容不清空。另顯示「入場資格已到期，請重新加入排隊」。
- 仍為 `Admitted`（本機時鐘較快）：維持可購買，顯示「入場時間已到，請盡快送出訂單」，不再查詢；之後真的逾時由下單的 `403 QueueAdmissionRequired` 處理。
- 查詢失敗：沿用既有「查詢排隊狀態失敗」訊息，維持目前畫面，不重試。頁面正顯示「載入活動資訊失敗」時保留該錯誤：它附帶「重試」，被取代後買家只能重新整理整頁；按「重試」本來就會一併查排隊狀態。

停留期間任何查詢（自動查詢、下單一般失敗後的重新載入）使狀態由 `Admitted` 變為 `Expired` 時，都顯示「入場資格已到期」訊息，否則一般失敗的重新載入先查到逾時，買家會看不到原因。例外有二：送出時收到 403 `QueueAdmissionRequired`，已有頁面頂端訊息，不重複顯示；訂單已成立但買家仍留在本頁時，這次的紀錄已是 `Completed`，後端會改回傳更早的 `Expired` 紀錄，並不是這次的資格到期，因此到下次加入排隊成功前都不顯示。訊息只在加入排隊畫面顯示時出現（查詢回來時剛好停售則由停售提示說明），買家重新加入排隊成功後清除。

### 決策 4：朗讀與倒數分開

提示文字放在進入活動頁後就存在的 `role="status"` 容器，內容改變時朗讀一次。每秒更新的時間放在該容器外，用 `role="timer"`（預設不朗讀），與訂單明細相同。

### 決策 5：分頁標題

新增 `web/src/composables/useAdmittedPageTitle.ts`，輸入排隊狀態與「是否顯示入場提示」。由 `Waiting` 變為 `Admitted`、入場提示顯示中，且 `document.visibilityState` 為 `hidden` 時，把標題改為「輪到你了｜售票平台」。以下任一情況恢復原標題：分頁回到前景、離開活動頁、入場狀態結束。買家正在看這個分頁時不改標題。背景分頁的計時器會被瀏覽器降頻（最慢約每分鐘一次），因此放行後最多可能晚約 1 分鐘才更新標題；300 秒內仍有足夠時間。

### 決策 6：我的訂單

新增 `web/src/components/HoldCountdown.vue`（每筆待付款訂單一個，內部使用 `useHoldCountdown`），顯示「剩餘 MM:SS」，歸零顯示「付款期限已到」。狀態標籤維持伺服器回傳值。每頁最多 20 筆，各自每秒一個計時器，成本可忽略。

## 跨模組慣例對照

依 `docs/api-conventions.md`：

- JSON 欄位 camelCase、時間為 UTC、`DateTime` 欄位以 `Utc` 結尾：沿用（`admissionExpiresAtUtc`）。
- 錯誤回應、認證、路由：沒有變動，端點仍要求登入、只回傳本人的紀錄。
- 列表分頁：不適用。

不需修改該文件。

## 安全確認

- **輸入驗證**：沒有新增輸入；活動 Id 由路由 `guid` 約束。不拼接 SQL 或 shell。
- **資料庫**：沿用既有的 EF Core Repository 查詢，沒有新增查詢，沒有 N+1。
- **權限**：沿用 `[Authorize]`，會員 Id 取自 JWT，只查本人的紀錄；未登入者回 401。到期時間是本人的資料，不涉及他人。
- **前端**：只以文字插值顯示，沒有 `v-html`；API 呼叫沿用統一攔截器帶入 Auth Header。

## Risks / Trade-offs

- 本機時鐘不準時倒數會有誤差：較快時提早歸零，由伺服器確認後仍可購買；較慢時伺服器先逾時，由下單的 403 處理。時鐘快超過約 2 秒的買家只查得一次 `Admitted`，之後仍要到送出訂單才知道逾時。與訂單倒數相同。
- 到期瞬間大量買家同時查詢：每人只查一次，數量不超過同時入場人數上限，遠低於等待中的輪詢量。
