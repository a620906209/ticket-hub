import { expect } from '@playwright/test'
import { withApiPaused } from './environment.ts'
import { FailureList } from './failureList.ts'
import type { Operation } from './operation.ts'
import {
  observeRequest,
  readRecordedTimes,
  startRecording,
  waitForRecordedText,
  waitSinceRecordingStarted,
  type ObservedRequest,
} from './pageObservers.ts'

export interface PausedOperation extends Operation {
  /** 訊息應出現的時間範圍（毫秒） */
  messageWindow: [number, number]
  /** 重新載入結束的時間範圍；未給時用前端逾時情境的範圍 */
  loadFailureWindow?: [number, number]
}

export interface PausedRunExpectation {
  /** 瀏覽器收到的結果：閘道回的狀態碼，或完全沒有回應 */
  response: 504 | 'none'
  /** 送出後這個時間點仍須在處理中、沒有任何結果訊息 */
  processingAt: number
}

const TIMEOUT_LOAD_FAILURE_WINDOW: [number, number] = [115_000, 135_000]

async function expectNoResult(operation: Operation): Promise<void> {
  const seen = Object.keys(await readRecordedTimes(operation.page))
  expect(seen, '不應出現的文字').toEqual([])
}

function expectRequestOutcome(observed: ObservedRequest, response: PausedRunExpectation['response']): void {
  expect(observed.sentCount, '請求送出次數').toBe(1)
  if (response === 'none') {
    expect({ isFailed: observed.isFailed, status: observed.status }).toEqual({ isFailed: true, status: undefined })
  } else {
    expect(observed.status, '回應狀態碼').toBe(response)
  }
}

async function watchWhilePaused(
  operation: PausedOperation,
  expectation: PausedRunExpectation,
  failures: FailureList,
): Promise<void> {
  const { name, page, message, loadFailureText, forbiddenTexts } = operation
  const observed = observeRequest(page, operation.request)
  const watched = [message, ...forbiddenTexts, ...(loadFailureText ? [loadFailureText] : [])]
  if (!(await failures.check(`${name}／送出`, async () => {
    await startRecording(page, watched)
    await operation.submit()
  }))) return

  await failures.check(`${name}／仍在處理中`, async () => {
    await waitSinceRecordingStarted(page, expectation.processingAt)
    await operation.expectProcessing()
    await expectNoResult(operation)
  })
  const [earliest, latest] = operation.messageWindow
  await failures.check(`${name}／訊息與時間`, async () => {
    const shownAt = await waitForRecordedText(page, message, latest + 10_000 - expectation.processingAt)
    expect(shownAt, '訊息出現時間（毫秒）').toBeGreaterThanOrEqual(earliest)
    expect(shownAt, '訊息出現時間（毫秒）').toBeLessThanOrEqual(latest)
  })
  if (loadFailureText) {
    const [earliestEnd, latestEnd] = operation.loadFailureWindow ?? TIMEOUT_LOAD_FAILURE_WINDOW
    await failures.check(`${name}／重新載入結束`, async () => {
      const endedAt = await waitForRecordedText(page, loadFailureText, 45_000)
      expect(endedAt, '載入結束時間（毫秒）').toBeGreaterThanOrEqual(earliestEnd)
      expect(endedAt, '載入結束時間（毫秒）').toBeLessThanOrEqual(latestEnd)
    })
  }
  // 解除暫停前所有載入都要結束，否則晚到的回應會改變畫面
  await failures.check(`${name}／載入中狀態結束`, () =>
    expect(page.locator('.el-loading-mask:visible, .el-button.is-loading:visible')).toHaveCount(0, { timeout: 45_000 }))
  await failures.check(`${name}／沒有成功或失敗文字`, async () => {
    const seen = Object.keys(await readRecordedTimes(page))
    expect(seen.filter((text) => forbiddenTexts.includes(text)), '不應出現的文字').toEqual([])
  })
  await failures.check(`${name}／請求結果`, async () => expectRequestOutcome(observed, expectation.response))
  if (operation.expectScreenAfterUnknownResult) {
    await failures.check(`${name}／畫面狀態`, () => operation.expectScreenAfterUnknownResult!())
  }
}

/** 全部準備好後暫停一次後端、同時送出；恢復後逐項與後端比對。 */
export async function runWhileApiPaused(operations: PausedOperation[], expectation: PausedRunExpectation): Promise<void> {
  const failures = new FailureList()
  await Promise.all(operations.map((operation) => operation.prepare()))
  await withApiPaused(() => Promise.all(operations.map((operation) => watchWhilePaused(operation, expectation, failures))))

  let comparedCount = 0
  await Promise.all(operations.map((operation) =>
    failures.check(`${operation.name}／恢復後比對`, () => {
      comparedCount++
      return operation.verifyScreenMatchesBackend()
    })))
  expect(comparedCount, '執行到恢復後比對的項目數').toBe(operations.length)
  failures.expectNone()
}
