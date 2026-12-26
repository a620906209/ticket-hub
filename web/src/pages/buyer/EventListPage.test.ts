import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import EventListPage from './EventListPage.vue'
import pageSource from './EventListPage.vue?raw'
import * as eventsApi from '../../api/events'
import { ApiError } from '../../api/httpClient'
import type { EventSummary, PagedResult } from '../../types/apiResponses'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'

vi.mock('../../api/events')

const NOW = new Date('2030-01-01T00:00:00Z')

function buildEvent(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    id: 'event-1',
    title: 'Concert',
    startAtUtc: '2030-06-01T12:00:00Z',
    venueId: 'venue-1',
    seatMapId: 'seatmap-1',
    description: null,
    posterUrl: null,
    maxTicketsPerOrder: null,
    isQueueModeEnabled: false,
    isRealNameRequired: false,
    salesStartAtUtc: null,
    salesEndAtUtc: null,
    venueName: 'Venue',
    minTicketPrice: null,
    maxTicketPrice: null,
    ...overrides,
  }
}

// RouterLink: true 的 stub 預設不渲染 slot，卡片內容會消失；改用保留 slot 的 stub。
// 輸出 href 才能斷言連結目標；class 由使用端的 attribute fallthrough 帶入。本頁的 to 都是字串。
const RouterLinkStub = { props: ['to'], template: '<a :href="to"><slot /></a>' }

function buildPage(items: EventSummary[], overrides: Partial<PagedResult<EventSummary>> = {}): PagedResult<EventSummary> {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides }
}

function mountPage() {
  return mount(EventListPage, { global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } } })
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('EventListPage（買家）販售狀態', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    vi.mocked(eventsApi.getEvents).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // 列表 API 刻意不回傳推導狀態，前端必須依當下時間自行推導；若標籤改成看固定欄位或忽略
  // salesEndAtUtc，三張卡片的文字會錯位。
  it('[BW-SALES-013] 尚未開賣、販售中、已停售的活動各自顯示對應標籤', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(buildPage([
      buildEvent({ id: 'not-open', title: 'NotOpen Event', salesStartAtUtc: '2030-01-02T00:00:00Z' }),
      buildEvent({ id: 'open', title: 'Open Event', salesStartAtUtc: '2029-12-01T00:00:00Z' }),
      buildEvent({ id: 'closed', title: 'Closed Event', salesEndAtUtc: '2029-12-31T00:00:00Z' }),
    ]))

    const wrapper = mountPage()
    await flushPromises()

    const cards = wrapper.findAll('.event-card')
    expect(cards.map((card) => card.find('h2').text())).toEqual(['NotOpen Event', 'Open Event', 'Closed Event'])
    expect(cards.map((card) => card.find('.el-tag').text())).toEqual(['尚未開賣', '販售中', '已停售'])
  })

  it('[BW-DATETIME-001] mount_WhenEventLoaded_ShowsStartTimeWithWeekday', async () => {
    const event = buildEvent()
    vi.mocked(eventsApi.getEvents).mockResolvedValue({ items: [event], page: 1, pageSize: 20, totalCount: 1 })
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain(formatDateTimeWithWeekday(event.startAtUtc))
  })

  it('[AWU-EVENT-STATUS-003] 已停售標籤維持淺灰外觀', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(buildPage([buildEvent({ salesEndAtUtc: '2029-12-31T00:00:00Z' })]))

    const wrapper = mountPage()
    await flushPromises()

    const tag = wrapper.find('.event-card .el-tag')
    expect(tag.text()).toBe('已停售')
    expect(tag.classes()).toContain('el-tag--light')
  })
})

describe('EventListPage（買家）卡片資訊', () => {
  const POSTER_A = 'https://img.example.com/a.jpg'
  const POSTER_B = 'https://img.example.com/b.jpg'

  beforeEach(() => {
    vi.mocked(eventsApi.getEvents).mockReset()
  })

  async function mountWith(...events: EventSummary[]) {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(buildPage(events, { totalCount: 40 }))
    const wrapper = mountPage()
    await flushPromises()
    return wrapper
  }

  function posterSources(wrapper: ReturnType<typeof mountPage>) {
    return wrapper.findAll('.event-card img').map((image) => image.attributes('src'))
  }

  function cssRule(selector: string): string {
    const style = pageSource.slice(pageSource.indexOf('<style'))
    const start = style.indexOf(`\n${selector} {`)
    expect(start, `找不到樣式 ${selector}`).toBeGreaterThan(-1)
    return style.slice(start, style.indexOf('}', start))
  }

  it('[BW-CARD-001] mount_WhenPricesDiffer_ShowsVenueAndPriceRange', async () => {
    const wrapper = await mountWith(buildEvent({ venueName: '城市音樂廳', minTicketPrice: 1500, maxTicketPrice: 2000 }))

    expect(wrapper.get('.event-card .venue').text()).toBe('城市音樂廳')
    expect(wrapper.get('.event-card .price').text()).toBe('NT$1,500～NT$2,000')
  })

  it('[BW-CARD-002] mount_WhenPricesAreEqual_ShowsSinglePrice', async () => {
    const wrapper = await mountWith(buildEvent({ minTicketPrice: 800, maxTicketPrice: 800 }))

    expect(wrapper.get('.event-card .price').text()).toBe('NT$800')
  })

  // undefined：滾動更新期間舊版 api 的回應沒有這些欄位，不得顯示壞掉的金額。
  it.each([null, undefined])('[BW-CARD-003] mount_WhenPricesAre%s_ShowsPriceNotAnnounced', async (price) => {
    const wrapper = await mountWith(buildEvent({ minTicketPrice: price as null, maxTicketPrice: price as null }))

    expect(wrapper.get('.event-card .price').text()).toBe('票價尚未公布')
    expect(wrapper.get('.event-card').text()).not.toContain('NT$')
  })

  it('[BW-CARD-004] mount_WithAndWithoutPoster_ShowsDecorativeImageOnlyWhenSet', async () => {
    const wrapper = await mountWith(buildEvent({ id: 'a', posterUrl: POSTER_A }), buildEvent({ id: 'b', posterUrl: null }))

    const [withPoster, withoutPoster] = wrapper.findAll('.event-card')
    const firstChild = withPoster!.element.firstElementChild!
    expect(firstChild.tagName).toBe('IMG')
    expect(firstChild.getAttribute('src')).toBe(POSTER_A)
    expect(firstChild.getAttribute('alt')).toBe('')
    expect(firstChild.getAttribute('loading')).toBe('lazy')
    expect(withoutPoster!.find('img').exists()).toBe(false)
    expect(withoutPoster!.element.firstElementChild!.tagName).toBe('H2')
    expect(withPoster!.element.tagName).toBe('A')
    expect(withPoster!.findAll('a, button')).toHaveLength(0)
    expect(cssRule('.poster')).toContain('aspect-ratio: 16 / 9')
    expect(cssRule('.poster')).toContain('object-fit: cover')
  })

  it('[BW-CARD-005] poster_WhenLoadFails_RemovesOnlyThatImageAndRetriesAfterReload', async () => {
    const events = [
      buildEvent({ id: 'a', title: 'Event A', posterUrl: POSTER_A, venueName: '城市音樂廳', minTicketPrice: 800, maxTicketPrice: 800 }),
      buildEvent({ id: 'b', posterUrl: POSTER_B }),
    ]
    const wrapper = await mountWith(...events)
    const failPosterA = () => wrapper.get(`img[src="${POSTER_A}"]`).trigger('error')

    await failPosterA()

    expect(posterSources(wrapper)).toEqual([POSTER_B])
    const cardText = wrapper.get('.event-card').text()
    for (const text of ['Event A', formatDateTimeWithWeekday(events[0]!.startAtUtc), '城市音樂廳', 'NT$800', '販售中']) {
      expect(cardText).toContain(text)
    }

    // 換頁失敗會保留舊卡片：新資料還沒寫入前不得又出現破圖
    let rejectPage!: (reason: unknown) => void
    vi.mocked(eventsApi.getEvents).mockReturnValueOnce(new Promise((_, reject) => { rejectPage = reject }))
    wrapper.findComponent({ name: 'ElPagination' }).vm.$emit('current-change', 2)
    await flushPromises()
    expect(posterSources(wrapper)).toEqual([POSTER_B])
    rejectPage(new ApiError(500, null))
    await flushPromises()
    expect(posterSources(wrapper)).toEqual([POSTER_B])

    await wrapper.get('.load-retry').trigger('click')
    await flushPromises()
    expect(posterSources(wrapper)).toEqual([POSTER_A, POSTER_B])

    await failPosterA()
    wrapper.findComponent({ name: 'ElPagination' }).vm.$emit('current-change', 1)
    await flushPromises()
    expect(posterSources(wrapper)).toEqual([POSTER_A, POSTER_B])
  })

  // jsdom 不排版，實際寬度另以瀏覽器量測；這裡守住「沒有截斷」與「允許換行」的宣告。
  it('[BW-CARD-006] mount_WithLongNames_KeepsFullTextAndAllowsWrapping', async () => {
    const title = '長'.repeat(40)
    const venueName = '館'.repeat(40)
    const wrapper = await mountWith(buildEvent({ title, venueName }))

    expect(wrapper.get('.event-card h2').text()).toBe(title)
    expect(wrapper.get('.event-card .venue').text()).toBe(venueName)
    expect(cssRule('.event-card h2')).toContain('overflow-wrap: anywhere')
    expect(cssRule('.event-card .venue')).toContain('overflow-wrap: anywhere')
    const style = pageSource.slice(pageSource.indexOf('<style'))
    expect(style).not.toMatch(/white-space:\s*nowrap|text-overflow|line-clamp/)
  })
})

describe('EventListPage（買家）分頁（public-event-list-pagination）', () => {
  const pageOf = (page: number, count: number, totalCount: number) =>
    buildPage(
      Array.from({ length: count }, (_, i) => buildEvent({ id: `p${page}-${i}`, title: `Event p${page}-${i}` })),
      { page, totalCount },
    )

  function createDeferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  async function changePage(wrapper: ReturnType<typeof mountPage>, page: number) {
    wrapper.findComponent({ name: 'ElPagination' }).vm.$emit('current-change', page)
    await flushPromises()
  }

  // v-loading 關閉後遮罩以 v-show 隱藏、延遲移除 DOM，只能以「存在且可見」判斷。
  function isLoadingMaskVisible(wrapper: ReturnType<typeof mountPage>): boolean {
    const mask = wrapper.find('.event-grid .el-loading-mask')
    return mask.exists() && mask.isVisible()
  }

  const titles = (wrapper: ReturnType<typeof mountPage>) => wrapper.findAll('.event-card h2').map((card) => card.text())

  beforeEach(() => {
    vi.mocked(eventsApi.getEvents).mockReset()
  })

  // 換頁若沒帶頁碼或沒有載入中提示，買家會看到舊內容卻以為已切換。
  it('[BW-LIST-PAGE-001] changePage_WhenTotalExceedsOnePage_RequestsThatPageWithLoadingAndShowsTotal', async () => {
    const second = createDeferred<PagedResult<EventSummary>>()
    vi.mocked(eventsApi.getEvents).mockResolvedValueOnce(pageOf(1, 20, 45)).mockReturnValueOnce(second.promise)
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.find('.el-pagination__total').text()).toContain('45')

    await changePage(wrapper, 2)

    expect(eventsApi.getEvents).toHaveBeenLastCalledWith(2)
    await vi.waitFor(() => expect(isLoadingMaskVisible(wrapper)).toBe(true))
    second.resolve(pageOf(2, 20, 45))
    await flushPromises()
    expect(titles(wrapper)[0]).toBe('Event p2-0')
    await vi.waitFor(() => expect(isLoadingMaskVisible(wrapper)).toBe(false))
  })

  it('[BW-LIST-PAGE-002] mount_WhenTotalFitsOnePage_DoesNotShowPagination', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(pageOf(1, 20, 20))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.findAll('.event-card')).toHaveLength(20)
    expect(wrapper.find('.el-pagination').exists()).toBe(false)
  })

  it('[BW-LIST-PAGE-003] mount_WhenTotalCountIsZero_ShowsEmptyStateWithoutPagination', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(pageOf(1, 0, 0))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('目前沒有活動')
    expect(wrapper.find('.el-pagination').exists()).toBe(false)
  })

  // 活動被刪除或下架使頁數變少時，買家停在超出的頁會看到空白；只重試一次，避免總數持續變動時無限重試。
  it('[BW-LIST-PAGE-004] changePage_WhenPageIsEmptyButTotalPositive_RetriesLastPageOnlyOnce', async () => {
    vi.mocked(eventsApi.getEvents)
      .mockResolvedValueOnce(pageOf(1, 20, 45))
      .mockResolvedValueOnce(pageOf(3, 0, 25))
      .mockResolvedValueOnce(pageOf(2, 5, 25))
    const wrapper = mountPage()
    await flushPromises()

    await changePage(wrapper, 3)

    expect(vi.mocked(eventsApi.getEvents).mock.calls.map((call) => call[0])).toEqual([1, 3, 2])
    expect(titles(wrapper)).toHaveLength(5)
    expect(wrapper.findComponent({ name: 'ElPagination' }).props('currentPage')).toBe(2)
  })

  it('[BW-LIST-PAGE-004b] changePage_WhenRetryPageIsAlsoEmpty_DoesNotRetryAgain', async () => {
    vi.mocked(eventsApi.getEvents)
      .mockResolvedValueOnce(pageOf(1, 20, 45))
      .mockResolvedValueOnce(pageOf(3, 0, 25))
      .mockResolvedValueOnce(pageOf(2, 0, 25))
    const wrapper = mountPage()
    await flushPromises()

    await changePage(wrapper, 3)

    expect(eventsApi.getEvents).toHaveBeenCalledTimes(3)
  })

  // 重試最後一頁的請求也是非同步的；若它在使用者已改選其他頁後才回來，不可覆蓋新結果。
  it('[BW-LIST-PAGE-007b] changePage_WhenStaleResponseArrivesDuringLastPageRetry_DiscardsIt', async () => {
    const slowRetry = createDeferred<PagedResult<EventSummary>>()
    vi.mocked(eventsApi.getEvents)
      .mockResolvedValueOnce(pageOf(1, 20, 45))
      .mockResolvedValueOnce(pageOf(3, 0, 25))
      .mockReturnValueOnce(slowRetry.promise)
      .mockResolvedValueOnce(pageOf(1, 20, 25))
    const wrapper = mountPage()
    await flushPromises()

    await changePage(wrapper, 3)
    await changePage(wrapper, 1)
    slowRetry.resolve(pageOf(2, 5, 25))
    await flushPromises()

    expect(titles(wrapper)[0]).toBe('Event p1-0')
    expect(wrapper.findComponent({ name: 'ElPagination' }).props('currentPage')).toBe(1)
  })

  // 失敗後若頁碼停在新頁而內容仍是舊頁，分頁元件與卡片會不一致。
  it('[BW-LIST-PAGE-005] changePage_WhenRequestFails_RevertsPageKeepsListAndShowsError', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValueOnce(pageOf(1, 20, 45)).mockRejectedValueOnce(new Error('network down'))
    const wrapper = mountPage()
    await flushPromises()

    await changePage(wrapper, 2)

    expect(wrapper.text()).toContain('載入活動列表失敗')
    expect(titles(wrapper)[0]).toBe('Event p1-0')
    expect(wrapper.findAll('.event-card')).toHaveLength(20)
    expect(wrapper.findComponent({ name: 'ElPagination' }).props('currentPage')).toBe(1)
  })

  it('[BW-LIST-PAGE-006] mount_WhenFirstLoadFails_ShowsErrorWithoutListPaginationOrEmptyState', async () => {
    vi.mocked(eventsApi.getEvents).mockRejectedValue(new Error('network down'))

    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('載入活動列表失敗')
    expect(wrapper.find('.event-grid').exists()).toBe(false)
    expect(wrapper.find('.el-pagination').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('目前沒有活動')
  })

  function retryButton(wrapper: ReturnType<typeof mountPage>) {
    return wrapper.findAll('button').find((button) => button.text() === '重試')
  }

  async function clickRetry(wrapper: ReturnType<typeof mountPage>) {
    const button = retryButton(wrapper)
    if (!button) throw new Error('找不到「重試」按鈕')
    await button.trigger('click')
    await flushPromises()
  }

  it('[BW-LIST-RETRY-001] retry_AfterFirstLoadFails_ShowsEventsAndClearsError', async () => {
    vi.mocked(eventsApi.getEvents).mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(pageOf(1, 20, 20))
    const wrapper = mountPage()
    await flushPromises()

    await clickRetry(wrapper)

    expect(vi.mocked(eventsApi.getEvents).mock.calls.map((call) => call[0])).toEqual([1, 1])
    expect(wrapper.findAll('.event-card')).toHaveLength(20)
    expect(wrapper.text()).not.toContain('載入活動列表失敗')
    expect(retryButton(wrapper)).toBeUndefined()
  })

  // 失敗後頁碼已退回原頁；重試若查詢原頁，買家要看的那一頁仍然沒有載入。
  it('[BW-LIST-RETRY-002] retry_AfterPageChangeFails_RequestsTheFailedPage', async () => {
    vi.mocked(eventsApi.getEvents)
      .mockResolvedValueOnce(pageOf(1, 20, 45))
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(pageOf(2, 20, 45))
    const wrapper = mountPage()
    await flushPromises()
    await changePage(wrapper, 2)

    await clickRetry(wrapper)

    expect(vi.mocked(eventsApi.getEvents).mock.calls.map((call) => call[0])).toEqual([1, 2, 2])
    expect(titles(wrapper)[0]).toBe('Event p2-0')
    expect(wrapper.findComponent({ name: 'ElPagination' }).props('currentPage')).toBe(2)
  })

  it('[BW-LIST-RETRY-003] retry_WhenRequestFailsAgain_ShowsLatestErrorAndAllowsRetry', async () => {
    vi.mocked(eventsApi.getEvents)
      .mockRejectedValueOnce(new Error('network down'))
      .mockRejectedValueOnce(new ApiError(503, { detail: '服務暫時無法使用' }))
      .mockResolvedValueOnce(pageOf(1, 20, 20))
    const wrapper = mountPage()
    await flushPromises()

    await clickRetry(wrapper)
    expect(wrapper.text()).toContain('服務暫時無法使用')
    expect(wrapper.text()).not.toContain('載入活動列表失敗')

    await clickRetry(wrapper)
    expect(wrapper.findAll('.event-card')).toHaveLength(20)
  })

  // 按鈕要等畫面更新才消失，同一輪的第二次點擊不可再送出請求。
  it('[BW-LIST-RETRY-004] retry_WhenClickedTwice_SendsOneRequest', async () => {
    const pending = createDeferred<PagedResult<EventSummary>>()
    vi.mocked(eventsApi.getEvents).mockRejectedValueOnce(new Error('network down')).mockReturnValue(pending.promise)
    const wrapper = mountPage()
    await flushPromises()
    const button = retryButton(wrapper)?.element as HTMLButtonElement

    button.click()
    button.click()
    await flushPromises()

    expect(eventsApi.getEvents).toHaveBeenCalledTimes(2)
    expect(retryButton(wrapper)).toBeUndefined()
    pending.resolve(pageOf(1, 20, 20))
    await flushPromises()
  })

  // 快速連點兩頁時，較慢回來的舊請求若覆蓋新結果，買家會看到與頁碼不符的內容。
  it('[BW-LIST-PAGE-007] changePage_WhenStaleResponseArrivesLate_DiscardsIt', async () => {
    const slowSecond = createDeferred<PagedResult<EventSummary>>()
    vi.mocked(eventsApi.getEvents)
      .mockResolvedValueOnce(pageOf(1, 20, 90))
      .mockReturnValueOnce(slowSecond.promise)
      .mockResolvedValueOnce(pageOf(3, 20, 90))
    const wrapper = mountPage()
    await flushPromises()

    await changePage(wrapper, 2)
    await changePage(wrapper, 3)
    slowSecond.resolve(pageOf(2, 20, 90))
    await flushPromises()

    expect(titles(wrapper)[0]).toBe('Event p3-0')
    expect(wrapper.findComponent({ name: 'ElPagination' }).props('currentPage')).toBe(3)
    await vi.waitFor(() => expect(isLoadingMaskVisible(wrapper)).toBe(false))
  })

  // 頁碼只存在元件內，不進 URL；從詳情頁回來重新掛載後回到第 1 頁。
  it('[BW-LIST-PAGE-008] mount_AfterLeavingFromLaterPage_StartsAtFirstPage', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValueOnce(pageOf(1, 20, 45)).mockResolvedValueOnce(pageOf(2, 20, 45))
    const first = mountPage()
    await flushPromises()
    await changePage(first, 2)
    first.unmount()
    vi.mocked(eventsApi.getEvents).mockResolvedValueOnce(pageOf(1, 20, 45))

    mountPage()
    await flushPromises()

    expect(eventsApi.getEvents).toHaveBeenLastCalledWith(1)
  })
})

describe('EventListPage（買家）重試後的焦點', () => {
  beforeEach(() => {
    vi.mocked(eventsApi.getEvents).mockReset().mockRejectedValueOnce(new ApiError(500, null))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function mountWithFailedLoad() {
    const wrapper = mount(EventListPage, {
      attachTo: document.body,
      global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } },
    })
    await flushPromises()
    return wrapper
  }

  // 鍵盤使用者按下按鈕時焦點就在按鈕上。
  async function pressRetry(wrapper: ReturnType<typeof mount>) {
    const button = wrapper.find('.load-retry')
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
  }

  it('[BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesNewRetryButton', async () => {
    const wrapper = await mountWithFailedLoad()
    vi.mocked(eventsApi.getEvents).mockRejectedValueOnce(new ApiError(500, null))
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)
    await flushPromises()

    const button = wrapper.find('.load-retry')
    expect(document.activeElement).toBe(button.element)
    expect((button.element as HTMLButtonElement).disabled).toBe(false)
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    wrapper.unmount()
  })

  it('[BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesPageHeading', async () => {
    const wrapper = await mountWithFailedLoad()
    vi.mocked(eventsApi.getEvents).mockResolvedValueOnce(buildPage([buildEvent()]))
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)
    await flushPromises()

    expect(document.activeElement).toBe(wrapper.find('h1').element)
    expect(wrapper.find('h1').attributes('tabindex')).toBe('-1')
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    wrapper.unmount()
  })

  it('[BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere', async () => {
    const wrapper = await mountWithFailedLoad()
    let resolve!: (page: PagedResult<EventSummary>) => void
    vi.mocked(eventsApi.getEvents).mockReturnValueOnce(new Promise((done) => (resolve = done)))
    const other = document.body.appendChild(document.createElement('button'))

    await pressRetry(wrapper)
    other.focus()
    resolve(buildPage([buildEvent()]))
    await flushPromises()

    expect(document.activeElement).toBe(other)
    other.remove()
    wrapper.unmount()
  })
})

describe('EventListPage（買家）載入失敗的既有規則', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEvents).mockReset()
    vi.mocked(eventsApi.getEvents).mockRejectedValue(new Error('network'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function mountWithLoadFailure() {
    const wrapper = mount(EventListPage, { global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } } })
    await flushPromises()
    expect(wrapper.find('.load-error').exists()).toBe(true)
    expect(wrapper.find('.load-retry').exists()).toBe(true)
    return wrapper
  }

  it('loadError_WhenShown_HasNoCloseButton', async () => {
    const wrapper = await mountWithLoadFailure()

    expect(wrapper.text()).toContain('載入活動列表失敗')
    expect(wrapper.find('.load-error .el-alert__close-btn').exists()).toBe(false)
  })

  it('loadError_WhenSixtySecondsPass_DoesNotReloadByItself', async () => {
    await mountWithLoadFailure()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(eventsApi.getEvents).toHaveBeenCalledTimes(1)
  })
})

describe('EventListPage 海報圖片的載入（external-poster-images）', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(eventsApi.getEvents).mockReset()
  })

  it('[BW-POSTER-003] poster_WhenShown_SendsNoReferrer', async () => {
    vi.mocked(eventsApi.getEvents).mockResolvedValue(
      buildPage([buildEvent({ posterUrl: 'https://images.example.com/poster.jpg' })]),
    )
    const wrapper = mountPage()
    await flushPromises()

    const image = wrapper.get('.event-card img')
    expect(image.attributes('referrerpolicy')).toBe('no-referrer')
    // WebKit 在設定 src 當下就發出請求，晚於 src 設定的屬性對該次請求無效。
    const attributeNames = image.element.getAttributeNames()
    expect(attributeNames.indexOf('referrerpolicy')).toBeLessThan(attributeNames.indexOf('src'))
    expect(attributeNames.indexOf('loading')).toBeLessThan(attributeNames.indexOf('src'))
  })
})
