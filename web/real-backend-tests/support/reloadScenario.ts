import { setTimeout as sleep } from 'node:timers/promises'
import { expect, type Browser, type Page } from '@playwright/test'
import type { EventSeat, QueueStatus } from '../../src/types/apiResponses.ts'
import { callApi, createAccount, createEvent, createOrganizer, placeOrder, solveCaptcha, type Account, type Organizer, type SeededEvent } from './apiClient.ts'
import { openPage } from './operation.ts'
import { abortFirstRequest, observeRequest, type RequestMatcher } from './pageObservers.ts'
import { holdRequest, holdResponse, type HeldRequest } from './requestControl.ts'
import { readSiteUrls } from './siteUrls.ts'

export const UNKNOWN_ORDER = '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
export const UNKNOWN_ORDER_WITH_REMOVAL = `${UNKNOWN_ORDER}部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。`
export const REMOVED_SEAT = 'A 區 1 號已無法購買，已從選擇中移除，請重新選擇'
export const LOAD_FAILURE = '載入活動資訊失敗'
export const JOIN_PROMPT = '這個活動目前為熱門搶購模式，請先加入排隊'

// 到期查詢約在入場 40 秒期限後 2 秒送出
const EXPIRY_QUERY_TIMEOUT = 60_000
/** 調慢瀏覽器時鐘時，入場倒數與到期查詢跟著晚 60 秒 */
const CLOCK_DELAY = 60_000
// 停售時間距建立活動約 80 秒，即入場後約 75 秒：讓另一買家來得及在停售前買走座位
const SALES_END_AFTER = 80_000

export const orderRequest: RequestMatcher = { method: 'POST', pathname: /^\/api\/orders$/ }
export const seatsRequest = ({ id }: SeededEvent): RequestMatcher => ({ method: 'GET', pathname: new RegExp(`^/api/events/${id}/seats$`) })
export const joinRequest = ({ id }: SeededEvent): RequestMatcher => ({ method: 'POST', pathname: new RegExp(`^/api/events/${id}/queue/entries$`) })
export const queueStatusRequest = ({ id }: SeededEvent): RequestMatcher => ({
  method: 'GET',
  pathname: new RegExp(`^/api/events/${id}/queue/entries/me$`),
})

export function readQueueStatus({ accessToken }: Account, { id }: SeededEvent): Promise<QueueStatus> {
  return callApi<QueueStatus>(`/api/events/${id}/queue/entries/me`, { accessToken })
}

export async function joinQueueByApi({ accessToken }: Account, { id }: SeededEvent): Promise<void> {
  await callApi(`/api/events/${id}/queue/entries`, { method: 'POST', accessToken, body: await solveCaptcha() })
}

export async function waitUntilAdmitted(account: Account, event: SeededEvent): Promise<void> {
  const deadline = performance.now() + 20_000
  while ((await readQueueStatus(account, event)).status !== 'Admitted') {
    if (performance.now() > deadline) throw new Error('時序問題：20 秒內沒有入場')
    await sleep(500)
  }
}

export async function createAdmittedAccount(event: SeededEvent): Promise<Account> {
  const account = await createAccount()
  await joinQueueByApi(account, event)
  await waitUntilAdmitted(account, event)
  return account
}

export async function readServerTime(): Promise<number> {
  const response = await fetch(`${readSiteUrls().webUrl}/api/events`)
  return Date.parse(response.headers.get('date') ?? '')
}

export interface ReloadScenario {
  page: Page
  organizer: Organizer
  event: SeededEvent
  buyer: Account
  seat: EventSeat
  salesEndAt?: number
}

export async function enterConfirmStep(page: Page): Promise<void> {
  await page.getByRole('button', { name: '下一步' }).click()
  // 重新載入後勾選可能還在，再點一次會取消
  if (!(await page.getByRole('checkbox', { name: '我已閱讀並同意注意事項' }).isChecked())) {
    await page.getByText('我已閱讀並同意注意事項').click()
  }
  await expect(page.getByRole('button', { name: '確認訂單' })).toBeEnabled()
}

export async function selectSeat(page: Page, seatNumber: string): Promise<void> {
  await page.getByRole('button', { name: `A 區 ${seatNumber} 號，可選` }).click()
}

/** 買家已入場、選好 A 區 1 號並停在確認步驟。 */
export async function openConfirmStep(browser: Browser, baseURL: string, { isSalesEndingSoon = false } = {}): Promise<ReloadScenario> {
  const organizer = await createOrganizer()
  const salesEndAt = isSalesEndingSoon ? (await readServerTime()) + SALES_END_AFTER : undefined
  const event = await createEvent(organizer, {
    isQueueModeEnabled: true,
    salesEndAtUtc: salesEndAt === undefined ? undefined : new Date(salesEndAt).toISOString(),
  })
  const buyer = await createAdmittedAccount(event)
  const page = await openPage(browser, baseURL, buyer)
  if (isSalesEndingSoon) await page.clock.install({ time: Date.now() - CLOCK_DELAY })
  await page.goto(`/events/${event.id}`)
  await selectSeat(page, '1')
  await enterConfirmStep(page)
  return { page, organizer, event, buyer, seat: event.seats.find((seat) => seat.seatNumber === '1')!, salesEndAt }
}

/** 由另一個真正入場（仍在排隊模式時）的買家把所選座位買走。 */
export async function buySeatAsAnotherBuyer({ event, seat }: ReloadScenario, { isQueueModeEnabled = true } = {}): Promise<void> {
  const rival = isQueueModeEnabled ? await createAdmittedAccount(event) : await createAccount()
  await placeOrder(rival, event, [seat])
  const seats = await callApi<EventSeat[]>(`/api/events/${event.id}/seats`)
  expect(seats.find(({ eventSeatId }) => eventSeatId === seat.eventSeatId)?.status, '座位已被買走').not.toBe('Available')
}

/** 放行到期查詢：改為加入排隊畫面，結果不明的訊息移到頂端。 */
async function expireAdmission(page: Page, expiryQuery: HeldRequest): Promise<void> {
  expect(await expiryQuery.release(), '到期查詢的結果').toMatchObject({ status: 'Expired' })
  await expect(page.getByText(JOIN_PROMPT)).toBeVisible()
  await expectShownMessages(page, { top: UNKNOWN_ORDER })
}

/** 首次重新查詢：到期後下單，回應遺失；回傳扣住中的座位請求。 */
export async function moveMessageToTopDuringFirstReload({ page, event, salesEndAt }: ReloadScenario): Promise<HeldRequest> {
  const expiryQuery = await holdRequest(page, queueStatusRequest(event))
  await expiryQuery.waitUntilHeld(EXPIRY_QUERY_TIMEOUT + (salesEndAt === undefined ? 0 : CLOCK_DELAY))
  const seats = await holdRequest(page, seatsRequest(event))
  const order = await holdResponse(page, orderRequest)
  await page.getByRole('button', { name: '確認訂單' }).click()
  // 後端照常處理（資格已到期或已停售，不會建立訂單），但回應不交給頁面
  const { body } = await order.waitForBackend()
  expect(JSON.parse(body), '下單的後端回應').toMatchObject({ title: salesEndAt === undefined ? 'QueueAdmissionRequired' : 'SalesClosed' })
  await order.drop()
  await seats.waitUntilHeld()
  await expectShownMessages(page, { checkout: UNKNOWN_ORDER })
  await expireAdmission(page, expiryQuery)
  return seats
}

/** 「重試」的重新查詢：請求沒送達、第一次重新載入失敗，到期後按重試；回傳扣住中的座位請求。 */
export async function moveMessageToTopDuringRetry({ page, event }: ReloadScenario): Promise<HeldRequest> {
  const statusQueries = observeRequest(page, queueStatusRequest(event))
  await abortFirstRequest(page, orderRequest)
  await abortFirstRequest(page, seatsRequest(event))
  await page.getByRole('button', { name: '確認訂單' }).click()
  await expectShownMessages(page, { top: LOAD_FAILURE, checkout: UNKNOWN_ORDER })
  expect(statusQueries.sentCount, '時序問題：重新載入失敗前，到期查詢已經送出').toBe(0)

  const expiryQuery = await holdRequest(page, queueStatusRequest(event))
  await expiryQuery.waitUntilHeld(EXPIRY_QUERY_TIMEOUT)
  const seats = await holdRequest(page, seatsRequest(event))
  await page.getByRole('button', { name: '重試' }).click()
  await seats.waitUntilHeld()
  await expireAdmission(page, expiryQuery)
  return seats
}

/** 遮罩蓋住整頁時滑鼠點不到，用鍵盤操作（design.md 決策 7）。 */
export async function submitJoinByKeyboard(page: Page): Promise<void> {
  await page.getByLabel('驗證碼輸入').focus()
  await page.keyboard.type('any')
  const button = page.getByRole('button', { name: '加入排隊' })
  await expect(button).toBeEnabled()
  await button.focus()
  await page.keyboard.press('Enter')
}

export async function joinByKeyboard(page: Page, event: SeededEvent): Promise<void> {
  const { method, pathname } = joinRequest(event)
  const response = page.waitForResponse((candidate) => candidate.request().method() === method && pathname.test(new URL(candidate.url()).pathname))
  await submitJoinByKeyboard(page)
  expect((await response).status(), '加入排隊的回應').toBe(201)
}

/** 加入成功且入場：回到有結帳列的畫面。 */
export async function joinAndReturnToSeatSelection(page: Page, event: SeededEvent): Promise<void> {
  await joinByKeyboard(page, event)
  // 剛加入時可能仍在排隊中，入場由後端排程放行
  await expect(page.getByRole('button', { name: '下一步' })).toBeVisible({ timeout: 20_000 })
}

/** 遮罩下的關閉鈕既點不到也無法聚焦，只能直接觸發 click。 */
export async function closeTopMessage(page: Page): Promise<void> {
  await page.locator('.page-error .el-alert__close-btn').dispatchEvent('click')
  await expect(page.locator('.page-error')).toHaveCount(0)
}

export async function expectSettledMessages(page: Page, messages: { top?: string; checkout?: string } = {}): Promise<void> {
  await waitForPageToSettle(page)
  await expectShownMessages(page, messages)
}

/** 否定斷言前使用：載入結束後再等 2 秒，晚到的處理才有機會出現。 */
export async function waitForPageToSettle(page: Page): Promise<void> {
  await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
  await page.waitForTimeout(2_000)
}

export async function leaveToMyOrders(page: Page): Promise<void> {
  await page.getByRole('link', { name: '我的訂單' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '我的訂單' })).toBeVisible()
}

/** 頂端、結帳列與提示訊息的完整內容；沒給的位置必須是空的。 */
export async function expectShownMessages(page: Page, { top, checkout }: { top?: string; checkout?: string } = {}): Promise<void> {
  await expect(page.locator('.page-error .el-alert__title'), '頂端訊息').toHaveText(top ? [top] : [])
  await expect(page.locator('.checkout-bar .action-error .el-alert__title'), '結帳列訊息').toHaveText(checkout ? [checkout] : [])
  await expect(page.locator('.el-message'), '提示訊息').toHaveCount(0)
}

export async function expectOnlyLoadFailure(page: Page): Promise<void> {
  await expectSettledMessages(page, { top: LOAD_FAILURE })
  await expect(page.getByRole('button', { name: '重試' })).toBeVisible()
}

/** 下一筆請求在送達後端前中斷：座位仍可買，訊息只能來自這一筆的結果不明。 */
export async function placeNextOrderWithUnknownResult(page: Page): Promise<void> {
  await enterConfirmStep(page)
  await abortFirstRequest(page, orderRequest)
  await page.getByRole('button', { name: '確認訂單' }).click()
}
