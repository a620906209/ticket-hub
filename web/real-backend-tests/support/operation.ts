import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import type { Credentials } from './apiClient.ts'
import { signIn } from './browserSession.ts'
import type { RequestMatcher } from './pageObservers.ts'

/** 一個在畫面上送出的寫入操作。 */
export interface Operation {
  name: string
  page: Page
  request: RequestMatcher
  /** 結果不明時的完整訊息 */
  message: string
  /** 結果不明時不可出現的成功與一般失敗文字 */
  forbiddenTexts: string[]
  /** 開啟頁面並操作到只差最後一下 */
  prepare(): Promise<void>
  submit(): Promise<void>
  expectProcessing(): Promise<void>
  /** 訊息之後頁面還會重新載入時，這段文字出現代表載入結束 */
  loadFailureText?: string
  expectScreenAfterUnknownResult?(): Promise<void>
  /** 先取得後端實際狀態，再斷言畫面與它相同 */
  verifyScreenMatchesBackend(): Promise<void>
}

/** 請求沒有送達後端時，可再執行一次的操作。 */
export interface RetryableOperation extends Operation {
  verifyNotApplied(): Promise<void>
  retry(): Promise<void>
  expectSucceeded(): Promise<void>
  verifyAppliedOnce(): Promise<void>
}

export async function openPage(browser: Browser, baseURL: string, credentials?: Credentials, organizerId?: string): Promise<Page> {
  const context = await browser.newContext({ baseURL })
  context.setDefaultTimeout(10_000)
  if (credentials) await signIn(context, credentials, organizerId)
  return context.newPage()
}

export function expectLoading(button: Locator): () => Promise<void> {
  return () => expect(button).toHaveClass(/is-loading/, { timeout: 1_000 })
}
