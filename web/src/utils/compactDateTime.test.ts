import { describe, expect, it } from 'vitest'
import { formatDateTimeDisplay, formatSalesPeriodDisplay } from './compactDateTime'

// 一律以本地時間建構，斷言不隨執行環境時區改變
const localIso = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0) =>
  new Date(year, month - 1, day, hour, minute, second).toISOString()
const now = new Date(2026, 5, 15, 12, 0).getTime()

describe('compactDateTime', () => {
  it('[AWU-EVENT-TIME-001] formatSalesPeriodDisplay_WhenBothInCurrentYear_OmitsYearAndTitleHasFullDateTime', () => {
    const display = formatSalesPeriodDisplay(localIso(2026, 12, 22), localIso(2026, 12, 23), now)

    expect(display).toEqual({
      text: '12/22 00:00 – 12/23 00:00',
      title: '2026/12/22 00:00:00 – 2026/12/23 00:00:00',
    })
  })

  it('[AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenPeriodCrossesYear_ShowsYearOnBothEnds', () => {
    const display = formatSalesPeriodDisplay(localIso(2026, 12, 30, 10), localIso(2027, 1, 2, 10), now)

    expect(display.text).toBe('2026/12/30 10:00 – 2027/01/02 10:00')
  })

  it('[AWU-EVENT-TIME-002] formatSalesPeriodDisplay_WhenOnlyStartIsOtherYear_ShowsYearOnBothEnds', () => {
    const display = formatSalesPeriodDisplay(localIso(2025, 12, 30, 10), localIso(2026, 1, 2, 10), now)

    expect(display.text).toBe('2025/12/30 10:00 – 2026/01/02 10:00')
  })

  it('[AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenCurrentYear_PadsAndOmitsYearAndTitleHasSeconds', () => {
    const display = formatDateTimeDisplay(localIso(2026, 1, 5, 9, 7, 3), now)

    expect(display).toEqual({ text: '01/05 09:07', title: '2026/01/05 09:07:03' })
  })

  it('[AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenOtherYear_ShowsYear', () => {
    const display = formatDateTimeDisplay(localIso(2027, 1, 5, 9, 7), now)

    expect(display.text).toBe('2027/01/05 09:07')
  })

  it('[AWU-EVENT-TIME-003] formatDateTimeDisplay_WhenNull_ShowsDashWithoutTitle', () => {
    expect(formatDateTimeDisplay(null, now)).toEqual({ text: '—', title: '' })
  })

  it('[AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenBothNull_ShowsUnsetWording', () => {
    const display = formatSalesPeriodDisplay(null, null, now)

    expect(display.text).toBe('未設定 – 未設定（活動開始時停售）')
  })

  it('[AWU-EVENT-SALES-008] formatSalesPeriodDisplay_WhenOneEndNullAndOtherIsOtherYear_ShowsYearOnSetEnd', () => {
    const display = formatSalesPeriodDisplay(null, localIso(2027, 1, 2, 10), now)

    expect(display).toEqual({
      text: '未設定 – 2027/01/02 10:00',
      title: '未設定 – 2027/01/02 10:00:00',
    })
  })
})
