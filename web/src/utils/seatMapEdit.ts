import {
  addBatch,
  expandSeats,
  formatNumberedPreview,
  getDraftError,
  isSeatInBatch,
  toBatch,
  type BatchDraft,
  type SeatBatch,
} from './seatMapDraft'
import type { SeatInput } from '../api/admin'
import type { SeatRowInput } from '../api/seatMaps'
import type { AdminSeat } from '../types/apiResponses'

export interface DraftSeat {
  key: string
  original: AdminSeat | null
  zoneCode: string
  seatNumber: string
  rowLabel: string
}

export interface SeatMapDraft {
  originalCount: number
  seats: DraftSeat[]
  nextAddedKey: number
}

export interface RowPlanInput {
  zoneCode: string
  start: number | undefined
  end: number | undefined
  mode: 'fixed' | 'perRow'
  rowLabel: string
  seatsPerRow?: number | null
  firstRow?: number | null
}

export interface RowPlan {
  labels: Map<string, string>
  skippedCount: number
  // 套用後頁面上既有的排會變成不同排的席數
  changedCount: number
  error: string
}

const textCollator = new Intl.Collator(undefined, { numeric: true })

export function createDraft(seats: readonly AdminSeat[]): SeatMapDraft {
  // 只在載入時排序一次：編輯中重新排序會讓使用者正在修改的那一列跳走
  const sorted = [...seats].sort(
    (left, right) => textCollator.compare(left.zoneCode, right.zoneCode) || textCollator.compare(left.seatNumber, right.seatNumber),
  )
  return {
    originalCount: seats.length,
    seats: sorted.map((seat) => ({
      key: seat.id,
      original: seat,
      zoneCode: seat.zoneCode,
      seatNumber: seat.seatNumber,
      rowLabel: seat.rowLabel ?? '',
    })),
    nextAddedKey: 1,
  }
}

export function listZones(draft: SeatMapDraft): string[] {
  return [...new Set(draft.seats.map((seat) => seat.zoneCode))].sort(textCollator.compare)
}

export function isSeatModified(seat: DraftSeat): boolean {
  const original = seat.original
  if (original === null) {
    return false
  }
  const originalRow = original.rowLabel ?? ''
  // 伺服器會修剪排的前後空白，只差空白不算變更
  const isRowChanged = seat.rowLabel !== originalRow && seat.rowLabel.trim() !== originalRow
  return isRowChanged || seat.zoneCode !== original.zoneCode || seat.seatNumber !== original.seatNumber
}

export function summarizeChanges(draft: SeatMapDraft): { added: number; modified: number; removed: number; total: number } {
  let added = 0
  let modified = 0
  for (const seat of draft.seats) {
    if (seat.original === null) {
      added += 1
    } else if (isSeatModified(seat)) {
      modified += 1
    }
  }
  const removed = draft.originalCount - (draft.seats.length - added)
  return { added, modified, removed, total: added + modified + removed }
}

export function updateSeat(draft: SeatMapDraft, key: string, patch: Partial<Pick<DraftSeat, 'zoneCode' | 'seatNumber' | 'rowLabel'>>): SeatMapDraft {
  return { ...draft, seats: draft.seats.map((seat) => (seat.key === key ? { ...seat, ...patch } : seat)) }
}

export function removeSeats(draft: SeatMapDraft, keys: ReadonlySet<string>): SeatMapDraft {
  return { ...draft, seats: draft.seats.filter((seat) => !keys.has(seat.key)) }
}

export function renameZone(draft: SeatMapDraft, from: string, to: string): { draft: SeatMapDraft; error: string } {
  const target = to.trim()
  if (!from) {
    return { draft, error: '請選擇分區' }
  }
  if (!target) {
    return { draft, error: '請輸入新的分區代碼' }
  }
  const seats = draft.seats.map((seat) => (seat.zoneCode === from ? { ...seat, zoneCode: target } : seat))
  return { draft: { ...draft, seats }, error: '' }
}

function findSeatsInRange(draft: SeatMapDraft, zoneCode: string, start: number, end: number): DraftSeat[] {
  const range = { zoneCode, start, end }
  return draft.seats.filter((seat) => isSeatInBatch(seat, range))
}

export function findSeatKeysInRange(draft: SeatMapDraft, zoneCode: string, start: number | undefined, end: number | undefined): Set<string> {
  if (start == null || end == null) {
    return new Set()
  }
  return new Set(findSeatsInRange(draft, zoneCode, start, end).map((seat) => seat.key))
}

const isPositiveInteger = (value: number): boolean => Number.isSafeInteger(value) && value > 0

function getRowPlanError(input: RowPlanInput): string {
  if (!input.zoneCode) {
    return '請選擇分區'
  }
  if (input.start == null || input.end == null) {
    return '請輸入起始號碼與結束號碼'
  }
  if (!isPositiveInteger(input.start) || !isPositiveInteger(input.end)) {
    return '起始號碼與結束號碼須為正整數'
  }
  if (input.start > input.end) {
    return '起始號碼不可大於結束號碼'
  }
  if (input.mode === 'perRow') {
    if (input.seatsPerRow == null || input.firstRow == null) {
      return '請輸入每排座位數與起始排號'
    }
    return isPositiveInteger(input.firstRow) ? '' : '起始排號須為正整數'
  }
  const rowLabel = input.rowLabel.trim()
  if (!rowLabel) {
    return '請輸入排名稱'
  }
  return rowLabel.length > 10 ? '排的長度不可超過 10 字' : ''
}

// 與批次產生的輸入規則一致：小於 1 視為 1，小數四捨五入
export const normalizeSeatsPerRow = (seatsPerRow: number): number => Math.max(1, Math.round(seatsPerRow))

export function planRowAssignment(draft: SeatMapDraft, input: RowPlanInput): RowPlan {
  const labels = new Map<string, string>()
  let skippedCount = 0
  let changedCount = 0
  const error = getRowPlanError(input)
  if (error) {
    return { labels, skippedCount, changedCount, error }
  }
  const matched = findSeatsInRange(draft, input.zoneCode, input.start!, input.end!).sort(
    (left, right) => Number(left.seatNumber) - Number(right.seatNumber),
  )
  const seatsPerRow = input.mode === 'perRow' ? normalizeSeatsPerRow(input.seatsPerRow!) : 0
  // 每排座位數依全部符合的座位計算，略過的座位仍占位置
  matched.forEach((seat, index) => {
    if (seat.original?.isRowLocked) {
      skippedCount += 1
      return
    }
    const rowLabel = input.mode === 'fixed' ? input.rowLabel.trim() : String(input.firstRow! + Math.floor(index / seatsPerRow))
    const currentRowLabel = seat.rowLabel.trim()
    if (currentRowLabel && currentRowLabel !== rowLabel) {
      changedCount += 1
    }
    labels.set(seat.key, rowLabel)
  })
  return { labels, skippedCount, changedCount, error: labels.size === 0 ? '範圍內沒有可設定的座位' : '' }
}

export function applyRowLabels(draft: SeatMapDraft, labels: ReadonlyMap<string, string>): SeatMapDraft {
  const seats = draft.seats.map((seat) => {
    const rowLabel = labels.get(seat.key)
    return rowLabel === undefined ? seat : { ...seat, rowLabel }
  })
  return { ...draft, seats }
}

function findLastRowNumber(draft: SeatMapDraft, zoneCode: string): number {
  return draft.seats.reduce((last, seat) => {
    if (seat.zoneCode !== zoneCode) {
      return last
    }
    const rowLabel = seat.rowLabel.trim()
    const rowNumber = Number(rowLabel)
    // 只計正規的正整數：「VIP」「05」不是可接續的排號
    return isPositiveInteger(rowNumber) && String(rowNumber) === rowLabel ? Math.max(last, rowNumber) : last
  }, 0)
}

// seatMapDraft 的排號推算只看本次批次，編輯既有座位圖時須改看草稿內的座位
function numberBatch(draft: SeatMapDraft, batch: SeatBatch, seatsPerRow: number | null | undefined): SeatBatch {
  if (seatsPerRow == null) {
    return batch
  }
  return { ...batch, seatsPerRow: normalizeSeatsPerRow(seatsPerRow), firstRow: findLastRowNumber(draft, batch.zoneCode) + 1 }
}

export function previewSeatBatch(draft: SeatMapDraft, batchDraft: BatchDraft): string {
  const batch = toBatch(batchDraft)
  if (!batch || !batch.zoneCode || batch.start > batch.end) {
    return ''
  }
  return formatNumberedPreview(numberBatch(draft, batch, batchDraft.seatsPerRow))
}

export function addSeatBatch(draft: SeatMapDraft, batchDraft: BatchDraft): { draft: SeatMapDraft; error: string } {
  // 重複與總數和草稿內的現有座位比對
  const { batch, error } = addBatch({ ...batchDraft, seatsPerRow: null }, [], draft.seats)
  if (!batch) {
    return { draft, error }
  }
  let nextAddedKey = draft.nextAddedKey
  const added = expandSeats([numberBatch(draft, batch, batchDraft.seatsPerRow)], []).map((seat) => ({
    key: `new-${nextAddedKey++}`,
    original: null,
    zoneCode: seat.zoneCode,
    seatNumber: seat.seatNumber,
    rowLabel: seat.rowLabel ?? '',
  }))
  return { draft: { ...draft, seats: draft.seats.concat(added), nextAddedKey }, error: '' }
}

export function getSaveError(draft: SeatMapDraft, isUsedByEvents: boolean): string {
  if (isUsedByEvents) {
    if (draft.seats.some((seat) => seat.original?.rowLabel != null && !seat.rowLabel.trim())) {
      return '使用中的座位圖不能清除排'
    }
    return toChangedRows(draft).some((row) => row.rowLabel.length > 10) ? '排的長度不可超過 10 字' : ''
  }
  if (draft.seats.some((seat) => !seat.zoneCode.trim() || !seat.seatNumber.trim())) {
    return '分區代碼與座位號碼不可空白'
  }
  return getDraftError('', [], draft.seats)
}

export function toReplaceSeats(draft: SeatMapDraft): SeatInput[] {
  return expandSeats([], draft.seats)
}

export function toChangedRows(draft: SeatMapDraft): SeatRowInput[] {
  return draft.seats.flatMap((seat) => {
    const rowLabel = seat.rowLabel.trim()
    return seat.original && rowLabel && isSeatModified(seat) ? [{ seatId: seat.original.id, rowLabel }] : []
  })
}

export function summarizeRowChanges(draft: SeatMapDraft): { filled: number; changed: number; movedIntoLocked: number } {
  // 一排以分區與排識別、區分大小寫
  const toRowKey = (zoneCode: string, rowLabel: string) => JSON.stringify([zoneCode, rowLabel])
  const lockedRows = new Set(
    draft.seats.flatMap(({ original }) => (original?.isRowLocked ? [toRowKey(original.zoneCode, original.rowLabel!)] : [])),
  )
  let filled = 0
  let changed = 0
  let movedIntoLocked = 0
  for (const seat of draft.seats) {
    const rowLabel = seat.rowLabel.trim()
    if (!seat.original || !rowLabel || !isSeatModified(seat)) continue
    if (seat.original.rowLabel === null) {
      filled += 1
    } else {
      changed += 1
    }
    if (lockedRows.has(toRowKey(seat.zoneCode, rowLabel))) {
      movedIntoLocked += 1
    }
  }
  return { filled, changed, movedIntoLocked }
}
