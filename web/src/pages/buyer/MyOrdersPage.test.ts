import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'
import MyOrdersPage from './MyOrdersPage.vue'
import pageSource from './MyOrdersPage.vue?raw'
import * as ordersApi from '../../api/orders'
import { ApiError } from '../../api/httpClient'
import type { MyOrderSummary, PagedResult } from '../../types/apiResponses'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'

function pagedResult<T>(items: T[], overrides: Partial<PagedResult<T>> = {}): PagedResult<T> {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides }
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void }

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}


vi.mock('../../api/orders')

// 沒卸載的頁面仍以真實時鐘倒數；計時器在測試環境拆除後才觸發時，Vitest 會以未處理例外讓整批測試失敗。
enableAutoUnmount(afterEach)

type SummaryFields = Pick<MyOrderSummary, 'id' | 'eventId' | 'eventTitle' | 'status' | 'heldUntilUtc'>

// 新增欄位的預設值刻意與 heldUntilUtc 不同年，避免誤中既有的「不顯示保留時間」斷言。
function buildSummary(fields: SummaryFields & Partial<MyOrderSummary>): MyOrderSummary {
  return {
    eventStartAtUtc: '2028-05-01T11:00:00Z',
    ticketCount: 1,
    totalAmount: 500,
    createdAtUtc: '2025-01-01T01:00:00Z',
    ...fields,
  }
}

function mountPage() {
  // 用真實路由而不 stub 連結，才能斷言 href。
  const page = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: page }, { path: '/orders/:id', component: page }],
  })
  return mount(MyOrdersPage, { global: { plugins: [ElementPlus, router] } })
}

describe('MyOrdersPage 我的訂單列表', () => {
  beforeEach(() => {
    vi.mocked(ordersApi.getMyOrders).mockReset()
  })

  it('[BW-MYORDER-LIST-001 開啟我的訂單列表頁] 顯示中文狀態；Pending 訂單顯示保留時間，終態訂單不顯示保留時間', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([
      buildSummary({ id: 'pending-order', eventId: 'event-1', eventTitle: 'Event 1', status: 'Pending', heldUntilUtc: '2026-12-31T12:00:00Z' }),
      buildSummary({ id: 'paid-order', eventId: 'event-2', eventTitle: 'Event 2', status: 'Paid', heldUntilUtc: '2026-12-31T13:00:00Z' }),
      buildSummary({ id: 'cancelled-order', eventId: 'event-3', eventTitle: 'Event 3', status: 'Cancelled', heldUntilUtc: '2026-12-31T14:00:00Z' }),
      buildSummary({ id: 'expired-order', eventId: 'event-4', eventTitle: 'Event 4', status: 'Expired', heldUntilUtc: '2026-12-31T15:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    expect(ordersApi.getMyOrders).toHaveBeenCalledOnce()
    const cards = wrapper.findAll('.order-card')
    expect(cards.map((card) => card.find('h2').text())).toEqual(['Event 1', 'Event 2', 'Event 3', 'Event 4'])
    expect(wrapper.text()).toContain('已逾時')
    expect(wrapper.text()).not.toMatch(/Pending|Paid|Cancelled|Expired/)
    expect(wrapper.text()).toContain(`保留至 ${formatDateTimeWithWeekday('2026-12-31T12:00:00Z')}`)
    expect(wrapper.text()).not.toContain(formatDateTimeWithWeekday('2026-12-31T13:00:00Z'))
    expect(wrapper.text()).not.toContain(formatDateTimeWithWeekday('2026-12-31T14:00:00Z'))
    expect(wrapper.text()).not.toContain(formatDateTimeWithWeekday('2026-12-31T15:00:00Z'))
  })

  it('[BW-STATUS-TAG-001] Pending／Paid／Cancelled 分別以警示色、成功色、中性色標籤顯示中文文字', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([
      buildSummary({ id: 'pending-order', eventId: 'event-1', eventTitle: 'Event 1', status: 'Pending', heldUntilUtc: '2026-12-31T12:00:00Z' }),
      buildSummary({ id: 'paid-order', eventId: 'event-2', eventTitle: 'Event 2', status: 'Paid', heldUntilUtc: '2026-12-31T13:00:00Z' }),
      buildSummary({ id: 'cancelled-order', eventId: 'event-3', eventTitle: 'Event 3', status: 'Cancelled', heldUntilUtc: '2026-12-31T14:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    const tags = wrapper.findAll('.order-card .el-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['待付款', '已付款', '已取消'])
    expect(tags[0].classes()).toContain('el-tag--warning')
    expect(tags[1].classes()).toContain('el-tag--success')
    expect(tags[2].classes()).toContain('el-tag--info')
  })

  it('[BW-MYORDER-DISPLAY-002] 未知狀態原樣顯示，其餘訂單正常顯示', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([
      buildSummary({ id: 'unknown-order', eventId: 'event-1', eventTitle: 'Event 1', status: 'Refunded', heldUntilUtc: '2026-12-31T12:00:00Z' }),
      buildSummary({ id: 'paid-order', eventId: 'event-2', eventTitle: 'Event 2', status: 'Paid', heldUntilUtc: '2026-12-31T13:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('Refunded')
    expect(wrapper.text()).toContain('已付款')
  })

  // design.md 決策 1：列表頁不承擔操作，買家由「前往付款」進入明細頁操作。
  it('列表頁不提供確認付款或取消訂單操作', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([
      buildSummary({ id: 'pending-order', eventId: 'event-1', eventTitle: 'Event 1', status: 'Pending', heldUntilUtc: '2026-12-31T12:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('待付款')
    expect(wrapper.text()).not.toContain('確認付款')
    expect(wrapper.text()).not.toContain('取消訂單')
  })

  // 活動名稱由 Organizer 輸入，MUST 以文字插值渲染（design.md 安全確認-前端）。
  it('[BW-MYORDER-LIST-001] 活動名稱含 HTML 標籤時原樣以文字顯示，卡片內不產生元素', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([
      buildSummary({ id: 'order-1', eventId: 'event-1', eventTitle: '<img src=x onerror=alert(1)>', status: 'Paid', heldUntilUtc: '2026-12-31T12:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.order-card').text()).toContain('<img src=x onerror=alert(1)>')
    expect(wrapper.find('.order-card img').exists()).toBe(false)
  })

  it('沒有訂單時顯示空清單提示', async () => {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult([]))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('目前沒有訂單')
  })

  it('訂單 API 失敗時顯示錯誤提示而非空清單', async () => {
    vi.mocked(ordersApi.getMyOrders).mockRejectedValue(new ApiError(500, { detail: '載入失敗' }))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('載入失敗')
    expect(wrapper.text()).not.toContain('目前沒有訂單')
  })
})

describe('MyOrdersPage 分頁（order-list-pagination）', () => {
  const getList = () => vi.mocked(ordersApi.getMyOrders)

  beforeEach(() => {
    getList().mockReset()
  })

  function pageOf(page: number, totalCount = 45, count = 2) {
    return pagedResult(
      Array.from({ length: count }, (_, index) => buildSummary({ id: `order-${page}-${index + 1}`, eventId: 'event-1', eventTitle: `Event ${page}-${index + 1}`, status: 'Paid', heldUntilUtc: '2026-12-31T12:00:00Z' })),
      { page, totalCount },
    )
  }

  // v-loading 關閉後遮罩以 v-show 隱藏、延遲移除 DOM，只能以「存在且可見」判斷。
  function isLoadingMaskVisible(wrapper: VueWrapper): boolean {
    const mask = wrapper.find('.el-loading-mask')
    return mask.exists() && mask.isVisible()
  }

  function rowTexts(wrapper: VueWrapper): string {
    return wrapper.findAll('.order-card').map((row) => row.text()).join('|')
  }

  function activePage(wrapper: VueWrapper): string {
    return wrapper.find('.el-pager li.is-active').text()
  }

  async function clickPage(wrapper: VueWrapper, pageNumber: number): Promise<void> {
    const button = wrapper.findAll('.el-pager li').find((item) => item.text() === String(pageNumber))
    expect(button, `應有頁碼 ${pageNumber}`).toBeDefined()
    await button!.trigger('click')
  }

  async function clickRefresh(wrapper: VueWrapper): Promise<void> {
    const button = wrapper.findAll('button').find((item) => item.text().includes('重新整理'))
    expect(button, '應有重新整理按鈕').toBeDefined()
    await button!.trigger('click')
  }

  it('[BW-MYORDER-PAGE-001] 超過一頁時顯示總筆數與頁碼（無每頁筆數選擇器），點第 2 頁以 page=2 取代列表並在載入期間顯示載入中', async () => {
    getList().mockResolvedValueOnce(pageOf(1))
    const wrapper = mountPage()
    await flushPromises()

    expect(getList()).toHaveBeenLastCalledWith(1)
    expect(wrapper.find('.el-pagination').exists()).toBe(true)
    expect(wrapper.find('.el-pagination__total').text()).toContain('45')
    expect(wrapper.find('.el-pagination__sizes').exists()).toBe(false)
    expect(wrapper.find('.el-pagination__jump').exists()).toBe(false)
    expect(rowTexts(wrapper)).toContain('Event 1-1')

    const second = createDeferred<ReturnType<typeof pageOf>>()
    getList().mockReturnValueOnce(second.promise)
    await clickPage(wrapper, 2)
    await flushPromises()
    expect(getList()).toHaveBeenLastCalledWith(2)
    await vi.waitFor(() => expect(isLoadingMaskVisible(wrapper)).toBe(true))

    second.resolve(pageOf(2))
    await flushPromises()
    expect(rowTexts(wrapper)).toContain('Event 2-1')
    expect(rowTexts(wrapper)).not.toContain('Event 1-1')
    expect(activePage(wrapper)).toBe('2')
    await vi.waitFor(() => expect(isLoadingMaskVisible(wrapper)).toBe(false))
  })

  it('[BW-MYORDER-PAGE-002] 筆數不超過一頁或沒有訂單時不顯示分頁元件', async () => {
    getList().mockResolvedValueOnce(pagedResult([], { totalCount: 0 }))
    const emptyWrapper = mountPage()
    await flushPromises()
    expect(emptyWrapper.find('.el-pagination').exists()).toBe(false)

    getList().mockResolvedValueOnce(pageOf(1, 20, 2))
    const singlePageWrapper = mountPage()
    await flushPromises()
    expect(rowTexts(singlePageWrapper)).toContain('Event 1-1')
    expect(singlePageWrapper.find('.el-pagination').exists()).toBe(false)
    expect(singlePageWrapper.text()).not.toContain('目前沒有訂單')
  })

  it('[BW-MYORDER-PAGE-003] 重新整理停留在目前頁，不回到第 1 頁', async () => {
    getList().mockResolvedValueOnce(pageOf(1)).mockResolvedValueOnce(pageOf(2)).mockResolvedValueOnce(pageOf(2))
    const wrapper = mountPage()
    await flushPromises()
    await clickPage(wrapper, 2)
    await flushPromises()

    await clickRefresh(wrapper)
    await flushPromises()

    expect(getList().mock.calls.map((call) => call[0])).toEqual([1, 2, 2])
    expect(activePage(wrapper)).toBe('2')
  })

  it('[BW-MYORDER-PAGE-003] 目前頁回傳空 items 但 totalCount > 0 時只重試一次改請求最後一頁，並同步分頁元件頁碼', async () => {
    getList()
      .mockResolvedValueOnce(pageOf(1))
      .mockResolvedValueOnce(pageOf(2))
      .mockResolvedValueOnce(pagedResult([], { page: 2, totalCount: 45 }))
      .mockResolvedValueOnce(pageOf(3, 45, 1))
    const wrapper = mountPage()
    await flushPromises()
    await clickPage(wrapper, 2)
    await flushPromises()

    await clickRefresh(wrapper)
    await flushPromises()

    expect(getList().mock.calls.map((call) => call[0])).toEqual([1, 2, 2, 3])
    expect(rowTexts(wrapper)).toContain('Event 3-1')
    expect(activePage(wrapper)).toBe('3')
  })

  it('[BW-MYORDER-PAGE-003] 最後一頁仍為空時不再重試（只重試一次）', async () => {
    getList()
      .mockResolvedValueOnce(pagedResult([], { page: 1, totalCount: 45 }))
      .mockResolvedValueOnce(pagedResult([], { page: 3, totalCount: 45 }))
    mountPage()
    await flushPromises()

    expect(getList().mock.calls.map((call) => call[0])).toEqual([1, 3])
  })

  it('[BW-MYORDER-PAGE-004] 換頁請求失敗時頁碼退回前一頁，列表保留前一頁資料並顯示錯誤提示', async () => {
    getList().mockResolvedValueOnce(pageOf(1)).mockRejectedValueOnce(new ApiError(500, { detail: '換頁失敗' }))
    const wrapper = mountPage()
    await flushPromises()

    await clickPage(wrapper, 2)
    await flushPromises()

    expect(activePage(wrapper)).toBe('1')
    expect(rowTexts(wrapper)).toContain('Event 1-1')
    expect(wrapper.text()).toContain('換頁失敗')
  })

  it('[BW-MYORDER-PAGE-005] 快速連續換頁時丟棄過期回應：第 3 頁先到、第 2 頁後到，列表顯示第 3 頁', async () => {
    getList().mockResolvedValueOnce(pageOf(1))
    const wrapper = mountPage()
    await flushPromises()

    const second = createDeferred<ReturnType<typeof pageOf>>()
    const third = createDeferred<ReturnType<typeof pageOf>>()
    getList().mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise)
    await clickPage(wrapper, 2)
    await clickPage(wrapper, 3)
    third.resolve(pageOf(3, 45, 1))
    await flushPromises()
    second.resolve(pageOf(2))
    await flushPromises()

    expect(rowTexts(wrapper)).toContain('Event 3-1')
    expect(rowTexts(wrapper)).not.toContain('Event 2-1')
    expect(activePage(wrapper)).toBe('3')
  })

  it('[BW-MYORDER-PAGE-005] 過期請求的失敗回應被丟棄：第 2 頁較晚失敗時，不顯示錯誤、不改動第 3 頁的頁碼與列表', async () => {
    getList().mockResolvedValueOnce(pageOf(1))
    const wrapper = mountPage()
    await flushPromises()

    const second = createDeferred<ReturnType<typeof pageOf>>()
    const third = createDeferred<ReturnType<typeof pageOf>>()
    getList().mockReturnValueOnce(second.promise).mockReturnValueOnce(third.promise)
    await clickPage(wrapper, 2)
    await clickPage(wrapper, 3)
    third.resolve(pageOf(3, 45, 1))
    await flushPromises()
    second.reject(new ApiError(500, { detail: '過期的失敗' }))
    await flushPromises()

    expect(wrapper.text()).not.toContain('過期的失敗')
    expect(rowTexts(wrapper)).toContain('Event 3-1')
    expect(activePage(wrapper)).toBe('3')
  })
})

describe('MyOrdersPage 訂單資訊與付款入口（order-info-display）', () => {
  const STATUSES = ['Pending', 'Paid', 'Cancelled', 'Expired', 'Refunded']
  const HELD_MS = 60_000

  // 以本地時間建構，斷言不受執行環境時區影響
  function buildInfoOrder(status: string): MyOrderSummary {
    return buildSummary({
      id: `order-${status}`,
      eventId: 'event-1',
      eventTitle: `活動 ${status}`,
      status,
      heldUntilUtc: new Date(Date.now() + HELD_MS).toISOString(),
      eventStartAtUtc: new Date(2027, 1, 14, 19, 0, 0).toISOString(),
      ticketCount: 4,
      totalAmount: 2700,
      createdAtUtc: new Date(2026, 11, 24, 9, 5, 0).toISOString(),
    })
  }

  async function mountWithAllStatuses(): Promise<VueWrapper> {
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult(STATUSES.map(buildInfoOrder)))
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.findAll('.order-card')).toHaveLength(STATUSES.length)
    return wrapper
  }

  beforeEach(() => {
    vi.mocked(ordersApi.getMyOrders).mockReset()
    vi.mocked(ordersApi.confirmOrder).mockReset()
  })

  it('[BW-MYORDER-INFO-001] orderCard_ForEveryStatus_ShowsEventTimeTicketCountAmountAndCreatedAt', async () => {
    const wrapper = await mountWithAllStatuses()

    for (const card of wrapper.findAll('.order-card')) {
      const values = card.findAll('dl > div').map((row) => [row.find('dt').text(), row.find('dd').text()])
      expect(values).toEqual([
        ['活動時間', '2027/2/14（週日） 19:00'],
        ['張數', '4 張'],
        ['金額', 'NT$2,700'],
        ['下單時間', '2026/12/24（週四） 09:05'],
      ])
    }
  })

  it('[BW-MYORDER-A11Y-001] orderList_WhenSameEventHasTwoOrders_LinksDescribedByTitleAndCreatedAt', async () => {
    const createdAts = [new Date(2026, 11, 24, 9, 5, 0), new Date(2026, 11, 25, 18, 30, 0)]
    vi.mocked(ordersApi.getMyOrders).mockResolvedValue(pagedResult(createdAts.map((createdAt, index) => ({
      ...buildInfoOrder('Paid'),
      id: `order-${index}`,
      createdAtUtc: createdAt.toISOString(),
    }))))
    const wrapper = mountPage()
    await flushPromises()

    // list-style: none 在 Safari 會移除清單語意，須明確標示。
    expect(wrapper.get('.order-list').attributes('role')).toBe('list')
    const descriptions = wrapper.findAll('.order-card a').map((link) =>
      (link.attributes('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => {
        const matches = wrapper.element.querySelectorAll(`[id="${id}"]`)
        expect(matches).toHaveLength(1)
        return matches[0]!.textContent?.trim()
      }),
    )
    expect(descriptions).toEqual([
      ['活動 Paid', '2026/12/24（週四） 09:05'],
      ['活動 Paid', '2026/12/25（週五） 18:30'],
    ])
    expect(wrapper.findAll('.order-card a').map((link) => link.text())).toEqual(['查看明細', '查看明細'])
  })

  it('[BW-MYORDER-INFO-002] orderLink_WhenPending_IsPrimaryPaymentEntry_OtherwiseViewDetail', async () => {
    const wrapper = await mountWithAllStatuses()

    const links = wrapper.findAll('.order-card').map((card) => {
      const link = card.get('a')
      return [link.text(), link.attributes('href'), link.classes().includes('el-button--primary')]
    })
    expect(links).toEqual([
      ['前往付款', '/orders/order-Pending', true],
      ['查看明細', '/orders/order-Paid', false],
      ['查看明細', '/orders/order-Cancelled', false],
      ['查看明細', '/orders/order-Expired', false],
      ['查看明細', '/orders/order-Refunded', false],
    ])
    expect(wrapper.text()).not.toContain('確認付款')
    expect(ordersApi.confirmOrder).not.toHaveBeenCalled()
  })

  it('[BW-MYORDER-INFO-003] orderLink_WhenCountdownElapsed_StaysPaymentEntry', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = await mountWithAllStatuses()

      await vi.advanceTimersByTimeAsync(HELD_MS + 1000)

      const pendingCard = wrapper.findAll('.order-card')[0]
      expect(pendingCard.text()).toContain('付款期限已到')
      expect(pendingCard.get('a').text()).toBe('前往付款')
      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  // jsdom 不排版：實際寬度由瀏覽器量測（order-info-display tasks 3.2），這裡只擋住退回表格或拿掉換行。
  it('[BW-MYORDER-INFO-005] orderList_UsesCardsAndWrapsLongEventTitle', () => {
    expect(pageSource).not.toContain('<el-table')
    expect(pageSource).toMatch(/\.order-card-title \{[^}]*overflow-wrap: anywhere;/)
  })
})

describe('MyOrdersPage 待付款訂單倒數（countdown-hints）', () => {
  const NOW = new Date('2026-12-24T10:00:00Z')
  const getList = () => vi.mocked(ordersApi.getMyOrders)

  function buildOrder(id: string, status: string, remainingMs: number): MyOrderSummary {
    return buildSummary({ id, eventId: 'event-1', eventTitle: id, status, heldUntilUtc: new Date(NOW.getTime() + remainingMs).toISOString() })
  }

  // 以活動名稱找卡片，不依賴順序。
  function countdownOf(wrapper: VueWrapper, orderId: string) {
    const card = wrapper.findAll('.order-card').find((item) => item.text().includes(orderId))
    if (!card) throw new Error(`找不到訂單卡片：${orderId}`)
    return card.find('.hold-countdown')
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    getList().mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('[BW-MYORDER-COUNTDOWN-001] countdown_WhenMultiplePending_ShowsEachRemainingOutsideLiveRegion', async () => {
    getList().mockResolvedValue(pagedResult([
      buildOrder('order-a', 'Pending', 570_000),
      buildOrder('order-b', 'Pending', 120_000),
      buildOrder('order-c', 'Paid', 300_000),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    expect(countdownOf(wrapper, 'order-a').text()).toBe('剩餘 09:30')
    expect(countdownOf(wrapper, 'order-b').text()).toBe('剩餘 02:00')
    expect(countdownOf(wrapper, 'order-c').exists()).toBe(false)
    for (const orderId of ['order-a', 'order-b']) {
      for (let element: Element | null = countdownOf(wrapper, orderId).element; element; element = element.parentElement) {
        expect(element.hasAttribute('aria-live')).toBe(false)
        expect(['status', 'alert']).not.toContain(element.getAttribute('role'))
      }
    }

    await vi.advanceTimersByTimeAsync(1000)
    expect(countdownOf(wrapper, 'order-a').text()).toBe('剩餘 09:29')
    expect(countdownOf(wrapper, 'order-b').text()).toBe('剩餘 01:59')
    wrapper.unmount()
  })

  it('[BW-MYORDER-COUNTDOWN-002] countdown_WhenElapsed_ShowsDeadlineReachedWithoutReloading', async () => {
    getList().mockResolvedValue(pagedResult([buildOrder('order-a', 'Pending', 5000)]))
    const wrapper = mountPage()
    await flushPromises()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(countdownOf(wrapper, 'order-a').text()).toBe('付款期限已到')
    expect(wrapper.find('.order-card .el-tag').text()).toBe('待付款')
    expect(getList()).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it.each(['重新整理', '換頁'])('[BW-MYORDER-COUNTDOWN-003] countdown_WhenDataReplaced_UsesNewDeadlines（%s）', async (action) => {
    getList()
      .mockResolvedValueOnce(pagedResult([buildOrder('order-a', 'Pending', 60_000), buildOrder('order-b', 'Pending', 60_000)], { totalCount: 45 }))
      .mockResolvedValueOnce(pagedResult([buildOrder('order-a', 'Expired', 60_000), buildOrder('order-b', 'Pending', 300_000)], { totalCount: 45 }))
    const wrapper = mountPage()
    await flushPromises()
    expect(countdownOf(wrapper, 'order-a').text()).toBe('剩餘 01:00')

    const target = action === '重新整理'
      ? wrapper.findAll('button').find((item) => item.text().includes('重新整理'))
      : wrapper.findAll('.el-pager li').find((item) => item.text() === '2')
    await target!.trigger('click')
    await flushPromises()

    expect(getList()).toHaveBeenCalledTimes(2)
    expect(countdownOf(wrapper, 'order-a').exists()).toBe(false)
    expect(countdownOf(wrapper, 'order-b').text()).toBe('剩餘 05:00')
    wrapper.unmount()
  })
})
