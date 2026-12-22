import type { EventSeat, TicketType } from '../types/apiResponses'
import type { SelectedSeat } from '../types/ui'

// 結帳列與失效訊息都只列前幾個座位，太多時改顯示總數，避免高到擋住座位。
export const SEAT_PREVIEW_LIMIT = 6

export interface OrderSelections {
  seats: SelectedSeat[]
  countQuantities: Record<string, number>
}

export interface LatestAvailability {
  seats: EventSeat[]
  ticketTypes: TicketType[]
}

export interface ReducedCount {
  ticketTypeId: string
  keptQuantity: number
}

export interface InvalidSelections {
  seats: SelectedSeat[]
  counts: ReducedCount[]
  hasKeptSelections: boolean
}

// 以最新資料找出已選內容中失效的部分；座位與票種不存在時視為失效。
export function findInvalidSelections(selections: OrderSelections, latest: LatestAvailability): InvalidSelections {
  const availableSeatIds = new Set(
    latest.seats.filter((seat) => seat.status === 'Available').map((seat) => seat.eventSeatId),
  )
  const stockByTicketTypeId = new Map(latest.ticketTypes.map((ticketType) => [ticketType.id, ticketType.availableQuantity ?? 0]))

  const seats = selections.seats.filter((seat) => !availableSeatIds.has(seat.eventSeatId))
  const checkedCounts = Object.entries(selections.countQuantities).map(([ticketTypeId, quantity]) => ({
    ticketTypeId,
    quantity,
    keptQuantity: Math.min(quantity, stockByTicketTypeId.get(ticketTypeId) ?? 0),
  }))

  return {
    seats,
    counts: checkedCounts
      .filter(({ quantity, keptQuantity }) => keptQuantity < quantity)
      .map(({ ticketTypeId, keptQuantity }) => ({ ticketTypeId, keptQuantity })),
    hasKeptSelections:
      seats.length < selections.seats.length || checkedCounts.some(({ keptQuantity }) => keptQuantity > 0),
  }
}

function formatInvalidSeats(seats: SelectedSeat[]): string {
  const preview = seats
    .slice(0, SEAT_PREVIEW_LIMIT)
    .map((seat) => `${seat.zoneCode} 區 ${seat.seatNumber} 號`)
    .join('、')
  return seats.length > SEAT_PREVIEW_LIMIT ? `${preview}等 ${seats.length} 個座位` : preview
}

// ticketTypeNames 須取自重新查詢前的資料：查詢後該票種可能已不存在。沒有失效項目時回傳空字串。
export function buildInvalidSelectionMessage(invalid: InvalidSelections, ticketTypeNames: Map<string, string>): string {
  const parts = invalid.counts.map(({ ticketTypeId, keptQuantity }) => {
    const name = `「${ticketTypeNames.get(ticketTypeId) ?? '計數票種'}」`
    return keptQuantity > 0 ? `${name}數量已降為 ${keptQuantity} 張` : `${name}已售完，已從選擇中移除`
  })
  if (invalid.seats.length > 0) {
    parts.unshift(`${formatInvalidSeats(invalid.seats)}已無法購買，已從選擇中移除`)
  }
  if (parts.length === 0) return ''
  return `${parts.join('；')}，${invalid.hasKeptSelections ? '其餘選擇已保留' : '請重新選擇'}`
}
