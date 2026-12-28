import type { Locator, Page } from '@playwright/test'
import { expect, LONG_POSTER_URL, SEAT_MAP_ID, test, UNBROKEN_TITLE, USED_SEAT_MAP_ID } from './fixtures.ts'
import { expectNoPageHorizontalScroll, expectViewportWidth, installLayoutMeasurement } from './layoutMeasurement.ts'

const VIEWPORT = { width: 320, height: 900 }

test.use({ viewport: VIEWPORT })

test.beforeEach(async ({ page }) => {
  await installLayoutMeasurement(page)
})

function findOutOfView(controls: Locator): Promise<string[]> {
  return controls.evaluateAll((elements) => window.layoutMeasurement.findHorizontallyOutOfView(elements))
}

async function expectTableScrollsWithin(table: Locator): Promise<void> {
  // Playwright 點擊前的自動捲動對 overflow: hidden 也有效，使用者卻捲不動，所以要另外確認
  const scrollContainer = table.locator('.el-table__body-wrapper .el-scrollbar__wrap')
  // 容器本身超出視窗時，捲到底也看不到最右邊的欄位
  expect(await findOutOfView(scrollContainer), '超出視窗的表格容器').toEqual([])
  const scroller = await scrollContainer.evaluate((element) => ({
    hasHiddenColumns: element.scrollWidth > element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
  }))
  expect(scroller.hasHiddenColumns, '表格寬於容器').toBe(true)
  expect(['auto', 'scroll'], '表格容器可橫向捲動').toContain(scroller.overflowX)
}

test('AWU-POSTER-011 窄螢幕可瀏覽海報清單並完成下架', async ({ page, signInAsAdmin, writeRequests }) => {
  await signInAsAdmin()
  await page.goto('/platform/posters')
  await expect(page.locator('.poster-url')).toHaveText(LONG_POSTER_URL)
  expect(LONG_POSTER_URL).toHaveLength(500)
  await expect(page.locator('.pagination')).toBeVisible()
  await expectViewportWidth(page, VIEWPORT.width)
  await expectNoPageHorizontalScroll(page)
  await expectTableScrollsWithin(page.locator('.poster-list'))

  await page.getByRole('button', { name: '下架海報' }).click()
  const dialog = page.getByRole('dialog', { name: '下架海報' })
  await expect(dialog).toContainText(UNBROKEN_TITLE)
  // 量測前等進場動畫結束，否則量到的是動畫途中的位置
  await dialog.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((item) => item.finished)))
  await expect(dialog.locator('.el-dialog')).toBeInViewport({ ratio: 1 })
  expect(await findOutOfView(dialog.locator('.el-dialog, .el-dialog *')), '超出視窗的對話框內容').toEqual([])
  // 沒有斷行的長文字會超出所在元素，但元素本身的外框不變，要看捲動寬度才量得到
  const dialogOverflow = await dialog.locator('.el-dialog').evaluate((element) => element.scrollWidth - element.clientWidth)
  expect(dialogOverflow, '對話框內容溢出的寬度').toBe(0)
  await expectNoPageHorizontalScroll(page)

  // fill 不檢查元素是否被遮住，要點得到才算可操作
  const reason = dialog.getByRole('textbox', { name: '下架原因' })
  await reason.click()
  await reason.fill('不當內容')
  await dialog.getByRole('button', { name: '取消' }).click({ trial: true })
  await dialog.locator('.el-dialog__headerbtn').click({ trial: true })
  await dialog.getByRole('button', { name: '確認下架' }).click()
  await expect(dialog).toBeHidden()
  expect(writeRequests.map(({ body }) => body)).toEqual([{ reason: '不當內容' }])
})

const SHARED_SEAT_MAP_CONTROLS = [
  '.back-to-list',
  '.rows-zone',
  '.rows-start',
  '.rows-end',
  '.rows-mode .el-radio >> nth=0',
  '.rows-mode .el-radio >> nth=1',
  '.rows-apply',
  '.zone-filter',
  '.seat-pagination .btn-prev',
  '.seat-pagination .btn-next',
  '.seat-pagination .el-pager li >> nth=0',
  '.seatmap-save',
]

// 只有未使用的座位圖才有的操作
const UNUSED_SEAT_MAP_CONTROLS = [
  '.rename-from',
  '.rename-to',
  '.rename-apply',
  '.delete-zone',
  '.delete-start',
  '.delete-end',
  '.delete-apply',
  '.batch-zone',
  '.batch-start',
  '.batch-end',
  '.batch-per-row',
  '.batch-add',
]

async function expectSeatMapControlsInView(page: Page, modeControls: string[]): Promise<void> {
  // 位置量測會略過看不見的元素，所以先逐一確認都看得到
  for (const selector of [...SHARED_SEAT_MAP_CONTROLS, ...modeControls]) {
    await expect(page.locator(selector), selector).toBeVisible()
  }
  // 座位表可在自身容器內橫向捲動，表內欄位不列入
  const controls = page.locator(
    '.back-to-list, .seatmap-content :is(input, button, .el-select, .el-input-number, .el-radio, .el-pager li):not(.seat-table *)',
  )
  expect(await findOutOfView(controls), '超出視窗的操作欄位與按鈕').toEqual([])
  await expectNoPageHorizontalScroll(page)
}

test('AWU-SEATMAP-EDIT-014 窄螢幕編輯 50,000 席座位圖', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  await page.goto(`/platform/seat-maps/${SEAT_MAP_ID}`)
  await expect(page.locator('.seat-pagination')).toContainText('50000')
  await expectViewportWidth(page, VIEWPORT.width)

  const rows = page.locator('.seat-table .el-table__row')
  await expect(rows.first()).toBeVisible()
  expect(await rows.count(), '座位表資料列').toBeLessThanOrEqual(100)
  await expectTableScrollsWithin(page.locator('.seat-table'))

  await expectSeatMapControlsInView(page, [...UNUSED_SEAT_MAP_CONTROLS, '.rows-label'])

  // 兩種設定方式的欄位不同，分開量測
  await page.getByText('依每排座位數').click()
  await expectSeatMapControlsInView(page, [...UNUSED_SEAT_MAP_CONTROLS, '.rows-per-row', '.rows-first-row'])
})

test('AWU-SEATMAP-EDIT-014 窄螢幕編輯使用中且含鎖住座位的座位圖', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  await page.goto(`/platform/seat-maps/${USED_SEAT_MAP_ID}`)
  await expect(page.locator('.seat-pagination')).toContainText('150')
  await expectViewportWidth(page, VIEWPORT.width)

  const label = page.locator('.seat-table .el-tag').filter({ hasText: '已有訂單' }).first()
  await expect(label).toBeAttached()
  await expectTableScrollsWithin(page.locator('.seat-table'))
  await expectSeatMapControlsInView(page, ['.rows-label'])

  // 表格容器可橫向捲動已在上面確認，這裡量捲過去後標籤是否完整、沒有被遮住
  await label.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'center' }))
  const scroller = page.locator('.seat-table .el-table__body-wrapper .el-scrollbar__wrap')
  const container = await scroller.elementHandle()
  // 標籤有進場的縮放動畫，量到完整可見為止
  await expect
    .poll(() => label.evaluate((element, box) => window.layoutMeasurement.isFullyVisibleWithin(element, box!), container), {
      message: '「已有訂單」標籤完整可見',
    })
    .toBe(true)
  await expectNoPageHorizontalScroll(page)
})
