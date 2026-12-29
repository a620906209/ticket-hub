import type { Page } from '@playwright/test'
import type { AdminPoster, EventSummary, PagedResult } from '../src/types/apiResponses.ts'
import { expect, test } from './fixtures.ts'

// ESH-006：preview 站台帶的是正式 nginx 設定裡的 CSP

const EVENT_ID = '00000000-0000-0000-0000-0000000000a1'
const TAKEN_DOWN_EVENT_ID = '00000000-0000-0000-0000-0000000000a2'
const IMAGE_URL = '/api/posters/00000000-0000-0000-0000-0000000000b1'
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72"><rect width="96" height="72"/></svg>'

const event: EventSummary = {
  id: EVENT_ID,
  title: '有海報的活動',
  startAtUtc: '2027-03-01T11:00:00Z',
  venueId: EVENT_ID,
  seatMapId: EVENT_ID,
  description: null,
  posterUrl: IMAGE_URL,
  maxTicketsPerOrder: null,
  isQueueModeEnabled: false,
  isRealNameRequired: false,
  salesStartAtUtc: null,
  salesEndAtUtc: null,
  venueName: '量測場館',
  minTicketPrice: null,
  maxTicketPrice: null,
}

const shownPoster: AdminPoster = {
  eventId: EVENT_ID,
  title: '顯示中的活動',
  startAtUtc: '2027-03-01T11:00:00Z',
  organizerName: '量測主辦方',
  posterUrl: 'https://posters.example.test/a.png',
  imageUrl: IMAGE_URL,
  isTakenDown: false,
  takenDownAtUtc: null,
  takenDownByDisplayName: null,
  takedownReason: null,
}

const takenDownPoster: AdminPoster = {
  ...shownPoster,
  eventId: TAKEN_DOWN_EVENT_ID,
  title: '已下架的活動',
  isTakenDown: true,
  takenDownAtUtc: '2026-12-01T01:00:00Z',
  takenDownByDisplayName: '量測管理員',
  takedownReason: '圖片侵權',
}

const toPage = <T>(items: T[]): PagedResult<T> => ({ items, page: 1, pageSize: 20, totalCount: items.length })

declare global {
  interface Window {
    cspViolations: string[]
    cameraRequests: number
  }
}

async function recordViolations(page: Page): Promise<string[]> {
  const consoleViolations: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) consoleViolations.push(message.text())
  })
  await page.addInitScript(() => {
    window.cspViolations = []
    document.addEventListener('securitypolicyviolation', (violation) => {
      window.cspViolations.push(`${violation.effectiveDirective} ${violation.blockedURI}`)
    })
  })
  return consoleViolations
}

async function openWithPolicy(page: Page, path: string): Promise<void> {
  const response = await page.goto(path)
  expect(response!.headers()['content-security-policy']).toContain("default-src 'self'")
}

async function expectImagesLoaded(page: Page, selector: string, count: number): Promise<void> {
  const images = page.locator(selector)
  await expect(images).toHaveCount(count)
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  }
}

async function expectNoViolations(page: Page, consoleViolations: string[]): Promise<void> {
  expect(await page.evaluate(() => window.cspViolations), '違規事件').toEqual([])
  expect(consoleViolations, 'console 的違規訊息').toEqual([])
}

test('ESH-006 買家列表與詳情在 CSP 下顯示海報', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  const consoleViolations = await recordViolations(page)
  await page.route('**/api/events?page=1', (route) => route.fulfill({ json: toPage([event]) }))
  await page.route(`**/api/events/${EVENT_ID}`, (route) => route.fulfill({ json: event }))
  await page.route(`**/api/events/${EVENT_ID}/seats`, (route) => route.fulfill({ json: [] }))
  await page.route(`**/api/events/${EVENT_ID}/ticket-types`, (route) => route.fulfill({ json: [] }))

  await openWithPolicy(page, '/')
  await expect(page.getByText(event.title)).toBeVisible()
  await expectImagesLoaded(page, `img[src="${IMAGE_URL}"]`, 1)
  await expectNoViolations(page, consoleViolations)

  await openWithPolicy(page, `/events/${EVENT_ID}`)
  await expect(page.getByRole('heading', { name: event.title })).toBeVisible()
  await expectImagesLoaded(page, `img[src="${IMAGE_URL}"]`, 1)
  await expectNoViolations(page, consoleViolations)
})

test('ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  const consoleViolations = await recordViolations(page)
  await page.route('**/api/admin/posters?page=1', (route) => route.fulfill({ json: toPage([shownPoster, takenDownPoster]) }))
  await page.route(`**/api/admin/posters/${TAKEN_DOWN_EVENT_ID}/image`, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: SVG }),
  )
  const takeDowns: string[] = []
  await page.route(`**/api/admin/posters/${EVENT_ID}/take-down`, (route) => {
    takeDowns.push(route.request().method())
    return route.fulfill({ status: 204 })
  })

  await openWithPolicy(page, '/platform/posters')
  await expectImagesLoaded(page, 'img.thumbnail', 2)
  await expect(page.locator(`img.thumbnail[src="${IMAGE_URL}"]`)).toHaveCount(1)
  await expect(page.locator('img.thumbnail[src^="blob:"]')).toHaveCount(1)

  await page.getByRole('button', { name: '下架海報' }).click()
  const dialog = page.getByRole('dialog', { name: '下架海報' })
  await dialog.getByRole('textbox').fill('圖片侵權')
  await dialog.getByRole('button', { name: '確認下架' }).click()
  await expect(page.getByText('已下架海報')).toBeVisible()
  expect(takeDowns).toEqual(['PATCH'])
  await expectNoViolations(page, consoleViolations)
})

test('ESH-006 核銷頁在 CSP 下啟用相機', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  const consoleViolations = await recordViolations(page)
  // 測試環境沒有相機，以畫布串流代替，讓頁面走完啟用流程
  await page.addInitScript(() => {
    window.cameraRequests = 0
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraRequests++
      const canvas = document.createElement('canvas')
      canvas.getContext('2d')!.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.captureStream(5)
    }
  })

  await openWithPolicy(page, '/admin/redeem')
  await expect(page.getByRole('button', { name: '改用手動輸入' })).toBeVisible()
  expect(await page.evaluate(() => window.cameraRequests)).toBe(1)
  await expectNoViolations(page, consoleViolations)
})

test('ESH-006 外站圖片被 CSP 擋下且能偵測到違規', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()
  await recordViolations(page)
  await openWithPolicy(page, '/')

  await page.evaluate(() => {
    const image = document.createElement('img')
    image.src = 'https://external-images.example.test/a.png'
    document.body.append(image)
  })

  await expect
    .poll(() => page.evaluate(() => window.cspViolations))
    .toContain('img-src https://external-images.example.test/a.png')
})
