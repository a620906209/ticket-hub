import { randomBytes } from 'node:crypto'
import { expect, type Browser, type Page } from '@playwright/test'
import type { AdminEventSummary, MyOrderDetail, PagedResult, TicketType, VenueDetail, VenueSummary } from '../../src/types/apiResponses.ts'
import { callApi, createAccount, createEvent, createOrganizer, placeOrder, type Organizer } from './apiClient.ts'
import { readTicketStatus, waitUntilStable } from './database.ts'
import { expectLoading, openPage, type RetryableOperation } from './operation.ts'
import { startRecording, readRecordedTimes, waitForRecordedText } from './pageObservers.ts'

const SEAT_COUNT = 3

/** 每個操作用自己的主辦方，彼此的資料與暫停期間的結果互不影響。 */
async function openOrganizerPage(browser: Browser, baseURL: string): Promise<{ organizer: Organizer; page: Page }> {
  const organizer = await createOrganizer()
  return { organizer, page: await openPage(browser, baseURL, organizer.owner, organizer.id) }
}

function uniqueName(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString('hex')}`
}

async function createVenueByApi({ accessToken }: Organizer): Promise<{ id: string; name: string }> {
  const name = uniqueName('實測場館')
  const { id } = await callApi<{ id: string }>('/api/admin/venues', { method: 'POST', accessToken, body: { name } })
  return { id, name }
}

async function createSeatMapByApi({ accessToken }: Organizer, venueId: string): Promise<string> {
  const seats = Array.from({ length: SEAT_COUNT }, (_, index) => ({ zoneCode: 'A', seatNumber: String(index + 1) }))
  const { id } = await callApi<{ id: string }>(`/api/admin/venues/${venueId}/seat-maps`, { method: 'POST', accessToken, body: { seats } })
  return id
}

async function readEvents({ accessToken }: Organizer): Promise<AdminEventSummary[]> {
  return (await callApi<PagedResult<AdminEventSummary>>('/api/admin/events?page=1', { accessToken })).items
}

async function venueOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const { organizer, page } = await openOrganizerPage(browser, baseURL)
  const name = uniqueName('實測新場館')
  const dialog = page.getByRole('dialog', { name: '建立場館' })
  const skipButton = dialog.getByRole('button', { name: '略過座位圖' })
  const successText = '場館建立成功'
  const readCount = async (): Promise<number> =>
    (await callApi<VenueSummary[]>('/api/admin/venues', { accessToken: organizer.accessToken })).filter((venue) => venue.name === name).length

  async function prepare(): Promise<void> {
    await page.goto('/admin/venues')
    await page.getByRole('button', { name: '建立場館' }).click()
    await dialog.getByLabel('場館名稱').fill(name)
    await dialog.getByRole('button', { name: '下一步' }).click()
    await expect(skipButton).toBeEnabled()
  }

  async function expectListShows(count: number): Promise<void> {
    await page.goto('/admin/venues')
    await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
    await expect(page.locator('.venue-table .el-table__row').filter({ hasText: name }), '場館列表筆數').toHaveCount(count)
  }

  return {
    name: '建立場館',
    page,
    request: { method: 'POST', pathname: /^\/api\/admin\/venues$/ },
    message: '未收到建立結果，場館可能已建立，請先關閉對話框並重新整理列表確認，再決定是否重試',
    forbiddenTexts: [successText, '建立場館失敗'],
    prepare,
    submit: () => skipButton.click(),
    expectProcessing: expectLoading(dialog.locator('.actions .el-button--primary:visible')),
    async verifyScreenMatchesBackend() {
      await expectListShows(await waitUntilStable(readCount))
    },
    async verifyNotApplied() {
      expect(await readCount(), '場館筆數').toBe(0)
      await expectListShows(0)
    },
    async retry() {
      await prepare()
      await skipButton.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readCount(), '場館筆數').toBe(1)
      await expectListShows(1)
    },
  }
}

async function seatMapOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const { organizer, page } = await openOrganizerPage(browser, baseURL)
  const venue = await createVenueByApi(organizer)
  const dialog = page.getByRole('dialog', { name: '新增座位圖' })
  const button = dialog.getByRole('button', { name: '建立座位圖' })
  const successText = `座位圖建立成功，共 ${SEAT_COUNT} 個座位`
  const row = page.locator('.venue-table .el-table__row').filter({ hasText: venue.name })
  const readSeatCount = async (): Promise<number> =>
    (await callApi<VenueDetail>(`/api/admin/venues/${venue.id}`, { accessToken: organizer.accessToken })).seatMaps
      .reduce((total, seatMap) => total + seatMap.seatCount, 0)

  async function prepare(): Promise<void> {
    await page.goto('/admin/venues')
    await row.locator('.add-seat-map').click()
    await dialog.getByLabel('分區代碼', { exact: true }).fill('A')
    await dialog.getByLabel('結束號碼').fill(String(SEAT_COUNT))
    await dialog.getByRole('button', { name: '加入' }).click()
    await expect(dialog.locator('.seat-total')).toContainText(`總席數：${SEAT_COUNT}`)
  }

  async function expectListShows(seatCount: number): Promise<void> {
    await page.goto('/admin/venues')
    await expect(row.locator('td').nth(2), '「座位數」欄').toHaveText(String(seatCount))
  }

  return {
    name: '建立座位圖',
    page,
    request: { method: 'POST', pathname: new RegExp(`^/api/admin/venues/${venue.id}/seat-maps$`) },
    message: '未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試',
    forbiddenTexts: [successText, '建立座位圖失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectListShows(await waitUntilStable(readSeatCount))
    },
    async verifyNotApplied() {
      expect(await readSeatCount(), '場館座位數').toBe(0)
    },
    async retry() {
      await prepare()
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readSeatCount(), '場館座位數').toBe(SEAT_COUNT)
      await expectListShows(SEAT_COUNT)
    },
  }
}

async function eventOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const { organizer, page } = await openOrganizerPage(browser, baseURL)
  const venue = await createVenueByApi(organizer)
  await createSeatMapByApi(organizer, venue.id)
  const title = uniqueName('實測新活動')
  const button = page.getByRole('button', { name: '建立', exact: true })
  const successText = '活動建立成功'
  const readCount = async (): Promise<number> => (await readEvents(organizer)).filter((event) => event.title === title).length

  async function selectOption(label: string, optionText: string | RegExp): Promise<void> {
    await page.locator('.el-form-item').filter({ has: page.getByText(label, { exact: true }) }).locator('.el-select').click()
    await page.locator('.el-select-dropdown__item:visible').filter({ hasText: optionText }).click()
    // 下拉清單收合有動畫，不等它消失，下一個欄位會點到上一個清單的選項
    await expect(page.locator('.el-select-dropdown__item:visible')).toHaveCount(0)
  }

  async function prepare(): Promise<void> {
    await page.goto('/admin/events/new')
    await page.getByLabel('活動名稱').fill(title)
    const startAt = page.getByPlaceholder('選擇日期時間')
    await startAt.fill(`${new Date().getFullYear() + 1}-06-01 19:00:00`)
    await startAt.press('Enter')
    // 場館清單不分主辦方，含其他操作建立、還沒有座位圖的場館，必須以名稱指定
    await selectOption('場館', venue.name)
    await selectOption('座位圖', /./)
    await expect(button).toBeEnabled()
  }

  async function expectListShows(count: number): Promise<void> {
    await page.goto('/admin/events')
    await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
    const rows = page.locator('.events-table .el-table__row')
    await expect(rows.first().or(page.getByText('還沒有活動，建立第一個'))).toBeVisible()
    await expect(rows.filter({ hasText: title }), '活動列表筆數').toHaveCount(count)
  }

  return {
    name: '建立活動',
    page,
    request: { method: 'POST', pathname: /^\/api\/admin\/events$/ },
    message: '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。',
    forbiddenTexts: [successText, '建立活動失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectListShows(await waitUntilStable(readCount))
    },
    async verifyNotApplied() {
      expect(await readCount(), '活動筆數').toBe(0)
      await expectListShows(0)
    },
    async retry() {
      await prepare()
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readCount(), '活動筆數').toBe(1)
      await expectListShows(1)
    },
  }
}

async function ticketTypeOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const { organizer, page } = await openOrganizerPage(browser, baseURL)
  const venue = await createVenueByApi(organizer)
  const seatMapId = await createSeatMapByApi(organizer, venue.id)
  const { id: eventId } = await callApi<{ id: string }>('/api/admin/events', {
    method: 'POST',
    accessToken: organizer.accessToken,
    body: { title: uniqueName('實測活動'), startAtUtc: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), venueId: venue.id, seatMapId },
  })
  const price = 1000
  const drawer = page.getByRole('dialog', { name: '建立票種' })
  const button = drawer.getByRole('button', { name: '建立', exact: true })
  const successText = '票種建立成功'
  const readTicketTypes = (): Promise<TicketType[]> => callApi<TicketType[]>(`/api/events/${eventId}/ticket-types`)

  async function prepare(): Promise<void> {
    await page.goto('/admin/events')
    await page.locator('.create-ticket-type').click()
    await drawer.locator('.zone-option').click()
    await drawer.getByRole('spinbutton').fill(String(price))
    await drawer.getByRole('spinbutton').press('Tab')
    await expect(button).toBeEnabled()
  }

  /** 展開活動列，比對票種的筆數、分區與票價。 */
  async function expectListShows(ticketTypes: TicketType[]): Promise<void> {
    await page.goto('/admin/events')
    await page.locator('.events-table .el-table__expand-icon').click()
    const list = page.locator(`.ticket-type-list[data-event-id="${eventId}"]`)
    await expect(list.locator('.el-loading-mask:visible')).toHaveCount(0)
    await expect(list.getByText(ticketTypes.length === 0 ? '尚無票種' : ticketTypes[0].zoneCode, { exact: true })).toBeVisible()
    const rows = list.locator('.el-table__body .el-table__row')
    await expect(rows, '票種筆數').toHaveCount(ticketTypes.length)
    for (const [index, ticketType] of ticketTypes.entries()) {
      await expect(rows.nth(index).locator('td').nth(0), '分區代碼').toHaveText(ticketType.zoneCode)
      await expect(rows.nth(index).locator('td').nth(1), '票價').toHaveText(`NT$ ${ticketType.price}`)
    }
  }

  async function expectCreatedOnce(): Promise<void> {
    const ticketTypes = await readTicketTypes()
    expect(ticketTypes, '票種').toMatchObject([{ zoneCode: 'A', price }])
    await expectListShows(ticketTypes)
  }

  return {
    name: '建立票種',
    page,
    request: { method: 'POST', pathname: new RegExp(`^/api/admin/events/${eventId}/ticket-types$`) },
    message: '未收到建立結果，票種可能已建立，請先查看該活動的票種清單再重試',
    forbiddenTexts: [successText, '建立票種失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectListShows(await waitUntilStable(readTicketTypes))
    },
    async verifyNotApplied() {
      expect(await readTicketTypes(), '票種').toHaveLength(0)
    },
    async retry() {
      await prepare()
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    verifyAppliedOnce: expectCreatedOnce,
  }
}

async function createIssuedTicket(organizer: Organizer): Promise<string> {
  const event = await createEvent(organizer)
  const buyer = await createAccount()
  const orderId = await placeOrder(buyer, event, event.seats.slice(0, 1))
  await callApi(`/api/orders/${orderId}/confirm`, { method: 'POST', accessToken: buyer.accessToken })
  const order = await callApi<MyOrderDetail>(`/api/orders/${orderId}`, { accessToken: buyer.accessToken })
  return order.items[0].tickets[0].id
}

async function redeemOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const { organizer, page } = await openOrganizerPage(browser, baseURL)
  const ticketId = await createIssuedTicket(organizer)
  const input = page.getByPlaceholder('貼上或輸入 Ticket ID')
  const button = page.getByRole('button', { name: '送出核銷' })
  const successText = '核銷成功'
  const redeemedText = '此票券已核銷過'

  async function prepare(): Promise<void> {
    await page.goto('/admin/redeem')
    // 沒有相機時直接是手動輸入表單，有相機時要先切換
    const switchButton = page.getByRole('button', { name: '改用手動輸入' })
    await expect(input.or(switchButton)).toBeVisible()
    if (await switchButton.isVisible()) await switchButton.click()
    await input.fill(ticketId)
    await expect(button).toBeEnabled()
  }

  return {
    name: '核銷',
    page,
    request: { method: 'PATCH', pathname: new RegExp(`^/api/admin/tickets/${ticketId}/redeem$`) },
    message: '未收到核銷結果，這張票可能已核銷。請再核銷一次確認；若顯示已核銷過，可能就是這次核銷。',
    forbiddenTexts: [successText, '系統發生錯誤，請重試'],
    prepare,
    submit: () => button.click(),
    // 送出後手動表單整個換成相機畫面，沒有可看的按鈕；處理中只能確認不能再送出、也沒有結果
    async expectProcessing() {
      await expect(button).toHaveCount(0, { timeout: 1_000 })
      await expect(page.locator('.result-banner')).toHaveCount(0, { timeout: 1_000 })
    },
    async verifyScreenMatchesBackend() {
      const status = await waitUntilStable(() => readTicketStatus(ticketId))
      const [expected, unexpected] = status === 'Redeemed' ? [redeemedText, successText] : [successText, redeemedText]
      await prepare()
      await startRecording(page, [successText, redeemedText])
      await button.click()
      await waitForRecordedText(page, expected, 10_000)
      expect(Object.keys(await readRecordedTimes(page)), `票券狀態 ${status} 時不應出現`).not.toContain(unexpected)
    },
    async verifyNotApplied() {
      expect(await readTicketStatus(ticketId), '票券狀態').toBe('Issued')
    },
    async retry() {
      await page.getByRole('button', { name: '繼續手動輸入' }).click()
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readTicketStatus(ticketId), '票券狀態').toBe('Redeemed')
    },
  }
}

export function createAdminOperations(browser: Browser, baseURL: string): Promise<RetryableOperation[]> {
  return Promise.all([
    venueOperation(browser, baseURL),
    seatMapOperation(browser, baseURL),
    eventOperation(browser, baseURL),
    ticketTypeOperation(browser, baseURL),
    redeemOperation(browser, baseURL),
  ])
}
