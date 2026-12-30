import { expect } from '@playwright/test'
import { stripVTControlCharacters } from 'node:util'

/** 只留失敗原因：呼叫紀錄與頁面快照很長，快照還可能帶出欄位值。 */
function summarize(error: unknown): string {
  const [reason] = stripVTControlCharacters(error instanceof Error ? error.message : String(error)).split(/Call log:|snapshot:/i)
  return reason.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 14).join(' | ')
}

/** 多個操作共用一次後端暫停，單一項目失敗不可讓其他項目跳過，最後一次列出全部。 */
export class FailureList {
  private readonly failures: string[] = []

  async check(label: string, action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action()
      return true
    } catch (error) {
      this.failures.push(`${label}: ${summarize(error)}`)
      return false
    }
  }

  expectNone(): void {
    expect(this.failures, `共 ${this.failures.length} 項失敗\n${this.failures.join('\n')}`).toEqual([])
  }
}
