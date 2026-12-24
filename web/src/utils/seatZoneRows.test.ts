import { describe, expect, it } from 'vitest'
import type { EventSeat } from '../types/apiResponses'
import { groupSeatsByZone } from './seatZoneRows'

function seat(zoneCode: string, rowLabel: string | null, seatNumber: string, status = 'Available'): EventSeat {
  return { eventSeatId: `${zoneCode}-${rowLabel}-${seatNumber}`, zoneCode, seatNumber, status, rowLabel }
}

function rowsOf(seats: EventSeat[]) {
  return groupSeatsByZone(seats).map((zone) => ({
    zoneCode: zone.zoneCode,
    rows: zone.rows.map((row) => [row.rowLabel, row.seats.map((s) => s.seatNumber)]),
  }))
}

describe('groupSeatsByZone', () => {
  // 刻意用 2／10 分辨數字自然排序與字串排序。
  it('[BW-ROW-001] groupSeatsByZone_WhenSeatsUnordered_SortsZonesRowsAndNumbersNaturally', () => {
    const seats = [seat('B', '1', '1'), seat('A', '10', '200'), seat('A', '2', '21'), seat('A', '1', '10'), seat('A', '1', '2')]

    expect(rowsOf(seats)).toEqual([
      { zoneCode: 'A', rows: [['1', ['2', '10']], ['2', ['21']], ['10', ['200']]] },
      { zoneCode: 'B', rows: [['1', ['1']]] },
    ])
  })

  it('[BW-ROW-002] groupSeatsByZone_WhenSomeSeatsHaveNoRow_PutsThemInLastRowWithoutLabel', () => {
    const seats = [seat('A', null, '2'), seat('A', '1', '1'), seat('B', null, '10'), seat('B', null, '9')]

    expect(rowsOf(seats)).toEqual([
      { zoneCode: 'A', rows: [['1', ['1']], [null, ['2']]] },
      { zoneCode: 'B', rows: [[null, ['9', '10']]] },
    ])
  })

  // 方向鍵與自動選位捲動都依這份順序，必須與畫面一致：先排後號，不是只看號碼。
  it('[BW-ROW-004] groupSeatsByZone_WhenRowsHaveOverlappingNumbers_ListsSeatsInDisplayOrder', () => {
    const [zone] = groupSeatsByZone([seat('A', '2', '3'), seat('A', '2', '1'), seat('A', '1', '5')])

    expect(zone?.seats.map((s) => `${s.rowLabel}-${s.seatNumber}`)).toEqual(['1-5', '2-1', '2-3'])
  })

  it('[BW-ZONE-001] groupSeatsByZone_WithMixedStatuses_CountsOnlyAvailableSeats', () => {
    const [zone] = groupSeatsByZone([seat('A', '1', '1'), seat('A', '1', '2', 'Sold'), seat('A', '1', '3', 'Held'), seat('A', null, '4')])

    expect(zone?.availableCount).toBe(2)
  })
})
