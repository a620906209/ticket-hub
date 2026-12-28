// 與後端 SeatMapLimits.MaxSeats、SeatRequestValidator 的長度上限一致；前端只為提早提示
const MAX_SEATS = 50_000
const MAX_CODE_LENGTH = 50
const MAX_ROW_LABEL_LENGTH = 10
const TOO_MANY_SEATS = '座位總數超過上限 50,000 席'

export interface SeatBatch {
  zoneCode: string
  start: number
  end: number
  // 兩者同時有值或同時沒有；排號在加入時決定，刪除其他批次不重新編號
  seatsPerRow?: number
  firstRow?: number
}

export interface SeatRow {
  zoneCode: string
  seatNumber: string
  rowLabel?: string
}

export interface BatchDraft {
  zoneCode: string
  start: number | undefined
  end: number | undefined
  seatsPerRow?: number | null
}

// 超出安全整數時席數計算失真，展開迴圈也不會結束
export function toBatch({ zoneCode, start, end }: BatchDraft): SeatBatch | undefined {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return undefined
  return { zoneCode: zoneCode.trim(), start: start!, end: end! }
}

const countBatch = (batch: SeatBatch): number => batch.end - batch.start + 1

const isBlank = (value: string): boolean => !value.trim()

const isBlankRow = (row: SeatRow): boolean => isBlank(row.zoneCode) && isBlank(row.seatNumber) && isBlank(row.rowLabel ?? '')

const isCompleteRow = (row: SeatRow): boolean => !isBlank(row.zoneCode) && !isBlank(row.seatNumber)

// 後端以字串比對座號，「05」與「5」是不同座位，只有正規的整數字串才可能與批次重複
export function isSeatInBatch(row: SeatRow, batch: SeatBatch): boolean {
  const seatNumber = Number(row.seatNumber)
  return (
    row.zoneCode === batch.zoneCode &&
    Number.isInteger(seatNumber) &&
    String(seatNumber) === row.seatNumber &&
    seatNumber >= batch.start &&
    seatNumber <= batch.end
  )
}

const rowNumberAt = (firstRow: number, seatsPerRow: number, offset: number): number => firstRow + Math.floor(offset / seatsPerRow)

const lastRowOf = ({ start, end, seatsPerRow, firstRow }: SeatBatch): number =>
  seatsPerRow && firstRow ? rowNumberAt(firstRow, seatsPerRow, end - start) : 0

function assignRows(batch: SeatBatch, seatsPerRow: number | null | undefined, batches: SeatBatch[]): SeatBatch {
  if (!seatsPerRow) return batch
  const lastRow = batches.filter(({ zoneCode }) => zoneCode === batch.zoneCode).reduce((max, added) => Math.max(max, lastRowOf(added)), 0)
  return { ...batch, seatsPerRow, firstRow: lastRow + 1 }
}

export function formatRowRange(batch: SeatBatch): string {
  if (!batch.firstRow) return ''
  const lastRow = lastRowOf(batch)
  return batch.firstRow === lastRow ? String(lastRow) : `${batch.firstRow}~${lastRow}`
}

export function formatNumberedPreview(batch: SeatBatch): string {
  const { zoneCode, start, end } = batch
  const rowRange = formatRowRange(batch)
  return `將產生 ${zoneCode}${start}~${zoneCode}${end}，共 ${countBatch(batch).toLocaleString('en-US')} 席${rowRange && `，第 ${rowRange} 排`}`
}

export function formatBatchPreview(draft: BatchDraft, batches: SeatBatch[] = []): string {
  const batch = toBatch(draft)
  if (!batch || !batch.zoneCode || batch.start > batch.end) return ''
  return formatNumberedPreview(assignRows(batch, draft.seatsPerRow, batches))
}

function getBatchError(batch: SeatBatch, batches: SeatBatch[], rows: SeatRow[]): string {
  if (batch.start > batch.end) return '起始號碼不可大於結束號碼'
  const isOverlapping =
    batches.some((added) => added.zoneCode === batch.zoneCode && batch.start <= added.end && added.start <= batch.end) ||
    rows.some((row) => isSeatInBatch(row, batch))
  if (isOverlapping) return '與已加入的座位範圍重複'
  return countSeats(batches, rows) + countBatch(batch) > MAX_SEATS ? TOO_MANY_SEATS : ''
}

export function addBatch(draft: BatchDraft, batches: SeatBatch[], rows: SeatRow[]): { batch: SeatBatch | undefined; error: string } {
  const fail = (error: string) => ({ batch: undefined, error })
  const zoneCode = draft.zoneCode.trim()
  if (!zoneCode) return fail('請輸入分區代碼')
  if (zoneCode.length > MAX_CODE_LENGTH) return fail('分區代碼長度不可超過 50 字')

  const batch = toBatch(draft)
  if (!batch) return fail('請輸入起始號碼與結束號碼')
  const error = getBatchError(batch, batches, rows)
  return error ? fail(error) : { batch: assignRows(batch, draft.seatsPerRow, batches), error: '' }
}

export function countSeats(batches: SeatBatch[], rows: SeatRow[]): number {
  return batches.reduce((total, batch) => total + countBatch(batch), rows.filter(isCompleteRow).length)
}

function findDuplicate(batches: SeatBatch[], rows: SeatRow[]): SeatRow | undefined {
  const seen = new Set<string>()
  return rows.find((row) => {
    const key = JSON.stringify([row.zoneCode, row.seatNumber])
    if (seen.has(key) || batches.some((batch) => isSeatInBatch(row, batch))) return true
    seen.add(key)
    return false
  })
}

export function getDraftError(batchZoneCode: string, batches: SeatBatch[], rows: SeatRow[]): string {
  if (!isBlank(batchZoneCode)) return '批次產生的分區尚未加入，請先點「加入」或清除分區代碼'
  if (rows.some((row) => row.zoneCode.length > MAX_CODE_LENGTH || row.seatNumber.length > MAX_CODE_LENGTH)) {
    return '分區代碼與座位號碼長度不可超過 50 字'
  }
  if (rows.some((row) => (row.rowLabel ?? '').trim().length > MAX_ROW_LABEL_LENGTH)) return '排的長度不可超過 10 字'
  const total = countSeats(batches, rows)
  if (total === 0) return '請至少加入一個座位'
  if (total > MAX_SEATS) return TOO_MANY_SEATS
  const duplicate = findDuplicate(batches, rows)
  return duplicate ? `座位重複：${duplicate.zoneCode} 區 ${duplicate.seatNumber} 號` : ''
}

export function validateDraft(batchZoneCode: string, batches: SeatBatch[], rows: SeatRow[]): { error: string; incompleteRowIndexes: number[] } {
  const incompleteRowIndexes = rows.flatMap((row, index) => (isCompleteRow(row) || isBlankRow(row) ? [] : [index]))
  if (incompleteRowIndexes.length > 0) return { error: '手動新增的座位未填完整', incompleteRowIndexes }
  return { error: getDraftError(batchZoneCode, batches, rows.filter(isCompleteRow)), incompleteRowIndexes }
}

// 沒有排時不帶 rowLabel：後端把空字串視為錯誤
function toSeat(zoneCode: string, seatNumber: string, rowLabel: string): SeatRow {
  return rowLabel ? { zoneCode, seatNumber, rowLabel } : { zoneCode, seatNumber }
}

export function expandSeats(batches: SeatBatch[], rows: SeatRow[]): SeatRow[] {
  const seats = rows.filter(isCompleteRow).map((row) => toSeat(row.zoneCode, row.seatNumber, (row.rowLabel ?? '').trim()))
  for (const { zoneCode, start, end, seatsPerRow, firstRow } of batches) {
    for (let seatNumber = start; seatNumber <= end; seatNumber++) {
      const rowLabel = seatsPerRow && firstRow ? String(rowNumberAt(firstRow, seatsPerRow, seatNumber - start)) : ''
      seats.push(toSeat(zoneCode, String(seatNumber), rowLabel))
    }
  }
  return seats
}
