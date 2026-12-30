import type { Page, Route } from '@playwright/test'
import type { RequestMatcher } from './pageObservers.ts'

// 前端的 GET 30 秒就逾時，扣住超過這個上限時畫面走的是逾時分支，不是要重現的時序
const HOLD_LIMIT_MILLISECONDS = 25_000

/** 每一頁最早扣住 GET 的時間；之後扣住的請求沿用同一個起點。 */
const firstHeldAt = new WeakMap<Page, number>()

function expectWithinHoldLimit(page: Page): void {
  const heldFor = performance.now() - firstHeldAt.get(page)!
  if (heldFor > HOLD_LIMIT_MILLISECONDS) throw new Error(`時序問題：請求已扣住 ${Math.round(heldFor / 1000)} 秒（上限 25 秒）`)
}

/** 只攔第一個符合的請求，之後的照常放行。 */
async function captureFirstRequest(page: Page, { method, pathname }: RequestMatcher): Promise<(timeout: number) => Promise<Route>> {
  let resolveArrival: (route: Route) => void
  const arrival = new Promise<Route>((resolve) => (resolveArrival = resolve))
  let isCaptured = false
  await page.route(
    (url) => pathname.test(url.pathname),
    async (route) => {
      if (isCaptured || route.request().method() !== method) return route.fallback()
      isCaptured = true
      resolveArrival(route)
    },
  )
  return async (timeout) => {
    let timer: NodeJS.Timeout | undefined
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`時序問題：${timeout / 1000} 秒內沒有等到 ${method} ${pathname.source}`)), timeout)
    })
    try {
      return await Promise.race([arrival, expired])
    } finally {
      clearTimeout(timer)
    }
  }
}

export interface HeldRequest {
  /** 等頁面送出請求；此時尚未送到後端 */
  waitUntilHeld(timeout?: number): Promise<void>
  /** 送到後端並等回應交給頁面，回傳回應本文（不修改） */
  release(): Promise<unknown>
  /** 不送到後端，直接讓頁面收到網路錯誤 */
  abort(): Promise<void>
}

/** 扣住下一個符合的 GET。 */
export async function holdRequest(page: Page, matcher: RequestMatcher): Promise<HeldRequest> {
  const waitForRoute = await captureFirstRequest(page, matcher)
  let route: Route
  return {
    async waitUntilHeld(timeout = 10_000) {
      route = await waitForRoute(timeout)
      if (!firstHeldAt.has(page)) firstHeldAt.set(page, performance.now())
    },
    async release() {
      expectWithinHoldLimit(page)
      await route.continue()
      const response = await route.request().response()
      return response?.json()
    },
    async abort() {
      expectWithinHoldLimit(page)
      await route.abort()
    },
  }
}

export interface HeldResponse {
  /** 等後端處理完；回應還沒有交給頁面 */
  waitForBackend(): Promise<{ status: number; body: string }>
  /** 丟棄回應，讓頁面收到網路錯誤 */
  drop(): Promise<void>
}

/** 下一個符合的請求照常送到後端，回應扣住。 */
export async function holdResponse(page: Page, matcher: RequestMatcher): Promise<HeldResponse> {
  const waitForRoute = await captureFirstRequest(page, matcher)
  let route: Route
  return {
    async waitForBackend() {
      route = await waitForRoute(10_000)
      const response = await route.fetch()
      return { status: response.status(), body: await response.text() }
    },
    drop: () => route.abort(),
  }
}
