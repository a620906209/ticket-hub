import { expect, test } from '@playwright/test'
import type { BrowserContext, Page, Route } from '@playwright/test'
import type { MemberProfile } from '../src/types/apiResponses.ts'

// 單元測試的環境沒有 Web Locks，以同一 context 的兩個頁面驗證真實瀏覽器的跨分頁行為。
// 不使用 fixtures.ts：它的防護與假 API 只掛在單一頁面，這裡需要兩個頁面共用。

const RESPONSE_DELAY_MILLISECONDS = 500

const profile: MemberProfile = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'browser-test@example.test',
  displayName: '分頁測試會員',
  role: 'Member',
  isActive: true,
  hasRegisteredRealName: false,
  realName: null,
  nationalIdLast4Masked: null,
}

const emptyPage = { items: [], page: 1, pageSize: 20, totalCount: 0 }

const encodeJwtPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

const delay = () => new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MILLISECONDS))

async function installFakeBackend(context: BrowserContext, baseURL: string) {
  const backend = {
    validRefreshToken: 'refresh-0',
    generation: 0,
    // 代數低於此值的 Access Token 視為過期
    minimumGeneration: 0,
    events: [] as string[],
    unexpectedRequests: [] as string[],
  }

  function readGeneration(route: Route): number {
    const payload = route.request().headers().authorization?.split('.')[1]
    return payload ? JSON.parse(Buffer.from(payload, 'base64url').toString()).generation : -1
  }

  async function refresh(route: Route) {
    backend.events.push('refresh')
    // 收到請求時就決定結果並輪替，與後端相同；延遲回應使兩個頁面重疊
    if (route.request().postDataJSON().refreshToken !== backend.validRefreshToken) {
      await delay()
      return route.fulfill({ status: 401 })
    }
    const generation = ++backend.generation
    backend.validRefreshToken = `refresh-${generation}`
    const tokens = {
      accessToken: `${encodeJwtPart({ alg: 'none' })}.${encodeJwtPart({ sub: profile.id, generation })}.unsigned`,
      refreshToken: backend.validRefreshToken,
    }
    await delay()
    return route.fulfill({ json: tokens })
  }

  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const isOwnSite = url.origin === new URL(baseURL).origin
    if (isOwnSite && !url.pathname.startsWith('/api/')) return route.continue()

    const endpoint = isOwnSite ? `${request.method()} ${url.pathname}` : ''
    const isExpired = () => readGeneration(route) < backend.minimumGeneration
    switch (endpoint) {
      case 'POST /api/auth/refresh':
        return refresh(route)
      case 'GET /api/members/me':
        await delay()
        backend.events.push('profile')
        return route.fulfill({ json: profile })
      case 'GET /api/events':
        return route.fulfill({ json: emptyPage })
      case 'GET /api/orders':
        return isExpired() ? route.fulfill({ status: 401 }) : route.fulfill({ json: emptyPage })
      default:
        backend.unexpectedRequests.push(`${request.method()} ${request.url()}`)
        return route.abort()
    }
  })

  return backend
}

const ordersLink = (page: Page) => page.getByRole('link', { name: '我的訂單' })

test('[BW-TAB-001] 兩個分頁同時換發時依序進行，兩邊的原請求都成功並維持登入', async ({ context, baseURL }) => {
  const backend = await installFakeBackend(context, baseURL!)

  // Token 只寫入一次：以 addInitScript 寫入會在第二個頁面載入時蓋回已輪替的舊值
  const first = await context.newPage()
  await first.goto('/')
  await first.evaluate((token) => localStorage.setItem('ticketing.refreshToken', token), backend.validRefreshToken)
  await first.reload()
  await expect(ordersLink(first)).toBeVisible()
  const second = await context.newPage()
  await second.goto('/')
  await expect(ordersLink(second)).toBeVisible()

  backend.minimumGeneration = backend.generation + 1
  backend.events.length = 0

  await ordersLink(first).click()
  // 第一個頁面的換發還在等回應時，才讓第二個頁面也收到 401
  await expect.poll(() => backend.events).toEqual(['refresh'])
  await ordersLink(second).click()

  for (const page of [first, second]) {
    await expect(page.getByText('目前沒有訂單')).toBeVisible()
    await expect(page).toHaveURL(/\/orders$/)
    await expect(ordersLink(page)).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  expect(backend.events).toEqual(['refresh', 'profile', 'refresh', 'profile'])
  expect(backend.unexpectedRequests, '沒有模擬的請求').toEqual([])
})
