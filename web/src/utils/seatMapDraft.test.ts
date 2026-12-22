import { describe, expect, it } from 'vitest'
import {
  addBatch,
  countSeats,
  expandSeats,
  formatBatchPreview,
  validateDraft,
  type SeatBatch,
  type SeatRow,
} from './seatMapDraft'

const batch = (zoneCode: string, start: number, end: number): SeatBatch => ({ zoneCode, start, end })
const row = (zoneCode: string, seatNumber: string): SeatRow => ({ zoneCode, seatNumber })

describe('formatBatchPreview', () => {
  it('[AWU-SEATMAP-BATCH-001] formatBatchPreview_WhenInputIsComplete_ReturnsRangeAndCount', () => {
    expect(formatBatchPreview({ zoneCode: ' A ', start: 1, end: 100 })).toBe('將產生 A1~A100，共 100 席')
  })

  it.each([
    { zoneCode: ' ', start: 1, end: 100 },
    { zoneCode: 'A', start: undefined, end: 100 },
    { zoneCode: 'A', start: 1, end: undefined },
    { zoneCode: 'A', start: 100, end: 1 },
    { zoneCode: 'A', start: 9007199254740992, end: 9007199254740992 },
  ])('formatBatchPreview_WhenInputIsIncomplete_ReturnsEmpty %o', (input) => {
    expect(formatBatchPreview(input)).toBe('')
  })
})

describe('addBatch', () => {
  it('addBatch_WhenValid_ReturnsTrimmedBatch', () => {
    expect(addBatch({ zoneCode: ' A ', start: 1, end: 100 }, [], [])).toEqual({ batch: batch('A', 1, 100), error: '' })
  })

  it.each([
    { id: '[AWU-SEATMAP-BATCH-002] 分區代碼空白', draft: { zoneCode: '  ', start: 1, end: 100 }, error: '請輸入分區代碼' },
    { id: '[AWU-SEATMAP-BATCH-002] 起始大於結束', draft: { zoneCode: 'A', start: 100, end: 1 }, error: '起始號碼不可大於結束號碼' },
    { id: '缺起始號碼', draft: { zoneCode: 'A', start: undefined, end: 1 }, error: '請輸入起始號碼與結束號碼' },
    { id: '起訖號碼非安全整數', draft: { zoneCode: 'A', start: 1, end: 9007199254740992 }, error: '請輸入起始號碼與結束號碼' },
    { id: '代碼 51 字元', draft: { zoneCode: 'A'.repeat(51), start: 1, end: 1 }, error: '分區代碼長度不可超過 50 字' },
  ])('addBatch_WhenInputIsInvalid_ReturnsReason $id', ({ draft, error }) => {
    expect(addBatch(draft, [], [])).toEqual({ batch: undefined, error })
  })

  it('addBatch_WhenZoneCodeHas50Characters_Accepts', () => {
    expect(addBatch({ zoneCode: 'A'.repeat(50), start: 1, end: 1 }, [], []).error).toBe('')
  })

  it.each([
    { id: '端點重疊', batches: [batch('A', 1, 100)], rows: [], draft: { zoneCode: 'A', start: 100, end: 150 } },
    { id: '另一端端點重疊', batches: [batch('A', 100, 150)], rows: [], draft: { zoneCode: 'A', start: 1, end: 100 } },
    { id: '涵蓋手動座位', batches: [], rows: [row('A', '5')], draft: { zoneCode: 'A', start: 1, end: 10 } },
  ])('[AWU-SEATMAP-BATCH-003] addBatch_WhenOverlapsAddedSeats_ReturnsReason $id', ({ batches, rows, draft }) => {
    expect(addBatch(draft, batches, rows)).toEqual({ batch: undefined, error: '與已加入的座位範圍重複' })
  })

  it('[AWU-SEATMAP-BATCH-003] addBatch_WhenOtherZoneHasSameRange_Accepts', () => {
    expect(addBatch({ zoneCode: 'B', start: 100, end: 150 }, [batch('A', 1, 100)], []).error).toBe('')
  })

  it('[AWU-SEATMAP-BATCH-004] addBatch_WhenTotalExceeds50000_RejectsButAcceptsExactLimit', () => {
    const added = [batch('A', 1, 49_999)]

    expect(addBatch({ zoneCode: 'B', start: 1, end: 2 }, added, []).error).toBe('座位總數超過上限 50,000 席')
    expect(addBatch({ zoneCode: 'B', start: 1, end: 1 }, added, []).error).toBe('')
  })

  it('[AWU-SEATMAP-BATCH-004] addBatch_WhenManualSeatsFillTheLimit_Rejects', () => {
    const result = addBatch({ zoneCode: 'B', start: 1, end: 1 }, [batch('A', 1, 49_999)], [row('C', '1')])

    expect(result.error).toBe('座位總數超過上限 50,000 席')
  })
})

describe('validateDraft', () => {
  const validate = (zoneCode: string, batches: SeatBatch[], rows: SeatRow[]) => validateDraft(zoneCode, batches, rows)

  it('[AWU-SEATMAP-SUMMARY-001] countSeats_IncludesBatchesAndCompleteManualRows', () => {
    const rows = [row('C', '1'), row('', '')]

    expect(countSeats([batch('A', 1, 100), batch('B', 1, 50)], rows)).toBe(151)
    expect(countSeats([batch('B', 1, 50)], rows)).toBe(51)
  })

  it('[AWU-SEATMAP-SUMMARY-002] validateDraft_WhenBatchZoneCodeNotAdded_AsksToAddOrClear', () => {
    expect(validate('A', [batch('B', 1, 1)], []).error).toBe('批次產生的分區尚未加入，請先點「加入」或清除分區代碼')
  })

  it.each([row('A', ''), row('', '1'), row('A', '  ')])(
    '[AWU-SEATMAP-SUMMARY-003] validateDraft_WhenManualRowIsHalfFilled_MarksRow %o',
    (incomplete) => {
      expect(validate('', [batch('B', 1, 1)], [row('', ''), incomplete])).toEqual({
        error: '手動新增的座位未填完整',
        incompleteRowIndexes: [1],
      })
    },
  )

  it('[AWU-SEATMAP-SUMMARY-003] validateDraft_WhenBlankRows_Ignores', () => {
    expect(validate('', [batch('B', 1, 1)], [row('', ''), row(' ', ' ')])).toEqual({ error: '', incompleteRowIndexes: [] })
  })

  it.each([
    { id: '手動與批次重複', batches: [batch('A', 1, 100)], rows: [row('A', '5')] },
    { id: '手動彼此重複', batches: [], rows: [row('A', 'VIP'), row('A', 'VIP')] },
  ])('[AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatIsDuplicated_ReturnsReason $id', ({ batches, rows }) => {
    expect(validate('', batches, rows).error).toBe('座位重複：A 區 ' + rows[0]!.seatNumber + ' 號')
  })

  it.each(['05', '101', '0', '5.0', ' 5'])(
    '[AWU-SEATMAP-SUMMARY-004] validateDraft_WhenSeatNumberTextDiffers_Allows "%s"',
    (seatNumber) => {
      expect(validate('', [batch('A', 1, 100)], [row('A', seatNumber)]).error).toBe('')
    },
  )

  it('[AWU-SEATMAP-SUMMARY-005] validateDraft_WhenNoSeats_RequiresAtLeastOne', () => {
    expect(validate('', [], [row('', '')]).error).toBe('請至少加入一個座位')
  })

  it.each([row('A'.repeat(51), '1'), row('A', '1'.repeat(51))])(
    'validateDraft_WhenCodeExceeds50Characters_ReturnsReason %o',
    (tooLong) => {
      expect(validate('', [], [tooLong]).error).toBe('分區代碼與座位號碼長度不可超過 50 字')
    },
  )

  it('validateDraft_WhenManualSeatPushesTotalOverLimit_ReturnsReason', () => {
    expect(validate('', [batch('A', 1, 50_000)], [row('B', '1')]).error).toBe('座位總數超過上限 50,000 席')
  })
})

describe('expandSeats', () => {
  it('expandSeats_ProducesExactlyTheCountedSeats', () => {
    const batches = [batch('A', 2, 4)]
    const rows = [row('C', '05'), row('', '')]

    const seats = expandSeats(batches, rows)

    expect(seats).toEqual([row('C', '05'), row('A', '2'), row('A', '3'), row('A', '4')])
    expect(seats).toHaveLength(countSeats(batches, rows))
  })
})
