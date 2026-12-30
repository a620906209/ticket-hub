import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'
import { readSiteUrls } from './real-backend-tests/support/siteUrls.ts'

// 測試失敗時預設另存含頁面快照的 error-context.md，快照內有密碼欄的值。
// 這個變數只擋失敗後另外擷取的快照；locator 斷言與 toHaveTitle 等 matcher 自帶的快照擋不住
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1'

const { webUrl } = readSiteUrls()

export default defineConfig({
  testDir: 'real-backend-tests',
  // 上面的變數擋不住所有快照，執行腳本結束時會整個刪除這個目錄
  outputDir: 'node_modules/.tmp/real-backend-test-results',
  // 所有測試共用一個後端，暫停後端會影響同時執行的其他測試
  workers: 1,
  retries: 0,
  forbidOnly: true,
  // 單一測試可能要等滿前端寫入逾時（90 秒）與後端恢復
  timeout: 300_000,
  reporter: [
    ['list'],
    // 絕對路徑：自我測試的暫存設定沿用本設定時，相對路徑會以暫存目錄為基準
    [fileURLToPath(new URL('./real-backend-tests/support/completeRunReporter.ts', import.meta.url))],
  ],
  // trace、影片與截圖會含 Token
  use: { ...devices['Desktop Chrome'], baseURL: webUrl, actionTimeout: 10_000, trace: 'off', video: 'off', screenshot: 'off' },
  projects: ['timeout', 'gateway', 'reload', 'poster'].map((group) => ({ name: group, testMatch: `${group}*.spec.ts` })),
})
