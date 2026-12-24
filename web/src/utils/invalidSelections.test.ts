import { describe, expect, it } from 'vitest'
import { buildInvalidSelectionMessage, findInvalidSelections } from './invalidSelections'
import type { EventSeat, TicketType } from '../types/apiResponses'
import type { SelectedSeat } from '../types/ui'

function selectedSeat(seatNumber: string): SelectedSeat {
  return { eventSeatId: `seat-${seatNumber}`, zoneCode: 'A', seatNumber, ticketTypeId: 'tt-a', price: 1000 }
}

function latestSeat(seatNumber: string, status = 'Available'): EventSeat {
  return { eventSeatId: `seat-${seatNumber}`, zoneCode: 'A', seatNumber, status, rowLabel: null }
}

function countTicketType(availableQuantity: number | null): TicketType {
  return { id: 'tt-count', zoneCode: '站立區', price: 500, requiresSeat: false, availableQuantity }
}

const TICKET_TYPE_NAMES = new Map([['tt-count', '站立區']])

// 誤留失效座位，買家每次重試都會再失敗；誤刪有效座位，買家會失去原本可以買到的座位。
describe('findInvalidSelections', () => {
  it.each([
    { reason: 'Held', latest: [latestSeat('12', 'Held'), latestSeat('13')] },
    { reason: 'Sold', latest: [latestSeat('12', 'Sold'), latestSeat('13')] },
    { reason: '不存在', latest: [latestSeat('13')] },
  ])('findInvalidSelections_WhenOneSeatUnavailable_ReturnsOnlyThatSeat（$reason）', ({ latest }) => {
    const selections = { seats: [selectedSeat('12'), selectedSeat('13')], countQuantities: {} }

    const invalid = findInvalidSelections(selections, { seats: latest, ticketTypes: [] })

    expect(invalid).toEqual({ seats: [selectedSeat('12')], counts: [], hasKeptSelections: true })
  })

  it('findInvalidSelections_WhenMultipleSeatsTaken_ReturnsAllInSelectionOrder', () => {
    const selections = { seats: [selectedSeat('3'), selectedSeat('1'), selectedSeat('2')], countQuantities: {} }

    const invalid = findInvalidSelections(selections, {
      seats: [latestSeat('1'), latestSeat('2', 'Held'), latestSeat('3', 'Sold')],
      ticketTypes: [],
    })

    expect(invalid.seats.map((seat) => seat.seatNumber)).toEqual(['3', '2'])
  })

  it.each([
    { reason: 'StockIsZero', ticketTypes: [countTicketType(0)], keptQuantity: 0 },
    { reason: 'StockIsNull', ticketTypes: [countTicketType(null)], keptQuantity: 0 },
    { reason: 'TicketTypeIsMissing', ticketTypes: [], keptQuantity: 0 },
    { reason: 'StockIsBelowQuantity', ticketTypes: [countTicketType(1)], keptQuantity: 1 },
  ])('findInvalidSelections_WhenCountExceedsStock_ReducesCount（$reason）', ({ ticketTypes, keptQuantity }) => {
    const invalid = findInvalidSelections({ seats: [], countQuantities: { 'tt-count': 3 } }, { seats: [], ticketTypes })

    expect(invalid).toEqual({
      seats: [],
      counts: [{ ticketTypeId: 'tt-count', keptQuantity }],
      hasKeptSelections: keptQuantity > 0,
    })
  })

  it('findInvalidSelections_WhenQuantityEqualsStockAndSeatAvailable_ReturnsNothing', () => {
    const invalid = findInvalidSelections(
      { seats: [selectedSeat('12')], countQuantities: { 'tt-count': 2 } },
      { seats: [latestSeat('12')], ticketTypes: [countTicketType(2)] },
    )

    expect(invalid).toEqual({ seats: [], counts: [], hasKeptSelections: true })
  })

  // 數量 0 表示買家沒選該票種，不能因為它售完就告訴買家「已從選擇中移除」。
  it('findInvalidSelections_WhenSoldOutTypeWasNotSelected_IgnoresIt', () => {
    const invalid = findInvalidSelections(
      { seats: [selectedSeat('12')], countQuantities: { 'tt-count': 0 } },
      { seats: [latestSeat('12', 'Held')], ticketTypes: [countTicketType(0)] },
    )

    expect(invalid).toEqual({ seats: [selectedSeat('12')], counts: [], hasKeptSelections: false })
  })
})

describe('buildInvalidSelectionMessage', () => {
  function seatsUpTo(count: number): SelectedSeat[] {
    return Array.from({ length: count }, (_, index) => selectedSeat(String(index + 1)))
  }

  it('[BW-KEEP-MSG-001] buildInvalidSelectionMessage_WhenAllInvalid_AsksToReselect', () => {
    const message = buildInvalidSelectionMessage(
      { seats: [selectedSeat('12')], counts: [], hasKeptSelections: false },
      TICKET_TYPE_NAMES,
    )

    expect(message).toBe('A 區 12 號已無法購買，已從選擇中移除，請重新選擇')
  })

  it('[BW-KEEP-MSG-002] buildInvalidSelectionMessage_WhenSeatsAndCountInvalid_ListsBoth', () => {
    const message = buildInvalidSelectionMessage(
      {
        seats: [selectedSeat('12'), selectedSeat('13')],
        counts: [{ ticketTypeId: 'tt-count', keptQuantity: 0 }],
        hasKeptSelections: true,
      },
      TICKET_TYPE_NAMES,
    )

    expect(message).toBe(
      'A 區 12 號、A 區 13 號已無法購買，已從選擇中移除；「站立區」已售完，已從選擇中移除，其餘選擇已保留',
    )
  })

  it('buildInvalidSelectionMessage_WhenOnlyCountReduced_ShowsKeptQuantity', () => {
    const message = buildInvalidSelectionMessage(
      { seats: [], counts: [{ ticketTypeId: 'tt-count', keptQuantity: 1 }], hasKeptSelections: true },
      TICKET_TYPE_NAMES,
    )

    expect(message).toBe('「站立區」數量已降為 1 張，其餘選擇已保留')
  })

  it.each([
    { count: 6, expected: 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5 號、A 區 6 號已無法購買，已從選擇中移除，請重新選擇' },
    { count: 7, expected: 'A 區 1 號、A 區 2 號、A 區 3 號、A 區 4 號、A 區 5 號、A 區 6 號等 7 個座位已無法購買，已從選擇中移除，請重新選擇' },
  ])('[BW-KEEP-MSG-003] buildInvalidSelectionMessage_WhenManySeatsInvalid_ListsAtMostSix（$count 席）', ({ count, expected }) => {
    const message = buildInvalidSelectionMessage(
      { seats: seatsUpTo(count), counts: [], hasKeptSelections: false },
      TICKET_TYPE_NAMES,
    )

    expect(message).toBe(expected)
  })

  it('buildInvalidSelectionMessage_WhenNothingInvalid_ReturnsEmpty', () => {
    expect(buildInvalidSelectionMessage({ seats: [], counts: [], hasKeptSelections: true }, TICKET_TYPE_NAMES)).toBe('')
  })
})
