import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { callApi, login, type Credentials } from './apiClient.ts'
import { recordSecret } from './secretLog.ts'

// 與 src/stores/auth.ts 使用的鍵相同
const REFRESH_TOKEN_KEY = 'ticketing.refreshToken'
const SEEDED_KEY = 'realBackendTests.isSignedIn'

/** 瀏覽器自己登入或換發取得的 Token，也要能供遮蔽驗證比對；沒有啟用驗證時不做任何事。 */
function recordBrowserTokens(context: BrowserContext): void {
  if (!process.env.REAL_BACKEND_SECRETS_FILE) return
  context.on('response', (response) => {
    if (!response.url().includes('/api/auth/')) return
    void response.json().then(
      (tokens: { accessToken?: string; refreshToken?: string }) => {
        for (const value of [tokens.accessToken, tokens.refreshToken]) if (value) recordSecret(value)
      },
      // 沒有本文的回應（登出）讀不到 JSON，沒有 Token 可記錄
      () => undefined,
    )
  })
}

/**
 * 以 API 取得登入狀態後放進瀏覽器，供登入不是測試對象的情境使用。要在開啟頁面前呼叫。
 * 只放一次：App 換發後的 Refresh Token 不可在下一次導覽時被舊值蓋掉。
 * 給 organizerId 時先切換到該主辦方：身分記在 Refresh Token 上，App 換發後即可進入後台。
 */
export async function signIn(context: BrowserContext, credentials: Credentials, organizerId?: string): Promise<void> {
  const { accessToken, refreshToken } = await login(credentials)
  if (organizerId) {
    const switched = await callApi<{ accessToken: string }>(`/api/organizers/${organizerId}/switch-context`, {
      method: 'POST',
      accessToken,
      body: { refreshToken },
    })
    recordSecret(switched.accessToken)
  }
  recordBrowserTokens(context)
  await context.addInitScript(
    ([tokenKey, seededKey, token]) => {
      if (localStorage.getItem(seededKey)) return
      localStorage.setItem(seededKey, 'true')
      localStorage.setItem(tokenKey, token)
    },
    [REFRESH_TOKEN_KEY, SEEDED_KEY, refreshToken],
  )
}

/** 密碼欄一律經此填入：Playwright 的填入錯誤會附上填入的值。 */
export async function fillPassword(field: Locator, password: string): Promise<void> {
  try {
    await field.fill(password)
  } catch {
    // 不帶 cause：原始錯誤的呼叫紀錄含密碼
    throw new Error('密碼欄填入失敗')
  }
}

/** 開啟登入頁並填好表單，尚未送出。 */
export async function fillLoginForm(page: Page, { email, password }: Credentials): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await fillPassword(page.getByLabel('密碼', { exact: true }), password)
  await page.getByLabel('驗證碼輸入').fill('any')
  await expect(page.getByRole('button', { name: '登入', exact: true })).toBeEnabled()
}

export async function loginViaForm(page: Page, credentials: Credentials): Promise<void> {
  recordBrowserTokens(page.context())
  await fillLoginForm(page, credentials)
  await page.getByRole('button', { name: '登入', exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
}
