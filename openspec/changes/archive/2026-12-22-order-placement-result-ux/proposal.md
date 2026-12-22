# Proposal

## Why

買家下單成功後被導回活動列表，付款入口只是一個關掉或重新整理就消失的橫幅，而訂單只保留 10 分鐘。座位被搶時，畫面顯示英文加 GUID 的 API 原文，並清空全部選擇，買家不知道哪一席失效，也得整批重選。兩者都是既有規格的刻意設計，2026-12-22 決定推翻（`docs/todo/2026-12-22-buyer-purchase-ux-todo.md` 第 1、2 點）。

## What Changes

- 下單成功後以取代紀錄的方式直接進入該筆訂單的明細頁，不再回活動列表。
- 移除活動列表的一次性付款橫幅與其狀態保存。
- 訂單明細頁對 Pending 訂單一律顯示付款提示、保留期限與剩餘時間倒數；歸零後自動向伺服器重新查詢一次，由伺服器決定是否逾時。
- 一般下單失敗後重新查詢座位與票種，只移除已失效的座位、把超量的計數數量降到可售總量，其餘選擇保留（原為全部清空）。
- 失敗訊息以中文指出失效的座位與票種（例如「A 區 12 號已無法購買，已從選擇中移除，其餘選擇已保留」），`409 Conflict` 不再顯示 API 原文。

不在範圍內：後端與 API、排隊資格倒數、「我的訂單」列表倒數、BW-ORDER-LIMIT-006 的措辭、待辦文件的其他項目。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `buyer-web-ui`：下單成功的去向、一般下單失敗後的選擇處理與訊息、訂單明細頁的付款提示與到期查詢；移除活動列表的一次性付款提示。

## Impact

- 前端：`EventDetailPage.vue`、`EventListPage.vue`、`OrderDetailPage.vue`、`usePendingOrderActions.ts`、新增倒數 composable 與失效選擇計算；刪除 `stores/placedOrderNotice.ts`，`stores/auth.ts` 移除對它的呼叫。
- 後端、資料庫、API 契約、相依套件：無變更。
- 文件：`README.md` 買家購票步驟、待辦文件第 1～3 點。README 的買家流程 GIF 會與新流程不同，本次不重錄。
- 相依：分支建立在 `fix/n1-seat-picker-blank`（`a318f39`）之上，須先合併 N1 再合併本 change。
- 顆粒度：只影響 1 個 capability，不需拆分。
