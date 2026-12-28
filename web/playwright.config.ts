import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: 'browser-tests',
  outputDir: 'node_modules/.tmp/browser-test-results',
  reporter: 'list',
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  // 短於單一測試的時限，點不到元素時失敗訊息才會指出是哪個操作與原因
  use: { baseURL, actionTimeout: 10_000, contextOptions: { reducedMotion: 'reduce' } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite build --config vite.browser.config.ts && npx vite preview --config vite.browser.config.ts',
    url: baseURL,
    // 沿用已在執行的站台可能測到舊的 build
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
