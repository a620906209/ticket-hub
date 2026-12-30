import type { Page, Route } from '@playwright/test'
import type { EventSeat, EventSummary, QueueStatus, TicketType } from '../src/types/apiResponses.ts'
import { expect, test } from './fixtures.ts'

const EVENT_ID = '00000000-0000-0000-0000-000000000031'
const EVENT_API = `**/api/events/${EVENT_ID}`
const STATUS_API = `${EVENT_API}/queue/entries/me`
const UNKNOWN_ORDER = '未收到下單結果，訂單可能已成立'
const ADMISSION_MS = 60_000
// 到期後 2 秒才查詢，見 useQueueAdmission
const EXPIRY_QUERY_MS = ADMISSION_MS + 3_000

const event: EventSummary = {
  id: EVENT_ID,
  title: '熱門活動',
  startAtUtc: '2099-03-01T11:00:00Z',
  venueId: EVENT_ID,
  seatMapId: EVENT_ID,
  description: null,
  posterUrl: null,
  maxTicketsPerOrder: null,
  isQueueModeEnabled: true,
  isRealNameRequired: false,
  salesStartAtUtc: null,
  salesEndAtUtc: null,
  venueName: '測試場館',
  minTicketPrice: 1000,
  maxTicketPrice: 1000,
}
const seats: EventSeat[] = ['1', '2'].map((seatNumber) => ({
  eventSeatId: `00000000-0000-0000-0000-00000000004${seatNumber}`,
  zoneCode: 'A',
  seatNumber,
  status: 'Available',
  rowLabel: null,
}))
const ticketTypes: TicketType[] = [{ id: EVENT_ID, zoneCode: 'A', price: 1000, requiresSeat: true, availableQuantity: null }]

const toStatus = (status: string, admissionExpiresAtUtc: string | null = null): QueueStatus => ({
  status,
  waitingCount: status === 'Waiting' ? 3 : null,
  queueModeEnabled: true,
  admissionExpiresAtUtc,
})

const loadingMask = (page: Page) => page.locator('.event-detail-page > .el-loading-mask')
const topMessage = (page: Page) => page.locator('.page-error')

function holdRoute() {
  let handler!: (route: Route) => void
  const route = new Promise<Route>((resolve) => {
    handler = resolve
  })
  return { route, handler }
}

/** 已選座位、停在確認步驟，且入場到期的查詢已送出但尚未回應。 */
async function openConfirmStepWithExpiryQueryHeld(page: Page) {
  await page.clock.install()
  await page.route(EVENT_API, (route) => route.fulfill({ json: event }))
  await page.route(`${EVENT_API}/seats`, (route) => route.fulfill({ json: seats }))
  await page.route(`${EVENT_API}/ticket-types`, (route) => route.fulfill({ json: ticketTypes }))
  await page.route('**/api/captcha', (route) => route.fulfill({ json: { token: 'captcha-token', imageBase64: '' } }))
  await page.route('**/api/orders', (route) => route.abort())
  const admitted = toStatus('Admitted', new Date(Date.now() + ADMISSION_MS).toISOString())
  await page.route(STATUS_API, (route) => route.fulfill({ json: admitted }))

  await page.goto(`/events/${EVENT_ID}`)
  await page.getByRole('button', { name: 'A 區 1 號，可選' }).click()
  await page.getByRole('button', { name: '下一步' }).click()
  await page.getByText('我已閱讀並同意注意事項').click()
  return {
    holdExpiryQuery: async () => {
      const expiryQuery = holdRoute()
      await page.route(STATUS_API, expiryQuery.handler)
      await page.clock.fastForward(EXPIRY_QUERY_MS)
      return expiryQuery.route
    },
  }
}

async function holdSeats(page: Page) {
  const reload = holdRoute()
  await page.route(`${EVENT_API}/seats`, reload.handler)
  return reload.route
}

async function showJoinScreen(page: Page, expiryQuery: Route): Promise<void> {
  // 重新查詢完成後還會再查一次排隊狀態
  await page.route(STATUS_API, (route) => route.fulfill({ json: toStatus('Expired') }))
  await expiryQuery.fulfill({ json: toStatus('Expired') })
  await expect(page.getByRole('button', { name: '加入排隊' })).toBeEnabled()
  await expect(topMessage(page)).toContainText(UNKNOWN_ORDER)
  await expect(loadingMask(page), '重新查詢期間持續顯示載入中').toBeVisible()
}

const reloads: Record<string, (page: Page) => Promise<Route>> = {
  首次重新查詢: async (page) => {
    const { holdExpiryQuery } = await openConfirmStepWithExpiryQueryHeld(page)
    const expiryQuery = await holdExpiryQuery()
    const reload = holdSeats(page)
    await page.getByRole('button', { name: '確認訂單' }).click()
    const heldSeats = await reload
    await showJoinScreen(page, expiryQuery)
    return heldSeats
  },
  重試: async (page) => {
    const { holdExpiryQuery } = await openConfirmStepWithExpiryQueryHeld(page)
    await page.route(`${EVENT_API}/seats`, (route) => route.fulfill({ status: 500, json: {} }))
    await page.getByRole('button', { name: '確認訂單' }).click()
    await expect(page.getByRole('button', { name: '重試' })).toBeEnabled()
    const expiryQuery = await holdExpiryQuery()
    const reload = holdSeats(page)
    await page.getByRole('button', { name: '重試' }).click()
    const heldSeats = await reload
    await showJoinScreen(page, expiryQuery)
    return heldSeats
  },
}

for (const [label, startReload] of Object.entries(reloads)) {
  test(`[BW-ORDER-UNKNOWN-025] ${label}尚未完成時，可用滑鼠填驗證碼並加入排隊`, async ({ page, signInAsAdmin }) => {
    await signInAsAdmin()
    await startReload(page)
    const joinBodies: unknown[] = []
    await page.route(`${EVENT_API}/queue/entries`, (route) => {
      joinBodies.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, json: { id: EVENT_ID } })
    })
    await page.route(STATUS_API, (route) => route.fulfill({ json: toStatus('Waiting') }))

    // click 會確認最上層元素就是目標，被遮罩蓋住時會失敗；fill 不檢查，所以先點再填
    await page.getByRole('button', { name: '看不清楚？換一張' }).click()
    const answer = page.getByLabel('驗證碼輸入')
    await answer.click()
    await answer.fill('abcd')
    await page.getByRole('button', { name: '加入排隊' }).click()

    await expect(page.getByRole('button', { name: '加入排隊' })).toBeHidden()
    await expect(topMessage(page)).toHaveCount(0)
    expect(joinBodies).toEqual([{ captchaToken: 'captcha-token', captchaAnswer: 'abcd' }])
    await expect(loadingMask(page)).toBeVisible()
  })

  test(`[BW-ORDER-UNKNOWN-026] ${label}尚未完成時，可用滑鼠關閉頂端訊息`, async ({ page, signInAsAdmin }) => {
    await signInAsAdmin()
    const heldSeats = await startReload(page)

    await topMessage(page).locator('.el-alert__close-btn').click()

    await expect(topMessage(page)).toHaveCount(0)
    await expect(loadingMask(page)).toBeVisible()
    await heldSeats.fulfill({ json: seats })
    await expect(loadingMask(page)).toBeHidden()
    await expect(topMessage(page)).toHaveCount(0)
  })
}

test('重新查詢尚未完成時，選位畫面仍被載入遮罩擋住', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  await openConfirmStepWithExpiryQueryHeld(page)
  const reload = holdSeats(page)
  await page.getByRole('button', { name: '確認訂單' }).click()
  await reload
  await expect(loadingMask(page)).toBeVisible()

  for (const name of ['A 區 2 號，可選', '下一步']) {
    const button = page.getByRole('button', { name })
    await button.scrollIntoViewIfNeeded()
    const topElementClass = await button.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return document.elementFromPoint(x + width / 2, y + height / 2)?.className
    })
    expect(topElementClass, name).toMatch(/el-loading-(mask|spinner)/)
  }
})
