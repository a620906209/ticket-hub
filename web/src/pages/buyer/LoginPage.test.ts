import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ElementPlus from 'element-plus'
import LoginPage from './LoginPage.vue'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import * as authApi from '../../api/auth'
import * as captchaApi from '../../api/captcha'

vi.mock('../../api/captcha')
vi.mock('../../api/auth')

const pushMock = vi.fn()
let mockRouteQuery: Record<string, string | string[]> = {}
let mockIsAdmin = false
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: mockRouteQuery }),
  useRouter: () => ({ push: pushMock }),
}))

const loginMock = vi.fn()
// 多數案例只關心頁面行為而用假 store；個人資料查詢失敗的案例需要真實 store 的清除邏輯。
const authStoreMode = vi.hoisted(() => ({ isReal: false }))
vi.mock('../../stores/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../stores/auth')>()
  return {
    useAuthStore: () =>
      authStoreMode.isReal
        ? actual.useAuthStore()
        : {
            login: loginMock,
            get isAdmin() {
              return mockIsAdmin
            },
          },
  }
})

const UNKNOWN_RESULT_ERRORS: Array<[string, unknown]> = [
  ['逾時', new RequestTimeoutError()],
  ['連線失敗', new TypeError('Failed to fetch')],
  ['502', new ApiError(502, null)],
  ['504', new ApiError(504, null)],
]
const UNKNOWN_LOGIN_MESSAGE = '未收到登入結果，請輸入新的驗證碼後再登入一次。'

function mountPage() {
  return mount(LoginPage, {
    global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } },
  })
}

async function fillAndSubmit(wrapper: ReturnType<typeof mount>) {
  await wrapper.find('input[type="email"]').setValue('user@example.com')
  await wrapper.find('input[type="password"]').setValue('Password123')
  // 驗證碼輸入欄位：若前端要求必填，不先填寫會被前端驗證擋下，根本不會呼叫到 mock 的 loginMock。
  await wrapper.find('input[type="text"]').setValue('TEST')
  await flushPromises()
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('LoginPage', () => {
  beforeEach(() => {
    loginMock.mockReset()
    pushMock.mockReset()
    mockRouteQuery = {}
    mockIsAdmin = false
    authStoreMode.isReal = false
    localStorage.clear()
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
  })

  const UNSAFE_REDIRECTS: Array<[string, string | string[]]> = [
    ['protocol-relative', '//evil.example.com'],
    ['反斜線', '/\\evil.example.com'],
    ['絕對網址', 'https://evil.example.com'],
    ['夾帶 tab', '/\t/evil.example.com'],
    ['夾帶換行', '/\n/evil.example.com'],
    ['重複參數', ['/orders', '/orders']],
  ]

  describe.each([
    ['一般會員', false, '/'],
    ['平台管理員', true, '/admin'],
  ])('不安全的 redirect（%s）', (_role, isAdmin, expected) => {
    it.each(UNSAFE_REDIRECTS)('[BW-AUTH-REDIRECT-004] submit_WhenRedirectUnsafe_GoesToRoleHome（%s）', async (_kind, redirect) => {
      mockRouteQuery = { redirect }
      mockIsAdmin = isAdmin
      const wrapper = mountPage()

      await fillAndSubmit(wrapper)

      expect(pushMock.mock.calls).toEqual([[expected]])
    })
  })

  it.each([
    ['安全值沿用', '/events/event-1', { redirect: '/events/event-1' }],
    ['不安全值不沿用', '//evil.example.com', {}],
  ])('[BW-AUTH-REDIRECT-002][BW-AUTH-REDIRECT-005] registerLink_%s', (_label, redirect, query) => {
    mockRouteQuery = { redirect }

    const wrapper = mountPage()

    expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'register', query })
  })

  it('LRL-009：登入因請求頻率限制被拒絕（429）時，顯示友善提示，不顯示後端原始 title 字串', async () => {
    loginMock.mockRejectedValue(new ApiError(429, { status: 429, title: 'TooManyRequests' }))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain('登入嘗試過於頻繁，請稍後再試')
    expect(wrapper.text()).not.toContain('TooManyRequests')
  })

  it('登入失敗（非 429）沿用既有一般錯誤處理，不套用 429 的友善提示', async () => {
    loginMock.mockRejectedValue(new ApiError(401, { status: 401, title: 'Unauthorized' }))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).not.toContain('登入嘗試過於頻繁，請稍後再試')
  })

  // 既有「登入成功導向買家端首頁」情境目前沒有自動化元件測試涵蓋（見 6.6）。
  it('提供正確帳密與驗證碼送出後呼叫登入 API 成功並導向買家端首頁', async () => {
    loginMock.mockResolvedValue(undefined)
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(loginMock).toHaveBeenCalledWith('user@example.com', 'Password123', 'captcha-token-1', 'TEST')
    expect(pushMock).toHaveBeenCalledWith('/')
  })

  // 活動詳情頁未登入或下單 401 時帶 redirect 導來，登入後必須回到原活動，而不是首頁。
  it('submit_WithRedirectQuery_PushesRedirectAfterLogin', async () => {
    mockRouteQuery = { redirect: '/events/event-1' }
    loginMock.mockResolvedValue(undefined)
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(pushMock).toHaveBeenCalledOnce()
    expect(pushMock).toHaveBeenCalledWith('/events/event-1')
  })

  // CAPTCHA-BW-004：登入頁載入時顯示驗證碼圖片與輸入欄位。
  it('CAPTCHA-BW-004：載入時顯示驗證碼圖片與輸入欄位', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('img[alt="驗證碼圖片"]').exists()).toBe(true)
    expect(wrapper.find('input[type="text"]').exists()).toBe(true)
  })

  // CAPTCHA-BW-002：驗證碼錯誤時顯示提示且自動換發。
  it('CAPTCHA-BW-002：驗證碼錯誤時顯示提示且自動換發新驗證碼', async () => {
    loginMock.mockRejectedValue(new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤或已逾時，請重新取得驗證碼。' }))
    const wrapper = mountPage()
    await flushPromises()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain('驗證碼錯誤或已逾時，請重新取得驗證碼。')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
  })

  // CAPTCHA-BW-003：手動刷新按鈕觸發換發。
  it('CAPTCHA-BW-003：點擊「看不清楚？換一張」觸發換發新驗證碼', async () => {
    const wrapper = mountPage()
    await flushPromises()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-2', imageBase64: 'base64-image-2' })

    await wrapper.findAll('button').find((b) => b.text().includes('換一張'))!.trigger('click')
    await flushPromises()

    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
  })

  // CAPTCHA-BW-005：初次載入 GET /api/captcha 失敗時顯示提示並停用送出按鈕。
  it('CAPTCHA-BW-005：初次載入驗證碼失敗時顯示提示、停用送出按鈕', async () => {
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockRejectedValue(new Error('network error'))
    const wrapper = mountPage()

    await flushPromises()

    expect(wrapper.text()).toContain('系統暫時無法取得驗證碼，請稍後再試')
    const submitButton = wrapper.find('button[type="submit"]')
    expect(submitButton.attributes('disabled')).toBeDefined()
  })

  // CAPTCHA-BW-006：刷新失敗時顯示提示、停用送出按鈕，不清空已填的 Email／密碼欄位。
  it('CAPTCHA-BW-006：刷新驗證碼失敗時顯示提示、停用送出按鈕，不清空已填欄位', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.find('input[type="email"]').setValue('user@example.com')
    await wrapper.find('input[type="password"]').setValue('Password123')
    vi.mocked(captchaApi.getCaptcha).mockRejectedValue(new Error('network error'))

    await wrapper.findAll('button').find((b) => b.text().includes('換一張'))!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('系統暫時無法取得驗證碼，請稍後再試')
    const submitButton = wrapper.find('button[type="submit"]')
    expect(submitButton.attributes('disabled')).toBeDefined()
    expect((wrapper.find('input[type="email"]').element as HTMLInputElement).value).toBe('user@example.com')
    expect((wrapper.find('input[type="password"]').element as HTMLInputElement).value).toBe('Password123')
  })

  function expectUnknownLoginState(wrapper: ReturnType<typeof mount>) {
    const value = (selector: string) => (wrapper.find(selector).element as HTMLInputElement).value
    expect(wrapper.text()).toContain(UNKNOWN_LOGIN_MESSAGE)
    expect(value('input[type="email"]')).toBe('user@example.com')
    expect(value('input[type="password"]')).toBe('Password123')
    expect(value('input[type="text"]')).toBe('')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(pushMock).not.toHaveBeenCalled()
  }

  it.each(UNKNOWN_RESULT_ERRORS)(
    '[BW-AUTH-UNKNOWN-002] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（%s）',
    async (_kind, error) => {
      loginMock.mockRejectedValue(error)
      const wrapper = mountPage()

      await fillAndSubmit(wrapper)

      expectUnknownLoginState(wrapper)
      expect(loginMock).toHaveBeenCalledTimes(1)
    },
  )

  it('[BW-AUTH-UNKNOWN-003] submit_WhenProfileQueryTimesOut_ShowsUnknownMessageAndKeepsNoToken', async () => {
    authStoreMode.isReal = true
    setActivePinia(createPinia())
    vi.mocked(authApi.login).mockReset().mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockReset().mockRejectedValue(new RequestTimeoutError())
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expectUnknownLoginState(wrapper)
    expect(localStorage.getItem('ticketing.refreshToken')).toBeNull()
  })

  it('[BW-AUTH-UNKNOWN-004] submit_WhenProfileQueryReplies500_RenewsCaptchaAndKeepsNoToken', async () => {
    authStoreMode.isReal = true
    setActivePinia(createPinia())
    vi.mocked(authApi.login).mockReset().mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockReset().mockRejectedValue(new ApiError(500, null))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain('API 請求失敗（狀態碼 500）')
    expect((wrapper.find('input[type="text"]').element as HTMLInputElement).value).toBe('')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(localStorage.getItem('ticketing.refreshToken')).toBeNull()
    expect(pushMock).not.toHaveBeenCalled()
  })

  it('[BW-RENEW-014] submit_WhenLoggedOutDuringLogin_ShowsCancelledMessageWithoutNavigating', async () => {
    authStoreMode.isReal = true
    setActivePinia(createPinia())
    let respondProfile!: () => void
    vi.mocked(authApi.login).mockReset().mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.logout).mockReset().mockResolvedValue(undefined)
    vi.mocked(authApi.getMyProfile)
      .mockReset()
      .mockReturnValue(
        new Promise((resolve) => {
          respondProfile = () => resolve({ id: 'm1', role: 'Member' } as Awaited<ReturnType<typeof authApi.getMyProfile>>)
        }),
      )
    const wrapper = mountPage()
    await fillAndSubmit(wrapper)
    const { useAuthStore } = await import('../../stores/auth')

    await useAuthStore().logout()
    respondProfile()
    await flushPromises()

    expect(wrapper.text()).toContain('登入期間已登出，請重新登入。')
    expect(pushMock).not.toHaveBeenCalled()
    expect(localStorage.getItem('ticketing.refreshToken')).toBeNull()
  })

  function fieldValue(wrapper: ReturnType<typeof mount>, selector: string) {
    return (wrapper.find(selector).element as HTMLInputElement).value
  }

  it.each([
    [401, '帳號或密碼錯誤'],
    [403, '帳號已停用'],
    [500, 'API 請求失敗（狀態碼 500）'],
  ])('[BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies%s_KeepsMessageAndRenewsCaptcha', async (status, message) => {
    loginMock.mockRejectedValue(new ApiError(status, status === 500 ? null : { status, detail: message }))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain(message)
    expect(fieldValue(wrapper, 'input[type="text"]')).toBe('')
    expect(fieldValue(wrapper, 'input[type="email"]')).toBe('user@example.com')
    expect(fieldValue(wrapper, 'input[type="password"]')).toBe('Password123')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(pushMock).not.toHaveBeenCalled()
  })

  it.each([
    [429, { status: 429, title: 'TooManyRequests' }, '登入嘗試過於頻繁，請稍後再試'],
    [400, { status: 400, title: 'Validation', detail: 'Email 格式不正確' }, 'Email 格式不正確'],
  ])('[BW-AUTH-CAPTCHA-002] submit_WhenRejectedBeforeCaptchaUsed_KeepsCaptcha（%s）', async (status, problem, message) => {
    loginMock.mockRejectedValue(new ApiError(status, problem))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain(message)
    expect(fieldValue(wrapper, 'input[type="text"]')).toBe('TEST')
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)
  })
})
