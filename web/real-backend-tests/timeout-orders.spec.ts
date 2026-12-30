import { expect, test } from '@playwright/test'
import { readOrder, waitUntilStable } from './support/database.ts'
import {
  createOrderEvent,
  createOrderOperations,
  createPendingOrder,
  expectMyOrdersMatchDatabase,
  openBuyer,
  PAYMENT_UNKNOWN_MESSAGE,
  payOperation,
} from './support/orderOperations.ts'
import { runWhileApiPaused } from './support/pausedRun.ts'
import { assertServerClockInSync } from './support/serverClock.ts'
import { readSiteUrls } from './support/siteUrls.ts'

// web-direct 的代理等待時間長於前端逾時，瀏覽器端先逾時
const { webDirectUrl } = readSiteUrls()

test.beforeEach(assertServerClockInSync)

test('RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應', async ({ browser }) => {
  const { place, pay, cancel } = await createOrderOperations(browser, webDirectUrl)

  await runWhileApiPaused(
    [
      { ...place, messageWindow: [88_000, 100_000] },
      { ...pay, messageWindow: [115_000, 135_000] },
      { ...cancel, messageWindow: [115_000, 135_000] },
    ],
    { response: 'none', processingAt: 80_000 },
  )
})

test('RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票', async ({ browser }) => {
  const { buyer, page } = await openBuyer(browser, webDirectUrl)
  const orderId = await createPendingOrder(buyer, await createOrderEvent(), 0)
  const { prepare, submit } = payOperation({ buyer, page }, orderId)
  const confirmUrl = `**/api/orders/${orderId}/confirm`
  await page.route(confirmUrl, (route) => route.abort())

  await prepare()
  await submit()
  await expect(page.getByText(PAYMENT_UNKNOWN_MESSAGE)).toBeVisible()
  expect(await waitUntilStable(() => readOrder(orderId)), '中斷後的訂單').toMatchObject({ status: 'Pending', ticketCount: 0 })

  await page.unroute(confirmUrl)
  await prepare()
  await submit()
  await expect(page.getByText('付款成功，票券已出票')).toBeVisible()
  const [order] = await expectMyOrdersMatchDatabase(page, buyer.id)
  expect(order).toMatchObject({ status: 'Paid', itemQuantity: 2, ticketCount: 2 })
})

test('RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款', async ({ browser }) => {
  const { buyer, page } = await openBuyer(browser, webDirectUrl)
  const orderId = await createPendingOrder(buyer, await createOrderEvent(), 0)
  const { prepare, submit } = payOperation({ buyer, page }, orderId)
  const orderUrl = `**/api/orders/${orderId}`
  await prepare()

  let backendStatus: number | undefined
  await page.route(`${orderUrl}/confirm`, async (route) => {
    // 後端已處理完成，但瀏覽器收不到回應
    backendStatus = (await route.fetch()).status()
    await route.abort()
  })
  await page.route(orderUrl, (route) => route.abort())
  await submit()
  await expect(page.getByText(PAYMENT_UNKNOWN_MESSAGE)).toBeVisible()
  expect(backendStatus, '後端對付款請求的回應').toBe(204)

  await page.unroute(orderUrl)
  await page.goto(`/orders/${orderId}`)
  await expect(page.locator('.order-info')).toContainText('已付款')
  await expect(page.getByRole('button', { name: '確認付款' })).toHaveCount(0)
  const [order] = await expectMyOrdersMatchDatabase(page, buyer.id)
  expect(order).toMatchObject({ status: 'Paid', itemQuantity: 2, ticketCount: 2 })
})
