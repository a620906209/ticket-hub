# Design

## Context

動機見 `proposal.md`。`VenueListPage.vue` 的座位圖表格把 `empty-text` 寫死；`selectVenue` 先清空 `selectedVenueSeatMaps` 再查詢，查詢中與失敗時清單都是空的，表格因此顯示該訊息。

頁面已有 `venueDetailLoading` 與 `venueDetailError`，並以 `venueDetailRequestSequence` 捨棄過期回應，兩個狀態只反映最後一次查詢。`loadSelectedVenueDetail` 在第一個 `await` 之前就設定 `venueDetailLoading = true` 並清除錯誤，所以選定場館後不會有「尚未開始查詢」的空檔。

## Goals / Non-Goals

**Goals:**

- 空白訊息只在最後一次明細查詢成功且清單為空時出現。

**Non-Goals:**

- 不改變查詢失敗時保留舊清單的行為：已有座位圖時重新整理失敗，仍顯示錯誤與先前查到的清單。
- 不處理其他頁面。`AdminOrderListPage.vue` 的「目前沒有訂單」也是寫死的 `empty-text`，查詢失敗時有類似問題，不在本次範圍，已依使用者指示另立待辦 `docs/todo/2026-12-23-admin-order-list-empty-text-todo.md`。
- 不新增重試按鈕，沿用頁面的「重新整理」。

## Decisions

### 1. 以既有的載入與錯誤狀態推導空白文字

新增一個 `computed`：`venueDetailLoading` 為 false 且 `venueDetailError` 為空時回傳「這個場館還沒有任何座位圖」，否則回傳空字串，綁定到表格的 `empty-text`。清單不為空時表格本來就不顯示空白區，不必再判斷筆數。

- 使用空字串而非 `undefined`：Element Plus 以 `props.emptyText ?? 預設文字` 決定內容，傳 `undefined` 會顯示預設的「No Data」類文字，同樣會誤導。
- 替代方案：新增 `hasLoadedVenueDetail` 旗標（比照列表的 `hasLoadedVenues`）。列表需要它是因為查詢在 `onMounted` 才開始；明細沒有這段空檔，加了是多餘狀態。
- 替代方案：失敗時以 `v-if` 隱藏整個表格。會連帶隱藏先前查到的清單，改變現有行為。
- 替代方案：改用 `#empty` slot（場館列表的寫法）。該處需要放按鈕，這裡只有文字，`empty-text` 較簡單。

### 2. 跨模組慣例對照

不適用：不涉及 API 端點、錯誤回應、認證、DTO 欄位或列表端點；錯誤訊息沿用 `toErrorMessage`。

### 3. 安全確認

沒有新增外部輸入、資料存取、權限或 API 呼叫。顯示內容為固定文字，經由 Vue 文字插值輸出，不使用 `v-html`。

## Risks / Trade-offs

- [查詢失敗時表格下方留白] → 上方已有錯誤提示，且可用「重新整理」再查詢。
- [否定斷言可能因區塊沒有渲染而誤通過] → 測試先確認座位圖摘要區塊存在，再斷言不含該訊息。
