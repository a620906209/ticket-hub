# Tasks

> 所有指令在容器內執行，不在本機執行 node／npm。`docker compose exec web` 掛載的是主工作目錄，測不到本 worktree，因此以下「`web: <指令>`」一律指一次性容器：
>
> `MSYS_NO_PATHCONV=1 docker run --rm -v 'C:\AIArea\ProjectC-n1\web:/app' -v projectc_web_node_modules:/app/node_modules -w /app --entrypoint sh projectc-web -c "<指令>"`
>
> 證據一律貼原文：每個失敗測試的名稱與訊息、摘要行、`git stash` 輸出。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯、匯入或環境錯誤；新檔案先建立只有簽名、回傳現況結果的最小骨架再取得 RED。
>
> 還原驗證用 `bash scripts/verify-test-evidence.sh restore`（腳本只辨識 dotnet 的失敗摘要，vitest 需以小腳本包一層，只在 vitest 有斷言失敗摘要 `Tests N failed` 時補印辨識字樣；匯入錯誤不算有效證據）。

## AC 與測試對應

測試檔縮寫：EDP＝`pages/buyer/EventDetailPage.test.ts`、ODP＝`pages/buyer/OrderDetailPage.test.ts`、FLOW＝`pages/buyer/orderConfirmationFlow.test.ts`、INV＝`utils/invalidSelections.test.ts`、HC＝`composables/useHoldCountdown.test.ts`。

| AC | 測試檔／方法＋關鍵斷言 | 任務 |
| --- | --- | --- |
| BW-ORDER-001、007、008 | EDP 既有三個「…並成功下單」測試改斷言：`replace` 以 `{ name: 'order-detail', params: { id: <API 回應 Id> } }` 呼叫一次；FLOW `confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder`（座位／計數／混合）：明細 API 以同一 Id 查詢並顯示付款提示 | 1.1、3.2 |
| BW-CONFIRM-015 | EDP `confirmOrder_WhenSucceeded_ReplacesToOrderDetail`（`push` 未呼叫）；`confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail`；上一頁回選位步驟：FLOW `back_AfterOrderPlaced_ReturnsToSelectionStep`（真實記憶體路由，網址不帶 `step`、下單 API 仍為 1 次） | 1.1 |
| BW-CONFIRM-014 | EDP 既有 3183 組、3365、3509 改寫：未導向 `order-detail`、顯示成功訊息 | 1.1 |
| BW-CONFIRM-016 | EDP 既有 3236 組「成功」改斷言導向 `order-detail`；「429」與焦點測試不變 | 1.1 |
| BW-CONFIRM-018 | EDP `confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection`（reject／NavigationFailure）；`confirmOrder_WhenNavigationToOrderDetailSupersededByBuyer_OnlyShowsSuccess` | 1.1 |
| BW-CONFIRM-019 | 與 `confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail` 共用 | 1.1 |
| BW-CONFIRM-020 | EDP 既有 3410 組、3443、3462、3481、3533 沿用；3559 改寫為 `confirmOrder_WhenLeavingFailsAfterGenericFailure_ReturnsToSelectionKeepingSelections`（網址不帶 `step`、有效選擇仍在） | 1.1、2.2 |
| BW-ORDER-002 | EDP `confirmOrder_WhenOneSeatTaken_RemovesOnlyThatSeat`：完整訊息、另一席與計數 2 張保留、不含 API `detail`、未導頁 | 2.2 |
| BW-ORDER-011 | EDP `confirmOrder_WhenCountStockDropped_ReducesQuantityAndKeepsSeat`：完整訊息、數量 1、座位保留（取代既有 772，原斷言為歸 0） | 2.2 |
| BW-CONFIRM-007 | EDP `confirmOrder_WhenGenericFailure_ReturnsToSelectionAndReloads`：`replace` 移除 `step`、座位與票種查詢各 2 次、有效選擇保留、再按「下一步」時注意事項未勾選；既有 2966 改為座位失效後只移除該席、訊息可見 | 2.2 |
| BW-KEEP-001、002、003 | INV `findInvalidSelections_*`（Held／Sold／不存在、多席、可售 0、`null`、票種不存在、剛好等於可售總量、未失效）；EDP `confirmOrder_WhenMultipleSeatsTaken_RemovesAllOfThem`（張數與總金額）、`confirmOrder_WhenCountSoldOut_ResetsQuantityAndKeepsSeat`、`confirmOrder_WhenNothingInvalid_KeepsAllSelectionsAndCanContinue` | 2.1、2.2 |
| BW-KEEP-004 | EDP `confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors`（活動／座位／票種各失敗一案例；頁面頂端與結帳列各一則） | 2.2 |
| BW-KEEP-005 | EDP `confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat`（`500` 與非 ApiError 各一案例） | 2.2 |
| BW-KEEP-006 | EDP `confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain`：查詢未回應時「下一步」停用、回到確認步驟並勾選後按「確認訂單」`placeOrder` 仍為 1 次；查詢期間取消的座位不會被加回；查詢期間先勾選注意事項、之後有座位被移除時勾選恢復為未勾選；回應後「下一步」可按 | 2.2 |
| BW-KEEP-MSG-001～003 | INV `buildInvalidSelectionMessage_*`：全部失效、座位＋計數、只有降量、7 席只列前 6 個並接「等 7 個座位」、剛好 6 席不截斷；EDP `confirmOrder_WhenAllSelectionsInvalid_AsksToReselect`（「下一步」停用） | 2.1、2.2 |
| BW-KEEP-MSG-004 | EDP `confirmOrder_WhenConflictWithoutInvalidSelection_ShowsKeptMessage`（無失效、重新查詢失敗各一案例；不含 `detail`） | 2.2 |
| BW-KEEP-MSG-005 | EDP `confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage`（有失效、無失效各一案例；另含 `status` 409 但 `title` 不是 `Conflict`、`title` 為 `Conflict` 但 `status` 不是 409 時仍顯示原訊息） | 2.2 |
| BW-FLOW-007 | EDP 既有 2393 改寫：兩則錯誤並存且選擇仍在，直接按「下一步」後都清除並進入確認步驟；641 不變 | 2.2 |
| BW-DETAIL-004 | EDP 既有 336 改寫（一般失敗後 `getEventById` 第 2 次呼叫、`getEvents` 0 次）；導向明細失敗與離頁失敗沿用 3325、3410 組 | 1.1、2.2 |
| BW-QUEUE-006 | EDP 既有 1365 改斷言：走一般失敗處理，有效選擇保留、不進入排隊等待畫面 | 2.2 |
| BW-QUICK-003、008 | EDP 既有 471、915：成功後導向 `order-detail` | 1.1 |
| BW-PAY-REMINDER-001 | HC `remaining_EverySecond_CountsDownFromHeldUntil`（09:30→09:29、超過 60 分鐘、不足 1 秒顯示 00:01、最小 0）；ODP `pendingOrder_ShowsPaymentReminderWithCountdown`（文字、`role="timer"`、提示區沒有 `role="alert"`／`aria-live="polite"`／`assertive`、「確認付款」存在） | 3.1、3.2 |
| BW-PAY-REMINDER-002 | ODP `pendingOrder_WhenRemounted_ShowsRemainingFromHeldUntil`：推進 3 分鐘後重新掛載，剩餘為扣除後的值 | 3.2 |
| BW-PAY-REMINDER-003 | ODP `nonPendingOrStaleOrder_DoesNotShowPaymentReminder`（Paid／Cancelled／Expired／重新查詢失敗） | 3.2 |
| BW-PAY-REMINDER-004 | HC `visibilityChange_WhenBackToForeground_CorrectsImmediately`：只改系統時間、不推進計時器，派發 `visibilitychange` 後立即更正 | 3.1 |
| BW-PAY-REMINDER-005 | HC `heldUntilChanged_RestartsForNewDeadline`、`unmount_StopsTimerAndListener`；ODP `switchOrder_CountsDownNewOrderOnly`、`unmount_BeforeExpiry_DoesNotRefetch` | 3.1、3.2、4.1 |
| BW-HOLD-EXPIRY-001 | ODP `countdownExpired_WhenServerReturnsExpired_ShowsExpired`：歸零後 3 秒內明細查詢恰好多 1 次；回應前仍顯示待付款（前端不自行標示逾時） | 4.1 |
| BW-HOLD-EXPIRY-002 | ODP `countdownExpired_WhenServerStillPending_RefetchesOnlyOnce`：再推進 60 秒仍只多 1 次，按鈕可用、顯示「付款期限已到」、不顯示負數 | 4.1 |
| BW-HOLD-EXPIRY-003 | ODP `initialLoad_WhenAlreadyExpiredButPending_RefetchesOnce` | 4.1 |
| BW-HOLD-EXPIRY-004 | ODP `countdownExpired_WhileConfirming_WaitsForActionToFinish`（確認付款與取消訂單各一組；操作後不是 Pending：不再自動查詢；操作失敗仍 Pending：自動查詢一次且失敗訊息保留）；`countdownExpired_WhileRefreshing_WaitsForRefresh` | 4.1 |
| BW-HOLD-EXPIRY-005 | ODP `countdownExpired_WhileCancelDialogOpen_ClosesDialogWithoutCancelling`（真實 `ElMessageBox`，不 mock；對話框消失、`cancelOrder` 0 次） | 4.1 |
| BW-HOLD-EXPIRY-006 | ODP `countdownExpired_WhenRefetchFails_ShowsErrorAndRefreshAction`（另斷言付款提示與兩個操作按鈕都不存在） | 4.1 |

## 既有 Scenario 回歸對應

以下 Scenario 行為不變，由既有測試涵蓋（EDP 行號為 `a318f39` 的位置）。

| Scenario | 既有測試 |
| --- | --- |
| BW-ORDER-003 | 354、3171 |
| BW-ORDER-004、005 | 382、988 |
| BW-ORDER-006、009、010、012、013 | 691、744、759、789、803 |
| BW-ORDER-014 | 目前沒有直接斷言，由 2.2 補 `confirmOrder_WithZeroQuantityCountType_OmitsItFromRequest`（既有行為的特性測試，RED 標 N/A） |
| BW-ORDER-015、016 | 832、944 |
| BW-ORDER-LIMIT-001～006 | 1010、1019、1032、1047、1061、1090（不改動） |
| BW-QUEUE-001～005、BW-TOGGLE-001、CAPTCHA-BW-QUEUE-001、002 | 1148、1223、1240、1260、1349、1382、1170、1181 |
| BW-QUICK-001、002、004～007 | 438＋607、504、566＋585、664、860、881 |
| BW-FLOW-001 | 版面未改，沿用 `order-confirmation-page` design「AC 測試對應例外」已核准的瀏覽器量測（範圍只有本 Scenario），由 6.2 重測一種寬度 |
| BW-FLOW-002～006 | 2218、2253 組（(h) 下單失敗的準備步驟配合新行為調整；2382 (k) 的準備步驟現在會保留座位，須先取消選取再斷言）、2410～2449、2467 |
| BW-CONFIRM-001～006、008～013、017 | 2806／2837、2865／2878、2892 組＋2949／2978／2992、3036、3065、3082 組、3122 組＋3290＋3577、3171＋3206、3048、3005、832、3018、3601 |
| BW-DETAIL-001、002、003、005 | 3648、3672＋3684、3695 組、3714 組 |
| 「我的訂單」與 BW-PENDING-001～013 | `OrderDetailPage.test.ts` 215～654、`usePendingOrderActions.test.ts`（內容不改；固定期限改為遠期日期，見 3.2） |

## 1. 下單成功後進入訂單明細

- [x] 1.1 成功後 `router.replace` 到 `order-detail`（design 決策 1）
  - 先寫測試：依上表修改 EDP 成功路徑與 FLOW；導頁模擬與 `startLeavingPage` 的目標由 `events` 改為 `order-detail`。
  - 預期 RED：斷言期望 `order-detail`，實際收到 `{ name: 'events' }`。
  - 最小實作：改導頁目標與函式名稱，離頁／失敗／被取代三種處理不變。
  - GREEN：`web: npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/orderConfirmationFlow.test.ts`
  - RED 證據：修改正式程式碼前執行（與 GREEN 相同的指令），失敗原因是仍導向 `events`。`back_AfterOrderPlaced_ReturnsToSelectionStep` 在修改前就通過（既有 `replace` 行為），屬回歸測試。
    ```text
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > 選擇可售座位並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > [BW-QUICK-001] 區域隨選：維持預設「全部區域」，抽出座位填入已選清單，由買家送出訂單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > [BW-QUICK-002] 區域隨選：指定單一分區時，只從該分區抽出座位，不會選到其他分區
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > 純計數票種輸入購買數量並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > 混合座位選購與純計數購買並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > [BW-QUICK-008] 自動選位後與已輸入的計數購買合併送出
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 需實名活動的標示與登記引導（real-name-verification） > [BW-RN-EVENT-007] 個人資料查詢失敗時不顯示提示，「下一步」可用且確認後會呼叫建立訂單 API
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015] confirmOrder_WhenSucceeded_ReplacesToOrderDetail
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-016] confirmOrder_WhenBackPressedBeforeResponse_HandlesSuccessAnd429OnSelectionStep > 成功
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015][BW-CONFIRM-019] confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail（'導覽被取消'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015][BW-CONFIRM-019] confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail（'目標頁載入失敗'）
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018][BW-DETAIL-004] confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection（'導覽 reject'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018][BW-DETAIL-004] confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection（'導覽被取消'）
    AssertionError: expected "Mock" to be called with arguments: [ '訂單已建立，請到「我的訂單」完成付款' ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018] confirmOrder_WhenNavigationToOrderDetailSupersededByBuyer_OnlyShowsSuccess
    AssertionError: expected "Mock" to be called with arguments: [ '訂單已建立，請到「我的訂單」完成付款' ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-020] confirmOrder_WhenBuyerLinkFailsAfterSupersedingOrderDetail_ReturnsToRefreshedSelection
    AssertionError: expected 'confirm' to be undefined
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'座位（BW-ORDER-001）'
    AssertionError: expected '/' to be '/orders/order-123' // Object.is equality
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'純計數（BW-ORDER-007）'
    AssertionError: expected '/' to be '/orders/order-count-123' // Object.is equality
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'混合（BW-ORDER-008）'
    AssertionError: expected '/' to be '/orders/order-mixed-1' // Object.is equality
    Test Files  2 failed (2)
    Tests  18 failed | 161 passed (179)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：
    ```text
    Test Files  2 passed (2)
    Tests  179 passed (179)
    ```
  - 重構：N/A（只換導頁目標並移除 store 呼叫）。
  - 還原驗證：`w.sh` 為本檔開頭的一次性容器指令包裝。
    ```text
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/order-placement-result-ux: a318f39 修復：選滿限購張數後返回選位步驟，選位區整塊空白（無對應 spec change）
    $ git stash list
    stash@{0}: WIP on feature/order-placement-result-ux: a318f39 修復：選滿限購張數後返回選位步驟，選位區整塊空白（無對應 spec change）
    $ w.sh npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/orderConfirmationFlow.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > 選擇可售座位並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > [BW-QUICK-001] 區域隨選：維持預設「全部區域」，抽出座位填入已選清單，由買家送出訂單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > [BW-QUICK-002] 區域隨選：指定單一分區時，只從該分區抽出座位，不會選到其他分區
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > 純計數票種輸入購買數量並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > 混合座位選購與純計數購買並成功下單
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 純計數票種購買（本次新增） > [BW-QUICK-008] 自動選位後與已輸入的計數購買合併送出
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 需實名活動的標示與登記引導（real-name-verification） > [BW-RN-EVENT-007] 個人資料查詢失敗時不顯示提示，「下一步」可用且確認後會呼叫建立訂單 API
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015] confirmOrder_WhenSucceeded_ReplacesToOrderDetail
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-016] confirmOrder_WhenBackPressedBeforeResponse_HandlesSuccessAnd429OnSelectionStep > 成功
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015][BW-CONFIRM-019] confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail（'導覽被取消'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-015][BW-CONFIRM-019] confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail（'目標頁載入失敗'）
    AssertionError: expected "vi.fn()" to be called with arguments: [ { name: 'order-detail', …(1) } ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018][BW-DETAIL-004] confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection（'導覽 reject'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018][BW-DETAIL-004] confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection（'導覽被取消'）
    AssertionError: expected "Mock" to be called with arguments: [ '訂單已建立，請到「我的訂單」完成付款' ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-018] confirmOrder_WhenNavigationToOrderDetailSupersededByBuyer_OnlyShowsSuccess
    AssertionError: expected "Mock" to be called with arguments: [ '訂單已建立，請到「我的訂單」完成付款' ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-020] confirmOrder_WhenBuyerLinkFailsAfterSupersedingOrderDetail_ReturnsToRefreshedSelection
    AssertionError: expected 'confirm' to be undefined
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'座位（BW-ORDER-001）'
    AssertionError: expected '/' to be '/orders/order-123' // Object.is equality
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'純計數（BW-ORDER-007）'
    AssertionError: expected '/' to be '/orders/order-count-123' // Object.is equality
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'混合（BW-ORDER-008）'
    AssertionError: expected '/' to be '/orders/order-mixed-1' // Object.is equality
    Test Files  2 failed (2)
    Tests  18 failed | 161 passed (179)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (e39faf4f7d72db0efcf76d932c51fd24ccdbcf8c)
    ```
- [x] 1.2 移除 `placedOrderNotice` store 與活動列表橫幅（design 決策 7；REMOVED Requirement）
  - 先寫測試：`EventListPage.test.ts` 新增 `mount_AfterOrderPlaced_DoesNotShowPaymentNotice`（先寫入 store 再掛載，斷言沒有「前往付款」）。取得 RED 後才刪除 store；刪除後該測試無法再寫入 store，連同 BW-LOBBY-NOTICE-001～005、`auth.test.ts` 的 BW-LOBBY-NOTICE-006 與 `placedOrderNotice.test.ts` 一併移除，並在證據中說明。
  - 預期 RED：橫幅仍顯示。
  - 最小實作：刪除 store、橫幅與 `auth.ts` 的清除呼叫；保留 `utils/orderHold.ts`。
  - GREEN：`web: npx vitest run src/pages/buyer/EventListPage.test.ts src/stores`；`grep -rn "placedOrderNotice\|PlacedOrder" web/src` 沒有殘留引用；`web: npx vue-tsc -b` 通過。
  - RED 證據：修改正式程式碼前執行 `web: npx vitest run src/pages/buyer/EventListPage.test.ts`。
    ```text
    FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage（買家）下單成功付款提示（order-confirmation-page） > mount_AfterOrderPlaced_DoesNotShowPaymentNotice
    AssertionError: expected '活動列表訂單已建立，已為你保留 10 分鐘，請在期限內完成付款前往付款目前…' not to contain '前往付款'
    Test Files  1 failed (1)
    Tests  1 failed | 16 passed (17)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：`grep -rn "placedOrderNotice\|PlacedOrder" web/src` 無輸出；`vue-tsc -b` 結束碼 0（印出 `vue-tsc-ok`）。RED 用的測試與只驗證 store／橫幅的測試隨 store 一併移除。
    ```text
    Test Files  2 passed (2)
    Tests  21 passed (21)
    ```
  - 重構：N/A（只刪除）。
## 2. 下單失敗後只移除失效選擇

- [x] 2.1 失效判斷與訊息的純函式 `utils/invalidSelections.ts`（design 決策 2、4）
  - 先寫測試：INV 全部案例。
  - 預期 RED：骨架回傳「沒有失效」與空字串，斷言不符。
  - 最小實作：`findInvalidSelections`、`buildInvalidSelectionMessage`。座位預覽上限與結帳列共用同一個常數。
  - GREEN：`web: npx vitest run src/utils/invalidSelections.test.ts`
  - RED 證據：函式骨架（回傳沒有失效與空字串）完成、判斷邏輯撰寫前執行，與 GREEN 相同的指令。
    ```text
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'Held'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'Sold'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'不存在'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [ { …(5) } ], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenMultipleSeatsTaken_ReturnsAllInSelectionOrder
    AssertionError: expected [] to deeply equal [ '3', '2' ]
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsZero'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsNull'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'TicketTypeIsMissing'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsBelowQuantity'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenSoldOutTypeWasNotSelected_IgnoresIt
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [ { …(5) } ], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-001] buildInvalidSelectionMessage_WhenAllInvalid_AsksToReselect
    AssertionError: expected '' to be 'A 區 12 號已無法購買，已從選擇中移除，請重新選擇' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-002] buildInvalidSelectionMessage_WhenSeatsAndCountInvalid_ListsBoth
    AssertionError: expected '' to be 'A 區 12 號、A 區 13 號已無法購買，已從選擇中移除；「站立區」已…' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > buildInvalidSelectionMessage_WhenOnlyCountReduced_ShowsKeptQuantity
    AssertionError: expected '' to be '「站立區」數量已降為 1 張，其餘選擇已保留' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-003] buildInvalidSelectionMessage_WhenManySeatsInvalid_ListsAtMostSix（6 席）
    AssertionError: expected '' to be 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5…' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-003] buildInvalidSelectionMessage_WhenManySeatsInvalid_ListsAtMostSix（7 席）
    AssertionError: expected '' to be 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5…' // Object.is equality
    Test Files  1 failed (1)
    Tests  14 failed | 2 passed (16)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：
    ```text
    Test Files  1 passed (1)
    Tests  16 passed (16)
    ```
  - 重構：座位預覽上限抽為 `SEAT_PREVIEW_LIMIT`，由 2.2 的結帳列共用；重跑結果併入 2.2 GREEN。
  - 還原驗證：三個改動逐一套用（座位不視為失效、計數不降量、訊息恆為空）。
    ```text
    mutation: => !availableSeatIds.has(seat.eventSeatId)) -> => false)
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/utils/invalidSelections.test.ts
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'Held'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'Sold'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（'不存在'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [ { …(5) } ], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenMultipleSeatsTaken_ReturnsAllInSelectionOrder
    AssertionError: expected [] to deeply equal [ '3', '2' ]
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenSoldOutTypeWasNotSelected_IgnoresIt
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [ { …(5) } ], …(2) }
    Test Files  1 failed (1)
    Tests  5 failed | 11 passed (16)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: Math.min(quantity, stockByTicketTypeId.get(ticketTypeId) ?? 0) -> quantity
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/utils/invalidSelections.test.ts
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsZero'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsNull'）
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'TicketTypeIsMissing'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [], …(2) }
    FAIL  src/utils/invalidSelections.test.ts > findInvalidSelections > findInvalidSelections_WhenCountExceedsStock_ReducesCount（'StockIsBelowQuantity'）
    AssertionError: expected { seats: [], counts: [], …(1) } to deeply equal { seats: [], …(2) }
    Test Files  1 failed (1)
    Tests  4 failed | 12 passed (16)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: if (parts.length === 0) return '' -> return ''
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/utils/invalidSelections.test.ts
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-001] buildInvalidSelectionMessage_WhenAllInvalid_AsksToReselect
    AssertionError: expected '' to be 'A 區 12 號已無法購買，已從選擇中移除，請重新選擇' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-002] buildInvalidSelectionMessage_WhenSeatsAndCountInvalid_ListsBoth
    AssertionError: expected '' to be 'A 區 12 號、A 區 13 號已無法購買，已從選擇中移除；「站立區」已…' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > buildInvalidSelectionMessage_WhenOnlyCountReduced_ShowsKeptQuantity
    AssertionError: expected '' to be '「站立區」數量已降為 1 張，其餘選擇已保留' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-003] buildInvalidSelectionMessage_WhenManySeatsInvalid_ListsAtMostSix（6 席）
    AssertionError: expected '' to be 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5…' // Object.is equality
    FAIL  src/utils/invalidSelections.test.ts > buildInvalidSelectionMessage > [BW-KEEP-MSG-003] buildInvalidSelectionMessage_WhenManySeatsInvalid_ListsAtMostSix（7 席）
    AssertionError: expected '' to be 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5…' // Object.is equality
    Test Files  1 failed (1)
    Tests  5 failed | 11 passed (16)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```

    還原後重跑（含 3.1）：
    ```text
    Test Files  2 passed (2)
    Tests  28 passed (28)
    ```
- [x] 2.2 套用到 `handleConfirmOrder`，`loadData()` 回報是否已更新（design 決策 3、4）
  - 先寫測試：依上表修改與新增 EDP 案例；衝突案例用真實形狀的 `ApiError`（`409`、`title: 'Conflict'`、英文 `detail` 含 GUID）。防禦分支一併納入：重新查詢失敗、活動 404（選擇移除、顯示找不到活動）、離頁途中失敗、卸載後才回應。
  - 預期 RED：已選張數為 0（全部清空），且訊息為 API 英文原文。
  - 最小實作：一般失敗分支改為退回 → 重新查詢 → 移除失效項目 → 設定訊息；其他錯誤分支不動。`clearSelections()` 只留給下單成功路徑。
  - GREEN：`web: npx vitest run src/pages/buyer/EventDetailPage.test.ts`
  - RED 證據：修改 `EventDetailPage.vue` 前執行，與 GREEN 相同的指令。活動 404、卸載後才回應、`confirmOrder_WithZeroQuantityCountType…` 與 BW-DETAIL-004 改寫案例在修改前就通過，屬回歸測試，不計入 RED。
    ```text
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-006：其他語意的 403（title 不是 QueueAdmissionRequired）沿用一般失敗處理，不導向排隊等待畫面
    AssertionError: expected 'Concert12/31/2099, 8:00:00 PM 販售期間：即日…' to contain '已選 1 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-FLOW-003] (k) 沒有已選內容：「下一步」停用，兩處錯誤都不清除
    AssertionError: expected '載入活動資訊失敗Concert12/31/2099, 8:00:00 PM…' to contain '已選 0 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-FLOW-007] 一般失敗且重新載入也失敗時兩處錯誤並存，按「下一步」後兩處舊錯誤都清除並進入確認步驟
    AssertionError: expected '載入活動資訊失敗Concert12/31/2099, 8:00:00 PM…' to contain '已選 1 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > 限購額度用完後回到選位步驟 > [BW-CONFIRM-007] confirmOrder_WhenSeatTakenAndLimitReached_ShowsErrorOnSelectionStep
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-007] confirmOrder_WhenGenericFailure_ReturnsToSelectionAndReloads
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-002] confirmOrder_WhenOneSeatTaken_RemovesOnlyThatSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-011] confirmOrder_WhenCountStockDropped_ReducesQuantityAndKeepsSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '「站立區」數量已降為 1 張，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-001] confirmOrder_WhenMultipleSeatsTaken_RemovesAllOfThem
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號、A 區 3 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-002] confirmOrder_WhenCountSoldOut_ResetsQuantityAndKeepsSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '「站立區」已售完，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-003] confirmOrder_WhenNothingInvalid_KeepsAllSelectionsAndCanContinue
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'活動'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'座位'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'票種'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-004] confirmOrder_WhenConflictWithoutInvalidSelection_ShowsKeptMessage
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'500'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'連線失敗'）
    Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-001] confirmOrder_WhenAllSelectionsInvalid_AsksToReselect
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除；「站立區」已售完，已從選擇中移除…' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'400 有失效'）
    AssertionError: expected '原本的錯誤訊息。' to be '原本的錯誤訊息。 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'400 無失效'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'409 但 title 不是 Conflict'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'title 為 Conflict 但不是 409'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-006] confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain
    Error: Cannot call element on an empty DOMWrapper.
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-020] confirmOrder_WhenLeavingFailsAfterGenericFailure_ReturnsToSelectionKeepingSelections
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、1 張計數票券'
    Test Files  1 failed (1)
    Tests  23 failed | 171 passed (194)
    Failed! (vitest 斷言失敗)
    ```

    其中 KEEP-005、006 原以找不到元素的 Error 失敗，調整斷言順序後（仍在修改正式程式碼前）重取：
    ```text
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'500'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'連線失敗'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-006] confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain
    AssertionError: expected false to be true // Object.is equality
    Test Files  1 failed (1)
    Tests  3 failed | 191 skipped (194)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：同時執行 `orderConfirmationFlow.test.ts` 與 `invalidSelections.test.ts`；`vue-tsc -b` 印出 `vue-tsc-ok`。
    ```text
    Test Files  3 passed (3)
    Tests  214 passed (214)
    ```
  - 重構：頁面內的 `CHECKOUT_SEAT_PREVIEW_LIMIT` 改用共用的 `SEAT_PREVIEW_LIMIT`，已包含在上述 GREEN 內。
  - 還原驗證：逐一套用：改回全部清空、不辨識 `Conflict`、移除後不重置勾選。全部結束後檔案雜湊與套用前相同（`826d91ee…`）。
    ```text
    mutation: isRefreshed ? removeInvalidSelections(ticketTypeNames) : '' -> (clearSelections(), '')
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 熱門搶購模式排隊（本次新增） > BW-QUEUE-006：其他語意的 403（title 不是 QueueAdmissionRequired）沿用一般失敗處理，不導向排隊等待畫面
    AssertionError: expected 'Concert12/31/2099, 8:00:00 PM 販售期間：即日…' to contain '已選 1 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-FLOW-003] (k) 沒有已選內容：「下一步」停用，兩處錯誤都不清除
    AssertionError: expected '載入活動資訊失敗Concert12/31/2099, 8:00:00 PM…' to contain '已選 0 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-FLOW-007] 一般失敗且重新載入也失敗時兩處錯誤並存，按「下一步」後兩處舊錯誤都清除並進入確認步驟
    AssertionError: expected '載入活動資訊失敗Concert12/31/2099, 8:00:00 PM…' to contain '已選 1 個座位'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > 限購額度用完後回到選位步驟 > [BW-CONFIRM-007] confirmOrder_WhenSeatTakenAndLimitReached_ShowsErrorOnSelectionStep
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-007] confirmOrder_WhenGenericFailure_ReturnsToSelectionAndReloads
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-002] confirmOrder_WhenOneSeatTaken_RemovesOnlyThatSeat
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-011] confirmOrder_WhenCountStockDropped_ReducesQuantityAndKeepsSeat
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be '「站立區」數量已降為 1 張，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-001] confirmOrder_WhenMultipleSeatsTaken_RemovesAllOfThem
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be 'A 區 1 號、A 區 3 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-002] confirmOrder_WhenCountSoldOut_ResetsQuantityAndKeepsSeat
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be '「站立區」已售完，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-003] confirmOrder_WhenNothingInvalid_KeepsAllSelectionsAndCanContinue
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'活動'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'座位'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'票種'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'500'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（'連線失敗'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-001] confirmOrder_WhenAllSelectionsInvalid_AsksToReselect
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be 'A 區 1 號已無法購買，已從選擇中移除；「站立區」已售完，已從選擇中移除…' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'400 有失效'）
    AssertionError: expected '原本的錯誤訊息。' to be '原本的錯誤訊息。 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'400 無失效'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'409 但 title 不是 Conflict'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（'title 為 Conflict 但不是 409'）
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、2 張計數票券'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-006] confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-020] confirmOrder_WhenLeavingFailsAfterGenericFailure_ReturnsToSelectionKeepingSelections
    AssertionError: expected '已選 0 個座位、0 張計數票券，總金額 NT$0' to contain '已選 1 個座位、1 張計數票券'
    Test Files  1 failed (1)
    Tests  22 failed | 172 passed (194)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: error.problem?.title === 'Conflict' -> error.problem?.title === 'Nope'
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > 限購額度用完後回到選位步驟 > [BW-CONFIRM-007] confirmOrder_WhenSeatTakenAndLimitReached_ShowsErrorOnSelectionStep
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-007] confirmOrder_WhenGenericFailure_ReturnsToSelectionAndReloads
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to contain '下單失敗'
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-002] confirmOrder_WhenOneSeatTaken_RemovesOnlyThatSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-ORDER-011] confirmOrder_WhenCountStockDropped_ReducesQuantityAndKeepsSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '「站立區」數量已降為 1 張，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-001] confirmOrder_WhenMultipleSeatsTaken_RemovesAllOfThem
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號、A 區 3 號已無法購買，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-002] confirmOrder_WhenCountSoldOut_ResetsQuantityAndKeepsSeat
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '「站立區」已售完，已從選擇中移除，其餘選擇已保留' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'活動'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'座位'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（'票種'）
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-004] confirmOrder_WhenConflictWithoutInvalidSelection_ShowsKeptMessage
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' // Object.is equality
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-MSG-001] confirmOrder_WhenAllSelectionsInvalid_AsksToReselect
    AssertionError: expected 'EventSeat 3f2504e0-4f89-11d3-9a0c-030…' to be 'A 區 1 號已無法購買，已從選擇中移除；「站立區」已售完，已從選擇中移除…' // Object.is equality
    Test Files  1 failed (1)
    Tests  11 failed | 183 passed (194)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: 那次同意是針對移除前的內容。
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-KEEP-006] confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain
    AssertionError: expected true to be false // Object.is equality
    Test Files  1 failed (1)
    Tests  1 failed | 193 passed (194)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
## 3. 訂單明細付款提示與倒數

- [x] 3.1 `useHoldCountdown` composable（design 決策 5）
  - 先寫測試：HC 全部案例，使用 fake timers 並固定系統時間；另含無期限（`null`）時不啟動計時器、到期後停止計時器。
  - 預期 RED：骨架回傳固定值，斷言剩餘時間不符。
  - 最小實作：絕對時間計算、每秒更新、`visibilitychange` 更正、清除計時器與監聽。
  - GREEN：`web: npx vitest run src/composables/useHoldCountdown.test.ts`
  - RED 證據：骨架回傳固定值時執行，與 GREEN 相同的指令。
    ```text
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-001] remaining_EverySecond_CountsDownFromHeldUntil
    AssertionError: expected '|false' to be '09:30|false' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-001] remaining_AtBoundaries_IsFormattedAndNeverNegative（'超過 60 分鐘'）
    AssertionError: expected '|false' to be '75:05|false' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-001] remaining_AtBoundaries_IsFormattedAndNeverNegative（'不足 1 秒'）
    AssertionError: expected '|false' to be '00:01|false' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-001] remaining_AtBoundaries_IsFormattedAndNeverNegative（'剛好到期'）
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-001] remaining_AtBoundaries_IsFormattedAndNeverNegative（'期限已過'）
    AssertionError: expected '|false' to be '00:00|true' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > isExpired_WhenDeadlineIsNotOnWholeSecond_TurnsTrueExactlyAtDeadline
    AssertionError: expected '|false' to be '00:01|false' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > isExpired_AfterDeadline_StopsTimer
    AssertionError: expected +0 to be 1 // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-004] visibilityChange_WhenBackToForeground_CorrectsImmediately
    AssertionError: expected '|false' to be '10:00|false' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-005] heldUntilChanged_RestartsForNewDeadline
    AssertionError: expected '|false' to be '00:00|true' // Object.is equality
    FAIL  src/composables/useHoldCountdown.test.ts > useHoldCountdown > [BW-PAY-REMINDER-005] unmount_StopsTimerAndListener
    AssertionError: expected +0 to be 1 // Object.is equality
    Test Files  1 failed (1)
    Tests  10 failed | 2 passed (12)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：
    ```text
    Test Files  1 passed (1)
    Tests  12 passed (12)
    ```
  - 重構：N/A（新檔案，沒有需要整理的既有程式碼）。
- [x] 3.2 明細頁付款提示（design 決策 6）
  - 先寫測試：ODP 的 BW-PAY-REMINDER 案例與 FLOW 的明細頁銜接。`orderPageTestSupport.ts` 的 `HELD_UNTIL_UTC` 為 `2026-12-31T12:00:00Z`，過了該日就會觸發到期查詢而使既有測試失敗，改為 `2099-12-31T12:00:00Z`；需要倒數的案例另外固定系統時間。
  - 預期 RED：找不到付款提示區塊。
  - 最小實作：以 `canShowHeldUntil` 為條件顯示提示區塊，保留「保留至 {時間}」文字，剩餘時間用 `role="timer"`；樣式沿用現有色彩變數，390px 寬無橫向捲動。
  - GREEN：`web: npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/pages/buyer/orderConfirmationFlow.test.ts src/composables`
  - RED 證據：修改 `OrderDetailPage.vue` 前執行；測試檔為 ODP、FLOW 與 `MyOrdersPage.test.ts`（後者因共用的 `HELD_UNTIL_UTC` 改值而一起跑）。
    ```text
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-001] pendingOrder_ShowsPaymentReminderWithCountdown
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-002] pendingOrder_WhenRemounted_ShowsRemainingFromHeldUntil
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後變為 Paid
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後變為 Cancelled
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後變為 Expired
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後重新查詢失敗
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-PAY-REMINDER-005] switchOrder_CountsDownNewOrderOnly
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 待付款訂單的付款提示與倒數 > [BW-HOLD-EXPIRY-002] countdownExpired_ReplacesReminderTextAndRemainingTime
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'座位（BW-ORDER-001）'
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'純計數（BW-ORDER-007）'
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'混合（BW-ORDER-008）'
    Error: Cannot call text on an empty DOMWrapper.
    Test Files  2 failed | 1 passed (3)
    Tests  11 failed | 52 passed (63)
    Failed! (vitest 斷言失敗)
    ```

    FLOW 原以找不到元素的 Error 失敗，改為比對頁面文字後（仍在修改正式程式碼前）重取：
    ```text
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'座位（BW-ORDER-001）'
    AssertionError: expected '訂單明細訂單 Id：order-123活動：Spring Concert狀…' to contain '請在期限內完成付款'
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'純計數（BW-ORDER-007）'
    AssertionError: expected '訂單明細訂單 Id：order-count-123活動：Spring Co…' to contain '請在期限內完成付款'
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'混合（BW-ORDER-008）'
    AssertionError: expected '訂單明細訂單 Id：order-mixed-1活動：Spring Conc…' to contain '請在期限內完成付款'
    Test Files  1 failed (1)
    Tests  3 failed | 1 passed (4)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：`vue-tsc -b` 印出 `vue-tsc-ok`。
    ```text
    Test Files  7 passed (7)
    Tests  126 passed (126)
    ```
  - 重構：N/A（只替換一行文字為提示區塊）。
## 4. 期限到達時重新查詢

- [x] 4.1 `usePendingOrderActions` 到期自動查詢一次（design 決策 5）
  - 先寫測試：ODP 的 BW-HOLD-EXPIRY 案例與 `unmount_BeforeExpiry_DoesNotRefetch`；另含切換訂單後新訂單仍可自動查詢一次、延遲 2 秒期間切換訂單時不查詢舊訂單、延遲 2 秒期間開始操作且失敗後仍會自動查詢一次、兩筆訂單期限相同時切換後仍可查詢。
  - 預期 RED：歸零後 `getMyOrderDetail` 仍為 1 次。
  - 最小實作：歸零後延遲 2 秒、閒置且仍為 Pending 才呼叫 `fetchDetail('refresh')`，每筆訂單一次；查詢後不是 Pending 時關閉對話框；切換訂單與卸載時清除。
  - GREEN：`web: npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables`
  - RED 證據：修改 `usePendingOrderActions.ts` 前執行。`countdownExpired_WhenActionFailsAfterAutoRefetch_DoesNotAutoRefetchAgain` 是 GREEN 之後重構時補的測試，不在此次 RED 內，由下方「移除只查一次的判斷」的還原驗證證明會失敗。
    ```text
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-001] countdownExpired_WhenServerReturnsExpired_ShowsExpired
    AssertionError: expected [ [ 'order-1' ] ] to deeply equal [ [ 'order-1' ], [ 'order-1' ] ]
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-002] countdownExpired_WhenServerStillPending_RefetchesOnlyOnce
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-003] initialLoad_WhenAlreadyExpiredButPending_RefetchesOnce
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'確認付款' 失敗且仍待付款時查詢一次並保留失敗訊息
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'取消訂單' 失敗且仍待付款時查詢一次並保留失敗訊息
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhenActionFailsDuringDelay_StillRefetchesOnce
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileRefreshing_WaitsForRefresh
    AssertionError: expected "vi.fn()" to be called 4 times, but got 3 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] countdownExpired_WhileCancelDialogOpen_ClosesDialogWithoutCancelling
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '已逾時'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] cancelConfirmed_AfterOrderExpired_DoesNotCallCancelApi
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '已逾時'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-006] countdownExpired_WhenRefetchFails_ShowsErrorAndRefreshAction
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '載入訂單明細失敗'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > switchOrder_AfterFirstOrderAutoRefetched_NewOrderStillRefetchesOnce
    AssertionError: expected [ [ 'order-a' ] ] to deeply equal [ [ 'order-a' ], [ 'order-a' ] ]
    Test Files  1 failed (1)
    Tests  11 failed | 49 passed (60)
    Failed! (vitest 斷言失敗)
    ```
  - GREEN 證據：`vue-tsc -b` 與 lint 通過。
    ```text
    Test Files  6 passed (6)
    Tests  127 passed (127)
    ```
  - 重構：移除自動查詢條件中多餘的 `isRefreshing`（手動重新整理只在不可操作時出現），並補上述測試；還原驗證後修正一句註解、在 `unmount_DuringRefetchDelay_DoesNotRefetch` 加上「卸載後沒有殘留計時器」的斷言。最後一次重跑（`npx vitest run src/pages/buyer/OrderDetailPage.test.ts src/composables`；檔案數少於上方，因為上方另含其他測試檔）：
    ```text
    Test Files  5 passed (5)
    Tests  124 passed (124)
    ```
  - 還原驗證：逐一套用，每次還原後檔案雜湊與套用前相同。
    ```text
    mutation: hasRefetchedAfterExpiry = true
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-001] countdownExpired_WhenServerReturnsExpired_ShowsExpired
    AssertionError: expected [ [ 'order-1' ] ] to deeply equal [ [ 'order-1' ], [ 'order-1' ] ]
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-002] countdownExpired_WhenServerStillPending_RefetchesOnlyOnce
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-002] countdownExpired_WhenActionFailsAfterAutoRefetch_DoesNotAutoRefetchAgain
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-003] initialLoad_WhenAlreadyExpiredButPending_RefetchesOnce
    AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'確認付款' 失敗且仍待付款時查詢一次並保留失敗訊息
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'取消訂單' 失敗且仍待付款時查詢一次並保留失敗訊息
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhenActionFailsDuringDelay_StillRefetchesOnce
    AssertionError: expected "vi.fn()" to be called 3 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileRefreshing_WaitsForRefresh
    AssertionError: expected "vi.fn()" to be called 4 times, but got 3 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] countdownExpired_WhileCancelDialogOpen_ClosesDialogWithoutCancelling
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '已逾時'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] cancelConfirmed_AfterOrderExpired_DoesNotCallCancelApi
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '已逾時'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-006] countdownExpired_WhenRefetchFails_ShowsErrorAndRefreshAction
    AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '載入訂單明細失敗'
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > switchOrder_AfterFirstOrderAutoRefetched_NewOrderStillRefetchesOnce
    AssertionError: expected [ [ 'order-a' ] ] to deeply equal [ [ 'order-a' ], [ 'order-a' ] ]
    Test Files  1 failed (1)
    Tests  12 failed | 49 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: canAct.value && activeAction.value === null, -> canAct.value,
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'確認付款' 成功後不再自動查詢
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'取消訂單' 成功後不再自動查詢
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'確認付款' 失敗且仍待付款時查詢一次並保留失敗訊息
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：'取消訂單' 失敗且仍待付款時查詢一次並保留失敗訊息
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-004] countdownExpired_WhenActionFailsDuringDelay_StillRefetchesOnce
    AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
    Test Files  1 failed (1)
    Tests  5 failed | 56 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: if (!isActionable) ElMessageBox.close() -> void isActionable
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] countdownExpired_WhileCancelDialogOpen_ClosesDialogWithoutCancelling
    AssertionError: expected false to be true // Object.is equality
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-006] countdownExpired_WhenRefetchFails_ShowsErrorAndRefreshAction
    AssertionError: expected "Mock" to be called at least once
    Test Files  1 failed (1)
    Tests  2 failed | 59 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: contextVersion || !canAct.value) return -> contextVersion) return
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-005] cancelConfirmed_AfterOrderExpired_DoesNotCallCancelApi
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
    Test Files  1 failed (1)
    Tests  1 failed | 60 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation:       hasRefetchedAfterExpiry = false
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > switchOrder_AfterFirstOrderAutoRefetched_NewOrderStillRefetchesOnce
    AssertionError: expected [ [ 'order-b' ] ] to deeply equal [ [ 'order-b' ], [ 'order-b' ] ]
    Test Files  1 failed (1)
    Tests  1 failed | 60 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```
    ```text
    mutation: !canRefetch || hasRefetchedAfterExpiry -> !canRefetch
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-HOLD-EXPIRY-002] countdownExpired_WhenActionFailsAfterAutoRefetch_DoesNotAutoRefetchAgain
    AssertionError: expected "vi.fn()" to be called 3 times, but got 4 times
    Test Files  1 failed (1)
    Tests  1 failed | 60 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```

    移除 `discardInFlightWork` 內的 `cancelExpiryRefetch()`：第一次測試仍通過（計時器只會改變沒有人讀取的旗標，不會多送查詢），補上計時器數量的斷言後重跑：
    ```text
    mutation: function discardInFlightWork(): void {
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 付款期限到達時由伺服器決定狀態 > [BW-PAY-REMINDER-005] unmount_DuringRefetchDelay_DoesNotRefetch
    AssertionError: expected 1 to be +0 // Object.is equality
    Test Files  1 failed (1)
    Tests  1 failed | 60 passed (61)
    Failed! (vitest 斷言失敗)
    結果：測試如預期失敗
    ```

    從重新起算的條件移除訂單 Id：測試仍通過，**沒有測試能抓到這個改動**。切換訂單時明細會先清空，到期旗標已先回到 false，因此沒有可觀察的差異；依 design 決策 5 保留作為備援。
    ```text
    mutation: watch([orderId, isHoldExpired], ([, isExpired]) -> watch([isHoldExpired], ([isExpired])
    $ bash C:/Users/2110062/AppData/Local/Temp/w.sh npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    Test Files  1 passed (1)
    Tests  61 passed (61)
    結果：測試仍通過，證據不成立
    ```
## 5. 文件

- [x] 5.1 更新 `README.md` 買家購票步驟（確認訂單後直接進入訂單明細付款；註明 GIF 為舊流程畫面）與 `docs/todo/2026-12-22-buyer-purchase-ux-todo.md`（第 1、2 點勾選並記錄結果；第 3 點註明明細頁倒數已完成，其餘未做）。
  - TDD：N/A，純文件。驗證：`grep -n "前往付款" README.md` 沒有殘留的橫幅操作說明。

## 6. 最終驗證

- [x] 6.1 全套檢查：`web: npm run test`、`web: npm run lint`、`web: npm run build`、`openspec validate order-placement-result-ux`，全部通過並貼摘要。
  - TDD：N/A，彙整驗證。
  - 證據：於 worktree 的一次性前端容器執行，全套測試分成兩片。
    ```text
    Test Files  25 passed (25)
    Tests  342 passed (342)
    ```
    ```text
    Test Files  25 passed (25)
    Tests  453 passed (453)
    ```

    另跑不在本 task 清單內的 `npm run test:bundle`，有 5 個失敗。以 `git archive a318f39 web` 取出修改前的版本跑同一指令，失敗項目與訊息完全相同（同為 `Tests  5 failed | 20 passed (25)`），屬既有問題，本 change 未處理。

    修改前（a318f39）：
    ```text
    FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
    AssertionError: expected [ …(19) ] to have a length of 20 but got 19
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 使用集合與允許集合非空，使用目錄都有 index.mjs
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 bundle 中的元件目錄都屬於允許集合
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 與使用無關的 6 個元件既不在允許集合，也不在 bundle
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-011 template 用到的元件與 v-loading 都進入 bundle
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    Test Files  1 failed (1)
    Tests  5 failed | 20 passed (25)
    ```

    本 change：
    ```text
    FAIL  build-checks/bundle-splitting.test.ts > 路由延遲載入（BS-004） > BS-004 20 個動態 import 的元件各自是獨立 dynamic entry chunk，且不在 entry 靜態閉包內
    AssertionError: expected [ …(19) ] to have a length of 20 but got 19
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 使用集合與允許集合非空，使用目錄都有 index.mjs
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 bundle 中的元件目錄都屬於允許集合
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-006 與使用無關的 6 個元件既不在允許集合，也不在 bundle
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    FAIL  build-checks/bundle-splitting.test.ts > Element Plus 按需引入（BS-006、BS-011） > BS-011 template 用到的元件與 v-loading 都進入 bundle
    Error: 標籤 對照表缺少：el-pagination，請更新 build-checks 的對照表
    Test Files  1 failed (1)
    Tests  5 failed | 20 passed (25)
    Failed! (vitest 斷言失敗)
    ```

    lint、build、openspec：
    ```text
    > eslint .
    （無錯誤輸出，結束碼 0）
    > vue-tsc -b && vite build
    ✓ built in 2.26s
    Change 'order-placement-result-ux' is valid
    ```
- [x] 6.2 真實瀏覽器驗證（claude-in-chrome；以頁面文字與 DB 核對，不只看截圖）
  - 下單成功：直接進入 `/orders/{id}`，與 DB 最新一筆訂單 Id 相同；提示與倒數存在，重新整理後仍在且未重新起算；上一頁回到選位步驟；付款後提示消失。
  - 單席被搶：另以第二個買家帳號先買走其中一席，再送出；只有該席移除，訊息以「A 區 12 號」格式顯示。
  - 多席被搶：同上，兩席同時失效；另確認計數票保留。
  - 倒數歸零：等待實際到期，頁面自動轉為「已逾時」或「已取消」（逾時清理服務每 300 秒會把逾時訂單改為取消），與 DB 狀態相符。
  - 版面：320 與 390px 寬時明細頁無橫向捲動；390px 寬時結帳列的「下一步」仍在視窗內（BW-FLOW-001）。
  - TDD：N/A，瀏覽器驗證。
  - 證據：2026-12-22 在測試前端（port 5174，掛本 worktree 的 web）操作「河濱冬日音樂祭」，結果全部符合。
    - 與計畫的偏離：兩個分頁（`localhost`／`127.0.0.1`，登入狀態各自獨立）登入的是同一帳號，不是第二個買家帳號。後端判斷座位可售時不看買家是誰，得到的 409 路徑相同。版面以同源 iframe（寬 320／390px）量測，不是實機。
    - 下單成功：`/events/2bc84db1-…` 按「確認訂單」後網址為 `/orders/7ebedab8-6600-4745-88cd-2afddb75a9bf`，與 DB 最新一筆相同。重新整理後期限不變、剩餘時間續減；上一頁回到 `/events/2bc84db1-…` 選位步驟，1 號為不可選。
      ```text
      剩餘時間 09:58  保留至 2026/12/22 下午3:50:05        （下單後）
      07:40:56Z 剩餘時間 09:09  保留至 2026/12/22 下午3:50:05（重新整理後）
      DB: 7ebedab8-6600-4745-88cd-2afddb75a9bf | 0 | 2026-12-22 07:50:05.226559+00
      ```
    - 付款後提示消失：
      ```text
      狀態： 已付款 訂單項目 票種：VIP 座位：VIP-1 數量：1 票券狀態： 已出票
      DB: 7ebedab8-6600-4745-88cd-2afddb75a9bf | 1
      ```
    - 單席被搶（選 2、3 號，另一分頁先訂走 2 號）：停在活動頁，仍選取的座位只有 3 號。
      ```text
      VIP 區 2 號已無法購買，已從選擇中移除，其餘選擇已保留 VIP-3 已選 1 個座位、0 張計數票券，總金額 NT$2,500
      ```
    - 多席被搶（選 3、4、5 號與草坪 2 張，另一分頁先訂走 4、5 號）：仍選取 3 號，草坪數量輸入框為 2，與結帳列一致。
      ```text
      VIP 區 4 號、VIP 區 5 號已無法購買，已從選擇中移除，其餘選擇已保留 VIP-3 已選 1 個座位、2 張計數票券，總金額 NT$4,900
      ```
    - 倒數歸零（分頁在前景，訂單 `68004afc-…`，以 MutationObserver 記錄，UTC）：到期後 2.1 秒自動轉為「已逾時」。
      ```text
      08:02:35.024 狀態： 待付款 請在期限內完成付款 剩餘時間 00:01 保留至 2026/12/22 下午4:02:36 確認付款 取消訂單
      08:02:36.021 狀態： 待付款 付款期限已到 保留至 2026/12/22 下午4:02:36 確認付款 取消訂單
      08:02:38.143 狀態： 已逾時
      DB 08:02:46: 68004afc-828f-4aad-83af-f3de03b0239b | 0 | 2026-12-22 08:02:36.016847+00
      DB 08:02:46: 6748958a-457b-4916-9099-da10c016dbfe | 2 | 2026-12-22 07:51:49.367362+00
      DB 08:02:46: a5e3ff8b-d1d2-43db-a6bb-3d1b8d783889 | 2 | 2026-12-22 07:51:21.785456+00
      ```
      DB 的 0 是 Pending：`Expired` 由 `Order.GetStatus(now)` 依期限推導，不寫入 DB，所以兩者相符；前兩筆逾時訂單之後由清理服務改為 2（Cancelled）。
      這兩筆到期時分頁沒有操作，計時器執行延後：`a5e3ff8b` 於 07:51:26 顯示「付款期限已到」，07:52:12 讀取頁面時才轉為「已逾時」；`6748958a` 於 07:52:13.655 顯示「付款期限已到」，07:52:15.676 轉為「已逾時」。研判是瀏覽器對閒置分頁的計時器節流，因此另下第三筆逾時測試訂單，在前景重測如上。
    - 版面：320px 時明細頁 `clientWidth=305 scrollWidth=305`，390px 時 `375／375`，沒有超出寬度的元素。390px（高 690）時「下一步」的位置在 `scrollY=0` 與 `400` 都是 top 646、bottom 678，在視窗內。
- [x] 6.3 hardener 最終檢查：程式碼全部完成後套用一次，重點為重新查詢失敗、卸載與切換後的回應、重複送出、計時器清除。發現缺漏時先補 RED。
  - 證據：本 change 只有前端程式碼，逐項對照的結果沒有需要補強的分支，未修改程式碼：
    - 重新查詢失敗：下單失敗後 `loadData()` 失敗回傳 false，選擇全部保留、兩則錯誤並存；到期查詢失敗時隱藏操作並提供「重新整理」（BW-HOLD-EXPIRY-006）。
    - 卸載與切換後的回應：下單以 `hasLeftPage`、明細以 `contextVersion`／`detailRequestVersion` 丟棄；切換訂單重置「只查一次」旗標。
    - 重複送出：下單沿用 `submitting`；取消對話框確認後再檢查一次是否仍可操作。
    - 計時器清除：`useHoldCountdown` 與到期延遲都在卸載時清除，有計時器數量的斷言。
    - 不合法資料：保留期限為 null 或無法解析時不啟動計時器；座位或票種在最新資料中不存在時視為失效。
    - 權限、交易、鎖、`CancellationToken`、log：未涉及後端，N/A。
- [x] 6.4 審查：依序執行 `strict-reviewer` 與全新的對抗式 subagent，修正到兩者都沒有 blocking。
  - 證據：
    - `strict-reviewer` 第 1 輪：PASS，blocking 無。自行重跑全套 `Test Files 50 passed (50)`、`Tests 795 passed (795)`，`eslint-exit=0`。依建議補上 6.1 基準版輸出與 4.1 重跑指令，未改程式碼。
    - 對抗式 subagent（全新，審查時程式碼與上一項相同）：PASS，blocking 無。自行重跑全套 `Test Files 50 passed (50)`、`Tests 795 passed (795)`；22 個單點突變有 19 個被抓到，存活的 3 個為：票種名稱改在重新查詢後才取（目前沒有刪除票種的端點）、重新起算條件移除訂單 Id、忽略重新載入是否成功（失敗時舊資料不變，結果相同）。未修改程式碼。

## Workflow follow-up

以下不是實作 task，須使用者明確指示後才執行：

- `/opsx:archive`，並把主 spec 中 BW-CONFIRM-007、015、018 的標題改為新行為的文字（design 決策 8）。
- 先合併 `fix/n1-seat-picker-blank`，再合併本分支。
- 重錄 README 買家流程 GIF。
