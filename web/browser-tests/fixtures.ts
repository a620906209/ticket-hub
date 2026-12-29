import { test as base, expect, type Page } from '@playwright/test'
import type {
  AdminPoster,
  AdminSeatMapDetail,
  AdminSeatMapSummary,
  AuthTokens,
  EventSummary,
  MemberProfile,
  PagedResult,
  PendingOrganizer,
  VenueSummary,
} from '../src/types/apiResponses.ts'

const ORGANIZER_ID = '00000000-0000-0000-0000-000000000001'
const EVENT_ID = '00000000-0000-0000-0000-000000000002'
export const SEAT_MAP_ID = '00000000-0000-0000-0000-000000000003'
export const LARGE_SEAT_COUNT = 50_000
export const USED_SEAT_MAP_ID = '00000000-0000-0000-0000-000000000004'

export const LONG_DISPLAY_NAME = '會'.repeat(15) + 'ABCDEFGHIJKLMNO'
const POSTER_ORIGIN = 'https://posters.example.test/'
export const LONG_POSTER_URL = POSTER_ORIGIN + 'a'.repeat(500 - POSTER_ORIGIN.length)
export const UNBROKEN_TITLE = 'T'.repeat(200)

const POSTER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72"><rect width="96" height="72"/></svg>'

const encodeJwtPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

const tokens: AuthTokens = {
  accessToken: `${encodeJwtPart({ alg: 'none' })}.${encodeJwtPart({ OrganizerId: ORGANIZER_ID })}.unsigned`,
  refreshToken: 'browser-test-refresh-token',
}

const event: EventSummary = {
  id: EVENT_ID,
  title: '量測活動',
  startAtUtc: '2027-03-01T11:00:00Z',
  venueId: ORGANIZER_ID,
  seatMapId: SEAT_MAP_ID,
  description: null,
  posterUrl: null,
  maxTicketsPerOrder: null,
  isQueueModeEnabled: false,
  isRealNameRequired: false,
  salesStartAtUtc: null,
  salesEndAtUtc: null,
  venueName: '量測場館',
  minTicketPrice: 1000,
  maxTicketPrice: 2000,
}

const pendingOrganizer: PendingOrganizer = {
  id: ORGANIZER_ID,
  name: '量測主辦方',
  createdByMemberId: ORGANIZER_ID,
  createdByDisplayName: LONG_DISPLAY_NAME,
  createdAtUtc: '2026-12-01T01:00:00Z',
}

const poster: AdminPoster = {
  eventId: EVENT_ID,
  title: UNBROKEN_TITLE,
  startAtUtc: '2027-03-01T11:00:00Z',
  organizerName: '量測主辦方',
  posterUrl: LONG_POSTER_URL,
  imageUrl: '/api/posters/00000000-0000-0000-0000-000000000005',
  isTakenDown: false,
  takenDownAtUtc: null,
  takenDownByDisplayName: null,
  takedownReason: null,
}

const seatMap: AdminSeatMapSummary = {
  id: SEAT_MAP_ID,
  venueId: ORGANIZER_ID,
  venueName: '量測場館',
  ordinal: 1,
  seatCount: LARGE_SEAT_COUNT,
  seatsWithoutRowCount: LARGE_SEAT_COUNT,
  isUsedByEvents: false,
}

const venue: VenueSummary = { id: ORGANIZER_ID, name: '量測場館', eventCount: 1, seatCount: LARGE_SEAT_COUNT }

function buildSeatMapDetail(): AdminSeatMapDetail {
  const seats = Array.from({ length: LARGE_SEAT_COUNT }, (_, index) => ({
    id: `00000000-0000-0000-0001-${String(index).padStart(12, '0')}`,
    zoneCode: 'A',
    seatNumber: String(index + 1),
    rowLabel: null,
    isRowLocked: false,
  }))
  return { ...seatMap, version: 1, seats }
}

// 超過一頁座位表才會出現分頁；前 20 席是已有訂單的第 1 排，其餘還沒有排
function buildUsedSeatMapDetail(): AdminSeatMapDetail {
  const seats = Array.from({ length: 150 }, (_, index) => ({
    id: `00000000-0000-0000-0002-${String(index).padStart(12, '0')}`,
    zoneCode: 'A',
    seatNumber: String(index + 1),
    rowLabel: index < 20 ? '1' : null,
    isRowLocked: index < 20,
  }))
  return { ...seatMap, id: USED_SEAT_MAP_ID, seatCount: 150, seatsWithoutRowCount: 130, isUsedByEvents: true, version: 1, seats }
}

// totalCount 大於一頁，分頁元件才會出現在量測範圍內
const toFirstPage = <T>(item: T): PagedResult<T> => ({ items: [item], page: 1, pageSize: 20, totalCount: 400 })

export interface RecordedRequest {
  method: string
  path: string
  body: unknown
}

interface SignInOptions {
  displayName?: string
}

interface Fixtures {
  signInAsAdmin: (options?: SignInOptions) => Promise<void>
  writeRequests: RecordedRequest[]
  isolatedPage: Page
}

export const test = base.extend<Fixtures>({
  // Playwright 以參數解構判斷相依的 fixture，沒有相依時也必須是解構
  writeRequests: async ({}, use) => {
    await use([])
  },

  // 測試不可連到真實後端或外部網站：沒有模擬的請求一律中止，並讓測試失敗
  isolatedPage: [
    async ({ page, baseURL }, use) => {
      const unexpectedRequests: string[] = []
      await page.route('**/*', async (route) => {
        const request = route.request()
        const url = new URL(request.url())
        const isOwnSite = url.origin === new URL(baseURL!).origin
        // 海報一律由本站提供；外站圖片沒有模擬，載入了就讓測試失敗
        if (isOwnSite && url.pathname.startsWith('/api/posters/')) return route.fulfill({ contentType: 'image/svg+xml', body: POSTER_SVG })
        if (isOwnSite && !url.pathname.startsWith('/api/')) return route.continue()
        unexpectedRequests.push(`${request.method()} ${request.url()}`)
        return route.abort()
      })
      await use(page)
      expect(unexpectedRequests, '沒有模擬的請求').toEqual([])
    },
    { auto: true },
  ],

  signInAsAdmin: async ({ isolatedPage: page, writeRequests }, use) => {
    await use(async ({ displayName = '量測管理員' } = {}) => {
      const profile: MemberProfile = {
        id: ORGANIZER_ID,
        email: 'browser-test@example.test',
        displayName,
        role: 'Admin',
        isActive: true,
        hasRegisteredRealName: false,
        realName: null,
        nationalIdLast4Masked: null,
      }
      const responses: Record<string, () => unknown> = {
        'POST /api/auth/refresh': () => tokens,
        'GET /api/members/me': () => profile,
        'GET /api/events': () => toFirstPage(event),
        'GET /api/organizers/mine': () => [],
        'GET /api/admin/venues': () => [venue],
        'GET /api/admin/organizers': () => [pendingOrganizer],
        'GET /api/admin/posters': () => toFirstPage(poster),
        'GET /api/admin/seatmaps': () => toFirstPage(seatMap),
        [`GET /api/admin/seatmaps/${SEAT_MAP_ID}`]: buildSeatMapDetail,
        [`GET /api/admin/seatmaps/${USED_SEAT_MAP_ID}`]: buildUsedSeatMapDetail,
        [`PATCH /api/admin/posters/${EVENT_ID}/take-down`]: () => null,
      }
      await page.addInitScript((token) => localStorage.setItem('ticketing.refreshToken', token), tokens.refreshToken)
      await page.route('**/api/**', async (route) => {
        const request = route.request()
        const { pathname } = new URL(request.url())
        const respond = responses[`${request.method()} ${pathname}`]
        if (!respond) return route.fallback()
        if (request.method() !== 'GET' && pathname !== '/api/auth/refresh') {
          writeRequests.push({ method: request.method(), path: pathname, body: request.postDataJSON() })
        }
        const body = respond()
        return body === null ? route.fulfill({ status: 204 }) : route.fulfill({ json: body })
      })
    })
  },
})

export { expect }
