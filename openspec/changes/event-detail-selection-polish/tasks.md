共用命令：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`（樣式測試為 `src/pages/buyer/seatButtonStyle.test.ts`）。GREEN 條件皆為該檔全數通過。每項依序：先寫測試並取得 RED、最小實作、GREEN、`verify-test-evidence.sh` 還原驗證；證據貼原文。

## 1. 區域隨選與限購

- [ ] 1.1 限購錯誤共用一句、未填張數提示（BW-QUICK-012、013 的顯示部分；回歸 BW-QUICK-004、BW-CONFIRM-012、BW-ORDER-LIMIT-005、006）
  - 測試：計數票占滿額度後點座位與按「自動選位」；清空張數後按「自動選位」，並斷言未加入座位、未呼叫下單 API、頁面頂端舊錯誤一併清除。
  - 預期 RED：文字仍為「請先取消已選的座位再選新的」；清空張數後沒有錯誤元素。
  - 實作：限購訊息抽成一個函式；張數為空時設定提示。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 原因消失時自動清除（BW-FLOW-013～016、BW-QUICK-013 的清除部分；回歸 BW-FLOW-007）
  - 測試：取消座位、調低計數票各一；合計 4 → 3 → 2 張；出現未填張數提示後填入張數；自動選位超過額度後改填另一個值（清空再填回原值則仍在）；因點座位而出現的限購錯誤在改張數後仍在；未填張數提示在額度增加後仍在；座位不足與下單失敗的訊息在取消座位、點選座位、改張數後仍在；限購錯誤被下單失敗訊息取代後，減少選擇不清除後者。
  - 預期 RED：限購錯誤與未填張數提示仍在畫面上。不清除的案例在修改前即通過，以 `mutate`（不核對訊息、不檢查額度是否仍為負）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 限購說明朗讀與輸入上限（BW-QUICK-014、015、016；回歸 BW-QUICK-009）
  - 測試：選滿前後為同一個 `role="status"` 元素且文字改變；選 1 席後兩種輸入的 `aria-valuemax` 由 4 變 3、取消後為 4；已填 3、額度降為 2 時聚焦並改填 1，元素不變、焦點仍在、`aria-valuemax` 為 2（額度用完而停用的情況不在此限）。
  - 預期 RED：找不到 `role="status"` 的限購說明；`aria-valuemax` 停在 4 或 3。焦點案例以 `mutate`（改用上限當 `key`）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 手機版面與活動資訊

- [ ] 2.1 前往按鈕的文字與海報高度（BW-JUMP-005、006；補強 BW-JUMP-001）
  - 測試：`NotJoined`、`Waiting`、`Expired` 為「前往購票」，轉為 `Admitted` 後為「前往選位」；樣式測試斷言單欄條件內海報 `max-height` 為 `40vh`、寬度依比例且不裁切，雙欄不受影響；BW-JUMP-001 補 `window.location.href` 與 `history.length` 前後相等。
  - 預期 RED：排隊畫面仍為「前往選位」；單欄條件內沒有海報規則。BW-JUMP-001 的補強在修改前即通過，以 `mutate`（按下時改變 `location.hash`）證明會失敗。
  - 首屏位置由 4.3 的瀏覽器量測驗證。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 顯示場館名稱（BW-DETAIL-006、007）
  - 測試：活動時間的下一個元素為場館名稱；長字串的文字內容完整；樣式測試斷言該元素為 `overflow-wrap: anywhere`，且沒有 `nowrap`、`text-overflow`、`overflow: hidden`。
  - 預期 RED：找不到場館名稱；找不到樣式規則。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 座位與步驟標題

- [ ] 3.1 Tab 進入座位時依結帳列實際高度預留空間（BW-SEAT-A11Y-010；回歸 BW-SEAT-A11Y-007、BW-QUICK-011）
  - 測試：以假的 `ResizeObserver` 觸發，並 stub 結帳列 `offsetHeight` 為 240 與 100（`contentRect` 給不同的值），斷言購票欄的 CSS 變數為 248px 與 108px；結帳列因進入確認步驟消失再出現時觀察新元素；離頁時解除；沒有 `ResizeObserver` 時頁面照常載入；樣式測試斷言 `.seat-btn` 的 `scroll-margin-bottom` 使用該變數且後備值為 160px。
  - 預期 RED：沒有寫入變數；樣式仍為固定 160px。
  - 實際位置由 4.3 的瀏覽器量測驗證。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 3.2 步驟標題與座位樣式的測試補強（BW-CONFIRM-022、BW-SEAT-A11Y-008、009）
  - BW-SEAT-A11Y-008 的對比度由既有 `seatButtonStyle.test.ts` 的邊框對比案例覆蓋，本次只釐清規格文字，不新增測試。
  - 測試：下單成功後導向尚未完成、已選內容已清空時顯示「選位購票」；`--seat-width`／`--seat-height` 在所有樣式中只出現於預設與滑鼠條件兩處。
  - TDD：現行程式已符合，RED 為 N/A；以 `mutate`（標題條件改為 `!isConfirmStepRequested`；在窄螢幕條件加入較小的座位尺寸）證明測試會失敗。
  - 紀錄（GREEN／mutate）：

## 4. 收尾

- [ ] 4.1 hardener 最終檢查：並發、取消、資源釋放（觀察器與監聽）、例外邊界。
  - 紀錄：
- [ ] 4.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate event-detail-selection-polish`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
- [ ] 4.3 真實瀏覽器驗證（單元與樣式測試之外的額外確認）。每項以頁面內量測取得數值，找不到元素即為失敗：
  - 首屏：375×667、`scrollY` 為 0、2:3 海報、名稱與場館名稱各一行。海報高度 ≤ 267px、寬高比 0.66～0.68、按鈕下緣 ≤ `innerHeight`。
  - 橫向捲動：320px 寬、場館名稱為 60 個無空格字元。`document.documentElement.scrollWidth` ≤ `clientWidth`，場館名稱高度大於一行。
  - Tab 與 Shift+Tab：結帳列高於 160px（先記錄高度），目標座位分別先位於視窗下緣之外、以及位於視窗內但被結帳列蓋住。以真實按鍵進入後，座位下緣 ≤ 結帳列上緣。
  - 結帳列高度改變（增減已選座位）後重做一次，座位的 `scroll-margin-bottom` 等於新高度加 8px，位置條件相同。
  - 紀錄：
