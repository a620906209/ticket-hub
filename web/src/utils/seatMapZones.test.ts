import { describe, expect, it } from 'vitest'
import { buildSeatZones } from './seatMapZones'
import type { SeatDetail, TicketType } from '../types/apiResponses'

function seats(zoneCode: string, count: number): SeatDetail[] {
  return Array.from({ length: count }, (_, index) => ({ id: `${zoneCode}-${index}`, zoneCode, seatNumber: String(index + 1), rowLabel: null }))
}

function ticketType(overrides: Partial<TicketType>): TicketType {
  return { id: 'ticket-type-1', zoneCode: 'A', price: 1200, requiresSeat: true, availableQuantity: null, ...overrides }
}

describe('buildSeatZones', () => {
  it('AWU-TICKET-ZONE-001 依分區彙整座位數，沒有票種時都未建立', () => {
    expect(buildSeatZones([...seats('A', 100), ...seats('B', 50)], [])).toEqual([
      { zoneCode: 'A', seatCount: 100, createdPrices: [] },
      { zoneCode: 'B', seatCount: 50, createdPrices: [] },
    ])
  })

  it('AWU-TICKET-ZONE-001 分區以自然排序，A2 在 A10 之前', () => {
    const zones = buildSeatZones([...seats('A10', 1), ...seats('B', 1), ...seats('A2', 1)], [])

    expect(zones.map((zone) => zone.zoneCode)).toEqual(['A2', 'A10', 'B'])
  })

  it('AWU-TICKET-ZONE-002 座位制票種的分區帶票價標為已建立', () => {
    const zones = buildSeatZones([...seats('A', 1), ...seats('B', 1)], [ticketType({ zoneCode: 'A', price: 1200 })])

    expect(zones.map((zone) => zone.createdPrices)).toEqual([[1200], []])
  })

  it('AWU-TICKET-ZONE-003 同名的計數制票種不使分區變為已建立', () => {
    const zones = buildSeatZones(seats('A', 1), [ticketType({ zoneCode: 'A', requiresSeat: false, availableQuantity: 10 })])

    expect(zones).toEqual([{ zoneCode: 'A', seatCount: 1, createdPrices: [] }])
  })

  it('AWU-TICKET-ZONE-010 同分區多筆座位制票種時列出每一筆票價', () => {
    const zones = buildSeatZones(seats('A', 1), [
      ticketType({ id: 'ticket-type-1', price: 1200 }),
      ticketType({ id: 'ticket-type-2', price: 1500 }),
    ])

    expect(zones[0]?.createdPrices).toEqual([1200, 1500])
  })

  it('分區代碼完全相同才相符（大小寫與空白視為不同分區，與後端一致）', () => {
    const zones = buildSeatZones(seats('A', 1), [ticketType({ zoneCode: 'a' }), ticketType({ id: 'ticket-type-2', zoneCode: 'A ' })])

    expect(zones[0]?.createdPrices).toEqual([])
  })

  it('座位圖沒有座位時回傳空陣列', () => {
    expect(buildSeatZones([], [ticketType({})])).toEqual([])
  })
})
