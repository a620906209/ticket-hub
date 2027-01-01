import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, reactive, ref, watch } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import ElementPlus, { ElMessage } from 'element-plus'
import EventDetailPage from './EventDetailPage.vue'
import pageSource from './EventDetailPage.vue?raw'
import * as eventsApi from '../../api/events'
import * as ordersApi from '../../api/orders'
import * as queueApi from '../../api/queue'
import * as captchaApi from '../../api/captcha'
import * as membersApi from '../../api/members'
import QueueWaitingPanel from '../../components/QueueWaitingPanel.vue'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { EventSeat, EventSummary, MemberProfile, QueueStatus, TicketType } from '../../types/apiResponses'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
import { parseCssBlocks } from '../../styles/cssBlocks'

vi.mock('../../api/events')
vi.mock('../../api/orders')
vi.mock('../../api/queue')
vi.mock('../../api/captcha')
vi.mock('../../api/members')

// 確認步驟以 `step` query 區分（order-confirmation-page design.md 決策 1），route 必須可反應，
// push／replace／back 也要真的改 query，元件的 watch 與正規化才會被觸發。
// 只有「同頁、只帶 query」的導覽會改 route；導向登入頁、訂單明細等跨頁導覽只記錄呼叫。
type RouteQuery = Record<string, string>
const EVENT_PATH = '/events/event-1'
const mockRoute = reactive({ params: { id: 'event-1' }, query: {} as RouteQuery, path: EVENT_PATH, fullPath: EVENT_PATH })
let queryHistory: RouteQuery[] = [{}]
let historyIndex = 0

function applyQuery(query: RouteQuery) {
  mockRoute.query = query
  const search = new URLSearchParams(query).toString()
  mockRoute.fullPath = search ? `${EVENT_PATH}?${search}` : EVENT_PATH
}

function getInPageQuery(location: unknown): RouteQuery | null {
  if (typeof location !== 'object' || location === null) return null
  const { path, name, query } = location as { path?: string; name?: string; query?: RouteQuery }
  return path === undefined && name === undefined && query ? { ...query } : null
}

const pushMock = vi.fn(async (location: unknown) => {
  const query = getInPageQuery(location)
  if (!query) return
  queryHistory = [...queryHistory.slice(0, historyIndex + 1), query]
  historyIndex = queryHistory.length - 1
  applyQuery(query)
})
const replaceMock = vi.fn(async (location: unknown) => {
  const query = getInPageQuery(location)
  if (!query) return
  queryHistory[historyIndex] = query
  applyQuery(query)
})
const backMock = vi.fn(() => {
  if (historyIndex === 0) return
  historyIndex -= 1
  applyQuery(queryHistory[historyIndex])
})

// 模擬瀏覽器下一頁：回到前一次 push 的紀錄，不經過元件的任何按鈕。
function browserForward() {
  if (historyIndex >= queryHistory.length - 1) throw new Error('沒有下一頁紀錄')
  historyIndex += 1
  applyQuery(queryHistory[historyIndex])
}

function browserBack() {
  backMock()
}

// 記下最近掛載頁面註冊的離開守衛，測試呼叫它來模擬「離開導覽已開始、頁面尚未卸載」。
let routeLeaveGuard: ((to: unknown) => void) | undefined
// 記下頁面註冊的 afterEach／onError，測試以此模擬「離開導覽失敗、仍停在本頁」。
let afterEachHook: ((to: unknown, from: unknown, failure?: unknown) => void) | undefined
let navigationErrorHook: ((error: unknown, to: unknown) => void) | undefined

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
    back: backMock,
    afterEach: (hook: typeof afterEachHook) => {
      afterEachHook = hook
      return () => {}
    },
    onError: (hook: typeof navigationErrorHook) => {
      navigationErrorHook = hook
      return () => {}
    },
  }),
  onBeforeRouteLeave: (guard: (to: unknown) => void) => {
    routeLeaveGuard = guard
  },
}))

// 真實 vue-router 傳給離開守衛與 afterEach／onError 的 to 是同一個物件；回傳它供測試回報該次導覽失敗。
function startLeavingPage(to: object = { path: '/orders' }) {
  if (!routeLeaveGuard) throw new Error('頁面沒有註冊離開守衛')
  routeLeaveGuard(to)
  return to
}

let testPinia: Pinia

// 每個 describe 自己的 beforeEach 會 mockReset pushMock；Vitest 4 的 mockReset 會還原成 vi.fn 傳入的實作，
// 所以路由紀錄的模擬仍有效。這裡也用 mockReset 而非 mockClear：後者不清改寫過的實作，會漏到下一個測試。
beforeEach(() => {
  queryHistory = [{}]
  historyIndex = 0
  applyQuery({})
  pushMock.mockReset()
  replaceMock.mockReset()
  backMock.mockReset()
  // jsdom 沒有實作 scrollIntoView，自動選位成功後會呼叫。
  Element.prototype.scrollIntoView = () => {}
  testPinia = createPinia()
  setActivePinia(testPinia)
})

let mockIsAuthenticated = true
// 頁面停留期間登入失效時，依登入狀態計算的值要能重新運算。
const authRevision = ref(0)
function invalidateLogin() {
  mockIsAuthenticated = false
  authRevision.value++
}
vi.mock('../../stores/auth', () => ({
  useAuthStore: () => ({
    get isAuthenticated() {
      void authRevision.value
      return mockIsAuthenticated
    },
  }),
}))

// ElInputNumber 的真實實作在 jsdom 下互動較繁瑣，這裡用行為等價的原生 number input 取代，
// 並自行實作限制型（限制輸入不超過 max）行為，比照 EventCreatePage.test.ts 對 ElSelect 的既有取捨。
const ElInputNumberStub = defineComponent({
  props: ['modelValue', 'min', 'max', 'disabled'],
  emits: ['update:modelValue', 'change'],
  template: `<input type="number" :value="modelValue" :min="min" :max="max" :disabled="disabled" @input="onInput" />`,
  methods: {
    onInput(event: Event) {
      let value = (event.target as HTMLInputElement).valueAsNumber
      if (Number.isNaN(value)) value = 0
      if (typeof this.max === 'number' && value > this.max) value = this.max
      if (typeof this.min === 'number' && value < this.min) value = this.min
      this.$emit('update:modelValue', value)
      this.$emit('change', value)
    },
  },
})
const ElSelectStub = {
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue', 'change'],
  template: `<select :value="modelValue" :disabled="disabled" @change="$emit('update:modelValue', $event.target.value); $emit('change', $event.target.value)">
    <slot />
  </select>`,
}
const ElOptionStub = {
  props: ['value', 'label'],
  template: `<option :value="value">{{ label }}</option>`,
}

function buildEvent(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    id: 'event-1',
    title: 'Concert',
    // 固定遠未來：販售狀態依本機時鐘推導，日期一過既有測試會全部變成「已停售」（event-sales-window-web-ui task 3.1）。
    startAtUtc: '2099-12-31T20:00:00Z',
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

function buildSeat(overrides: Partial<EventSeat> = {}): EventSeat {
  return { eventSeatId: 'seat-1', zoneCode: 'A', seatNumber: '1', status: 'Available', rowLabel: null, ...overrides }
}

function buildSeatTicketType(overrides: Partial<TicketType> = {}): TicketType {
  return { id: 'tt-seat-a', zoneCode: 'A', price: 1000, requiresSeat: true, availableQuantity: null, ...overrides }
}

function buildCountTicketType(overrides: Partial<TicketType> = {}): TicketType {
  return { id: 'tt-count-1', zoneCode: '站立區', price: 500, requiresSeat: false, availableQuantity: 10, ...overrides }
}

function buildQueueStatus(overrides: Partial<QueueStatus> = {}): QueueStatus {
  return { status: 'NotJoined', waitingCount: null, queueModeEnabled: true, admissionExpiresAtUtc: null, ...overrides }
}

// 需要斷言焦點的測試才傳 attachTo：jsdom 只有掛在 document 上的元素能取得焦點。
// ElInputNumberStub 不會像真實元件在 min 大於 max 時拋例外；要驗證這類問題的測試須傳 useRealInputNumber。
function mountPage(options: { attachTo?: HTMLElement; useRealInputNumber?: boolean } = {}) {
  return mount(EventDetailPage, {
    attachTo: options.attachTo,
    global: {
      plugins: [ElementPlus, testPinia],
      stubs: {
        ...(options.useRealInputNumber ? {} : { ElInputNumber: ElInputNumberStub }),
        ElSelect: ElSelectStub,
        ElOption: ElOptionStub,
        // vue-router 已整個 mock 掉，以 <a> 呈現 router-link 的目標，供斷言連結位置。
        RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      },
    },
  })
}

function findButtonByText(wrapper: ReturnType<typeof mount>, text: string) {
  const button = wrapper.findAll('button').find((b) => b.text() === text)
  if (!button) throw new Error(`找不到「${text}」按鈕`)
  return button
}

function nextButton(wrapper: ReturnType<typeof mount>) {
  return findButtonByText(wrapper, '下一步')
}

function confirmButton(wrapper: ReturnType<typeof mount>) {
  return findButtonByText(wrapper, '確認訂單')
}

function backToSelectionButton(wrapper: ReturnType<typeof mount>) {
  return findButtonByText(wrapper, '返回改選')
}

function confirmStep(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.confirm-step')
}

function confirmStepError(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.confirm-step .action-error')
}

function noticeCheckbox(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.confirm-step input[type="checkbox"]')
}

// 按「下一步」並勾選注意事項；沒進入確認步驟就直接失敗，避免後續斷言在錯的畫面上假通過。
async function goToConfirmStep(wrapper: ReturnType<typeof mount>) {
  await nextButton(wrapper).trigger('click')
  await flushPromises()
  if (!confirmStep(wrapper).exists()) throw new Error('按「下一步」後沒有進入確認步驟')
  await noticeCheckbox(wrapper).setValue(true)
}

async function confirmOrder(wrapper: ReturnType<typeof mount>) {
  await confirmButton(wrapper).trigger('click')
  await flushPromises()
}

// 送出路徑：「下一步」→ 勾選注意事項 →「確認訂單」。
async function submitOrder(wrapper: ReturnType<typeof mount>) {
  await goToConfirmStep(wrapper)
  await confirmOrder(wrapper)
}

function orderDetailLocation(orderId: string) {
  return { name: 'order-detail', params: { id: orderId } }
}

// 成功下單只以取代紀錄的方式開啟該筆訂單的明細頁（BW-CONFIRM-015）。
function expectOrderPlacedAndOpenedOrderDetail(orderId: string) {
  expect(replaceMock).toHaveBeenCalledTimes(1)
  expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation(orderId))
  // 唯一的 push 是進入確認步驟；成功後不得再 push 任何頁面。
  expect(pushMock.mock.calls).toEqual([[{ query: { step: 'confirm' } }]])
}

// 退回選位步驟一律以 replace 移除 step（BW-CONFIRM-007、008）。
function expectReplacedToSelectionStep() {
  expect(replaceMock).toHaveBeenCalledWith({ query: {} })
  expect(mockRoute.query.step).toBeUndefined()
}

function quickPickButton(wrapper: ReturnType<typeof mount>) {
  const button = wrapper.findAll('button').find((b) => b.text() === '自動選位')
  if (!button) throw new Error('找不到「自動選位」按鈕')
  return button
}

function retryButton(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('button').find((button) => button.text() === '重試')
}

async function clickRetry(wrapper: ReturnType<typeof mount>) {
  await findButtonByText(wrapper, '重試').trigger('click')
  await flushPromises()
}

// 錯誤位置一律同時斷言「出現在應有的位置」與「不出現在另一個位置」（purchase-flow-ux design.md 決策 6）。
function actionError(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.checkout-bar .action-error')
}

function pageError(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.page-error')
}

function checkoutSeatList(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('.checkout-seat-list')
}

function selectedSeatCount(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('.seat-btn.selected').length
}

function zoneToggle(wrapper: ReturnType<typeof mount>, zoneCode: string) {
  const toggle = wrapper.findAll('.zone-block h3 button').find((b) => b.text().startsWith(`${zoneCode} 區`))
  if (!toggle) throw new Error(`找不到 ${zoneCode} 區的標題按鈕`)
  return toggle
}

function zoneGrid(wrapper: ReturnType<typeof mount>, zoneCode: string) {
  return wrapper.find(`.seat-grid[aria-label="${zoneCode} 區座位"]`)
}

// 兩個以上的分區預設收合，買家要先展開才看得到座位；測試照實際操作先展開。
async function expandZone(wrapper: ReturnType<typeof mount>, zoneCode: string) {
  await zoneToggle(wrapper, zoneCode).trigger('click')
  expect(zoneGrid(wrapper, zoneCode).isVisible()).toBe(true)
}

function countInputFor(wrapper: ReturnType<typeof mount>, ticketTypeName: string) {
  const row = wrapper.findAll('.count-ticket-row').find((r) => r.text().includes(ticketTypeName))
  if (!row) throw new Error(`找不到計數票種列：${ticketTypeName}`)
  return row.find('input[type="number"]')
}

describe('EventDetailPage 座位選購（既有行為的基礎測試覆蓋）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
  })

  it('選擇可售座位並成功下單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-seat-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' }])
    expectOrderPlacedAndOpenedOrderDetail('order-seat-1')
  })

  it('[BW-DETAIL-004] 下單時座位已被搶先鎖定：顯示錯誤、移除該座位、重新整理資料', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValueOnce([buildSeat()]).mockResolvedValue([buildSeat({ status: 'Held' })])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    expect(wrapper.text()).toContain('A 區 1 號已無法購買，已從選擇中移除')
    expect(wrapper.text()).toContain('已選 0 個座位')
    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEvents).not.toHaveBeenCalled()
  })

  it('下單時因換發失敗回傳 401：導向登入頁，保留已選座位/計數輸入，不重新呼叫查詢 API', async () => {
    // 活動詳情頁是公開頁（路由沒有 requiresAuth），App.vue 的全域 401 watcher 只在
    // requiresAuth/requiresAdmin 的路由才會導頁，不會處理這裡的登入失效，必須由元件自己
    // 攔截 401 並導向登入頁；且 401 分支不應執行 loadData()／clearSelections()——
    // 只驗證「有導頁、沒顯示下單失敗文字」不足以防止未來有人誤把這兩個呼叫放回 401 分支，
    // 必須直接斷言選購狀態還在、查詢 API 沒有被重新呼叫。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(401, { detail: 'unauthorized' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    await submitOrder(wrapper)

    // redirect 不帶 step：登入後回到選位步驟，而不是被正規化掉的確認步驟網址（BW-CONFIRM-009）。
    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
    expect(wrapper.text()).not.toContain('下單失敗')
    browserBack()
    await flushPromises()
    expect(wrapper.text()).toContain('已選 1 個座位、2 張計數票券')
    expect(eventsApi.getEventById).toHaveBeenCalledTimes(1)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
  })

  it('已選座位數達到每筆訂單限購張數，無法再選新座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 1 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const seatButtons = wrapper.findAll('.seat-btn')
    await seatButtons[0].trigger('click')
    await seatButtons[1].trigger('click')

    expect(wrapper.text()).toContain('這個活動每筆訂單最多購買 1 張')
    expect(wrapper.text()).toContain('已選 1 個座位')
  })

  it('活動未設定限購張數，可選任意數量座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const seatButtons = wrapper.findAll('.seat-btn')
    await seatButtons[0].trigger('click')
    await seatButtons[1].trigger('click')

    expect(wrapper.text()).toContain('已選 2 個座位')
  })

  // 自動選位只填入已選清單、不直接下單（purchase-flow-ux 決策 3）：買家要先看到抽到哪些座位，
  // 由買家自己按「確認訂單」才建立訂單，避免抽到不想要的座位就被持有。
  // 後端不保證座位順序（event-management spec）；2026-10-13 走查時同區座位亂序、找不到想要的位置。
  // 刻意用 2／10 驗證是數字自然排序而不是字串排序（字串排序會得到 1、10、2）。
  it('seatGrid_WhenApiReturnsSeatsUnordered_ShowsEachZoneInNaturalSeatOrder', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'a-10', seatNumber: '10', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'b-2', seatNumber: '2', zoneCode: 'B' }),
      buildSeat({ eventSeatId: 'a-2', seatNumber: '2', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'a-1', seatNumber: '1', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'b-1', seatNumber: '1', zoneCode: 'B' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const renderedSeatIds = wrapper.findAll('.seat-btn').map((button) => button.attributes('data-seat-id'))
    expect(renderedSeatIds).toEqual(['a-1', 'a-2', 'a-10', 'b-1', 'b-2'])
  })

  it('[BW-QUICK-001] 區域隨選：維持預設「全部區域」，抽出座位填入已選清單，由買家送出訂單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2', zoneCode: 'B' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }),
      buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' }),
    ])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(selectedSeatCount(wrapper)).toBe(1)
    expect(wrapper.text()).toContain('已選 1 個座位')
    // 抽選是隨機的，只能確認抽到兩區之一，且送出的就是已選清單上顯示的那一席。
    const seatIdByLabel: Record<string, string> = { 'A-1': 'seat-1', 'B-2': 'seat-2' }
    const pickedLabel = checkoutSeatList(wrapper).text()
    expect(Object.keys(seatIdByLabel)).toContain(pickedLabel)

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    const selections = vi.mocked(ordersApi.placeOrder).mock.calls[0][0]
    expect(selections.map((s) => s.eventSeatId)).toEqual([seatIdByLabel[pickedLabel]])
    expectOrderPlacedAndOpenedOrderDetail('order-1')
  })

  it('[BW-QUICK-003] 自動選位後手動取消其中一個座位，送出的請求不包含該座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
      buildSeat({ eventSeatId: 'seat-3', seatNumber: '3' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.quick-pick input[type="number"]').setValue(2)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(selectedSeatCount(wrapper)).toBe(2)

    const cancelledSeat = wrapper.findAll('.seat-btn.selected')[0]
    const cancelledSeatId = ['seat-1', 'seat-2', 'seat-3'][
      wrapper.findAll('.seat-btn').findIndex((b) => b.element === cancelledSeat.element)
    ]
    await cancelledSeat.trigger('click')
    expect(selectedSeatCount(wrapper)).toBe(1)

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    const selections = vi.mocked(ordersApi.placeOrder).mock.calls[0][0]
    expect(selections).toHaveLength(1)
    expect(selections.map((s) => s.eventSeatId)).not.toContain(cancelledSeatId)
  })

  it('[BW-QUICK-002] 區域隨選：指定單一分區時，只從該分區抽出座位，不會選到其他分區', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-a1', seatNumber: '1', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'seat-a2', seatNumber: '2', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'seat-b1', seatNumber: '1', zoneCode: 'B' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }),
      buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' }),
    ])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.quick-pick select').setValue('A')
    await wrapper.find('.quick-pick input[type="number"]').setValue(2)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(selectedSeatCount(wrapper)).toBe(2)
    expect(checkoutSeatList(wrapper).text()).toContain('A-1')
    expect(checkoutSeatList(wrapper).text()).toContain('A-2')
    expect(checkoutSeatList(wrapper).text()).not.toContain('B-')

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    const selections = vi.mocked(ordersApi.placeOrder).mock.calls[0][0]
    expect(selections).toHaveLength(2)
    expect(selections.every((s) => s.eventSeatId === 'seat-a1' || s.eventSeatId === 'seat-a2')).toBe(true)
    expectOrderPlacedAndOpenedOrderDetail('order-1')
  })

  it('區域隨選：分區有可售座位但沒有對應的座位制票種時，不出現在分區選單與抽選池中，也不會縮減數量後下單', async () => {
    // B 區有座位，但故意不建立對應的票種——buildSelection() 對這種座位會回傳 null。
    // 若 zoneOptions／candidates 沒有排除這種分區，要求 2 張時仍可能只抽到 1 張有效座位就直接送出。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-a1', seatNumber: '1', zoneCode: 'A' }),
      buildSeat({ eventSeatId: 'seat-b1', seatNumber: '1', zoneCode: 'B' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' })])
    const wrapper = mountPage()
    await flushPromises()

    const zoneSelect = wrapper.find('.quick-pick select')
    const optionValues = zoneSelect.findAll('option').map((o) => o.attributes('value'))
    expect(optionValues).not.toContain('B')

    await wrapper.find('.quick-pick input[type="number"]').setValue(2)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    // 全部區域下候選只有 A 區這 1 個有效座位，要求 2 張應該擋下、不呼叫下單 API，
    // 不能只抽到 1 張（因為誤把 B 區座位也算進候選池）就直接送出。
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('目前沒有足夠的可售座位')
    expect(wrapper.text()).toContain('已選 0 個座位')
  })

  it('區域隨選張數超過可售座位或限購剩餘額度時，顯示錯誤、不呼叫下單 API', async () => {
    // 限購 1 張，先手動選滿額度，讓區域隨選當下的剩餘額度為 0，觸發「張數超過剩餘額度」分支。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 1 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('這個活動每筆訂單最多購買 1 張')
  })

  it('區域隨選要求數量超過可售座位數時（未設限購），顯示錯誤、不靜默縮減張數送出', async () => {
    // 沒有限購張數，只有 2 個可售座位，但要求 5 張——不能靜默縮成 2 張直接下單，
    // 買家要求的數量跟實際送出的訂單張數不一致是錯的，必須擋下並提示，完全不呼叫下單 API。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const quickPickCountInput = wrapper.find('.quick-pick input[type="number"]')
    await quickPickCountInput.setValue(5)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('目前沒有足夠的可售座位')
    expect(wrapper.text()).toContain('已選 0 個座位')
  })

  it('[BW-QUICK-001] 連續使用自動選位：只從尚未選取的座位抽出，不會重複加入同一個座位', async () => {
    // 若候選集合沒有排除已選座位，第二次抽選可能抽到已選的座位，實際新增的張數就會少於買家要求的張數。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
      buildSeat({ eventSeatId: 'seat-3', seatNumber: '3' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const quickPickCountInput = wrapper.find('.quick-pick input[type="number"]')
    await quickPickCountInput.setValue(2)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(selectedSeatCount(wrapper)).toBe(2)

    await quickPickCountInput.setValue(1)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(selectedSeatCount(wrapper)).toBe(3)
    expect(wrapper.text()).toContain('已選 3 個座位')
    expect(checkoutSeatList(wrapper).text().split('、').sort()).toEqual(['A-1', 'A-2', 'A-3'])

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(selectedSeatCount(wrapper)).toBe(3)
    expect(actionError(wrapper).text()).toContain('目前沒有足夠的可售座位')
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  it('[BW-FLOW-007] 手動點選座位成功不清除結帳列的既有錯誤（只有「自動選位」與「下一步」會清除）', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.quick-pick input[type="number"]').setValue(5)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(actionError(wrapper).text()).toContain('目前沒有足夠的可售座位')

    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await flushPromises()

    expect(selectedSeatCount(wrapper)).toBe(1)
    expect(actionError(wrapper).text()).toContain('目前沒有足夠的可售座位')
    expect(pageError(wrapper).exists()).toBe(false)
  })

  it('未登入使用區域隨選：導向登入頁，不進行任何選位或下單動作', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  it('[BW-TAB-007] 下單時登入的帳號已變更：顯示訊息，不視為結果不明也不導向登入頁', async () => {
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const detail = '登入的帳號已變更，請確認目前帳號後重新操作。'
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(
      new ApiError(503, { status: 503, title: 'SessionAccountChanged', detail }),
    )
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(wrapper.text()).toContain(detail)
    expect(wrapper.text()).not.toContain('未收到下單結果')
    expect(pushMock.mock.calls).not.toContainEqual([expect.objectContaining({ path: '/login' })])
  })
})

describe('EventDetailPage 純計數票種購買（本次新增）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([])
  })

  it('未登入嘗試調整計數購買數量：立即導向登入頁，不套用該次變更', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(3)

    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
    // 用「已選 X 個座位、Y 張計數票券」摘要文字驗證 countQuantities 真的沒被寫入，
    // 不直接讀 stub 的 DOM value——Vue 對「值沒變」的 prop 不會強制重新 patch input.value，
    // 讀取被攔截元件自己的 DOM 屬性驗證不出真正有沒有寫入 state。
    expect(wrapper.text()).toContain('已選 0 個座位、0 張計數票券')
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  it('純計數票種輸入購買數量並成功下單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-count-1' })
    const wrapper = mountPage()
    await flushPromises()

    await countInputFor(wrapper, '站立區').setValue(3)
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 3 }])
    expectOrderPlacedAndOpenedOrderDetail('order-count-1')
  })

  it('混合座位選購與純計數購買並成功下單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-mixed-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([
      { eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' },
      { eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 2 },
    ])
    expectOrderPlacedAndOpenedOrderDetail('order-mixed-1')
  })

  it('純計數購買數量達到每筆訂單限購張數：輸入元件限制上限，不顯示提示訊息（限制型，與可售總量的互動模式一致）', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click') // 已選 1 張，剩餘額度 1
    const input = countInputFor(wrapper, '站立區')
    await input.setValue(5) // 嘗試超過剩餘額度

    expect((input.element as HTMLInputElement).value).toBe('1')
    expect(wrapper.text()).not.toContain('已達每筆訂單限購張數')
  })

  it('計數輸入元件限制數量不得超過可售總量（限制型，不呈現為錯誤狀態）', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 3 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(10)

    expect((input.element as HTMLInputElement).value).toBe('3')
    expect(wrapper.find('.el-form-item__error').exists()).toBe(false)
  })

  it('純計數票種可售總量為 0：輸入框上限為 0，顯示「已售完」', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 0 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(5)

    expect(wrapper.text()).toContain('已選 0 個座位、0 張計數票券')
    expect(wrapper.text()).toContain('已售完')
  })

  // 可售總量小於系統上限 50 時以可售總量為上限；大於 50 的分支見 [BW-ORDER-LIMIT-004]。
  it('[BW-ORDER-013] countInput_WhenNoEventLimitAndStockBelowFifty_ClampsToStock', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 5 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(100)

    expect((input.element as HTMLInputElement).value).toBe('5')
  })

  it('計數購買數量為 0 時不送出對應項目', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildCountTicketType({ id: 'tt-count-a', zoneCode: '站立區A' }),
      buildCountTicketType({ id: 'tt-count-b', zoneCode: '站立區B' }),
    ])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await countInputFor(wrapper, '站立區A').setValue(2)
    // 站立區B 維持 0，不輸入
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: null, ticketTypeId: 'tt-count-a', quantity: 2 }])
  })

  it('[BW-CONFIRM-012][BW-ORDER-015] nextStep_WhenTotalExceedsLimit_ShowsErrorInCheckoutBarAndStays', async () => {
    // 選座位與計數輸入在同一個同步區段內完成（未等待中間 re-render），
    // 計數輸入框當下的 max 還沒反映剛選的座位，才能製造出合計超過限購的狀態。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const countInput = countInputFor(wrapper, '站立區').element as HTMLInputElement
    ;(wrapper.find('.seat-btn').element as HTMLButtonElement).click()
    countInput.value = '2'
    countInput.dispatchEvent(new Event('input'))
    await flushPromises()
    // 確認輸入沒有被夾住，否則下方斷言會在未超量的情況下假通過。
    expect(wrapper.find('.checkout-bar').text()).toContain('已選 1 個座位、2 張計數票券')

    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(pushMock).not.toHaveBeenCalled()
    expect(replaceMock).not.toHaveBeenCalled()
    expect(mockRoute.query.step).toBeUndefined()
    expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 2 張')
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })

  it('已輸入純計數購買數量時，區域隨選的剩餘額度隨之減少', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await countInputFor(wrapper, '站立區').setValue(2) // 用滿限購額度

    const quickPickCountInput = wrapper.find('.quick-pick input[type="number"]')
    await quickPickCountInput.setValue(1)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('每筆訂單最多購買 2 張')
  })

  it('純計數票種不會出現在區域隨選的分區選單與抽選池中', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat({ zoneCode: 'A' })])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType({ zoneCode: 'A' }),
      buildCountTicketType({ zoneCode: '站立區' }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    const zoneSelect = wrapper.find('.quick-pick select')
    const optionValues = zoneSelect.findAll('option').map((o) => o.text())
    expect(optionValues.some((label) => label.includes('站立區'))).toBe(false)
  })

  it('純計數票種的名稱跟座位分區同名時，不會覆寫座位分區的票種對照，座位下單仍組出正確的座位制票種 Id', async () => {
    // 計數票種的 zoneCode 只是自由顯示名稱，這裡刻意跟座位分區同名（都是 'A'），
    // 且刻意排在陣列後面模擬「後蓋前」的順序，驗證座位選購不會被純計數票種的 id 覆寫掉。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat({ zoneCode: 'A' })])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType({ id: 'tt-seat-a', zoneCode: 'A' }),
      buildCountTicketType({ id: 'tt-count-a', zoneCode: 'A' }),
    ])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' }])
  })

  it('[BW-QUICK-008] 自動選位後與已輸入的計數購買合併送出', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await countInputFor(wrapper, '站立區').setValue(2)
    const quickPickCountInput = wrapper.find('.quick-pick input[type="number"]')
    await quickPickCountInput.setValue(1)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(selectedSeatCount(wrapper)).toBe(1)
    expect(checkoutSeatList(wrapper).text()).toBe('A-1')
    expect(wrapper.text()).toContain('已選 1 個座位、2 張計數票券')

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([
      { eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' },
      { eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 2 },
    ])
    expectOrderPlacedAndOpenedOrderDetail('order-1')
  })

  it('已手動選取座位佔用額度後，計數購買輸入上限隨之減少', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType(),
      buildCountTicketType({ availableQuantity: 10 }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    const input = countInputFor(wrapper, '站立區')
    await input.setValue(5)

    expect((input.element as HTMLInputElement).value).toBe('1')
  })
})

// 活動未設限購時套用系統上限 50；限購大於 50 的既有活動同樣以 50 計（frontend-order-limit-hints design 決策 1）。
describe('EventDetailPage 系統上限 50（frontend-order-limit-hints）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([])
  })

  function buildSeats(count: number): EventSeat[] {
    return Array.from({ length: count }, (_, index) =>
      buildSeat({ eventSeatId: `seat-${index + 1}`, seatNumber: String(index + 1) }),
    )
  }

  function limitHint(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.limit-hint')
  }

  function quickPickCountInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.quick-pick input[type="number"]')
  }

  it('[BW-ORDER-005] seatClick_WhenNoEventLimitAndFiftySelected_BlocksWithFiftyMessage', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats(51))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    const seatButtons = wrapper.findAll('.seat-btn')
    for (const seatButton of seatButtons.slice(0, 50)) {
      await seatButton.trigger('click')
    }
    // 前 50 個不受限：若這裡就被擋，下方「第 51 個被擋」的斷言就沒有意義。
    expect(wrapper.text()).toContain('已選 50 個座位')
    expect(actionError(wrapper).exists()).toBe(false)

    await seatButtons[50].trigger('click')

    expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 50 張')
    expect(wrapper.text()).toContain('已選 50 個座位')
    expect(selectedSeatCount(wrapper)).toBe(50)
  })

  it('[BW-ORDER-LIMIT-001] limitHint_WhenNoEventLimit_ShowsSystemLimit', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    expect(limitHint(wrapper).text()).toBe('每筆訂單限購 50 張')
  })

  it('[BW-ORDER-LIMIT-002] limitHint_WhenEventLimitBelowSystemLimit_ShowsEventLimit', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 3 }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 10 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(10)

    expect(limitHint(wrapper).text()).toBe('每筆訂單限購 3 張（已選滿）')
    expect((input.element as HTMLInputElement).value).toBe('3')
  })

  it('[BW-ORDER-LIMIT-003] eventLimitAboveSystemLimit_ShowsAndEnforcesFifty', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 80 }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 100 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(80)

    expect(limitHint(wrapper).text()).toBe('每筆訂單限購 50 張（已選滿）')
    expect((input.element as HTMLInputElement).value).toBe('50')
    expect(actionError(wrapper).exists()).toBe(false)
    expect(pageError(wrapper).exists()).toBe(false)
  })

  it('[BW-ORDER-LIMIT-004] countInput_WhenNoEventLimit_ClampsToFifty', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType({ availableQuantity: 80 })])
    const wrapper = mountPage()
    await flushPromises()

    const input = countInputFor(wrapper, '站立區')
    await input.setValue(100)

    expect((input.element as HTMLInputElement).value).toBe('50')
    expect(wrapper.text()).not.toContain('已達每筆訂單限購張數')
    expect(wrapper.text()).not.toContain('最多購買')
  })

  it('[BW-ORDER-LIMIT-005] nextStep_WhenNoEventLimitAndTotalExceedsFifty_ShowsErrorAndStays', async () => {
    // 比照 [BW-CONFIRM-012]：選座位與計數輸入在同一個同步區段完成，計數輸入框的 max 還沒反映剛選的座位。
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType(),
      buildCountTicketType({ availableQuantity: 60 }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    const countInput = countInputFor(wrapper, '站立區').element as HTMLInputElement
    ;(wrapper.find('.seat-btn').element as HTMLButtonElement).click()
    countInput.value = '50'
    countInput.dispatchEvent(new Event('input'))
    await flushPromises()
    // 確認合計真的是 51，否則下方斷言會在未超量的情況下假通過。
    expect(wrapper.find('.checkout-bar').text()).toContain('已選 1 個座位、50 張計數票券')

    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(pushMock).not.toHaveBeenCalled()
    expect(mockRoute.query.step).toBeUndefined()
    expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 50 張')
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })

  it('[BW-ORDER-LIMIT-006] quickPick_WhenNoEventLimitAndCountExceedsRemaining_ShowsErrorWithoutSelecting', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: null }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats(60))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType(),
      buildCountTicketType({ availableQuantity: 60 }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    await quickPickCountInput(wrapper).setValue(100)
    expect((quickPickCountInput(wrapper).element as HTMLInputElement).value).toBe('50')

    await quickPickCountInput(wrapper).setValue(30)
    await countInputFor(wrapper, '站立區').setValue(30)
    // 剩餘額度已降為 20，但已填入的區域隨選張數不會被改寫；若這裡不是 30，下方斷言就沒測到送出前的額度檢查。
    expect((quickPickCountInput(wrapper).element as HTMLInputElement).value).toBe('30')

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 50 張')
    expect(selectedSeatCount(wrapper)).toBe(0)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })
})

describe('EventDetailPage 熱門搶購模式排隊（本次新增）', () => {
  function joinQueueButton(wrapper: ReturnType<typeof mount>) {
    const button = wrapper.findAll('button').find((b) => b.text() === '加入排隊')
    if (!button) throw new Error('找不到「加入排隊」按鈕')
    return button
  }

  // 加入排隊區塊裡唯一的純文字輸入欄位（驗證碼輸入），比照 LoginPage/RegisterPage 測試的既有選法。
  function captchaAnswerInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('input[type="text"]')
  }

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('BW-QUEUE-001：進入熱門搶購模式活動且尚未加入排隊，顯示加入排隊操作、不開放選位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 0 }))
    vi.mocked(queueApi.joinQueue).mockResolvedValue({ id: 'entry-1' })
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('加入排隊')
    expect(wrapper.find('.seat-btn').exists()).toBe(false)

    // 驗證碼為必填欄位，先填寫再點擊「加入排隊」，否則若前端做必填驗證會卡在原地送不出去（7.3a）。
    await captchaAnswerInput(wrapper).setValue('TEST')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(queueApi.joinQueue).toHaveBeenCalledWith('event-1', 'captcha-token-1', 'TEST')
    expect(wrapper.text()).toContain('排隊中')
  })

  // CAPTCHA-BW-QUEUE-001：尚未加入排隊時顯示驗證碼圖片與輸入欄位。
  it('CAPTCHA-BW-QUEUE-001：尚未加入排隊時顯示驗證碼圖片與輸入欄位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('img[alt="驗證碼圖片"]').exists()).toBe(true)
    expect(captchaAnswerInput(wrapper).exists()).toBe(true)
  })

  // CAPTCHA-BW-QUEUE-002：驗證碼錯誤時，MUST 同時滿足以下四項，缺一不可。
  it('CAPTCHA-BW-QUEUE-002：驗證碼錯誤時顯示提示、清空輸入並自動換發、停留原畫面、不開放選位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockRejectedValue(
      new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤或已逾時，請重新取得驗證碼。' }),
    )
    const wrapper = mountPage()
    await flushPromises()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })

    await captchaAnswerInput(wrapper).setValue('WRONG')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    // ①顯示驗證碼錯誤提示
    expect(wrapper.text()).toContain('驗證碼錯誤或已逾時，請重新取得驗證碼。')
    // ②自動呼叫 GET /api/captcha 換取新驗證碼並清空舊有輸入欄位
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')
    // ③停留在尚未加入排隊的畫面
    expect(wrapper.text()).toContain('加入排隊')
    // ④選位與計數購票操作入口仍不開放
    expect(wrapper.find('.seat-btn').exists()).toBe(false)
  })

  // CAPTCHA-BW-005／006：GET /api/captcha 載入或刷新失敗時顯示提示、停用加入排隊按鈕，
  // 不清空/重新整理座位與票種資料。
  it('GET /api/captcha 初次載入失敗時顯示提示、停用加入排隊按鈕，不重新整理座位票種資料', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockRejectedValue(new Error('network error'))
    const wrapper = mountPage()

    await flushPromises()

    expect(wrapper.text()).toContain('系統暫時無法取得驗證碼，請稍後再試')
    expect(joinQueueButton(wrapper).attributes('disabled')).toBeDefined()
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
  })

  it('BW-QUEUE-002：排隊中顯示等待畫面與前方等待人數，停用選位/計數/區域隨選，並定期輪詢狀態', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 3 }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('排隊中')
    expect(wrapper.text()).toContain('目前前方還有 3 人等待')
    expect(wrapper.find('.seat-btn').exists()).toBe(false)
    expect(wrapper.findAll('button').some((b) => b.text() === '自動選位')).toBe(false)

    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(2)
  })

  // 只有 placeholder 時，螢幕閱讀器與語音輸入找不到欄位名稱，開始輸入後提示也會消失。
  it('BW-QUEUE-A11Y-001：加入排隊的驗證碼欄位有關聯且可見的標籤「驗證碼輸入」', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    const wrapper = mountPage()
    await flushPromises()

    const labels = Array.from((captchaAnswerInput(wrapper).element as HTMLInputElement).labels ?? [])
    expect(labels.map((label) => label.textContent?.trim())).toEqual(['驗證碼輸入'])
    expect(labels[0].classList.contains('visually-hidden')).toBe(false)
    expect(wrapper.find('label[for="queue-captcha-answer"]').isVisible()).toBe(true)
  })

  function queueAnnouncement(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.queue-announcement')
  }

  // 朗讀區域必須先存在、內容後變動才會被念出，因此驗證的是「同一個元素」的內容變化。
  it('BW-QUEUE-A11Y-002：加入排隊後，原本就存在的朗讀區域改為前方等待人數', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
      .mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 12 }))
    vi.mocked(queueApi.joinQueue).mockResolvedValue({ id: 'entry-1' })
    const wrapper = mountPage()
    await flushPromises()

    expect(queueAnnouncement(wrapper).exists()).toBe(true)
    expect(queueAnnouncement(wrapper).attributes('role')).toBe('status')
    expect(queueAnnouncement(wrapper).text()).toBe('')
    const regionBeforeJoin = queueAnnouncement(wrapper).element
    expect(regionBeforeJoin.closest('[aria-hidden="true"]')).toBeNull()

    await captchaAnswerInput(wrapper).setValue('TEST')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(queueAnnouncement(wrapper).element).toBe(regionBeforeJoin)
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 12 人等待')
  })

  // 每 5 秒查詢一次，若每次都朗讀，買家幾乎聽不到頁面其他內容。
  it('BW-QUEUE-A11Y-003：等待期間畫面人數每次更新，朗讀內容至少間隔 30 秒才更新', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    let waitingCount = 100
    vi.mocked(queueApi.getMyQueueStatus).mockImplementation(() =>
      Promise.resolve(buildQueueStatus({ status: 'Waiting', waitingCount: waitingCount-- })),
    )
    const wrapper = mountPage()
    await flushPromises()
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 100 人等待')

    await vi.advanceTimersByTimeAsync(25_000)
    expect(wrapper.find('.queue-waiting-panel').text()).toContain('目前前方還有 95 人等待')
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 100 人等待')

    await vi.advanceTimersByTimeAsync(5_000)
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 94 人等待')

    await vi.advanceTimersByTimeAsync(25_000)
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 94 人等待')
  })

  it('BW-QUEUE-A11Y-006：系統時間往回調整後，朗讀內容仍在 30 秒後更新', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    let waitingCount = 100
    vi.mocked(queueApi.getMyQueueStatus).mockImplementation(() =>
      Promise.resolve(buildQueueStatus({ status: 'Waiting', waitingCount: waitingCount-- })),
    )
    const wrapper = mountPage()
    await flushPromises()
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 100 人等待')

    vi.setSystemTime(Date.now() - 3_600_000)
    await vi.advanceTimersByTimeAsync(30_000)

    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 94 人等待')
    vi.useRealTimers()
  })

  it('BW-QUEUE-A11Y-004：不再等待時清空朗讀內容；再次排隊時立即朗讀新的人數', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 1 }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Admitted' }))
      .mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 8 }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = mountPage()
    await flushPromises()
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 1 人等待')

    await vi.advanceTimersByTimeAsync(5_000)
    expect(queueAnnouncement(wrapper).text()).toBe('')

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)
    expect(queueAnnouncement(wrapper).text()).toBe('排隊中，目前前方還有 8 人等待')
  })

  it('BW-QUEUE-A11Y-005：伺服器未回傳等待人數時，朗讀內容為「排隊中」', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: null }))
    const wrapper = mountPage()
    await flushPromises()

    expect(queueAnnouncement(wrapper).text()).toBe('排隊中')
  })

  it('BW-QUEUE-003：排隊狀態由 Waiting 轉為 Admitted 後，停止輪詢並開放選位與下單', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 1 }))
      .mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.text()).toContain('排隊中')

    await vi.advanceTimersByTimeAsync(5000)

    expect(wrapper.text()).not.toContain('排隊中')
    expect(wrapper.find('.seat-btn').exists()).toBe(true)

    const callCountAfterAdmitted = vi.mocked(queueApi.getMyQueueStatus).mock.calls.length
    await vi.advanceTimersByTimeAsync(10000)
    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(callCountAfterAdmitted)
  })

  it('BW-QUEUE-004：下單時排隊資格已逾時（403 + QueueAdmissionRequired），導回排隊等待畫面，不清空已選座位、不重新整理座位票種資料', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Admitted' }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 2 }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('下單失敗')
    expect(wrapper.text()).toContain('排隊中')
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
  })

  // 驗證碼為一次性：加入成功後若沿用舊 token，排隊資格逾時後重新加入必定被後端以 CaptchaInvalid 拒絕，
  // 使用者等於被迫多失敗一次。此測試確保重新出現加入畫面時一定換發新驗證碼、且不殘留上次輸入的答案。
  it('加入排隊成功後資格逾時再次出現加入畫面：換發新驗證碼、清空舊答案，重新加入使用新 token', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Admitted' }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Expired' }))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 0 }))
    vi.mocked(queueApi.joinQueue).mockResolvedValue({ id: 'entry-1' })
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = mountPage()
    await flushPromises()

    await captchaAnswerInput(wrapper).setValue('FIRST')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })
    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(wrapper.find('img[alt="驗證碼圖片"]').attributes('src')).toContain('base64-image-2')
    expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')

    await captchaAnswerInput(wrapper).setValue('SECOND')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(queueApi.joinQueue).toHaveBeenLastCalledWith('event-1', 'captcha-token-2', 'SECOND')
  })

  it('加入排隊成功但狀態仍為 NotJoined（加入畫面持續顯示）：立即換發新驗證碼並清空答案', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockResolvedValue({ id: 'entry-1' })
    const wrapper = mountPage()
    await flushPromises()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })

    await captchaAnswerInput(wrapper).setValue('FIRST')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(wrapper.find('img[alt="驗證碼圖片"]').attributes('src')).toContain('base64-image-2')
    expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')
  })

  // 後端可能在驗證碼已消耗後才因其他原因失敗，前端無從分辨，必須一律換發，否則下一次送出必定 CaptchaInvalid。
  it('加入排隊因非驗證碼錯誤失敗：顯示錯誤、換發新驗證碼並清空答案', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockRejectedValue(
      new ApiError(409, { status: 409, title: 'Conflict', detail: '活動目前未開啟熱門搶購模式' }),
    )
    const wrapper = mountPage()
    await flushPromises()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })

    await captchaAnswerInput(wrapper).setValue('RIGHT')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('活動目前未開啟熱門搶購模式')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')
  })

  it('BW-QUEUE-005：下單因請求頻率限制被拒絕（429），停在確認步驟顯示提示、不清空已選內容、不重新整理資料', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(replaceMock).not.toHaveBeenCalled()
    expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')
    expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
  })

  it('BW-QUEUE-006：其他語意的 403（title 不是 QueueAdmissionRequired）沿用一般失敗處理，不導向排隊等待畫面', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'Forbidden', detail: '非本人操作' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    // 沿用一般失敗處理：顯示錯誤（訊息內容取自 ApiError 本身，不是排隊專屬文案）、重新整理資料並保留仍可購買的座位。
    expect(wrapper.text()).toContain('非本人操作')
    expect(wrapper.text()).toContain('已選 1 個座位')
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(false)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
  })

  it('BW-TOGGLE-001：排隊等待期間 Queue Mode 被關閉，下一次輪詢的 queueModeEnabled 為 false 時，停止輪詢並開放正常購票', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 1, queueModeEnabled: true }))
      .mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 1, queueModeEnabled: false }))
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.text()).toContain('排隊中')

    await vi.advanceTimersByTimeAsync(5000)

    expect(wrapper.text()).not.toContain('排隊中')
    expect(wrapper.find('.seat-btn').exists()).toBe(true)

    const callCountAfterDisabled = vi.mocked(queueApi.getMyQueueStatus).mock.calls.length
    await vi.advanceTimersByTimeAsync(10000)
    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(callCountAfterDisabled)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('EventDetailPage 需實名活動的標示與登記引導（real-name-verification）', () => {
  const unregisteredProfile: MemberProfile = {
    id: 'member-1',
    email: 'buyer@example.com',
    displayName: '買家',
    role: 'Member',
    isActive: true,
    hasRegisteredRealName: false,
    realName: null,
    nationalIdLast4Masked: null,
  }
  const registeredProfile: MemberProfile = {
    ...unregisteredProfile,
    hasRegisteredRealName: true,
    realName: '王小明',
    nationalIdLast4Masked: '**34',
  }

  function joinQueueButton(wrapper: ReturnType<typeof mount>) {
    const button = wrapper.findAll('button').find((b) => b.text() === '加入排隊')
    if (!button) throw new Error('找不到「加入排隊」按鈕')
    return button
  }

  function registerLinkTarget(wrapper: ReturnType<typeof mount>): string | undefined {
    return wrapper.findAll('a').find((a) => a.text() === '前往登記')?.attributes('href')
  }

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
    vi.mocked(membersApi.getMyProfile).mockReset().mockResolvedValue(registeredProfile)
  })

  it('[BW-RN-EVENT-001] 需實名活動顯示「本活動需實名」文字標示', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('本活動需實名')
  })

  it('[BW-RN-EVENT-001] 未登入者也看得到標示，但不查詢個人資料、不顯示登記提示', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('本活動需實名')
    expect(wrapper.text()).not.toContain('購票前需先登記實名')
    expect(membersApi.getMyProfile).not.toHaveBeenCalled()
  })

  it('[BW-RN-EVENT-002] 不需實名活動不顯示標示與登記提示', async () => {
    vi.mocked(membersApi.getMyProfile).mockResolvedValue(unregisteredProfile)
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: false }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).not.toContain('本活動需實名')
    expect(wrapper.text()).not.toContain('購票前需先登記實名')
  })

  it('[BW-RN-EVENT-003] 未登記者看到登記引導，前往登記連結帶 redirect 指回此活動頁', async () => {
    vi.mocked(membersApi.getMyProfile).mockResolvedValue(unregisteredProfile)
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('購票前需先登記實名')
    expect(registerLinkTarget(wrapper)).toBe('/me/real-name?redirect=/events/event-1')
  })

  it('[BW-RN-EVENT-004] 已登記者看到標示、看不到登記提示', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const wrapper = mountPage()
    await flushPromises()

    expect(membersApi.getMyProfile).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('本活動需實名')
    expect(wrapper.text()).not.toContain('購票前需先登記實名')
  })

  it('[BW-RN-EVENT-005] 下單回 403 RealNameRequired 時顯示引導，不導向登入頁、不顯示泛用錯誤、保留已選座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(
      new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' }),
    )
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.text()).not.toContain('購票前需先登記實名')

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    expect(wrapper.text()).toContain('購票前需先登記實名')
    expect(registerLinkTarget(wrapper)).toBe('/me/real-name?redirect=/events/event-1')
    // 唯一一次 push 是進入確認步驟，沒有導向其他頁面。
    expect(pushMock).toHaveBeenCalledOnce()
    expect(pushMock).toHaveBeenCalledWith({ query: { step: 'confirm' } })
    expect(wrapper.find('.el-alert--error').exists()).toBe(false)
    expect(wrapper.find('.seat-btn.selected').exists()).toBe(true)
  })

  it('[BW-RN-EVENT-006] 加入排隊回 403 RealNameRequired 時顯示引導，未進入排隊等待畫面並換發驗證碼', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true, isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockRejectedValue(
      new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' }),
    )
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('input[placeholder="請輸入驗證碼"]').setValue('TEST')
    await joinQueueButton(wrapper).trigger('click')
    await flushPromises()

    expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('購票前需先登記實名')
    expect(registerLinkTarget(wrapper)).toBe('/me/real-name?redirect=/events/event-1')
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(false)
    expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.el-alert--error').exists()).toBe(false)
    expect(pushMock).not.toHaveBeenCalled()
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
  })

  it('[BW-RN-EVENT-007] 個人資料查詢失敗時不顯示提示，「下一步」可用且確認後會呼叫建立訂單 API', async () => {
    vi.mocked(membersApi.getMyProfile).mockRejectedValue(new ApiError(500, null))
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).not.toContain('購票前需先登記實名')
    expect(wrapper.find('.el-alert--error').exists()).toBe(false)
    await wrapper.find('.seat-btn').trigger('click')
    expect(nextButton(wrapper).attributes('disabled')).toBeUndefined()
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
    expectOrderPlacedAndOpenedOrderDetail('order-1')
  })

  it('未登記者仍可送出訂單，前端不自行擋下（以後端判斷為準）', async () => {
    vi.mocked(membersApi.getMyProfile).mockResolvedValue(unregisteredProfile)
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' })
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('403 但 title 不是 RealNameRequired 時不顯示實名引導', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'Forbidden' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(wrapper.text()).not.toContain('購票前需先登記實名')
    expect(wrapper.find('.el-alert--error').exists()).toBe(true)
  })
})

describe('EventDetailPage 販售期間（event-sales-window-web-ui）', () => {
  const NOW = new Date('2030-01-01T00:00:00.000Z').getTime()
  const iso = (ms: number) => new Date(ms).toISOString()
  const localized = (ms: number) => formatDateTimeWithWeekday(iso(ms))
  const SALES_START = NOW + 60_000
  const SALES_END = NOW + 120_000

  function notOpenEvent(overrides: Partial<EventSummary> = {}) {
    return buildEvent({ salesStartAtUtc: iso(SALES_START), ...overrides })
  }
  function closedEvent(overrides: Partial<EventSummary> = {}) {
    return buildEvent({ salesEndAtUtc: iso(NOW - 1000), ...overrides })
  }

  function salesTagText(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.sales-status').text()
  }
  function salesPrompt(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.purchase-column .sales-prompt')
  }
  function errorAlert(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.el-alert--error')
  }
  function firstElementAfterHeading(wrapper: ReturnType<typeof mount>) {
    const column = wrapper.find('.purchase-column').element
    expect(column.children[0].tagName).toBe('H2')
    return column.children[1]
  }
  function quickPickSelect(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.quick-pick select')
  }
  function quickPickCountInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.quick-pick input[type="number"]')
  }
  function joinQueueButton(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('button').find((b) => b.text() === '加入排隊')
  }
  function captchaAnswerInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('input[type="text"]')
  }
  function isDisabled(element: { attributes: (name: string) => string | undefined }) {
    return element.attributes('disabled') !== undefined
  }

  // 計數輸入、區域下拉、數量輸入、快速選位按鈕四者一併檢查，避免只鎖住其中幾個。
  function expectPurchaseControlsDisabled(wrapper: ReturnType<typeof mount>, expected: boolean) {
    expect(isDisabled(countInputFor(wrapper, '站立區'))).toBe(expected)
    expect(isDisabled(quickPickSelect(wrapper))).toBe(expected)
    expect(isDisabled(quickPickCountInput(wrapper))).toBe(expected)
    expect(isDisabled(quickPickButton(wrapper))).toBe(expected)
  }

  async function crossTo(ms: number) {
    vi.setSystemTime(ms)
    await vi.advanceTimersByTimeAsync(1000)
  }

  function salesWindowError(title: 'SalesNotOpen' | 'SalesClosed') {
    return new ApiError(409, { status: 409, title, detail: `Event 'event-1' english detail for ${title}.` })
  }

  function isFollowing(reference: Element, other: Element) {
    return (reference.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: 'order-1' } as Awaited<ReturnType<typeof ordersApi.placeOrder>>)
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
  })

  afterEach(() => {
    vi.useRealTimers()
    // 只在測試本體結尾還原的話，斷言失敗時會污染同檔其他測試（task 3.11）。
    delete (document as unknown as Record<string, unknown>).visibilityState
  })

  it('[BW-SALES-002] 詳情頁顯示開賣、停售時間與「販售中」', async () => {
    const salesStart = NOW - 3_600_000
    const salesEnd = NOW + 3_600_000
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ salesStartAtUtc: iso(salesStart), salesEndAtUtc: iso(salesEnd) }))
    const wrapper = mountPage()
    await flushPromises()

    const salesWindow = wrapper.find('.sales-window').text()
    expect(salesWindow).toContain(localized(salesStart))
    expect(salesWindow).toContain(localized(salesEnd))
    expect(salesTagText(wrapper)).toBe('販售中')
  })

  it('[BW-SALES-003] 未設定販售期間顯示「即日起」至活動開始時間，可選位並送出', async () => {
    const event = buildEvent()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(event)
    const wrapper = mountPage()
    await flushPromises()

    const salesWindow = wrapper.find('.sales-window').text()
    expect(salesWindow).toContain('即日起')
    expect(salesWindow).toContain(formatDateTimeWithWeekday(event.startAtUtc))
    expect(wrapper.find('.start-at').text()).toBe(formatDateTimeWithWeekday(event.startAtUtc))
    expect(salesTagText(wrapper)).toBe('販售中')

    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await submitOrder(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['BW-SALES-004', '尚未開賣', () => notOpenEvent(), `尚未開賣，將於 ${localized(SALES_START)} 開放購票`],
    ['BW-SALES-005', '已停售', () => closedEvent(), '本活動已停售'],
  ])('[%s] %s時座位圖仍顯示但停用全部購票操作', async (_id, tagText, buildFixture, promptText) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildFixture())
    const wrapper = mountPage()
    await flushPromises()

    expect(salesTagText(wrapper)).toBe(tagText)
    expect(wrapper.findAll('.seat-btn')).toHaveLength(2)
    expect(wrapper.find('.seat-grid').classes()).toContain('seat-grid--locked')

    await wrapper.findAll('.seat-btn')[0].trigger('click')
    expect(wrapper.find('.seat-btn.selected').exists()).toBe(false)

    expectPurchaseControlsDisabled(wrapper, true)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
    expect(isDisabled(nextButton(wrapper))).toBe(true)

    expect(salesPrompt(wrapper).text()).toContain(promptText)
  })

  it('[AWU-EVENT-STATUS-003] 已停售標籤維持淺灰外觀', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(closedEvent())
    const wrapper = mountPage()
    await flushPromises()

    const tag = wrapper.find('.sales-status .el-tag')
    expect(tag.text()).toBe('已停售')
    expect(tag.classes()).toContain('el-tag--light')
  })

  it('[BW-SALES-006] 尚未開賣的熱門搶購活動不顯示加入排隊畫面、不呼叫驗證碼 API', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    const wrapper = mountPage()
    await flushPromises()

    expect(joinQueueButton(wrapper)).toBeUndefined()
    expect(captchaApi.getCaptcha).not.toHaveBeenCalled()
    expect(salesPrompt(wrapper).text()).toContain(`尚未開賣，將於 ${localized(SALES_START)} 開放購票`)
  })

  it('[BW-SALES-007] 停留到開賣時間自動解鎖，手動選位後可經確認步驟送出訂單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent())
    const wrapper = mountPage()
    await flushPromises()
    expect(salesTagText(wrapper)).toBe('尚未開賣')

    await crossTo(SALES_START)

    expect(salesTagText(wrapper)).toBe('販售中')
    expectPurchaseControlsDisabled(wrapper, false)
    await wrapper.findAll('.seat-btn')[0].trigger('click')
    expect(wrapper.findAll('.seat-btn')[0].classes()).toContain('selected')
    await submitOrder(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' }])
  })

  it('[BW-SALES-007] 熱門搶購活動跨過開賣才載入驗證碼並顯示加入排隊畫面', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    const wrapper = mountPage()
    await flushPromises()
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(0)

    await crossTo(SALES_START)
    await flushPromises()

    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)
    expect(joinQueueButton(wrapper)).toBeDefined()
    expect(salesTagText(wrapper)).toBe('販售中')
  })

  it('[BW-SALES-017] 跨過開賣時「尚未開賣」提示原位改為「現在開放購票」', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent())
    const wrapper = mountPage()
    await flushPromises()
    const promptBefore = firstElementAfterHeading(wrapper)
    expect(promptBefore.textContent).toContain('尚未開賣')

    await crossTo(SALES_START)

    const promptAfter = firstElementAfterHeading(wrapper)
    expect(promptAfter).toBe(promptBefore)
    expect(promptAfter.textContent).toContain('現在開放購票')
    expect(salesTagText(wrapper)).toBe('販售中')
    expectPurchaseControlsDisabled(wrapper, false)
  })

  it('[BW-SALES-017] 未登入者跨過開賣同樣顯示「現在開放購票」，且排在「請先登入」之前', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent())
    const wrapper = mountPage()
    await flushPromises()

    await crossTo(SALES_START)

    const prompt = firstElementAfterHeading(wrapper)
    expect(prompt.textContent).toContain('現在開放購票')
    const loginAlert = wrapper.findAll('.purchase-column .el-alert').find((a) => a.text().includes('請先登入'))
    expect(loginAlert).toBeDefined()
    expect(isFollowing(prompt, loginAlert!.element)).toBe(true)
  })

  it('[BW-SALES-017] 熱門搶購活動跨過開賣後「現在開放購票」位於加入排隊畫面上方', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    const wrapper = mountPage()
    await flushPromises()

    await crossTo(SALES_START)
    await flushPromises()

    const prompt = firstElementAfterHeading(wrapper)
    expect(prompt.textContent).toContain('現在開放購票')
    const queueWarning = wrapper.findAll('.purchase-column .el-alert').find((a) => a.text().includes('請先加入排隊'))
    expect(queueWarning).toBeDefined()
    expect(isFollowing(prompt, queueWarning!.element)).toBe(true)
  })

  it('[BW-SALES-017] 載入時即為販售中的活動不顯示「現在開放購票」', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    const wrapper = mountPage()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(3000)

    expect(salesPrompt(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('現在開放購票')
  })

  it('[BW-SALES-018] 停留期間依序跨過開賣與停售，提示與標籤同步變化', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent({ salesEndAtUtc: iso(SALES_END) }))
    const wrapper = mountPage()
    await flushPromises()
    expect(salesPrompt(wrapper).text()).toContain('尚未開賣')
    expect(salesTagText(wrapper)).toBe('尚未開賣')

    await crossTo(SALES_START)
    expect(salesPrompt(wrapper).text()).toContain('現在開放購票')
    expect(salesTagText(wrapper)).toBe('販售中')

    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await crossTo(SALES_END)
    expect(salesPrompt(wrapper).text()).toContain('本活動已停售')
    expect(salesTagText(wrapper)).toBe('已停售')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
  })

  it('[BW-SALES-019] 熱門搶購開賣後排隊等待時隱藏「現在開放購票」，放行後重新顯示並可下單', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockResolvedValue({ id: 'entry-1' })
    const wrapper = mountPage()
    await flushPromises()

    await crossTo(SALES_START)
    await flushPromises()
    expect(salesPrompt(wrapper).text()).toContain('現在開放購票')

    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 2 }))
    await captchaAnswerInput(wrapper).setValue('TEST')
    await joinQueueButton(wrapper)!.trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('現在開放購票')

    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()

    const prompt = firstElementAfterHeading(wrapper)
    expect(prompt.textContent).toContain('現在開放購票')
    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await submitOrder(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-SALES-008] 停留到停售時間自動停用，跨越前已選的座位不會送出', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ salesEndAtUtc: iso(SALES_END) }))
    const wrapper = mountPage()
    await flushPromises()
    expect(salesTagText(wrapper)).toBe('販售中')
    await wrapper.findAll('.seat-btn')[0].trigger('click')

    await crossTo(SALES_END)

    expect(salesTagText(wrapper)).toBe('已停售')
    expect(salesPrompt(wrapper).text()).toContain('本活動已停售')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
    expectPurchaseControlsDisabled(wrapper, true)
    await quickPickButton(wrapper).trigger('click')
    await nextButton(wrapper).trigger('click')
    await flushPromises()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })

  it('[BW-SALES-009] 分頁切回前景時立即重算，不等下一次定時更新', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent())
    const wrapper = mountPage()
    await flushPromises()
    expect(salesTagText(wrapper)).toBe('尚未開賣')

    vi.setSystemTime(SALES_START)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
    await wrapper.vm.$nextTick()

    expect(salesTagText(wrapper)).toBe('販售中')
    expectPurchaseControlsDisabled(wrapper, false)
    await wrapper.findAll('.seat-btn')[0].trigger('click')
    expect(wrapper.findAll('.seat-btn')[0].classes()).toContain('selected')
  })

  it('[BW-SALES-009] 分頁仍在背景（hidden）時不提前重算', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(notOpenEvent())
    const wrapper = mountPage()
    await flushPromises()

    vi.setSystemTime(SALES_START)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    await wrapper.vm.$nextTick()

    expect(salesTagText(wrapper)).toBe('尚未開賣')
  })

  async function mountWithSeatAndCountSelected() {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.findAll('.seat-btn')[0].trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    return wrapper
  }

  function expectNoReload() {
    expect(eventsApi.getEventById).toHaveBeenCalledTimes(1)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
  }

  it('[BW-SALES-010] 下單收到 SalesNotOpen：中文訊息、保留選擇、不重新載入、仍可重試', async () => {
    const wrapper = await mountWithSeatAndCountSelected()
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(salesWindowError('SalesNotOpen'))

    await submitOrder(wrapper)

    // SalesNotOpen 停在確認步驟（BW-CONFIRM-006），保留的選擇以確認清單呈現。
    expect(replaceMock).not.toHaveBeenCalled()
    expect(confirmStepError(wrapper).text()).toContain('尚未開賣，請於開賣時間後再試')
    expect(wrapper.text()).not.toContain('english detail')
    expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
    expect(wrapper.find('.confirm-count-item').text()).toContain('2')
    expectNoReload()
    expect(salesTagText(wrapper)).toBe('販售中')
    expect(isDisabled(confirmButton(wrapper))).toBe(false)

    await confirmOrder(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
  })

  it('[BW-SALES-010] 快速選位路徑收到 SalesNotOpen 時保留抽出的座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(salesWindowError('SalesNotOpen'))
    const wrapper = mountPage()
    await flushPromises()

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
    expect(confirmStepError(wrapper).text()).toContain('尚未開賣，請於開賣時間後再試')
    expect(pageError(wrapper).exists()).toBe(false)
    expectNoReload()
  })

  it('[BW-SALES-011] 下單收到 SalesClosed：中文訊息、保留選擇、不重新載入、頁面轉為已停售', async () => {
    const wrapper = await mountWithSeatAndCountSelected()
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(salesWindowError('SalesClosed'))

    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    // 已停售只在販售提示顯示一次；若又設 errorMessage，畫面會重複出現同一句。
    expect(errorAlert(wrapper).exists()).toBe(false)
    expect(salesPrompt(wrapper).text()).toContain('本活動已停售')
    expect(wrapper.text()).not.toContain('english detail')
    expect(wrapper.findAll('.seat-btn')[0].classes()).toContain('selected')
    expect((countInputFor(wrapper, '站立區').element as HTMLInputElement).value).toBe('2')
    expectNoReload()
    expect(salesTagText(wrapper)).toBe('已停售')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
    expectPurchaseControlsDisabled(wrapper, true)
  })

  it('[BW-SALES-011] 快速選位路徑收到 SalesClosed 時保留抽出的座位', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(salesWindowError('SalesClosed'))
    const wrapper = mountPage()
    await flushPromises()

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()

    await submitOrder(wrapper)

    expectReplacedToSelectionStep()
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('.seat-btn.selected')).toHaveLength(1)
    expect(salesTagText(wrapper)).toBe('已停售')
    expect(errorAlert(wrapper).exists()).toBe(false)
    expectNoReload()
  })

  async function mountJoinPromptAndSubmit(title: 'SalesNotOpen' | 'SalesClosed') {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockRejectedValue(salesWindowError(title))
    const wrapper = mountPage()
    await flushPromises()
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)

    await captchaAnswerInput(wrapper).setValue('TEST')
    await joinQueueButton(wrapper)!.trigger('click')
    await flushPromises()
    return wrapper
  }

  it('[BW-SALES-012] 加入排隊收到 SalesNotOpen：中文訊息、清空並換發驗證碼、停留加入畫面', async () => {
    const wrapper = await mountJoinPromptAndSubmit('SalesNotOpen')

    expect(errorAlert(wrapper).text()).toContain('尚未開賣，請於開賣時間後再試')
    expect(wrapper.text()).not.toContain('english detail')
    expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(joinQueueButton(wrapper)).toBeDefined()
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(false)
  })

  it('[BW-SALES-014] 加入排隊收到 SalesClosed：轉為已停售、隱藏加入畫面、不再換發驗證碼', async () => {
    const wrapper = await mountJoinPromptAndSubmit('SalesClosed')
    await vi.advanceTimersByTimeAsync(3000)

    // 已停售只在販售提示顯示一次；若又設 errorMessage，畫面會重複出現同一句。
    expect(errorAlert(wrapper).exists()).toBe(false)
    expect(salesPrompt(wrapper).text()).toContain('本活動已停售')
    expect(salesTagText(wrapper)).toBe('已停售')
    expect(joinQueueButton(wrapper)).toBeUndefined()
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(false)
  })

  it.each([
    ['尚未開賣', () => notOpenEvent(), '尚未開賣，將於'],
    ['已停售', () => closedEvent(), '本活動已停售'],
  ])('[BW-SALES-015] 未登入者在%s時控制項不停用，操作皆導向登入頁', async (_label, buildFixture, promptText) => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildFixture())
    const wrapper = mountPage()
    await flushPromises()

    const prompt = firstElementAfterHeading(wrapper)
    expect(prompt.textContent).toContain(promptText)
    const loginAlert = wrapper.findAll('.purchase-column .el-alert').find((a) => a.text().includes('請先登入'))
    expect(loginAlert).toBeDefined()
    expect(isFollowing(prompt, loginAlert!.element)).toBe(true)

    expectPurchaseControlsDisabled(wrapper, false)
    expect(wrapper.find('.seat-grid').classes()).not.toContain('seat-grid--locked')

    const loginRedirect = { path: '/login', query: { redirect: '/events/event-1' } }
    await wrapper.findAll('.seat-btn')[0].trigger('click')
    expect(pushMock).toHaveBeenLastCalledWith(loginRedirect)
    pushMock.mockClear()
    await countInputFor(wrapper, '站立區').setValue(1)
    expect(pushMock).toHaveBeenLastCalledWith(loginRedirect)
    pushMock.mockClear()
    await quickPickButton(wrapper).trigger('click')
    expect(pushMock).toHaveBeenLastCalledWith(loginRedirect)
    await flushPromises()
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })

  it('[BW-SALES-016] 排隊等待中跨越停售仍顯示等待畫面，放行後顯示已停售並停用送出', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true, salesEndAtUtc: iso(SALES_END) }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 5 }))
    const wrapper = mountPage()
    await flushPromises()

    await crossTo(SALES_END)
    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('本活動已停售')

    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()

    expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(false)
    expect(salesPrompt(wrapper).text()).toContain('本活動已停售')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
  })

  it('卸載時清除販售時鐘 interval 並移除 visibilitychange 監聽', async () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval')
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval')
    const addListenerSpy = vi.spyOn(document, 'addEventListener')
    const removeListenerSpy = vi.spyOn(document, 'removeEventListener')
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    const wrapper = mountPage()
    await flushPromises()

    const intervalCallIndex = setIntervalSpy.mock.calls.findIndex(([, delay]) => delay === 1000)
    expect(intervalCallIndex).toBeGreaterThanOrEqual(0)
    const intervalId = setIntervalSpy.mock.results[intervalCallIndex].value
    const visibilityHandler = addListenerSpy.mock.calls.find(([type]) => type === 'visibilitychange')?.[1]
    expect(visibilityHandler).toBeDefined()

    wrapper.unmount()

    expect(clearIntervalSpy).toHaveBeenCalledWith(intervalId)
    expect(removeListenerSpy).toHaveBeenCalledWith('visibilitychange', visibilityHandler)
    setIntervalSpy.mockRestore()
    clearIntervalSpy.mockRestore()
    addListenerSpy.mockRestore()
    removeListenerSpy.mockRestore()
  })
})

describe('EventDetailPage 結帳列與座位無障礙（purchase-flow-ux）', () => {
  const NOW = new Date('2030-01-01T00:00:00.000Z').getTime()
  const scrollIntoViewMock = vi.fn()
  let mountedWrapper: ReturnType<typeof mount> | null = null

  function mountAttached() {
    mountedWrapper = mountPage({ attachTo: document.body })
    return mountedWrapper
  }

  function seatsOf(count: number, zoneCode = 'A') {
    return Array.from({ length: count }, (_, i) =>
      buildSeat({ eventSeatId: `seat-${zoneCode}${i + 1}`, zoneCode, seatNumber: String(i + 1) }),
    )
  }

  function summaryRegion(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.checkout-bar [aria-live="polite"]')
  }

  function expectActionErrorOnly(wrapper: ReturnType<typeof mount>, message: string) {
    expect(actionError(wrapper).exists()).toBe(true)
    expect(actionError(wrapper).text()).toContain(message)
    expect(actionError(wrapper).attributes('role')).toBe('alert')
    expect(pageError(wrapper).exists()).toBe(false)
  }

  // BW-FLOW-007 的前置狀態：一般下單失敗且重新載入也失敗，頁面層級與操作層級錯誤並存。
  // 重新載入失敗時 event 仍保留上一次的值（loadData 只在全部成功後才寫入），頁面不會變成「找不到活動」。
  async function mountWithPageAndActionErrors(event: EventSummary = buildEvent()) {
    vi.mocked(eventsApi.getEventById).mockResolvedValueOnce(event).mockRejectedValueOnce(new Error('network'))
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(actionError(wrapper).text()).toContain('下單失敗')
    return wrapper
  }

  function expectBothErrorsRemain(wrapper: ReturnType<typeof mount>) {
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(actionError(wrapper).text()).toContain('下單失敗')
  }

  async function fillTwoCountTicketsInOneBatch(wrapper: ReturnType<typeof mount>) {
    // 同一個同步批次內輸入兩個計數票種，讓個別輸入框的 max 來不及反映另一邊（沿用既有超量測試的做法）。
    const inputA = countInputFor(wrapper, '站立區A').element as HTMLInputElement
    const inputB = countInputFor(wrapper, '站立區B').element as HTMLInputElement
    inputA.value = '2'
    inputA.dispatchEvent(new Event('input'))
    inputB.value = '2'
    inputB.dispatchEvent(new Event('input'))
    await flushPromises()
  }

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
    vi.mocked(membersApi.getMyProfile).mockReset()
    scrollIntoViewMock.mockReset()
    // jsdom 沒有實作 scrollIntoView，鍵盤移動焦點時會呼叫。
    Element.prototype.scrollIntoView = scrollIntoViewMock
  })

  afterEach(() => {
    mountedWrapper?.unmount()
    mountedWrapper = null
    delete (Element.prototype as Partial<Element>).scrollIntoView
    vi.useRealTimers()
  })

  it('[BW-QUICK-011] 自動選位後捲到抽中座位中畫面順序最前面的一席，焦點留在按鈕上', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([...seatsOf(3, 'B'), ...seatsOf(3, 'A')])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }),
      buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' }),
    ])
    // 固定亂數使抽選順序與畫面順序不同：畫面依 A、B 區排列，抽中的第一席不是畫面最前面的一席。
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
    const wrapper = mountAttached()
    await flushPromises()

    // 先手動選 A-1：它在畫面上更前面，但不是這次抽中的座位，不該成為捲動目標。
    await expandZone(wrapper, 'A')
    await wrapper.find('[data-seat-id="seat-A1"]').trigger('click')
    await wrapper.find('.quick-pick input[type="number"]').setValue(3)
    const button = quickPickButton(wrapper)
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
    await flushPromises()
    randomSpy.mockRestore()

    const selectedIds = wrapper.findAll('.seat-btn.selected').map((seat) => seat.attributes('data-seat-id'))
    expect(selectedIds).toHaveLength(4)
    const firstPickedInDisplayOrder = selectedIds.filter((id) => id !== 'seat-A1')[0]
    // 前提：若抽選順序的第一席剛好就是畫面最前面的一席，這個測試就分辨不出兩者。
    const firstPickedLabel = checkoutSeatList(wrapper).text().split('、')[1]
    expect(firstPickedLabel).not.toBe(firstPickedInDisplayOrder?.replace(/^seat-(\w)(\d+)$/, '$1-$2'))

    expect(scrollIntoViewMock).toHaveBeenCalledOnce()
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: 'nearest' })
    expect((scrollIntoViewMock.mock.contexts[0] as HTMLElement).dataset.seatId).toBe(firstPickedInDisplayOrder)
    expect(document.activeElement).toBe(button.element)
  })

  // jsdom 沒有版面，以座位清單是否已呈現決定結帳列高度，模擬清單換行把結帳列撐高。
  function mockCheckoutBarHeight(emptyHeight: number, filledHeight: number) {
    return vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains('checkout-bar')) return 0
      return this.querySelector('.checkout-seat-list') ? filledHeight : emptyHeight
    })
  }

  function recordScrollMargins(): string[] {
    const margins: string[] = []
    scrollIntoViewMock.mockImplementation(function (this: HTMLElement) {
      margins.push(this.style.scrollMarginBottom)
    })
    return margins
  }

  it('[BW-QUICK-011] 自動選位捲動時，依加入座位後的結帳列實際高度預留空間', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(3))
    const heightSpy = mockCheckoutBarHeight(120, 240)
    const marginsAtScroll = recordScrollMargins()
    const wrapper = mountAttached()
    await flushPromises()

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    heightSpy.mockRestore()

    expect(marginsAtScroll).toEqual(['248px'])
    // 留著會蓋過樣式表的預留值，結帳列之後變高時，Tab 回到該座位會被擋住。
    expect((scrollIntoViewMock.mock.contexts[0] as HTMLElement).style.scrollMarginBottom).toBe('')
  })

  it('[BW-SEAT-A11Y-007] 方向鍵移動焦點時，依結帳列實際高度預留空間', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(3))
    const heightSpy = mockCheckoutBarHeight(120, 240)
    const marginsAtScroll = recordScrollMargins()
    const wrapper = mountAttached()
    await flushPromises()

    const firstSeat = wrapper.find('[data-seat-id="seat-A1"]')
    await firstSeat.trigger('click')
    ;(firstSeat.element as HTMLElement).focus()
    await firstSeat.trigger('keydown', { key: 'ArrowRight' })
    heightSpy.mockRestore()

    expect(document.activeElement).toBe(wrapper.find('[data-seat-id="seat-A2"]').element)
    expect(marginsAtScroll).toEqual(['248px'])
    expect((document.activeElement as HTMLElement).style.scrollMarginBottom).toBe('')
  })

  it('[BW-QUICK-011] 自動選位沒有加入任何座位時不捲動', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(2))
    const wrapper = mountAttached()
    await flushPromises()

    await wrapper.find('.quick-pick input[type="number"]').setValue(3)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expectActionErrorOnly(wrapper, '目前沒有足夠的可售座位')
    expect(scrollIntoViewMock).not.toHaveBeenCalled()
  })

  it('[BW-FLOW-002、005] 結帳列依選取順序列出前 6 個座位，超過時顯示「等 N 個座位」，摘要為 polite live region', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(7))
    const wrapper = mountPage()
    await flushPromises()

    expect(checkoutSeatList(wrapper).exists()).toBe(false)
    expect(summaryRegion(wrapper).exists()).toBe(true)

    const seatButtons = wrapper.findAll('.seat-btn')
    await seatButtons[0].trigger('click')
    expect(summaryRegion(wrapper).text()).toContain('已選 1 個座位')

    // 點選順序刻意不是座位編號順序，確認清單依加入先後排列而非依編號排序。
    for (const index of [6, 1, 2, 3, 4, 5]) await seatButtons[index].trigger('click')

    const listText = checkoutSeatList(wrapper).text()
    expect(listText).toContain('A-1、A-7、A-2、A-3、A-4、A-5')
    expect(listText).not.toContain('A-6')
    expect(listText).toContain('等 7 個座位')

    await seatButtons[0].trigger('click')

    const afterCancelText = checkoutSeatList(wrapper).text()
    expect(afterCancelText).toContain('A-7、A-2、A-3、A-4、A-5、A-6')
    expect(afterCancelText).not.toContain('等')
  })

  async function mountAndSubmitOneSeat() {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)
    return wrapper
  }

  it.each([
    [
      '(a) 限購 1 張時點選第 2 個座位',
      '這個活動每筆訂單最多購買 1 張',
      async () => {
        vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 1 }))
        vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(2))
        const wrapper = mountPage()
        await flushPromises()
        await wrapper.findAll('.seat-btn')[0].trigger('click')
        await wrapper.findAll('.seat-btn')[1].trigger('click')
        return wrapper
      },
    ],
    [
      '(b) 分區沒有座位制票種時點選該分區的座位',
      '分區 B 尚未設定票種',
      async () => {
        vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(1, 'B'))
        const wrapper = mountPage()
        await flushPromises()
        await wrapper.find('.seat-btn').trigger('click')
        return wrapper
      },
    ],
    [
      '(c) 區域隨選張數超過可售座位數',
      '目前沒有足夠的可售座位',
      async () => {
        vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(2))
        const wrapper = mountPage()
        await flushPromises()
        await wrapper.find('.quick-pick input[type="number"]').setValue(5)
        await quickPickButton(wrapper).trigger('click')
        return wrapper
      },
    ],
    [
      '(d) 區域隨選張數超過限購剩餘額度',
      '這個活動每筆訂單最多購買 1 張',
      async () => {
        vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 1 }))
        vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seatsOf(2))
        const wrapper = mountPage()
        await flushPromises()
        await wrapper.findAll('.seat-btn')[0].trigger('click')
        await quickPickButton(wrapper).trigger('click')
        return wrapper
      },
    ],
    [
      '(e) 送出前合併總數超過限購',
      '每筆訂單最多購買 3 張',
      async () => {
        vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 3 }))
        vi.mocked(eventsApi.getEventSeats).mockResolvedValue([])
        vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
          buildCountTicketType({ id: 'tt-count-a', zoneCode: '站立區A' }),
          buildCountTicketType({ id: 'tt-count-b', zoneCode: '站立區B' }),
        ])
        const wrapper = mountPage()
        await flushPromises()
        await fillTwoCountTicketsInOneBatch(wrapper)
        await nextButton(wrapper).trigger('click')
        return wrapper
      },
    ],
    [
      '(h) 送出時一般失敗且重新載入成功',
      '下單失敗',
      async () => {
        vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
        return mountAndSubmitOneSeat()
      },
    ],
  ])('[BW-FLOW-003] %s：錯誤顯示在結帳列，不顯示在頁面頂端', async (_label, message, arrange) => {
    const wrapper = await arrange()
    await flushPromises()

    expectActionErrorOnly(wrapper, message)
  })

  it('[BW-FLOW-003] 頁面層級錯誤存在時送出前檢查超量：頁面錯誤保留，結帳列顯示限購訊息', async () => {
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
      buildSeatTicketType(),
      buildCountTicketType({ id: 'tt-count-a', zoneCode: '站立區A' }),
      buildCountTicketType({ id: 'tt-count-b', zoneCode: '站立區B' }),
    ])
    const wrapper = await mountWithPageAndActionErrors(buildEvent({ maxTicketsPerOrder: 3 }))

    await fillTwoCountTicketsInOneBatch(wrapper)
    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 3 張')
    expect(actionError(wrapper).text()).not.toContain('下單失敗')
  })

  it('[BW-FLOW-003] (i) 未登入按「自動選位」：導向登入頁，兩處錯誤都不清除', async () => {
    const wrapper = await mountWithPageAndActionErrors()
    mockIsAuthenticated = false

    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
    expectBothErrorsRemain(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-FLOW-003] (j) 已登入且非販售中：「自動選位」停用，兩處錯誤都不清除', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const wrapper = await mountWithPageAndActionErrors(
      buildEvent({ salesEndAtUtc: new Date(NOW + 60_000).toISOString() }),
    )

    vi.setSystemTime(NOW + 60_000)
    await vi.advanceTimersByTimeAsync(1000)

    expect(quickPickButton(wrapper).attributes('disabled')).toBeDefined()
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expectBothErrorsRemain(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-FLOW-003] (k) 沒有已選內容：「下一步」停用，兩處錯誤都不清除', async () => {
    const wrapper = await mountWithPageAndActionErrors()
    await wrapper.find('.seat-btn').trigger('click')

    expect(wrapper.text()).toContain('已選 0 個座位')
    expect(nextButton(wrapper).attributes('disabled')).toBeDefined()
    await nextButton(wrapper).trigger('click')
    await flushPromises()
    expectBothErrorsRemain(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-FLOW-007] 一般失敗且重新載入也失敗時兩處錯誤並存，按「下一步」後兩處舊錯誤都清除並進入確認步驟', async () => {
    const wrapper = await mountWithPageAndActionErrors()
    expect(wrapper.text()).toContain('已選 1 個座位')

    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(confirmStep(wrapper).exists()).toBe(true)
    expect(pageError(wrapper).exists()).toBe(false)
    expect(confirmStepError(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('下單失敗')
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-FLOW-004] 活動載入失敗：錯誤顯示在頁面頂端並帶 role="alert"，不出現在結帳列', async () => {
    vi.mocked(eventsApi.getEventById).mockRejectedValue(new Error('network'))
    const wrapper = mountPage()
    await flushPromises()

    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(pageError(wrapper).attributes('role')).toBe('alert')
    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-004] 熱門搶購模式查詢排隊狀態失敗：錯誤顯示在頁面頂端', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockRejectedValue(new Error('network'))
    const wrapper = mountPage()
    await flushPromises()

    expect(pageError(wrapper).text()).toContain('查詢排隊狀態失敗')
    expect(retryButton(wrapper)).toBeUndefined()
    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-004] 熱門搶購模式加入排隊一般失敗：錯誤顯示在頁面頂端', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
    vi.mocked(queueApi.joinQueue).mockRejectedValue(
      new ApiError(409, { status: 409, title: 'Conflict', detail: '活動目前未開啟熱門搶購模式' }),
    )
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('input[placeholder="請輸入驗證碼"]').setValue('TEST')
    const joinButton = wrapper.findAll('button').find((b) => b.text() === '加入排隊')
    if (!joinButton) throw new Error('找不到「加入排隊」按鈕')
    await joinButton.trigger('click')
    await flushPromises()

    expect(pageError(wrapper).text()).toContain('活動目前未開啟熱門搶購模式')
    expect(retryButton(wrapper)).toBeUndefined()
    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-004、006] 送出時排隊資格逾時並轉為 Waiting：錯誤顯示在頁面頂端，結帳列不存在', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Admitted' }))
      .mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 2 }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(pageError(wrapper).text()).toContain('排隊資格已逾時或尚未入場')
    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    // 排隊輪詢計時器跟著元件，不卸載會在之後的測試觸發
    wrapper.unmount()
  })

  it.each(['NotJoined', 'Waiting'])('[BW-FLOW-006] 排隊狀態為 %s 時不顯示結帳列與「下一步」', async (status) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status, waitingCount: 1 }))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    expect(wrapper.findAll('button').some((b) => b.text() === '下一步')).toBe(false)
    wrapper.unmount()
  })

  it('[BW-SEAT-A11Y-001、002] 第一個分區的座位網格前顯示一次圖例，Sold／Held 座位帶不可選樣式', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'a1', seatNumber: '1', status: 'Available' }),
      buildSeat({ eventSeatId: 'a2', seatNumber: '2', status: 'Sold' }),
      buildSeat({ eventSeatId: 'a3', seatNumber: '3', status: 'Held' }),
      buildSeat({ eventSeatId: 'b1', zoneCode: 'B', seatNumber: '1' }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.findAll('.seat-legend')).toHaveLength(1)
    const firstZone = wrapper.findAll('.zone-block')[0]
    const legend = firstZone.find('.seat-legend')
    expect(legend.exists()).toBe(true)
    const grid = firstZone.find('.seat-grid').element
    expect(legend.element.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    const swatches = legend.findAll('.seat-swatch')
    expect(swatches).toHaveLength(3)
    expect(swatches.map((s) => s.element.parentElement?.textContent?.trim())).toEqual(['可選', '已選', '不可選'])
    for (const swatch of swatches) {
      expect(swatch.attributes('aria-hidden')).toBe('true')
      expect(swatch.classes()).not.toContain('seat-btn')
    }
    expect(legend.findAll('.seat-swatch--unavailable')).toHaveLength(1)
    expect(swatches[2].classes()).toContain('seat-swatch--unavailable')

    const zoneASeats = firstZone.findAll('.seat-btn')
    expect(zoneASeats[0].classes()).not.toContain('sold')
    expect(zoneASeats[1].classes()).toContain('sold')
    expect(zoneASeats[2].classes()).toContain('sold')
  })

  it('[BW-SEAT-A11Y-003] 已登入時座位的 aria-label、title 與 aria-pressed 反映分區、號碼與狀態', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([
      buildSeat({ eventSeatId: 'a12', seatNumber: '12', status: 'Available' }),
      buildSeat({ eventSeatId: 'a13', seatNumber: '13', status: 'Sold' }),
      buildSeat({ eventSeatId: 'a14', seatNumber: '14', status: 'Held' }),
      buildSeat({ eventSeatId: 'a15', seatNumber: '15', status: 'Unknown' }),
    ])
    const wrapper = mountPage()
    await flushPromises()

    const seatButtons = wrapper.findAll('.seat-btn')
    const expectedLabels = ['A 區 12 號，可選', 'A 區 13 號，已售出', 'A 區 14 號，保留中', 'A 區 15 號，不可選']
    seatButtons.forEach((button, index) => {
      expect(button.attributes('aria-label')).toBe(expectedLabels[index])
      expect(button.attributes('title')).toBe(expectedLabels[index])
    })
    expect(seatButtons[0].attributes('aria-pressed')).toBe('false')

    await seatButtons[0].trigger('click')

    expect(seatButtons[0].attributes('aria-label')).toBe('A 區 12 號，已選')
    expect(seatButtons[0].attributes('title')).toBe('A 區 12 號，已選')
    expect(seatButtons[0].attributes('aria-pressed')).toBe('true')
  })

  it('[BW-SEAT-A11Y-004] 未登入點選已售出座位：aria-disabled 為 true、沒有原生 disabled，仍導向登入頁', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat({ status: 'Sold' })])
    const wrapper = mountPage()
    await flushPromises()

    const soldSeat = wrapper.find('.seat-btn')
    expect(soldSeat.attributes('aria-disabled')).toBe('true')
    expect(soldSeat.attributes('disabled')).toBeUndefined()

    await soldSeat.trigger('click')

    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
  })

  it('seatClick_WhenSignedOutOnAvailableSeat_RedirectsToLoginWithoutSelecting', async () => {
    mockIsAuthenticated = false
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
    expect(wrapper.find('.seat-btn.selected').exists()).toBe(false)
    expect(wrapper.text()).toContain('已選 0 個座位')
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(0)
  })

  it('[BW-SEAT-A11Y-004] 保留中（Held）座位同樣標示 aria-disabled、沒有原生 disabled，已登入點選不加入已選清單', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat({ status: 'Held' })])
    const wrapper = mountPage()
    await flushPromises()

    const heldSeat = wrapper.find('.seat-btn')
    expect(heldSeat.attributes('aria-disabled')).toBe('true')
    expect(heldSeat.attributes('disabled')).toBeUndefined()

    await heldSeat.trigger('click')

    expect(selectedSeatCount(wrapper)).toBe(0)
    expect(wrapper.text()).toContain('已選 0 個座位')
  })

  it('[BW-SEAT-A11Y-004] 已登入點選已售出座位：不加入已選清單', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat({ status: 'Sold' })])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')

    expect(selectedSeatCount(wrapper)).toBe(0)
    expect(wrapper.text()).toContain('已選 0 個座位')
    expect(checkoutSeatList(wrapper).exists()).toBe(false)
  })

  describe('[BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵', () => {
    // 第 4 席用 Held：Held 與 Sold 一樣不可選，必須被 Tab 停留點與方向鍵跳過。
    const zoneAStatuses = ['Sold', 'Available', 'Available', 'Held', 'Available']

    function buildRovingSeats(statusOverrides: Record<number, string> = {}) {
      return [
        ...zoneAStatuses.map((status, i) =>
          buildSeat({ eventSeatId: `a${i + 1}`, seatNumber: String(i + 1), status: statusOverrides[i + 1] ?? status }),
        ),
        buildSeat({ eventSeatId: 'b1', zoneCode: 'B', seatNumber: '1', status: 'Sold' }),
        buildSeat({ eventSeatId: 'b2', zoneCode: 'B', seatNumber: '2', status: 'Sold' }),
      ]
    }

    function zoneSeats(wrapper: ReturnType<typeof mount>, zoneIndex: number) {
      return wrapper.findAll('.zone-block')[zoneIndex].findAll('.seat-btn')
    }

    function tabStopNumbers(wrapper: ReturnType<typeof mount>, zoneIndex: number) {
      return zoneSeats(wrapper, zoneIndex)
        .filter((b) => b.attributes('tabindex') === '0')
        .map((b) => b.text())
    }

    // 在目前焦點的座位上觸發，事件冒泡到 .seat-grid，與真實鍵盤操作一致。
    function pressKey(key: string, modifiers: { altKey?: boolean; ctrlKey?: boolean } = {}) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers })
      ;(document.activeElement as HTMLElement).dispatchEvent(event)
      return event
    }

    function focusedSeatNumber() {
      return (document.activeElement as HTMLElement).textContent?.trim()
    }

    beforeEach(() => {
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildRovingSeats())
      vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
        buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }),
        buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' }),
      ])
    })

    it('(a) 每個分區只有第一個可選座位是 Tab 停留點，全部不可選的分區沒有停留點', async () => {
      const wrapper = mountPage()
      await flushPromises()

      expect(zoneSeats(wrapper, 0).map((b) => b.attributes('tabindex'))).toEqual(['-1', '0', '-1', '-1', '-1'])
      expect(zoneSeats(wrapper, 1).map((b) => b.attributes('tabindex'))).toEqual(['-1', '-1'])
      expect(wrapper.findAll('.seat-grid').map((g) => g.attributes('role'))).toEqual(['group', 'group'])
      expect(wrapper.findAll('.seat-grid').map((g) => g.attributes('aria-label'))).toEqual(['A 區座位', 'B 區座位'])
    })

    it('(b) 方向鍵、Home、End 只在可選座位間移動、不循環，其他按鍵與修飾鍵組合不攔截', async () => {
      const wrapper = mountAttached()
      await flushPromises()
      await expandZone(wrapper, 'A')
      ;(zoneSeats(wrapper, 0)[1].element as HTMLElement).focus()

      const steps: Array<[string, string]> = [
        ['ArrowRight', '3'],
        ['ArrowRight', '5'],
        ['ArrowLeft', '3'],
        ['End', '5'],
        ['ArrowRight', '5'],
        ['Home', '2'],
        ['ArrowLeft', '2'],
        ['ArrowDown', '3'],
        ['ArrowUp', '2'],
      ]
      const focusedNumbers: Array<string | undefined> = []
      for (const [key, expectedNumber] of steps) {
        const event = pressKey(key)
        await flushPromises()
        focusedNumbers.push(focusedSeatNumber())
        expect(focusedSeatNumber(), `按下 ${key} 後的焦點`).toBe(expectedNumber)
        expect(event.defaultPrevented, `${key} 的 defaultPrevented`).toBe(true)
        expect(tabStopNumbers(wrapper, 0)).toEqual([expectedNumber])
        expect(scrollIntoViewMock).toHaveBeenLastCalledWith({ block: 'nearest' })
        expect(scrollIntoViewMock.mock.contexts.at(-1)).toBe(document.activeElement)
      }
      expect(focusedNumbers).toEqual(['3', '5', '3', '5', '5', '2', '2', '3', '2'])
      expect(focusedNumbers).not.toContain('1')
      expect(focusedNumbers).not.toContain('4')

      const passThroughKeys: Array<[string, { altKey?: boolean; ctrlKey?: boolean }]> = [
        ['Tab', {}],
        ['Enter', {}],
        [' ', {}],
        ['ArrowLeft', { altKey: true }],
        ['End', { ctrlKey: true }],
      ]
      for (const [key, modifiers] of passThroughKeys) {
        const event = pressKey(key, modifiers)
        await flushPromises()
        expect(event.defaultPrevented, `${key} ${JSON.stringify(modifiers)} 的 defaultPrevented`).toBe(false)
        expect(focusedSeatNumber()).toBe('2')
      }
    })

    it('(b2) 焦點停在不可選座位（滑鼠點選 Held 座位）時，方向鍵與 Home／End 不攔截、焦點不移動', async () => {
      const wrapper = mountAttached()
      await flushPromises()
      await expandZone(wrapper, 'A')
      ;(zoneSeats(wrapper, 0)[3].element as HTMLElement).focus()

      for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
        const event = pressKey(key)
        await flushPromises()
        expect(event.defaultPrevented, `${key} 的 defaultPrevented`).toBe(false)
        expect(focusedSeatNumber(), `按下 ${key} 後的焦點`).toBe('4')
      }
      expect(tabStopNumbers(wrapper, 0)).toEqual(['2'])
    })

    it('(c) 滑鼠點選座位後，Tab 停留點移到該座位', async () => {
      const wrapper = mountPage()
      await flushPromises()
      await expandZone(wrapper, 'A')

      await zoneSeats(wrapper, 0)[4].trigger('click')

      expect(tabStopNumbers(wrapper, 0)).toEqual(['5'])
    })

    it('(d) 記錄的座位變成不可選並重新載入後，Tab 停留點回到第一個可選座位', async () => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
      const wrapper = mountPage()
      await flushPromises()
      await expandZone(wrapper, 'A')
      await zoneSeats(wrapper, 0)[4].trigger('click')
      expect(tabStopNumbers(wrapper, 0)).toEqual(['5'])

      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildRovingSeats({ 5: 'Sold' }))
      await submitOrder(wrapper)

      expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
      expect(tabStopNumbers(wrapper, 0)).toEqual(['2'])
    })
  })
})

describe('EventDetailPage 座位分區與排（seat-map-rows）', () => {
  const NOW = new Date('2030-01-01T00:00:00.000Z').getTime()
  const scrollIntoViewMock = vi.fn()

  // 必須掛在 document 上：jsdom 對未掛載元素的樣式快取不會因 v-show 切換而失效，isVisible 會讀到舊值。
  function mountAttached() {
    return mountPage({ attachTo: document.body })
  }

  function seatAt(zoneCode: string, rowLabel: string | null, seatNumber: string, status = 'Available') {
    return buildSeat({ eventSeatId: `${zoneCode}/${rowLabel ?? '-'}/${seatNumber}`, zoneCode, rowLabel, seatNumber, status })
  }

  function numberedSeats(zoneCode: string, count: number, status = 'Available') {
    return Array.from({ length: count }, (_, index) => seatAt(zoneCode, null, String(index + 1), status))
  }

  function mockEvent(seats: EventSeat[], ticketTypes: TicketType[], event: Partial<EventSummary> = {}) {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent(event))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seats)
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue(ticketTypes)
  }

  function mockTwoZones(event: Partial<EventSummary> = {}) {
    mockEvent(
      [...numberedSeats('A', 2), ...numberedSeats('B', 2)],
      [buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }), buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' })],
      event,
    )
  }

  function seatButton(wrapper: ReturnType<typeof mount>, eventSeatId: string) {
    return wrapper.find(`[data-seat-id="${eventSeatId}"]`)
  }

  function headingText(wrapper: ReturnType<typeof mount>, zoneCode: string) {
    return zoneToggle(wrapper, zoneCode)
      .findAll('span:not([aria-hidden])')
      .map((part) => part.text())
      .join(' ')
  }

  // 依畫面順序列出每一排的標籤（沒有標籤為 null）與座號。
  function renderedRows(wrapper: ReturnType<typeof mount>, zoneCode: string) {
    return zoneGrid(wrapper, zoneCode)
      .findAll('.seat-row')
      .map((row) => {
        const label = row.find('.seat-row-label')
        return [label.exists() ? label.text() : null, row.findAll('.seat-btn').map((button) => button.text())]
      })
  }

  function expandedZones(wrapper: ReturnType<typeof mount>) {
    return wrapper
      .findAll('.seat-grid')
      .filter((grid) => grid.isVisible())
      .map((grid) => grid.attributes('aria-label'))
  }

  // 下單失敗會重新載入座位資料，是頁面內不離開就重新載入的實際途徑。
  async function reloadSeatsByFailedOrder(wrapper: ReturnType<typeof mount>) {
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(500, null))
    await submitOrder(wrapper)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    if (confirmStep(wrapper).exists()) {
      await backToSelectionButton(wrapper).trigger('click')
      await flushPromises()
    }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset().mockResolvedValue(buildQueueStatus({ queueModeEnabled: false }))
    vi.mocked(membersApi.getMyProfile).mockReset()
    pushMock.mockClear()
    scrollIntoViewMock.mockReset()
    Element.prototype.scrollIntoView = scrollIntoViewMock
  })

  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView
    vi.useRealTimers()
  })

  it('[BW-ZONE-001] zoneHeading_WithTicketType_ShowsPriceAndAvailableCountAndSelectedCount', async () => {
    const seats = [...numberedSeats('A', 37), seatAt('A', null, '38', 'Sold'), seatAt('A', null, '39', 'Sold'), seatAt('A', null, '40', 'Held')]
    mockEvent(seats, [buildSeatTicketType({ price: 2000 })])
    const wrapper = mountAttached()
    await flushPromises()

    expect(headingText(wrapper, 'A')).toBe('A 區 · NT$2,000 · 剩 37 位')

    await seatButton(wrapper, 'A/-/1').trigger('click')
    await seatButton(wrapper, 'A/-/2').trigger('click')

    expect(headingText(wrapper, 'A')).toBe('A 區 · NT$2,000 · 剩 37 位 已選 2')
  })

  it('[BW-ZONE-001] zoneHeading_WithTwoSeatTicketTypesInZone_ShowsSamePriceAsCheckoutBar', async () => {
    mockEvent(numberedSeats('A', 1), [
      buildSeatTicketType({ id: 'tt-1', price: 1000 }),
      buildSeatTicketType({ id: 'tt-2', price: 1800 }),
    ])
    const wrapper = mountAttached()
    await flushPromises()

    await seatButton(wrapper, 'A/-/1').trigger('click')

    const headingPrice = headingText(wrapper, 'A').match(/NT\$[\d,]+/)?.[0]
    expect(headingPrice).toBeDefined()
    expect(wrapper.find('.checkout-bar').text()).toContain(headingPrice)
  })

  it('[BW-ZONE-002] zoneHeading_WhenNoAvailableSeatsOrNoSeatTicketType_ShowsReason', async () => {
    mockEvent(
      [seatAt('B', null, '1', 'Sold'), seatAt('B', null, '2', 'Held'), ...numberedSeats('C', 2)],
      [
        buildSeatTicketType({ id: 'tt-b', zoneCode: 'B', price: 1500 }),
        buildCountTicketType({ id: 'tt-count-c', zoneCode: 'C', price: 300 }),
      ],
    )
    const wrapper = mountAttached()
    await flushPromises()

    expect(headingText(wrapper, 'B')).toBe('B 區 · NT$1,500 · 已無可選座位')
    expect(headingText(wrapper, 'C')).toBe('C 區 · 尚未設定票種')
  })

  it('[BW-ZONE-003] zones_WhenOnlyOne_StartExpanded', async () => {
    mockEvent(numberedSeats('A', 2), [buildSeatTicketType()])
    const wrapper = mountAttached()
    await flushPromises()

    expect(zoneToggle(wrapper, 'A').attributes('aria-expanded')).toBe('true')
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])
  })

  // 分區代碼可含空白，而 aria-controls 以空白分隔多個 id，因此刻意放一個含空白的分區。
  it('[BW-ZONE-003] zones_WhenSeveral_StartCollapsedWithHeadingsLinkedToTheirSeats', async () => {
    mockEvent([...numberedSeats('A', 1), ...numberedSeats('B', 1), ...numberedSeats('搖滾 C', 1)], [buildSeatTicketType()])
    const wrapper = mountAttached()
    await flushPromises()

    expect(expandedZones(wrapper)).toEqual([])
    for (const zoneCode of ['A', 'B', '搖滾 C']) {
      const toggle = zoneToggle(wrapper, zoneCode)
      expect(toggle.isVisible()).toBe(true)
      expect(toggle.element.parentElement?.tagName).toBe('H3')
      expect(toggle.attributes('type')).toBe('button')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      expect(zoneGrid(wrapper, zoneCode).attributes('id')).toBe(toggle.attributes('aria-controls'))
      expect(toggle.attributes('aria-controls')).toMatch(/^\S+$/)
    }
    expect(new Set(wrapper.findAll('.seat-grid').map((grid) => grid.attributes('id'))).size).toBe(3)
  })

  it('[BW-ZONE-004] zoneToggle_WhenSignedOut_TogglesOnlyThatZoneWithoutLogin', async () => {
    mockIsAuthenticated = false
    mockTwoZones()
    const wrapper = mountAttached()
    await flushPromises()

    await zoneToggle(wrapper, 'A').trigger('click')
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])
    expect(zoneToggle(wrapper, 'A').attributes('aria-expanded')).toBe('true')
    expect(zoneToggle(wrapper, 'B').attributes('aria-expanded')).toBe('false')

    await zoneToggle(wrapper, 'A').trigger('click')
    expect(expandedZones(wrapper)).toEqual([])
    expect(zoneToggle(wrapper, 'A').attributes('aria-expanded')).toBe('false')
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('[BW-ZONE-005] zoneExpansion_AfterConfirmStepAndReload_IsKeptWithSelection', async () => {
    mockTwoZones()
    const wrapper = mountAttached()
    await flushPromises()
    await expandZone(wrapper, 'A')
    await seatButton(wrapper, 'A/-/1').trigger('click')
    await zoneToggle(wrapper, 'A').trigger('click')
    await expandZone(wrapper, 'B')

    const expectKept = () => {
      expect(expandedZones(wrapper)).toEqual(['B 區座位'])
      expect(headingText(wrapper, 'A')).toContain('已選 1')
      expect(seatButton(wrapper, 'A/-/1').classes()).toContain('selected')
      expect(selectedSeatCount(wrapper)).toBe(1)
    }
    await goToConfirmStep(wrapper)
    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    expectKept()

    await reloadSeatsByFailedOrder(wrapper)
    expectKept()
  })

  it.each([
    ['尚未開賣', { salesStartAtUtc: new Date(NOW + 3_600_000).toISOString() }],
    ['已停售', { salesEndAtUtc: new Date(NOW - 1000).toISOString() }],
  ])('[BW-ZONE-006] zoneToggle_When%s_StillExpands', async (_label, event) => {
    mockTwoZones(event)
    const wrapper = mountAttached()
    await flushPromises()
    expect(zoneGrid(wrapper, 'A').classes()).toContain('seat-grid--locked')

    const toggle = zoneToggle(wrapper, 'A')
    expect(toggle.attributes('disabled')).toBeUndefined()
    expect(toggle.attributes('aria-disabled')).toBeUndefined()
    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])
  })

  it('[BW-ZONE-007] zoneExpandedByQuickPick_AfterConfirmStepAndReload_StaysExpanded', async () => {
    mockTwoZones()
    const wrapper = mountAttached()
    await flushPromises()
    await wrapper.find('.quick-pick select').setValue('A')
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])

    await goToConfirmStep(wrapper)
    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])

    await reloadSeatsByFailedOrder(wrapper)
    expect(expandedZones(wrapper)).toEqual(['A 區座位'])
  })

  it('[BW-ROW-001、002] seatGrid_WithAndWithoutRows_GroupsByRowInNaturalOrder', async () => {
    mockEvent(
      [
        seatAt('A', '10', '200'),
        seatAt('A', '2', '21'),
        seatAt('A', null, '5'),
        seatAt('A', '1', '10'),
        seatAt('A', '1', '2'),
        ...numberedSeats('B', 2),
      ],
      [buildSeatTicketType()],
    )
    const wrapper = mountAttached()
    await flushPromises()

    expect(renderedRows(wrapper, 'A')).toEqual([
      ['1 排', ['2', '10']],
      ['2 排', ['21']],
      ['10 排', ['200']],
      [null, ['5']],
    ])
    expect(renderedRows(wrapper, 'B')).toEqual([[null, ['1', '2']]])
  })

  it('[BW-ROW-003] seatName_WithRow_IncludesRowAndHidesVisualLabelFromAssistiveTechnology', async () => {
    mockEvent([seatAt('A', '2', '37'), seatAt('A', null, '99', 'Sold')], [buildSeatTicketType()])
    const wrapper = mountAttached()
    await flushPromises()

    for (const attribute of ['aria-label', 'title']) {
      expect(seatButton(wrapper, 'A/2/37').attributes(attribute)).toBe('A 區 2 排 37 號，可選')
      expect(seatButton(wrapper, 'A/-/99').attributes(attribute)).toBe('A 區 99 號，已售出')
    }
    const labels = wrapper.findAll('.seat-row-label')
    expect(labels.map((label) => [label.text(), label.attributes('aria-hidden')])).toEqual([['2 排', 'true']])
  })

  // 部署期間新版前端可能遇到還沒有回傳 rowLabel 的舊版 API（design.md「Migration Plan」）。
  it('seatGrid_WhenResponseOmitsRowLabel_TreatsSeatsAsWithoutRow', async () => {
    const legacySeat: Partial<EventSeat> = seatAt('A', null, '1')
    delete legacySeat.rowLabel
    mockEvent([legacySeat as EventSeat], [buildSeatTicketType()])
    const wrapper = mountAttached()
    await flushPromises()

    expect(wrapper.find('.seat-row-label').exists()).toBe(false)
    expect(wrapper.get('.seat-btn').attributes('aria-label')).toBe('A 區 1 號，可選')
    expect(wrapper.get('.seat-btn').attributes('title')).toBe('A 區 1 號，可選')
  })

  it('[BW-ROW-004] arrowKeys_AcrossRows_FollowDisplayOrderNotSeatNumber', async () => {
    mockEvent([seatAt('A', '2', '3'), seatAt('A', '2', '1'), seatAt('A', '1', '5')], [buildSeatTicketType()])
    const wrapper = mountAttached()
    await flushPromises()
    ;(seatButton(wrapper, 'A/1/5').element as HTMLElement).focus()
    // Tab 停留點也是畫面上的第一席，不是號碼最小的一席。
    expect(seatButton(wrapper, 'A/1/5').attributes('tabindex')).toBe('0')

    const focusedIds: Array<string | undefined> = []
    for (const key of ['ArrowRight', 'End', 'Home']) {
      ;(document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      await flushPromises()
      focusedIds.push((document.activeElement as HTMLElement).dataset.seatId)
    }

    expect(focusedIds).toEqual(['A/2/1', 'A/2/3', 'A/1/5'])
  })

  it('[BW-QUICK-011] quickPick_WhenZonesCollapsed_ExpandsAllPickedZonesBeforeScrolling', async () => {
    mockEvent(
      [seatAt('A', '2', '1'), seatAt('A', '1', '5'), ...numberedSeats('B', 1), ...numberedSeats('C', 2)],
      // C 區沒有票種、不會被抽中，用來確認其他分區維持原狀。
      [buildSeatTicketType({ id: 'tt-a', zoneCode: 'A' }), buildSeatTicketType({ id: 'tt-b', zoneCode: 'B' })],
    )
    let isTargetVisibleAtScroll: boolean | null = null
    const wrapper = mountAttached()
    scrollIntoViewMock.mockImplementation(() => {
      isTargetVisibleAtScroll = zoneGrid(wrapper, 'A').isVisible()
    })
    await flushPromises()

    await wrapper.find('.quick-pick input[type="number"]').setValue(3)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(selectedSeatCount(wrapper)).toBe(3)
    expect(expandedZones(wrapper)).toEqual(['A 區座位', 'B 區座位'])
    expect(scrollIntoViewMock).toHaveBeenCalledOnce()
    expect(isTargetVisibleAtScroll).toBe(true)
    // 第 1 排 5 號在畫面最前面；若只看號碼會捲到第 2 排 1 號。
    expect((scrollIntoViewMock.mock.contexts[0] as HTMLElement).dataset.seatId).toBe('A/1/5')
  })

  it('[BW-QUICK-011] quickPick_WhenNotEnoughSeats_KeepsZonesCollapsed', async () => {
    mockTwoZones()
    const wrapper = mountAttached()
    await flushPromises()

    await wrapper.find('.quick-pick select').setValue('A')
    await wrapper.find('.quick-pick input[type="number"]').setValue(3)
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()

    expect(actionError(wrapper).text()).toContain('A 區沒有足夠的可售座位')
    expect(expandedZones(wrapper)).toEqual([])
    expect(scrollIntoViewMock).not.toHaveBeenCalled()
  })

  // jsdom 沒有版面，以樣式契約確認；實際排版另以瀏覽器量測。
  it('[BW-ROW-005] seatRowStyles_WrapWithinRowWithoutHorizontalScroll', () => {
    const styleOf = (selector: string) => pageSource.match(new RegExp(`\\n${selector.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? ''

    expect(styleOf('.seat-row-seats')).toContain('flex-wrap: wrap')
    expect(styleOf('.seat-row-label')).toContain('flex-shrink: 0')
    expect(styleOf('.zone-toggle')).toContain('min-height: 44px')
    for (const selector of ['.zone-block', '.seat-grid', '.seat-row', '.seat-row-seats']) {
      expect(styleOf(selector)).not.toMatch(/overflow(-x)?:/)
    }
  })
})

describe('EventDetailPage 確認步驟（order-confirmation-page）', () => {
  type PlaceOrderResult = Awaited<ReturnType<typeof ordersApi.placeOrder>>
  const NOW = new Date('2030-01-01T00:00:00.000Z').getTime()
  let attachedWrapper: ReturnType<typeof mount> | null = null

  function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  function mountAttached() {
    const host = document.createElement('div')
    document.body.appendChild(host)
    attachedWrapper = mountPage({ attachTo: host })
    return attachedWrapper
  }

  function checkoutSummary(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.checkout-bar [aria-live="polite"]').text()
  }

  function isChecked(wrapper: ReturnType<typeof mount>) {
    return (noticeCheckbox(wrapper).element as HTMLInputElement).checked
  }

  function isDisabled(element: { attributes: (name: string) => string | undefined }) {
    return element.attributes('disabled') !== undefined
  }

  // 一個座位＋計數 2 張：混合內容才能同時檢查兩類項目在步驟切換後都保留。
  async function selectSeatAndCount(wrapper: ReturnType<typeof mount>) {
    await wrapper.find('.seat-btn').trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
  }

  // 後端衝突的真實形狀：detail 是英文加 GUID，不可直接給買家看。
  const CONFLICT_DETAIL = 'EventSeat 3f2504e0-4f89-11d3-9a0c-0305e82c3301 is not available.'
  function buildConflictError() {
    return new ApiError(409, { status: 409, title: 'Conflict', detail: CONFLICT_DETAIL })
  }

  // 設定「下單失敗後重新查詢」會拿到的座位；未列出的座位維持可售。
  function mockLatestSeats(statuses: Record<string, EventSeat['status']>, seatCount = 2) {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats(seatCount, statuses))
  }

  function buildSeats(seatCount: number, statuses: Record<string, EventSeat['status']> = {}) {
    return Array.from({ length: seatCount }, (_, index) => {
      const eventSeatId = `seat-${index + 1}`
      return buildSeat({ eventSeatId, seatNumber: String(index + 1), status: statuses[eventSeatId] ?? 'Available' })
    })
  }

  function mockLatestCountStock(availableQuantity: number) {
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType({ availableQuantity })])
  }

  async function mountWithSeatsAndCountOnConfirmStep(seatCount: number) {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats(seatCount))
    const wrapper = mountPage()
    await flushPromises()
    for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    await goToConfirmStep(wrapper)
    return wrapper
  }

  const KEPT_AFTER_CONFLICT_MESSAGE = '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次'

  function expectSelectionsKept(wrapper: ReturnType<typeof mount>) {
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、2 張計數票券')
  }

  async function mountWithSelectionsOnConfirmStep() {
    const wrapper = mountPage()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await goToConfirmStep(wrapper)
    return wrapper
  }

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([
      buildSeat({ eventSeatId: 'seat-1', seatNumber: '1' }),
      buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' }),
    ])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset().mockResolvedValue({ id: 'order-1' } as PlaceOrderResult)
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
    vi.mocked(membersApi.getMyProfile).mockReset()
  })

  afterEach(() => {
    attachedWrapper?.unmount()
    attachedWrapper = null
    vi.useRealTimers()
  })

  // BW-CONFIRM-001：「下一步」只切換畫面，不建單；建單一定要等買家看過內容並確認。
  it('[BW-CONFIRM-001] nextStep_WithSeatsAndCountSelections_ShowsConfirmStepWithoutPlacingOrder', async () => {
    const wrapper = mountPage()
    await flushPromises()
    const seatButtons = wrapper.findAll('.seat-btn')
    await seatButtons[0].trigger('click')
    await seatButtons[1].trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)

    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ query: { step: 'confirm' } })
    expect(mockRoute.query.step).toBe('confirm')
    const seatItems = wrapper.findAll('.confirm-seat-item')
    expect(seatItems).toHaveLength(2)
    expect(seatItems[0].text()).toContain('A-1')
    expect(seatItems[0].text()).toContain('NT$1,000')
    expect(seatItems[1].text()).toContain('A-2')
    const countItems = wrapper.findAll('.confirm-count-item')
    expect(countItems).toHaveLength(1)
    expect(countItems[0].text()).toContain('站立區')
    expect(countItems[0].text()).toContain('× 2')
    expect(countItems[0].text()).toContain('NT$1,000')
    expect(wrapper.find('.confirm-total').text()).toContain('NT$3,000')
    expect(isChecked(wrapper)).toBe(false)
    expect(wrapper.find('.seat-btn').exists()).toBe(false)
    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  // 只列有選的那一類，數量 0 的計數票種不列；總金額必須與結帳列一致，買家才不會看到兩個不同金額。
  it.each([
    { kind: '純座位', seatClicks: 1, countQuantity: 0, presentList: '.confirm-seat-list', absentList: '.confirm-count-list' },
    { kind: '純計數', seatClicks: 0, countQuantity: 3, presentList: '.confirm-count-list', absentList: '.confirm-seat-list' },
  ])(
    '[BW-CONFIRM-001] confirmStep_WithSeatsOnlyOrCountOnly_ShowsMatchingItemsAndTotal（$kind）',
    async ({ seatClicks, countQuantity, presentList, absentList }) => {
      vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([
        buildSeatTicketType(),
        buildCountTicketType(),
        buildCountTicketType({ id: 'tt-count-2', zoneCode: '搖滾區', price: 800 }),
      ])
      const wrapper = mountPage()
      await flushPromises()
      if (seatClicks > 0) await wrapper.find('.seat-btn').trigger('click')
      if (countQuantity > 0) await countInputFor(wrapper, '站立區').setValue(countQuantity)
      const checkoutTotal = checkoutSummary(wrapper).match(/NT\$[\d,]+/)?.[0]
      expect(checkoutTotal).toMatch(/NT\$[1-9]/)

      await nextButton(wrapper).trigger('click')
      await flushPromises()

      expect(wrapper.find(presentList).exists()).toBe(true)
      expect(wrapper.find(absentList).exists()).toBe(false)
      expect(confirmStep(wrapper).text()).not.toContain('搖滾區')
      expect(wrapper.find('.confirm-total').text()).toContain(checkoutTotal)
    },
  )

  it('[BW-CONFIRM-002] confirmOrder_BeforeAgreeingNotice_IsDisabled', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(isDisabled(confirmButton(wrapper))).toBe(true)
    ;(confirmButton(wrapper).element as HTMLButtonElement).click()
    await flushPromises()
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  it('[BW-CONFIRM-002] confirmOrder_AfterAgreeingNotice_PlacesOrderOnceWithSelections', async () => {
    const wrapper = await mountWithSelectionsOnConfirmStep()

    expect(isDisabled(confirmButton(wrapper))).toBe(false)
    await confirmOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(ordersApi.placeOrder).toHaveBeenCalledWith([
      { eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' },
      { eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 2 },
    ])
  })

  // 「返回改選」與瀏覽器上一頁走同一條路徑（design.md 決策 1），兩者都要保留內容並把焦點交回「下一步」。
  it.each([
    { via: '返回改選', goBack: (wrapper: ReturnType<typeof mount>) => backToSelectionButton(wrapper).trigger('click') },
    { via: '瀏覽器上一頁', goBack: async () => browserBack() },
  ])('[BW-CONFIRM-003] backToSelection_FromConfirmStep_KeepsSelectionsAndFocusesNextButton（$via）', async ({ goBack }) => {
    const wrapper = mountAttached()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await goToConfirmStep(wrapper)

    await goBack(wrapper)
    await flushPromises()

    expect(mockRoute.query.step).toBeUndefined()
    expectSelectionsKept(wrapper)
    expect(document.activeElement).toBe(nextButton(wrapper).element)
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  // 額度用完時選位區會重新掛載「區域隨選」的張數輸入；上限若低於下限 1，真實元件會拋例外使選位區整塊空白。
  describe('限購額度用完後回到選位步驟', () => {
    async function selectTwoSeats(wrapper: ReturnType<typeof mount>) {
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
    }

    async function quickPickTwoSeats(wrapper: ReturnType<typeof mount>) {
      const input = wrapper.find('.quick-pick .el-input-number input')
      await input.setValue('2')
      await input.trigger('change')
      await quickPickButton(wrapper).trigger('click')
    }

    async function enterTwoCountTickets(wrapper: ReturnType<typeof mount>) {
      const input = wrapper.find('.count-ticket-row input')
      await input.setValue('2')
      await input.trigger('change')
    }

    async function mountOnConfirmStepWithLimitReached(select: (wrapper: ReturnType<typeof mount>) => Promise<void>) {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()
      await select(wrapper)
      await goToConfirmStep(wrapper)
      return wrapper
    }

    const selections = [
      { kind: '座位', select: selectTwoSeats, summary: '已選 2 個座位' },
      { kind: '自動選位', select: quickPickTwoSeats, summary: '已選 2 個座位' },
      { kind: '計數票', select: enterTwoCountTickets, summary: '2 張計數票券' },
    ]
    const returns = [
      { via: '返回改選', goBack: async (wrapper: ReturnType<typeof mount>) => backToSelectionButton(wrapper).trigger('click') },
      { via: '瀏覽器上一頁', goBack: async () => browserBack() },
    ]

    it.each(selections.flatMap((selection) => returns.map((back) => ({ ...selection, ...back }))))(
      '[BW-CONFIRM-003] backToSelection_WhenLimitReached_KeepsSelectionStepAndSelections（$kind，$via）',
      async ({ select, summary, goBack }) => {
        const wrapper = await mountOnConfirmStepWithLimitReached(select)

        await goBack(wrapper)
        await flushPromises()

        expect(wrapper.findAll('.seat-btn')).toHaveLength(2)
        expect(checkoutSummary(wrapper)).toContain(summary)

        // 額度已滿時「自動選位」仍須擋下並說明原因，不得多選。
        await quickPickButton(wrapper).trigger('click')
        expect(actionError(wrapper).text()).toContain('最多購買 2 張')
        expect(checkoutSummary(wrapper)).toContain(summary)
      },
    )

    function quickPickCountInput(wrapper: ReturnType<typeof mount>) {
      return wrapper.find('.quick-pick .el-input-number input').element as HTMLInputElement
    }

    it.each(selections)('[BW-QUICK-009] quickPick_WhenLimitReached_ShowsZeroAndExplains（$kind）', async ({ select }) => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()
      expect(wrapper.find('.limit-hint').text()).toBe('每筆訂單限購 2 張')

      await select(wrapper)

      expect(quickPickCountInput(wrapper).value).toBe('0')
      expect(quickPickCountInput(wrapper).disabled).toBe(true)
      expect(wrapper.find('.limit-hint').text()).toBe('每筆訂單限購 2 張（已選滿）')
    })

    // 顯示 0 只是呈現，不可寫回買家填的張數；逐一取消時剩餘額度會先變小，也不可被輸入元件夾值改寫。
    it('[BW-QUICK-009] quickPick_WhenSeatsReleasedOneByOne_KeepsOriginalCount', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()
      await quickPickTwoSeats(wrapper)
      expect(quickPickCountInput(wrapper).value).toBe('0')

      const [firstSeat, secondSeat] = wrapper.findAll('.seat-btn')
      await firstSeat.trigger('click')
      expect(quickPickCountInput(wrapper).value).toBe('2')
      expect(quickPickCountInput(wrapper).disabled).toBe(false)
      expect(wrapper.find('.limit-hint').text()).toBe('每筆訂單限購 2 張')

      await secondSeat.trigger('click')
      expect(quickPickCountInput(wrapper).value).toBe('2')
      await findButtonByText(wrapper, '自動選位').trigger('click')
      expect(checkoutSummary(wrapper)).toContain('已選 2 個座位')
    })

    it('[BW-QUICK-009] quickPick_WhenTypedCountExceedsReleasedCapacity_ClampsToCapacity', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 4 }))
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()
      const quickPickInput = wrapper.find('.quick-pick .el-input-number input')
      await quickPickInput.setValue('4')
      await quickPickInput.trigger('change')
      await enterTwoCountTickets(wrapper)
      expect(quickPickCountInput(wrapper).value).toBe('4')

      await quickPickInput.setValue('3')
      await quickPickInput.trigger('change')

      expect(quickPickCountInput(wrapper).value).toBe('2')
    })

    it('[BW-QUICK-009] quickPick_WhenCountClearedAndLimitReached_ShowsLimitError', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()
      const quickPickInput = wrapper.find('.quick-pick .el-input-number input')
      await quickPickInput.setValue('')
      await quickPickInput.trigger('change')
      await enterTwoCountTickets(wrapper)

      await quickPickButton(wrapper).trigger('click')

      expect(actionError(wrapper).text()).toContain('每筆訂單最多購買 2 張')
    })

    // el-input-number 只在掛載時寫入 aria 屬性，從確認步驟返回時是以停用狀態掛載。
    it('[BW-QUICK-009] quickPick_WhenCapacityReleasedAfterReturning_IsExposedAsEnabled', async () => {
      const wrapper = await mountOnConfirmStepWithLimitReached(selectTwoSeats)
      await backToSelectionButton(wrapper).trigger('click')
      await flushPromises()
      expect(quickPickCountInput(wrapper).getAttribute('aria-disabled')).toBe('true')

      await wrapper.find('.seat-btn').trigger('click')

      expect(quickPickCountInput(wrapper).getAttribute('aria-disabled')).toBe('false')
      expect(quickPickCountInput(wrapper).getAttribute('aria-valuemin')).toBe('1')
      expect(quickPickCountInput(wrapper).value).toBe('1')
    })

    it('[BW-QUICK-010] selectionStep_OnlyNextStepIsPrimaryButton', async () => {
      const wrapper = mountPage({ useRealInputNumber: true })
      await flushPromises()

      const primaryButtons = wrapper.findAll('.purchase-column .el-button--primary').map((button) => button.text())
      expect(primaryButtons).toEqual(['下一步'])
    })

    it('[BW-CONFIRM-007] confirmOrder_WhenSeatTakenAndLimitReached_ShowsErrorOnSelectionStep', async () => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
      const wrapper = await mountOnConfirmStepWithLimitReached(selectTwoSeats)
      mockLatestSeats({ 'seat-1': 'Held' })

      await confirmOrder(wrapper)

      expect(wrapper.findAll('.seat-btn')).toHaveLength(2)
      expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留')
      expect(checkoutSummary(wrapper)).toContain('已選 1 個座位')
    })
  })

  it('[BW-CONFIRM-003] nextStep_AfterReturning_ResetsNoticeAgreement', async () => {
    const wrapper = await mountWithSelectionsOnConfirmStep()
    expect(isChecked(wrapper)).toBe(true)

    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    await nextButton(wrapper).trigger('click')
    await flushPromises()

    expect(confirmStep(wrapper).exists()).toBe(true)
    expect(isChecked(wrapper)).toBe(false)
    expect(isDisabled(confirmButton(wrapper))).toBe(true)
  })

  it('[BW-CONFIRM-003] forward_BackToConfirmStep_ResetsNoticeAgreement', async () => {
    const wrapper = await mountWithSelectionsOnConfirmStep()
    expect(isChecked(wrapper)).toBe(true)

    browserBack()
    await flushPromises()
    browserForward()
    await flushPromises()

    expect(confirmStep(wrapper).exists()).toBe(true)
    expect(isChecked(wrapper)).toBe(false)
  })

  it('[BW-CONFIRM-011] nextStep_EnteringConfirmStep_FocusesConfirmHeading', async () => {
    const wrapper = mountAttached()
    await flushPromises()
    await selectSeatAndCount(wrapper)

    await nextButton(wrapper).trigger('click')
    await flushPromises()

    const heading = wrapper.find('.confirm-step h2')
    expect(heading.text()).toBe('確認訂單內容')
    expect(document.activeElement).toBe(heading.element)
  })

  // 兩個同級標題並列時，買家分不清目前在選位還是確認。
  it('[BW-CONFIRM-021] purchaseColumn_WhenSwitchingSteps_ShowsOnlyCurrentStepHeading', async () => {
    const wrapper = mountPage()
    await flushPromises()
    const headings = () => wrapper.findAll('.purchase-column > h2, .confirm-step h2').map((heading) => heading.text())
    expect(headings()).toEqual(['選位購票'])

    await selectSeatAndCount(wrapper)
    await nextButton(wrapper).trigger('click')
    await flushPromises()
    expect(headings()).toEqual(['確認訂單內容'])

    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    expect(headings()).toEqual(['選位購票'])
  })

  it.each(['NotJoined', 'Waiting'] as const)(
    '[BW-CONFIRM-021] purchaseColumn_WhenQueueStatusIs%s_KeepsSelectionHeading',
    async (status) => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
      vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status, waitingCount: 2 }))
      const wrapper = mountPage()
      await flushPromises()

      expect(wrapper.find('.seat-btn').exists()).toBe(false)
      expect(wrapper.findAll('.purchase-column > h2').map((heading) => heading.text())).toEqual(['選位購票'])
    },
  )

  it.each([
    { isRealNameRequired: true, shouldShow: true },
    { isRealNameRequired: false, shouldShow: false },
  ])(
    '[BW-CONFIRM-013] confirmStep_RealNameRequiredEvent_ShowsRealNameNotice（需實名：$isRealNameRequired）',
    async ({ isRealNameRequired, shouldShow }) => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired }))
      vi.mocked(membersApi.getMyProfile).mockResolvedValue({ hasRegisteredRealName: true } as MemberProfile)
      const wrapper = await mountWithSelectionsOnConfirmStep()

      const confirmText = confirmStep(wrapper).text()
      expect(confirmText).toContain('確認訂單後，系統為你保留 10 分鐘；期限內未付款，訂單會自動取消並釋出座位與票券。')
      expect(confirmText).toContain('付款完成後才會出票，票券與 QR Code 可在「我的訂單」查看。')
      expect(confirmText).toContain('我已閱讀並同意注意事項')
      expect(confirmText.includes('本活動需實名，入場時須出示與登記資料相符的證件。')).toBe(shouldShow)
    },
  )

  it('[BW-CONFIRM-004] mount_WithConfirmStepQueryAndNoSelections_ReplacesToSelectionStep', async () => {
    applyQuery({ step: 'confirm' })

    const wrapper = mountPage()
    await flushPromises()

    expect(replaceMock).toHaveBeenCalledWith({ query: {} })
    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(wrapper.find('.seat-btn').exists()).toBe(true)
  })

  it('[BW-CONFIRM-010] confirmStep_WhenSalesEndPasses_ReplacesToSelectionAndDisablesNext', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ salesEndAtUtc: new Date(NOW + 60_000).toISOString() }))
    const wrapper = await mountWithSelectionsOnConfirmStep()

    vi.setSystemTime(NOW + 61_000)
    await vi.advanceTimersByTimeAsync(1000)
    await flushPromises()

    expect(replaceMock).toHaveBeenCalledWith({ query: {} })
    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(wrapper.find('.purchase-column .sales-prompt').text()).toContain('本活動已停售')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
  })

  it('[BW-CONFIRM-005] confirmOrder_WhilePlacingOrder_CallsApiOnceAndDisablesBack', async () => {
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmButton(wrapper).trigger('click')
    await flushPromises()
    ;(confirmButton(wrapper).element as HTMLButtonElement).click()
    await flushPromises()

    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
    expect(isDisabled(backToSelectionButton(wrapper))).toBe(true)
    pending.resolve({ id: 'order-1' } as PlaceOrderResult)
    await flushPromises()
  })

  // 照原樣重試就可能成功的錯誤停在確認步驟（design.md 決策 3），不清空、不重新查詢。
  it.each([
    { kind: '429', error: () => new ApiError(429, { status: 429, title: 'TooManyRequests' }), message: '請求過於頻繁，請稍後再試' },
    {
      kind: 'SalesNotOpen',
      error: () => new ApiError(409, { status: 409, title: 'SalesNotOpen', detail: 'english detail' }),
      message: '尚未開賣，請於開賣時間後再試',
    },
  ])('[BW-CONFIRM-006] confirmOrder_When429OrSalesNotOpen_StaysOnConfirmStepWithError（$kind）', async ({ error, message }) => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(error())
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmOrder(wrapper)

    expect(replaceMock).not.toHaveBeenCalled()
    expect(mockRoute.query.step).toBe('confirm')
    expect(isChecked(wrapper)).toBe(true)
    expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
    expect(wrapper.find('.confirm-count-item').text()).toContain('× 2')
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
    expect(confirmStepError(wrapper).text()).toContain(message)
    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    expect(isDisabled(confirmButton(wrapper))).toBe(false)
  })

  it('[BW-CONFIRM-007] confirmOrder_WhenGenericFailure_ReturnsToSelectionAndReloads', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmOrder(wrapper)

    expectReplacedToSelectionStep()
    expectSelectionsKept(wrapper)
    expect(actionError(wrapper).text()).toContain('下單失敗')
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(2)

    await nextButton(wrapper).trigger('click')
    await flushPromises()
    expect(isChecked(wrapper)).toBe(false)
  })

  it('[BW-ORDER-002] confirmOrder_WhenOneSeatTaken_RemovesOnlyThatSeat', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSeatsAndCountOnConfirmStep(2)
    mockLatestSeats({ 'seat-1': 'Held' })

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留')
    expect(checkoutSeatList(wrapper).text()).toBe('A-2')
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、2 張計數票券')
    expect(wrapper.text()).not.toContain(CONFLICT_DETAIL)
    expect(pushMock).toHaveBeenCalledTimes(1)
    expectReplacedToSelectionStep()
    expect(replaceMock).toHaveBeenCalledTimes(1)
  })

  it('[BW-ORDER-011] confirmOrder_WhenCountStockDropped_ReducesQuantityAndKeepsSeat', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()
    mockLatestCountStock(1)

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe('「站立區」數量已降為 1 張，其餘選擇已保留')
    expect((countInputFor(wrapper, '站立區').element as HTMLInputElement).value).toBe('1')
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、1 張計數票券')
  })

  it('[BW-KEEP-001] confirmOrder_WhenMultipleSeatsTaken_RemovesAllOfThem', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSeatsAndCountOnConfirmStep(3)
    mockLatestSeats({ 'seat-1': 'Held', 'seat-3': 'Sold' }, 3)

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe('A 區 1 號、A 區 3 號已無法購買，已從選擇中移除，其餘選擇已保留')
    expect(checkoutSeatList(wrapper).text()).toBe('A-2')
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、2 張計數票券，總金額 NT$2,000')
  })

  it('[BW-KEEP-002] confirmOrder_WhenCountSoldOut_ResetsQuantityAndKeepsSeat', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()
    mockLatestCountStock(0)

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe('「站立區」已售完，已從選擇中移除，其餘選擇已保留')
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、0 張計數票券')
  })

  it('[BW-KEEP-003] confirmOrder_WhenNothingInvalid_KeepsAllSelectionsAndCanContinue', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmOrder(wrapper)
    expectSelectionsKept(wrapper)
    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
    expect(vi.mocked(ordersApi.placeOrder).mock.calls[1]).toEqual(vi.mocked(ordersApi.placeOrder).mock.calls[0])
    expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation('order-1'))
  })

  it.each([
    { kind: '活動', failReload: () => vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network')) },
    { kind: '座位', failReload: () => vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(new Error('network')) },
    { kind: '票種', failReload: () => vi.mocked(eventsApi.getTicketTypes).mockRejectedValueOnce(new Error('network')) },
  ])('[BW-KEEP-004][BW-KEEP-MSG-004] confirmOrder_WhenReloadFails_KeepsAllSelectionsAndShowsBothErrors（$kind）', async ({ failReload }) => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()
    // 其他查詢回報已失效：任一項失敗就不得拿部分結果判斷。
    mockLatestSeats({ 'seat-1': 'Held' })
    mockLatestCountStock(0)
    failReload()

    await confirmOrder(wrapper)

    expectSelectionsKept(wrapper)
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(actionError(wrapper).text()).toBe(KEPT_AFTER_CONFLICT_MESSAGE)
  })

  async function mountWithFailedReloadAfterOrderFailure(seatCount: number) {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSeatsAndCountOnConfirmStep(seatCount)
    vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network'))
    await confirmOrder(wrapper)
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    return wrapper
  }

  // 先前因查詢失敗而無從判斷的選擇，重試成功後就能判斷；不檢查會讓買家帶著已失效的座位再次下單。
  it('[BW-DETAIL-RETRY-004] retry_AfterOrderFailureReloadFailed_RemovesOnlyInvalidSelections', async () => {
    const wrapper = await mountWithFailedReloadAfterOrderFailure(2)
    mockLatestSeats({ 'seat-1': 'Held' })

    await clickRetry(wrapper)

    expect(pageError(wrapper).exists()).toBe(false)
    expect(checkoutSeatList(wrapper).text()).toBe('A-2')
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、2 張計數票券')
    expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留')
  })

  it('[BW-DETAIL-RETRY-004] retry_WhenNothingInvalid_KeepsAllSelections', async () => {
    const wrapper = await mountWithFailedReloadAfterOrderFailure(2)

    await clickRetry(wrapper)

    expect(pageError(wrapper).exists()).toBe(false)
    expect(checkoutSummary(wrapper)).toContain('已選 2 個座位、2 張計數票券')
    expect(isDisabled(nextButton(wrapper))).toBe(false)
  })

  it('[BW-DETAIL-RETRY-005] retry_WhileReloading_CannotSubmitUntilChecked', async () => {
    const wrapper = await mountWithFailedReloadAfterOrderFailure(2)
    const latestSeats = deferred<EventSeat[]>()
    vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(latestSeats.promise)

    await clickRetry(wrapper)
    expect(isDisabled(nextButton(wrapper))).toBe(true)

    latestSeats.resolve(buildSeats(2, { 'seat-1': 'Held' }))
    await flushPromises()
    expect(isDisabled(nextButton(wrapper))).toBe(false)
    expect(checkoutSeatList(wrapper).text()).toBe('A-2')
  })

  // 「重試」只重新查詢活動資料，對排隊資格沒有作用，換成其他頁面錯誤後不可留著。
  it('[BW-DETAIL-RETRY-006] retry_WhenPageErrorIsReplacedByQueueError_IsNotShown', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    const wrapper = await mountWithFailedReloadAfterOrderFailure(2)
    expect(retryButton(wrapper)).toBeDefined()
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))

    await submitOrder(wrapper)

    expect(pageError(wrapper).text()).toContain('排隊資格已逾時或尚未入場')
    expect(retryButton(wrapper)).toBeUndefined()
    wrapper.unmount()
  })

  it('[BW-KEEP-MSG-004] confirmOrder_WhenConflictWithoutInvalidSelection_ShowsKeptMessage', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe(KEPT_AFTER_CONFLICT_MESSAGE)
    expect(wrapper.text()).not.toContain(CONFLICT_DETAIL)
    expect(pageError(wrapper).exists()).toBe(false)
  })

  it.each([
    { kind: '500', error: () => new ApiError(500, null) },
    { kind: '連線失敗', error: () => new TypeError('Failed to fetch') },
  ])('[BW-KEEP-005] confirmOrder_WhenServerOrNetworkError_RemovesOnlyInvalidSeat（$kind）', async ({ error }) => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(error())
    const wrapper = await mountWithSeatsAndCountOnConfirmStep(2)
    mockLatestSeats({ 'seat-2': 'Sold' })

    await confirmOrder(wrapper)

    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、2 張計數票券')
    expect(checkoutSeatList(wrapper).text()).toBe('A-1')
  })

  it('[BW-KEEP-MSG-001] confirmOrder_WhenAllSelectionsInvalid_AsksToReselect', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()
    mockLatestSeats({ 'seat-1': 'Sold' })
    mockLatestCountStock(0)

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe(
      'A 區 1 號已無法購買，已從選擇中移除；「站立區」已售完，已從選擇中移除，請重新選擇',
    )
    expect(checkoutSummary(wrapper)).toContain('已選 0 個座位、0 張計數票券')
    expect(isDisabled(nextButton(wrapper))).toBe(true)
  })

  it.each([
    { kind: '400 有失效', status: 400, title: 'Validation', isSeatTaken: true },
    { kind: '400 無失效', status: 400, title: 'Validation', isSeatTaken: false },
    { kind: '409 但 title 不是 Conflict', status: 409, title: 'Other', isSeatTaken: false },
    { kind: 'title 為 Conflict 但不是 409', status: 400, title: 'Conflict', isSeatTaken: false },
  ])('[BW-KEEP-MSG-005] confirmOrder_WhenOtherError_AppendsInvalidSelectionsToOriginalMessage（$kind）', async ({ status, title, isSeatTaken }) => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(status, { status, title, detail: '原本的錯誤訊息。' }))
    const wrapper = await mountWithSelectionsOnConfirmStep()
    if (isSeatTaken) mockLatestSeats({ 'seat-1': 'Held' })

    await confirmOrder(wrapper)

    expect(actionError(wrapper).text()).toBe(
      isSeatTaken ? '原本的錯誤訊息。 A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留' : '原本的錯誤訊息。',
    )
    expect(checkoutSummary(wrapper)).toContain(isSeatTaken ? '已選 0 個座位、2 張計數票券' : '已選 1 個座位、2 張計數票券')
  })

  it('[BW-KEEP-006] confirmOrder_WhileReloadingAfterFailure_CannotSubmitAgain', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSeatsAndCountOnConfirmStep(3)
    const latestSeats = deferred<EventSeat[]>()
    vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(latestSeats.promise)
    await confirmOrder(wrapper)

    expect(isDisabled(nextButton(wrapper))).toBe(true)
    // 查詢期間買家自己取消 A-2：之後不得依舊內容加回。
    await wrapper.findAll('.seat-btn')[1].trigger('click')
    // 錯誤退回以 replace 移除 step，用 push 模擬買家自行回到確認步驟。
    await pushMock({ query: { step: 'confirm' } })
    await flushPromises()
    await noticeCheckbox(wrapper).setValue(true)
    // 按鈕為 loading 時 trigger 會被 test-utils 略過，改以元件事件驗證處理函式本身的防護。
    wrapper.findAllComponents({ name: 'ElButton' }).find((button) => button.text() === '確認訂單')?.vm.$emit('click')
    await flushPromises()
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)

    latestSeats.resolve(buildSeats(3, { 'seat-1': 'Held' }))
    await flushPromises()

    expect(confirmStep(wrapper).exists()).toBe(true)
    // 勾選是針對移除前的內容，內容變動後須重新同意。
    expect(isChecked(wrapper)).toBe(false)
    browserBack()
    await flushPromises()
    expect(checkoutSeatList(wrapper).text()).toBe('A-3')
    expect(isDisabled(nextButton(wrapper))).toBe(false)
  })

  it('[BW-DETAIL-002] confirmOrder_WhenEventNoLongerExists_ShowsNotFound', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(404, { status: 404, title: 'NotFound' }))
    const wrapper = await mountWithSelectionsOnConfirmStep()
    vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new ApiError(404, { status: 404, title: 'NotFound' }))

    await confirmOrder(wrapper)

    expect(wrapper.text()).toContain('找不到這個活動')
    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    expect(mockRoute.query.step).toBeUndefined()
  })

  it('confirmOrder_WhenUnmountedDuringReload_IgnoresLateResponse', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(buildConflictError())
    const wrapper = await mountWithSelectionsOnConfirmStep()
    const latestSeats = deferred<EventSeat[]>()
    vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(latestSeats.promise)
    await confirmOrder(wrapper)
    const navigationCount = replaceMock.mock.calls.length + pushMock.mock.calls.length

    wrapper.unmount()
    latestSeats.resolve(buildSeats(2, { 'seat-1': 'Held' }))
    await flushPromises()

    expect(replaceMock.mock.calls.length + pushMock.mock.calls.length).toBe(navigationCount)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
  })

  it('[BW-ORDER-014] confirmOrder_WithZeroQuantityCountType_OmitsItFromRequest', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.find('.seat-btn').trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    await countInputFor(wrapper, '站立區').setValue(0)

    await submitOrder(wrapper)

    expect(ordersApi.placeOrder).toHaveBeenCalledWith([{ eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' }])
  })

  // 三種錯誤都退回選位、保留內容；各自的提示沿用原 Requirement 的位置（design.md 決策 3）。
  it.each([
    {
      kind: 'QueueAdmissionRequired',
      arrange: () => {
        vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
        vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
        return new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' })
      },
      verify: (wrapper: ReturnType<typeof mount>) => {
        expect(pageError(wrapper).text()).toContain('排隊資格已逾時或尚未入場')
        expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(2)
      },
    },
    {
      kind: 'RealNameRequired',
      arrange: () => {
        vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
        vi.mocked(membersApi.getMyProfile).mockResolvedValue({ hasRegisteredRealName: true } as MemberProfile)
        return new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' })
      },
      verify: (wrapper: ReturnType<typeof mount>) => {
        expect(wrapper.text()).toContain('購票前需先登記實名')
        expect(wrapper.text()).not.toContain('下單失敗')
        expect(actionError(wrapper).exists()).toBe(false)
      },
    },
    {
      kind: 'SalesClosed',
      arrange: () => new ApiError(409, { status: 409, title: 'SalesClosed', detail: 'english detail' }),
      verify: (wrapper: ReturnType<typeof mount>) => {
        expect(wrapper.find('.purchase-column .sales-prompt').text()).toContain('本活動已停售')
        expect(isDisabled(nextButton(wrapper))).toBe(true)
      },
    },
  ])(
    '[BW-CONFIRM-008] confirmOrder_WhenQueueRealNameOrSalesClosed_ReturnsToSelectionKeepingSelections（$kind）',
    async ({ arrange, verify }) => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(arrange())
      const wrapper = await mountWithSelectionsOnConfirmStep()

      await confirmOrder(wrapper)

      expectReplacedToSelectionStep()
      expectSelectionsKept(wrapper)
      expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
      verify(wrapper)
    },
  )

  it('[BW-CONFIRM-009] confirmOrder_When401_RedirectsToLoginWithoutStepQuery', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(401, { detail: 'unauthorized' }))
    const wrapper = await mountWithSelectionsOnConfirmStep()
    expect(mockRoute.fullPath).toContain('step=confirm')

    await confirmOrder(wrapper)

    expect(pushMock).toHaveBeenLastCalledWith({ path: '/login', query: { redirect: '/events/event-1' } })
  })

  // 換頁尚未完成（守衛已觸發、元件還在）與已卸載都算已離開：兩者都不能把買家拉到訂單明細頁。
  it.each([
    { when: '已卸載', leave: (wrapper: ReturnType<typeof mount>) => wrapper.unmount() },
    { when: '離開導覽進行中', leave: () => startLeavingPage() },
  ])('[BW-CONFIRM-014] confirmOrder_WhenPageLeftBeforeSuccess_ShowsMessageWithoutNavigating（$when）', async ({ leave }) => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    pushMock.mockClear()
    replaceMock.mockClear()

    leave(wrapper)
    pending.resolve({ id: 'order-late' } as PlaceOrderResult)
    await flushPromises()

    expect(replaceMock).not.toHaveBeenCalled()
    expect(pushMock).not.toHaveBeenCalled()
    expect(successSpy).toHaveBeenCalledWith('訂單已建立，請到「我的訂單」完成付款')
    successSpy.mockRestore()
  })

  it('[BW-CONFIRM-009] confirmOrder_When401AfterLeavingPage_DoesNotRedirectToLogin', async () => {
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    pushMock.mockClear()
    replaceMock.mockClear()

    startLeavingPage()
    pending.reject(new ApiError(401, { detail: 'unauthorized' }))
    await flushPromises()

    expect(pushMock).not.toHaveBeenCalled()
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('[BW-CONFIRM-015] confirmOrder_WhenSucceeded_ReplacesToOrderDetail', async () => {
    vi.mocked(ordersApi.placeOrder).mockResolvedValueOnce({ id: 'order-123' } as PlaceOrderResult)
    const wrapper = await mountWithSelectionsOnConfirmStep()

    await confirmOrder(wrapper)

    expect(replaceMock).toHaveBeenCalledTimes(1)
    expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation('order-123'))
    // 唯一一次 push 是進入確認步驟；成功後不新增瀏覽紀錄。
    expect(pushMock).toHaveBeenCalledTimes(1)
    expect(pushMock).toHaveBeenCalledWith({ query: { step: 'confirm' } })
  })

  describe('[BW-CONFIRM-016] confirmOrder_WhenBackPressedBeforeResponse_HandlesSuccessAnd429OnSelectionStep', () => {
    async function confirmThenGoBack() {
      const pending = deferred<PlaceOrderResult>()
      vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
      const wrapper = await mountWithSelectionsOnConfirmStep()
      await confirmButton(wrapper).trigger('click')
      browserBack()
      await flushPromises()
      expect(confirmStep(wrapper).exists()).toBe(false)
      return { wrapper, pending }
    }

    it('成功', async () => {
      const { pending } = await confirmThenGoBack()

      pending.resolve({ id: 'order-back-1' } as PlaceOrderResult)
      await flushPromises()

      expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation('order-back-1'))
    })

    it('429', async () => {
      const { wrapper, pending } = await confirmThenGoBack()

      pending.reject(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
      await flushPromises()

      expect(replaceMock).not.toHaveBeenCalled()
      expectSelectionsKept(wrapper)
      expect(actionError(wrapper).text()).toContain('請求過於頻繁，請稍後再試')
    })
  })

  // 送出中「下一步」是 loading（disabled），返回當下 focus() 無效；必須等送出結束才把焦點交給它（design.md 決策 7）。
  it('[BW-CONFIRM-016] backToSelection_WhileSubmitting_FocusesNextButtonAfterResponse', async () => {
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = mountAttached()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await goToConfirmStep(wrapper)
    await confirmButton(wrapper).trigger('click')
    browserBack()
    await flushPromises()

    pending.reject(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
    await flushPromises()

    expect(isDisabled(nextButton(wrapper))).toBe(false)
    expect(document.activeElement).toBe(nextButton(wrapper).element)
  })

  // 錯誤退回只以 role="alert" 公告，不搶焦點（design.md 決策 7）；送出結束後也不能延後把焦點移到「下一步」。
  it('[BW-CONFIRM-008] confirmOrder_WhenErrorReturnsToSelection_DoesNotMoveFocusToNextButton', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = mountAttached()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await goToConfirmStep(wrapper)
    ;(confirmButton(wrapper).element as HTMLElement).focus()

    await confirmOrder(wrapper)

    expectSelectionsKept(wrapper)
    expect(isDisabled(nextButton(wrapper))).toBe(false)
    expect(document.activeElement).not.toBe(nextButton(wrapper).element)
  })

  // 離開導覽失敗（目標頁載入失敗或被取消）時買家仍在本頁：確認訂單成功必須照常開啟訂單明細，不能停在可再按一次的確認步驟。
  it.each([
    { via: '導覽被取消', failLeaving: (to: object) => afterEachHook?.(to, {}, { type: 4 }) },
    { via: '目標頁載入失敗', failLeaving: (to: object) => navigationErrorHook?.(new Error('chunk load failed'), to) },
  ])('[BW-CONFIRM-015][BW-CONFIRM-019] confirmOrder_AfterLeavingNavigationFailed_ReplacesToOrderDetail（$via）', async ({ failLeaving }) => {
    vi.mocked(ordersApi.placeOrder).mockResolvedValueOnce({ id: 'order-after-failed-leave' } as PlaceOrderResult)
    const wrapper = await mountWithSelectionsOnConfirmStep()

    failLeaving(startLeavingPage())
    await confirmOrder(wrapper)

    expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation('order-after-failed-leave'))
  })

  // 訂單已建立後導頁失敗，不能顯示「下單失敗」讓買家重下；也不能停在確認步驟讓買家再按一次（design.md 決策 4）。
  it.each([
    {
      via: '導覽 reject',
      failNavigation: async (to: object) => {
        navigationErrorHook?.(new Error('chunk load failed'), to)
        throw new Error('chunk load failed')
      },
    },
    {
      via: '導覽被取消',
      failNavigation: async (to: object) => {
        const failure = { type: 4 }
        afterEachHook?.(to, {}, failure)
        return failure
      },
    },
  ])('[BW-CONFIRM-018][BW-DETAIL-004] confirmOrder_WhenNavigationToOrderDetailFails_ShowsSuccessAndReturnsToRefreshedSelection（$via）', async ({ failNavigation }) => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    vi.mocked(ordersApi.placeOrder).mockResolvedValueOnce({ id: 'order-nav-failed' } as PlaceOrderResult)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    const applyReplace = replaceMock.getMockImplementation()
    replaceMock.mockImplementation(async (location: unknown) => {
      if ((location as { name?: string }).name !== 'order-detail') return applyReplace?.(location as never)
      // replaceMock 宣告回傳 Promise<void>；真實 router.replace 被取消時會 resolve 成 NavigationFailure。
      return failNavigation(startLeavingPage({ name: 'order-detail' })) as Promise<never>
    })

    await confirmOrder(wrapper)

    expect(successSpy).toHaveBeenCalledWith('訂單已建立，請到「我的訂單」完成付款')
    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(checkoutSummary(wrapper)).toContain('已選 0 個座位、0 張計數票券')
    expect(wrapper.text()).not.toContain('下單失敗')
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEvents).not.toHaveBeenCalled()
    successSpy.mockRestore()
  })

  // 連點離頁連結：前一個導覽被後一個取代而回報失敗，買家仍在離開途中，成功回應不能把他拉到訂單明細（design.md 決策 4）。
  it('[BW-CONFIRM-014] confirmOrder_WhenEarlierLeavingNavigationSuperseded_StillTreatsPageAsLeft', async () => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    replaceMock.mockClear()

    const firstClick = startLeavingPage({ path: '/orders' })
    startLeavingPage({ path: '/orders' })
    afterEachHook?.(firstClick, {}, { type: 8 })
    pending.resolve({ id: 'order-superseded' } as PlaceOrderResult)
    await flushPromises()

    expect(replaceMock).not.toHaveBeenCalled()
    expect(successSpy).toHaveBeenCalledWith('訂單已建立，請到「我的訂單」完成付款')
    successSpy.mockRestore()
  })

  // 導向訂單明細途中買家另點連結取代了這次導頁：只告知成功，不能再改步驟（會取消買家的導覽）或重新載入。
  it('[BW-CONFIRM-018] confirmOrder_WhenNavigationToOrderDetailSupersededByBuyer_OnlyShowsSuccess', async () => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    vi.mocked(ordersApi.placeOrder).mockResolvedValueOnce({ id: 'order-superseded-nav' } as PlaceOrderResult)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    const applyReplace = replaceMock.getMockImplementation()
    replaceMock.mockImplementation(async (location: unknown) => {
      if ((location as { name?: string }).name !== 'order-detail') return applyReplace?.(location as never)
      const toOrderDetail = startLeavingPage({ name: 'order-detail' })
      startLeavingPage({ path: '/orders' })
      const failure = { type: 8 }
      afterEachHook?.(toOrderDetail, {}, failure)
      return failure as never
    })

    await confirmOrder(wrapper)

    expect(successSpy).toHaveBeenCalledWith('訂單已建立，請到「我的訂單」完成付款')
    expect(replaceMock).toHaveBeenCalledTimes(1)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
    successSpy.mockRestore()
  })

  it('[BW-CONFIRM-022] purchaseHeading_WhenOrderSucceedsWhileLeavingAndStepQueryRemains_ShowsSelectionTitle', async () => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    startLeavingPage()

    pending.resolve({ id: 'order-while-leaving' } as PlaceOrderResult)
    await flushPromises()

    expect(mockRoute.query.step).toBe('confirm')
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(wrapper.find('.purchase-column > h2').text()).toBe('選位購票')
    successSpy.mockRestore()
  })

  // 回應落在離頁途中、之後離頁才失敗：買家留在本頁，不能停在仍可再按的確認步驟（計數票會重複下單）。
  it.each([
    { via: '導覽被取消', failLeaving: (to: object) => afterEachHook?.(to, {}, { type: 4 }) },
    { via: '目標頁載入失敗', failLeaving: (to: object) => navigationErrorHook?.(new Error('chunk load failed'), to) },
  ])('[BW-CONFIRM-020][BW-DETAIL-004] confirmOrder_WhenLeavingFailsAfterSuccess_ReturnsToRefreshedSelection（$via）', async ({ failLeaving }) => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    const leavingTarget = startLeavingPage()
    pending.resolve({ id: 'order-before-failed-leave' } as PlaceOrderResult)
    await flushPromises()

    failLeaving(leavingTarget)
    await flushPromises()

    expect(successSpy).toHaveBeenCalledWith('訂單已建立，請到「我的訂單」完成付款')
    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(checkoutSummary(wrapper)).toContain('已選 0 個座位、0 張計數票券')
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEvents).not.toHaveBeenCalled()

    // 重載只補一次：之後沒有新訂單的離頁失敗不再重載。
    failLeaving(startLeavingPage())
    await flushPromises()
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    successSpy.mockRestore()
  })

  // 離頁失敗後的重新同步不擋下單，它的載入失敗可能在另一筆訂單送出途中出現；此時重試若解除送出鎖，同一筆會重複下單。
  it('[BW-DETAIL-RETRY-007] retry_WhileAnotherOrderIsInFlight_DoesNotReleaseSubmitLock', async () => {
    const firstOrder = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(firstOrder.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmOrder(wrapper)
    const leavingTarget = startLeavingPage()
    firstOrder.resolve({ id: 'order-1' } as PlaceOrderResult)
    await flushPromises()
    let failResync: (error: Error) => void = () => {}
    vi.mocked(eventsApi.getEventById).mockReturnValueOnce(new Promise((_resolve, reject) => { failResync = reject }))
    afterEachHook?.(leavingTarget, {}, { type: 4 })
    await flushPromises()

    const secondOrder = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(secondOrder.promise)
    await countInputFor(wrapper, '站立區').setValue(1)
    await submitOrder(wrapper)
    failResync(new Error('network'))
    await flushPromises()
    expect(findButtonByText(wrapper, '重試').attributes('disabled')).toBeDefined()
    // 直接觸發元件事件，確認處理函式本身也會擋下，不只依賴按鈕的 disabled
    wrapper.findAllComponents({ name: 'ElButton' }).find((button) => button.text() === '重試')?.vm.$emit('click', new MouseEvent('click'))
    await flushPromises()
    wrapper.findAllComponents({ name: 'ElButton' }).find((button) => button.text() === '確認訂單')?.vm.$emit('click')
    await flushPromises()

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
    secondOrder.resolve({ id: 'order-2' } as PlaceOrderResult)
    await flushPromises()
  })

  // 可重試的錯誤（BW-CONFIRM-006）落在離頁途中、之後離頁失敗：確認步驟仍可顯示，維持停在確認步驟讓買家重試。
  it('[BW-CONFIRM-020] confirmOrder_WhenLeavingFailsAfter429_StaysOnConfirmStepForRetry', async () => {
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    const leavingTarget = startLeavingPage()
    pending.reject(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
    await flushPromises()

    afterEachHook?.(leavingTarget, {}, { type: 4 })
    await flushPromises()

    expect(mockRoute.query.step).toBe('confirm')
    expect(confirmStep(wrapper).exists()).toBe(true)
    expect(isDisabled(confirmButton(wrapper))).toBe(false)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
  })

  // 需退回選位但確認步驟仍可顯示的錯誤（403 RealNameRequired）落在離頁途中：離頁失敗後要補做退回（spec 的錯誤分流）。
  it('[BW-CONFIRM-020] confirmOrder_WhenLeavingFailsAfterRealNameRequired_ReturnsToSelectionStep', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    const leavingTarget = startLeavingPage()
    pending.reject(new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' }))
    await flushPromises()
    expect(mockRoute.query.step).toBe('confirm')

    afterEachHook?.(leavingTarget, {}, { type: 4 })
    await flushPromises()

    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
  })

  // 補做退回後旗標須清掉：否則下一次離頁途中收到可重試的 429，離頁失敗時會被錯誤退回（違反 BW-CONFIRM-006）。
  it('[BW-CONFIRM-020] confirmOrder_WhenSecondLeaveFailsAfter429_StaysOnConfirmStepDespiteEarlierReturn', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isRealNameRequired: true }))
    const first = deferred<PlaceOrderResult>()
    const second = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    const firstLeave = startLeavingPage()
    first.reject(new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' }))
    await flushPromises()
    afterEachHook?.(firstLeave, {}, { type: 4 })
    await flushPromises()
    expect(mockRoute.query.step).toBeUndefined()

    await goToConfirmStep(wrapper)
    await confirmButton(wrapper).trigger('click')
    const secondLeave = startLeavingPage()
    second.reject(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
    await flushPromises()
    afterEachHook?.(secondLeave, {}, { type: 4 })
    await flushPromises()

    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
    expect(mockRoute.query.step).toBe('confirm')
    expect(confirmStep(wrapper).exists()).toBe(true)
  })

  // 送出中離頁、頁面已卸載後才收到 403 QueueAdmissionRequired：查一次排隊狀態無妨，但不能再排程輪詢。
  it('[BW-CONFIRM-014] confirmOrder_WhenQueueAdmissionRequiredAfterUnmount_DoesNotStartQueuePolling', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    wrapper.unmount()
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Waiting' }))
    vi.useFakeTimers()
    try {
      pending.reject(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
      await vi.advanceTimersByTimeAsync(0)
      const callsAfterResponse = vi.mocked(queueApi.getMyQueueStatus).mock.calls.length

      await vi.advanceTimersByTimeAsync(15000)

      expect(vi.mocked(queueApi.getMyQueueStatus).mock.calls.length).toBe(callsAfterResponse)
    } finally {
      vi.useRealTimers()
    }
  })

  // 導向訂單明細被買家的連結取代、買家的導覽又失敗：同樣要退回選位並重新載入。
  it('[BW-CONFIRM-020] confirmOrder_WhenBuyerLinkFailsAfterSupersedingOrderDetail_ReturnsToRefreshedSelection', async () => {
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
    vi.mocked(ordersApi.placeOrder).mockResolvedValueOnce({ id: 'order-superseded-then-failed' } as PlaceOrderResult)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    const applyReplace = replaceMock.getMockImplementation()
    let buyerTarget: object = {}
    replaceMock.mockImplementation(async (location: unknown) => {
      if ((location as { name?: string }).name !== 'order-detail') return applyReplace?.(location as never)
      const toOrderDetail = startLeavingPage({ name: 'order-detail' })
      buyerTarget = startLeavingPage({ path: '/orders' })
      const failure = { type: 8 }
      afterEachHook?.(toOrderDetail, {}, failure)
      return failure as never
    })
    await confirmOrder(wrapper)

    navigationErrorHook?.(new Error('chunk load failed'), buyerTarget)
    await flushPromises()

    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    vi.mocked(ElMessage.success).mockRestore()
  })

  // 離頁途中下單失敗：退回選位被略過；離頁失敗後網址不能留著 step=confirm，否則會跳過「下一步」直接留在確認步驟。
  it('[BW-CONFIRM-020] confirmOrder_WhenLeavingFailsAfterGenericFailure_ReturnsToSelectionKeepingSelections', async () => {
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmButton(wrapper).trigger('click')
    const leavingTarget = startLeavingPage()
    mockLatestCountStock(1)
    pending.reject(new ApiError(500, null))
    await flushPromises()
    expect(mockRoute.query.step).toBe('confirm')

    afterEachHook?.(leavingTarget, {}, { type: 4 })
    await flushPromises()

    expect(mockRoute.query.step).toBeUndefined()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(checkoutSummary(wrapper)).toContain('已選 1 個座位、1 張計數票券')
  })

  // 送出中上一頁又下一頁回到確認步驟後，先前等送出結束才移焦點的動作必須取消，錯誤退回時不搶焦點（design.md 決策 7）。
  it('[BW-CONFIRM-008] confirmOrder_WhenErrorAfterBackThenForward_DoesNotMoveFocusToNextButton', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    const pending = deferred<PlaceOrderResult>()
    vi.mocked(ordersApi.placeOrder).mockReturnValue(pending.promise)
    const wrapper = mountAttached()
    await flushPromises()
    await selectSeatAndCount(wrapper)
    await goToConfirmStep(wrapper)
    await confirmButton(wrapper).trigger('click')
    browserBack()
    await flushPromises()
    browserForward()
    await flushPromises()
    if (!confirmStep(wrapper).exists()) throw new Error('下一頁後沒有回到確認步驟')

    pending.reject(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    await flushPromises()

    expectSelectionsKept(wrapper)
    expect(isDisabled(nextButton(wrapper))).toBe(false)
    expect(document.activeElement).not.toBe(nextButton(wrapper).element)
  })

  it('[BW-CONFIRM-017] actionError_WhenSwitchingSteps_IsKeptUntilNextPrecheckPasses', async () => {
    vi.mocked(ordersApi.placeOrder)
      .mockRejectedValueOnce(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
      .mockReturnValueOnce(new Promise(() => {}))
    const wrapper = await mountWithSelectionsOnConfirmStep()
    await confirmOrder(wrapper)
    expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')

    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    expect(actionError(wrapper).text()).toContain('請求過於頻繁')

    browserForward()
    await flushPromises()
    expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')

    // 未勾選注意事項時前置檢查不通過，訊息不清除。
    ;(confirmButton(wrapper).element as HTMLButtonElement).click()
    await flushPromises()
    expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)

    await noticeCheckbox(wrapper).setValue(true)
    await confirmOrder(wrapper)
    expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
    expect(confirmStepError(wrapper).exists()).toBe(false)
  })
})

describe('EventDetailPage 以單一活動 API 載入（public-event-detail-endpoint）', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((res) => {
      resolve = res
    })
    return { promise, resolve }
  }

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEvents).mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
  })

  it('[BW-DETAIL-001] loadData_OnMount_CallsGetEventByIdWithRouteIdInParallelAndNotGetEvents', async () => {
    const pendingEvent = deferred<EventSummary>()
    const pendingSeats = deferred<EventSeat[]>()
    const pendingTicketTypes = deferred<TicketType[]>()
    vi.mocked(eventsApi.getEventById).mockReturnValue(pendingEvent.promise)
    vi.mocked(eventsApi.getEventSeats).mockReturnValue(pendingSeats.promise)
    vi.mocked(eventsApi.getTicketTypes).mockReturnValue(pendingTicketTypes.promise)
    const wrapper = mountPage()
    await flushPromises()

    // 三個請求在任一者 resolve 前皆已發出（並行，不是前一個完成才發下一個）。
    expect(eventsApi.getEventById).toHaveBeenCalledWith('event-1')
    expect(eventsApi.getEventSeats).toHaveBeenCalledWith('event-1')
    expect(eventsApi.getTicketTypes).toHaveBeenCalledWith('event-1')
    expect(eventsApi.getEvents).not.toHaveBeenCalled()

    pendingEvent.resolve(buildEvent())
    pendingSeats.resolve([buildSeat()])
    pendingTicketTypes.resolve([buildSeatTicketType()])
    await flushPromises()
    expect(wrapper.text()).toContain('Concert')
    expect(wrapper.text()).not.toContain('找不到這個活動')
  })

  it('[BW-DETAIL-002] loadData_WhenAllThreeRequestsReturn404_ShowsNotFoundWithoutErrorAlert', async () => {
    const notFound = () => new ApiError(404, { status: 404, title: 'NotFound' })
    vi.mocked(eventsApi.getEventById).mockRejectedValue(notFound())
    vi.mocked(eventsApi.getEventSeats).mockRejectedValue(notFound())
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(notFound())
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('找不到這個活動')
    expect(pageError(wrapper).exists()).toBe(false)
  })

  it('[BW-DETAIL-002] loadData_WhenEventIs404ButSeatsAndTicketTypesFailWith500_ShowsNotFoundWithoutErrorAlert', async () => {
    vi.mocked(eventsApi.getEventById).mockRejectedValue(new ApiError(404, { status: 404, title: 'NotFound' }))
    vi.mocked(eventsApi.getEventSeats).mockRejectedValue(new ApiError(500, null))
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(new ApiError(500, null))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('找不到這個活動')
    expect(pageError(wrapper).exists()).toBe(false)
  })

  it.each([
    { name: '僅活動請求 500', seats: () => Promise.resolve([buildSeat()]), ticketTypes: () => Promise.resolve([buildSeatTicketType()]) },
    {
      name: '活動 500 且座位／票種 404',
      seats: () => Promise.reject(new ApiError(404, { status: 404, title: 'NotFound' })),
      ticketTypes: () => Promise.reject(new ApiError(404, { status: 404, title: 'NotFound' })),
    },
  ])('[BW-DETAIL-003] loadData_WhenEventRequestFailsWith500_ShowsLoadFailedNotNotFound（$name）', async ({ seats, ticketTypes }) => {
    vi.mocked(eventsApi.getEventById).mockRejectedValue(new ApiError(500, null))
    vi.mocked(eventsApi.getEventSeats).mockImplementation(seats)
    vi.mocked(eventsApi.getTicketTypes).mockImplementation(ticketTypes)
    const wrapper = mountPage()
    await flushPromises()

    // ApiError 的訊息取自回應本身（toErrorMessage），固定文案「載入活動資訊失敗」由非 ApiError 的 BW-FLOW-004 案例鎖定。
    expect(pageError(wrapper).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('找不到這個活動')
  })

  it.each([
    { name: '座位 500', seatsFail: true },
    { name: '票種 500', seatsFail: false },
  ])('[BW-DETAIL-005] loadData_WhenEventSucceedsButSeatsOrTicketTypesFail_ShowsLoadFailed（$name）', async ({ seatsFail }) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockImplementation(() =>
      seatsFail ? Promise.reject(new ApiError(500, null)) : Promise.resolve([buildSeat()]),
    )
    vi.mocked(eventsApi.getTicketTypes).mockImplementation(() =>
      seatsFail ? Promise.resolve([buildSeatTicketType()]) : Promise.reject(new ApiError(500, null)),
    )
    const wrapper = mountPage()
    await flushPromises()

    // ApiError 的訊息取自回應本身（toErrorMessage），固定文案「載入活動資訊失敗」由非 ApiError 的 BW-FLOW-004 案例鎖定。
    expect(pageError(wrapper).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('找不到這個活動')
    expect(wrapper.text()).not.toContain('Concert')
  })

  it.each([
    { name: '活動', fail: () => vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network')) },
    { name: '座位', fail: () => vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(new Error('network')) },
    { name: '票種', fail: () => vi.mocked(eventsApi.getTicketTypes).mockRejectedValueOnce(new Error('network')) },
  ])('[BW-DETAIL-RETRY-001] retry_AfterFirstLoadFails_ReloadsAllAndShowsEvent（$name）', async ({ fail }) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    fail()
    const wrapper = mountPage()
    await flushPromises()

    await clickRetry(wrapper)

    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Concert')
    expect(wrapper.findAll('.seat-btn')).toHaveLength(1)
    expect(pageError(wrapper).exists()).toBe(false)
    expect(retryButton(wrapper)).toBeUndefined()
  })

  it('[BW-DETAIL-RETRY-002] retry_WhenLoadFailsAgain_ShowsLatestErrorAndAllowsRetry', async () => {
    vi.mocked(eventsApi.getEventById)
      .mockRejectedValueOnce(new Error('network'))
      .mockRejectedValueOnce(new ApiError(503, { detail: '服務暫時無法使用' }))
      .mockResolvedValueOnce(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await clickRetry(wrapper)
    expect(pageError(wrapper).text()).toContain('服務暫時無法使用')

    await clickRetry(wrapper)
    expect(wrapper.text()).toContain('Concert')
  })

  // 按鈕要等畫面更新才消失，同一輪的第二次點擊不可再送出請求。
  it('[BW-DETAIL-RETRY-003] retry_WhenClickedTwice_ReloadsOnce', async () => {
    const pendingEvent = deferred<EventSummary>()
    vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network')).mockReturnValue(pendingEvent.promise)
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()
    const button = findButtonByText(wrapper, '重試').element as HTMLButtonElement

    button.click()
    button.click()
    await flushPromises()

    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
    expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(2)
    expect(retryButton(wrapper)).toBeUndefined()
    pendingEvent.resolve(buildEvent())
    await flushPromises()
  })
})

describe('EventDetailPage 入場資格倒數（countdown-hints）', () => {
  const ADMITTED_PROMPT = '輪到你了，請在時間內選位並送出訂單'
  const ELAPSED_PROMPT = '入場時間已到，請盡快送出訂單'
  const EXPIRED_PROMPT = '入場資格已到期，請重新加入排隊'
  const MINUTE_MS = 60_000
  const NOW = new Date('2026-12-24T10:00:00Z')

  const getStatusMock = () => vi.mocked(queueApi.getMyQueueStatus)

  function expiresIn(durationMs: number): string {
    return new Date(NOW.getTime() + durationMs).toISOString()
  }

  function admittedStatus(durationMs: number): QueueStatus {
    return buildQueueStatus({ status: 'Admitted', admissionExpiresAtUtc: expiresIn(durationMs) })
  }

  function admissionPrompt(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.admission-prompt')
  }

  function admissionRemaining(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.admission-remaining')
  }

  function checkoutRemaining(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.checkout-bar .checkout-admission-remaining')
  }

  function expectNoAdmissionHint(wrapper: ReturnType<typeof mount>) {
    expect(admissionPrompt(wrapper).text()).toBe('')
    expect(admissionRemaining(wrapper).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('入場剩餘')
  }

  // 每秒更新的文字若在即時朗讀區域內，螢幕閱讀器會每秒朗讀；祖先是朗讀區域也一樣，所以往上檢查到頂。
  function expectOutsideLiveRegion(element: Element) {
    for (let current: Element | null = element; current; current = current.parentElement) {
      expect(current.hasAttribute('aria-live')).toBe(false)
      expect(['status', 'alert']).not.toContain(current.getAttribute('role'))
    }
  }

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  async function selectSeats(wrapper: ReturnType<typeof mount>, count: number) {
    for (const seat of wrapper.findAll('.seat-btn').slice(0, count)) await seat.trigger('click')
    expect(selectedSeatCount(wrapper)).toBe(count)
  }

  async function mountLoadedPage() {
    const wrapper = mountPage()
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(eventsApi.getEventSeats)
      .mockReset()
      .mockResolvedValue([buildSeat(), buildSeat({ eventSeatId: 'seat-2', seatNumber: '2' })])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset().mockResolvedValue({ id: 'entry-1' })
    vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'image-1' })
    getStatusMock().mockReset()
    document.title = '售票平台'
  })

  afterEach(() => {
    Reflect.deleteProperty(document, 'visibilityState')
    vi.useRealTimers()
  })

  it('[BW-ADMISSION-001] admission_WhenAdmittedByPolling_ShowsRemainingInBothPlacesOutsideLiveRegion', async () => {
    getStatusMock()
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 1 }))
      .mockResolvedValue(admittedStatus(5 * MINUTE_MS + 5000))
    const wrapper = await mountLoadedPage()
    // 朗讀區域要在內容出現前就存在，螢幕閱讀器才會念出後來放入的文字。
    expectNoAdmissionHint(wrapper)
    const promptBeforeAdmission = admissionPrompt(wrapper).element
    expect(promptBeforeAdmission.getAttribute('role')).toBe('status')

    await vi.advanceTimersByTimeAsync(5000)

    expect(admissionPrompt(wrapper).text()).toBe(ADMITTED_PROMPT)
    expect(admissionPrompt(wrapper).element).toBe(promptBeforeAdmission)
    expect(admissionRemaining(wrapper).text()).toBe('05:00')
    expect(checkoutRemaining(wrapper).text()).toBe('入場剩餘 05:00')
    expectOutsideLiveRegion(admissionRemaining(wrapper).element)
    expectOutsideLiveRegion(checkoutRemaining(wrapper).element)

    await vi.advanceTimersByTimeAsync(1000)
    expect(admissionRemaining(wrapper).text()).toBe('04:59')
    expect(checkoutRemaining(wrapper).text()).toBe('入場剩餘 04:59')
  })

  it('[BW-ADMISSION-002、003] admission_WhenAlreadyAdmittedOnLoad_ShowsActualRemainingInBothSteps', async () => {
    getStatusMock().mockResolvedValue(admittedStatus(2 * MINUTE_MS))
    const wrapper = await mountLoadedPage()
    expect(admissionRemaining(wrapper).text()).toBe('02:00')

    await selectSeats(wrapper, 1)
    await goToConfirmStep(wrapper)

    expect(admissionPrompt(wrapper).text()).toBe(ADMITTED_PROMPT)
    expect(admissionRemaining(wrapper).text()).toBe('02:00')
  })

  it('[BW-ADMISSION-004] admission_WhenExpiredOnConfirmStep_ReturnsToJoinPromptAndKeepsSelections', async () => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(10_000))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Expired' }))
      .mockResolvedValue(admittedStatus(5 * MINUTE_MS))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 2)
    await goToConfirmStep(wrapper)

    await vi.advanceTimersByTimeAsync(13_000)

    expectReplacedToSelectionStep()
    expect(confirmStep(wrapper).exists()).toBe(false)
    expect(admissionPrompt(wrapper).text()).toBe(EXPIRED_PROMPT)
    expect(admissionRemaining(wrapper).exists()).toBe(false)

    await wrapper.find('input[type="text"]').setValue('TEST')
    await findButtonByText(wrapper, '加入排隊').trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    expect(admissionPrompt(wrapper).text()).toBe(ADMITTED_PROMPT)
    expect(selectedSeatCount(wrapper)).toBe(2)
  })

  it('[BW-ADMISSION-004] join_WhenStatusQueryFailsAfterJoining_ClearsExpiredPrompt', async () => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(1000))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Expired' }))
      .mockRejectedValue(new ApiError(500, {}))
    const wrapper = await mountLoadedPage()
    await vi.advanceTimersByTimeAsync(4000)
    expect(admissionPrompt(wrapper).text()).toBe(EXPIRED_PROMPT)

    await wrapper.find('input[type="text"]').setValue('TEST')
    await findButtonByText(wrapper, '加入排隊').trigger('click')
    await flushPromises()

    expect(admissionPrompt(wrapper).text()).toBe('')
  })

  it('[BW-ADMISSION-004] admission_WhenReloadAfterOrderFailureFindsExpired_ShowsExpiredPrompt', async () => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(MINUTE_MS))
      .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await submitOrder(wrapper)

    expect(admissionPrompt(wrapper).text()).toBe(EXPIRED_PROMPT)
    expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
  })

  it('[BW-ADMISSION-004] admission_WhenOrderRejectedByQueueAdmissionRequired_DoesNotRepeatExpiredPrompt', async () => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(MINUTE_MS))
      .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await submitOrder(wrapper)

    expect(pageError(wrapper).text()).toContain('排隊資格已逾時或尚未入場')
    expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    expect(admissionPrompt(wrapper).text()).toBe('')
  })

  it('[BW-ADMISSION-004] admission_WhenSalesClosedBeforeExpiredResult_ShowsSalesClosedOnly', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(
      buildEvent({ isQueueModeEnabled: true, salesEndAtUtc: expiresIn(3500) }),
    )
    let resolveStatus!: (status: QueueStatus) => void
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(1000))
      .mockReturnValue(new Promise((resolve) => (resolveStatus = resolve)))
    const wrapper = await mountLoadedPage()
    await vi.advanceTimersByTimeAsync(3100)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(2000)
    resolveStatus(buildQueueStatus({ status: 'Expired' }))
    await flushPromises()

    expect(wrapper.text()).toContain('本活動已停售')
    expect(admissionPrompt(wrapper).text()).toBe('')
    expect(wrapper.findAll('button').some((button) => button.text() === '加入排隊')).toBe(false)
  })

  it('[BW-ADMISSION-005] admission_WhenStillAdmittedAfterElapsed_KeepsPurchaseAvailable', async () => {
    getStatusMock().mockResolvedValue(admittedStatus(10_000))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)

    await vi.advanceTimersByTimeAsync(MINUTE_MS)

    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    expect(admissionPrompt(wrapper).text()).toBe(ELAPSED_PROMPT)
    expect(admissionRemaining(wrapper).exists()).toBe(false)
    expect(checkoutRemaining(wrapper).exists()).toBe(false)
    expect(nextButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('[BW-ADMISSION-006] admission_WhenElapsedWhileSubmitting_QueriesOnceAfterFailure', async () => {
    getStatusMock().mockResolvedValue(admittedStatus(10_000))
    let rejectOrder!: (error: unknown) => void
    vi.mocked(ordersApi.placeOrder).mockReturnValue(new Promise((_, reject) => (rejectOrder = reject)))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await submitOrder(wrapper)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(getStatusMock()).toHaveBeenCalledTimes(1)

    rejectOrder(new ApiError(429, {}))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(20_000)

    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')
  })

  it('[BW-ADMISSION-006] admission_WhenOrderSucceedsAfterElapsed_DoesNotQueryAgain', async () => {
    getStatusMock().mockResolvedValue(admittedStatus(10_000))
    let resolveOrder!: (order: { id: string }) => void
    vi.mocked(ordersApi.placeOrder).mockReturnValue(new Promise((resolve) => (resolveOrder = resolve)))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await submitOrder(wrapper)
    await vi.advanceTimersByTimeAsync(20_000)
    // 真實路由導頁成功時會卸載本頁。
    replaceMock.mockImplementationOnce(async () => wrapper.unmount())

    resolveOrder({ id: 'order-1' })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(20_000)

    expect(replaceMock).toHaveBeenCalledWith(orderDetailLocation('order-1'))
    expect(getStatusMock()).toHaveBeenCalledTimes(1)
  })

  it.each([
    { reason: '網路錯誤', error: new TypeError('Failed to fetch'), message: '查詢排隊狀態失敗' },
    { reason: '500', error: new ApiError(500, { detail: '系統忙碌中' }), message: '系統忙碌中' },
  ])('[BW-ADMISSION-007] admission_WhenExpiryQueryFails_KeepsScreenAndDoesNotRetry（$reason）', async ({ error, message }) => {
    getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockRejectedValue(error)
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 2)

    await vi.advanceTimersByTimeAsync(MINUTE_MS)

    expect(pageError(wrapper).text()).toContain(message)
    expect(selectedSeatCount(wrapper)).toBe(2)
    expect(admissionPrompt(wrapper).text()).toBe(ELAPSED_PROMPT)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)
  })

  it('[BW-ADMISSION-012] admission_WhenExpiryQueryFailsAfterLoadFailure_KeepsLoadErrorAndRetry', async () => {
    getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(500, {}))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 2)
    vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await submitOrder(wrapper)
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')

    await vi.advanceTimersByTimeAsync(MINUTE_MS)

    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
    expect(selectedSeatCount(wrapper)).toBe(2)

    // 重試後資料已載入、只有排隊狀態查不到時，要說明的是排隊狀態，不再顯示重試。
    await wrapper.find('.load-retry').trigger('click')
    await flushPromises()
    expect(pageError(wrapper).text()).toContain('查詢排隊狀態失敗')
    expect(wrapper.find('.load-retry').exists()).toBe(false)
  })

  it.each([
    { reason: '導向訂單明細失敗', isLeaving: false },
    { reason: '離頁途中成立、離頁失敗', isLeaving: true },
  ])('[BW-ADMISSION-013] admission_WhenOrderPlacedButStaysOnPage_DoesNotShowExpiredPrompt（$reason）', async ({ isLeaving }) => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(MINUTE_MS))
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Expired' }))
      .mockResolvedValueOnce(admittedStatus(1000))
      .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
    let resolveOrder!: (order: { id: string }) => void
    vi.mocked(ordersApi.placeOrder).mockReturnValue(new Promise((resolve) => (resolveOrder = resolve)))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await submitOrder(wrapper)
    if (isLeaving) {
      const target = startLeavingPage()
      resolveOrder({ id: 'order-1' })
      await flushPromises()
      navigationErrorHook?.(new Error('chunk load failed'), target)
    } else {
      replaceMock.mockRejectedValueOnce(new Error('chunk load failed'))
      resolveOrder({ id: 'order-1' })
    }
    await flushPromises()

    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    expect(admissionPrompt(wrapper).text()).toBe('')

    // 重新加入後是新的入場資格，到期時仍要說明。
    await wrapper.find('input[type="text"]').setValue('TEST')
    await findButtonByText(wrapper, '加入排隊').trigger('click')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(4000)
    expect(admissionPrompt(wrapper).text()).toBe(EXPIRED_PROMPT)
  })

  it.each([
    { reason: '模式已關閉', event: {}, status: { queueModeEnabled: false } },
    { reason: '已停售', event: { salesEndAtUtc: '2026-12-24T09:00:00Z' }, status: {} },
    { reason: '回應沒有到期時間欄位', event: {}, status: { admissionExpiresAtUtc: undefined } },
  ])('[BW-ADMISSION-008] admission_WhenNotApplicable_ShowsNothingAndDoesNotQuery（$reason）', async ({ event, status }) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true, ...event }))
    getStatusMock().mockResolvedValue({ ...admittedStatus(10_000), ...status } as QueueStatus)
    const wrapper = await mountLoadedPage()
    expectNoAdmissionHint(wrapper)

    await vi.advanceTimersByTimeAsync(MINUTE_MS)

    expectNoAdmissionHint(wrapper)
    expect(getStatusMock()).toHaveBeenCalledTimes(1)
  })

  it('[BW-ADMISSION-008] admission_WhenWaiting_ShowsNothing', async () => {
    getStatusMock().mockResolvedValue(buildQueueStatus({ status: 'Waiting', waitingCount: 2 }))
    const wrapper = await mountLoadedPage()
    expectNoAdmissionHint(wrapper)
  })

  it('[BW-ADMISSION-008] admission_WhenEventIsNotQueueMode_ShowsNothingAndDoesNotQuery', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    const wrapper = await mountLoadedPage()
    await vi.advanceTimersByTimeAsync(MINUTE_MS)

    expectNoAdmissionHint(wrapper)
    expect(getStatusMock()).not.toHaveBeenCalled()
  })

  // 重新載入本身會查一次排隊狀態，若到期查詢同時送出會被略過，那一次機會就白白用掉。
  it('[BW-ADMISSION-006] admission_WhenElapsedDuringReload_StillQueriesAfterReload', async () => {
    getStatusMock().mockResolvedValue(admittedStatus(10_000))
    let resolveOrder!: (order: { id: string }) => void
    vi.mocked(ordersApi.placeOrder).mockReturnValue(new Promise((resolve) => (resolveOrder = resolve)))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    // 離頁途中訂單成立、離頁又失敗時才重新載入：此時已不在送出中，只有重新載入在進行。
    await submitOrder(wrapper)
    const target = startLeavingPage()
    resolveOrder({ id: 'order-1' })
    await flushPromises()
    let resolveStatus!: (status: QueueStatus) => void
    getStatusMock().mockReturnValueOnce(new Promise((resolve) => (resolveStatus = resolve)))
    navigationErrorHook?.(new Error('chunk load failed'), target)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)

    resolveStatus(admittedStatus(10_000))
    await flushPromises()
    await vi.advanceTimersByTimeAsync(20_000)

    // 初次載入、重新載入、到期查詢各一次。
    expect(getStatusMock()).toHaveBeenCalledTimes(3)
  })

  it('[BW-ADMISSION-010] admission_WhenExpiredWhileLeavingAndLeaveFails_ShowsJoinPromptAndQueriesOnce', async () => {
    getStatusMock()
      .mockResolvedValueOnce(admittedStatus(10_000))
      .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
    const wrapper = await mountLoadedPage()
    await selectSeats(wrapper, 1)
    await goToConfirmStep(wrapper)
    const target = startLeavingPage()
    await vi.advanceTimersByTimeAsync(20_000)

    navigationErrorHook?.(new Error('chunk load failed'), target)
    await flushPromises()

    expectReplacedToSelectionStep()
    expect(admissionPrompt(wrapper).text()).toBe(EXPIRED_PROMPT)
    expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)
  })

  it('[BW-ADMISSION-TITLE-001、003] title_WhenAdmittedInBackground_ChangesUntilExpired', async () => {
    getStatusMock()
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 1 }))
      .mockResolvedValueOnce(admittedStatus(15_000))
      .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
    await mountLoadedPage()
    setVisibility('hidden')

    await vi.advanceTimersByTimeAsync(5000)
    expect(document.title).toBe('輪到你了｜售票平台')

    await vi.advanceTimersByTimeAsync(13_000)
    expect(document.title).toBe('售票平台')
  })
})

// 單欄版面的購票欄在活動資訊下方，手機首屏看不到座位，需要一個直接到達的入口。
describe('EventDetailPage 窄螢幕前往選位（待辦第 14 項）', () => {
  const originalScrollIntoView = Element.prototype.scrollIntoView
  let scrolledElements: Element[] = []

  beforeEach(() => {
    mockIsAuthenticated = true
    scrolledElements = []
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolledElements.push(this)
    }
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
  })

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView
    document.body.innerHTML = ''
  })

  function jumpButton(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.info-column button.jump-to-purchase')
  }

  it('BW-JUMP-001：按「前往選位」捲到「選位購票」標題，焦點也移到該標題，不改變網址', async () => {
    const wrapper = mountPage({ attachTo: document.body })
    await flushPromises()
    expect(jumpButton(wrapper).text()).toBe('前往選位')

    const hrefBefore = window.location.href
    const historyLengthBefore = window.history.length

    await jumpButton(wrapper).trigger('click')

    const heading = wrapper.findAll('h2').find((candidate) => candidate.text() === '選位購票')!
    expect(scrolledElements).toEqual([heading.element])
    expect(document.activeElement).toBe(heading.element)
    // 改變網址（含 hash）會觸發路由捲回頁首，按鈕等於失效
    expect(window.location.href).toBe(hrefBefore)
    expect(window.history.length).toBe(historyLengthBefore)
    expect(pushMock).not.toHaveBeenCalled()
    expect(replaceMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('BW-JUMP-002：只有計數票的活動沒有座位可選，按鈕文字為「前往購票」', async () => {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildCountTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    expect(jumpButton(wrapper).text()).toBe('前往購票')
  })

  it.each([
    ['尚未開賣', { salesStartAtUtc: new Date(Date.now() + 3_600_000).toISOString() }],
    ['已停售', { salesEndAtUtc: new Date(Date.now() - 3_600_000).toISOString() }],
  ])('BW-JUMP-003：%s時不顯示', async (_label, overrides) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent(overrides))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.info-column').exists()).toBe(true)
    expect(jumpButton(wrapper).exists()).toBe(false)
  })

  it('BW-JUMP-003：確認步驟不顯示', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.find('.seat-btn').trigger('click')
    expect(jumpButton(wrapper).exists()).toBe(true)

    await goToConfirmStep(wrapper)

    expect(wrapper.find('.confirm-step').exists()).toBe(true)
    expect(jumpButton(wrapper).exists()).toBe(false)
  })

  it('BW-JUMP-004：只在單欄版面（720px 以下）顯示，雙欄版面隱藏', () => {
    const styleSource = pageSource.slice(pageSource.indexOf('<style scoped>') + '<style scoped>'.length)
    const mediaBlockPattern = /@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g
    const findDisplays = (css: string) =>
      parseCssBlocks(css)
        .filter((block) => block.selector === '.jump-to-purchase')
        .map((block) => block.properties.get('display'))
        .filter((display) => display !== undefined)

    expect(findDisplays(styleSource.replace(mediaBlockPattern, ''))).toEqual(['none'])
    const displaysByQuery = [...styleSource.matchAll(mediaBlockPattern)].map(([block]) => ({
      query: block.slice(0, block.indexOf('{')).trim(),
      displays: findDisplays(block.slice(block.indexOf('{') + 1)),
    }))
    expect(displaysByQuery.filter(({ displays }) => displays.length > 0)).toEqual([
      { query: '@media (max-width: 720px)', displays: ['flex'] },
    ])
    // 特異度相同時後寫的優先，media 規則必須在預設規則之後才有效
    const defaultRuleOffset = styleSource.indexOf('.jump-to-purchase {')
    const mediaBlockOffset = [...styleSource.matchAll(mediaBlockPattern)].find(([block]) => block.includes('.jump-to-purchase {'))!.index
    expect(mediaBlockOffset).toBeGreaterThan(defaultRuleOffset)
  })

  it.each(['NotJoined', 'Waiting', 'Expired'] as const)(
    'BW-JUMP-005：購票欄是加入排隊或等待畫面時（%s），按鈕文字為「前往購票」',
    async (status) => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
      vi.mocked(queueApi.getMyQueueStatus).mockReset().mockResolvedValue(buildQueueStatus({ status, waitingCount: 2 }))
      vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
      const wrapper = mountPage()
      await flushPromises()
      expect(wrapper.find('.seat-btn').exists()).toBe(false)

      expect(jumpButton(wrapper).text()).toBe('前往購票')
    },
  )

  it('BW-JUMP-005：入場後按鈕文字改為「前往選位」', async () => {
    vi.useFakeTimers()
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(queueApi.getMyQueueStatus)
      .mockReset()
      .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 2 }))
      .mockResolvedValue(buildQueueStatus({ status: 'Admitted' }))
    const wrapper = mountPage()
    await flushPromises()
    expect(jumpButton(wrapper).text()).toBe('前往購票')

    await vi.advanceTimersByTimeAsync(5000)
    vi.useRealTimers()

    expect(wrapper.find('.seat-btn').exists()).toBe(true)
    expect(jumpButton(wrapper).text()).toBe('前往選位')
  })

  it('BW-JUMP-006：單欄版面的海報限高 40vh、依比例縮小且不裁切，雙欄版面不受限', () => {
    const styleSource = pageSource.slice(pageSource.indexOf('<style scoped>') + '<style scoped>'.length)
    const mediaBlockPattern = /@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g
    const posterRules = (css: string) => parseCssBlocks(css).filter((block) => block.selector === '.poster')

    const defaultRules = posterRules(styleSource.replace(mediaBlockPattern, ''))
    expect(defaultRules).toHaveLength(1)
    expect(Object.fromEntries(defaultRules[0].properties)).toMatchObject({ width: '100%' })
    expect(defaultRules[0].properties.has('max-height')).toBe(false)

    const mediaRules = [...styleSource.matchAll(mediaBlockPattern)].flatMap(([block]) =>
      posterRules(block.slice(block.indexOf('{') + 1)).map((rule) => ({
        query: block.slice(0, block.indexOf('{')).trim(),
        properties: Object.fromEntries(rule.properties),
      })),
    )
    // 只限高並讓寬高都自動，比例才會保留；沒有固定高度或 object-fit 就不會裁切。
    expect(mediaRules).toEqual([
      {
        query: '@media (max-width: 720px)',
        properties: { width: 'auto', 'max-width': '100%', 'max-height': '40vh', margin: '0 auto' },
      },
    ])
    // 特異度相同時後寫的優先
    const mediaBlockOffset = [...styleSource.matchAll(mediaBlockPattern)].find(([block]) => block.includes('.poster {'))!.index
    expect(mediaBlockOffset).toBeGreaterThan(styleSource.indexOf('.poster {'))
  })
})

// 逾時或連線中斷時訂單／排隊可能已在後端成立，說成「失敗」會讓買家重複下單。
describe('EventDetailPage 寫入結果不明（api-request-timeout）', () => {
  type PlaceOrderResult = Awaited<ReturnType<typeof ordersApi.placeOrder>>
  const UNKNOWN_RESULT_ERRORS = [
    { kind: '逾時', error: () => new RequestTimeoutError() },
    { kind: '連線失敗', error: () => new TypeError('Failed to fetch') },
    { kind: '502', error: () => new ApiError(502, null) },
    { kind: '504', error: () => new ApiError(504, null) },
  ]
  const ORDER_UNKNOWN = '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
  const REMOVED_NOTE = '部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。'
  const QUEUE_UNKNOWN = '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。'
  const EXPIRED_PROMPT = '入場資格已到期，請重新加入排隊'
  const NOW = new Date('2026-12-24T10:00:00Z')

  function buildSeats(statuses: Record<string, EventSeat['status']> = {}) {
    return ['1', '2'].map((seatNumber) =>
      buildSeat({ eventSeatId: `seat-${seatNumber}`, seatNumber, status: statuses[`seat-${seatNumber}`] ?? 'Available' }),
    )
  }

  function mockLatestSeats(statuses: Record<string, EventSeat['status']>) {
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats(statuses))
  }

  function admittedStatus(durationMs: number): QueueStatus {
    return buildQueueStatus({ status: 'Admitted', admissionExpiresAtUtc: new Date(NOW.getTime() + durationMs).toISOString() })
  }

  function checkoutSummary(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.checkout-bar [aria-live="polite"]').text()
  }

  function captchaAnswerInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('input[type="text"]')
  }

  function expectNoFailureWording(wrapper: ReturnType<typeof mount>) {
    expect(wrapper.text()).not.toContain('下單失敗')
    expect(wrapper.text()).not.toContain('請重新選擇')
    expect(wrapper.text()).not.toContain('已無法購買')
  }

  async function mountOnConfirmStep() {
    const wrapper = mountPage()
    await flushPromises()
    for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
    await countInputFor(wrapper, '站立區').setValue(2)
    await goToConfirmStep(wrapper)
    return wrapper
  }

  async function mountWithUnknownOrderAndFailedReload() {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new RequestTimeoutError())
    const wrapper = await mountOnConfirmStep()
    vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network'))
    await confirmOrder(wrapper)
    return wrapper
  }

  function useQueueMode() {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
  }

  async function joinWithCaptcha(wrapper: ReturnType<typeof mount>) {
    await captchaAnswerInput(wrapper).setValue('TEST')
    await findButtonByText(wrapper, '加入排隊').trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue(buildSeats())
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.getMyQueueStatus).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'image-1' })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('重試時已停售或登入失效仍保留提醒', () => {
    it('[BW-ORDER-UNKNOWN-029] retry_WhenSalesClosed_KeepsReminderAndDisablesPurchase', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      vi.mocked(eventsApi.getEventById).mockResolvedValue(
        buildEvent({ salesEndAtUtc: new Date(NOW.getTime() - 1000).toISOString() }),
      )

      await clickRetry(wrapper)

      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(nextButton(wrapper).attributes('disabled')).toBeDefined()
    })

    it('[BW-ORDER-UNKNOWN-030] retry_WhenLoginInvalidatedMeanwhile_KeepsReminder', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      let respond!: () => void
      vi.mocked(eventsApi.getEventById).mockReturnValueOnce(
        new Promise((resolve) => {
          respond = () => resolve(buildEvent())
        }),
      )
      await clickRetry(wrapper)

      invalidateLogin()
      await flushPromises()
      respond()
      await flushPromises()

      expect(retryButton(wrapper)).toBeUndefined()
      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })
  })

  describe('下單', () => {
    it.each(UNKNOWN_RESULT_ERRORS)(
      '[BW-ORDER-UNKNOWN-001] confirmOrder_WhenResultUnknown_RemovesHeldSeatAndAsksToCheckOrders（$kind）',
      async ({ error }) => {
        vi.mocked(ordersApi.placeOrder).mockRejectedValue(error())
        const wrapper = await mountOnConfirmStep()
        mockLatestSeats({ 'seat-1': 'Held' })

        await confirmOrder(wrapper)

        expectReplacedToSelectionStep()
        expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
        expect(checkoutSeatList(wrapper).text()).toBe('A-2')
        expect(pageError(wrapper).exists()).toBe(false)
        expectNoFailureWording(wrapper)
        expect(ordersApi.placeOrder).toHaveBeenCalledTimes(1)
      },
    )

    it('[BW-ORDER-UNKNOWN-001] confirmOrder_WhenCountStockReduced_AppendsRemovedNote', async () => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()
      vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType({ availableQuantity: 1 })])

      await confirmOrder(wrapper)

      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
      expect(checkoutSummary(wrapper)).toContain('已選 2 個座位、1 張計數票券')
    })

    it('[BW-ORDER-UNKNOWN-002] confirmOrder_WhenResultUnknownAndNothingInvalid_KeepsSelectionsWithoutRemovedNote', async () => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()

      await confirmOrder(wrapper)

      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(checkoutSummary(wrapper)).toContain('已選 2 個座位、2 張計數票券')
    })

    it('[WRT-UNKNOWN-002] confirmOrder_WhenServerRepliesFailure_DoesNotShowUnknownResult', async () => {
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(500, { status: 500, detail: '伺服器發生錯誤' }))
      const wrapper = await mountOnConfirmStep()

      await confirmOrder(wrapper)

      expect(actionError(wrapper).text()).toBe('伺服器發生錯誤')
    })

    // 入場資格可能已被這筆訂單用掉，說「已到期」會讓買家以為沒買到。
    it.each(['NotJoined', 'Expired', 'Waiting'] as const)(
      '[BW-ORDER-UNKNOWN-003] confirmOrder_WhenAdmissionNoLongerActive_ShowsMessageAtPageTop（%s）',
      async (status) => {
        useQueueMode()
        vi.mocked(queueApi.getMyQueueStatus)
          .mockResolvedValueOnce(admittedStatus(300_000))
          .mockResolvedValue(buildQueueStatus({ status }))
        vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
        const wrapper = await mountOnConfirmStep()

        await confirmOrder(wrapper)

        expect(wrapper.find('.checkout-bar').exists()).toBe(false)
        expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
        expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
      },
    )

    it('[BW-ORDER-UNKNOWN-003] confirmOrder_WhenStillAdmitted_ShowsExpiredPromptLaterWhenAdmissionExpires', async () => {
      useQueueMode()
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()

      await confirmOrder(wrapper)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)

      await vi.advanceTimersByTimeAsync(63_000)
      expect(wrapper.find('.admission-prompt').text()).toBe(EXPIRED_PROMPT)
    })

    it('[BW-ORDER-UNKNOWN-003] confirmOrder_WhenQueueStatusUnavailable_DoesNotClaimExpiryLater', async () => {
      useQueueMode()
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockRejectedValueOnce(new ApiError(500, null))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()

      await confirmOrder(wrapper)
      await vi.advanceTimersByTimeAsync(63_000)

      expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(3)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    it('[BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeft_ShowsToastAndStaysVisibleIfLeavingFails', async () => {
      const messageSpy = vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} }) as never)
      let rejectOrder!: (reason: unknown) => void
      vi.mocked(ordersApi.placeOrder).mockReturnValue(
        new Promise<PlaceOrderResult>((_resolve, reject) => (rejectOrder = reject)),
      )
      const wrapper = await mountOnConfirmStep()
      await confirmButton(wrapper).trigger('click')
      pushMock.mockClear()
      const target = startLeavingPage()
      mockLatestSeats({ 'seat-1': 'Held' })
      rejectOrder(new RequestTimeoutError())
      await flushPromises()

      expect(messageSpy).toHaveBeenCalledTimes(1)
      expect(messageSpy).toHaveBeenCalledWith({ message: ORDER_UNKNOWN, duration: 10_000, showClose: true })
      expect(pushMock).not.toHaveBeenCalled()
      expect(replaceMock).not.toHaveBeenCalled()

      afterEachHook?.(target, {}, { type: 4 })
      await flushPromises()
      expect(confirmStep(wrapper).exists()).toBe(false)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    // 重新查詢最長等 30 秒，買家在這段期間離開也必須知道結果不明。
    it('[BW-ORDER-UNKNOWN-004] confirmOrder_WhenBuyerLeavesDuringReload_ShowsToast', async () => {
      const messageSpy = vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} }) as never)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()
      let resolveSeats!: (seats: EventSeat[]) => void
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(new Promise((resolve) => (resolveSeats = resolve)))
      await confirmOrder(wrapper)
      expect(messageSpy).not.toHaveBeenCalled()

      startLeavingPage()
      resolveSeats(buildSeats())
      await flushPromises()

      expect(messageSpy).toHaveBeenCalledTimes(1)
    })

    // 提示訊息會自動消失；離頁沒有成功時，買家仍要能在頁面上看到結果不明。
    it('[BW-ORDER-UNKNOWN-004] confirmOrder_WhenLeavingDuringReloadFails_ShowsToastAndCheckoutMessage', async () => {
      const messageSpy = vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} }) as never)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()
      let resolveSeats!: (seats: EventSeat[]) => void
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(new Promise((resolve) => (resolveSeats = resolve)))
      await confirmOrder(wrapper)

      const target = startLeavingPage()
      resolveSeats(buildSeats())
      await flushPromises()
      afterEachHook?.(target, {}, { type: 4 })
      await flushPromises()

      expect(messageSpy).toHaveBeenCalledTimes(1)
      expect(messageSpy).toHaveBeenCalledWith({ message: ORDER_UNKNOWN, duration: 10_000, showClose: true })
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-005] confirmOrder_WhenReloadFails_KeepsSelectionsWithBothMessages', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()

      expect(checkoutSummary(wrapper)).toContain('已選 2 個座位、2 張計數票券')
      expect(pageError(wrapper).text()).toContain('載入活動資訊失敗')
      expect(retryButton(wrapper)).toBeDefined()
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-006] retry_AfterUnknownOrder_RemovesHeldSeatAndKeepsUnknownMessage', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      mockLatestSeats({ 'seat-1': 'Held' })

      await clickRetry(wrapper)

      expect(checkoutSeatList(wrapper).text()).toBe('A-2')
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
      expect(pageError(wrapper).exists()).toBe(false)
      expectNoFailureWording(wrapper)
    })

    it('[BW-ORDER-UNKNOWN-006] retry_WhenFailsAgain_KeepsUnknownStateUntilReloaded', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network'))
      await clickRetry(wrapper)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(retryButton(wrapper)).toBeDefined()

      mockLatestSeats({ 'seat-1': 'Held' })
      await clickRetry(wrapper)

      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    it('[BW-ORDER-UNKNOWN-006] retry_WhenJoinPromptShown_MovesUnknownMessageToPageTop', async () => {
      useQueueMode()
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(300_000))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      const wrapper = await mountWithUnknownOrderAndFailedReload()

      await clickRetry(wrapper)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    it('[BW-ORDER-UNKNOWN-006] retry_AfterBuyerMovedOnToAnotherOrder_ShowsNormalInvalidSelections', async () => {
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(409, { status: 409, title: 'Conflict' }))
      await goToConfirmStep(wrapper)
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network'))
      await confirmOrder(wrapper)
      mockLatestSeats({ 'seat-1': 'Held' })

      await clickRetry(wrapper)

      expect(actionError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留')
    })

    it('[BW-ORDER-UNKNOWN-007] retry_WhenFailsOnJoinPrompt_KeepsRetryAndBothMessages', async () => {
      useQueueMode()
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      const wrapper = await mountWithUnknownOrderAndFailedReload()
      await vi.advanceTimersByTimeAsync(63_000)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)

      for (let attempt = 0; attempt < 2; attempt++) {
        vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(new Error('network'))
        await clickRetry(wrapper)

        expect(retryButton(wrapper)).toBeDefined()
        expect(pageError(wrapper).text()).toBe(`載入活動資訊失敗 ${ORDER_UNKNOWN}`)
      }

      await clickRetry(wrapper)

      expect(retryButton(wrapper)).toBeUndefined()
      expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
      expect(pageError(wrapper).text()).not.toContain('載入活動資訊失敗')
    })
  })

  describe('加入排隊', () => {
    beforeEach(useQueueMode)

    it.each(
      UNKNOWN_RESULT_ERRORS.flatMap(({ kind, error }) =>
        (['Waiting', 'Admitted'] as const).map((status) => ({ kind, error, status })),
      ),
    )('[BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoined_ShowsCurrentStatus（$kind，$status）', async ({ error, status }) => {
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
        .mockResolvedValue(status === 'Admitted' ? admittedStatus(300_000) : buildQueueStatus({ status, waitingCount: 3 }))
      vi.mocked(queueApi.joinQueue).mockRejectedValue(error())
      const wrapper = mountPage()
      await flushPromises()

      await joinWithCaptcha(wrapper)

      expect(pageError(wrapper).exists()).toBe(false)
      expect(wrapper.findComponent(QueueWaitingPanel).exists()).toBe(status === 'Waiting')
      expect(wrapper.find('.seat-btn').exists()).toBe(status === 'Admitted')
      expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(5000)
      expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(status === 'Waiting' ? 3 : 2)
      expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)
    })

    it.each([
      { result: 'NotJoined', arrange: () => vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' })) },
      { result: '查詢失敗', arrange: () => vi.mocked(queueApi.getMyQueueStatus).mockRejectedValue(new ApiError(500, null)) },
    ])('[BW-QUEUE-UNKNOWN-002] join_WhenResultUnknownAndNotJoined_AsksToJoinAgain（$result）', async ({ arrange }) => {
      vi.mocked(queueApi.getMyQueueStatus).mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
      arrange()
      vi.mocked(queueApi.joinQueue).mockRejectedValueOnce(new RequestTimeoutError()).mockResolvedValue({ id: 'entry-1' })
      const wrapper = mountPage()
      await flushPromises()
      vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'image-2' })

      await joinWithCaptcha(wrapper)

      expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(2)
      expect(pageError(wrapper).text()).toContain(QUEUE_UNKNOWN)
      expect(wrapper.text()).not.toContain('查詢排隊狀態失敗')
      expect((captchaAnswerInput(wrapper).element as HTMLInputElement).value).toBe('')
      expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
      expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)

      await joinWithCaptcha(wrapper)
      expect(queueApi.joinQueue).toHaveBeenLastCalledWith('event-1', 'captcha-token-2', 'TEST')
    })

    it('[BW-QUEUE-UNKNOWN-003] join_WhenResultUnknownAndQueueModeClosed_OpensSeatSelection', async () => {
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
        .mockResolvedValue(buildQueueStatus({ queueModeEnabled: false }))
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      const wrapper = mountPage()
      await flushPromises()

      await joinWithCaptcha(wrapper)

      expect(wrapper.find('.seat-btn').exists()).toBe(true)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it('[WRT-UNKNOWN-002] join_WhenServerRepliesFailure_DoesNotRequeryStatus', async () => {
      vi.mocked(queueApi.getMyQueueStatus).mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new ApiError(500, { status: 500, detail: '伺服器發生錯誤' }))
      const wrapper = mountPage()
      await flushPromises()

      await joinWithCaptcha(wrapper)

      expect(pageError(wrapper).text()).toContain('伺服器發生錯誤')
      expect(queueApi.getMyQueueStatus).toHaveBeenCalledTimes(1)
    })

    // 前一筆訂單用掉資格後重新加入，新的資格到期時仍要說明。
    it('[BW-QUEUE-UNKNOWN-001] join_AfterUnknownOrder_ShowsExpiredPromptWhenNewAdmissionExpires', async () => {
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(300_000))
        .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirmStep()
      await confirmOrder(wrapper)

      await joinWithCaptcha(wrapper)
      expect(pageError(wrapper).exists()).toBe(false)
      await vi.advanceTimersByTimeAsync(63_000)

      expect(wrapper.find('.admission-prompt').text()).toBe(EXPIRED_PROMPT)
    })

    // 上一次資格的到期說明不屬於這次排隊：已重新排上之後又離開佇列時不可再出現。
    it('[BW-QUEUE-UNKNOWN-001] join_WhenResultUnknownButJoinedAfterExpiry_DropsOldExpiredPrompt', async () => {
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValueOnce(buildQueueStatus({ status: 'Expired' }))
        .mockResolvedValueOnce(buildQueueStatus({ status: 'Waiting', waitingCount: 3 }))
        .mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      const wrapper = mountPage()
      await flushPromises()
      await vi.advanceTimersByTimeAsync(63_000)
      expect(wrapper.find('.admission-prompt').text()).toBe(EXPIRED_PROMPT)

      await joinWithCaptcha(wrapper)
      await vi.advanceTimersByTimeAsync(5000)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    // 驗證碼為一次性：不丟掉舊 token，下次出現加入畫面時不會換發，第一次重新加入必定失敗。
    it('[BW-QUEUE-UNKNOWN-001] join_AfterUnknownResultAndAdmissionExpires_UsesNewCaptcha', async () => {
      vi.mocked(queueApi.getMyQueueStatus)
        .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
        .mockResolvedValueOnce(admittedStatus(60_000))
        .mockResolvedValue(buildQueueStatus({ status: 'Expired' }))
      vi.mocked(queueApi.joinQueue).mockRejectedValueOnce(new RequestTimeoutError()).mockResolvedValue({ id: 'entry-1' })
      const wrapper = mountPage()
      await flushPromises()
      vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'image-2' })

      await joinWithCaptcha(wrapper)
      await vi.advanceTimersByTimeAsync(63_000)
      await joinWithCaptcha(wrapper)

      expect(queueApi.joinQueue).toHaveBeenLastCalledWith('event-1', 'captcha-token-2', 'TEST')
    })
  })
})

describe('EventDetailPage 排隊查詢重試與訊息保留（queue-status-resilience）', () => {
  const STALE = '暫時無法更新排隊狀態，畫面上的人數可能不是最新；系統會自動重試，不需要重新整理。'
  const ORDER_UNKNOWN = '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
  const QUERY_FAILED = 'API 請求失敗（狀態碼 500）'
  const NOW = new Date('2026-12-24T10:00:00Z')

  const getStatusMock = () => vi.mocked(queueApi.getMyQueueStatus)

  function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  function waitingStatus(waitingCount: number): QueueStatus {
    return buildQueueStatus({ status: 'Waiting', waitingCount })
  }

  function admittedStatus(durationMs: number): QueueStatus {
    return buildQueueStatus({ status: 'Admitted', admissionExpiresAtUtc: new Date(Date.now() + durationMs).toISOString() })
  }

  function buildSeats(statuses: Record<string, EventSeat['status']> = {}) {
    return ['1', '2'].map((seatNumber) =>
      buildSeat({ eventSeatId: `seat-${seatNumber}`, seatNumber, status: statuses[`seat-${seatNumber}`] ?? 'Available' }),
    )
  }

  const serverError = () => new ApiError(500, null)

  function waitingPanel(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.queue-waiting-panel')
  }

  function staleNotices(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('.queue-waiting-panel .stale-notice')
  }

  function staleRegion(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.queue-stale-announcement')
  }

  async function mountLoaded() {
    const wrapper = mountPage()
    await flushPromises()
    return wrapper
  }

  async function mountOnConfirm() {
    const wrapper = await mountLoaded()
    for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
    await goToConfirmStep(wrapper)
    return wrapper
  }

  // 離頁途中訂單成立後網址仍停在確認步驟，再選座位會直接進入確認步驟，沒有「下一步」可按。
  async function selectAllSeatsWhileLeaving(wrapper: ReturnType<typeof mount>) {
    for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
    await flushPromises()
    await noticeCheckbox(wrapper).setValue(true)
  }

  // 到期查詢已送出、尚未回應時按下「確認訂單」。
  async function submitWhileExpiryQueryPending() {
    const expiryQuery = deferred<QueueStatus>()
    const order = deferred<{ id: string }>()
    getStatusMock().mockResolvedValueOnce(admittedStatus(1000)).mockReturnValueOnce(expiryQuery.promise)
    vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(order.promise as never)
    const wrapper = await mountOnConfirm()
    await vi.advanceTimersByTimeAsync(4000)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    await confirmButton(wrapper).trigger('click')
    return { wrapper, expiryQuery, order }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue(buildSeats())
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(queueApi.joinQueue).mockReset().mockResolvedValue({ id: 'entry-1' })
    vi.mocked(captchaApi.getCaptcha).mockReset().mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'image-1' })
    getStatusMock().mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  async function joinWithCaptcha(wrapper: ReturnType<typeof mount>) {
    await wrapper.find('input[type="text"]').setValue('TEST')
    await findButtonByText(wrapper, '加入排隊').trigger('click')
    await flushPromises()
  }

  describe('加入排隊後查詢失敗', () => {
    it('[BW-QUEUE-RETRY-004] join_WhenStatusQueryFails_ShowsWaitingAndKeepsPolling', async () => {
      getStatusMock()
        .mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' }))
        .mockRejectedValueOnce(serverError())
        .mockResolvedValue(waitingStatus(5))
      const wrapper = await mountLoaded()

      await joinWithCaptcha(wrapper)

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(waitingPanel(wrapper).text()).not.toContain('目前前方還有')
      expect(staleNotices(wrapper)).toHaveLength(1)
      expect(wrapper.text()).not.toContain('加入排隊')
      expect(pageError(wrapper).exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(5000)

      expect(waitingPanel(wrapper).text()).toContain('目前前方還有 5 人等待')
      expect(staleNotices(wrapper)).toHaveLength(0)
      expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)
    })

    it.each(['回 NotJoined', '失敗'])(
      '[BW-QUEUE-RETRY-006] join_WhenEarlierQueryStillPending_QueriesAgainAfterIt（較早的查詢%s）',
      async (outcome) => {
        const earlier = deferred<QueueStatus>()
        getStatusMock().mockReturnValueOnce(earlier.promise).mockResolvedValue(waitingStatus(5))
        const wrapper = await mountLoaded()
        await joinWithCaptcha(wrapper)
        expect(getStatusMock()).toHaveBeenCalledTimes(1)

        if (outcome === '失敗') earlier.reject(serverError())
        else earlier.resolve(buildQueueStatus({ status: 'NotJoined' }))
        await flushPromises()

        expect(getStatusMock()).toHaveBeenCalledTimes(2)
        expect(waitingPanel(wrapper).text()).toContain('目前前方還有 5 人等待')
        expect(pageError(wrapper).exists()).toBe(false)
      },
    )

    it('[BW-QUEUE-RETRY-007] join_WhenResultUnknownAndEarlierQueryFails_QueriesAgainWithoutError', async () => {
      const earlier = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(earlier.promise).mockResolvedValue(waitingStatus(5))
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountLoaded()
      await joinWithCaptcha(wrapper)

      earlier.reject(serverError())
      await flushPromises()

      expect(waitingPanel(wrapper).text()).toContain('目前前方還有 5 人等待')
      expect(pageError(wrapper).exists()).toBe(false)
      expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)
    })

    it.each(['卸載頁面', '登入失效'])(
      '[BW-QUEUE-RETRY-006] join_WhenBuyerGoneBeforeEarlierQueryEnds_DoesNotQueryAgain（%s）',
      async (leave) => {
        const earlier = deferred<QueueStatus>()
        getStatusMock().mockReturnValueOnce(earlier.promise).mockResolvedValue(waitingStatus(5))
        const wrapper = await mountLoaded()
        await joinWithCaptcha(wrapper)

        if (leave === '卸載頁面') wrapper.unmount()
        else invalidateLogin()
        earlier.resolve(buildQueueStatus({ status: 'NotJoined' }))
        await flushPromises()
        await vi.advanceTimersByTimeAsync(20_000)

        expect(getStatusMock()).toHaveBeenCalledTimes(1)
      },
    )
  })

  describe('頁面頂端錯誤的關閉', () => {
    const REJECTED = '排隊資格已逾時或尚未入場，請重新等待排隊'

    it.each([
      // 下單被拒後的查詢失敗訊息之前保留拒絕原因（BW-QUEUE-REJECTED-002）。
      { kind: '文字不同', detail: undefined, expected: `${REJECTED} API 請求失敗（狀態碼 500）` },
      { kind: '文字相同', detail: REJECTED, expected: REJECTED },
    ])('[BW-FLOW-010] closePageError_WhenAnotherErrorFollows_ShowsIt（$kind）', async ({ detail, expected }) => {
      const reloadQuery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(admittedStatus(300_000)).mockReturnValueOnce(reloadQuery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)
      expect(pageError(wrapper).text()).toBe(REJECTED)
      await wrapper.find('.page-error .el-alert__close-btn').trigger('click')
      await flushPromises()
      // 可見與否要看內層：最外層的過渡元件不帶隱藏樣式。
      const alert = () => wrapper.find('.page-error .el-alert')
      expect(alert().exists() && alert().isVisible()).toBe(false)

      reloadQuery.reject(new ApiError(500, detail ? { status: 500, detail } : null))
      await flushPromises()

      expect(alert().isVisible()).toBe(true)
      expect(alert().text()).toBe(expected)
    })
  })

  const REMOVED_NOTE = '部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。'
  const LOAD_FAILED = 'API 請求失敗（狀態碼 500）'
  const EXPIRED_PROMPT = '入場資格已到期，請重新加入排隊'
  const expiredStatus = () => buildQueueStatus({ status: 'Expired' })

  // 排隊狀態由測試在各階段指定，不必推算查詢次數。
  function serveQueueStatus(initial: QueueStatus) {
    let current = initial
    getStatusMock().mockImplementation(async () => current)
    return (next: QueueStatus) => {
      current = next
    }
  }

  async function expireAdmission(serve: (next: QueueStatus) => void) {
    serve(expiredStatus())
    await vi.advanceTimersByTimeAsync(13_000)
  }

  async function goBackToAdmitted(wrapper: ReturnType<typeof mount>, serve: (next: QueueStatus) => void) {
    serve(admittedStatus(10_000))
    await joinWithCaptcha(wrapper)
    expect(wrapper.find('.seat-btn').exists()).toBe(true)
  }

  function expectNoUnknownMessage(wrapper: ReturnType<typeof mount>) {
    expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
  }

  describe('結果不明的訊息搬移', () => {
    async function mountWithUnknownOrder() {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      await confirmOrder(wrapper)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
      return { wrapper, serve }
    }

    it('[BW-ORDER-UNKNOWN-008] unknownOrder_WhenAdmissionExpires_MovesMessageToTop', async () => {
      const { wrapper, serve } = await mountWithUnknownOrder()

      await expireAdmission(serve)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    it('[BW-ORDER-UNKNOWN-008] unknownOrder_WhenTopErrorWasClosedBefore_StillShowsMessageAtTop', async () => {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder)
        .mockRejectedValueOnce(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
        .mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)
      await wrapper.find('.page-error .el-alert__close-btn').trigger('click')
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)

      await expireAdmission(serve)

      expect(wrapper.find('.page-error .el-alert').isVisible()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-009] unknownOrder_WhenRetryFailsOnWaitingScreen_ShowsBothMessages', async () => {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(serverError())
      await confirmOrder(wrapper)
      serve(waitingStatus(3))
      await vi.advanceTimersByTimeAsync(13_000)
      expect(waitingPanel(wrapper).exists()).toBe(true)

      await clickRetry(wrapper)

      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper)).toBeDefined()
    })

    it('[BW-ORDER-UNKNOWN-011] retry_WhenFailsAndPendingExpiryQueryAnswersExpired_ShowsMessageOnce', async () => {
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockReturnValueOnce(expiryQuery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(serverError())
      await confirmOrder(wrapper)
      await vi.advanceTimersByTimeAsync(13_000)
      expect(getStatusMock()).toHaveBeenCalledTimes(2)

      await clickRetry(wrapper)
      expiryQuery.resolve(expiredStatus())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper)).toBeDefined()
    })

    it('[BW-ORDER-UNKNOWN-012] unknownOrder_WhenReloadReturnsEventNotFound_ShowsMessageAtTop', async () => {
      serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventById).mockRejectedValue(new ApiError(404, { status: 404, title: 'NotFound' }))

      await confirmOrder(wrapper)

      expect(wrapper.find('.checkout-bar').exists()).toBe(false)
      expect(pageError(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-010] unknownOrder_AfterNextStep_DoesNotReappearOnExpiry', async () => {
      const { wrapper, serve } = await mountWithUnknownOrder()
      await goToConfirmStep(wrapper)

      await expireAdmission(serve)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expectNoUnknownMessage(wrapper)
    })

    it('[BW-ORDER-UNKNOWN-010] unknownOrder_AfterRejoin_DoesNotReappearOnNextExpiry', async () => {
      const { wrapper, serve } = await mountWithUnknownOrder()
      await expireAdmission(serve)
      await goBackToAdmitted(wrapper, serve)
      expectNoUnknownMessage(wrapper)

      await expireAdmission(serve)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expectNoUnknownMessage(wrapper)
    })

    it('[BW-ORDER-UNKNOWN-010] unknownOrder_WhenReplacedByAnotherError_IsNotBroughtBackOnExpiry', async () => {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true, maxTicketsPerOrder: 2 }))
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(
        ['1', '2', '3'].map((n) => buildSeat({ eventSeatId: `seat-${n}`, seatNumber: n })),
      )
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountLoaded()
      const seatButtons = () => wrapper.findAll('.seat-btn')
      await seatButtons()[0]!.trigger('click')
      await seatButtons()[1]!.trigger('click')
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)
      await seatButtons()[2]!.trigger('click')
      expect(actionError(wrapper).text()).toContain('最多購買 2 張')

      await expireAdmission(serve)

      expectNoUnknownMessage(wrapper)
    })

    // 第一筆訂單成立後離頁途中第二筆訂單結果不明，之後離頁失敗；觸發的重新同步尚未回應。
    async function mountWithSecondUnknownOrderThenPendingResync(isQueueMode: boolean) {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: isQueueMode }))
      const serve = serveQueueStatus(admittedStatus(300_000))
      const firstOrder = deferred<{ id: string }>()
      const resync = deferred<EventSeat[]>()
      vi.mocked(ordersApi.placeOrder)
        .mockReturnValueOnce(firstOrder.promise as never)
        .mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      await confirmButton(wrapper).trigger('click')
      const target = startLeavingPage()
      firstOrder.resolve({ id: 'order-1' })
      await flushPromises()

      await selectAllSeatsWhileLeaving(wrapper)
      if (isQueueMode) serve(buildQueueStatus({ status: 'NotJoined' }))
      await confirmOrder(wrapper)
      expect(wrapper.text()).toContain(ORDER_UNKNOWN)

      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      afterEachHook?.(target, {}, { type: 4 })
      await flushPromises()
      return { wrapper, serve, resync }
    }

    async function failResyncThenRetry(wrapper: ReturnType<typeof mount>, resync: { reject: (reason: unknown) => void }) {
      resync.reject(serverError())
      await flushPromises()
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      await clickRetry(wrapper)
    }

    const REMOVAL = /1.*已無法購買，已從選擇中移除，其餘選擇已保留/

    it('[BW-ORDER-UNKNOWN-010] retry_AfterNextStep_ShowsOrdinaryRemovalInConfirmStep', async () => {
      const { wrapper, resync } = await mountWithSecondUnknownOrderThenPendingResync(false)
      await goToConfirmStep(wrapper)

      await failResyncThenRetry(wrapper, resync)

      expectNoUnknownMessage(wrapper)
      expect(confirmStepError(wrapper).text()).toMatch(REMOVAL)
      expect(wrapper.findAll('.confirm-seat-item')).toHaveLength(1)
    })

    it.each(['成功', '結果不明'])(
      '[BW-ORDER-UNKNOWN-010] retry_AfterRejoinOnWaitingScreen_ShowsOrdinaryRemovalAtTop（加入%s）',
      async (joinResult) => {
        const { wrapper, serve, resync } = await mountWithSecondUnknownOrderThenPendingResync(true)
        if (joinResult === '結果不明') vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
        serve(waitingStatus(3))
        await joinWithCaptcha(wrapper)
        expect(waitingPanel(wrapper).exists()).toBe(true)

        await failResyncThenRetry(wrapper, resync)

        expectNoUnknownMessage(wrapper)
        expect(pageError(wrapper).text()).toMatch(REMOVAL)
      },
    )
  })

  // 加入排隊畫面頂端的「未收到下單結果」是買家重新下單前唯一的提醒，其他錯誤只能與它並列。
  describe('頂端的未收到下單結果訊息', () => {
    const NOT_OPEN = '尚未開賣，請於開賣時間後再試'
    const JOIN_UNKNOWN = '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。'
    const CAPTCHA_ERROR = () => new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤' })
    const REAL_NAME_ERROR = () => new ApiError(403, { status: 403, title: 'RealNameRequired', detail: '此活動需實名登記後才能購票。' })

    async function mountJoinPromptWithUnknownOrder({ hasRemoved = false, event = {} as Partial<EventSummary> } = {}) {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true, ...event }))
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      if (hasRemoved) vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      await confirmOrder(wrapper)
      await expireAdmission(serve)
      expect(pageError(wrapper).text()).toBe(hasRemoved ? ORDER_UNKNOWN + REMOVED_NOTE : ORDER_UNKNOWN)
      return { wrapper, serve }
    }

    // 加入排隊畫面頂端同時有載入失敗（附「重試」）與未收到下單結果。
    async function mountJoinPromptWithLoadFailure() {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(serverError())
      await confirmOrder(wrapper)
      await expireAdmission(serve)
      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper)).toBeDefined()
      return wrapper
    }

    function closeButton(wrapper: ReturnType<typeof mount>) {
      return wrapper.find('.page-error .el-alert__close-btn')
    }

    it('[BW-ORDER-UNKNOWN-013] join_WhileRequestPending_KeepsUnknownMessage', async () => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder({ hasRemoved: true })
      vi.mocked(queueApi.joinQueue).mockReturnValue(deferred<{ id: string }>().promise)

      await joinWithCaptcha(wrapper)

      expect(queueApi.joinQueue).toHaveBeenCalledTimes(1)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    it.each([
      { failure: '驗證碼錯誤', error: CAPTCHA_ERROR, message: '驗證碼錯誤' },
      { failure: '429', error: () => new ApiError(429, { status: 429, detail: '請求過於頻繁' }), message: '請求過於頻繁' },
      { failure: 'SalesNotOpen', error: () => new ApiError(409, { status: 409, title: 'SalesNotOpen' }), message: NOT_OPEN },
      { failure: '結果不明', error: () => new RequestTimeoutError(), message: JOIN_UNKNOWN },
      { failure: '其他錯誤', error: () => new ApiError(500, { status: 500, detail: '伺服器發生錯誤' }), message: '伺服器發生錯誤' },
    ])('[BW-ORDER-UNKNOWN-013] join_WhenFails_ShowsErrorWithUnknownMessage（$failure）', async ({ error, message }) => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder({ hasRemoved: true })
      vi.mocked(queueApi.joinQueue).mockRejectedValue(error())

      await joinWithCaptcha(wrapper)

      expect(pageError(wrapper).text()).toBe(`${message} ${ORDER_UNKNOWN}${REMOVED_NOTE}`)
    })

    it('[BW-ORDER-UNKNOWN-013] join_WhenFailsTwice_ShowsEachMessageOnce', async () => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(CAPTCHA_ERROR())

      await joinWithCaptcha(wrapper)
      await joinWithCaptcha(wrapper)

      expect(queueApi.joinQueue).toHaveBeenCalledTimes(2)
      expect(pageError(wrapper).text()).toBe(`驗證碼錯誤 ${ORDER_UNKNOWN}`)
    })

    it('[BW-ORDER-UNKNOWN-014] retry_WhenLoadSucceedsButQueueQueryFails_ShowsBothMessages', async () => {
      const wrapper = await mountJoinPromptWithLoadFailure()
      getStatusMock().mockRejectedValue(new ApiError(500, { status: 500, detail: '排隊狀態查詢失敗' }))

      await clickRetry(wrapper)

      expect(pageError(wrapper).text()).toBe(`排隊狀態查詢失敗 ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper)).toBeUndefined()
    })

    // 到期查詢在重試途中先把提醒移到頂端，座位查詢之後才得知有選擇被移除。
    async function mountRetryingWithReminderAtTop() {
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockReturnValueOnce(expiryQuery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(serverError())
      await confirmOrder(wrapper)
      await vi.advanceTimersByTimeAsync(13_000)
      const seats = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValue(seats.promise)

      await clickRetry(wrapper)
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      return { wrapper, seats }
    }

    it('[BW-ORDER-UNKNOWN-020] retry_WhenReminderAlreadyAtTopAndSelectionRemoved_ShowsReminderOnce', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      getStatusMock().mockRejectedValue(new ApiError(500, { status: 500, detail: '排隊狀態查詢失敗' }))

      seats.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(`排隊狀態查詢失敗 ${ORDER_UNKNOWN}${REMOVED_NOTE}`)
    })

    it('[BW-ORDER-UNKNOWN-022] retry_WhenJoinFailsBeforeSelectionRemoved_KeepsJoinError', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      getStatusMock().mockResolvedValue(expiredStatus())
      vi.mocked(queueApi.joinQueue).mockRejectedValue(CAPTCHA_ERROR())
      await joinWithCaptcha(wrapper)

      seats.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(`驗證碼錯誤 ${ORDER_UNKNOWN}${REMOVED_NOTE}`)
    })

    it('[BW-ORDER-UNKNOWN-024] join_WhenFailsDuringRetry_KeepsJoinErrorWithReminder', async () => {
      const wrapper = await mountJoinPromptWithLoadFailure()
      const load = deferred<EventSummary>()
      vi.mocked(eventsApi.getEventById).mockReturnValueOnce(load.promise)
      vi.mocked(queueApi.joinQueue).mockRejectedValue(CAPTCHA_ERROR())
      await clickRetry(wrapper)
      await joinWithCaptcha(wrapper)
      expect(pageError(wrapper).text()).toBe('驗證碼錯誤')

      load.resolve(buildEvent({ isQueueModeEnabled: true }))
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(`驗證碼錯誤 ${ORDER_UNKNOWN}`)
    })

    it('[BW-ORDER-UNKNOWN-021] join_WhenSucceedsAfterRetryFails_KeepsLoadFailureAndRetry', async () => {
      const wrapper = await mountJoinPromptWithLoadFailure()
      const load = deferred<EventSummary>()
      const join = deferred<{ id: string }>()
      vi.mocked(eventsApi.getEventById).mockReturnValueOnce(load.promise)
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
      await clickRetry(wrapper)
      await joinWithCaptcha(wrapper)
      load.reject(serverError())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)

      getStatusMock().mockResolvedValue(waitingStatus(3))
      join.resolve({ id: 'entry-1' })
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(LOAD_FAILED)
      expect(retryButton(wrapper)).toBeDefined()
    })

    // 下單結果不明後的重新載入尚未回應；到期查詢在下單前已送出，可先回應而改為加入排隊畫面。
    async function mountReloadingAfterUnknownOrder() {
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockReturnValueOnce(expiryQuery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      await vi.advanceTimersByTimeAsync(13_000)
      const reload = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(reload.promise)
      await confirmOrder(wrapper)
      const showJoinScreen = async () => {
        expiryQuery.resolve(expiredStatus())
        await flushPromises()
        expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      }
      return { wrapper, reload, showJoinScreen }
    }

    // 重新載入最長 30 秒，買家在這段期間就能重新加入排隊，不能等載入完成才提醒。
    it('[BW-ORDER-UNKNOWN-025] confirmOrder_WhileReloadPending_AlreadyShowsReminder', async () => {
      const { wrapper, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)

      await showJoinScreen()

      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it.each([
      { result: '沒有選擇被移除', finish: (r: ReturnType<typeof deferred<EventSeat[]>>) => r.resolve(buildSeats()), expected: /^$/ },
      { result: '有選擇被移除', finish: (r: ReturnType<typeof deferred<EventSeat[]>>) => r.resolve(buildSeats({ 'seat-1': 'Held' })), expected: /已從選擇中移除|請重新選擇/ },
      { result: '載入失敗', finish: (r: ReturnType<typeof deferred<EventSeat[]>>) => r.reject(serverError()), expected: new RegExp(`^${LOAD_FAILED.replace(/[()（）]/g, '.')}$`) },
    ])('[BW-ORDER-UNKNOWN-025] join_WhenSucceedsBeforeReloadCompletes_DoesNotShowReminderAgain（$result）', async ({ finish, expected }) => {
      const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      await showJoinScreen()
      getStatusMock().mockResolvedValue(waitingStatus(3))
      await joinWithCaptcha(wrapper)
      expect(waitingPanel(wrapper).exists()).toBe(true)

      finish(reload)
      await flushPromises()

      const text = pageError(wrapper).exists() ? pageError(wrapper).text() : ''
      expect(text).not.toContain(ORDER_UNKNOWN)
      expect(text).toMatch(expected)
    })

    // 買家看過提醒並重新加入排隊後才離開，不需要再以提示訊息提醒。
    it('[BW-ORDER-UNKNOWN-025] join_WhenSucceedsThenBuyerLeavesBeforeReloadCompletes_ShowsNoToast', async () => {
      const messageSpy = vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} }) as never)
      const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      await showJoinScreen()
      getStatusMock().mockResolvedValue(waitingStatus(3))
      await joinWithCaptcha(wrapper)
      expect(waitingPanel(wrapper).exists()).toBe(true)

      startLeavingPage()
      reload.resolve(buildSeats())
      await flushPromises()

      expect(messageSpy).not.toHaveBeenCalled()
    })

    it.each([
      { result: '載入失敗', finish: (seats: ReturnType<typeof deferred<EventSeat[]>>) => seats.reject(serverError()), expected: LOAD_FAILED },
      { result: '載入成功', finish: (seats: ReturnType<typeof deferred<EventSeat[]>>) => seats.resolve(buildSeats()), expected: '' },
    ])('[BW-ORDER-UNKNOWN-026] retry_WhenBuyerClosesReminderMeanwhile_DoesNotShowItAgain（$result）', async ({ finish, expected }) => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      getStatusMock().mockResolvedValue(expiredStatus())
      await closeButton(wrapper).trigger('click')

      finish(seats)
      await flushPromises()

      expect(pageError(wrapper).exists() ? pageError(wrapper).text() : '').toBe(expected)
    })

    // 選擇消失一定要有說明，即使買家已關閉過提醒。
    it('[BW-ORDER-UNKNOWN-026] retry_WhenSelectionRemovedAfterBuyerClosedReminder_ExplainsRemoval', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      getStatusMock().mockResolvedValue(expiredStatus())
      await closeButton(wrapper).trigger('click')

      seats.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()

      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    // 買家已看過並關閉提醒，離開時不需要再以提示訊息提醒一次。
    it('[BW-ORDER-UNKNOWN-026] confirmOrder_WhenBuyerClosesReminderThenLeavesDuringReload_ShowsNoToast', async () => {
      const messageSpy = vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} }) as never)
      const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      await showJoinScreen()
      await closeButton(wrapper).trigger('click')

      startLeavingPage()
      reload.resolve(buildSeats())
      await flushPromises()

      expect(messageSpy).not.toHaveBeenCalled()
    })

    // 提醒已移到頂端後結帳列又出現：載入完成會寫入結帳列，頂端那則要移走，否則同一句話出現兩次。
    it.each([
      { result: '沒有選擇被移除', latest: buildSeats(), expected: ORDER_UNKNOWN },
      { result: '有選擇被移除', latest: buildSeats({ 'seat-1': 'Held' }), expected: ORDER_UNKNOWN + REMOVED_NOTE },
    ])('[BW-ORDER-UNKNOWN-027] join_WhenSalesClosedBeforeReloadCompletes_ShowsReminderOnce（$result）', async ({ latest, expected }) => {
      const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      await showJoinScreen()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new ApiError(409, { status: 409, title: 'SalesClosed' }))
      await joinWithCaptcha(wrapper)
      expect(wrapper.text()).toContain('本活動已停售')
      getStatusMock().mockResolvedValue(expiredStatus())

      reload.resolve(latest)
      await flushPromises()

      expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
      expect(actionError(wrapper).text()).toBe(expected)
    })

    // 只移走提醒：頂端的載入失敗與「重試」要留著，否則買家無法重新載入。
    it('[BW-ORDER-UNKNOWN-027] join_WhenSalesClosedAndReloadFails_KeepsLoadErrorAtTop', async () => {
      const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
      await showJoinScreen()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new ApiError(409, { status: 409, title: 'SalesClosed' }))
      await joinWithCaptcha(wrapper)
      getStatusMock().mockResolvedValue(expiredStatus())

      reload.reject(serverError())
      await flushPromises()

      expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(pageError(wrapper).text()).toContain(LOAD_FAILED)
      expect(pageError(wrapper).text()).not.toContain(ORDER_UNKNOWN)
      expect(retryButton(wrapper)).toBeDefined()
    })

    it('[BW-ORDER-UNKNOWN-027] retry_WhenAdmittedAfterReminderMovedToTop_ShowsReminderOnce', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      getStatusMock().mockResolvedValue(admittedStatus(300_000))

      seats.resolve(buildSeats())
      await flushPromises()

      expect(wrapper.text().split(ORDER_UNKNOWN)).toHaveLength(2)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-026] confirmOrder_WhenNextOrderUnknownAfterClosingReminder_ShowsReminder', async () => {
      const { wrapper, serve } = await mountJoinPromptWithUnknownOrder()
      await closeButton(wrapper).trigger('click')
      serve(admittedStatus(300_000))
      await joinWithCaptcha(wrapper)
      if (selectedSeatCount(wrapper) === 0) await wrapper.findAll('.seat-btn')[0]!.trigger('click')
      await goToConfirmStep(wrapper)

      await confirmOrder(wrapper)

      expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-015] join_AfterBuyerClosedUnknownMessage_ShowsOnlyNewError', async () => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder()
      await closeButton(wrapper).trigger('click')
      vi.mocked(queueApi.joinQueue).mockRejectedValue(CAPTCHA_ERROR())

      await joinWithCaptcha(wrapper)

      expect(pageError(wrapper).text()).toBe('驗證碼錯誤')
    })

    it('[BW-ORDER-UNKNOWN-016] join_WhenSucceeds_RemovesUnknownMessage', async () => {
      const { wrapper, serve } = await mountJoinPromptWithUnknownOrder()
      serve(waitingStatus(3))

      await joinWithCaptcha(wrapper)

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it.each([
      { result: 'Waiting', status: () => waitingStatus(3) },
      { result: 'Admitted', status: () => admittedStatus(300_000) },
      { result: '不需排隊', status: () => buildQueueStatus({ queueModeEnabled: false }) },
    ])('[BW-ORDER-UNKNOWN-016] join_WhenResultUnknownButConfirmed_RemovesUnknownMessage（$result）', async ({ status }) => {
      const { wrapper, serve } = await mountJoinPromptWithUnknownOrder()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      serve(status())

      await joinWithCaptcha(wrapper)

      expect(wrapper.text()).not.toContain('加入排隊')
      expect(pageError(wrapper).exists()).toBe(false)
    })

    // 載入流程與加入後的確認等的是同一個查詢：狀態須在載入流程繼續之前解除，否則提醒會再出現，或移除說明一顯示就被清空。
    const CONFIRMED_STATUSES = [
      { status: 'Waiting', latest: () => waitingStatus(3) },
      { status: 'Admitted', latest: () => admittedStatus(300_000) },
      { status: '不需排隊', latest: () => buildQueueStatus({ queueModeEnabled: false }) },
    ]
    const JOIN_CONFIRMED_CASES = CONFIRMED_STATUSES.flatMap((confirmed) =>
      [false, true].map((hasRemoved) => ({ ...confirmed, hasRemoved, removal: hasRemoved ? '有移除' : '沒有移除' })),
    )
    const latestSeats = (hasRemoved: boolean) => buildSeats(hasRemoved ? { 'seat-1': 'Held' } : {})

    function expectOnlyRemovalNote(wrapper: ReturnType<typeof mount>, hasRemoved: boolean): void {
      const messages = [pageError(wrapper), actionError(wrapper)].filter((el) => el.exists()).map((el) => el.text())
      expect(messages.join('')).not.toContain('未收到')
      expect(messages.join('')).toMatch(hasRemoved ? /已從選擇中移除|請重新選擇/ : /^$/)
    }

    describe.each([
      { load: '重試', mountLoading: mountRetryingWithReminderAtTop },
      {
        load: '下單後的重新查詢',
        mountLoading: async () => {
          const { wrapper, reload, showJoinScreen } = await mountReloadingAfterUnknownOrder()
          await showJoinScreen()
          return { wrapper, seats: reload }
        },
      },
    ])('加入結果不明但查得已加入，$load尚未完成', ({ mountLoading }) => {
      it.each(JOIN_CONFIRMED_CASES)(
        '[BW-ORDER-UNKNOWN-028] join_WhenLoadCompletesDuringConfirmingQuery_ShowsOnlyRemovalNote（$status，$removal）',
        async ({ latest, hasRemoved }) => {
          const { wrapper, seats } = await mountLoading()
          const confirming = deferred<QueueStatus>()
          getStatusMock().mockReturnValue(confirming.promise)
          vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
          await joinWithCaptcha(wrapper)

          seats.resolve(latestSeats(hasRemoved))
          await flushPromises()
          confirming.resolve(latest())
          await flushPromises()

          expectOnlyRemovalNote(wrapper, hasRemoved)
        },
      )

      it.each(JOIN_CONFIRMED_CASES)(
        '[BW-ORDER-UNKNOWN-028] join_WhenFailsDuringQueueQueryOfLoad_ShowsOnlyRemovalNote（$status，$removal）',
        async ({ latest, hasRemoved }) => {
          const { wrapper, seats } = await mountLoading()
          const join = deferred<{ id: string }>()
          vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
          await joinWithCaptcha(wrapper)
          const loadQuery = deferred<QueueStatus>()
          getStatusMock().mockReturnValueOnce(loadQuery.promise).mockResolvedValue(latest())
          seats.resolve(latestSeats(hasRemoved))
          await flushPromises()

          join.reject(new RequestTimeoutError())
          await flushPromises()
          loadQuery.resolve(expiredStatus())
          await flushPromises()

          expectOnlyRemovalNote(wrapper, hasRemoved)
        },
      )
    })

    // 「重試」自己的查詢先得知已在佇列、之後加入才逾時，且確認的那次查詢失敗：已確認過，不需要再等。
    it('[BW-ORDER-UNKNOWN-028] join_WhenAlreadyWaitingAndConfirmingQueryFails_ShowsOnlyRemovalNote', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
      await joinWithCaptcha(wrapper)
      const loadQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(loadQuery.promise).mockRejectedValue(serverError())
      seats.resolve(latestSeats(true))
      await flushPromises()

      join.reject(new RequestTimeoutError())
      await flushPromises()
      loadQuery.resolve(waitingStatus(3))
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expectOnlyRemovalNote(wrapper, true)
    })

    it('[BW-ORDER-UNKNOWN-028] join_WhenWaitingBeforeTimeoutAndConfirmingQueryFails_RemovesReminder', async () => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
      await joinWithCaptcha(wrapper)
      getStatusMock().mockResolvedValueOnce(waitingStatus(3)).mockRejectedValue(serverError())
      seats.resolve(buildSeats())
      await flushPromises()
      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)

      join.reject(new RequestTimeoutError())
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expectOnlyRemovalNote(wrapper, false)
    })

    it.each([
      { result: '成功', settle: (join: ReturnType<typeof deferred<{ id: string }>>) => join.resolve({ id: 'entry-1' }) },
      { result: '結果不明', settle: (join: ReturnType<typeof deferred<{ id: string }>>) => join.reject(new RequestTimeoutError()) },
    ])('[BW-ORDER-UNKNOWN-028] join_WhenConfirmedAfterReminderMovedToCheckoutBar_RemovesIt（$result）', async ({ settle }) => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
      await joinWithCaptcha(wrapper)
      getStatusMock().mockResolvedValue(admittedStatus(300_000))
      seats.resolve(buildSeats())
      await flushPromises()
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)

      settle(join)
      await flushPromises()

      expectOnlyRemovalNote(wrapper, false)
    })

    // 加入請求最長 90 秒，期間買家可能已入場並送出下一筆；較早的加入結果不能解除較晚那筆的提醒。
    it.each([
      { result: '成功', settle: (join: ReturnType<typeof deferred<{ id: string }>>) => join.resolve({ id: 'entry-1' }) },
      { result: '結果不明', settle: (join: ReturnType<typeof deferred<{ id: string }>>) => join.reject(new RequestTimeoutError()) },
    ])('[BW-ORDER-UNKNOWN-028] join_WhenSettledAfterNextOrderUnknown_KeepsReminderOfThatOrder（$result）', async ({ settle }) => {
      const { wrapper, seats } = await mountRetryingWithReminderAtTop()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
      await joinWithCaptcha(wrapper)
      getStatusMock().mockResolvedValue(admittedStatus(300_000))
      seats.resolve(buildSeats())
      await flushPromises()
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)
      expect(ordersApi.placeOrder).toHaveBeenCalledTimes(2)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)

      settle(join)
      await flushPromises()

      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-017] join_WhenRealNameRequired_KeepsOnlyUnknownMessage', async () => {
      vi.mocked(membersApi.getMyProfile).mockRejectedValue(new ApiError(500, null))
      const { wrapper } = await mountJoinPromptWithUnknownOrder({ event: { isRealNameRequired: true } })
      vi.mocked(queueApi.joinQueue).mockRejectedValue(REAL_NAME_ERROR())

      await joinWithCaptcha(wrapper)

      expect(wrapper.text()).toContain('購票前需先登記實名')
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-017] join_WhenSalesClosed_KeepsOnlyUnknownMessage', async () => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new ApiError(409, { status: 409, title: 'SalesClosed' }))

      await joinWithCaptcha(wrapper)

      expect(wrapper.text()).toContain('本活動已停售')
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-018] join_WhenLoadFailureShownTogether_RemovesLoadFailureAndRetry', async () => {
      vi.mocked(membersApi.getMyProfile).mockRejectedValue(new ApiError(500, null))
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true, isRealNameRequired: true }))
      const wrapper = await mountJoinPromptWithLoadFailure()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)

      await joinWithCaptcha(wrapper)

      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(retryButton(wrapper)).toBeUndefined()
      expect(closeButton(wrapper).exists()).toBe(true)

      join.reject(REAL_NAME_ERROR())
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(retryButton(wrapper)).toBeUndefined()
      expect(closeButton(wrapper).exists()).toBe(true)
    })

    it('[BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndLoginExpiresOnRequery_KeepsUnknownMessage', async () => {
      const { wrapper } = await mountJoinPromptWithUnknownOrder()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      getStatusMock().mockImplementation(async () => {
        invalidateLogin()
        throw new ApiError(401, null)
      })

      await joinWithCaptcha(wrapper)

      expect(wrapper.text()).not.toContain('加入排隊')
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-019] join_WhenResultUnknownAndSalesCloseDuringRequery_KeepsUnknownMessage', async () => {
      const salesEndAtUtc = new Date(NOW.getTime() + 60_000).toISOString()
      const { wrapper } = await mountJoinPromptWithUnknownOrder({ event: { salesEndAtUtc } })
      const query = deferred<QueueStatus>()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      getStatusMock().mockReturnValue(query.promise)
      await joinWithCaptcha(wrapper)

      await vi.advanceTimersByTimeAsync(60_000)
      query.resolve(buildQueueStatus({ status: 'NotJoined' }))
      await flushPromises()

      expect(wrapper.text()).toContain('本活動已停售')
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    // 重查失敗的訊息與提醒並列時，清除查詢錯誤不可連提醒一起清掉。
    it('[BW-ORDER-UNKNOWN-019] join_WhenSalesCloseAndRequeryFails_KeepsUnknownMessage', async () => {
      const salesEndAtUtc = new Date(NOW.getTime() + 60_000).toISOString()
      const { wrapper } = await mountJoinPromptWithUnknownOrder({ event: { salesEndAtUtc } })
      const query = deferred<QueueStatus>()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      getStatusMock().mockReturnValue(query.promise)
      await joinWithCaptcha(wrapper)

      await vi.advanceTimersByTimeAsync(60_000)
      query.reject(serverError())
      await flushPromises()

      expect(wrapper.text()).toContain('本活動已停售')
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })
  })

  describe('下單錯誤在結帳列消失時的處理', () => {
    it('[BW-FLOW-008] orderError_AfterReadmission_IsNotShownAgain', async () => {
      const serve = serveQueueStatus(admittedStatus(10_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(429, null))
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)
      expect(confirmStepError(wrapper).text()).toContain('請求過於頻繁')

      await expireAdmission(serve)
      await goBackToAdmitted(wrapper, serve)

      expect(actionError(wrapper).exists()).toBe(false)
      expect(confirmStepError(wrapper).exists()).toBe(false)
      expect(wrapper.text()).not.toContain('請求過於頻繁')
    })

    it('[BW-FLOW-009] orderFailure_WhenQueueExpired_ShowsAtTopAndNotAfterReadmission', async () => {
      const serve = serveQueueStatus(admittedStatus(300_000))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(400, { status: 400, detail: '訂單內容不正確' }))
      const wrapper = await mountOnConfirm()
      serve(expiredStatus())
      await confirmOrder(wrapper)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe('訂單內容不正確')

      await goBackToAdmitted(wrapper, serve)

      expect(actionError(wrapper).exists()).toBe(false)
    })

    // 到期查詢在下單途中回應 Expired，接著下單失敗且重新載入失敗。
    async function mountWithExpiredAndFailedReload() {
      const submission = await submitWhileExpiryQueryPending()
      submission.expiryQuery.resolve(expiredStatus())
      await flushPromises()
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(serverError())
      submission.order.reject(new ApiError(400, { status: 400, detail: '訂單內容不正確' }))
      await flushPromises()
      return submission.wrapper
    }

    it('[BW-FLOW-009] orderFailure_WhenReloadAlsoFailsOnJoinScreen_ShowsBothAtTop', async () => {
      const wrapper = await mountWithExpiredAndFailedReload()

      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} 訂單內容不正確`)
      expect(retryButton(wrapper)).toBeDefined()
    })

    // 並列只適用於「結果不明」；一般的移除說明沿用取代，不留下查詢錯誤。
    it('[BW-ORDER-UNKNOWN-014 護欄] retry_WhenOrderResultKnownAndQueueQueryFails_ShowsOnlyRemovalMessage', async () => {
      const wrapper = await mountWithExpiredAndFailedReload()
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      getStatusMock().mockRejectedValue(new ApiError(500, { status: 500, detail: '排隊狀態查詢失敗' }))

      await clickRetry(wrapper)

      expect(pageError(wrapper).text()).toBe('A 區 1 號已無法購買，已從選擇中移除，其餘選擇已保留')
    })

    it.each([
      { kind: '429', error: () => new ApiError(429, null), expected: '請求過於頻繁，請稍後再試' },
      {
        kind: 'SalesNotOpen',
        error: () => new ApiError(409, { status: 409, title: 'SalesNotOpen' }),
        expected: '尚未開賣，請於開賣時間後再試',
      },
    ])('[BW-FLOW-011] orderError_WhenJoinScreenAlreadyShown_ShowsAtTop（$kind）', async ({ error, expected }) => {
      const { wrapper, order, expiryQuery } = await submitWhileExpiryQueryPending()
      const serve = serveQueueStatus(expiredStatus())
      expiryQuery.resolve(expiredStatus())
      await flushPromises()

      order.reject(error())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(expected)

      await goBackToAdmitted(wrapper, serve)

      expect(actionError(wrapper).exists()).toBe(false)
      expect(confirmStepError(wrapper).exists()).toBe(false)
    })

    it('[BW-FLOW-012] orderFailure_WhenExpiryQueryStillPending_ShowsAtTopAfterItExpires', async () => {
      const { wrapper, order, expiryQuery } = await submitWhileExpiryQueryPending()
      order.reject(new ApiError(400, { status: 400, detail: '訂單內容不正確' }))
      await flushPromises()

      expiryQuery.resolve(expiredStatus())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe('訂單內容不正確')
    })

    it('[BW-DETAIL-RETRY-008] retry_OnJoinScreenWithInvalidSeat_ShowsRemovalAtTop', async () => {
      const wrapper = await mountWithExpiredAndFailedReload()
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      getStatusMock().mockResolvedValue(expiredStatus())

      await clickRetry(wrapper)

      expect(pageError(wrapper).text()).toMatch(/1.*已無法購買，已從選擇中移除，其餘選擇已保留/)
      expect(retryButton(wrapper)).toBeUndefined()
    })
  })

  it('[BW-DETAIL-RETRY-009] retry_WhenExpiryQueryStillPending_ShowsRemovalAtTopAfterItExpires', async () => {
    const expiryQuery = deferred<QueueStatus>()
    getStatusMock().mockResolvedValueOnce(admittedStatus(10_000)).mockReturnValueOnce(expiryQuery.promise)
    vi.mocked(ordersApi.placeOrder).mockRejectedValue(new ApiError(400, null))
    const wrapper = await mountOnConfirm()
    vi.mocked(eventsApi.getEventSeats).mockRejectedValue(serverError())
    await confirmOrder(wrapper)
    await vi.advanceTimersByTimeAsync(13_000)
    expect(getStatusMock()).toHaveBeenCalledTimes(2)
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))

    await clickRetry(wrapper)
    expiryQuery.resolve(expiredStatus())
    await flushPromises()

    expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    expect(pageError(wrapper).exists()).toBe(true)
    expect(pageError(wrapper).text()).toMatch(/已無法購買，已從選擇中移除/)
  })

  describe('送出訂單途中先查得資格已逾時', () => {
    async function submitAndReceiveExpired() {
      const submission = await submitWhileExpiryQueryPending()
      getStatusMock().mockResolvedValue(expiredStatus())
      submission.expiryQuery.resolve(expiredStatus())
      await flushPromises()
      return submission
    }

    it('[BW-ADMISSION-014] expiredPrompt_WhenOrderThenSucceeds_IsNotShown', async () => {
      const { wrapper, order } = await submitAndReceiveExpired()
      replaceMock.mockRejectedValueOnce(new Error('chunk load failed'))

      order.resolve({ id: 'order-1' })
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    it('[BW-ADMISSION-015] expiredPrompt_WhenOrderThenRejectedForAdmission_IsNotShown', async () => {
      const { wrapper, order } = await submitAndReceiveExpired()

      order.reject(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
      await flushPromises()

      expect(pageError(wrapper).text()).toBe('排隊資格已逾時或尚未入場，請重新等待排隊')
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    it('[BW-ADMISSION-017] expiredPrompt_WhenOrderResultIsThenUnknown_IsNotShown', async () => {
      const { wrapper, order } = await submitAndReceiveExpired()

      order.reject(new RequestTimeoutError())
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })
  })

  describe('下單前送出的查詢', () => {
    it('[BW-ADMISSION-016][BW-QUEUE-STALE-001] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterPlacedOrder_IsNotShown', async () => {
      const { wrapper, order, expiryQuery } = await submitWhileExpiryQueryPending()
      replaceMock.mockRejectedValueOnce(new Error('chunk load failed'))
      order.resolve({ id: 'order-1' })
      await flushPromises()
      getStatusMock().mockResolvedValue(expiredStatus())
      expiryQuery.resolve(admittedStatus(10_000))
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)

      await vi.advanceTimersByTimeAsync(13_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
    })

    it('[BW-ADMISSION-016] expiredPrompt_WhenEarlierQueryAnswersAdmittedAfterUnknownOrder_IsNotShown', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(new RequestTimeoutError())
      await flushPromises()
      getStatusMock().mockResolvedValue(expiredStatus())
      expiryQuery.resolve(admittedStatus(10_000))
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)

      await vi.advanceTimersByTimeAsync(13_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
    })

    const admissionRequired = () => new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' })

    it('[BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersAdmittedAfterAdmissionRejected_QueriesAgain', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(admissionRequired())
      await flushPromises()
      getStatusMock().mockResolvedValue(expiredStatus())
      expiryQuery.resolve(admittedStatus(10_000))
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe('排隊資格已逾時或尚未入場，請重新等待排隊')
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    })

    // 只有 Admitted 可能是訂單用掉資格之前的狀態，其他回應沒有過期問題，再查一次只是多餘的請求。
    it.each([
      { outcome: '結果不明', error: () => new RequestTimeoutError() as Error },
      { outcome: '403 QueueAdmissionRequired', error: admissionRequired },
    ])('[BW-QUEUE-STALE-001][BW-QUEUE-STALE-002] queueStatus_WhenEarlierQueryAnswersExpired_IsUsedWithoutRequery（$outcome）', async ({ error }) => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(error())
      await flushPromises()
      expiryQuery.resolve(expiredStatus())
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(2)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    })

    it('[BW-QUEUE-STALE-003] queueStatus_WhenEarlierQueryFailsAfterUnknownOrder_QueriesAgainSilently', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(new RequestTimeoutError())
      await flushPromises()
      getStatusMock().mockResolvedValue(expiredStatus())
      expiryQuery.reject(serverError())
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(wrapper.text()).not.toContain(LOAD_FAILED)
    })

    it('[BW-QUEUE-STALE-004] expiredPrompt_WhenPollFromBeforeUnknownOrderAdmitsAfterRejoin_ShowsOnNextExpiry', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      const serve = serveQueueStatus(waitingStatus(3))
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      await joinWithCaptcha(wrapper)
      expect(waitingPanel(wrapper).exists()).toBe(true)
      const poll = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(poll.promise)
      await vi.advanceTimersByTimeAsync(5000)

      order.reject(new RequestTimeoutError())
      await flushPromises()
      serve(admittedStatus(10_000))
      poll.resolve(admittedStatus(10_000))
      await flushPromises()
      expect(wrapper.find('.seat-btn').exists()).toBe(true)

      await expireAdmission(serve)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(wrapper.text()).toContain(EXPIRED_PROMPT)
    })

    it('[BW-QUEUE-STALE-007] queueStatus_WhenRequeryAlsoFails_ShowsFailureWithoutThirdQuery', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(new RequestTimeoutError())
      await flushPromises()
      getStatusMock().mockRejectedValue(serverError())
      expiryQuery.reject(serverError())
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(pageError(wrapper).text()).toBe(LOAD_FAILED)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it.each([
      { leave: '離開活動頁', response: 'Admitted' },
      { leave: '離開活動頁', response: '失敗' },
      { leave: '登入失效', response: 'Admitted' },
      { leave: '登入失效', response: '失敗' },
    ])('[BW-QUEUE-STALE-008] queueStatus_AfterLeaving_IsNotQueriedAgain（$leave／$response）', async ({ leave, response }) => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      order.reject(new RequestTimeoutError())
      await flushPromises()

      if (leave === '離開活動頁') wrapper.unmount()
      else invalidateLogin()
      if (response === 'Admitted') expiryQuery.resolve(admittedStatus(10_000))
      else expiryQuery.reject(serverError())
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(2)
    })
  })

  describe('等待進行中的排隊狀態查詢', () => {
    const isLoading = (wrapper: ReturnType<typeof mount>) => (wrapper.vm as unknown as { loading: boolean }).loading
    const isNextDisabled = (wrapper: ReturnType<typeof mount>) => nextButton(wrapper).attributes('disabled') !== undefined

    it.each([
      { result: '成功', settle: (query: ReturnType<typeof deferred<QueueStatus>>) => query.resolve(admittedStatus(300_000)) },
      { result: '失敗', settle: (query: ReturnType<typeof deferred<QueueStatus>>) => query.reject(serverError()) },
    ])('[BW-LOAD-RACE-014] reload_WhenExpiryQueryStillPending_StaysLoading（查詢$result）', async ({ settle }) => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()

      order.reject(new ApiError(409, { status: 409, title: 'Conflict' }))
      await flushPromises()

      expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(2)
      expect(isLoading(wrapper)).toBe(true)
      expect(getStatusMock()).toHaveBeenCalledTimes(2)

      settle(expiryQuery)
      await flushPromises()

      expect(isLoading(wrapper)).toBe(false)
    })

    it('[BW-QUEUE-REJECTED-001] confirmOrder_WhenRejectedWhileQueryPending_KeepsNextDisabledUntilRequery', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()

      order.reject(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
      await flushPromises()

      expect(confirmStep(wrapper).exists()).toBe(false)
      expect(pageError(wrapper).text()).toBe('排隊資格已逾時或尚未入場，請重新等待排隊')
      expect(isNextDisabled(wrapper)).toBe(true)

      const requery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(requery.promise)
      expiryQuery.resolve(admittedStatus(10_000))
      await flushPromises()

      expect(isNextDisabled(wrapper)).toBe(true)

      requery.resolve(expiredStatus())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
    })
  })

  describe('下單被拒後重新查詢失敗', () => {
    const REJECTED = '排隊資格已逾時或尚未入場，請重新等待排隊'
    const NETWORK_FAILED = '查詢排隊狀態失敗'
    const admissionRejected = () => new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' })
    const joinButtons = (wrapper: ReturnType<typeof mount>) =>
      wrapper.findAll('button').filter((b) => b.text().includes('加入排隊'))

    function expectJoinScreenWithBothMessages(wrapper: ReturnType<typeof mount>, queryMessage = QUERY_FAILED) {
      expect(joinButtons(wrapper)).toHaveLength(1)
      expect(wrapper.find('img.captcha-image').exists()).toBe(true)
      expect(wrapper.findAll('button').filter((b) => b.text().includes('下一步'))).toHaveLength(0)
      expect(pageError(wrapper).text()).toBe(`${REJECTED} ${queryMessage}`)
      expect(retryButton(wrapper)).toBeUndefined()
      expect(wrapper.text()).not.toContain(EXPIRED_PROMPT)
    }

    // 選了兩個座位與兩張計數票後送出，下單被拒且重新查詢失敗。
    async function submitRejectedWithFailingRequery(queryError: Error = serverError()) {
      vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
      getStatusMock().mockResolvedValueOnce(admittedStatus(300_000)).mockRejectedValue(queryError)
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(admissionRejected())
      const wrapper = await mountLoaded()
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await countInputFor(wrapper, '站立區').setValue(2)
      await submitOrder(wrapper)
      return wrapper
    }

    it.each([
      { kind: '網路錯誤', error: () => new TypeError('Failed to fetch'), message: NETWORK_FAILED },
      { kind: '500', error: () => serverError(), message: QUERY_FAILED },
    ])(
      '[BW-QUEUE-REJECTED-002] confirmOrder_WhenRejectedAndRequeryFails_ShowsJoinScreen（$kind）',
      async ({ error, message }) => {
        const wrapper = await submitRejectedWithFailingRequery(error())

        expectJoinScreenWithBothMessages(wrapper, message)
        expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)

        await vi.advanceTimersByTimeAsync(60_000)

        expect(getStatusMock()).toHaveBeenCalledTimes(2)
      },
    )

    it('[BW-QUEUE-REJECTED-003] confirmOrder_WhenPendingQueryAndRequeryFail_RequeriesOnce', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      getStatusMock().mockRejectedValue(serverError())

      order.reject(admissionRejected())
      await flushPromises()
      expiryQuery.reject(serverError())
      await flushPromises()
      await vi.advanceTimersByTimeAsync(60_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expectJoinScreenWithBothMessages(wrapper)
    })

    it('[BW-QUEUE-REJECTED-004] join_AfterRejectedRequeryFailure_ClearsMessagesAndKeepsSelections', async () => {
      const wrapper = await submitRejectedWithFailingRequery()
      getStatusMock().mockResolvedValue(waitingStatus(3))
      expect(joinButtons(wrapper)).toHaveLength(1)

      await joinWithCaptcha(wrapper)

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).exists()).toBe(false)

      getStatusMock().mockResolvedValue(admittedStatus(300_000))
      await vi.advanceTimersByTimeAsync(5000)

      expect(selectedSeatCount(wrapper)).toBe(2)
      expect((countInputFor(wrapper, '站立區').element as HTMLInputElement).value).toBe('2')
      expect(nextButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    // 被拒後才開始重新加入，較晚失敗的重新查詢不可把已移除的拒絕原因帶回來，否則會一直留在等待畫面上。
    it('[BW-QUEUE-REJECTED-004] join_WhenRequeryFailsAfterJoinStarted_DoesNotRestoreRejection', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      const requery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(requery.promise).mockResolvedValue(waitingStatus(3))
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      order.reject(admissionRejected())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(REJECTED)
      const join = deferred<Awaited<ReturnType<typeof queueApi.joinQueue>>>()
      vi.mocked(queueApi.joinQueue).mockReturnValueOnce(join.promise)
      await joinWithCaptcha(wrapper)
      expect(pageError(wrapper).exists()).toBe(false)

      requery.reject(serverError())
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(QUERY_FAILED)

      join.resolve({ id: 'queue-entry-1' })
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it('[BW-QUEUE-REJECTED-005] confirmOrder_WhenRequeryFailsAfterLoginInvalidated_ShowsOnlyRejection', async () => {
      const requery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(admittedStatus(300_000)).mockReturnValueOnce(requery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(admissionRejected())
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)

      invalidateLogin()
      requery.reject(serverError())
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(REJECTED)
    })

    it('[BW-QUEUE-REJECTED-007] confirmOrder_WhenQueueModeEnabledAfterLoad_ShowsJoinScreen', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: false }))
      getStatusMock().mockRejectedValue(serverError())
      vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(admissionRejected())
      const wrapper = await mountOnConfirm()
      expect(getStatusMock()).not.toHaveBeenCalled()

      await confirmOrder(wrapper)

      expectJoinScreenWithBothMessages(wrapper)
    })

    it('[BW-QUEUE-REJECTED-008] confirmOrder_WhenRejoinedWhileOrderPending_KeepsWaitingScreen', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      const joinQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(joinQuery.promise).mockRejectedValue(serverError())
      await joinWithCaptcha(wrapper)
      order.reject(admissionRejected())
      await flushPromises()
      // 加入後的查詢回應前畫面仍是加入排隊，之後又被等待狀態蓋掉，多改寫一次在畫面上看不出來，只能逐次記錄狀態的替換。
      const statuses: (string | undefined)[] = []
      const stopRecording = watch(
        () => (wrapper.vm as unknown as { queueStatus: QueueStatus | null }).queueStatus,
        (queueStatus) => statuses.push(queueStatus?.status),
        { flush: 'sync' },
      )

      joinQuery.reject(serverError())
      await flushPromises()
      stopRecording()

      expect(statuses).toEqual(['Waiting'])
      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(joinButtons(wrapper)).toHaveLength(0)

      const queryCount = getStatusMock().mock.calls.length
      await vi.advanceTimersByTimeAsync(5000)

      expect(getStatusMock().mock.calls.length).toBeGreaterThan(queryCount)
    })

    // 加入後已查得入場，舊訂單的拒絕與重新查詢失敗不可把買家趕回加入排隊畫面。
    it('[BW-QUEUE-REJECTED-009] confirmOrder_WhenAdmittedByRejoinWhileOrderPending_KeepsSelectionScreen', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      getStatusMock().mockResolvedValueOnce(admittedStatus(300_000)).mockRejectedValue(serverError())
      await joinWithCaptcha(wrapper)

      order.reject(admissionRejected())
      await flushPromises()

      expect(joinButtons(wrapper)).toHaveLength(0)
      expect(nextButton(wrapper).attributes('disabled')).toBeUndefined()
      expect(pageError(wrapper).text()).toBe(`${REJECTED} ${QUERY_FAILED}`)
    })

    // design 決策 3、4 的另一條路徑：加入結果不明且查得未加入，也算「送出後已有加入嘗試」。
    it('[BW-QUEUE-REJECTED-002] confirmOrder_WhenUnknownJoinNotJoinedWhileOrderPending_KeepsJoinScreen', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      vi.mocked(queueApi.joinQueue).mockRejectedValueOnce(new RequestTimeoutError())
      getStatusMock().mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' })).mockRejectedValue(serverError())
      await joinWithCaptcha(wrapper)

      order.reject(admissionRejected())
      await flushPromises()

      expect(joinButtons(wrapper)).toHaveLength(1)
      expect(pageError(wrapper).text()).toBe(`${REJECTED} ${QUERY_FAILED}`)
    })
  })

  describe('查詢成功時移除先前的查詢失敗訊息', () => {
    const LOAD_STARTED_QUERY_COUNT = 2
    const conflict = () => new ApiError(409, { status: 409, title: 'Conflict' })

    // 送出訂單後的重新載入停在座位查詢，讓較早的到期查詢在載入開始之後才失敗。
    async function failOrderWithReloadPending(orderError: Error) {
      const pending = await submitWhileExpiryQueryPending()
      const seats = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(seats.promise)
      pending.order.reject(orderError)
      await flushPromises()
      expect(getStatusMock()).toHaveBeenCalledTimes(LOAD_STARTED_QUERY_COUNT)
      return { ...pending, seats }
    }

    it('[BW-QUEUE-STALE-010] reload_WhenSucceedsAfterEarlierQueryFailed_RemovesQueryError', async () => {
      const { wrapper, expiryQuery, seats } = await failOrderWithReloadPending(conflict())
      expiryQuery.reject(serverError())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(QUERY_FAILED)

      getStatusMock().mockResolvedValue(admittedStatus(300_000))
      seats.resolve(buildSeats())
      await flushPromises()

      expect(pageError(wrapper).exists()).toBe(false)
      expect(nextButton(wrapper).attributes('disabled')).toBeUndefined()
    })

    it('[BW-QUEUE-STALE-011] reload_AfterUnknownOrder_RemovesQueryErrorAndKeepsUnknownMessage', async () => {
      const { wrapper, expiryQuery, seats } = await failOrderWithReloadPending(new RequestTimeoutError())
      getStatusMock().mockRejectedValueOnce(serverError()).mockResolvedValue(expiredStatus())
      expiryQuery.reject(serverError())
      await flushPromises()
      expect(pageError(wrapper).text()).toContain(QUERY_FAILED)

      seats.resolve(buildSeats())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    // 載入失敗與查詢失敗的文字相同時只能靠旗標分辨，誤刪會讓買家失去「重試」。
    it('[BW-QUEUE-STALE-006] queryStatus_WhenLoadFailedWithSameText_KeepsLoadErrorAndRetry', async () => {
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock()
        .mockRejectedValueOnce(serverError())
        .mockResolvedValueOnce(admittedStatus(1000))
        .mockReturnValueOnce(expiryQuery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(conflict())
      const wrapper = await mountLoaded()
      expect(pageError(wrapper).text()).toBe(QUERY_FAILED)
      await joinWithCaptcha(wrapper)
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await goToConfirmStep(wrapper)
      await vi.advanceTimersByTimeAsync(4000)
      vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(serverError())
      await confirmOrder(wrapper)
      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(retryButton(wrapper)).toBeDefined()

      expiryQuery.resolve(admittedStatus(300_000))
      await flushPromises()

      expect(pageError(wrapper).text()).toContain(LOAD_FAILED)
      expect(retryButton(wrapper)).toBeDefined()
    })
  })

  describe('較晚才查得已加入、關閉後再次顯示的提醒', () => {
    const closeTopMessage = async (wrapper: ReturnType<typeof mount>) => {
      await wrapper.find('.page-error .el-alert__close-btn').trigger('click')
      await flushPromises()
    }

    it('[BW-ORDER-UNKNOWN-031] reload_WhenLaterQueryFindsUnknownJoin_KeepsReminderOnce', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      const seats = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(seats.promise)
      order.reject(new RequestTimeoutError())
      await flushPromises()
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      vi.mocked(queueApi.joinQueue).mockRejectedValueOnce(new RequestTimeoutError())
      getStatusMock().mockRejectedValueOnce(serverError()).mockResolvedValue(waitingStatus(3))
      await joinWithCaptcha(wrapper)

      seats.resolve(buildSeats())
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).text().split(ORDER_UNKNOWN)).toHaveLength(2)

      await closeTopMessage(wrapper)
      await vi.advanceTimersByTimeAsync(15_000)

      expectNoUnknownMessage(wrapper)
    })

    it('[BW-ORDER-UNKNOWN-032] retry_AfterClosedReminderReturnedByRemoval_KeepsReminderAndNote', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: true }))
      const serve = serveQueueStatus(admittedStatus(10_000))
      const firstOrder = deferred<{ id: string }>()
      const secondOrder = deferred<{ id: string }>()
      vi.mocked(ordersApi.placeOrder)
        .mockReturnValueOnce(firstOrder.promise as never)
        .mockReturnValueOnce(secondOrder.promise as never)
      const wrapper = await mountOnConfirm()
      await confirmButton(wrapper).trigger('click')
      const target = startLeavingPage()
      firstOrder.resolve({ id: 'order-1' })
      await flushPromises()
      await selectAllSeatsWhileLeaving(wrapper)
      serve(expiredStatus())
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(expiryQuery.promise)
      await vi.advanceTimersByTimeAsync(13_000)
      await confirmButton(wrapper).trigger('click')
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      const reloadSeats = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(reloadSeats.promise)
      secondOrder.reject(new RequestTimeoutError())
      await flushPromises()
      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)

      await closeTopMessage(wrapper)
      expectNoUnknownMessage(wrapper)
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      reloadSeats.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)

      vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(serverError())
      afterEachHook?.(target, {}, { type: 4 })
      await flushPromises()
      expect(retryButton(wrapper)).toBeDefined()
      await clickRetry(wrapper)

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(retryButton(wrapper)).toBeUndefined()
      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })
  })

  describe('等待中查詢失敗', () => {
    it('[BW-QUEUE-RETRY-001] poll_WhenWaitingQueryFailsOnce_KeepsWaitingAndRecovers', async () => {
      getStatusMock()
        .mockResolvedValueOnce(waitingStatus(12))
        .mockRejectedValueOnce(serverError())
        .mockResolvedValue(waitingStatus(8))
      const wrapper = await mountLoaded()

      await vi.advanceTimersByTimeAsync(5000)

      expect(waitingPanel(wrapper).text()).toContain('目前前方還有 12 人等待')
      expect(staleNotices(wrapper).map((notice) => notice.text())).toEqual([STALE])
      expect(pageError(wrapper).exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(5000)

      expect(waitingPanel(wrapper).text()).toContain('目前前方還有 8 人等待')
      expect(staleNotices(wrapper)).toHaveLength(0)
      expect(staleRegion(wrapper).text()).toBe('')
    })

    it('[BW-QUEUE-RETRY-002] poll_WhenFailsThreeTimesThenAdmitted_AnnouncesOnceAndStops', async () => {
      getStatusMock()
        .mockResolvedValueOnce(waitingStatus(3))
        .mockRejectedValueOnce(serverError())
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new RequestTimeoutError())
        .mockResolvedValue(admittedStatus(300_000))
      const wrapper = await mountLoaded()
      const regionBeforeFailure = staleRegion(wrapper).element
      expect(regionBeforeFailure.getAttribute('role')).toBe('status')
      expect(staleRegion(wrapper).text()).toBe('')

      await vi.advanceTimersByTimeAsync(5000)
      expect(staleRegion(wrapper).element).toBe(regionBeforeFailure)
      expect(staleRegion(wrapper).text()).toBe(STALE)
      // 內容被重寫時螢幕閱讀器會再念一次。
      const rewrites: MutationRecord[] = []
      const observer = new MutationObserver((records) => rewrites.push(...records))
      observer.observe(regionBeforeFailure, { childList: true, characterData: true, subtree: true })
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStatusMock()).toHaveBeenCalledTimes(4)
      expect([...rewrites, ...observer.takeRecords()]).toHaveLength(0)
      observer.disconnect()
      expect(staleNotices(wrapper)).toHaveLength(1)

      await vi.advanceTimersByTimeAsync(5000)

      expect(wrapper.find('.seat-btn').exists()).toBe(true)
      expect(wrapper.text()).not.toContain(STALE)
      expect(staleRegion(wrapper).text()).toBe('')
      await vi.advanceTimersByTimeAsync(15_000)
      expect(getStatusMock()).toHaveBeenCalledTimes(5)
    })

    it('[BW-QUEUE-RETRY-003] poll_WhenPageShowsUnknownOrderMessage_KeepsItThroughFailureAndRecovery', async () => {
      getStatusMock()
        .mockResolvedValueOnce(admittedStatus(300_000))
        .mockResolvedValueOnce(waitingStatus(4))
        .mockRejectedValueOnce(serverError())
        .mockResolvedValue(waitingStatus(2))
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)

      await vi.advanceTimersByTimeAsync(5000)
      expect(staleNotices(wrapper)).toHaveLength(1)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)

      await vi.advanceTimersByTimeAsync(5000)
      expect(staleNotices(wrapper)).toHaveLength(0)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it.each(
      (['卸載頁面', '登入失效'] as const).flatMap((leave) =>
        (['查詢失敗', '查詢回 Waiting', '下一次查詢已排定'] as const).map((phase) => ({ leave, phase })),
      ),
    )('[BW-QUEUE-RETRY-005] poll_AfterBuyerGone_DoesNotQueryAgain（$leave，$phase）', async ({ leave, phase }) => {
      const pending = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(waitingStatus(3))
      if (phase === '下一次查詢已排定') getStatusMock().mockRejectedValueOnce(serverError())
      else getStatusMock().mockReturnValueOnce(pending.promise)
      getStatusMock().mockResolvedValue(waitingStatus(2))
      const wrapper = await mountLoaded()
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStatusMock()).toHaveBeenCalledTimes(2)

      if (leave === '卸載頁面') wrapper.unmount()
      else invalidateLogin()
      await flushPromises()
      if (phase === '查詢失敗') pending.reject(serverError())
      if (phase === '查詢回 Waiting') pending.resolve(waitingStatus(2))
      await flushPromises()
      await vi.advanceTimersByTimeAsync(20_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(2)
    })

    // 登入失效後等待畫面已收起，失敗訊息若寫到頂端會蓋掉「訂單可能已成立」。
    it('[BW-QUEUE-RETRY-008] poll_WhenLoginExpiresDuringFailingQuery_KeepsUnknownOrderMessage', async () => {
      const pending = deferred<QueueStatus>()
      getStatusMock()
        .mockResolvedValueOnce(admittedStatus(300_000))
        .mockResolvedValueOnce(waitingStatus(4))
        .mockReturnValueOnce(pending.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountOnConfirm()
      await confirmOrder(wrapper)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStatusMock()).toHaveBeenCalledTimes(3)

      invalidateLogin()
      pending.reject(new ApiError(401, null))
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(false)
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-QUEUE-RETRY-001] poll_WhenStatusNeverObtained_ShowsPageErrorWithoutRetrying', async () => {
      getStatusMock().mockRejectedValue(serverError())
      const wrapper = await mountLoaded()

      await vi.advanceTimersByTimeAsync(20_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(1)
      expect(pageError(wrapper).text()).toBe(QUERY_FAILED)
    })

    it('[BW-QUEUE-RETRY-001] poll_WhenAdmittedQueryFails_ShowsPageErrorWithoutRetrying', async () => {
      getStatusMock().mockResolvedValueOnce(admittedStatus(1000)).mockRejectedValue(serverError())
      const wrapper = await mountLoaded()

      await vi.advanceTimersByTimeAsync(24_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(2)
      expect(pageError(wrapper).text()).toBe(QUERY_FAILED)
    })

    it('[BW-QUEUE-RETRY-001] poll_WhenExpiredQueryFails_ShowsPageErrorWithoutRetrying', async () => {
      const { wrapper, expiryQuery, order } = await submitWhileExpiryQueryPending()
      expiryQuery.resolve(buildQueueStatus({ status: 'Expired' }))
      await flushPromises()
      getStatusMock().mockRejectedValue(serverError())
      order.reject(new ApiError(500, null))
      await flushPromises()

      await vi.advanceTimersByTimeAsync(20_000)

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(pageError(wrapper).text()).toContain(QUERY_FAILED)
    })
  })

  describe('重疊的載入只採用最近一次（BW-LOAD-RACE）', () => {
    const isLoading = (wrapper: ReturnType<typeof mount>) => (wrapper.vm as unknown as { loading: boolean }).loading
    const isNextDisabled = (wrapper: ReturnType<typeof mount>) => nextButton(wrapper).attributes('disabled') !== undefined
    const seatLabel = (wrapper: ReturnType<typeof mount>, eventSeatId: string) =>
      wrapper.find(`[data-seat-id="${eventSeatId}"]`).attributes('aria-label')
    const conflict = () => new ApiError(409, { status: 409, title: 'Conflict' })
    const REMOVAL_OF_SEAT_1 = /1.*已無法購買，已從選擇中移除，其餘選擇已保留/

    async function selectAllSeatsAndConfirm(wrapper: ReturnType<typeof mount>) {
      await selectAllSeatsWhileLeaving(wrapper)
      await confirmOrder(wrapper)
    }

    // 第一筆訂單成立時買家正在離頁；之後回報離頁失敗就會觸發重新同步。
    async function placeOrderWhileLeaving(isQueueMode = false) {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ isQueueModeEnabled: isQueueMode }))
      const serve = serveQueueStatus(admittedStatus(300_000))
      const firstOrder = deferred<{ id: string }>()
      vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(firstOrder.promise as never)
      const wrapper = await mountOnConfirm()
      await confirmButton(wrapper).trigger('click')
      const target = startLeavingPage()
      firstOrder.resolve({ id: 'order-1' })
      await flushPromises()
      const failLeaving = async () => {
        afterEachHook?.(target, {}, { type: 4 })
        await flushPromises()
      }
      return { wrapper, serve, failLeaving }
    }

    // 重新同步（不上鎖）尚未回應時，另一筆訂單 409 觸發的載入已成功。
    async function mountWithPendingResyncThenNewerReload() {
      const { wrapper, failLeaving } = await placeOrderWhileLeaving()
      const resync = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      await failLeaving()
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(conflict())
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)
      expect(seatLabel(wrapper, 'seat-1')).toContain('保留中')
      return { wrapper, resync }
    }

    it('[BW-QUEUE-REJECTED-006] confirmOrder_WhenLoadFailsDuringRequery_KeepsLoadErrorAndRetry', async () => {
      const { wrapper, failLeaving } = await placeOrderWhileLeaving(true)
      const resync = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      await failLeaving()
      const requery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(requery.promise)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(
        new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }),
      )
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)

      resync.reject(new ApiError(503, null))
      await flushPromises()
      requery.reject(serverError())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toContain('API 請求失敗（狀態碼 503）')
      expect(pageError(wrapper).text()).not.toContain(QUERY_FAILED)
      expect(pageError(wrapper).text()).not.toContain('排隊資格已逾時或尚未入場')
      expect(retryButton(wrapper)).toBeDefined()
    })

    it('[BW-QUEUE-STALE-012] resync_WhenSucceedsAfterRejectedRequeryFailure_KeepsOnlyRejection', async () => {
      const { wrapper, serve, failLeaving } = await placeOrderWhileLeaving(true)
      const resync = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      await failLeaving()
      getStatusMock().mockRejectedValueOnce(serverError())
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(
        new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }),
      )
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await goToConfirmStep(wrapper)
      await confirmOrder(wrapper)
      expect(pageError(wrapper).text()).toBe(`排隊資格已逾時或尚未入場，請重新等待排隊 ${QUERY_FAILED}`)

      serve(expiredStatus())
      resync.resolve(buildSeats())
      await flushPromises()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe('排隊資格已逾時或尚未入場，請重新等待排隊')
    })

    it('[BW-LOAD-RACE-001] reload_WhenEarlierOneFailsLater_DoesNotShowLoadError', async () => {
      const { wrapper, resync } = await mountWithPendingResyncThenNewerReload()

      resync.reject(serverError())
      await flushPromises()

      expect(pageError(wrapper).exists()).toBe(false)
      expect(retryButton(wrapper)).toBeUndefined()
      expect(seatLabel(wrapper, 'seat-1')).toContain('保留中')
    })

    it('[BW-LOAD-RACE-002] reload_WhenEarlierOneSucceedsLater_KeepsNewerSeats', async () => {
      const { wrapper, resync } = await mountWithPendingResyncThenNewerReload()

      resync.resolve(buildSeats())
      await flushPromises()

      expect(seatLabel(wrapper, 'seat-1')).toContain('保留中')
    })

    // 下單失敗的重新載入（較早）尚未回應時，離頁失敗觸發的重新同步（較新）開始。
    async function mountWithPendingOrderReloadThenResync() {
      const { wrapper, failLeaving } = await placeOrderWhileLeaving()
      const orderReload = deferred<EventSeat[]>()
      const resync = deferred<EventSeat[]>()
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(conflict())
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(orderReload.promise).mockReturnValueOnce(resync.promise)
      await selectAllSeatsAndConfirm(wrapper)
      await failLeaving()
      return { wrapper, orderReload, resync }
    }

    it.each(['較早的先回應', '較新的先回應'])(
      '[BW-LOAD-RACE-003] orderReload_WhenSuperseded_RemovesSeatsByNewerResult（%s）',
      async (order) => {
        const { wrapper, orderReload, resync } = await mountWithPendingOrderReloadThenResync()
        const settleOrderReload = async () => {
          orderReload.resolve(buildSeats())
          await flushPromises()
        }
        const settleResync = async () => {
          resync.resolve(buildSeats({ 'seat-1': 'Held' }))
          await flushPromises()
        }

        await (order === '較早的先回應' ? settleOrderReload() : settleResync())

        expect(isNextDisabled(wrapper)).toBe(true)
        expect(selectedSeatCount(wrapper)).toBe(2)

        await (order === '較早的先回應' ? settleResync() : settleOrderReload())

        expect(selectedSeatCount(wrapper)).toBe(1)
        expect(actionError(wrapper).text()).toMatch(REMOVAL_OF_SEAT_1)
        expect(isNextDisabled(wrapper)).toBe(false)
      },
    )

    it('[BW-LOAD-RACE-004] reload_WhenLatestFailsAfterEarlierSucceeds_KeepsPreviousDataAndShowsRetry', async () => {
      const { wrapper, orderReload, resync } = await mountWithPendingOrderReloadThenResync()

      orderReload.resolve(buildSeats({ 'seat-2': 'Sold' }))
      await flushPromises()

      expect(isLoading(wrapper)).toBe(true)
      expect(seatLabel(wrapper, 'seat-2')).not.toContain('已售出')

      resync.reject(serverError())
      await flushPromises()

      expect(isLoading(wrapper)).toBe(false)
      expect(pageError(wrapper).text()).toContain(LOAD_FAILED)
      expect(retryButton(wrapper)).toBeDefined()
      expect(seatLabel(wrapper, 'seat-2')).not.toContain('已售出')
    })

    it('[BW-LOAD-RACE-010] reload_WhenSupersededWhileWaitingForQueueStatus_StaysLoading', async () => {
      const { wrapper, failLeaving } = await placeOrderWhileLeaving(true)
      const statusQuery = deferred<QueueStatus>()
      const resync = deferred<EventSeat[]>()
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(conflict())
      getStatusMock().mockReturnValueOnce(statusQuery.promise)
      await selectAllSeatsAndConfirm(wrapper)
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      await failLeaving()

      statusQuery.resolve(admittedStatus(300_000))
      await flushPromises()

      expect(isLoading(wrapper)).toBe(true)
      expect(isNextDisabled(wrapper)).toBe(true)
      expect(selectedSeatCount(wrapper)).toBe(2)

      resync.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()

      expect(isLoading(wrapper)).toBe(false)
      expect(selectedSeatCount(wrapper)).toBe(1)
      expect(actionError(wrapper).text()).toMatch(REMOVAL_OF_SEAT_1)
    })

    // 離頁途中第二筆訂單結果不明、畫面為加入排隊，之後離頁失敗；重新同步停在座位查詢。
    async function mountWithUnknownOrderOnJoinScreenThenPendingResync(isSelectionRemoved = false) {
      const { wrapper, serve, failLeaving } = await placeOrderWhileLeaving(true)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      serve(buildQueueStatus({ status: 'NotJoined' }))
      if (isSelectionRemoved) vi.mocked(eventsApi.getEventSeats).mockResolvedValueOnce(buildSeats({ 'seat-1': 'Held' }))
      await selectAllSeatsAndConfirm(wrapper)
      expect(pageError(wrapper).text()).toBe(isSelectionRemoved ? ORDER_UNKNOWN + REMOVED_NOTE : ORDER_UNKNOWN)
      const resync = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      const finishResync = async () => {
        resync.resolve(buildSeats())
        await flushPromises()
      }
      const failResync = async () => {
        resync.reject(serverError())
        await flushPromises()
      }
      return { wrapper, serve, failLeaving, finishResync, failResync }
    }

    it('[BW-LOAD-RACE-005] resync_AfterUnknownOrderOnJoinScreen_KeepsMessageOnce', async () => {
      const { wrapper, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()

      await failLeaving()
      await finishResync()

      expect(findButtonByText(wrapper, '加入排隊').exists()).toBe(true)
      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-LOAD-RACE-005] resync_AfterUnknownOrderRemovedSelections_KeepsRemovalNote', async () => {
      const { wrapper, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync(true)

      await failLeaving()
      await finishResync()

      expect(pageError(wrapper).exists() && pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    it('[BW-LOAD-RACE-005] resync_WhenLoadFails_ShowsLoadErrorRetryAndMessage', async () => {
      const { wrapper, failLeaving, failResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()

      await failLeaving()
      await failResync()

      expect(pageError(wrapper).text()).toContain(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper)).toBeDefined()
    })

    // 移除說明只在移除當次得知；離頁失敗後重新同步也失敗，買家再重試時沒有新的移除，說明不可因此消失。
    async function mountLoadFailureAfterRemovalByUnknownOrder() {
      const { wrapper, serve, failLeaving } = await placeOrderWhileLeaving(true)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      vi.mocked(eventsApi.getEventSeats).mockResolvedValue(buildSeats({ 'seat-1': 'Held' }))
      await selectAllSeatsAndConfirm(wrapper)
      expect(wrapper.text()).toContain(ORDER_UNKNOWN + REMOVED_NOTE)
      vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(serverError())
      await failLeaving()
      expect(pageError(wrapper).text()).toBe(LOAD_FAILED)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
      return { wrapper, serve }
    }

    it('[BW-ORDER-UNKNOWN-023 護欄] confirmOrder_WhenNextUnknownOrderRemovesNothing_ShowsNoNote', async () => {
      const { wrapper } = await mountLoadFailureAfterRemovalByUnknownOrder()
      await clickRetry(wrapper)
      if (selectedSeatCount(wrapper) === 0) await wrapper.findAll('.seat-btn')[1]!.trigger('click')
      expect(selectedSeatCount(wrapper)).toBe(1)
      await goToConfirmStep(wrapper)

      await confirmOrder(wrapper)

      expect(ordersApi.placeOrder).toHaveBeenCalledTimes(3)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })

    it('[BW-ORDER-UNKNOWN-023] retry_WhenReminderInCheckoutBarHasRemovalNote_KeepsNote', async () => {
      const { wrapper } = await mountLoadFailureAfterRemovalByUnknownOrder()

      await clickRetry(wrapper)

      expect(pageError(wrapper).exists()).toBe(false)
      expect(actionError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    it.each([
      { result: '成功', isLoadFailing: false },
      { result: '仍失敗', isLoadFailing: true },
    ])('[BW-ORDER-UNKNOWN-023] retry_WhenReminderAlreadyAtTopHasRemovalNote_KeepsNote（$result）', async ({ isLoadFailing }) => {
      const { wrapper, serve } = await mountLoadFailureAfterRemovalByUnknownOrder()
      serve(expiredStatus())
      await vi.advanceTimersByTimeAsync(303_000)
      expect(pageError(wrapper).text()).toBe(`${LOAD_FAILED} ${ORDER_UNKNOWN}${REMOVED_NOTE}`)
      if (isLoadFailing) vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(serverError())

      await clickRetry(wrapper)

      const reminder = ORDER_UNKNOWN + REMOVED_NOTE
      expect(pageError(wrapper).text()).toBe(isLoadFailing ? `${LOAD_FAILED} ${reminder}` : reminder)
    })

    it('[BW-ORDER-UNKNOWN-023] retry_WhenReminderWithNoteMovesToTopMeanwhile_KeepsNote', async () => {
      const { wrapper, serve } = await mountLoadFailureAfterRemovalByUnknownOrder()
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(expiryQuery.promise)
      await vi.advanceTimersByTimeAsync(303_000)
      const seats = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(seats.promise)
      await clickRetry(wrapper)
      serve(expiredStatus())
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)

      seats.resolve(buildSeats({ 'seat-1': 'Held' }))
      await flushPromises()

      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN + REMOVED_NOTE)
    })

    // 開始重新同步時訊息還在購買區，途中入場資格到期才移到頂端；重新同步停在座位查詢。
    async function mountWithMessageMovedToTopDuringResync() {
      const { wrapper, serve, failLeaving } = await placeOrderWhileLeaving(true)
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      await selectAllSeatsAndConfirm(wrapper)
      expect(wrapper.text()).toContain(ORDER_UNKNOWN)
      expect(pageError(wrapper).exists()).toBe(false)
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(expiryQuery.promise)
      await vi.advanceTimersByTimeAsync(303_000)
      const resync = deferred<EventSeat[]>()
      vi.mocked(eventsApi.getEventSeats).mockReturnValueOnce(resync.promise)
      await failLeaving()
      serve(expiredStatus())
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
      return { wrapper, serve, resync }
    }

    it.each([
      { failure: '載入失敗', isLoadFailing: true },
      { failure: '排隊查詢失敗', isLoadFailing: false },
    ])('[BW-LOAD-RACE-011] resync_WhenMessageMovedToTopMeanwhile_KeepsItAfterFailure（$failure）', async ({ isLoadFailing }) => {
      const { wrapper, resync } = await mountWithMessageMovedToTopDuringResync()

      if (isLoadFailing) resync.reject(serverError())
      else {
        getStatusMock().mockRejectedValueOnce(serverError())
        resync.resolve(buildSeats())
      }
      await flushPromises()

      expect(pageError(wrapper).text()).toContain(`${LOAD_FAILED} ${ORDER_UNKNOWN}`)
      expect(retryButton(wrapper) !== undefined).toBe(isLoadFailing)
    })

    it.each([
      { reason: '排隊模式已關閉', status: () => buildQueueStatus({ status: 'NotJoined', queueModeEnabled: false }) },
      { reason: '已取得入場資格', status: () => admittedStatus(300_000) },
    ])('[BW-LOAD-RACE-012] resync_WhenCheckoutBarReturnsAfterMessageMoved_MovesMessageToCheckoutBar（$reason）', async ({ status }) => {
      const { wrapper, serve, resync } = await mountWithMessageMovedToTopDuringResync()
      serve(status())

      resync.resolve(buildSeats())
      await flushPromises()

      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it('[BW-LOAD-RACE-013] resync_WhenBuyerClosedMessageMeanwhile_DoesNotBringItBack', async () => {
      const { wrapper, resync } = await mountWithMessageMovedToTopDuringResync()
      await wrapper.find('.page-error .el-alert__close-btn').trigger('click')

      resync.resolve(buildSeats())
      await flushPromises()

      expect(wrapper.text()).toContain('加入排隊')
      expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
    })

    it('[BW-LOAD-RACE-007] resync_WhenQueueModeTurnedOff_ShowsMessageInCheckoutBar', async () => {
      const { wrapper, serve, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()
      serve(buildQueueStatus({ status: 'NotJoined', queueModeEnabled: false }))

      await failLeaving()
      await finishResync()

      expect(actionError(wrapper).exists() && actionError(wrapper).text()).toBe(ORDER_UNKNOWN)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it('[BW-LOAD-RACE-008] resync_WhenRejoinedMeanwhile_DoesNotBringMessageBack', async () => {
      const { wrapper, serve, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()
      await failLeaving()
      serve(waitingStatus(3))
      await joinWithCaptcha(wrapper)

      await finishResync()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(wrapper.text()).not.toContain(ORDER_UNKNOWN)
    })

    // 重新同步送出的排隊查詢與它的重查都早於加入後的查詢，失敗時不能在等待畫面留下錯誤。
    it.each([
      { response: '失敗', respond: (query: ReturnType<typeof deferred<QueueStatus>>) => query.reject(serverError()) },
      { response: 'Admitted', respond: (query: ReturnType<typeof deferred<QueueStatus>>) => query.resolve(admittedStatus(10_000)) },
    ])('[BW-QUEUE-STALE-005] join_WhenRequeryOfEarlierQueryFailsAfterJoined_ShowsNoQueryError（較早的查詢：$response）', async ({ respond }) => {
      const { wrapper, serve, failLeaving } = await placeOrderWhileLeaving(true)
      const secondOrder = deferred<{ id: string }>()
      vi.mocked(ordersApi.placeOrder).mockReturnValueOnce(secondOrder.promise as never)
      const expiryQuery = deferred<QueueStatus>()
      getStatusMock().mockReturnValueOnce(expiryQuery.promise)
      await selectAllSeatsWhileLeaving(wrapper)
      await vi.advanceTimersByTimeAsync(303_000)
      await confirmOrder(wrapper)
      serve(expiredStatus())
      expiryQuery.resolve(expiredStatus())
      await flushPromises()
      const join = deferred<{ id: string }>()
      vi.mocked(queueApi.joinQueue).mockReturnValueOnce(join.promise)
      await joinWithCaptcha(wrapper)
      const resyncQuery = deferred<QueueStatus>()
      getStatusMock().mockClear()
      getStatusMock().mockReturnValueOnce(resyncQuery.promise).mockRejectedValueOnce(serverError())
      await failLeaving()
      expect(getStatusMock()).toHaveBeenCalledTimes(1)

      secondOrder.reject(new ApiError(403, { status: 403, title: 'QueueAdmissionRequired' }))
      await flushPromises()
      serve(waitingStatus(3))
      join.resolve({ id: 'entry-1' })
      await flushPromises()
      respond(resyncQuery)
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(3)
      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(wrapper.text()).not.toContain(LOAD_FAILED)
    })

    it('[BW-LOAD-RACE-009] resync_WhenCaptchaRejectedMeanwhile_ShowsBothMessages', async () => {
      const { wrapper, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()
      await failLeaving()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(
        new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤' }),
      )
      await joinWithCaptcha(wrapper)

      await finishResync()

      expect(pageError(wrapper).text()).toBe(`驗證碼錯誤 ${ORDER_UNKNOWN}`)
    })

    it('[BW-LOAD-RACE-009] resync_WhenCaptchaErrorClosedMeanwhile_StillBringsUnknownMessageBack', async () => {
      const { wrapper, failLeaving, finishResync } = await mountWithUnknownOrderOnJoinScreenThenPendingResync()
      await failLeaving()
      vi.mocked(queueApi.joinQueue).mockRejectedValue(
        new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤' }),
      )
      await joinWithCaptcha(wrapper)
      expect(pageError(wrapper).text()).toBe('驗證碼錯誤')
      await wrapper.find('.page-error .el-alert__close-btn').trigger('click')

      await finishResync()

      expect(pageError(wrapper).text()).toBe(ORDER_UNKNOWN)
    })
  })

  describe('離開活動頁後不再送出請求（BW-LOAD-RACE-006）', () => {
    beforeEach(() => {
      vi.mocked(membersApi.getMyProfile)
        .mockReset()
        .mockResolvedValue({ hasRegisteredRealName: true } as Awaited<ReturnType<typeof membersApi.getMyProfile>>)
    })

    it.each([
      { isLeft: false, expectedCalls: 1 },
      { isLeft: true, expectedCalls: 0 },
    ])('[BW-LOAD-RACE-006] load_RespondingAfterUnmount_SendsNoFollowUpQueries（isLeft=$isLeft）', async ({ isLeft, expectedCalls }) => {
      const load = deferred<ReturnType<typeof buildEvent>>()
      vi.mocked(eventsApi.getEventById).mockReturnValue(load.promise)
      getStatusMock().mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
      const wrapper = mountPage()
      await flushPromises()

      if (isLeft) wrapper.unmount()
      load.resolve(buildEvent({ isQueueModeEnabled: true, isRealNameRequired: true }))
      await flushPromises()

      expect(getStatusMock()).toHaveBeenCalledTimes(expectedCalls)
      expect(membersApi.getMyProfile).toHaveBeenCalledTimes(expectedCalls)
    })

    const captchaRejected = () => new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤' })

    it.each([
      { outcome: '成功', error: null },
      { outcome: '驗證碼錯誤', error: captchaRejected() },
    ])('[BW-LOAD-RACE-006] join_Responding_RefreshesCaptchaOnlyWhileMounted（$outcome）', async ({ error }) => {
      for (const isLeft of [false, true]) {
        getStatusMock().mockResolvedValue(buildQueueStatus({ status: 'NotJoined' }))
        const join = deferred<{ id: string }>()
        vi.mocked(queueApi.joinQueue).mockReturnValue(join.promise)
        const wrapper = await mountLoaded()
        await joinWithCaptcha(wrapper)
        vi.mocked(captchaApi.getCaptcha).mockClear()

        if (isLeft) wrapper.unmount()
        if (error) join.reject(error)
        else join.resolve({ id: 'entry-1' })
        await flushPromises()

        expect(captchaApi.getCaptcha, `isLeft=${isLeft}`).toHaveBeenCalledTimes(isLeft ? 0 : 1)
      }
    })

    it.each([
      { isLeft: false, response: '成功', expectedCalls: 1 },
      { isLeft: true, response: '成功', expectedCalls: 0 },
      { isLeft: false, response: '失敗', expectedCalls: 1 },
      { isLeft: true, response: '失敗', expectedCalls: 0 },
    ])('[BW-LOAD-RACE-006] unknownJoinRequery_RespondingAfterUnmount_KeepsCaptcha（isLeft=$isLeft／$response）', async ({ isLeft, response, expectedCalls }) => {
      const requery = deferred<QueueStatus>()
      getStatusMock().mockResolvedValueOnce(buildQueueStatus({ status: 'NotJoined' })).mockReturnValue(requery.promise)
      vi.mocked(queueApi.joinQueue).mockRejectedValue(new RequestTimeoutError())
      const wrapper = await mountLoaded()
      await joinWithCaptcha(wrapper)
      expect(getStatusMock()).toHaveBeenCalledTimes(2)
      vi.mocked(captchaApi.getCaptcha).mockClear()

      if (isLeft) wrapper.unmount()
      if (response === '成功') requery.resolve(buildQueueStatus({ status: 'NotJoined' }))
      else requery.reject(serverError())
      await flushPromises()

      expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(expectedCalls)
    })
  })

  describe('加入成功後移除查詢失敗的訊息', () => {
    const gatewayError = () => new ApiError(502, null)
    const GATEWAY_FAILED = 'API 請求失敗（狀態碼 502）'

    // 初次的狀態查詢還沒回應時就按「加入排隊」，之後那次查詢才失敗。
    async function mountJoiningThenFailEarlierQuery() {
      const earlier = deferred<QueueStatus>()
      const join = deferred<{ id: string }>()
      getStatusMock().mockReturnValueOnce(earlier.promise)
      vi.mocked(queueApi.joinQueue).mockReturnValueOnce(join.promise)
      const wrapper = await mountLoaded()
      await joinWithCaptcha(wrapper)
      earlier.reject(gatewayError())
      await flushPromises()
      expect(pageError(wrapper).text()).toBe(GATEWAY_FAILED)
      return { wrapper, join }
    }

    it('[BW-QUEUE-STALE-005] join_WhenEarlierQueryHadFailed_RemovesQueryError', async () => {
      const { wrapper, join } = await mountJoiningThenFailEarlierQuery()
      getStatusMock().mockResolvedValue(waitingStatus(5))

      join.resolve({ id: 'entry-1' })
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).exists()).toBe(false)
    })

    it.each(['Waiting', 'Admitted'])(
      '[BW-QUEUE-STALE-009] unknownJoin_WhenAlreadyInQueue_RemovesQueryError（%s）',
      async (status) => {
        const { wrapper, join } = await mountJoiningThenFailEarlierQuery()
        getStatusMock().mockResolvedValue(status === 'Waiting' ? waitingStatus(5) : admittedStatus(300_000))

        join.reject(new RequestTimeoutError())
        await flushPromises()

        expect(wrapper.findAll('button').map((button) => button.text())).not.toContain('加入排隊')
        expect(pageError(wrapper).exists()).toBe(false)
      },
    )

    it('[BW-QUEUE-STALE-006] join_WhenReloadAlsoFailedWithSameText_KeepsLoadError', async () => {
      const { wrapper, join } = await mountJoiningThenFailEarlierQuery()
      vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(gatewayError())
      // 加入進行中沒有可觸發重新載入的按鈕，直接呼叫載入函式。
      await (wrapper.vm as unknown as { loadData: () => Promise<boolean> }).loadData()
      await flushPromises()
      expect(retryButton(wrapper)).toBeDefined()
      getStatusMock().mockResolvedValue(waitingStatus(5))

      join.resolve({ id: 'entry-1' })
      await flushPromises()

      expect(waitingPanel(wrapper).exists()).toBe(true)
      expect(pageError(wrapper).text()).toBe(GATEWAY_FAILED)
      expect(retryButton(wrapper)).toBeDefined()
    })
  })

  describe('重試後的焦點', () => {
    const notFound = () => new ApiError(404, null)

    async function mountWithFailedLoad() {
      vi.mocked(eventsApi.getEventById).mockReset().mockRejectedValueOnce(serverError()).mockResolvedValue(buildEvent())
      const wrapper = mountPage({ attachTo: document.body })
      await flushPromises()
      return wrapper
    }

    // 鍵盤使用者按下按鈕時焦點就在按鈕上。
    async function pressRetry(wrapper: ReturnType<typeof mount>) {
      const button = wrapper.find('.load-retry')
      ;(button.element as HTMLElement).focus()
      await button.trigger('click')
    }

    it('[BW-RETRY-FOCUS-001] retry_WhenFailsAgain_FocusesEnabledRetryButton', async () => {
      const wrapper = await mountWithFailedLoad()
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(serverError())
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

      await pressRetry(wrapper)
      await flushPromises()

      const button = wrapper.find('.load-retry')
      expect(document.activeElement).toBe(button.element)
      expect((button.element as HTMLButtonElement).disabled).toBe(false)
      expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    })

    it('[BW-RETRY-FOCUS-002] retry_WhenSucceeds_FocusesEventTitle', async () => {
      const wrapper = await mountWithFailedLoad()
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

      await pressRetry(wrapper)
      await flushPromises()

      const title = wrapper.find('.info-column h1')
      expect(document.activeElement).toBe(title.element)
      expect(title.attributes('tabindex')).toBe('-1')
      expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    })

    it('[BW-RETRY-FOCUS-003] retry_WhenEventNotFound_FocusesNotFoundBlock', async () => {
      const wrapper = await mountWithFailedLoad()
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(notFound())
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

      await pressRetry(wrapper)
      await flushPromises()

      const block = wrapper.find('.event-not-found')
      expect(block.exists()).toBe(true)
      expect(document.activeElement).toBe(block.element)
      expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    })

    it('[BW-RETRY-FOCUS-004] retry_WhenFocusMovedWhileWaiting_LeavesFocusThere', async () => {
      const wrapper = await mountWithFailedLoad()
      const load = deferred<ReturnType<typeof buildEvent>>()
      vi.mocked(eventsApi.getEventById).mockReturnValueOnce(load.promise)
      const other = document.body.appendChild(document.createElement('button'))

      await pressRetry(wrapper)
      other.focus()
      load.resolve(buildEvent())
      await flushPromises()

      expect(wrapper.find('.info-column h1').exists()).toBe(true)
      expect(document.activeElement).toBe(other)
      other.remove()
    })

    it('[BW-RETRY-FOCUS-005] retry_WhenNotFoundAfterUnknownOrder_FocusesMessage', async () => {
      vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
      vi.mocked(ordersApi.placeOrder).mockRejectedValue(new RequestTimeoutError())
      const wrapper = mountPage({ attachTo: document.body })
      await flushPromises()
      for (const seat of wrapper.findAll('.seat-btn')) await seat.trigger('click')
      await goToConfirmStep(wrapper)
      vi.mocked(eventsApi.getEventSeats).mockRejectedValueOnce(serverError())
      await confirmOrder(wrapper)
      expect(wrapper.find('.load-retry').exists()).toBe(true)
      expect(wrapper.text()).toContain(ORDER_UNKNOWN)
      vi.mocked(eventsApi.getEventById).mockRejectedValue(notFound())
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(notFound())
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

      await pressRetry(wrapper)
      await flushPromises()

      expect(pageError(wrapper).text()).toContain(ORDER_UNKNOWN)
      expect(document.activeElement).toBe(wrapper.find('.page-error').element)
      expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    })
  })

  describe('載入失敗與失效提示的既有規則', () => {
    async function mountWithLoadFailure() {
      vi.mocked(eventsApi.getEventById).mockRejectedValueOnce(serverError())
      const wrapper = await mountLoaded()
      expect(pageError(wrapper).exists()).toBe(true)
      expect(retryButton(wrapper)).toBeDefined()
      return wrapper
    }

    it('loadError_WhenShown_HasNoCloseButton', async () => {
      const wrapper = await mountWithLoadFailure()

      expect(wrapper.find('.page-error .el-alert__close-btn').exists()).toBe(false)
    })

    it('loadError_WhenSixtySecondsPass_DoesNotReloadByItself', async () => {
      await mountWithLoadFailure()

      await vi.advanceTimersByTimeAsync(60_000)

      expect(eventsApi.getEventById).toHaveBeenCalledTimes(1)
      expect(eventsApi.getEventSeats).toHaveBeenCalledTimes(1)
      expect(eventsApi.getTicketTypes).toHaveBeenCalledTimes(1)
    })

    it('retry_WhenEventIsGone_ShowsNotFoundWithoutRetry', async () => {
      const wrapper = await mountWithLoadFailure()
      const notFound = new ApiError(404, { status: 404, title: 'NotFound' })
      vi.mocked(eventsApi.getEventById).mockRejectedValue(notFound)
      vi.mocked(eventsApi.getEventSeats).mockRejectedValue(notFound)
      vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(notFound)

      await clickRetry(wrapper)

      expect(wrapper.text()).toContain('找不到這個活動')
      expect(retryButton(wrapper)).toBeUndefined()
    })

    it('staleAnnouncement_WhenLoginExpiresAfterWaitingQueryFailed_IsEmptied', async () => {
      getStatusMock().mockResolvedValueOnce(waitingStatus(4)).mockRejectedValue(serverError())
      const wrapper = await mountLoaded()
      await vi.advanceTimersByTimeAsync(5000)
      expect(staleRegion(wrapper).text()).not.toBe('')

      invalidateLogin()
      await flushPromises()

      expect(staleRegion(wrapper).exists()).toBe(true)
      expect(staleRegion(wrapper).text()).toBe('')
    })
  })
})

describe('EventDetailPage 下單時換發暫時失敗（BW-RENEW-005）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset()
    vi.mocked(eventsApi.getEventSeats).mockReset()
    vi.mocked(eventsApi.getTicketTypes).mockReset()
    vi.mocked(ordersApi.placeOrder).mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('[BW-RENEW-005] 下單收到 401、換發逾時：頁面顯示無法確認登入狀態，不導向登入頁', async () => {
    // 下單、換發與 401 處理走真實的 httpClient 與 auth store，只替換 fetch，才驗得到整條路徑
    const realAuth = await vi.importActual<typeof import('../../stores/auth')>('../../stores/auth')
    const realOrders = await vi.importActual<typeof import('../../api/orders')>('../../api/orders')
    localStorage.setItem('ticketing.refreshToken', 'refresh-1')
    realAuth.useAuthStore()
    vi.mocked(ordersApi.placeOrder).mockImplementation(realOrders.placeOrder)
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/refresh') throw new RequestTimeoutError()
      return new Response(JSON.stringify({ status: 401 }), { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([buildSeatTicketType()])
    const wrapper = mountPage()
    await flushPromises()

    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await flushPromises()

    expect(pushMock).not.toHaveBeenCalledWith(expect.objectContaining({ path: '/login' }))
    expect(wrapper.text()).toContain('暫時無法確認登入狀態，請稍後再試一次。')
    expect(wrapper.text()).not.toContain('未收到下單結果')
    expect(localStorage.getItem('ticketing.refreshToken')).toBe('refresh-1')
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/orders', '/api/auth/refresh'])
  })
})

describe('EventDetailPage 選位訊息（event-detail-selection-polish）', () => {
  let mountedWrapper: ReturnType<typeof mount> | null = null

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType(), buildCountTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset()
  })

  afterEach(() => {
    mountedWrapper?.unmount()
    mountedWrapper = null
  })

  function limitMessage(limit: number) {
    return `這個活動每筆訂單最多購買 ${limit} 張，請調整已選座位或購買數量`
  }

  const EMPTY_QUICK_PICK_HINT = '請先填寫自動選位的張數'

  function quickPickInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.quick-pick .el-input-number input')
  }

  async function enterQuickPickCount(wrapper: ReturnType<typeof mount>, value: string) {
    await quickPickInput(wrapper).setValue(value)
    await quickPickInput(wrapper).trigger('change')
  }

  async function pressQuickPick(wrapper: ReturnType<typeof mount>) {
    await quickPickButton(wrapper).trigger('click')
    await flushPromises()
  }

  it.each([
    { trigger: '點選新座位', act: async (wrapper: ReturnType<typeof mount>) => wrapper.find('.seat-btn').trigger('click') },
    { trigger: '自動選位', act: pressQuickPick },
  ])('[BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（$trigger）', async ({ act }) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    const wrapper = mountPage()
    await flushPromises()
    await countInputFor(wrapper, '站立區').setValue(2)

    await act(wrapper)

    expect(actionError(wrapper).text()).toBe(limitMessage(2))
    expect(selectedSeatCount(wrapper)).toBe(0)
  })

  it('[BW-QUICK-013] quickPick_WhenCountEmpty_ShowsHintAndClearsOldErrors', async () => {
    // 先製造頂端與結帳列並存的舊錯誤：下單失敗且重新載入也失敗。
    vi.mocked(eventsApi.getEventById).mockResolvedValueOnce(buildEvent()).mockRejectedValue(new Error('network'))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue([buildSeat()])
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(409, { status: 409, title: 'Conflict' }))
    mountedWrapper = mountPage({ useRealInputNumber: true })
    const wrapper = mountedWrapper
    await flushPromises()
    await wrapper.find('.seat-btn').trigger('click')
    await submitOrder(wrapper)
    expect(pageError(wrapper).exists()).toBe(true)
    expect(actionError(wrapper).text()).toContain('下單失敗')
    const seatsBefore = selectedSeatCount(wrapper)
    vi.mocked(ordersApi.placeOrder).mockClear()

    await enterQuickPickCount(wrapper, '')
    expect(quickPickButton(wrapper).attributes('disabled')).toBeUndefined()
    await pressQuickPick(wrapper)

    expect(actionError(wrapper).text()).toBe(EMPTY_QUICK_PICK_HINT)
    expect(pageError(wrapper).exists()).toBe(false)
    expect(selectedSeatCount(wrapper)).toBe(seatsBefore)
    expect(ordersApi.placeOrder).not.toHaveBeenCalled()
  })

  function seats(count: number) {
    return Array.from({ length: count }, (_, i) =>
      buildSeat({ eventSeatId: `seat-${i + 1}`, seatNumber: String(i + 1) }),
    )
  }

  // 用真實的張數輸入元件：替身會把清空夾成下限 1，做不出「未填張數」。
  async function mountWithSeats(limit: number, seatCount: number) {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: limit }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seats(seatCount))
    mountedWrapper = mountPage({ useRealInputNumber: true })
    await flushPromises()
    return mountedWrapper
  }

  async function clickSeat(wrapper: ReturnType<typeof mount>, index: number) {
    await wrapper.findAll('.seat-btn')[index].trigger('click')
  }

  async function enterTicketCount(wrapper: ReturnType<typeof mount>, value: string) {
    const input = countInputFor(wrapper, '站立區')
    await input.setValue(value)
    await input.trigger('change')
  }

  it('[BW-FLOW-013] limitError_WhenSeatIsDeselected_Disappears', async () => {
    const wrapper = await mountWithSeats(2, 3)
    await clickSeat(wrapper, 0)
    await clickSeat(wrapper, 1)
    await clickSeat(wrapper, 2)
    expect(actionError(wrapper).text()).toBe(limitMessage(2))

    await clickSeat(wrapper, 0)

    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-013] limitError_WhenTicketCountIsLowered_Disappears', async () => {
    const wrapper = await mountWithSeats(2, 1)
    await enterTicketCount(wrapper, '2')
    await clickSeat(wrapper, 0)
    expect(actionError(wrapper).text()).toBe(limitMessage(2))

    await enterTicketCount(wrapper, '1')

    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-014] limitError_WhenStillOverLimit_StaysUntilWithinLimit', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 2 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seats(2))
    const wrapper = mountPage()
    await flushPromises()
    // 同一個同步區段內選座位與輸入張數，輸入框的 max 來不及反映，才能做出超量狀態（同 BW-CONFIRM-012）。
    const countInput = countInputFor(wrapper, '站立區').element as HTMLInputElement
    for (const seat of wrapper.findAll('.seat-btn')) (seat.element as HTMLButtonElement).click()
    countInput.value = '2'
    countInput.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(wrapper.find('.checkout-bar').text()).toContain('已選 2 個座位、2 張計數票券')
    await nextButton(wrapper).trigger('click')
    expect(actionError(wrapper).text()).toBe(limitMessage(2))

    await clickSeat(wrapper, 0)
    expect(actionError(wrapper).text()).toBe(limitMessage(2))

    await clickSeat(wrapper, 1)
    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-QUICK-013] emptyCountHint_WhenCountIsFilled_Disappears', async () => {
    const wrapper = await mountWithSeats(4, 2)
    await enterQuickPickCount(wrapper, '')
    await pressQuickPick(wrapper)
    expect(actionError(wrapper).text()).toBe(EMPTY_QUICK_PICK_HINT)

    await enterQuickPickCount(wrapper, '2')

    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-013] emptyCountHint_WhenCapacityIncreases_Stays', async () => {
    const wrapper = await mountWithSeats(4, 2)
    await enterTicketCount(wrapper, '1')
    await enterQuickPickCount(wrapper, '')
    await pressQuickPick(wrapper)

    await enterTicketCount(wrapper, '0')

    expect(actionError(wrapper).text()).toBe(EMPTY_QUICK_PICK_HINT)
  })

  async function mountWithQuickPickLimitError() {
    const wrapper = await mountWithSeats(4, 4)
    await enterQuickPickCount(wrapper, '3')
    await clickSeat(wrapper, 0)
    await clickSeat(wrapper, 1)
    await pressQuickPick(wrapper)
    expect(actionError(wrapper).text()).toBe(limitMessage(4))
    return wrapper
  }

  it('[BW-FLOW-016] quickPickLimitError_WhenCountChangesToAnotherValue_Disappears', async () => {
    const wrapper = await mountWithQuickPickLimitError()

    await enterQuickPickCount(wrapper, '2')

    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-016] quickPickLimitError_WhenCountIsOnlyCleared_Stays', async () => {
    const wrapper = await mountWithQuickPickLimitError()

    await enterQuickPickCount(wrapper, '')

    expect(actionError(wrapper).text()).toBe(limitMessage(4))
  })

  it('[BW-FLOW-016] quickPickLimitError_WhenSeatIsDeselectedEnough_Disappears', async () => {
    const wrapper = await mountWithQuickPickLimitError()

    await clickSeat(wrapper, 0)

    expect(actionError(wrapper).exists()).toBe(false)
  })

  it('[BW-FLOW-016] seatClickLimitError_WhenQuickPickCountChanges_Stays', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 1 }))
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seats(2))
    const wrapper = mountPage()
    await flushPromises()
    await clickSeat(wrapper, 0)
    await clickSeat(wrapper, 1)
    expect(actionError(wrapper).text()).toBe(limitMessage(1))

    // 限購錯誤出現時額度必定已滿、自動選位的輸入是停用的，只能直接送出元件事件模擬張數改變。
    wrapper.find('.quick-pick').findComponent(ElInputNumberStub).vm.$emit('update:modelValue', 2)
    await flushPromises()

    expect(actionError(wrapper).text()).toBe(limitMessage(1))
  })

  async function expectMessageSurvivesSelectionChanges(wrapper: ReturnType<typeof mount>, message: string) {
    // 取消座位（額度增加）、重新點選座位、改自動選位張數。
    await clickSeat(wrapper, 0)
    expect(actionError(wrapper).text()).toContain(message)
    await clickSeat(wrapper, 0)
    expect(actionError(wrapper).text()).toContain(message)
    await enterQuickPickCount(wrapper, '2')
    expect(actionError(wrapper).text()).toContain(message)
  }

  it('[BW-FLOW-015] insufficientSeatsError_WhenSelectionChanges_Stays', async () => {
    const wrapper = await mountWithSeats(4, 2)
    await clickSeat(wrapper, 0)
    await enterQuickPickCount(wrapper, '3')
    await pressQuickPick(wrapper)

    await expectMessageSurvivesSelectionChanges(wrapper, '目前沒有足夠的可售座位')
  })

  it('[BW-FLOW-015] orderFailureError_WhenSelectionChanges_Stays', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = await mountWithSeats(4, 2)
    await clickSeat(wrapper, 0)
    await submitOrder(wrapper)

    await expectMessageSurvivesSelectionChanges(wrapper, '下單失敗')
  })

  it('[BW-FLOW-015] orderFailureError_WhenItReplacedALimitError_StaysAfterReducingSelection', async () => {
    vi.mocked(ordersApi.placeOrder).mockRejectedValueOnce(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = await mountWithSeats(1, 2)
    await clickSeat(wrapper, 0)
    await clickSeat(wrapper, 1)
    expect(actionError(wrapper).text()).toBe(limitMessage(1))
    await submitOrder(wrapper)
    expect(actionError(wrapper).text()).toContain('下單失敗')

    await clickSeat(wrapper, 0)

    expect(selectedSeatCount(wrapper)).toBe(0)
    expect(actionError(wrapper).text()).toContain('下單失敗')
  })

  function quickPickElement(wrapper: ReturnType<typeof mount>) {
    return quickPickInput(wrapper).element as HTMLInputElement
  }

  function countElement(wrapper: ReturnType<typeof mount>) {
    return countInputFor(wrapper, '站立區').element as HTMLInputElement
  }

  it('[BW-QUICK-014] limitHint_WhenLimitReachedAndReleased_IsSameStatusElement', async () => {
    const wrapper = await mountWithSeats(2, 2)
    const hint = () => wrapper.find('.limit-hint[role="status"]')
    expect(hint().exists()).toBe(true)
    const element = hint().element
    expect(hint().text()).toBe('每筆訂單限購 2 張')

    await clickSeat(wrapper, 0)
    await clickSeat(wrapper, 1)
    expect(hint().element).toBe(element)
    expect(hint().text()).toBe('每筆訂單限購 2 張（已選滿）')

    await clickSeat(wrapper, 1)
    expect(hint().element).toBe(element)
    expect(hint().text()).toBe('每筆訂單限購 2 張')
  })

  it('[BW-QUICK-015] countInputs_WhenCapacityChanges_UpdateAriaValueMax', async () => {
    const wrapper = await mountWithSeats(4, 5)
    const valueMaxes = () => [quickPickElement(wrapper), countElement(wrapper)].map((input) => input.getAttribute('aria-valuemax'))
    expect(valueMaxes()).toEqual(['4', '4'])

    await clickSeat(wrapper, 0)
    expect(valueMaxes()).toEqual(['3', '3'])

    await clickSeat(wrapper, 0)
    expect(valueMaxes()).toEqual(['4', '4'])
  })

  it('[BW-QUICK-016] quickPickInput_WhenMaxChangesWhileFocused_KeepsElementAndFocus', async () => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ maxTicketsPerOrder: 4 }))
    mountedWrapper = mountPage({ useRealInputNumber: true, attachTo: document.body })
    const wrapper = mountedWrapper
    await flushPromises()
    await enterQuickPickCount(wrapper, '3')
    await enterTicketCount(wrapper, '2')
    const input = quickPickElement(wrapper)
    input.focus()

    await enterQuickPickCount(wrapper, '1')

    expect(quickPickElement(wrapper)).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(input.getAttribute('aria-valuemax')).toBe('2')
  })
})

describe('EventDetailPage 場館名稱（event-detail-selection-polish）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
  })

  it.each([
    { id: 'BW-DETAIL-006', venueName: '城市音樂廳' },
    { id: 'BW-DETAIL-007', venueName: 'V'.repeat(200) },
  ])('[$id] eventInfo_ShowsFullVenueNameRightAfterStartTime', async ({ venueName }) => {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(buildEvent({ venueName }))
    const wrapper = mountPage()
    await flushPromises()

    const venue = wrapper.find('.start-at').element.nextElementSibling
    expect(venue?.textContent?.trim()).toBe(venueName)
    expect(venue?.classList.contains('venue-name')).toBe(true)
  })

  it('[BW-DETAIL-007] venueNameStyle_WrapsAnywhereWithoutTruncation', () => {
    const styleSource = pageSource.slice(pageSource.indexOf('<style scoped>') + '<style scoped>'.length)
    const rules = parseCssBlocks(styleSource).filter((block) => block.selector.includes('.venue-name'))

    expect(rules).toHaveLength(1)
    const properties = rules[0].properties
    expect(properties.get('overflow-wrap')).toBe('anywhere')
    expect(properties.get('white-space')).not.toBe('nowrap')
    expect(properties.has('text-overflow')).toBe(false)
    expect(properties.has('overflow')).toBe(false)
  })
})

// jsdom 沒有 ResizeObserver 也沒有版面，以假的觀察器手動觸發尺寸變化。
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  readonly targets = new Set<Element>()

  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    FakeResizeObserver.instances.push(this)
  }

  observe(target: Element) {
    this.targets.add(target)
  }

  unobserve(target: Element) {
    this.targets.delete(target)
  }

  disconnect() {
    this.targets.clear()
  }

  resize(contentHeight: number) {
    const entries = [...this.targets].map((target) => ({ target, contentRect: { height: contentHeight } }))
    this.callback(entries as unknown as ResizeObserverEntry[], this as unknown as ResizeObserver)
  }
}

describe('EventDetailPage 座位捲動預留空間（event-detail-selection-polish）', () => {
  beforeEach(() => {
    mockIsAuthenticated = true
    FakeResizeObserver.instances = []
    vi.mocked(eventsApi.getEventById).mockReset().mockResolvedValue(buildEvent())
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function checkoutBarObservers() {
    return FakeResizeObserver.instances.filter((observer) =>
      [...observer.targets].some((target) => target.classList.contains('checkout-bar')),
    )
  }

  function seatScrollMargin(wrapper: ReturnType<typeof mount>) {
    return (wrapper.find('.purchase-column').element as HTMLElement).style.getPropertyValue('--seat-scroll-margin')
  }

  function mockCheckoutBarHeight(readHeight: () => number) {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('checkout-bar') ? readHeight() : 0
    })
  }

  it('[BW-SEAT-A11Y-010] checkoutBarResize_WritesOffsetHeightPlusGapOnPurchaseColumn', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    let height = 240
    mockCheckoutBarHeight(() => height)
    const wrapper = mountPage()
    await flushPromises()

    expect(checkoutBarObservers()).toHaveLength(1)
    const observer = checkoutBarObservers()[0]
    observer.resize(215)
    expect(seatScrollMargin(wrapper)).toBe('248px')

    height = 100
    observer.resize(75)
    expect(seatScrollMargin(wrapper)).toBe('108px')
  })

  it('[BW-SEAT-A11Y-010] checkoutBar_WhenRemovedAndShownAgain_ObservesTheNewElement', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const wrapper = mountPage()
    await flushPromises()
    const firstBar = wrapper.find('.checkout-bar').element
    await wrapper.find('[data-seat-id]').trigger('click')

    await nextButton(wrapper).trigger('click')
    await flushPromises()
    expect(wrapper.find('.checkout-bar').exists()).toBe(false)
    expect(checkoutBarObservers()).toHaveLength(0)

    await backToSelectionButton(wrapper).trigger('click')
    await flushPromises()
    const secondBar = wrapper.find('.checkout-bar').element
    expect(secondBar).not.toBe(firstBar)
    expect(checkoutBarObservers()).toHaveLength(1)
    expect([...checkoutBarObservers()[0].targets]).toEqual([secondBar])
  })

  it('[BW-SEAT-A11Y-010] unmount_DisconnectsCheckoutBarObserver', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const wrapper = mountPage()
    await flushPromises()
    expect(checkoutBarObservers()).toHaveLength(1)
    const observer = checkoutBarObservers()[0]

    wrapper.unmount()

    expect(observer.targets.size).toBe(0)
  })

  it('[BW-SEAT-A11Y-010] page_WithoutResizeObserver_LoadsAndLeavesScrollMarginToStylesheet', async () => {
    // 不以 stubGlobal 設為 undefined：屬性仍存在時 Element Plus 會照樣 new，和沒有這個 API 的瀏覽器不同。
    expect('ResizeObserver' in window).toBe(false)
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.checkout-bar').exists()).toBe(true)
    expect(seatScrollMargin(wrapper)).toBe('')
  })
})

describe('EventDetailPage 海報圖片的載入（external-poster-images）', () => {
  const POSTER_URL = 'https://images.example.com/poster.jpg'

  beforeEach(() => {
    mockIsAuthenticated = true
    pushMock.mockReset()
    vi.mocked(eventsApi.getEventById)
      .mockReset()
      .mockResolvedValue(buildEvent({ posterUrl: POSTER_URL, description: '年度巡迴演唱會' }))
    vi.mocked(eventsApi.getEventSeats).mockReset().mockResolvedValue([buildSeat()])
    vi.mocked(eventsApi.getTicketTypes).mockReset().mockResolvedValue([buildSeatTicketType()])
    vi.mocked(ordersApi.placeOrder).mockReset().mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
  })

  async function mountAndFailPoster() {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.get('img.poster').trigger('error')
    return wrapper
  }

  it('[BW-POSTER-001] poster_WhenLoadFails_RemovesImageAndKeepsInformationAndPurchase', async () => {
    const wrapper = await mountAndFailPoster()

    const infoColumn = wrapper.get('.info-column')
    expect(infoColumn.find('img').exists()).toBe(false)
    // 海報原本是欄位的第一個元素：移除後直接接標題，沒有佔位元素。
    expect(infoColumn.element.firstElementChild!.tagName).toBe('H1')
    expect(wrapper.find('.el-alert--error').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('失敗')
    expect(infoColumn.get('h1').text()).toBe('Concert')
    expect(infoColumn.get('.start-at').text()).toBe(formatDateTimeWithWeekday('2099-12-31T20:00:00Z'))
    expect(infoColumn.get('.description').text()).toBe('年度巡迴演唱會')
    expect(wrapper.get('.purchase-column h2').text()).toBe('選位購票')
    await wrapper.get('.seat-btn').trigger('click')
    expect(wrapper.text()).toContain('已選 1 個座位')
  })

  it('[BW-POSTER-002] poster_WhenEventReloadsAfterLoadFailure_ShowsImageAgain', async () => {
    const wrapper = await mountAndFailPoster()

    await wrapper.get('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(wrapper.get('img.poster').attributes('src')).toBe(POSTER_URL)
  })

  it('[BW-POSTER-002] poster_WhenReloadFails_StaysRemoved', async () => {
    const wrapper = await mountAndFailPoster()
    vi.mocked(eventsApi.getTicketTypes).mockRejectedValue(new ApiError(500, null))

    await wrapper.get('.seat-btn').trigger('click')
    await submitOrder(wrapper)

    expect(eventsApi.getEventById).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.info-column img').exists()).toBe(false)
  })

  it('[BW-POSTER-003] poster_WhenShown_SendsNoReferrer', async () => {
    const wrapper = mountPage()
    await flushPromises()

    const image = wrapper.get('img.poster')
    expect(image.attributes('referrerpolicy')).toBe('no-referrer')
    // WebKit 在設定 src 當下就發出請求，晚於 src 設定的屬性對該次請求無效。
    const attributeNames = image.element.getAttributeNames()
    expect(attributeNames.indexOf('referrerpolicy')).toBeLessThan(attributeNames.indexOf('src'))
  })
})
