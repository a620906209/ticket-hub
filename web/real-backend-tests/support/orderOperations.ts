import { expect, type Browser, type Page } from '@playwright/test'
import { createAccount, createEvent, createOrganizer, placeOrder, type Account, type SeededEvent } from './apiClient.ts'
import { readOrder, readOrdersOfBuyer, waitUntilStable, type StoredOrder } from './database.ts'
import { expectLoading, openPage, type Operation } from './operation.ts'

export const PAYMENT_UNKNOWN_MESSAGE = '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。'
const PLACE_ORDER_UNKNOWN_MESSAGE = '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
const CANCEL_UNKNOWN_MESSAGE = '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。'
export const PLACE_ORDER_LOAD_FAILURE_TEXT = '載入活動資訊失敗（等候伺服器回應逾時）'
const STATUS_LABELS = { Pending: '待付款', Paid: '已付款', Cancelled: '已取消' } as const

/** 付款與出票數的情境用 2 張，多出一張票時才看得出與購買張數不同。 */
const SEATS_PER_ORDER = 2

/** 出票數以 Tickets 的實際列數為準；「我的訂單」的張數來自品項數量，重複出票時看不出來。 */
function expectTicketCountMatchesStatus(order: StoredOrder): void {
  expect(order.ticketCount, `${order.status} 訂單在 Tickets 的實際列數`).toBe(order.status === 'Paid' ? order.itemQuantity : 0)
}

/** 重新開啟「我的訂單」，比對筆數、狀態、張數與實際出票數；回傳比對到的訂單。 */
export async function expectMyOrdersMatchDatabase(page: Page, buyerId: string): Promise<StoredOrder[]> {
  const storedOrders = await waitUntilStable(() => readOrdersOfBuyer(buyerId))
  await page.goto('/orders')
  const cards = page.locator('.order-card')
  // 先確認載入結束，否則「0 筆」可能只是還沒載入
  await expect(cards.first().or(page.getByText('目前沒有訂單'))).toBeVisible()

  expect(storedOrders.length, '資料庫訂單筆數').toBeLessThanOrEqual(1)
  await expect(cards, '「我的訂單」筆數').toHaveCount(storedOrders.length)
  for (const [index, order] of storedOrders.entries()) {
    const card = cards.nth(index)
    await expect(card.locator('.order-card-header'), '「我的訂單」的狀態').toContainText(STATUS_LABELS[order.status])
    await expect(card.locator('.order-card-info'), '「我的訂單」的張數').toContainText(`${order.itemQuantity} 張`)
    expectTicketCountMatchesStatus(order)
  }
  return storedOrders
}

export async function expectOrderDetailMatchesDatabase(page: Page, orderId: string): Promise<void> {
  const order = await waitUntilStable(() => readOrder(orderId))
  await page.goto(`/orders/${orderId}`)
  await expect(page.locator('.order-info'), '訂單詳情的狀態').toContainText(STATUS_LABELS[order.status])
}

export interface OrderScenario {
  buyer: Account
  page: Page
}

export async function openBuyer(browser: Browser, baseURL: string): Promise<OrderScenario> {
  const buyer = await createAccount()
  return { buyer, page: await openPage(browser, baseURL, buyer) }
}

export async function createPendingOrder(buyer: Account, event: SeededEvent, seatOffset: number): Promise<string> {
  return placeOrder(buyer, event, event.seats.slice(seatOffset, seatOffset + SEATS_PER_ORDER))
}

export async function createOrderEvent(): Promise<SeededEvent> {
  return createEvent(await createOrganizer(), { seatCount: 3 * SEATS_PER_ORDER })
}

function placeOrderOperation({ buyer, page }: OrderScenario, event: SeededEvent): Operation {
  const confirmButton = page.locator('.confirm-step button.el-button--primary')
  return {
    name: '下單',
    page,
    request: { method: 'POST', pathname: /^\/api\/orders$/ },
    message: PLACE_ORDER_UNKNOWN_MESSAGE,
    forbiddenTexts: ['下單失敗'],
    loadFailureText: PLACE_ORDER_LOAD_FAILURE_TEXT,
    async prepare() {
      await page.goto(`/events/${event.id}`)
      for (const seat of event.seats.slice(0, SEATS_PER_ORDER)) await page.locator(`.seat-btn[data-seat-id="${seat.eventSeatId}"]`).click()
      await page.locator('.next-step-button').click()
      await page.getByText('我已閱讀並同意注意事項').click()
      await expect(confirmButton).toBeEnabled()
    },
    submit: () => confirmButton.click(),
    expectProcessing: expectLoading(confirmButton),
    async expectScreenAfterUnknownResult() {
      await expect(page.getByRole('heading', { name: '確認訂單內容' }), '已回到選位步驟').toBeHidden()
      await expect(page.locator('.next-step-button'), '已回到選位步驟').toBeVisible()
      await expect(page.getByText(PLACE_ORDER_UNKNOWN_MESSAGE), '載入結束後訊息仍在').toBeVisible()
      await expect(page.locator('.page-error'), '上方為載入失敗').toContainText(PLACE_ORDER_LOAD_FAILURE_TEXT)
      await expect(page.locator('.load-retry'), '「重試」可按').toBeEnabled()
    },
    async verifyScreenMatchesBackend() {
      await expectMyOrdersMatchDatabase(page, buyer.id)
    },
  }
}

export function payOperation({ buyer, page }: OrderScenario, orderId: string): Operation {
  const button = page.getByRole('button', { name: '確認付款' })
  return {
    name: '付款',
    page,
    request: { method: 'POST', pathname: new RegExp(`^/api/orders/${orderId}/confirm$`) },
    message: PAYMENT_UNKNOWN_MESSAGE,
    forbiddenTexts: ['付款成功，票券已出票', '確認付款失敗'],
    async prepare() {
      await page.goto(`/orders/${orderId}`)
      await expect(button).toBeEnabled()
    },
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectOrderDetailMatchesDatabase(page, orderId)
      await expectMyOrdersMatchDatabase(page, buyer.id)
    },
  }
}

function cancelOperation({ buyer, page }: OrderScenario, orderId: string): Operation {
  const button = page.locator('.order-actions').getByRole('button', { name: '取消訂單' })
  const confirmButton = page.getByRole('dialog', { name: '取消訂單？' }).getByRole('button', { name: '取消訂單' })
  return {
    name: '取消',
    page,
    request: { method: 'POST', pathname: new RegExp(`^/api/orders/${orderId}/cancel$`) },
    message: CANCEL_UNKNOWN_MESSAGE,
    forbiddenTexts: ['訂單已取消', '取消訂單失敗'],
    async prepare() {
      await page.goto(`/orders/${orderId}`)
      await button.click()
      await expect(confirmButton).toBeEnabled()
    },
    submit: () => confirmButton.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectOrderDetailMatchesDatabase(page, orderId)
      await expectMyOrdersMatchDatabase(page, buyer.id)
    },
  }
}

/** 下單、付款、取消各用一個買家，同一個活動的不同座位。 */
export async function createOrderOperations(browser: Browser, baseURL: string) {
  const event = await createOrderEvent()
  const [placer, payer, canceller] = await Promise.all([1, 2, 3].map(() => openBuyer(browser, baseURL)))
  const payOrderId = await createPendingOrder(payer.buyer, event, SEATS_PER_ORDER)
  const cancelOrderId = await createPendingOrder(canceller.buyer, event, 2 * SEATS_PER_ORDER)
  return {
    place: placeOrderOperation(placer, event),
    pay: payOperation(payer, payOrderId),
    cancel: cancelOperation(canceller, cancelOrderId),
    buyerIds: [placer.buyer.id, payer.buyer.id, canceller.buyer.id],
    payer: { buyerId: payer.buyer.id, orderId: payOrderId },
  }
}
