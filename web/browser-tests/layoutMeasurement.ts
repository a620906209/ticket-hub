import { expect, type Page } from '@playwright/test'

declare global {
  interface Window {
    layoutMeasurement: ReturnType<typeof createLayoutMeasurement>
  }
}

// 在頁面內執行，不可引用本檔其他內容
function createLayoutMeasurement() {
  const SUBPIXEL_TOLERANCE = 0.01

  function isVisible(element: Element): boolean {
    const style = getComputedStyle(element)
    const { width, height } = element.getBoundingClientRect()
    return style.display !== 'none' && style.visibility !== 'hidden' && width > 0 && height > 0
  }

  function getTextRects(element: Element): DOMRect[] {
    const range = document.createRange()
    range.selectNodeContents(element)
    return [...range.getClientRects()]
  }

  const describe = (element: Element) => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}`

  return {
    countLines: (element: Element) => new Set(getTextRects(element).map((rect) => Math.round(rect.top))).size,

    // 導覽列「不溢出」的定義見 admin-web-ui 主規格；ellipsisSelector 是規格允許以「…」截斷的元素
    findNavOverflows(nav: Element, ellipsisSelector?: string): string[] {
      const overflows: string[] = []
      for (const element of [nav, ...nav.querySelectorAll('*')]) {
        if (!isVisible(element)) continue
        const { left, right } = element.getBoundingClientRect()
        if (left < -SUBPIXEL_TOLERANCE || right > innerWidth + SUBPIXEL_TOLERANCE) {
          overflows.push(`${describe(element)} 超出視窗：${left}～${right}`)
        }
        const style = getComputedStyle(element)
        const isTruncated =
          ellipsisSelector !== undefined &&
          element.matches(ellipsisSelector) &&
          style.overflowX === 'hidden' &&
          style.textOverflow === 'ellipsis'
        if (!isTruncated && element.clientWidth > 0 && element.scrollWidth > element.clientWidth) {
          overflows.push(`${describe(element)} 內容溢出：${element.scrollWidth} > ${element.clientWidth}`)
        }
      }
      return overflows
    },

    // 文字在元素內、元素在容器內，且四角與中心都點得到，才算沒有被裁切或遮住
    isFullyVisibleWithin(element: Element, container: Element): boolean {
      const box = element.getBoundingClientRect()
      const outer = container.getBoundingClientRect()
      const contains = (outside: DOMRect, inside: DOMRect) =>
        inside.left >= outside.left - SUBPIXEL_TOLERANCE &&
        inside.right <= outside.right + SUBPIXEL_TOLERANCE &&
        inside.top >= outside.top - SUBPIXEL_TOLERANCE &&
        inside.bottom <= outside.bottom + SUBPIXEL_TOLERANCE
      const inset = 3
      const points = [
        [(box.left + box.right) / 2, (box.top + box.bottom) / 2],
        [box.left + inset, box.top + inset],
        [box.right - inset, box.top + inset],
        [box.left + inset, box.bottom - inset],
        [box.right - inset, box.bottom - inset],
      ]
      return (
        isVisible(element) &&
        contains(outer, box) &&
        getTextRects(element).every((rect) => contains(box, rect)) &&
        points.every(([x, y]) => element.contains(document.elementFromPoint(x, y)))
      )
    },

    findHorizontallyOutOfView: (elements: Element[]) =>
      elements
        .filter(isVisible)
        .map((element) => ({ element, rect: element.getBoundingClientRect() }))
        .filter(({ rect }) => rect.left < -SUBPIXEL_TOLERANCE || rect.right > innerWidth + SUBPIXEL_TOLERANCE)
        .map(({ element, rect }) => `${describe(element)}：${rect.left}～${rect.right}`),

    isVisible,
  }
}

export async function installLayoutMeasurement(page: Page): Promise<void> {
  await page.addInitScript(`window.layoutMeasurement = (${createLayoutMeasurement.toString()})()`)
}

// 捲軸若佔寬度，media query 的寬度就不等於版面寬度，斷點兩側的量測會失去意義
export async function expectViewportWidth(page: Page, width: number): Promise<void> {
  const widths = await page.evaluate(() => ({ media: innerWidth, layout: document.documentElement.clientWidth }))
  expect(widths, '視窗寬度').toEqual({ media: width, layout: width })
}

export async function expectNoPageHorizontalScroll(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement
    return { scrollWidth, clientWidth }
  })
  expect(scrollWidth, '頁面內容寬度').toBeLessThanOrEqual(clientWidth)
}
