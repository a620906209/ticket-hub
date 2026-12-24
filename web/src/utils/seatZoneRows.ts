import type { EventSeat } from '../types/apiResponses'

export interface SeatRow {
  rowLabel: string | null
  seats: EventSeat[]
}

export interface SeatZone {
  zoneCode: string
  rows: SeatRow[]
  /** 依畫面順序（先排後號）攤平的座位。 */
  seats: EventSeat[]
  availableCount: number
}

// 數字自然排序，否則第 10 排、10 號會排在第 2 排、2 號前面。
const naturalOrder = new Intl.Collator(undefined, { numeric: true })

function groupBy<K>(seats: EventSeat[], getKey: (seat: EventSeat) => K): Map<K, EventSeat[]> {
  const groups = new Map<K, EventSeat[]>()
  for (const seat of seats) {
    const key = getKey(seat)
    const group = groups.get(key)
    if (group) {
      group.push(seat)
    } else {
      groups.set(key, [seat])
    }
  }
  return groups
}

function compareRowLabels(a: string | null, b: string | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null)
  return naturalOrder.compare(a, b)
}

function groupSeatsByRow(seats: EventSeat[]): SeatRow[] {
  return [...groupBy(seats, (seat) => seat.rowLabel ?? null)]
    .map(([rowLabel, rowSeats]) => ({
      rowLabel,
      seats: rowSeats.sort((a, b) => naturalOrder.compare(a.seatNumber, b.seatNumber)),
    }))
    .sort((a, b) => compareRowLabels(a.rowLabel, b.rowLabel))
}

/** 後端不保證座位順序（event-management spec），分區、排、座號的顯示順序由這裡決定；沒有排的座位放在該區最後。 */
export function groupSeatsByZone(seats: EventSeat[]): SeatZone[] {
  return [...groupBy(seats, (seat) => seat.zoneCode)]
    .map(([zoneCode, zoneSeats]) => {
      const rows = groupSeatsByRow(zoneSeats)
      return {
        zoneCode,
        rows,
        seats: rows.flatMap((row) => row.seats),
        availableCount: zoneSeats.filter((seat) => seat.status === 'Available').length,
      }
    })
    .sort((a, b) => a.zoneCode.localeCompare(b.zoneCode))
}
