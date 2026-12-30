import { randomBytes } from 'node:crypto'
import { expect, type Browser, type Page } from '@playwright/test'
import type { MemberProfile, OrganizerSummary, PendingOrganizer } from '../../src/types/apiResponses.ts'
import {
  callApi,
  createAccount,
  createEvent,
  createOrganizer,
  generateCredentials,
  login,
  readAdminCredentials,
  type Account,
  type Credentials,
} from './apiClient.ts'
import { fillLoginForm, fillPassword, loginViaForm } from './browserSession.ts'
import { waitUntilStable } from './database.ts'
import { expectLoading, openPage, type RetryableOperation } from './operation.ts'

const LOGIN_FAILURE_TEXT = '登入失敗，請確認帳號密碼是否正確'
const STATUS_LABELS: Record<string, string> = { Pending: '待審核', Approved: '已核准', Rejected: '已駁回', Suspended: '已停權' }

async function canLogin(credentials: Credentials): Promise<boolean> {
  try {
    await login(credentials)
    return true
  } catch (error) {
    if (error instanceof Error && error.message.includes(' 401')) return false
    throw error
  }
}

/** 以頁面自己的登入狀態查詢會員資料：重新整理時 App 換發 Token 後送出的查詢。 */
async function expectPageLoggedInAs(page: Page, email: string): Promise<void> {
  const [response] = await Promise.all([page.waitForResponse((r) => new URL(r.url()).pathname === '/api/members/me'), page.reload()])
  const profile = (await response.json()) as MemberProfile
  expect(profile.email, '登入中的帳號').toBe(email)
  await expect(page.getByRole('link', { name: '我的訂單' })).toBeVisible()
}

async function loginOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const account = await createAccount()
  const page = await openPage(browser, baseURL)
  const button = page.getByRole('button', { name: '登入', exact: true })
  return {
    name: '登入',
    page,
    request: { method: 'POST', pathname: /^\/api\/auth\/login$/ },
    message: '未收到登入結果，請輸入新的驗證碼後再登入一次。',
    forbiddenTexts: [LOGIN_FAILURE_TEXT],
    prepare: () => fillLoginForm(page, account),
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await page.reload()
      await loginViaForm(page, account)
      await expectPageLoggedInAs(page, account.email)
    },
    async verifyNotApplied() {
      await expect(page).toHaveURL(/\/login/)
      expect(await page.evaluate(() => localStorage.getItem('ticketing.refreshToken') === null), '沒有登入狀態').toBe(true)
    },
    // 依訊息指示在同一頁輸入新的驗證碼；重新整理會掩蓋「送出中狀態沒有解除」的問題
    async retry() {
      await page.getByLabel('驗證碼輸入').fill('any')
      await button.click()
    },
    expectSucceeded: () => expect(page).not.toHaveURL(/\/login/),
    verifyAppliedOnce: () => expectPageLoggedInAs(page, account.email),
  }
}

async function registerOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const credentials = generateCredentials()
  const page = await openPage(browser, baseURL)
  const button = page.getByRole('button', { name: '註冊', exact: true })
  const successText = '註冊成功，請登入'

  async function prepare(): Promise<void> {
    await page.goto('/register')
    await page.getByLabel('Email').fill(credentials.email)
    await page.getByLabel('顯示名稱').fill('實測帳號')
    await fillPassword(page.getByLabel('密碼', { exact: true }), credentials.password)
    await page.getByLabel('驗證碼輸入').fill('any')
    await expect(button).toBeEnabled()
  }

  return {
    name: '註冊',
    page,
    request: { method: 'POST', pathname: /^\/api\/auth\/register$/ },
    message: '未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。',
    forbiddenTexts: [successText, '註冊失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      const isCreated = await waitUntilStable(() => canLogin(credentials))
      await page.reload()
      if (isCreated) {
        await loginViaForm(page, credentials)
        return
      }
      await fillLoginForm(page, credentials)
      const [response] = await Promise.all([
        page.waitForResponse((r) => new URL(r.url()).pathname === '/api/auth/login'),
        page.getByRole('button', { name: '登入', exact: true }).click(),
      ])
      expect(response.status(), '帳號未建立時的登入結果').toBe(401)
      await expect(page.locator('.login-page .el-alert--error'), '登入頁顯示失敗').toBeVisible()
      await expect(page).toHaveURL(/\/login/)
      await prepare()
      await button.click()
      await expect(page.getByText(successText)).toBeVisible()
    },
    async verifyNotApplied() {
      expect(await canLogin(credentials), '帳號可登入').toBe(false)
    },
    async retry() {
      await page.getByLabel('驗證碼輸入').fill('any')
      await button.click()
    },
    expectSucceeded: () => expect(page).toHaveURL(/\/login/),
    async verifyAppliedOnce() {
      expect(await canLogin(credentials), '帳號可登入').toBe(true)
    },
  }
}

async function realNameOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const account = await createAccount()
  const page = await openPage(browser, baseURL, account)
  const confirmButton = page.getByTestId('confirm-register')
  const readIsRegistered = async (): Promise<boolean> =>
    (await callApi<MemberProfile>('/api/members/me', { accessToken: account.accessToken })).hasRegisteredRealName

  async function prepare(): Promise<void> {
    await page.goto('/me/real-name')
    await page.locator('input[name="realName"]').fill('王小明')
    await page.locator('input[name="nationalIdLast4"]').fill('1234')
    await page.getByRole('button', { name: '送出', exact: true }).click()
    await expect(confirmButton).toBeEnabled()
  }

  return {
    name: '實名登記',
    page,
    request: { method: 'PUT', pathname: /^\/api\/members\/me\/real-name$/ },
    message: '未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。',
    forbiddenTexts: ['實名登記成功', '實名登記失敗'],
    prepare,
    submit: () => confirmButton.click(),
    async expectProcessing() {
      await expect(confirmButton).toBeDisabled({ timeout: 1_000 })
      await expect(confirmButton).toContainText('登記中', { timeout: 1_000 })
    },
    async verifyScreenMatchesBackend() {
      const isRegistered = await waitUntilStable(readIsRegistered)
      await page.reload()
      const registered = page.getByTestId('registered-real-name')
      const form = page.locator('input[name="realName"]')
      await expect(registered.or(form)).toBeVisible()
      await expect(isRegistered ? registered : form).toBeVisible()
    },
    async verifyNotApplied() {
      expect(await readIsRegistered(), '已登記實名').toBe(false)
    },
    async retry() {
      await prepare()
      await confirmButton.click()
    },
    expectSucceeded: () => expect(page.getByText('實名登記成功')).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readIsRegistered(), '已登記實名').toBe(true)
      await expect(page.getByTestId('registered-real-name')).toBeVisible()
    },
  }
}

async function applyOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const account = await createAccount()
  const page = await openPage(browser, baseURL, account)
  const name = `實測申請-${randomBytes(4).toString('hex')}`
  const button = page.getByRole('button', { name: '送出申請' })
  const successText = '申請已送出，待平台審核'
  const readMine = async (): Promise<OrganizerSummary[]> =>
    (await callApi<OrganizerSummary[]>('/api/organizers/mine', { accessToken: account.accessToken }))
      .filter((organizer) => organizer.name === name)

  async function prepare(): Promise<void> {
    await page.goto('/organizers/apply')
    await page.getByLabel('主辦方名稱').fill(name)
    await expect(button).toBeEnabled()
  }

  async function expectListMatches(organizers: OrganizerSummary[]): Promise<void> {
    await page.goto('/organizers')
    await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
    const rows = page.locator('.el-table__row').filter({ hasText: name })
    await expect(rows, '「我的主辦方」筆數').toHaveCount(organizers.length)
    for (const [index, organizer] of organizers.entries()) {
      await expect(rows.nth(index), '申請狀態').toContainText(STATUS_LABELS[organizer.status])
    }
  }

  return {
    name: '申請主辦方',
    page,
    request: { method: 'POST', pathname: /^\/api\/organizers$/ },
    message: '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申請。',
    forbiddenTexts: [successText, '申請建立主辦方失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectListMatches(await waitUntilStable(readMine))
    },
    async verifyNotApplied() {
      expect(await readMine(), '申請筆數').toHaveLength(0)
      await expectListMatches([])
    },
    async retry() {
      await prepare()
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText(successText)).toBeVisible(),
    async verifyAppliedOnce() {
      const organizers = await readMine()
      expect(organizers, '申請筆數').toHaveLength(1)
      await expectListMatches(organizers)
    },
  }
}

async function switchOperation(browser: Browser, baseURL: string): Promise<RetryableOperation> {
  const organizer = await createOrganizer()
  const event = await createEvent(organizer)
  const owner: Account = organizer.owner
  const page = await openPage(browser, baseURL, owner)
  const button = page.locator('.el-table__row').filter({ hasText: organizer.name }).getByRole('button', { name: '切換' })

  async function prepare(): Promise<void> {
    await page.goto('/organizers')
    await expect(button).toBeEnabled()
  }

  /** 以頁面的登入狀態查詢後台活動：只應看到目標主辦方事先建立的活動。 */
  async function expectAdminShowsTarget(): Promise<void> {
    await page.goto('/admin/events')
    await expect(page.locator('.organizer-indicator'), '後台顯示的目前主辦方').toContainText(organizer.name)
    await expect(page.locator('.events-table .el-table__row'), '後台活動列表').toHaveCount(1)
    await expect(page.locator('.events-table .el-table__row')).toContainText(event.title)
  }

  return {
    name: '切換主辦方',
    page,
    request: { method: 'POST', pathname: new RegExp(`^/api/organizers/${organizer.id}/switch-context$`) },
    message: '未收到切換結果，請再切換一次。',
    forbiddenTexts: ['切換主辦方失敗', '登入狀態已變更，這次切換沒有套用。'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async expectScreenAfterUnknownResult() {
      await expect(page, '停留在原頁').toHaveURL(/\/organizers$/)
    },
    async verifyScreenMatchesBackend() {
      await prepare()
      await button.click()
      await expect(page).toHaveURL(/\/admin/)
      await expectAdminShowsTarget()
    },
    async verifyNotApplied() {
      await page.goto('/admin/events')
      await expect(page, '沒有主辦方身分時進不了後台').toHaveURL(/\/organizers$/)
    },
    async retry() {
      await prepare()
      await button.click()
    },
    expectSucceeded: () => expect(page).toHaveURL(/\/admin/),
    verifyAppliedOnce: expectAdminShowsTarget,
  }
}

/** abort 情境的重新查詢會成功，暫停情境則一併逾時，兩者訊息不同。 */
async function approveOperation(browser: Browser, baseURL: string, message: string): Promise<RetryableOperation> {
  const applicant = await createAccount()
  const name = `實測待審-${randomBytes(4).toString('hex')}`
  await callApi('/api/organizers', { method: 'POST', accessToken: applicant.accessToken, body: { name } })
  const admin = await login(readAdminCredentials())
  const page = await openPage(browser, baseURL, readAdminCredentials())
  const row = page.locator('.el-table__row').filter({ hasText: name })
  const button = row.getByRole('button', { name: '核准' })
  const readIsPending = async (): Promise<boolean> =>
    (await callApi<PendingOrganizer[]>('/api/admin/organizers?status=Pending', { accessToken: admin.accessToken }))
      .some((organizer) => organizer.name === name)

  async function prepare(): Promise<void> {
    await page.goto('/platform/organizers')
    await expect(button).toBeEnabled()
  }

  async function expectListShowsApplication(isPending: boolean): Promise<void> {
    await page.goto('/platform/organizers')
    await expect(page.locator('.el-skeleton')).toHaveCount(0)
    await expect(page.getByText('載入待審核主辦方清單失敗')).toHaveCount(0)
    await expect(page.locator('.el-table__row').or(page.getByText('目前沒有待審核的主辦方申請。')).first()).toBeVisible()
    await expect(row, '待審核清單中的該筆申請').toHaveCount(isPending ? 1 : 0)
  }

  return {
    name: '審核主辦方',
    page,
    request: { method: 'PATCH', pathname: /^\/api\/admin\/organizers\/[^/]+\/approve$/ },
    message,
    forbiddenTexts: ['已核准', '核准失敗'],
    prepare,
    submit: () => button.click(),
    expectProcessing: expectLoading(button),
    async verifyScreenMatchesBackend() {
      await expectListShowsApplication(await waitUntilStable(readIsPending))
    },
    async verifyNotApplied() {
      expect(await readIsPending(), '申請仍待審核').toBe(true)
      await expect(row).toHaveCount(1)
    },
    async retry() {
      await button.click()
    },
    expectSucceeded: () => expect(page.getByText('已核准')).toBeVisible(),
    async verifyAppliedOnce() {
      expect(await readIsPending(), '申請仍待審核').toBe(false)
      await expectListShowsApplication(false)
    },
  }
}

export function createAccountOperations(browser: Browser, baseURL: string, approveMessage: string): Promise<RetryableOperation[]> {
  return Promise.all([
    loginOperation(browser, baseURL),
    registerOperation(browser, baseURL),
    realNameOperation(browser, baseURL),
    applyOperation(browser, baseURL),
    switchOperation(browser, baseURL),
    approveOperation(browser, baseURL, approveMessage),
  ])
}
