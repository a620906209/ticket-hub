import { describe, expect, it } from 'vitest'
import eventDetailPageSource from './EventDetailPage.vue?raw'
import morandiCss from '../../styles/morandi.css?raw'
import { getContrastRatio, resolveToken } from '../../styles/colorContrast'
import { parseCssBlocks } from '../../styles/cssBlocks'

const FINE_POINTER_QUERY = '@media (hover: hover) and (pointer: fine)'
const MIN_TOUCH_TARGET = 44

const styleSource = eventDetailPageSource.slice(eventDetailPageSource.indexOf('<style scoped>') + '<style scoped>'.length)
// 移除 @media 區塊後剩下的就是沒有條件的預設樣式，觸控裝置套用的是這一份
const mediaBlockPattern = /@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g
const defaultBlocks = parseCssBlocks(styleSource.replace(mediaBlockPattern, ''))
const finePointerBlocks = [...styleSource.matchAll(mediaBlockPattern)]
  .map(([block]) => block)
  .filter((block) => block.startsWith(FINE_POINTER_QUERY))
  .flatMap((block) => parseCssBlocks(block.slice(block.indexOf('{') + 1)))

const rootScope = parseCssBlocks(morandiCss).find((block) => block.selector === ':root')!.properties

function findProperty(blocks: typeof defaultBlocks, selector: string, property: string): string {
  // 同一選擇器可能出現在多個區塊或與其他選擇器並列，特異度相同時以最後一個為準
  const value = blocks
    .filter((block) => block.selector.split(',').some((part) => part.trim() === selector))
    .map((block) => block.properties.get(property))
    .filter((candidate) => candidate !== undefined)
    .at(-1)
  if (value === undefined) throw new Error(`找不到 ${selector} 的 ${property}`)
  return value
}

function resolveColor(declaration: string): string {
  const token = declaration.match(/var\(\s*(--[\w-]+)\s*\)/)
  if (!token) throw new Error(`不是色票 token：${declaration}`)
  return resolveToken(token[1], [rootScope])
}

const availableBorder = resolveColor(findProperty(defaultBlocks, '.seat-btn', 'border'))
const selectedBorder = resolveColor(findProperty(defaultBlocks, '.seat-btn.selected', 'border-color'))
const hoverBorder = resolveColor(findProperty(finePointerBlocks, '.seat-btn:hover', 'border-color'))
const seatBackground = resolveColor(findProperty(defaultBlocks, '.seat-btn', 'background'))
const pageBackground = resolveToken('--color-bg', [rootScope])

describe('座位按鈕樣式', () => {
  it.each([
    ['可選', availableBorder],
    ['懸停', hoverBorder],
    ['已選', selectedBorder],
  ])('BW-SEAT-A11Y-008 %s座位的邊框對座位底色與頁面底色不低於 3:1', (_state, border) => {
    expect(getContrastRatio(border, seatBackground)).toBeGreaterThanOrEqual(3)
    expect(getContrastRatio(border, pageBackground)).toBeGreaterThanOrEqual(3)
  })

  it('BW-SEAT-A11Y-008 圖例色塊的邊框與座位相同，販售期間外懸停不變色', () => {
    expect(resolveColor(findProperty(defaultBlocks, '.seat-swatch', 'border'))).toBe(availableBorder)
    expect(resolveColor(findProperty(defaultBlocks, '.seat-swatch--selected', 'border-color'))).toBe(selectedBorder)
    expect(
      resolveColor(findProperty(finePointerBlocks, '.seat-grid--locked .seat-btn:not(.selected):not(.sold):hover', 'border-color')),
    ).toBe(availableBorder)
  })

  // 這條規則的特異度高於 .seat-btn.sold，沒有排除不可選座位時，懸停會把它的虛線邊框換成可選座位的顏色
  it('BW-SEAT-A11Y-008 販售期間外的懸停規則不套用到不可選座位', () => {
    const lockedHoverSelectors = finePointerBlocks
      .map((block) => block.selector)
      .filter((selector) => selector.startsWith('.seat-grid--locked') && selector.endsWith(':hover'))
    expect(lockedHoverSelectors).toHaveLength(1)
    expect(lockedHoverSelectors[0]).toContain(':not(.sold)')
  })

  // 緊湊尺寸只能寫在「能懸停且精準指向」的條件內：判斷不出輸入裝置時要落在比較好點的大尺寸
  it('BW-SEAT-A11Y-009 座位預設 44×44，滑鼠裝置才縮為 36×28', () => {
    expect(findProperty(defaultBlocks, '.seat-btn', 'width')).toBe('var(--seat-width)')
    expect(findProperty(defaultBlocks, '.seat-btn', 'height')).toBe('var(--seat-height)')
    expect(parseFloat(findProperty(defaultBlocks, '.seat-grid', '--seat-width'))).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET)
    expect(parseFloat(findProperty(defaultBlocks, '.seat-grid', '--seat-height'))).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET)
    expect(findProperty(finePointerBlocks, '.seat-grid', '--seat-width')).toBe('36px')
    expect(findProperty(finePointerBlocks, '.seat-grid', '--seat-height')).toBe('28px')
    // 特異度相同，條件樣式要排在預設之後才蓋得過去
    expect(styleSource.indexOf('--seat-width: 36px')).toBeGreaterThan(styleSource.indexOf('--seat-width: 44px'))
  })

  it('BW-SEAT-A11Y-009 座位尺寸只在預設與滑鼠條件兩處定義', () => {
    const definesSeatSize = (block: (typeof defaultBlocks)[number]) =>
      block.properties.has('--seat-width') || block.properties.has('--seat-height')

    expect(parseCssBlocks(styleSource).filter(definesSeatSize)).toHaveLength(2)
    expect(defaultBlocks.filter(definesSeatSize)).toHaveLength(1)
    expect(finePointerBlocks.filter(definesSeatSize)).toHaveLength(1)
  })

  it('BW-SEAT-A11Y-009 排標籤的行高跟著座位高度', () => {
    expect(findProperty(defaultBlocks, '.seat-row-label', 'line-height')).toBe('var(--seat-height)')
  })
})

describe('座位捲動預留空間樣式', () => {
  it('BW-SEAT-A11Y-010 座位下方的捲動預留空間使用結帳列高度變數，沒有變數時退回 160px', () => {
    expect(findProperty(defaultBlocks, '.seat-btn', 'scroll-margin-bottom')).toBe('var(--seat-scroll-margin, 160px)')
  })
})
