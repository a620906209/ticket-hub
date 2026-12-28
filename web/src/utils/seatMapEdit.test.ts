import { describe, expect, it } from 'vitest'
import {
  addSeatBatch,
  applyRowLabels,
  createDraft,
  findSeatKeysInRange,
  getSaveError,
  isSeatModified,
  listZones,
  planRowAssignment,
  previewSeatBatch,
  removeSeats,
  renameZone,
  summarizeChanges,
  toChangedRows,
  toReplaceSeats,
  updateSeat,
  type RowPlanInput,
  type SeatMapDraft,
} from './seatMapEdit'
import type { AdminSeat } from '../types/apiResponses'

const seat = (zoneCode: string, seatNumber: string, rowLabel: string | null = null, isRowLocked = false): AdminSeat => ({
  id: `${zoneCode}-${seatNumber}`,
  zoneCode,
  seatNumber,
  rowLabel,
  isRowLocked,
})

const range = (zoneCode: string, from: number, to: number, rowLabel: string | null = null, isRowLocked = false): AdminSeat[] =>
  Array.from({ length: to - from + 1 }, (_, index) => seat(zoneCode, String(from + index), rowLabel, isRowLocked))

const fixed = (zoneCode: string, start: number, end: number, rowLabel: string): RowPlanInput => ({ zoneCode, start, end, mode: 'fixed', rowLabel })
const perRow = (zoneCode: string, start: number, end: number, seatsPerRow: number, firstRow: number): RowPlanInput => ({
  zoneCode,
  start,
  end,
  mode: 'perRow',
  rowLabel: '',
  seatsPerRow,
  firstRow,
})

const rowOf = (draft: SeatMapDraft, key: string) => draft.seats.find((item) => item.key === key)!.rowLabel
const label = (item: { zoneCode: string; seatNumber: string }) => `${item.zoneCode}-${item.seatNumber}`

function apply(draft: SeatMapDraft, input: RowPlanInput): SeatMapDraft {
  return applyRowLabels(draft, planRowAssignment(draft, input).labels)
}

describe('設定排', () => {
  it('[AWU-SEATMAP-EDIT-003] 依每排座位數由起始排號編排，變更數為套用席數', () => {
    const draft = apply(createDraft(range('A', 1, 45)), perRow('A', 1, 45, 20, 3))

    expect(['A-1', 'A-20', 'A-21', 'A-40', 'A-41', 'A-45'].map((key) => rowOf(draft, key))).toEqual(['3', '3', '4', '4', '5', '5'])
    expect(summarizeChanges(draft)).toEqual({ added: 0, modified: 45, removed: 0, total: 45 })
  })

  it('[AWU-SEATMAP-EDIT-003] 依號碼由小到大編排，不受載入順序影響', () => {
    const draft = apply(createDraft([seat('A', '3'), seat('A', '1'), seat('A', '2')]), perRow('A', 1, 3, 2, 1))

    expect(['A-1', 'A-2', 'A-3'].map((key) => rowOf(draft, key))).toEqual(['1', '1', '2'])
  })

  it('[AWU-SEATMAP-EDIT-004] 略過鎖住的座位，並回報設定、略過與改掉既有排的席數', () => {
    const loaded = createDraft([...range('A', 1, 2, '1', true), ...range('A', 3, 4, '5'), seat('A', '5', '2'), ...range('A', 6, 10)])

    const plan = planRowAssignment(loaded, fixed('A', 1, 10, ' 2 '))
    const draft = applyRowLabels(loaded, plan.labels)

    expect([plan.labels.size, plan.skippedCount, plan.changedCount, plan.error]).toEqual([8, 2, 2, ''])
    expect(draft.seats.map((item) => item.rowLabel)).toEqual(['1', '1', '2', '2', '2', '2', '2', '2', '2', '2'])
    expect(summarizeChanges(draft).total).toBe(7)
  })

  it('[AWU-SEATMAP-EDIT-004] 改掉的席數以頁面上目前的排判斷，含本次剛填而尚未儲存的排', () => {
    const filled = apply(createDraft(range('A', 1, 2)), fixed('A', 1, 2, '2'))

    expect(planRowAssignment(filled, fixed('A', 1, 2, '2')).changedCount).toBe(0)
    expect(planRowAssignment(filled, fixed('A', 1, 2, '3')).changedCount).toBe(2)
  })

  it('[AWU-SEATMAP-EDIT-005] 只套用於座號為正規整數的座位', () => {
    const loaded = createDraft([seat('A', '1'), seat('A', '2'), seat('A', '05'), seat('A', 'A5'), seat('A', '1.5'), seat('B', '3')])

    const draft = apply(loaded, fixed('A', 1, 10, '1'))

    expect(['A-1', 'A-2', 'A-05', 'A-A5', 'A-1.5', 'B-3'].map((key) => rowOf(draft, key))).toEqual(['1', '1', '', '', '', ''])
  })

  it('[AWU-SEATMAP-EDIT-022] 分組時計入使用中被略過的座位', () => {
    const loaded = createDraft([...range('A', 1, 2, '1', true), ...range('A', 3, 10)])

    const draft = apply(loaded, perRow('A', 1, 10, 5, 1))

    expect(draft.seats.map((item) => item.rowLabel)).toEqual(['1', '1', '1', '1', '1', '2', '2', '2', '2', '2'])
    expect(toChangedRows(draft).map((row) => row.seatId)).toEqual(['A-3', 'A-4', 'A-5', 'A-6', 'A-7', 'A-8', 'A-9', 'A-10'])
  })

  it('設定排的對象包含本次批次新增、尚未儲存的座位', () => {
    const added = addSeatBatch(createDraft(range('A', 1, 2)), { zoneCode: 'A', start: 3, end: 4 }).draft

    const draft = apply(added, fixed('A', 1, 4, '7'))

    expect(draft.seats.map((item) => item.rowLabel)).toEqual(['7', '7', '7', '7'])
  })

  it.each([
    { seatsPerRow: 0, rows: ['1', '2', '3', '4', '5', '6'] },
    { seatsPerRow: 2.5, rows: ['1', '1', '1', '2', '2', '2'] },
  ])('[AWU-SEATMAP-EDIT-022] 每排座位數 $seatsPerRow 依批次產生的規則修正', ({ seatsPerRow, rows }) => {
    const draft = apply(createDraft(range('A', 1, 6)), perRow('A', 1, 6, seatsPerRow, 1))

    expect(draft.seats.map((item) => item.rowLabel)).toEqual(rows)
  })

  it.each([
    { input: fixed('', 1, 2, '1'), error: '請選擇分區' },
    { input: { ...fixed('A', 1, 2, '1'), start: undefined }, error: '請輸入起始號碼與結束號碼' },
    { input: fixed('A', 2, 1, '1'), error: '起始號碼不可大於結束號碼' },
    { input: fixed('A', 1, 2, '  '), error: '請輸入排名稱' },
    { input: fixed('A', 1, 2, '12345678901'), error: '排的長度不可超過 10 字' },
    { input: { ...perRow('A', 1, 2, 1, 1), firstRow: null }, error: '請輸入每排座位數與起始排號' },
    { input: fixed('A', 50, 60, '1'), error: '範圍內沒有可設定的座位' },
    { input: fixed('A', 0, 2, '1'), error: '起始號碼與結束號碼須為正整數' },
    { input: fixed('A', 1, 1.5, '1'), error: '起始號碼與結束號碼須為正整數' },
    { input: { ...perRow('A', 1, 2, 1, 1), seatsPerRow: null }, error: '請輸入每排座位數與起始排號' },
    { input: perRow('A', 1, 2, 1, 0), error: '起始排號須為正整數' },
    { input: { ...fixed('A', 1, 2, '1'), end: undefined }, error: '請輸入起始號碼與結束號碼' },
    { input: { ...perRow('A', 1, 2, 1, 1), firstRow: undefined }, error: '請輸入每排座位數與起始排號' },
  ])('[AWU-SEATMAP-EDIT-020] 輸入不完整時不套用並回報原因：$error', ({ input, error }) => {
    const plan = planRowAssignment(createDraft(range('A', 1, 2)), input)

    expect([plan.error, plan.labels.size]).toEqual([error, 0])
  })
})

describe('分區、刪除、新增與單席修改', () => {
  it('[AWU-SEATMAP-EDIT-006] 改名、刪除範圍、批次新增後的席數與整張內容', () => {
    let draft = renameZone(createDraft(range('A', 1, 10)), 'A', ' B ').draft
    draft = removeSeats(draft, findSeatKeysInRange(draft, 'B', 9, 10))
    draft = addSeatBatch(draft, { zoneCode: 'C', start: 1, end: 5 }).draft

    expect(summarizeChanges(draft)).toEqual({ added: 5, modified: 8, removed: 2, total: 15 })
    expect(toReplaceSeats(draft).map(label)).toEqual([
      'B-1', 'B-2', 'B-3', 'B-4', 'B-5', 'B-6', 'B-7', 'B-8', 'C-1', 'C-2', 'C-3', 'C-4', 'C-5',
    ])
    expect(toReplaceSeats(draft).every((item) => !('rowLabel' in item))).toBe(true)
    expect(listZones(draft)).toEqual(['B', 'C'])
  })

  it.each([
    { from: '', to: 'B', error: '請選擇分區' },
    { from: 'A', to: '  ', error: '請輸入新的分區代碼' },
  ])('改名輸入不完整時不套用：$error', ({ from, to, error }) => {
    const loaded = createDraft(range('A', 1, 2))

    const result = renameZone(loaded, from, to)

    expect([result.error, result.draft]).toEqual([error, loaded])
  })

  it('[AWU-SEATMAP-EDIT-016] 改分區、座號、排與刪除各一席', () => {
    let draft = createDraft(range('A', 1, 4))
    draft = updateSeat(draft, 'A-1', { zoneCode: 'B' })
    draft = updateSeat(draft, 'A-2', { seatNumber: '20' })
    draft = updateSeat(draft, 'A-3', { rowLabel: ' 1 ' })
    draft = removeSeats(draft, new Set(['A-4']))

    expect(summarizeChanges(draft)).toEqual({ added: 0, modified: 3, removed: 1, total: 4 })
    expect(toReplaceSeats(draft)).toEqual([
      { zoneCode: 'B', seatNumber: '1' },
      { zoneCode: 'A', seatNumber: '20' },
      { zoneCode: 'A', seatNumber: '3', rowLabel: '1' },
    ])
  })

  it('[AWU-SEATMAP-EDIT-017][AWU-SEATMAP-EDIT-018] 改回原值後不算修改', () => {
    const loaded = createDraft([seat('A', '1', '1'), seat('A', '2')])
    const changed = updateSeat(updateSeat(loaded, 'A-1', { rowLabel: '2' }), 'A-2', { zoneCode: 'B' })

    expect(changed.seats.map(isSeatModified)).toEqual([true, true])
    const reverted = updateSeat(updateSeat(changed, 'A-1', { rowLabel: '1' }), 'A-2', { zoneCode: 'A', rowLabel: '  ' })
    expect(reverted.seats.map(isSeatModified)).toEqual([false, false])
    expect(summarizeChanges(reverted).total).toBe(0)
  })

  it('伺服器回傳的排前後有空白時，未修改不算變更', () => {
    const loaded = createDraft([seat('A', '1', ' 1 ')])

    expect(summarizeChanges(loaded).total).toBe(0)
  })

  it('刪除後又新增同一座位，算刪除一席與新增一席', () => {
    let draft = removeSeats(createDraft(range('A', 1, 1)), new Set(['A-1']))
    draft = addSeatBatch(draft, { zoneCode: 'A', start: 1, end: 1 }).draft

    expect(summarizeChanges(draft)).toEqual({ added: 1, modified: 0, removed: 1, total: 2 })
  })

  it('[AWU-SEATMAP-EDIT-019] 批次新增接續該分區目前最大的整數排號，「VIP」不計', () => {
    let draft = createDraft([...range('A', 1, 20, '1'), ...range('A', 21, 40, '2'), seat('A', 'VIP1', 'VIP'), seat('B', '1', 'VIP')])
    const previews: string[] = []

    for (const [zoneCode, start, end] of [['A', 41, 60], ['A', 61, 80], ['B', 2, 21]] as const) {
      const input = { zoneCode, start, end, seatsPerRow: 20 }
      previews.push(previewSeatBatch(draft, input))
      draft = addSeatBatch(draft, input).draft
    }

    expect(previews).toEqual([
      '將產生 A41~A60，共 20 席，第 3 排',
      '將產生 A61~A80，共 20 席，第 4 排',
      '將產生 B2~B21，共 20 席，第 1 排',
    ])
    expect(['A-41', 'A-61', 'B-2', 'B-21'].map((key) => draft.seats.find((item) => label(item) === key)!.rowLabel)).toEqual(['3', '4', '1', '1'])
    expect(new Set(draft.seats.map((item) => item.key)).size).toBe(102)
  })

  it('[AWU-SEATMAP-EDIT-019] 排號計入單席修改、不計已刪除的座位，加入後不再改變', () => {
    let draft = createDraft([seat('A', '1', '9'), seat('A', '2'), seat('A', '3', '05')])
    draft = updateSeat(draft, 'A-2', { rowLabel: ' 4 ' })
    draft = removeSeats(draft, new Set(['A-1']))
    draft = addSeatBatch(draft, { zoneCode: ' A ', start: 10, end: 12, seatsPerRow: 2 }).draft

    draft = updateSeat(draft, 'A-2', { rowLabel: '30' })

    expect(draft.seats.slice(2).map((item) => item.rowLabel)).toEqual(['5', '5', '6'])
  })

  it('批次新增未填每排座位數時不帶排', () => {
    const draft = createDraft(range('A', 1, 2, '1'))
    const input = { zoneCode: 'A', start: 3, end: 4, seatsPerRow: null }

    expect(previewSeatBatch(draft, input)).toBe('將產生 A3~A4，共 2 席')
    expect(addSeatBatch(draft, input).draft.seats.slice(2).map((item) => item.rowLabel)).toEqual(['', ''])
  })

  it.each([
    { draft: { zoneCode: ' ', start: 1, end: 1 }, error: '請輸入分區代碼' },
    { draft: { zoneCode: 'A', start: 2, end: 3 }, error: '與已加入的座位範圍重複' },
    { draft: { zoneCode: 'B', start: 1, end: 49_999 }, error: '座位總數超過上限 50,000 席' },
  ])('批次新增與現有座位比對重複與總數：$error', ({ draft, error }) => {
    const loaded = createDraft(range('A', 1, 2))

    const result = addSeatBatch(loaded, draft)

    expect([result.error, result.draft]).toEqual([error, loaded])
  })
})

describe('數字欄位清空', () => {
  // el-input-number 清空時給的是 null，不是 undefined
  const empty = null as unknown as undefined

  it('[AWU-SEATMAP-EDIT-020] 起訖號碼清空時回報請輸入，不套用', () => {
    const plan = planRowAssignment(createDraft(range('A', 1, 2)), { ...fixed('A', 1, 2, '1'), start: empty })

    expect([plan.error, plan.labels.size]).toEqual(['請輸入起始號碼與結束號碼', 0])
  })

  it('刪除範圍的起訖號碼清空時不選到任何座位', () => {
    const draft = createDraft(range('A', 1, 2))

    expect(findSeatKeysInRange(draft, 'A', empty, 2).size).toBe(0)
    expect(findSeatKeysInRange(draft, 'A', 1, empty).size).toBe(0)
  })
})

describe('清除排', () => {
  it('[AWU-SEATMAP-EDIT-021] 空白的排不帶 rowLabel，其餘去除前後空白', () => {
    let draft = createDraft(range('A', 1, 2, '1'))
    draft = updateSeat(draft, 'A-1', { rowLabel: '   ' })
    draft = updateSeat(draft, 'A-2', { rowLabel: ' 2 ' })

    expect(summarizeChanges(draft)).toEqual({ added: 0, modified: 2, removed: 0, total: 2 })
    expect(getSaveError(draft, false)).toBe('')
    expect(toReplaceSeats(draft)).toEqual([
      { zoneCode: 'A', seatNumber: '1' },
      { zoneCode: 'A', seatNumber: '2', rowLabel: '2' },
    ])
  })
})

describe('儲存前檢查', () => {
  const two = () => createDraft(range('A', 1, 2))

  it.each([
    { name: '分區代碼空白', draft: () => updateSeat(two(), 'A-1', { zoneCode: ' ' }), error: '分區代碼與座位號碼不可空白' },
    { name: '座位編號空白', draft: () => updateSeat(two(), 'A-1', { seatNumber: '' }), error: '分區代碼與座位號碼不可空白' },
    { name: '分區代碼 51 字', draft: () => updateSeat(two(), 'A-1', { zoneCode: 'Z'.repeat(51) }), error: '分區代碼與座位號碼長度不可超過 50 字' },
    { name: '座位編號 51 字', draft: () => updateSeat(two(), 'A-1', { seatNumber: '9'.repeat(51) }), error: '分區代碼與座位號碼長度不可超過 50 字' },
    { name: '排 11 字', draft: () => updateSeat(two(), 'A-1', { rowLabel: 'R'.repeat(11) }), error: '排的長度不可超過 10 字' },
    { name: '沒有任何座位', draft: () => removeSeats(two(), new Set(['A-1', 'A-2'])), error: '請至少加入一個座位' },
    { name: '50,001 席', draft: () => createDraft(range('A', 1, 50_001)), error: '座位總數超過上限 50,000 席' },
    { name: '座位重複', draft: () => updateSeat(two(), 'A-1', { seatNumber: '2' }), error: '座位重複：A 區 2 號' },
  ])('[AWU-SEATMAP-EDIT-015] $name', ({ draft, error }) => {
    expect(getSaveError(draft(), false)).toBe(error)
  })

  it('[AWU-SEATMAP-EDIT-007] 改名造成重複', () => {
    const draft = renameZone(createDraft([seat('A', '1'), seat('B', '1')]), 'A', 'B').draft

    expect(getSaveError(draft, false)).toBe('座位重複：B 區 1 號')
  })

  it('50,000 席且沒有問題時可儲存', () => {
    expect(getSaveError(createDraft(range('A', 1, 50_000)), false)).toBe('')
  })

  it('[AWU-SEATMAP-EDIT-015] 使用中時只檢查補上的排長度', () => {
    expect(getSaveError(updateSeat(two(), 'A-1', { rowLabel: 'R'.repeat(11) }), true)).toBe('排的長度不可超過 10 字')
    expect(getSaveError(updateSeat(two(), 'A-1', { rowLabel: '1' }), true)).toBe('')
  })

  it('[AWU-SEATMAP-EDIT-023] 使用中時不能清除既有的排', () => {
    const cleared = updateSeat(createDraft([seat('A', '1', '1')]), 'A-1', { rowLabel: '  ' })

    expect(getSaveError(cleared, true)).toBe('使用中的座位圖不能清除排')
    expect(getSaveError(updateSeat(cleared, 'A-1', { rowLabel: '3' }), true)).toBe('')
  })

  it('[AWU-SEATMAP-EDIT-008] 使用中時的差異清單只含排有變更的座位', () => {
    let draft = createDraft([seat('A', '1', '1'), seat('A', '2'), seat('A', '3'), seat('A', '4', '4')])
    draft = updateSeat(draft, 'A-2', { rowLabel: ' 2 ' })
    draft = updateSeat(draft, 'A-3', { rowLabel: '  ' })
    draft = updateSeat(draft, 'A-4', { rowLabel: '5' })

    expect(toChangedRows(draft)).toEqual([
      { seatId: 'A-2', rowLabel: '2' },
      { seatId: 'A-4', rowLabel: '5' },
    ])
  })
})
