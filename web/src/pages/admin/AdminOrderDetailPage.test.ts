import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import AdminOrderDetailPage from './AdminOrderDetailPage.vue'
import * as adminApi from '../../api/admin'
import type { OrderDetail } from '../../types/apiResponses'
import { formatDateTimeDisplay } from '../../utils/compactDateTime'

vi.mock('../../api/admin')

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'order-1' } }),
}))

function mountPage() {
  return mount(AdminOrderDetailPage, { global: { plugins: [ElementPlus] } })
}

describe('AdminOrderDetailPage', () => {
  beforeEach(() => {
    vi.mocked(adminApi.getAdminOrderById).mockReset()
  })

  // 後端 OrderItemDto 的 EventSeatId 可為 null（純計數票種），且一個項目可含多張（Quantity）。
  // 若只顯示座位 Id 與單價，Admin 會把一筆 5 張的計數項目誤讀成 1 張、座位欄空白像資料遺失。
  it('[AWU-ORDER-DETAIL-001] 混合座位項目與計數項目：計數項目標示為計數票並顯示數量，單價以貨幣格式呈現', async () => {
    vi.mocked(adminApi.getAdminOrderById).mockResolvedValue({
      id: 'order-1',
      eventId: 'event-1',
      buyerId: 'buyer-1',
      status: 'Paid',
      heldUntilUtc: '2026-09-30T10:00:00Z',
      items: [
        { id: 'item-1', eventSeatId: 'seat-1', ticketTypeId: 'tt-seat', quantity: 1, unitPrice: 1500 },
        { id: 'item-2', eventSeatId: null, ticketTypeId: 'tt-count', quantity: 5, unitPrice: 800 },
      ],
    })

    const wrapper = mountPage()
    await flushPromises()

    const rows = wrapper.findAll('.el-table__body tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('seat-1')
    expect(rows[0].text()).toContain('NT$1,500')
    expect(rows[1].text()).toContain('計數票')
    expect(rows[1].text()).toContain('5')
    expect(rows[1].text()).toContain('NT$800')
  })

  function buildOrder(status: string): OrderDetail {
    return {
      id: 'order-1',
      eventId: 'event-1',
      buyerId: 'buyer-1',
      status,
      heldUntilUtc: '2026-09-30T10:00:00Z',
      items: [{ id: 'item-1', eventSeatId: 'seat-1', ticketTypeId: 'tt-seat', quantity: 1, unitPrice: 1500 }],
    }
  }

  // HeldUntilUtc 是建立訂單當下的原始值、不因終態改寫，對 Paid 訂單顯示會誤導成仍在保留中。
  it('[AWU-ORDER-HOLD-001] Pending 訂單顯示待付款標籤與持有到期時間', async () => {
    vi.mocked(adminApi.getAdminOrderById).mockResolvedValue(buildOrder('Pending'))

    const wrapper = mountPage()
    await flushPromises()

    const tag = wrapper.find('.el-tag')
    expect(tag.text()).toBe('待付款')
    expect(tag.classes()).toContain('el-tag--warning')
    expect(wrapper.text()).toContain(`持有到期時間：${formatDateTimeDisplay('2026-09-30T10:00:00Z', Date.now()).text}`)
  })

  it('[AWU-ORDER-HOLD-001] Paid 訂單顯示已付款標籤、不顯示持有到期時間', async () => {
    vi.mocked(adminApi.getAdminOrderById).mockResolvedValue(buildOrder('Paid'))

    const wrapper = mountPage()
    await flushPromises()

    const tag = wrapper.find('.el-tag')
    expect(tag.text()).toBe('已付款')
    expect(tag.classes()).toContain('el-tag--success')
    expect(wrapper.text()).not.toContain('持有到期時間')
  })
})

describe('AdminOrderDetailPage 時間格式', () => {
  const heldUntilUtc = new Date(2026, 11, 22, 9, 15, 7).toISOString()
  const order: OrderDetail = {
    id: 'order-1',
    eventId: 'event-1',
    buyerId: 'buyer-1',
    status: 'Pending',
    heldUntilUtc,
    items: [],
  }

  beforeEach(() => {
    vi.mocked(adminApi.getAdminOrderById).mockReset()
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    { id: 'AWU-ORDER-TIME-001', now: new Date(2026, 11, 23), completedAt: new Date(2026, 11, 23), text: '12/22 09:15' },
    // 查詢跨過年界時，以回應到達時的年份為準。
    { id: 'AWU-ORDER-TIME-002', now: new Date(2026, 11, 31, 23, 59, 59), completedAt: new Date(2027, 0, 1, 0, 0, 1), text: '2026/12/22 09:15' },
  ])('[$id] heldUntil_WhenPending_ShowsCompactTextWithFullTitle（$text）', async ({ now, completedAt, text }) => {
    vi.setSystemTime(now)
    let resolve!: (value: OrderDetail) => void
    vi.mocked(adminApi.getAdminOrderById).mockReturnValue(new Promise<OrderDetail>((done) => { resolve = done }))
    const wrapper = mountPage()
    await flushPromises()

    vi.setSystemTime(completedAt)
    resolve(order)
    await flushPromises()

    const time = wrapper.get('.held-until')
    expect([time.text(), time.attributes('title')]).toEqual([text, '2026/12/22 09:15:07'])
  })
})
