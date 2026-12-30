import { expect, test, type Page } from '@playwright/test'
import { createEvent, createOrganizer, readAdminCredentials, type SeededEvent } from './support/apiClient.ts'
import { loginViaForm } from './support/browserSession.ts'
import { FailureList } from './support/failureList.ts'
import { openPage } from './support/operation.ts'
import { assertServerClockInSync } from './support/serverClock.ts'
import { readSiteUrls } from './support/siteUrls.ts'

const { webUrl } = readSiteUrls()
// web 本來就提供的站內圖片，不對外連線
const POSTER_URL = '/favicon.svg'
// 活動列表快取 30 秒，加上重新載入的餘裕；從按下確認起算
const VISIBLE_WITHIN_MILLISECONDS = 35_000

test.beforeEach(assertServerClockInSync)

async function expectLoadingFinished(page: Page): Promise<void> {
  await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
}

/** 重新開啟活動列表，回傳目標活動是否顯示海報；對照活動的海報每次都必須在。 */
async function readListPoster(page: Page, target: SeededEvent, control: SeededEvent): Promise<boolean> {
  await page.goto('/')
  const card = (event: SeededEvent) =>
    page.locator('.event-card').filter({ has: page.getByRole('heading', { name: event.title }) })
  // 沒有先確認標題與載入結束，頁面還沒畫出來時「沒有海報」會誤判成立
  await expect(card(target)).toBeVisible()
  await expectLoadingFinished(page)
  await expect(card(control).locator('img.poster'), '對照活動在列表的海報').toBeVisible()
  return (await card(target).locator('img.poster').count()) > 0
}

async function openDetail(page: Page, event: SeededEvent): Promise<void> {
  await page.goto(`/events/${event.id}`)
  await expect(page.getByRole('heading', { level: 1, name: event.title })).toBeVisible()
  await expectLoadingFinished(page)
}

/** 重新開啟目標與對照活動的詳情，回傳目標活動是否顯示海報。 */
async function readDetailPoster(page: Page, target: SeededEvent, control: SeededEvent): Promise<boolean> {
  await openDetail(page, control)
  await expect(page.locator('img.poster'), '對照活動在詳情的海報').toBeVisible()
  await openDetail(page, target)
  return (await page.locator('img.poster').count()) > 0
}

async function waitForPoster(read: () => Promise<boolean>, isShown: boolean, deadline: number): Promise<void> {
  while ((await read()) !== isShown) {
    if (Date.now() >= deadline) {
      throw new Error(`按下確認 ${VISIBLE_WITHIN_MILLISECONDS / 1000} 秒後海報仍${isShown ? '未顯示' : '顯示中'}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000))
  }
  // 讀取本身也花時間：期限前開始、期限後才讀到的結果不算在期限內
  const overdue = Date.now() - deadline
  if (overdue > 0) {
    throw new Error(`海報${isShown ? '重新顯示' : '隱藏'}時已超過 ${VISIBLE_WITHIN_MILLISECONDS / 1000} 秒的期限（多 ${overdue} 毫秒）`)
  }
}

test('RBT-POSTER-001／002 海報下架後隱藏、恢復後重現', async ({ browser }) => {
  const organizer = await createOrganizer()
  // 活動列表一頁 20 筆、依開始時間排序；開始時間早於其他組的種子活動，才保證出現在第一頁
  const startAtUtc = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  const [target, control] = await Promise.all([
    createEvent(organizer, { posterUrl: POSTER_URL, startAtUtc }),
    createEvent(organizer, { posterUrl: POSTER_URL, startAtUtc }),
  ])

  const adminPage = await openPage(browser, webUrl)
  await loginViaForm(adminPage, readAdminCredentials())
  const listPage = await openPage(browser, webUrl)
  const detailPage = await openPage(browser, webUrl)
  const readList = () => readListPoster(listPage, target, control)
  const readDetail = () => readDetailPoster(detailPage, target, control)

  // 下架前兩處都顯示；同時讓列表快取先存下含海報的內容
  expect(await readList(), '下架前活動列表的海報').toBe(true)
  expect(await readDetail(), '下架前活動詳情的海報').toBe(true)

  await adminPage.goto('/platform/posters')
  const row = adminPage.locator('.poster-list .el-table__row').filter({ hasText: target.title })

  async function expectBuyerPages(label: string, isShown: boolean, confirmedAt: number): Promise<void> {
    const deadline = confirmedAt + VISIBLE_WITHIN_MILLISECONDS
    const failures = new FailureList()
    // 兩處同時輪詢、各自記錄：其中一處失敗不可讓另一處沒檢查到
    await Promise.all([
      failures.check(`${label}：活動列表`, () => waitForPoster(readList, isShown, deadline)),
      failures.check(`${label}：活動詳情`, () => waitForPoster(readDetail, isShown, deadline)),
    ])
    failures.expectNone()
    console.log(`${label}：兩處都符合，距按下確認 ${Math.round((Date.now() - confirmedAt) / 1000)} 秒`)
  }

  await row.getByRole('button', { name: '下架海報' }).click()
  const takeDownDialog = adminPage.getByRole('dialog', { name: '下架海報' })
  await takeDownDialog.getByLabel('下架原因').fill('實測下架')
  const takenDownAt = Date.now()
  await takeDownDialog.getByRole('button', { name: '確認下架' }).click()
  await expect(adminPage.getByText('已下架海報')).toBeVisible()
  await expectBuyerPages('下架後（RBT-POSTER-001）', false, takenDownAt)

  await row.getByRole('button', { name: '恢復顯示' }).click()
  const restoredAt = Date.now()
  await adminPage.getByRole('dialog', { name: '恢復顯示' }).getByRole('button', { name: '確認恢復' }).click()
  await expect(adminPage.getByText('已恢復顯示海報')).toBeVisible()
  await expectBuyerPages('恢復後（RBT-POSTER-002）', true, restoredAt)
})
