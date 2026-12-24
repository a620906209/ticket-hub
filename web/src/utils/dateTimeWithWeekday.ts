// 固定語系與 24 小時制：toLocaleString() 會隨瀏覽器語系改變寫法。時區仍用瀏覽器當地時區。
const formatter = new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function formatDateTimeWithWeekday(isoString: string): string {
  const parts = formatter.formatToParts(new Date(isoString))
  const valueOf = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  // 自行組字串：format() 在日期與時間之間插入的空白字元會隨瀏覽器版本不同。
  return `${valueOf('year')}/${valueOf('month')}/${valueOf('day')}（${valueOf('weekday')}） ${valueOf('hour')}:${valueOf('minute')}`
}
