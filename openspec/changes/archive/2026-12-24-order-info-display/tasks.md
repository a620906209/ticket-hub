# Tasks

> 所有指令在容器內執行。證據一律貼原文。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯錯誤：後端先建立只有欄位與固定值的骨架（DTO 新欄位固定傳 `default`、0），讓測試可執行再取得 RED。

## AC 與測試對應

測試檔縮寫：GMO＝`tests/ProjectC.Application.Tests/Orders/GetMyOrders/GetMyOrdersHandlerTests.cs`、GMD＝`tests/ProjectC.Application.Tests/Orders/GetMyOrderDetail/GetMyOrderDetailHandlerTests.cs`、OCT＝`tests/ProjectC.WebApi.Tests/Orders/OrdersControllerTests.cs`、MOP＝`web/src/pages/buyer/MyOrdersPage.test.ts`、ODP＝`web/src/pages/buyer/OrderDetailPage.test.ts`。

| AC | 測試 | 任務 |
| --- | --- | --- |
| BOQ-LIST-INFO-001 | GMO `HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes`（兩個活動開始時間不同，各自對應）；OCT `GetMyOrders_WithSeatAndCountItems_ReturnsOrderInfoInJson`（讀原始 JSON：欄位名、時間結尾 `Z`） | 1.1 |
| BOQ-LIST-INFO-002 | GMO `HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt`（Paid、Cancelled、Expired 三組） | 1.1 |
| BOQ-DETAIL-INFO-001 | GMD `HandleAsync_WithSeatAndCountItems_ReturnsTotalAmountAndTimes`；OCT `GetMyOrderDetail_WithSeatAndCountItems_ReturnsOrderInfoInJson` | 1.2 |
| MODIFIED 列表 BOQ-LIST-001、002、TITLE-001～003、ORDER-001、002、PAGE-001；明細 BOQ-DETAIL-001～004、DISPLAY-001～004（含查詢次數） | 既有 GMO、GMD、OCT、`MyOrdersPagingTests`、`OrderDisplayQueryCountTests` 沿用，不改斷言 | 1.1、1.2 |
| BW-MYORDER-INFO-001 | MOP：四種狀態都顯示活動時間、「4 張」、「NT$2,700」、下單時間 | 2.1 |
| BW-MYORDER-INFO-002 | MOP（以真實路由掛載，不 stub 連結）：Pending 為「前往付款」且帶 `el-button--primary`，Paid、Cancelled、Expired、未知狀態為「查看明細」且不帶；兩者 `href` 為 `/orders/{id}`；沒有「確認付款」按鈕且未呼叫 `confirmOrder` | 2.1 |
| BW-MYORDER-INFO-003 | MOP：倒數歸零後仍為「前往付款」 | 2.1 |
| BW-MYORDER-INFO-004 | ODP：頂端欄位依序為活動、活動時間、狀態、下單時間、訂單金額、訂單編號，已取消訂單亦同；各項目顯示自己的單價（含數量 2 的項目，單價不是小計） | 2.2 |
| BW-MYORDER-INFO-005 | 版面需要真實排版引擎，jsdom 無法量測：MOP／ODP 以樣式契約測試確認長活動名稱可換行（樣式原始碼含 `overflow-wrap: anywhere`、列表不含 `el-table`），另以 3.2 的瀏覽器量測腳本斷言 | 2.1、2.2、3.2 |
| MODIFIED 日期格式（BW-DATETIME-001、002） | MOP、ODP：活動時間與下單時間以固定字串「2027/2/14（週日） 19:00」形式斷言（以本地時間建構輸入，不受執行環境時區影響，寫法同 `dateTimeWithWeekday.test.ts`） | 2.1、2.2 |
| MODIFIED 訂單明細付款／取消 BW-PENDING-001～013 | 既有 ODP 測試沿用 | 2.2 |
| BW-STATUS-TAG-001 | 既有 MOP 測試，只改選取器 | 2.1 |

## 1. 後端

- [x] 1.1 `MyOrderSummaryDto` 新增 `EventStartAtUtc`、`TicketCount`、`TotalAmount`、`CreatedAtUtc`；`GetMyOrdersHandler` 的字典由活動名稱改為活動本身，沿用 `Order.GetTicketCount()`、`GetTotalAmount()`。預期 RED：骨架固定值使張數、金額、時間斷言失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests`、`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Orders` 全數通過。防禦分支沿用既有測試：分頁參數驗證、活動不存在、`CancellationToken` 傳遞。
  - RED（在修改正式程式碼之前執行）：

    ```text
    == RED 後端 Application（只有固定值骨架，在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Expired") [11 ms]
      Expected summary.TicketCount to be 4, but found 0 (difference of -4).
    Failed ProjectC.Application.Tests.Orders.GetMyOrderDetail.GetMyOrderDetailHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTotalAmountAndTimes [22 ms]
      Expected result.Value!.TotalAmount to be 1100M, but found 0M (difference of -1100).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Paid") [4 ms]
      Expected summary.TicketCount to be 4, but found 0 (difference of -4).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Cancelled") [3 ms]
      Expected summary.TicketCount to be 4, but found 0 (difference of -4).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes [3 ms]
      Expected summary.TicketCount to be 4, but found 0 (difference of -4).
    Failed!  - Failed:     5, Passed:    34, Skipped:     0, Total:    39, Duration: 131 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 1
    
    == RED 後端 WebApi（只有固定值骨架，在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~ReturnsOrderInfoInJson
    Failed ProjectC.WebApi.Tests.Orders.OrdersControllerTests.GetMyOrderDetail_WithSeatAndCountItems_ReturnsOrderInfoInJson [2 s]
      Expected document.RootElement.GetProperty("totalAmount").GetDecimal() to be 800M, but found 0M (difference of -800).
    Failed ProjectC.WebApi.Tests.Orders.OrdersControllerTests.GetMyOrders_WithSeatAndCountItems_ReturnsOrderInfoInJson [827 ms]
      Expected summary.GetProperty("ticketCount").GetInt32() to be 2, but found 0 (difference of -2).
    Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2, Duration: 3 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 後端 Application
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests
    Passed!  - Failed:     0, Passed:   649, Skipped:     0, Total:   649, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
    exit 0
    
    == GREEN 後端 WebApi Orders
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~Orders
    Passed!  - Failed:     0, Passed:   114, Skipped:     0, Total:   114, Duration: 38 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    
    == mutation 列表張數改為項目數
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrders/GetMyOrdersHandler.cs --from order.GetTicketCount(), --to order.Items.Count, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: order.GetTicketCount(), -> order.Items.Count,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Expired") [23 ms]
      Expected summary.TicketCount to be 4, but found 2.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Paid") [5 ms]
      Expected summary.TicketCount to be 4, but found 2.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Cancelled") [4 ms]
      Expected summary.TicketCount to be 4, but found 2.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes [4 ms]
      Expected summary.TicketCount to be 4, but found 2.
    Failed!  - Failed:     4, Passed:    35, Skipped:     0, Total:    39, Duration: 144 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    
    == mutation 列表活動時間固定取第一個活動
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrders/GetMyOrdersHandler.cs --from eventsById[order.EventId].StartAtUtc, --to eventsById.Values.First().StartAtUtc, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: eventsById[order.EventId].StartAtUtc, -> eventsById.Values.First().StartAtUtc,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes [19 ms]
      Expected page.Items.Single(s => s.Id == otherOrder.Id).EventStartAtUtc to be <2026-01-21 10:00:00>, but found <2026-01-11 10:00:00>.
    Failed!  - Failed:     1, Passed:    38, Skipped:     0, Total:    39, Duration: 128 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    
    == mutation 列表金額改為 0
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrders/GetMyOrdersHandler.cs --from order.GetTotalAmount(), --to 0m, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: order.GetTotalAmount(), -> 0m,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Expired") [24 ms]
      Expected summary.TotalAmount to be 2700M, but found 0M (difference of -2700).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Paid") [5 ms]
      Expected summary.TotalAmount to be 2700M, but found 0M (difference of -2700).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Cancelled") [4 ms]
      Expected summary.TotalAmount to be 2700M, but found 0M (difference of -2700).
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes [4 ms]
      Expected summary.TotalAmount to be 2700M, but found 0M (difference of -2700).
    Failed!  - Failed:     4, Passed:    35, Skipped:     0, Total:    39, Duration: 162 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    
    == mutation 列表下單時間誤用保留期限
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrders/GetMyOrdersHandler.cs --from order.CreatedAtUtc, --to order.HeldUntilUtc, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: order.CreatedAtUtc, -> order.HeldUntilUtc,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Expired") [22 ms]
      Expected summary.CreatedAtUtc to be <2026-01-01 09:30:00>, but found <2026-01-01 09:45:00>.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Paid") [6 ms]
      Expected summary.CreatedAtUtc to be <2026-01-01 09:30:00>, but found <2026-01-01 10:15:00>.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WhenOrderIsPaidCancelledOrExpired_KeepsTicketCountTotalAmountAndCreatedAt(status: "Cancelled") [4 ms]
      Expected summary.CreatedAtUtc to be <2026-01-01 09:30:00>, but found <2026-01-01 10:15:00>.
    Failed ProjectC.Application.Tests.Orders.GetMyOrders.GetMyOrdersHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTicketCountTotalAmountAndTimes [5 ms]
      Expected summary.CreatedAtUtc to be <2026-01-01 09:55:00>, but found <2026-01-01 10:15:00>.
    Failed!  - Failed:     4, Passed:    35, Skipped:     0, Total:    39, Duration: 150 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A（只換查表內容，沿用既有方法）。mutation 取代還原驗證：還原 Handler 會因 DTO 建構子不符而編譯失敗，不能當成目標行為失敗。
- [x] 1.2 `MyOrderDetailDto` 新增 `EventStartAtUtc`、`CreatedAtUtc`、`TotalAmount`。預期 RED 與 GREEN 命令同 1.1。防禦分支沿用既有測試：訂單不存在、非本人、活動不存在、`CancellationToken`。
  - RED（在修改正式程式碼之前執行）：見 1.1 的 RED（同一次執行，含 `GetMyOrderDetailHandlerTests` 與 `GetMyOrderDetail_WithSeatAndCountItems_ReturnsOrderInfoInJson`）。
  - GREEN：GREEN 與 1.1 同一次執行；以下為 mutation。

    ```text
    == mutation 明細活動時間誤用保留期限
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrderDetail/GetMyOrderDetailHandler.cs --from @event.StartAtUtc, --to order.HeldUntilUtc, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: @event.StartAtUtc, -> order.HeldUntilUtc,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrderDetail.GetMyOrderDetailHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTotalAmountAndTimes [29 ms]
      Expected result.Value.EventStartAtUtc to be <2026-01-31 10:00:00>, but found <2026-01-01 10:15:00>.
    Failed!  - Failed:     1, Passed:    38, Skipped:     0, Total:    39, Duration: 126 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    
    == mutation 明細金額改為 0
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrderDetail/GetMyOrderDetailHandler.cs --from order.GetTotalAmount(), --to 0m, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: order.GetTotalAmount(), -> 0m,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrderDetail.GetMyOrderDetailHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTotalAmountAndTimes [25 ms]
      Expected result.Value!.TotalAmount to be 1100M, but found 0M (difference of -1100).
    Failed!  - Failed:     1, Passed:    38, Skipped:     0, Total:    39, Duration: 122 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    
    == mutation 明細下單時間誤用保留期限
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/GetMyOrderDetail/GetMyOrderDetailHandler.cs --from order.CreatedAtUtc, --to order.HeldUntilUtc, -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    mutation: order.CreatedAtUtc, -> order.HeldUntilUtc,
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetMyOrder
    Failed ProjectC.Application.Tests.Orders.GetMyOrderDetail.GetMyOrderDetailHandlerTests.HandleAsync_WithSeatAndCountItems_ReturnsTotalAmountAndTimes [24 ms]
      Expected result.Value.CreatedAtUtc to be <2026-12-24 01:24:47.5094577>, but found <2026-01-01 10:15:00>.
    Failed!  - Failed:     1, Passed:    38, Skipped:     0, Total:    39, Duration: 118 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 2. 前端

- [x] 2.1 `MyOrderSummary` 型別新增欄位；`MyOrdersPage.vue` 由表格改為卡片清單。先把既有測試的表格選取器改為卡片選取器（含 XSS 測試的否定斷言，須先斷言卡片存在）並新增上表 MOP 測試。預期 RED：找不到卡片、沒有金額與「前往付款」。GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts` 全數通過，分頁與過期回應測試的行為斷言不變。
  - RED（在修改正式程式碼之前執行）：

    ```text
    == RED 前端（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts src/pages/buyer/orderConfirmationFlow.test.ts src/router/orderResultRedirect.test.ts
    FAIL  src/router/orderResultRedirect.test.ts > 舊的下單結果頁網址導向訂單明細頁（order-confirmation-page） > [BW-RESULT-REDIRECT-001] 本人訂單：顯示該筆訂單明細
      AssertionError: expected '售票平台活動我的訂單A會員前台前台訂單明細訂單 Id：3f2504e0-4…' to contain '訂單編號3f2504e0-4f89-11d3-9a0c-0305e82c3…'
      Expected: "訂單編號3f2504e0-4f89-11d3-9a0c-0305e82c3301"
      Received: "售票平台活動我的訂單A會員前台前台訂單明細訂單 Id：3f2504e0-4f89-11d3-9a0c-0305e82c3301活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405434:31保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-MYORDER-LIST-001 開啟我的訂單列表頁] 顯示中文狀態；Pending 訂單顯示保留時間，終態訂單不顯示保留時間
      AssertionError: expected [] to deeply equal [ 'Event 1', 'Event 2', …(2) ]
      - Expected
      + Received
      - [
      -   "Event 1",
      -   "Event 2",
      -   "Event 3",
      -   "Event 4",
      - ]
      + []
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-STATUS-TAG-001] Pending／Paid／Cancelled 分別以警示色、成功色、中性色標籤顯示中文文字
      AssertionError: expected [] to deeply equal [ '待付款', '已付款', '已取消' ]
      - Expected
      + Received
      - [
      -   "待付款",
      -   "已付款",
      -   "已取消",
      - ]
      + []
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-MYORDER-LIST-001] 活動名稱含 HTML 標籤時原樣以文字顯示，卡片內不產生元素
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-001] 超過一頁時顯示總筆數與頁碼（無每頁筆數選擇器），點第 2 頁以 page=2 取代列表並在載入期間顯示載入中
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-002] 筆數不超過一頁或沒有訂單時不顯示分頁元件
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-003] 目前頁回傳空 items 但 totalCount > 0 時只重試一次改請求最後一頁，並同步分頁元件頁碼
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-004] 換頁請求失敗時頁碼退回前一頁，列表保留前一頁資料並顯示錯誤提示
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-005] 快速連續換頁時丟棄過期回應：第 3 頁先到、第 2 頁後到，列表顯示第 3 頁
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-005] 過期請求的失敗回應被丟棄：第 2 頁較晚失敗時，不顯示錯誤、不改動第 3 頁的頁碼與列表
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-001] orderCard_ForEveryStatus_ShowsEventTimeTicketCountAmountAndCreatedAt
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-002] orderLink_WhenPending_IsPrimaryPaymentEntry_OtherwiseViewDetail
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-003] orderLink_WhenCountdownElapsed_StaysPaymentEntry
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-005] orderList_UsesCardsAndWrapsLongEventTitle
      AssertionError: expected '<script setup lang="ts">\r\nimport { …' not to contain '<el-table'
      - Expected
      + Received
      - <el-table
      + <script setup lang="ts">
      + import { onMounted, ref } from 'vue'
      + import { getMyOrders } from '../../api/orders'
      + import type { MyOrderSummary } from '../../types/apiResponses'
      + import HoldCountdown from '../../components/HoldCountdown.vue'
      + import OrderStatusTag from '../../components/OrderStatusTag.vue'
      + import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
      + import { toErrorMessage } from '../../utils/errors'
      +
      + const orders = ref<MyOrderSummary[]>([])
      + const loading = ref(false)
      + const errorMessage = ref('')
      +
      + function isPending(order: MyOrderSummary): boolean {
      +   return order.status === 'Pending'
      + }
      +
      + const currentPage = ref(1)
      + const loadedPage = ref(1)
      + const pageSize = ref(20)
      + const totalCount = ref(0)
      + let latestRequestSequence = 0
      +
      + // 換頁、重新整理共用：以遞增序號丟棄過期回應；空頁且 totalCount > 0 時只重試一次改請求最後一頁；
      + // 失敗時頁碼退回上一個成功載入的頁，避免分頁元件與表格內容不一致（order-list-pagination design.md 決策 7）。
      + async function loadPage(page: number): Promise<void> {
      +   const requestSequence = ++latestRequestSequence
      +   loading.value = true
      +   errorMessage.value = ''
      +   try {
      +     let result = await getMyOrders(page)
      +     if (requestSequence !== latestRequestSequence) {
      +       return
      +     }
      +     let resolvedPage = page
      +     if (result.items.length === 0 && result.totalCount > 0) {
      +       resolvedPage = Math.ceil(result.totalCount / result.pageSize)
      +       result = await getMyOrders(resolvedPage)
      +       if (requestSequence !== latestRequestSequence) {
      +         return
      +       }
      +     }
      +     orders.value = result.items
      +     pageSize.value = result.pageSize
      +     totalCount.value = result.totalCount
      +     loadedPage.value = resolvedPage
      +     currentPage.value = resolvedPage
      +   } catch (error) {
      +     if (requestSequence !== latestRequestSequence) {
      +       return
      +     }
      +     errorMessage.value = toErrorMessage(error, '載入訂單列表失敗')
      +     currentPage.value = loadedPage.value
      +   } finally {
      +     if (requestSequence === latestRequestSequence) {
      +       loading.value = false
      +     }
      +   }
      + }
      +
      + function handlePageChange(page: number): Promise<void> {
      +   currentPage.value = page
      +   return loadPage(page)
      + }
      +
      + function reloadCurrentPage(): Promise<void> {
      +   return loadPage(currentPage.value)
      + }
      +
      + onMounted(reloadCurrentPage)
      + </script>
      +
      + <template>
      +   <div class="my-orders-page">
      +     <div class="header">
      +       <h1>我的訂單</h1>
      +       <el-button :loading="loading" @click="reloadCurrentPage">重新整理</el-button>
      +     </div>
      +
      +     <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon style="margin-bottom: 16px" />
      +
      +     <el-table v-if="orders.length > 0" v-loading="loading" :data="orders">
      +       <el-table-column prop="eventTitle" label="活動" />
      +       <el-table-column label="狀態" width="120">
      +         <template #default="{ row }"><OrderStatusTag :status="row.status" /></template>
      +       </el-table-column>
      +       <el-table-column label="保留時間">
      +         <template #default="{ row }">
      +           <template v-if="isPending(row)">
      +             <div>保留至 {{ formatDateTimeWithWeekday(row.heldUntilUtc) }}</div>
      +             <HoldCountdown :held-until-utc="row.heldUntilUtc" />
      +           </template>
      +         </template>
      +       </el-table-column>
      +       <el-table-column label="操作" width="120">
      +         <template #default="{ row }">
      +           <router-link :to="`/orders/${row.id}`">查看明細</router-link>
      +         </template>
      +       </el-table-column>
      +     </el-table>
      +
      +     <el-pagination
      +       v-if="totalCount > pageSize"
      +       class="pagination"
      +       layout="total, prev, pager, next"
      +       :total="totalCount"
      +       :page-size="pageSize"
      +       :current-page="currentPage"
      +       @current-change="handlePageChange"
      +     />
      +
      +     <el-empty v-if="orders.length === 0 && !loading && !errorMessage" description="目前沒有訂單" />
      +   </div>
      + </template>
      +
      + <style scoped>
      + .my-orders-page {
      +   max-width: 800px;
      +   margin: 64px auto;
      +   padding: 0 16px;
      + }
      +
      + .pagination {
      +   margin-top: 16px;
      +   justify-content: flex-end;
      + }
      +
      + .header {
      +   display: flex;
      +   justify-content: space-between;
      +   align-items: center;
      + }
      + </style>
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-002] countdown_WhenElapsed_ShowsDeadlineReachedWithoutReloading
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（重新整理）
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（換頁）
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-DETAIL-001 開啟訂單明細頁查看已出票訂單] Paid 訂單顯示已付款、已出票與查看 QR Code，不顯示保留時間
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '活動Spring Concert'
      Expected: "活動Spring Concert"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPending_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "待付款",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPaid_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已付款",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenCancelled_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已取消",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenExpired_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已逾時",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-005] orderInfo_WrapsLongEventTitle
      AssertionError: expected '<script setup lang="ts">\r\nimport { …' to match /\.order-info dd \{[^}]*overflow-wrap:…/
      - Expected:
      + Received:
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Paid 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Cancelled 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已取消訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Expired 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已逾時訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-007] 操作後重新查詢期間保留原畫面內容，不顯示整頁載入狀態
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405434:31保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-010] 切換訂單時較晚回來的舊訂單回應不覆蓋畫面
      AssertionError: expected '訂單明細訂單 Id：order-b活動：Spring Concert狀態：…' to contain '訂單編號order-b'
      Expected: "訂單編號order-b"
      Received: "訂單明細訂單 Id：order-b活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-013] 切換訂單後舊訂單的確認回應（resolve）不顯示提示、不重新查詢舊訂單
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-013] 切換訂單後舊訂單的確認回應（reject）不顯示提示、不重新查詢舊訂單
      AssertionError: expected '訂單明細訂單 Id：order-b活動：Spring Concert狀態：…' to contain '訂單編號order-b'
      Expected: "訂單編號order-b"
      Received: "訂單明細訂單 Id：order-b活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'座位（BW-ORDER-001）'
      AssertionError: expected '訂單明細訂單 Id：order-123活動：Spring Concert狀…' to contain '訂單編號order-123'
      Expected: "訂單編號order-123"
      Received: "訂單明細訂單 Id：order-123活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405434:31保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'純計數（BW-ORDER-007）'
      AssertionError: expected '訂單明細訂單 Id：order-count-123活動：Spring Co…' to contain '訂單編號order-count-123'
      Expected: "訂單編號order-count-123"
      Received: "訂單明細訂單 Id：order-count-123活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405434:31保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/orderConfirmationFlow.test.ts > 下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux） > confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：'混合（BW-ORDER-008）'
      AssertionError: expected '訂單明細訂單 Id：order-mixed-1活動：Spring Conc…' to contain '訂單編號order-mixed-1'
      Expected: "訂單編號order-mixed-1"
      Received: "訂單明細訂單 Id：order-mixed-1活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405434:31保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    Test Files  4 failed (4)
    Tests  34 failed | 63 passed (97)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 前端 buyer、router、composables
    $ docker compose exec -T web npx vitest run src/pages/buyer src/router src/composables
    Test Files  18 passed (18)
    Tests  535 passed (535)
    exit 0
    
    == 還原驗證 前端（重跑；上一次 git index 被占用、stash 未建立）
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/MyOrdersPage.vue --path web/src/pages/buyer/OrderDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/MyOrdersPage.vue web/src/pages/buyer/OrderDetailPage.vue
    Saved working directory and index state WIP on feature/order-info-display: fa19812 合併：confirm-step-heading（確認步驟只顯示一個標題）
    $ git stash list
    stash@{0}: WIP on feature/order-info-display: fa19812 合併：confirm-step-heading（確認步驟只顯示一個標題）
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-MYORDER-LIST-001 開啟我的訂單列表頁] 顯示中文狀態；Pending 訂單顯示保留時間，終態訂單不顯示保留時間
      AssertionError: expected [] to deeply equal [ 'Event 1', 'Event 2', …(2) ]
      - Expected
      + Received
      - [
      -   "Event 1",
      -   "Event 2",
      -   "Event 3",
      -   "Event 4",
      - ]
      + []
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-STATUS-TAG-001] Pending／Paid／Cancelled 分別以警示色、成功色、中性色標籤顯示中文文字
      AssertionError: expected [] to deeply equal [ '待付款', '已付款', '已取消' ]
      - Expected
      + Received
      - [
      -   "待付款",
      -   "已付款",
      -   "已取消",
      - ]
      + []
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 我的訂單列表 > [BW-MYORDER-LIST-001] 活動名稱含 HTML 標籤時原樣以文字顯示，卡片內不產生元素
      Error: Cannot call text on an empty DOMWrapper.
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-001] 超過一頁時顯示總筆數與頁碼（無每頁筆數選擇器），點第 2 頁以 page=2 取代列表並在載入期間顯示載入中
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-002] 筆數不超過一頁或沒有訂單時不顯示分頁元件
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-003] 目前頁回傳空 items 但 totalCount > 0 時只重試一次改請求最後一頁，並同步分頁元件頁碼
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-004] 換頁請求失敗時頁碼退回前一頁，列表保留前一頁資料並顯示錯誤提示
      AssertionError: expected '' to contain 'Event 1-1'
      - Expected
      + Received
      - Event 1-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-005] 快速連續換頁時丟棄過期回應：第 3 頁先到、第 2 頁後到，列表顯示第 3 頁
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 分頁（order-list-pagination） > [BW-MYORDER-PAGE-005] 過期請求的失敗回應被丟棄：第 2 頁較晚失敗時，不顯示錯誤、不改動第 3 頁的頁碼與列表
      AssertionError: expected '' to contain 'Event 3-1'
      - Expected
      + Received
      - Event 3-1
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-001] orderCard_ForEveryStatus_ShowsEventTimeTicketCountAmountAndCreatedAt
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-002] orderLink_WhenPending_IsPrimaryPaymentEntry_OtherwiseViewDetail
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-003] orderLink_WhenCountdownElapsed_StaysPaymentEntry
      AssertionError: expected [] to have a length of 5 but got +0
      - Expected
      + Received
      - 5
      + 0
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-005] orderList_UsesCardsAndWrapsLongEventTitle
      AssertionError: expected '<script setup lang="ts">\r\nimport { …' not to contain '<el-table'
      - Expected
      + Received
      - <el-table
      + <script setup lang="ts">
      + import { onMounted, ref } from 'vue'
      + import { getMyOrders } from '../../api/orders'
      + import type { MyOrderSummary } from '../../types/apiResponses'
      + import HoldCountdown from '../../components/HoldCountdown.vue'
      + import OrderStatusTag from '../../components/OrderStatusTag.vue'
      + import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
      + import { toErrorMessage } from '../../utils/errors'
      +
      + const orders = ref<MyOrderSummary[]>([])
      + const loading = ref(false)
      + const errorMessage = ref('')
      +
      + function isPending(order: MyOrderSummary): boolean {
      +   return order.status === 'Pending'
      + }
      +
      + const currentPage = ref(1)
      + const loadedPage = ref(1)
      + const pageSize = ref(20)
      + const totalCount = ref(0)
      + let latestRequestSequence = 0
      +
      + // 換頁、重新整理共用：以遞增序號丟棄過期回應；空頁且 totalCount > 0 時只重試一次改請求最後一頁；
      + // 失敗時頁碼退回上一個成功載入的頁，避免分頁元件與表格內容不一致（order-list-pagination design.md 決策 7）。
      + async function loadPage(page: number): Promise<void> {
      +   const requestSequence = ++latestRequestSequence
      +   loading.value = true
      +   errorMessage.value = ''
      +   try {
      +     let result = await getMyOrders(page)
      +     if (requestSequence !== latestRequestSequence) {
      +       return
      +     }
      +     let resolvedPage = page
      +     if (result.items.length === 0 && result.totalCount > 0) {
      +       resolvedPage = Math.ceil(result.totalCount / result.pageSize)
      +       result = await getMyOrders(resolvedPage)
      +       if (requestSequence !== latestRequestSequence) {
      +         return
      +       }
      +     }
      +     orders.value = result.items
      +     pageSize.value = result.pageSize
      +     totalCount.value = result.totalCount
      +     loadedPage.value = resolvedPage
      +     currentPage.value = resolvedPage
      +   } catch (error) {
      +     if (requestSequence !== latestRequestSequence) {
      +       return
      +     }
      +     errorMessage.value = toErrorMessage(error, '載入訂單列表失敗')
      +     currentPage.value = loadedPage.value
      +   } finally {
      +     if (requestSequence === latestRequestSequence) {
      +       loading.value = false
      +     }
      +   }
      + }
      +
      + function handlePageChange(page: number): Promise<void> {
      +   currentPage.value = page
      +   return loadPage(page)
      + }
      +
      + function reloadCurrentPage(): Promise<void> {
      +   return loadPage(currentPage.value)
      + }
      +
      + onMounted(reloadCurrentPage)
      + </script>
      +
      + <template>
      +   <div class="my-orders-page">
      +     <div class="header">
      +       <h1>我的訂單</h1>
      +       <el-button :loading="loading" @click="reloadCurrentPage">重新整理</el-button>
      +     </div>
      +
      +     <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon style="margin-bottom: 16px" />
      +
      +     <el-table v-if="orders.length > 0" v-loading="loading" :data="orders">
      +       <el-table-column prop="eventTitle" label="活動" />
      +       <el-table-column label="狀態" width="120">
      +         <template #default="{ row }"><OrderStatusTag :status="row.status" /></template>
      +       </el-table-column>
      +       <el-table-column label="保留時間">
      +         <template #default="{ row }">
      +           <template v-if="isPending(row)">
      +             <div>保留至 {{ formatDateTimeWithWeekday(row.heldUntilUtc) }}</div>
      +             <HoldCountdown :held-until-utc="row.heldUntilUtc" />
      +           </template>
      +         </template>
      +       </el-table-column>
      +       <el-table-column label="操作" width="120">
      +         <template #default="{ row }">
      +           <router-link :to="`/orders/${row.id}`">查看明細</router-link>
      +         </template>
      +       </el-table-column>
      +     </el-table>
      +
      +     <el-pagination
      +       v-if="totalCount > pageSize"
      +       class="pagination"
      +       layout="total, prev, pager, next"
      +       :total="totalCount"
      +       :page-size="pageSize"
      +       :current-page="currentPage"
      +       @current-change="handlePageChange"
      +     />
      +
      +     <el-empty v-if="orders.length === 0 && !loading && !errorMessage" description="目前沒有訂單" />
      +   </div>
      + </template>
      +
      + <style scoped>
      + .my-orders-page {
      +   max-width: 800px;
      +   margin: 64px auto;
      +   padding: 0 16px;
      + }
      +
      + .pagination {
      +   margin-top: 16px;
      +   justify-content: flex-end;
      + }
      +
      + .header {
      +   display: flex;
      +   justify-content: space-between;
      +   align-items: center;
      + }
      + </style>
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-002] countdown_WhenElapsed_ShowsDeadlineReachedWithoutReloading
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（重新整理）
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 待付款訂單倒數（countdown-hints） > [BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（換頁）
      Error: 找不到訂單卡片：order-a
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-DETAIL-001 開啟訂單明細頁查看已出票訂單] Paid 訂單顯示已付款、已出票與查看 QR Code，不顯示保留時間
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '活動Spring Concert'
      Expected: "活動Spring Concert"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPending_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "待付款",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPaid_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已付款",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenCancelled_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已取消",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenExpired_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      - [
      -   [
      -     "活動",
      -     "Spring Concert",
      -   ],
      -   [
      -     "活動時間",
      -     "2027/2/14（週日） 19:00",
      -   ],
      -   [
      -     "狀態",
      -     "已逾時",
      -   ],
      -   [
      -     "下單時間",
      -     "2026/12/24（週四） 09:05",
      -   ],
      -   [
      -     "訂單金額",
      -     "NT$2,700",
      -   ],
      -   [
      -     "訂單編號",
      -     "order-1",
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-005] orderInfo_WrapsLongEventTitle
      AssertionError: expected '<script setup lang="ts">\r\nimport { …' to match /\.order-info dd \{[^}]*overflow-wrap:…/
      - Expected:
      + Received:
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Paid 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Cancelled 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已取消訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-004] Expired 訂單不顯示確認付款與取消訂單
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：已逾時訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-007] 操作後重新查詢期間保留原畫面內容，不顯示整頁載入狀態
      AssertionError: expected '訂單明細訂單 Id：order-1活動：Spring Concert狀態：…' to contain '訂單編號order-1'
      Expected: "訂單編號order-1"
      Received: "訂單明細訂單 Id：order-1活動：Spring Concert狀態：待付款請在期限內完成付款 剩餘時間 38405431:52保留至 2099/12/31（週四） 12:00 確認付款  取消訂單 訂單項目票種：A座位：A-12數量：1尚未出票"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-010] 切換訂單時較晚回來的舊訂單回應不覆蓋畫面
      AssertionError: expected '訂單明細訂單 Id：order-b活動：Spring Concert狀態：…' to contain '訂單編號order-b'
      Expected: "訂單編號order-b"
      Received: "訂單明細訂單 Id：order-b活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-013] 切換訂單後舊訂單的確認回應（resolve）不顯示提示、不重新查詢舊訂單
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > Pending 訂單的確認付款與取消 > [BW-PENDING-013] 切換訂單後舊訂單的確認回應（reject）不顯示提示、不重新查詢舊訂單
      AssertionError: expected '訂單明細訂單 Id：order-b活動：Spring Concert狀態：…' to contain '訂單編號order-b'
      Expected: "訂單編號order-b"
      Received: "訂單明細訂單 Id：order-b活動：Spring Concert狀態：已付款訂單項目票種：A座位：A-12數量：1票券狀態：已出票Ticket ID：ticket-1查看 QR Code"
    Test Files  2 failed (2)
    Tests  30 failed | 59 passed (89)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (7f6189697fb66e46f89efcf5e3a65f3fc28051a2)
    exit 0
    
    == mutation 付款入口改看剩餘時間以外的狀態（一律查看明細）
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from {{ isPending(order) ? '前往付款' : '查看明細' }} --to 查看明細 -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: {{ isPending(order) ? '前往付款' : '查看明細' }} -> 查看明細
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-002] orderLink_WhenPending_IsPrimaryPaymentEntry_OtherwiseViewDetail
      AssertionError: expected [ [ '查看明細', …(2) ], …(4) ] to deeply equal [ [ '前往付款', …(2) ], …(4) ]
      - Expected
      + Received
      -     "前往付款",
      +     "查看明細",
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-003] orderLink_WhenCountdownElapsed_StaysPaymentEntry
      AssertionError: expected '查看明細' to be '前往付款' // Object.is equality
      Expected: "前往付款"
      Received: "查看明細"
    Test Files  1 failed | 1 passed (2)
    Tests  2 failed | 87 passed (89)
    結果：測試如預期失敗
    exit 0
    
    == mutation 主要按鈕樣式拿掉
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from :class="{ 'el-button--primary': isPending(order) }" --to  -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: :class="{ 'el-button--primary': isPending(order) }" ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-002] orderLink_WhenPending_IsPrimaryPaymentEntry_OtherwiseViewDetail
      AssertionError: expected [ [ '前往付款', …(2) ], …(4) ] to deeply equal [ [ '前往付款', …(2) ], …(4) ]
      - Expected
      + Received
      -     true,
      +     false,
    Test Files  1 failed | 1 passed (2)
    Tests  1 failed | 88 passed (89)
    結果：測試如預期失敗
    exit 0
    
    == mutation 列表活動時間誤用下單時間
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from formatDateTimeWithWeekday(order.eventStartAtUtc) --to formatDateTimeWithWeekday(order.createdAtUtc) -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: formatDateTimeWithWeekday(order.eventStartAtUtc) -> formatDateTimeWithWeekday(order.createdAtUtc)
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-001] orderCard_ForEveryStatus_ShowsEventTimeTicketCountAmountAndCreatedAt
      AssertionError: expected [ …(4) ] to deeply equal [ …(4) ]
      - Expected
      + Received
      -     "2027/2/14（週日） 19:00",
      +     "2026/12/24（週四） 09:05",
    Test Files  1 failed | 1 passed (2)
    Tests  1 failed | 88 passed (89)
    結果：測試如預期失敗
    exit 0
    
    == mutation 列表金額不格式化
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from formatCurrency(order.totalAmount) --to order.totalAmount -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: formatCurrency(order.totalAmount) -> order.totalAmount
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/MyOrdersPage.test.ts > MyOrdersPage 訂單資訊與付款入口（order-info-display） > [BW-MYORDER-INFO-001] orderCard_ForEveryStatus_ShowsEventTimeTicketCountAmountAndCreatedAt
      AssertionError: expected [ …(4) ] to deeply equal [ …(4) ]
      - Expected
      + Received
      -     "NT$2,700",
      +     "2700",
    Test Files  1 failed | 1 passed (2)
    Tests  1 failed | 88 passed (89)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。欄寬由 220px 改為 280px（實測日期會折行），改後重跑全套見 3.1。
- [x] 2.2 `MyOrderDetail` 型別新增欄位；`OrderDetailPage.vue` 頂端改為 `<dl>`，項目加單價；同步更新 `orderPageTestSupport.ts` 與斷言「訂單 Id：」「活動：」文字的測試，包含 `not.toContain` 的否定斷言（改為「訂單編號」，否則會永遠通過）。預期 RED：沒有訂單金額、下單時間與單價。GREEN：`docker compose exec -T web npx vitest run src/pages/buyer src/router src/composables` 全數通過。
  - RED（在修改正式程式碼之前執行）：見 2.1 的 RED（同一次執行，含 `OrderDetailPage.test.ts`、`orderConfirmationFlow.test.ts`、`orderResultRedirect.test.ts`）。
  - GREEN：GREEN 與還原驗證和 2.1 同一次執行；以下為 mutation。

    ```text
    == mutation 明細活動時間誤用下單時間
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/OrderDetailPage.vue --from formatDateTimeWithWeekday(order.eventStartAtUtc) --to formatDateTimeWithWeekday(order.createdAtUtc) -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: formatDateTimeWithWeekday(order.eventStartAtUtc) -> formatDateTimeWithWeekday(order.createdAtUtc)
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPending_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [ [ '活動', 'Spring Concert' ], …(5) ] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      -     "2027/2/14（週日） 19:00",
      +     "2026/12/24（週四） 09:05",
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPaid_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [ [ '活動', 'Spring Concert' ], …(5) ] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      -     "2027/2/14（週日） 19:00",
      +     "2026/12/24（週四） 09:05",
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenCancelled_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [ [ '活動', 'Spring Concert' ], …(5) ] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      -     "2027/2/14（週日） 19:00",
      +     "2026/12/24（週四） 09:05",
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenExpired_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected [ [ '活動', 'Spring Concert' ], …(5) ] to deeply equal [ [ '活動', 'Spring Concert' ], …(5) ]
      - Expected
      + Received
      -     "2027/2/14（週日） 19:00",
      +     "2026/12/24（週四） 09:05",
    Test Files  1 failed | 1 passed (2)
    Tests  4 failed | 85 passed (89)
    結果：測試如預期失敗
    exit 0
    
    == mutation 明細單價不格式化
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/OrderDetailPage.vue --from formatCurrency(item.unitPrice) --to item.unitPrice -- docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    mutation: formatCurrency(item.unitPrice) -> item.unitPrice
    $ docker compose exec -T web npx vitest run src/pages/buyer/MyOrdersPage.test.ts src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPending_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPaid_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenCancelled_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenExpired_ShowsFieldsInOrderAndUnitPrice
      AssertionError: expected '訂單項目票種：A座位：A-12數量：1單價：1200尚未出票' to contain '單價：NT$1,200'
      Expected: "單價：NT$1,200"
      Received: "訂單項目票種：A座位：A-12數量：1單價：1200尚未出票"
    Test Files  1 failed | 1 passed (2)
    Tests  4 failed | 85 passed (89)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 3. 驗證

- [x] 3.1 全套檢查：後端全套測試、前端 vitest 全套、`docker compose exec -T web npm run test:bundle`、`vue-tsc -b --noEmit`、lint、`openspec validate`。TDD：N/A（只執行檢查）。
  - 結果：

    ```text
    $ docker compose exec -T web npx vitest run
    Test Files  62 passed (62)
    Tests  1128 passed (1128)
    exit 0
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0
    $ docker compose exec -T web npm run lint
    exit 0
    $ openspec validate --specs
    Totals: 39 passed, 0 failed (39 items)
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0
    == test:bundle（最終）
    $ docker compose exec -T web npm run test:bundle
    Test Files  1 passed (1)
    Tests  25 passed (25)
    exit 0
    == openspec change
    $ openspec validate order-info-display --strict
    Change 'order-info-display' is valid
    exit 0
    == 後端全套
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   160, Skipped:     0, Total:   160, Duration: 103 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   649, Skipped:     0, Total:   649, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 12 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   312, Skipped:     0, Total:   312, Duration: 1 m 12 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1004, Skipped:     0, Total:  1004, Duration: 3 m 31 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
  - 審查後補強（對抗式審查指出單價誤顯示成小計時測試仍通過）：BW-MYORDER-INFO-004 加入數量 2 的項目並逐項斷言單價；只改測試，沒有改正式程式碼。mutation 與補強後全套：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/OrderDetailPage.vue --from formatCurrency(item.unitPrice) --to formatCurrency(item.unitPrice * item.quantity) -- docker compose exec -T web npx vitest run src/pages/buyer/OrderDetailPage.test.ts
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPending_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenPaid_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenCancelled_ShowsFieldsInOrderAndUnitPrice
    FAIL  src/pages/buyer/OrderDetailPage.test.ts > OrderDetailPage 訂單明細 > 既有顯示行為 > [BW-MYORDER-INFO-004] orderInfo_WhenExpired_ShowsFieldsInOrderAndUnitPrice
    AssertionError: expected [ '單價：NT$1,200', '單價：NT$1,500' ] to deeply equal [ '單價：NT$1,200', '單價：NT$750' ]
    - Expected
    + Received
    -   "單價：NT$750",
    +   "單價：NT$1,500",
    Test Files  1 failed (1)
    Tests  4 failed | 62 passed (66)
    結果：測試如預期失敗
    exit 0
    $ docker compose exec -T web npx vitest run
    Test Files  62 passed (62)
    Tests  1128 passed (1128)
    exit 0
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0
    $ docker compose exec -T web npm run lint
    exit 0
    ```
- [x] 3.2 真實瀏覽器驗證：TDD N/A（操作驗證）。對 compose 的 `web` 開發伺服器執行（正式 nginx 設有 `frame-ancestors 'none'`，不可為了驗證放寬）。以頁內 375×667 iframe 開啟兩頁，將活動名稱文字換成 40 字，列表須含一筆 Pending 訂單。量測腳本的通過條件：①頁面 `scrollWidth <= clientWidth`；②列表 Pending 卡片的活動名稱、狀態、活動時間、張數、金額、下單時間、保留時間、倒數、連結共 9 個元素，明細（同樣用 Pending 訂單）頂端 6 個欄位、票種、座位、數量、單價與兩個操作按鈕，各命中恰好 1 個（項目依筆數），數量不符即失敗；③每個元素寬高大於 0、可見，左右邊界在視窗內；④元素與其到頁面根的祖先，凡 `overflow` 不是 `visible` 者 `scrollWidth <= clientWidth` 且 `scrollHeight <= clientHeight`；⑤列表連結高度至少 40px；⑥點擊卡片的連結以外區域不會換頁。對照組三個都必須失敗：加寬內容、移除一個元素、把名稱設為固定寬度加 `overflow: hidden`；桌面寬度核對金額、時間與 DB 一致，由「前往付款」進入明細。
  - 結果：量測腳本為本 change 的 `verification/measure-mobile-layout.js`（2026-12-24，在開發伺服器以 buytest 執行；測試訂單直接建在開發 DB，驗證後改為已取消）。輸出原文：

    ```text
    列表
      正常 PASS
      名稱字數 40、高度 108
      連結高度 40
      點連結以外 /orders→/orders
      對照①加寬 FAIL 頁面橫向捲動 718>360；活動名稱 超出視窗 33~633；狀態 超出視窗 645~701；張數 超出視窗 447~476.28125
      對照③裁切 FAIL 活動名稱 橫向裁切；活動名稱 垂直裁切
      復原後 PASS
      對照②移除 FAIL 倒數 數量 0≠1
    明細
      正常 PASS
      名稱字數 40、高度 72
      對照①加寬 FAIL 頁面橫向捲動 692>360；活動 超出視窗 92~692；訂單編號 超出視窗 92~416.984375
      對照③裁切 FAIL 活動 橫向裁切；活動 垂直裁切
      復原後 PASS
      對照②移除 FAIL 取消訂單 數量 0≠1
    ```
    桌面寬度以頁面文字核對 DB：DB 下單時間 `2026-12-24 09:28:09`、保留 `12:28:09`（台北時間）、項目 1500×1＋2000×2；列表顯示「3 張」「NT$5,500」「2026/12/24（週四） 09:28」「保留至 2026/12/24（週四） 12:28」，按「前往付款」不重新載入即進入明細，明細顯示同樣金額與時間、單價「NT$1,500」「NT$2,000」。
- [x] 3.3 hardener 最終檢查。TDD：N/A（檢查清單；發現缺漏時另補 RED）。
  - 結果：已對照 `.claude/skills/hardener/SKILL.md` 檢查兩個查詢 Handler，沒有需要補的分支：分頁參數驗證、訂單不存在、非本人、活動不存在（拋例外轉 500）與 `CancellationToken` 傳遞皆為既有行為且測試仍通過；唯讀查詢，沒有狀態轉換、並發寫入或 best-effort 副作用；沒有新增日誌或個資。未修改程式碼。
