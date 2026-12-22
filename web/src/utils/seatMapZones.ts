import type { SeatDetail, TicketType } from '../types/apiResponses'

export interface SeatZone {
  zoneCode: string
  seatCount: number
  /** 此分區既有座位制票種的票價；空陣列代表尚未建立 */
  createdPrices: number[]
}

// numeric 排序讓 A2 排在 A10 之前
const zoneCodeCollator = new Intl.Collator(undefined, { numeric: true })

export function buildSeatZones(seats: readonly SeatDetail[], ticketTypes: readonly TicketType[]): SeatZone[] {
  // 座位圖最多 5 萬席，逐席一次彙整，避免每個分區各掃一遍
  const seatCounts = new Map<string, number>()
  for (const seat of seats) {
    seatCounts.set(seat.zoneCode, (seatCounts.get(seat.zoneCode) ?? 0) + 1)
  }

  const zones = [...seatCounts]
    .sort(([a], [b]) => zoneCodeCollator.compare(a, b))
    .map(([zoneCode, seatCount]) => ({ zoneCode, seatCount, createdPrices: [] }))
  return markCreatedZones(zones, ticketTypes)
}

/** 票種重新查詢後只需更新已建立狀態，呼叫端不必保留完整座位清單 */
export function markCreatedZones(zones: readonly SeatZone[], ticketTypes: readonly TicketType[]): SeatZone[] {
  return zones.map((zone) => ({
    ...zone,
    // 只看座位制：計數制票種的名稱也存在 zoneCode，不代表分區已建立
    createdPrices: ticketTypes
      .filter((ticketType) => ticketType.requiresSeat && ticketType.zoneCode === zone.zoneCode)
      .map((ticketType) => ticketType.price),
  }))
}
