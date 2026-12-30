import { expect, test } from '@playwright/test'
import { readOrder, readOrdersOfBuyer } from './support/database.ts'
import { createOrderOperations, expectMyOrdersMatchDatabase } from './support/orderOperations.ts'
import { runWhileApiPaused } from './support/pausedRun.ts'
import { assertServerClockInSync } from './support/serverClock.ts'
import { readSiteUrls } from './support/siteUrls.ts'

// web 用未改動的正式 nginx 設定，60 秒回 504
const { webUrl } = readSiteUrls()

test.beforeEach(assertServerClockInSync)

test('RBT-GATEWAY-001／002／003 下單、付款、取消收到 504', async ({ browser }) => {
  const { place, pay, cancel, buyerIds, payer } = await createOrderOperations(browser, webUrl)

  await runWhileApiPaused(
    [
      { ...place, messageWindow: [55_000, 75_000], loadFailureWindow: [55_000, 100_000] },
      { ...pay, messageWindow: [55_000, 100_000] },
      { ...cancel, messageWindow: [55_000, 100_000] },
    ],
    { response: 504, processingAt: 45_000 },
  )

  const orders = (await Promise.all(buyerIds.map(readOrdersOfBuyer))).flat()
  console.log(`恢復後的訂單：${orders.map((order) => `${order.status}／出票 ${order.ticketCount}`).join('、')}`)
  expect(orders.length, '比對到的訂單筆數').toBeGreaterThan(0)

  // 閘道放棄連線後，後端可能沒有處理付款；沒有任何已付款訂單時出票數比對是空的，因此依訊息指示確認後再付款一次
  if ((await readOrder(payer.orderId)).status === 'Pending') {
    await pay.prepare()
    await pay.submit()
    await expect(pay.page.getByText('付款成功，票券已出票')).toBeVisible()
  }
  const [paidOrder] = await expectMyOrdersMatchDatabase(pay.page, payer.buyerId)
  expect(paidOrder, '已付款訂單的出票數').toMatchObject({ status: 'Paid', itemQuantity: 2, ticketCount: 2 })
})
