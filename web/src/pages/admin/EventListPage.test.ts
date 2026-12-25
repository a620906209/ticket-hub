import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { enableAutoUnmount, mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import EventListPage from './EventListPage.vue'
import * as adminApi from '../../api/admin'
import * as eventsApi from '../../api/events'
import type { AdminEventSummary, PagedResult, TicketType } from '../../types/apiResponses'
import { useAuthStore } from '../../stores/auth'
import { ApiError } from '../../api/httpClient'

vi.mock('../../api/admin')
vi.mock('../../api/events')

function buildEvent(overrides: Partial<AdminEventSummary> = {}): AdminEventSummary {
  return {
    id: 'event-1',
    title: 'Concert',
    startAtUtc: '2026-12-31T12:00:00Z',
    venueId: 'venue-1',
    seatMapId: 'seatmap-1',
    description: null,
    posterUrl: null,
    maxTicketsPerOrder: null,
    createdByMemberId: 'member-1',
    createdByDisplayName: 'Admin A',
    createdAtUtc: '2026-08-19T03:00:00Z',
    availableSeatCount: 0,
    heldSeatCount: 0,
    soldSeatCount: 0,
    isRealNameRequired: false,
    salesStartAtUtc: null,
    salesEndAtUtc: null,
    ...overrides,
  }
}

function pagedEvents(items: AdminEventSummary[], overrides: Partial<PagedResult<AdminEventSummary>> = {}): PagedResult<AdminEventSummary> {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides }
}

function buildTicketType(overrides: Partial<TicketType> = {}): TicketType {
  return {
    id: 'ticket-type-1',
    zoneCode: 'A',
    price: 100,
    requiresSeat: true,
    availableQuantity: null,
    ...overrides,
  }
}

// 以本地時間建構，預期字串才不受執行環境時區影響
function localIso(year: number, month: number, day: number, hour: number, minute: number, second = 0): string {
  return new Date(year, month - 1, day, hour, minute, second).toISOString()
}

afterEach(() => {
  vi.useRealTimers()
})

function mountPage() {
  return mount(EventListPage, { global: { plugins: [ElementPlus], stubs: { RouterLink: true } } })
}

// 抽屜的 Esc 與焦點堆疊掛在 document，逐案例卸載避免互相干擾
enableAutoUnmount(afterEach)

function mockDrawerData(): void {
  vi.mocked(adminApi.getSeatMapById).mockReset()
  vi.mocked(adminApi.getSeatMapById).mockResolvedValue({ id: 'seatmap-a', venueId: 'venue-a', seats: [{ id: 'seat-1', zoneCode: 'A', seatNumber: '1', rowLabel: null }] })
  vi.mocked(adminApi.createTicketType).mockReset()
  vi.mocked(adminApi.createTicketType).mockResolvedValue({ id: 'ticket-type-new' })
  vi.mocked(eventsApi.getTicketTypes).mockReset()
  vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([])
}

async function openDrawer(wrapper: VueWrapper, rowIndex: number): Promise<void> {
  const buttons = wrapper.findAll('.el-table__body button').filter((button) => button.text() === '建立票種')
  expect(buttons[rowIndex], '活動列應有「建立票種」按鈕').toBeDefined()
  await buttons[rowIndex]!.trigger('click')
  await flushPromises()
}

async function createSeatTicketType(wrapper: VueWrapper): Promise<void> {
  const drawer = wrapper.find('.el-drawer')
  await drawer.find('input[type="radio"]').setValue(true)
  const priceInput = drawer.find('.el-input-number input')
  await priceInput.setValue('100')
  await priceInput.trigger('change')
  await drawer.find('form').trigger('submit')
  await vi.waitFor(() => expect(adminApi.createTicketType).toHaveBeenCalled())
  await flushPromises()
}

describe('EventListPage 活動列表：建立者/建立時間/售票狀況', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
  })

  it('建立者為 null 時顯示「—」，不顯示空白', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ createdByMemberId: null, createdByDisplayName: null })]))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('—')
  })

  it('建立時間為 null 時顯示「—」，不會被當成 1970/1/1 的假日期', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ createdAtUtc: null })]))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).not.toContain('1970')
    expect(wrapper.text()).toContain('—')
  })

  // 未設定者須照實顯示「未設定」，不可展開成活動開始時間，否則操作人員無法分辨是否有設定。
  it('[AWU-EVENT-SALES-008] 販售期間以一行呈現，未設定者顯示「未設定」', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 1))
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({ id: 'with-window', salesStartAtUtc: localIso(2026, 11, 1, 10, 0), salesEndAtUtc: localIso(2026, 12, 30, 18, 30) }),
      buildEvent({ id: 'without-window' }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.findAll('.sales-window').map((cell) => cell.text())).toEqual([
      '11/01 10:00 – 12/30 18:30',
      '未設定 – 未設定（活動開始時停售）',
    ])
  })

  it('[AWU-EVENT-TIME-003] 開始時間、販售期間、建立時間都是精簡格式，提示文字含年份與秒', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 1))
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({
        startAtUtc: localIso(2027, 1, 5, 9, 7, 3),
        salesStartAtUtc: localIso(2026, 7, 1, 10, 0, 4),
        salesEndAtUtc: localIso(2026, 7, 2, 11, 0, 5),
        createdAtUtc: localIso(2026, 3, 4, 8, 9, 6),
      }),
      buildEvent({ id: 'event-2', createdAtUtc: null }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    const read = (selector: string) => {
      const cell = wrapper.find(selector)
      expect(cell.exists(), selector).toBe(true)
      return [cell.text(), cell.attributes('title')]
    }
    expect(read('.start-at')).toEqual(['2027/01/05 09:07', '2027/01/05 09:07:03'])
    expect(read('.sales-window')).toEqual(['07/01 10:00 – 07/02 11:00', '2026/07/01 10:00:04 – 2026/07/02 11:00:05'])
    expect(read('.created-at')).toEqual(['03/04 08:09', '2026/03/04 08:09:06'])
    expect(wrapper.findAll('.created-at')[1].text()).toBe('—')
  })

  function statusTags(wrapper: VueWrapper) {
    return wrapper.findAll('.el-table__row')
      .map((row) => row.findAll('.el-tag').find((tag) => ['尚未開賣', '販售中', '已停售'].includes(tag.text())))
      .map((tag) => (tag ? [tag.text(), tag.classes().filter((name) => /^el-tag--(info|success|light|dark)$/.test(name)).sort()] : null))
  }

  it('[AWU-EVENT-STATUS-001] 依載入當下判定三種狀態，之後時間經過不改變標籤', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 1))
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({ id: 'not-open', salesStartAtUtc: localIso(2026, 7, 1, 0, 0) }),
      buildEvent({ id: 'open', salesStartAtUtc: localIso(2026, 5, 1, 0, 0), salesEndAtUtc: localIso(2026, 7, 1, 0, 0) }),
      buildEvent({ id: 'closed', salesEndAtUtc: localIso(2026, 5, 1, 0, 0) }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    const expected = [
      ['尚未開賣', ['el-tag--info', 'el-tag--light']],
      ['販售中', ['el-tag--light', 'el-tag--success']],
      ['已停售', ['el-tag--dark', 'el-tag--info']],
    ]
    expect(statusTags(wrapper)).toEqual(expected)

    // 展開列讓表格重繪；狀態不可因重繪時的目前時間改變
    vi.setSystemTime(new Date(2030, 0, 1))
    await wrapper.find('.el-table__expand-icon').trigger('click')
    await flushPromises()
    expect(statusTags(wrapper).filter(Boolean)).toEqual(expected)
  })

  it('[AWU-EVENT-STATUS-002] 未設定販售期間且活動開始時間已過顯示「已停售」', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ startAtUtc: '2020-01-01T00:00:00Z' })]))
    const wrapper = mountPage()
    await flushPromises()

    expect(statusTags(wrapper)).toEqual([['已停售', ['el-tag--dark', 'el-tag--info']]])
  })

  it('活動列表顯示售票狀況橫條圖：進度條與已售／總量文字', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({ availableSeatCount: 370, heldSeatCount: 10, soldSeatCount: 120 }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.el-progress').exists()).toBe(true)
    expect(wrapper.text()).toContain('座位 已售 120 / 500（24%）')
    expect(wrapper.text()).toContain('保留中 10')
  })

  it('總座位數為 0 時顯示「尚無座位資料」，不渲染進度條', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({ availableSeatCount: 0, heldSeatCount: 0, soldSeatCount: 0 }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('尚無座位資料')
    expect(wrapper.find('.el-progress').exists()).toBe(false)
  })
})

describe('EventListPage 空狀態', () => {
  const RouterLinkStub = {
    props: ['to'],
    template: '<a :data-route-name="to.name"><slot /></a>',
  }
  const mountWithLinks = () => mount(EventListPage, { global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } } })

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
  })

  it('[AWU-EMPTY-002] 沒有活動時顯示引導文字與前往建立活動頁的按鈕', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([]))
    const wrapper = mountWithLinks()
    await flushPromises()

    const empty = wrapper.find('.el-table__empty-block')
    expect(empty.text()).toContain('還沒有活動，建立第一個')
    const link = empty.find('a[data-route-name="admin-event-create"]')
    expect(link.exists()).toBe(true)
    expect(link.find('button').exists()).toBe(true)
  })

  it('[AWU-EMPTY-003] 首次查詢尚未回應時不顯示「還沒有」', async () => {
    vi.mocked(adminApi.getAdminEvents).mockReturnValue(createDeferred<PagedResult<AdminEventSummary>>().promise)
    const wrapper = mountWithLinks()
    await flushPromises()

    expect(wrapper.text()).not.toContain('還沒有')
  })

  it('[AWU-EMPTY-003] 查詢失敗時顯示錯誤，不顯示「還沒有」', async () => {
    vi.mocked(adminApi.getAdminEvents).mockRejectedValue(new ApiError(500, { detail: '查詢失敗' }))
    const wrapper = mountWithLinks()
    await flushPromises()

    expect(wrapper.find('.el-alert').text()).toContain('查詢失敗')
    expect(wrapper.text()).not.toContain('還沒有')
  })
})

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle
    reject = fail
  })
  return { promise, resolve, reject }
}

// 活動列表只帶 venueId／seatMapId，操作者看不懂 GUID；場館名稱改由場地查詢 API 對照（frontend-minor-polish design.md 決策 1）。
describe('EventListPage 活動列表：場館名稱', () => {
  const venueId = '5d3f0c2a-9b1e-4f6a-8c7d-2e4b6a8c0d1f'
  const seatMapId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
  const venueName = '城市音樂廳'

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
    vi.mocked(adminApi.getVenues).mockReset()
  })

  function venueCells(wrapper: ReturnType<typeof mountPage>): string[] {
    return wrapper.findAll('.venue-name').map((cell) => cell.text())
  }

  function expectNoIds(text: string, ids: string[]): void {
    for (const id of ids) {
      expect(text).not.toContain(id)
      expect(text).not.toContain(id.slice(0, 8))
    }
  }

  it('[AWU-EVENT-VENUE-001] mount_WhenVenuesLoaded_ShowsVenueNameWithoutIds', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ venueId, seatMapId })]))
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: venueName, eventCount: 0, seatCount: 0 }])
    const wrapper = mountPage()
    await flushPromises()

    expect(venueCells(wrapper)).toEqual([venueName])
    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers).toContain('場館')
    expect(headers.some((header) => header.includes('座位圖') || header.includes('Id'))).toBe(false)
    expectNoIds(wrapper.find('.el-table').text(), [venueId, seatMapId])
    // 舊提示「顯示原始 Id」與新行為矛盾，須一併移除
    expect(wrapper.text()).not.toContain('原始 Id')
  })

  it('[AWU-EVENT-VENUE-001] mount_WhenVenuesRespondAfterEvents_ShowsLoadingThenVenueName', async () => {
    const venues = createDeferred<{ id: string; name: string; eventCount: number; seatCount: number }[]>()
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ venueId })]))
    vi.mocked(adminApi.getVenues).mockReturnValue(venues.promise)
    const wrapper = mountPage()
    await flushPromises()

    // 活動列表不等場地查詢就先顯示
    expect(wrapper.text()).toContain('Concert')
    expect(venueCells(wrapper)).toEqual(['載入中…'])

    venues.resolve([{ id: venueId, name: venueName, eventCount: 0, seatCount: 0 }])
    await flushPromises()

    expect(venueCells(wrapper)).toEqual([venueName])
  })

  it('[AWU-EVENT-VENUE-001] mount_WhenVenuesRespondBeforeEvents_ShowsVenueName', async () => {
    const events = createDeferred<PagedResult<AdminEventSummary>>()
    vi.mocked(adminApi.getAdminEvents).mockReturnValue(events.promise)
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: venueName, eventCount: 0, seatCount: 0 }])
    const wrapper = mountPage()
    await flushPromises()
    // 兩個查詢須並行發出；場地查詢若排在活動列表之後，名稱要多等一整個列表請求
    expect(adminApi.getVenues).toHaveBeenCalledTimes(1)

    events.resolve(pagedEvents([buildEvent({ venueId })]))
    await flushPromises()

    expect(venueCells(wrapper)).toEqual([venueName])
  })

  it('[AWU-EVENT-VENUE-002] mount_WhenVenueLookupFails_StillShowsEventsWithFallbackText', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ venueId, seatMapId })]))
    vi.mocked(adminApi.getVenues).mockRejectedValue(new Error('network'))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('Concert')
    expect(venueCells(wrapper)).toEqual(['無法載入場館名稱'])
    expectNoIds(wrapper.text(), [venueId, seatMapId])
    expect(wrapper.find('.el-alert').exists()).toBe(false)
  })

  // 兩個查詢的錯誤互不混用：活動列表失敗只顯示列表錯誤，不會冒出場館的後備文字。
  it('[AWU-EVENT-VENUE-002] mount_WhenEventListFailsButVenuesLoad_ShowsListErrorOnly', async () => {
    vi.mocked(adminApi.getAdminEvents).mockRejectedValue(new Error('network'))
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: venueName, eventCount: 0, seatCount: 0 }])
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.el-alert').text()).toContain('載入活動列表失敗')
    expect(wrapper.findAll('.el-table__body tr.el-table__row')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('無法載入場館名稱')
  })

  it('[AWU-EVENT-VENUE-003] mount_WhenVenueNotInList_ShowsUnknownVenue', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ venueId })]))
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'other-venue', name: '別的場館', eventCount: 0, seatCount: 0 }])
    const wrapper = mountPage()
    await flushPromises()

    expect(venueCells(wrapper)).toEqual(['未知場館'])
    expectNoIds(wrapper.text(), [venueId])
  })
})

// 銷售報表後端已改為 RequireOrganizerContext（order-report-redemption-organizer-scoping design.md Decision 3），
// 入口不再依角色隱藏；活動列表本身已只列出目前 Organizer 名下的活動。
describe('EventListPage 銷售報表入口', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent({ id: 'event-1' }), buildEvent({ id: 'event-2', title: 'Festival' })]))
  })

  // 預設的 RouterLink stub 不保留 to 物件，改用會把路由名稱與參數輸出成屬性的 stub 以便辨識是哪個連結。
  const RouterLinkStub = {
    props: ['to'],
    template: `<a :data-route-name="to.name" :data-event-id="to.params?.eventId"><slot /></a>`,
  }

  it('[AWU-NAV-003] 非 Admin 使用者看得到每筆活動的銷售報表入口，且連結指向對應活動的銷售報表路由', async () => {
    useAuthStore().member = { id: '2', email: 'member@example.com', displayName: 'Member', role: 'Member', isActive: true, hasRegisteredRealName: false, realName: null, nationalIdLast4Masked: null }
    const wrapper = mount(EventListPage, { global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } } })
    await flushPromises()

    const links = wrapper.findAll('[data-route-name="admin-sales-report"]')
    expect(links.map((link) => link.attributes('data-event-id'))).toEqual(['event-1', 'event-2'])
    expect(links.every((link) => link.text() === '銷售報表')).toBe(true)
  })
})

describe('EventListPage 票種清單', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([buildEvent()]))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([])
  })

  it('開啟活動列表頁展開票種清單，正確顯示既有票種的模式與可售總量', async () => {
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildTicketType({ id: 'tt-seat', zoneCode: 'A', requiresSeat: true, availableQuantity: null }),
      buildTicketType({ id: 'tt-count', zoneCode: '站立區', requiresSeat: false, availableQuantity: 300 }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.el-table__expand-icon').trigger('click')
    await flushPromises()

    expect(eventsApi.getTicketTypes).toHaveBeenCalledWith('event-1')
    expect(wrapper.text()).toContain('座位制')
    expect(wrapper.text()).toContain('計數制')
    expect(wrapper.text()).toContain('300')
  })
})

describe('EventListPage 需實名標示（real-name-verification）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
  })

  it('[AWU-EVENT-RN-004] 需實名活動該列顯示「需實名」文字，不需實名活動該列不顯示', async () => {
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([
      buildEvent({ id: 'event-rn', title: '實名演唱會', isRealNameRequired: true }),
      buildEvent({ id: 'event-plain', title: '一般演唱會', isRealNameRequired: false }),
    ]))
    const wrapper = mountPage()
    await flushPromises()

    const rowFor = (title: string) => wrapper.findAll('.el-table__row').find((row) => row.text().includes(title))
    expect(rowFor('實名演唱會')?.text()).toContain('需實名')
    expect(rowFor('一般演唱會')).toBeDefined()
    expect(rowFor('一般演唱會')?.text()).not.toContain('需實名')
  })
})

describe('EventListPage 分頁（admin-event-list-pagination）', () => {
  const getList = () => vi.mocked(adminApi.getAdminEvents)

  beforeEach(() => {
    setActivePinia(createPinia())
    getList().mockReset()
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([])
    vi.mocked(adminApi.createTicketType).mockReset()
  })

  function pageOf(page: number, totalCount = 45, count = 2) {
    return pagedEvents(
      Array.from({ length: count }, (_, index) => buildEvent({ id: `event-${page}-${index + 1}`, title: `Event ${page}-${index + 1}` })),
      { page, totalCount },
    )
  }

  // v-loading 關閉後遮罩以 v-show 隱藏、延遲移除 DOM，只能以「存在且可見」判斷。
  function isLoadingMaskVisible(wrapper: VueWrapper): boolean {
    const mask = wrapper.find('.el-loading-mask')
    return mask.exists() && mask.isVisible()
  }

  function rowTexts(wrapper: VueWrapper): string {
    return wrapper.findAll('.el-table__body tr').map((row) => row.text()).join('|')
  }

  function activePage(wrapper: VueWrapper): string {
    return wrapper.find('.el-pager li.is-active').text()
  }

  async function clickPage(wrapper: VueWrapper, pageNumber: number): Promise<void> {
    const button = wrapper.findAll('.el-pager li').find((item) => item.text() === String(pageNumber))
    expect(button, `應有頁碼 ${pageNumber}`).toBeDefined()
    await button!.trigger('click')
  }

  it('[AWU-EVENT-PAGE-001] 超過一頁時顯示總筆數與頁碼（無每頁筆數選擇器），點第 2 頁以 page=2 取代列表並在載入期間顯示載入中', async () => {
    getList().mockResolvedValueOnce(pageOf(1))
    const wrapper = mountPage()
    await flushPromises()

    expect(getList()).toHaveBeenLastCalledWith(1)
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

  it('[AWU-EVENT-PAGE-002] 筆數不超過一頁或沒有活動時不顯示分頁元件', async () => {
    getList().mockResolvedValueOnce(pagedEvents([], { totalCount: 0 }))
    const emptyWrapper = mountPage()
    await flushPromises()
    expect(emptyWrapper.find('.el-pagination').exists()).toBe(false)
    expect(emptyWrapper.text()).toContain('還沒有活動')

    getList().mockResolvedValueOnce(pageOf(1, 20, 2))
    const singlePageWrapper = mountPage()
    await flushPromises()
    expect(rowTexts(singlePageWrapper)).toContain('Event 1-1')
    expect(singlePageWrapper.find('.el-pagination').exists()).toBe(false)
  })

  it('[AWU-EVENT-PAGE-003] 目前頁回傳空 items 但 totalCount > 0 時只重試一次改請求最後一頁，並同步分頁元件頁碼', async () => {
    getList()
      .mockResolvedValueOnce(pageOf(1))
      .mockResolvedValueOnce(pagedEvents([], { page: 2, totalCount: 45 }))
      .mockResolvedValueOnce(pageOf(3, 45, 1))
    const wrapper = mountPage()
    await flushPromises()

    await clickPage(wrapper, 2)
    await flushPromises()

    expect(getList().mock.calls.map((call) => call[0])).toEqual([1, 2, 3])
    expect(rowTexts(wrapper)).toContain('Event 3-1')
    expect(activePage(wrapper)).toBe('3')
  })

  it('[AWU-EVENT-PAGE-003] 最後一頁仍為空時不再重試（只重試一次）', async () => {
    getList()
      .mockResolvedValueOnce(pagedEvents([], { page: 1, totalCount: 45 }))
      .mockResolvedValueOnce(pagedEvents([], { page: 3, totalCount: 45 }))
    mountPage()
    await flushPromises()

    expect(getList().mock.calls.map((call) => call[0])).toEqual([1, 3])
  })

  it('[AWU-EVENT-PAGE-004] 換頁請求失敗時頁碼退回前一頁，列表保留前一頁資料並顯示錯誤提示', async () => {
    getList().mockResolvedValueOnce(pageOf(1)).mockRejectedValueOnce(new ApiError(500, { detail: '換頁失敗' }))
    const wrapper = mountPage()
    await flushPromises()

    await clickPage(wrapper, 2)
    await flushPromises()

    expect(activePage(wrapper)).toBe('1')
    expect(rowTexts(wrapper)).toContain('Event 1-1')
    expect(wrapper.text()).toContain('換頁失敗')
  })

  it('[AWU-EVENT-PAGE-005] 快速連續換頁時丟棄過期回應：第 3 頁先到、第 2 頁後到，列表顯示第 3 頁', async () => {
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

  it('[AWU-EVENT-PAGE-005] 過期請求的失敗回應被丟棄：第 2 頁較晚失敗時，不顯示錯誤、不改動第 3 頁的頁碼與列表', async () => {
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

  it('[AWU-EVENT-PAGE-006] 換頁後由活動列開啟的抽屜對應新一頁的活動，送出時以該活動建立', async () => {
    getList().mockResolvedValueOnce(pageOf(1)).mockResolvedValueOnce(pageOf(2))
    mockDrawerData()
    const wrapper = mountPage()
    await flushPromises()
    await clickPage(wrapper, 2)
    await flushPromises()

    await openDrawer(wrapper, 1)
    expect(wrapper.find('.el-drawer').text()).toContain('Event 2-2')
    await createSeatTicketType(wrapper)

    expect(adminApi.createTicketType).toHaveBeenCalledWith('event-2-2', 'A', 100, true, undefined)
  })

  it('[AWU-EVENT-PAGE-007] 換頁失敗後由保留的列開啟，抽屜對應前一頁該列的活動', async () => {
    getList().mockResolvedValueOnce(pageOf(1)).mockRejectedValueOnce(new ApiError(500, { detail: '換頁失敗' }))
    mockDrawerData()
    const wrapper = mountPage()
    await flushPromises()
    await clickPage(wrapper, 2)
    await flushPromises()

    await openDrawer(wrapper, 1)

    expect(wrapper.find('.el-drawer').text()).toContain('Event 1-2')
  })
})

describe('EventListPage 建立票種抽屜', () => {
  const eventA = buildEvent({ id: 'event-a', title: '演唱會 A', venueId: 'venue-a', seatMapId: 'seatmap-a' })
  const eventB = buildEvent({ id: 'event-b', title: '演唱會 B', venueId: 'venue-b', seatMapId: 'seatmap-b' })

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([eventA, eventB]))
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([])
    mockDrawerData()
  })

  async function mountLoaded(): Promise<VueWrapper> {
    const wrapper = mountPage()
    await flushPromises()
    return wrapper
  }

  async function toggleExpand(wrapper: VueWrapper, rowIndex = 0): Promise<void> {
    await wrapper.findAll('.el-table__expand-icon')[rowIndex]!.trigger('click')
    await flushPromises()
  }

  function expandedText(wrapper: VueWrapper): string {
    return wrapper.find('.el-table__expanded-cell').text()
  }

  it('[AWU-TICKET-DRAWER-001] 由活動 B 的列開啟，抽屜顯示活動 B 並查詢其座位圖與票種', async () => {
    const wrapper = await mountLoaded()

    await openDrawer(wrapper, 1)

    expect(wrapper.find('.el-drawer').text()).toContain('演唱會 B')
    expect(adminApi.getSeatMapById).toHaveBeenCalledWith('venue-b', 'seatmap-b')
    expect(eventsApi.getTicketTypes).toHaveBeenCalledWith('event-b')
  })

  it('頁面沒有內嵌的票種表單與活動下拉選單', async () => {
    const wrapper = await mountLoaded()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.el-select').exists()).toBe(false)
    expect(wrapper.findAll('h2').map((heading) => heading.text())).not.toContain('建立票種')
  })

  it('[AWU-TICKET-DRAWER-002] 建立成功後抽屜維持開啟，已展開的票種清單包含新票種', async () => {
    const wrapper = await mountLoaded()
    await toggleExpand(wrapper)
    expect(expandedText(wrapper)).toContain('尚無票種')
    await openDrawer(wrapper, 0)
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: 'A', price: 100 })])

    await createSeatTicketType(wrapper)

    expect(expandedText(wrapper)).toContain('座位制')
    expect(wrapper.find('.el-drawer').text()).toContain('已建立')
    expect(wrapper.find<HTMLElement>('.el-overlay').element.style.display).not.toBe('none')
  })

  it('[AWU-CREATE-RESULT-003] 已展開過的活動在結果不明後顯示重新查詢的清單，不用舊快取', async () => {
    const wrapper = await mountLoaded()
    await toggleExpand(wrapper)
    await openDrawer(wrapper, 0)
    vi.mocked(adminApi.createTicketType).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildTicketType({ zoneCode: '搖滾區', requiresSeat: false, availableQuantity: 10 }),
    ])

    await createSeatTicketType(wrapper)

    expect(expandedText(wrapper)).toContain('搖滾區')
  })

  it.each([
    { name: '從未展開過', togglesBeforeCreate: 0 },
    { name: '展開後已收合', togglesBeforeCreate: 2 },
  ])('[AWU-CREATE-RESULT-003] $name的活動在結果不明後展開時重新查詢，不沿用抽屜當時查到的清單', async ({ togglesBeforeCreate }) => {
    const wrapper = await mountLoaded()
    for (let toggles = 0; toggles < togglesBeforeCreate; toggles++) await toggleExpand(wrapper)
    await openDrawer(wrapper, 0)
    vi.mocked(adminApi.createTicketType).mockRejectedValue(new TypeError('Failed to fetch'))
    await createSeatTicketType(wrapper)
    // 後端在抽屜重新查詢之後才完成建立
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: '較晚完成的票種' })])

    await toggleExpand(wrapper)

    expect(expandedText(wrapper)).toContain('較晚完成的票種')
  })

  it('[AWU-CREATE-RESULT-003] 抽屜的重新查詢尚未回應時展開，仍以展開時的查詢為準', async () => {
    const wrapper = await mountLoaded()
    await openDrawer(wrapper, 0)
    vi.mocked(adminApi.createTicketType).mockRejectedValue(new TypeError('Failed to fetch'))
    const requery = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValueOnce(requery.promise)
    await createSeatTicketType(wrapper)
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: '較晚完成的票種' })])

    await toggleExpand(wrapper)
    requery.resolve([])
    await flushPromises()

    expect(expandedText(wrapper)).toContain('較晚完成的票種')
  })

  it('沒有建立過票種的活動收合再展開時沿用已載入的清單，不重複查詢', async () => {
    const wrapper = await mountLoaded()

    await toggleExpand(wrapper)
    await toggleExpand(wrapper)
    await toggleExpand(wrapper)

    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
  })

  it.each([
    { id: 'AWU-CREATE-RESULT-005', createResult: () => Promise.resolve({ id: 'ticket-type-new' }) },
    { id: 'AWU-CREATE-RESULT-006', createResult: () => Promise.reject(new TypeError('Failed to fetch')) },
  ])('[$id] 重新查詢失敗時展開列顯示載入錯誤與重試，收合再展開會重新查詢', async ({ createResult }) => {
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: '舊分區' })])
    const wrapper = await mountLoaded()
    await toggleExpand(wrapper)
    await openDrawer(wrapper, 0)
    vi.mocked(adminApi.createTicketType).mockImplementation(createResult)
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(new ApiError(500, { detail: '查詢票種失敗' }))

    await createSeatTicketType(wrapper)

    expect(expandedText(wrapper)).toContain('查詢票種失敗')
    expect(expandedText(wrapper)).toContain('重試')
    expect(expandedText(wrapper)).not.toContain('舊分區')
    expect(expandedText(wrapper)).not.toContain('尚無票種')

    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: '新分區' })])
    await toggleExpand(wrapper)
    await toggleExpand(wrapper)

    expect(expandedText(wrapper)).toContain('新分區')
    expect(expandedText(wrapper)).not.toContain('查詢票種失敗')
  })

  it('展開列載入失敗時可用列內的重試重新查詢', async () => {
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValueOnce(new ApiError(500, { detail: '查詢票種失敗' }))
    const wrapper = await mountLoaded()
    await toggleExpand(wrapper)

    await wrapper.find('.el-table__expanded-cell button').trigger('click')
    await flushPromises()

    expect(expandedText(wrapper)).toContain('尚無票種')
    expect(expandedText(wrapper)).not.toContain('查詢票種失敗')
  })

  it('重新查詢未回應就關閉抽屜時，展開列仍會更新', async () => {
    const wrapper = await mountLoaded()
    await toggleExpand(wrapper)
    await openDrawer(wrapper, 0)
    const deferred = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValue(deferred.promise)

    await createSeatTicketType(wrapper)
    await wrapper.find('.el-drawer__close-btn').trigger('click')
    await flushPromises()
    expect(wrapper.find<HTMLElement>('.el-overlay').element.style.display).toBe('none')
    deferred.resolve([buildTicketType({ zoneCode: '新分區' })])
    await flushPromises()

    expect(expandedText(wrapper)).toContain('新分區')
  })

  it.each([
    ['成功', (deferred: ReturnType<typeof createDeferred<TicketType[]>>) => deferred.resolve([])],
    ['失敗', (deferred: ReturnType<typeof createDeferred<TicketType[]>>) => deferred.reject(new ApiError(500, { detail: '查詢票種失敗' }))],
  ])('展開列較早的查詢在建立票種後才%s時，不蓋掉剛建立的票種', async (_name, settle) => {
    const wrapper = await mountLoaded()
    const staleQuery = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValueOnce(staleQuery.promise)
    await toggleExpand(wrapper)
    await openDrawer(wrapper, 0)
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildTicketType({ zoneCode: '新分區' })])
    await createSeatTicketType(wrapper)
    expect(expandedText(wrapper)).toContain('新分區')

    settle(staleQuery)
    await flushPromises()

    expect(expandedText(wrapper)).toContain('新分區')
    expect(expandedText(wrapper)).not.toContain('查詢票種失敗')
  })
})

describe('EventListPage 重試後的焦點', () => {
  const eventA = buildEvent({ id: 'event-a', title: '演唱會 A' })
  const eventB = buildEvent({ id: 'event-b', title: '演唱會 B' })

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(adminApi.getAdminEvents).mockReset()
    vi.mocked(adminApi.getAdminEvents).mockResolvedValue(pagedEvents([eventA, eventB]))
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([])
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(new ApiError(500, { detail: '查詢票種失敗' }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  async function toggleRow(wrapper: VueWrapper, rowIndex: number): Promise<void> {
    await wrapper.findAll('.el-table__expand-icon')[rowIndex]!.trigger('click')
    await flushPromises()
  }

  async function mountWithFailedRows(rowCount = 1): Promise<VueWrapper> {
    const wrapper: VueWrapper = mount(EventListPage, {
      attachTo: document.body,
      global: { plugins: [ElementPlus], stubs: { RouterLink: true } },
    })
    await flushPromises()
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) await toggleRow(wrapper, rowIndex)
    expect(wrapper.findAll('.ticket-types-retry')).toHaveLength(rowCount)
    return wrapper
  }

  async function pressRetry(wrapper: VueWrapper, index = 0): Promise<void> {
    const button = wrapper.findAll('.ticket-types-retry')[index]!
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
    await flushPromises()
  }

  it('[AWU-RETRY-FOCUS-001] retryTicketTypes_WhenFailsAgain_FocusesNewRetryButton', async () => {
    const wrapper = await mountWithFailedRows()
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)

    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(wrapper.find('.ticket-types-retry').element)
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
  })

  it('[AWU-RETRY-FOCUS-002] retryTicketTypes_WhenSucceeds_FocusesTicketListWithoutScrolling', async () => {
    const wrapper = await mountWithFailedRows()
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValueOnce([buildTicketType()])
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)

    const list = wrapper.find('.ticket-type-list')
    expect(list.exists()).toBe(true)
    expect(document.activeElement).toBe(list.element)
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    expect(list.attributes('role')).toBe('group')
    expect(list.attributes('aria-label')).toBe('票種清單')
  })

  it('[AWU-RETRY-FOCUS-003] retryTicketTypes_WhenFocusMovedWhileWaiting_LeavesFocusThere', async () => {
    const wrapper = await mountWithFailedRows()
    const request = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValueOnce(request.promise)
    await pressRetry(wrapper)
    const elsewhere = document.body.appendChild(document.createElement('button'))
    elsewhere.focus()

    request.resolve([buildTicketType()])
    await flushPromises()

    expect(wrapper.find('.el-table__expanded-cell').text()).toContain('座位制')
    expect(document.activeElement).toBe(elsewhere)
  })

  it('[AWU-RETRY-FOCUS-003] retryTicketTypes_WhenRowCollapsedWhileWaiting_DoesNotMoveFocus', async () => {
    const wrapper = await mountWithFailedRows()
    const request = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValueOnce(request.promise)
    await pressRetry(wrapper)
    await toggleRow(wrapper, 0)

    request.resolve([buildTicketType()])
    await flushPromises()

    expect(document.activeElement).toBe(document.body)
  })

  it('[AWU-RETRY-FOCUS-004] retryTicketTypes_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus', async () => {
    const wrapper = await mountWithFailedRows(2)
    const requestA = createDeferred<TicketType[]>()
    const requestB = createDeferred<TicketType[]>()
    vi.mocked(eventsApi.getTicketTypes).mockReturnValueOnce(requestA.promise).mockReturnValueOnce(requestB.promise)
    await pressRetry(wrapper, 0)
    // A 列查詢中按鈕已消失，剩下的第一顆是 B 列的
    await pressRetry(wrapper, 0)

    requestA.resolve([buildTicketType()])
    await flushPromises()
    expect(document.activeElement).toBe(document.body)

    requestB.resolve([buildTicketType()])
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.findAll('.ticket-type-list')[1]!.element)
  })
})
