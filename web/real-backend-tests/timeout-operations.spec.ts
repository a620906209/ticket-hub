import { expect, test, type Browser } from '@playwright/test'
import { createAccountOperations } from './support/accountOperations.ts'
import { createAdminOperations } from './support/adminOperations.ts'
import { FailureList } from './support/failureList.ts'
import type { RetryableOperation } from './support/operation.ts'
import { abortFirstRequest, startRecording, waitForRecordedText } from './support/pageObservers.ts'
import { runWhileApiPaused, type PausedOperation } from './support/pausedRun.ts'
import { assertServerClockInSync } from './support/serverClock.ts'
import { readSiteUrls } from './support/siteUrls.ts'

const { webDirectUrl } = readSiteUrls()
const OPERATION_COUNT = 11
/** 這兩項送出後要等重新查詢也逾時才顯示訊息 */
const REQUERIES_BEFORE_MESSAGE = ['實名登記', '審核主辦方']

test.beforeEach(assertServerClockInSync)

async function createOperations(browser: Browser, approveMessage: string): Promise<RetryableOperation[]> {
  const [account, admin] = await Promise.all([
    createAccountOperations(browser, webDirectUrl, approveMessage),
    createAdminOperations(browser, webDirectUrl),
  ])
  const operations = [...account, ...admin]
  expect(operations, '操作項目數').toHaveLength(OPERATION_COUNT)
  return operations
}

function toPausedOperation(operation: RetryableOperation): PausedOperation {
  const messageWindow: [number, number] = REQUERIES_BEFORE_MESSAGE.includes(operation.name) ? [115_000, 135_000] : [88_000, 100_000]
  return { ...operation, messageWindow }
}

test('RBT-TIMEOUT-003／004 其他操作送出時後端停止回應', async ({ browser }) => {
  const operations = await createOperations(browser, '未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。')

  await runWhileApiPaused(operations.map(toPausedOperation), { response: 'none', processingAt: 80_000 })
})

async function runAgainAfterAbort(operation: RetryableOperation, failures: FailureList): Promise<boolean> {
  const { name, page, message } = operation
  const isAborted = await failures.check(`${name}／第一次中斷並顯示訊息`, async () => {
    await operation.prepare()
    await abortFirstRequest(page, operation.request)
    await startRecording(page, [message])
    await operation.submit()
    await waitForRecordedText(page, message, 15_000)
  })
  if (!isAborted || !(await failures.check(`${name}／確認未生效`, () => operation.verifyNotApplied()))) return false

  return failures.check(`${name}／第二次執行`, async () => {
    await operation.retry()
    await operation.expectSucceeded()
    await operation.verifyAppliedOnce()
  })
}

test('RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次', async ({ browser }) => {
  const operations = await createOperations(browser, '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。')
  const failures = new FailureList()

  const results = await Promise.all(operations.map((operation) => runAgainAfterAbort(operation, failures)))

  failures.expectNone()
  expect(results.filter(Boolean), '第二次執行成功的項目數').toHaveLength(OPERATION_COUNT)
})
