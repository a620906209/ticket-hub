import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDateTimeWithWeekday } from './dateTimeWithWeekday'

// 以本地時間建構，斷言不受執行環境時區影響
const localIso = (...args: [number, number, number, number, number, number]) => {
  const [year, month, ...rest] = args
  return new Date(year, month - 1, ...rest).toISOString()
}

describe('formatDateTimeWithWeekday', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['下午', localIso(2027, 2, 14, 19, 0, 0), '2027/2/14（週日） 19:00'],
    ['有秒數', localIso(2027, 2, 15, 9, 5, 59), '2027/2/15（週一） 09:05'],
    ['午夜', localIso(2026, 12, 31, 0, 0, 0), '2026/12/31（週四） 00:00'],
  ])('[BW-DATETIME-001] formatDateTimeWithWeekday_When%s_Uses24HoursAndOmitsSeconds', (_case, value, expected) => {
    expect(formatDateTimeWithWeekday(value)).toBe(expected)
  })

  // 測試環境預設時區是 UTC，要換成其他時區才分得出「當地時區」與寫死 UTC。
  it('[BW-DATETIME-001] formatDateTimeWithWeekday_WhenBrowserIsInTaipei_UsesLocalTimeZone', async () => {
    vi.stubEnv('TZ', 'Asia/Taipei')
    vi.resetModules()
    const reloaded = await import('./dateTimeWithWeekday')
    expect(reloaded.formatDateTimeWithWeekday('2027-02-14T16:30:00Z')).toBe('2027/2/15（週一） 00:30')
  })

  // 測試環境預設語系是 en-US；瀏覽器語系不同時也必須是同一種寫法。
  it('[BW-DATETIME-002] formatDateTimeWithWeekday_WhenBrowserLocaleIsNotChinese_StillUsesChineseFormat', () => {
    expect(new Intl.DateTimeFormat().resolvedOptions().locale).not.toMatch(/^zh/)
    expect(formatDateTimeWithWeekday(localIso(2027, 2, 14, 19, 0, 0))).toContain('（週日）')
  })
})
