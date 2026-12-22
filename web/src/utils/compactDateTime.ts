export interface DateTimeDisplay {
  text: string
  title: string
}

const UNSET_START = '未設定'
const UNSET_END = '未設定（活動開始時停售）'

const pad = (value: number) => String(value).padStart(2, '0')

const isOtherYear = (date: Date, nowMs: number) => date.getFullYear() !== new Date(nowMs).getFullYear()

function formatMinutes(date: Date, hasYear: boolean): string {
  const monthDay = `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`
  const day = hasYear ? `${date.getFullYear()}/${monthDay}` : monthDay
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const formatFull = (date: Date) => `${formatMinutes(date, true)}:${pad(date.getSeconds())}`

export function formatDateTimeDisplay(value: string | null, nowMs: number): DateTimeDisplay {
  if (!value) return { text: '—', title: '' }

  const date = new Date(value)
  return { text: formatMinutes(date, isOtherYear(date, nowMs)), title: formatFull(date) }
}

export function formatSalesPeriodDisplay(
  startValue: string | null,
  endValue: string | null,
  nowMs: number,
): DateTimeDisplay {
  const start = startValue ? new Date(startValue) : null
  const end = endValue ? new Date(endValue) : null
  // 只要有一端不是今年，兩端都顯示年份，避免讀者把沒標年份的那端當成同一年
  const hasYear = [start, end].some((date) => date !== null && isOtherYear(date, nowMs))

  return {
    text: `${start ? formatMinutes(start, hasYear) : UNSET_START} – ${end ? formatMinutes(end, hasYear) : UNSET_END}`,
    title: `${start ? formatFull(start) : UNSET_START} – ${end ? formatFull(end) : UNSET_END}`,
  }
}
