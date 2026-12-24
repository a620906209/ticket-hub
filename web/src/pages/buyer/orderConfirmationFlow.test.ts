import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import EventDetailPage from './EventDetailPage.vue'
import OrderDetailPage from './OrderDetailPage.vue'
import * as eventsApi from '../../api/events'
import * as ordersApi from '../../api/orders'
import type { PlaceOrderSelection } from '../../api/orders'
import type { EventSeat, EventSummary, TicketType } from '../../types/apiResponses'
import { buildPendingOrder } from './orderPageTestSupport'

vi.mock('../../api/events')
vi.mock('../../api/orders')
vi.mock('../../api/queue')
vi.mock('../../api/captcha')
vi.mock('../../api/members')

vi.mock('../../stores/auth', () => ({
  useAuthStore: () => ({ isAuthenticated: true }),
}))

enableAutoUnmount(afterEach)

// 與 EventDetailPage.test.ts 相同的取捨：以原生 number input 取代 ElInputNumber。
const ElInputNumberStub = defineComponent({
  props: ['modelValue', 'min', 'max', 'disabled'],
  emits: ['update:modelValue', 'change'],
  template: `<input type="number" :value="modelValue" :min="min" :max="max" :disabled="disabled" @input="onInput" />`,
  methods: {
    onInput(event: Event) {
      const value = (event.target as HTMLInputElement).valueAsNumber
      this.$emit('update:modelValue', Number.isNaN(value) ? 0 : value)
      this.$emit('change', Number.isNaN(value) ? 0 : value)
    },
  },
})

const EVENT: EventSummary = {
  id: 'event-1',
  title: 'Concert',
  startAtUtc: '2099-12-31T20:00:00Z',
  venueId: 'venue-1',
  seatMapId: 'seatmap-1',
  description: null,
  posterUrl: null,
  // 不設限購：混合案例合計 3 張，避免與 BW-ORDER-015 的限購攔截混淆。
  maxTicketsPerOrder: null,
  isQueueModeEnabled: false,
  isRealNameRequired: false,
  salesStartAtUtc: null,
  salesEndAtUtc: null,
  venueName: 'Venue',
  minTicketPrice: null,
  maxTicketPrice: null,
}
const SEAT: EventSeat = { eventSeatId: 'seat-1', zoneCode: 'A', seatNumber: '1', status: 'Available', rowLabel: null }
const SEAT_TICKET_TYPE: TicketType = { id: 'tt-seat-a', zoneCode: 'A', price: 1000, requiresSeat: true, availableQuantity: null }
const COUNT_TICKET_TYPE: TicketType = {
  id: 'tt-count-1',
  zoneCode: '站立區',
  price: 500,
  requiresSeat: false,
  availableQuantity: 10,
}

interface FlowCase {
  name: string
  seats: EventSeat[]
  ticketTypes: TicketType[]
  selectsSeat: boolean
  countQuantity: number
  expectedSelections: PlaceOrderSelection[]
  orderId: string
}

const flowCases: FlowCase[] = [
  {
    name: '座位（BW-ORDER-001）',
    seats: [SEAT],
    ticketTypes: [SEAT_TICKET_TYPE],
    selectsSeat: true,
    countQuantity: 0,
    expectedSelections: [{ eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' }],
    orderId: 'order-123',
  },
  {
    name: '純計數（BW-ORDER-007）',
    seats: [],
    ticketTypes: [COUNT_TICKET_TYPE],
    selectsSeat: false,
    countQuantity: 3,
    expectedSelections: [{ eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 3 }],
    orderId: 'order-count-123',
  },
  {
    name: '混合（BW-ORDER-008）',
    seats: [SEAT],
    ticketTypes: [SEAT_TICKET_TYPE, COUNT_TICKET_TYPE],
    selectsSeat: true,
    countQuantity: 2,
    expectedSelections: [
      { eventSeatId: 'seat-1', ticketTypeId: 'tt-seat-a' },
      { eventSeatId: null, ticketTypeId: 'tt-count-1', quantity: 2 },
    ],
    orderId: 'order-mixed-1',
  },
]

// 用真實記憶體路由與兩個真實頁面：單頁測試各自只驗一半，這裡確認買家看到的正是本次下單回應的那筆訂單，
// 且瀏覽紀錄沒有留下已送出的確認步驟。
async function mountAtEventDetail() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'events', component: { render: () => null } },
      { path: '/events/:id', name: 'event-detail', component: EventDetailPage },
      { path: '/orders', name: 'my-orders', component: { render: () => null } },
      { path: '/orders/:id', name: 'order-detail', component: OrderDetailPage },
    ],
  })
  await router.push('/events/event-1')
  const wrapper = mount(RouterView, {
    global: { plugins: [ElementPlus, createPinia(), router], stubs: { ElInputNumber: ElInputNumberStub } },
  })
  await flushPromises()
  return { wrapper, router }
}

type FlowWrapper = Awaited<ReturnType<typeof mountAtEventDetail>>['wrapper']

async function clickButton(wrapper: FlowWrapper, text: string) {
  const button = wrapper.findAll('button').find((b) => b.text() === text)
  if (!button) throw new Error(`找不到「${text}」按鈕`)
  await button.trigger('click')
  await flushPromises()
}

async function placeOrderFromPage(wrapper: FlowWrapper, { selectsSeat, countQuantity }: FlowCase) {
  if (selectsSeat) await wrapper.find('.seat-btn').trigger('click')
  if (countQuantity > 0) {
    const row = wrapper.findAll('.count-ticket-row').find((r) => r.text().includes('站立區'))
    if (!row) throw new Error('找不到計數票種列')
    await row.find('input[type="number"]').setValue(countQuantity)
  }
  await clickButton(wrapper, '下一步')
  if (!wrapper.find('.confirm-step').exists()) throw new Error('沒有進入確認步驟')
  await wrapper.find('.confirm-step input[type="checkbox"]').setValue(true)
  await clickButton(wrapper, '確認訂單')
}

describe('下單成功銜接：活動詳情頁確認訂單 → 訂單明細頁（order-placement-result-ux）', () => {
  function mockApis({ seats, ticketTypes, orderId }: FlowCase) {
    vi.mocked(eventsApi.getEventById).mockResolvedValue(EVENT)
    vi.mocked(eventsApi.getEventSeats).mockResolvedValue(seats)
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue(ticketTypes)
    vi.mocked(ordersApi.placeOrder).mockResolvedValue({ id: orderId })
    vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async (id) => buildPendingOrder({ id }))
  }

  beforeEach(() => {
    vi.mocked(ordersApi.placeOrder).mockReset()
    vi.mocked(ordersApi.getMyOrderDetail).mockReset()
  })

  it.each(flowCases)('confirmOrder_WhenSucceeded_OpensDetailPageOfSameOrder：$name', async (flowCase) => {
    mockApis(flowCase)
    const { wrapper, router } = await mountAtEventDetail()

    await placeOrderFromPage(wrapper, flowCase)

    expect(vi.mocked(ordersApi.placeOrder).mock.calls).toStrictEqual([[flowCase.expectedSelections]])
    expect(router.currentRoute.value.fullPath).toBe(`/orders/${flowCase.orderId}`)
    expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls).toEqual([[flowCase.orderId]])
    expect(wrapper.text()).toContain(`訂單編號${flowCase.orderId}`)
    expect(wrapper.text()).toContain('請在期限內完成付款')
  })

  it('[BW-CONFIRM-015] back_AfterOrderPlaced_ReturnsToSelectionStep', async () => {
    mockApis(flowCases[0])
    const { wrapper, router } = await mountAtEventDetail()
    await placeOrderFromPage(wrapper, flowCases[0])

    router.back()
    // 記憶體路由的 back 不回傳 Promise，等到網址真的改變才斷言。
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/events/event-1'))
    await flushPromises()

    expect(wrapper.find('.confirm-step').exists()).toBe(false)
    expect(wrapper.find('.seat-btn').exists()).toBe(true)
    expect(ordersApi.placeOrder).toHaveBeenCalledOnce()
  })
})
