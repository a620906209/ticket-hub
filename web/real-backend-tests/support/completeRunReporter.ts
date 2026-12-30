import type { FullResult, Reporter, Suite } from '@playwright/test/reporter'

/** 被略過或一個都沒執行時 Playwright 預設仍回報成功，這裡改判失敗。 */
export default class CompleteRunReporter implements Reporter {
  private rootSuite: Suite | undefined

  onBegin(_config: unknown, suite: Suite): void {
    this.rootSuite = suite
  }

  async onEnd(result: FullResult): Promise<{ status: FullResult['status'] }> {
    const tests = this.rootSuite?.allTests() ?? []
    const skippedCount = tests.filter((test) => test.outcome() === 'skipped').length
    const executedCount = tests.filter((test) => test.results.some((run) => run.status !== 'skipped')).length
    if (skippedCount === 0 && executedCount > 0) return { status: result.status }

    if (skippedCount > 0) console.error(`有測試被略過：${skippedCount} 個，整次執行判定失敗。`)
    if (executedCount === 0) console.error('沒有任何測試被執行，整次執行判定失敗。')
    return { status: 'failed' }
  }

  printsToStdio(): boolean {
    return false
  }
}
