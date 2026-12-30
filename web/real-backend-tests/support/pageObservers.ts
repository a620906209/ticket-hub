import type { Page, Request } from '@playwright/test'

export interface RequestMatcher {
  method: string
  pathname: RegExp
}

interface Recording {
  startedAt: number
  /** 文字首次出現在畫面上的時間（毫秒，自開始記錄起算） */
  seenAt: Record<string, number>
}

declare global {
  interface Window {
    realBackendRecording: Recording
  }
}

/**
 * 有些訊息數秒後就消失，事後查畫面看不到，因此在出現當下記下時間。
 * 緊接著送出前呼叫：時間以瀏覽器的 performance.now() 自此起算。
 */
export async function startRecording(page: Page, texts: string[]): Promise<void> {
  const textsAlreadyShown = await page.evaluate((watchedTexts) => {
    const recording: Recording = { startedAt: performance.now(), seenAt: {} }
    const scan = (): void => {
      const content = document.body.textContent ?? ''
      for (const text of watchedTexts) {
        if (!(text in recording.seenAt) && content.includes(text)) recording.seenAt[text] = performance.now() - recording.startedAt
      }
    }
    new MutationObserver(scan).observe(document.body, { subtree: true, childList: true, characterData: true })
    scan()
    window.realBackendRecording = recording
    return Object.keys(recording.seenAt)
  }, texts)
  // 送出前就在畫面上的文字，之後的比對沒有意義
  if (textsAlreadyShown.length > 0) throw new Error(`送出前畫面已有：${textsAlreadyShown.join('、')}`)
}

export function readRecordedTimes(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => window.realBackendRecording.seenAt)
}

/** 回傳文字出現的時間；逾時即失敗。 */
export async function waitForRecordedText(page: Page, text: string, timeout: number): Promise<number> {
  try {
    await page.waitForFunction((expected) => expected in window.realBackendRecording.seenAt, text, { timeout })
  } catch {
    throw new Error(`${Math.round(timeout / 1000)} 秒內沒有出現「${text}」`)
  }
  return (await readRecordedTimes(page))[text]
}

export function waitSinceRecordingStarted(page: Page, milliseconds: number): Promise<unknown> {
  return page.waitForFunction(
    (duration) => performance.now() - window.realBackendRecording.startedAt >= duration,
    milliseconds,
    { timeout: milliseconds + 10_000 },
  )
}

export interface ObservedRequest {
  sentCount: number
  isFailed: boolean
  status?: number
}

export function observeRequest(page: Page, { method, pathname }: RequestMatcher): ObservedRequest {
  const observed: ObservedRequest = { sentCount: 0, isFailed: false }
  const matches = (request: Request): boolean => request.method() === method && pathname.test(new URL(request.url()).pathname)
  page.on('request', (request) => {
    if (matches(request)) observed.sentCount++
  })
  page.on('response', (response) => {
    if (matches(response.request())) observed.status = response.status()
  })
  page.on('requestfailed', (request) => {
    if (matches(request)) observed.isFailed = true
  })
  return observed
}

/** 中斷第一個符合的請求，讓它到不了後端；之後的照常放行。 */
export async function abortFirstRequest(page: Page, { method, pathname }: RequestMatcher): Promise<void> {
  let isAborted = false
  await page.route(
    (url) => pathname.test(url.pathname),
    async (route) => {
      if (isAborted || route.request().method() !== method) return route.fallback()
      isAborted = true
      await route.abort()
    },
  )
}
