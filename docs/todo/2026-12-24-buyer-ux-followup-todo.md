# 前台購票 UX 後續小項（2026-12-24）

處理 `docs/todo/2026-12-22-buyer-purchase-ux-todo.md` 期間，審查找到但不屬於當次範圍的問題。都不影響下單正確性。

## 登入與註冊

- [ ] 頂列的「註冊」、登入頁的「還沒有帳號？註冊」、註冊頁的「登入」與註冊成功後的導向都不帶 `redirect`，先註冊再登入的買家會回不到原本的活動頁。
- [ ] `LoginPage` 對 `redirect` 只檢查是字串；`RealNamePage` 另外擋下 `//` 開頭與非 `/` 開頭的值，兩者可統一。

## 區域隨選與限購

- [ ] 限購錯誤一律寫「請先取消已選的座位」，額度全被計數票用完時不貼切。
- [ ] 限購額度未用完時清空張數再按「自動選位」，畫面沒有任何反應，應提示先填張數。
- [ ] 取消座位、額度恢復後，結帳列的舊限購錯誤會留到下次按「自動選位」或「下一步」才清除（`BW-FLOW-007` 目前就是這樣定義，要改須先改規格）。
- [ ] 選滿時「（已選滿）」不會被螢幕閱讀器主動念出；`el-input-number` 的 `aria-valuemax` 只在掛載時寫入，額度變動後是舊值。

## 活動列表排序

- [ ] `AdminEventsControllerTests` 的 `QueryEvents_WhenStoredStartIsUtc_AllQueryEndpointsReturn200` 與 `QueryEvents_WhenStoredMaxTicketsPerOrderExceedsSystemLimit_ListsStillLoad` 假設新活動在公開列表第 1 頁；排序改變後不再保證，應改用 `/api/events?pageSize=100`。
- [ ] `query-caching` 主 spec：`QC-EVT-VER-004` 標題寫 v2 但內容是 v3，「回滾」段落仍描述 v2。
- [ ] `scripts/verify-test-evidence.sh mutate` 以 `cp -p` 還原會保留舊時間戳，增量建置可能沿用改壞的 dll，還原後應 `touch`；改動後端檔案時，執行中的 `dotnet watch` 也可能因 hot reload 損壞而回 500，須重啟 `api`。

## 測試穩定性

- [ ] `OrderDetailPage.test.ts` 的 `[BW-PAY-REMINDER-005] unmount_DuringRefetchDelay_DoesNotRefetch` 在一次前端全套中失敗、重跑通過，當次沒有留下斷言訊息。先保留完整失敗輸出再查原因；`expect(vi.getTimerCount()).toBe(0)` 會計入同頁其他元件留下的計時器，是優先懷疑對象（未證實）。

## 座位捲動

- [ ] 用 Tab 進入座位時由瀏覽器自行捲動，仍以樣式表的 160px 估計結帳列高度；結帳列更高時座位可能被擋住（推論，未實測）。
