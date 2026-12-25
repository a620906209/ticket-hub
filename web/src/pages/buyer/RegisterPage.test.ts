import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import RegisterPage from './RegisterPage.vue'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import * as authApi from '../../api/auth'
import * as captchaApi from '../../api/captcha'

vi.mock('../../api/captcha')
vi.mock('../../api/auth')

const pushMock = vi.fn()
let mockRouteQuery: Record<string, string> = {}
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: mockRouteQuery }),
  useRouter: () => ({ push: pushMock }),
}))

const UNKNOWN_RESULT_ERRORS: Array<[string, unknown]> = [
  ['逾時', new RequestTimeoutError()],
  ['連線失敗', new TypeError('Failed to fetch')],
  ['502', new ApiError(502, null)],
  ['504', new ApiError(504, null)],
]

function mountPage() {
  return mount(RegisterPage, {
    global: { plugins: [ElementPlus], stubs: { RouterLink: RouterLinkStub } },
  })
}

async function fillAndSubmit(wrapper: ReturnType<typeof mount>) {
  await wrapper.find('input[type="email"]').setValue('user@example.com')
  await wrapper.findAll('input[type="text"]')[0].setValue('Alice')
  await wrapper.find('input[type="password"]').setValue('Password123')
  await wrapper.findAll('input[type="text"]')[1].setValue('TEST')
  await flushPromises()
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.mocked(authApi.register).mockReset()
    pushMock.mockReset()
    mockRouteQuery = {}
    vi.mocked(captchaApi.getCaptcha).mockReset()
    vi.mocked(captchaApi.getCaptcha).mockResolvedValue({ token: 'captcha-token-1', imageBase64: 'base64-image-1' })
  })

  // CAPTCHA-BW-001：載入時顯示驗證碼圖片與輸入欄位。
  it('CAPTCHA-BW-001：載入時顯示驗證碼圖片與輸入欄位', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('img[alt="驗證碼圖片"]').exists()).toBe(true)
    expect(wrapper.findAll('input[type="text"]').length).toBeGreaterThanOrEqual(2)
  })

  // 既有「註冊成功」情境目前沒有自動化元件測試涵蓋（見 6.6）。
  it('提供正確 Email／密碼／驗證碼送出後呼叫註冊 API 成功並導向登入頁', async () => {
    vi.mocked(authApi.register).mockResolvedValue({ id: 'member-1' })
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(authApi.register).toHaveBeenCalledWith('user@example.com', 'Password123', 'Alice', 'captcha-token-1', 'TEST')
    expect(pushMock).toHaveBeenCalledWith({ name: 'login', query: {} })
  })

  it.each([
    ['安全值沿用', '/events/event-1', { redirect: '/events/event-1' }],
    ['不安全值不沿用', '//evil.example.com', {}],
  ])('[BW-AUTH-REDIRECT-001][BW-AUTH-REDIRECT-005] loginLinkAndSuccessNavigation_%s', async (_label, redirect, query) => {
    mockRouteQuery = { redirect }
    vi.mocked(authApi.register).mockResolvedValue({ id: 'member-1' })
    const wrapper = mountPage()

    expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({ name: 'login', query })
    await fillAndSubmit(wrapper)

    expect(pushMock.mock.calls).toEqual([[{ name: 'login', query }]])
  })

  // CAPTCHA-BW-002：驗證碼錯誤時顯示提示且自動換發。
  it('CAPTCHA-BW-002：驗證碼錯誤時顯示提示且自動換發新驗證碼', async () => {
    vi.mocked(authApi.register).mockRejectedValue(
      new ApiError(400, { status: 400, title: 'CaptchaInvalid', detail: '驗證碼錯誤或已逾時，請重新取得驗證碼。' }),
    )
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

  it.each(UNKNOWN_RESULT_ERRORS)(
    '[BW-AUTH-UNKNOWN-001] submit_WhenResultUnknown_ShowsMessageAndRenewsCaptcha（%s）',
    async (_kind, error) => {
      vi.mocked(authApi.register).mockRejectedValue(error)
      const wrapper = mountPage()

      await fillAndSubmit(wrapper)

      expect(wrapper.text()).toContain('未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。')
      const value = (selector: string, index = 0) => (wrapper.findAll(selector)[index].element as HTMLInputElement).value
      expect(value('input[type="email"]')).toBe('user@example.com')
      expect(value('input[type="password"]')).toBe('Password123')
      expect(value('input[type="text"]', 0)).toBe('Alice')
      expect(value('input[type="text"]', 1)).toBe('')
      expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
      expect(authApi.register).toHaveBeenCalledTimes(1)
      expect(pushMock).not.toHaveBeenCalled()
    },
  )

  function fieldValues(wrapper: ReturnType<typeof mount>) {
    const value = (selector: string, index = 0) => (wrapper.findAll(selector)[index].element as HTMLInputElement).value
    return {
      email: value('input[type="email"]'),
      password: value('input[type="password"]'),
      displayName: value('input[type="text"]', 0),
      captchaAnswer: value('input[type="text"]', 1),
    }
  }

  const FILLED = { email: 'user@example.com', password: 'Password123', displayName: 'Alice' }

  it.each([
    [409, '此 Email 已被註冊'],
    [500, 'API 請求失敗（狀態碼 500）'],
  ])('[BW-AUTH-CAPTCHA-001][WRT-UNKNOWN-002] submit_WhenServerReplies%s_KeepsMessageAndRenewsCaptcha', async (status, message) => {
    vi.mocked(authApi.register).mockRejectedValue(new ApiError(status, status === 500 ? null : { status, detail: message }))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain(message)
    expect(fieldValues(wrapper)).toEqual({ ...FILLED, captchaAnswer: '' })
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(2)
    expect(pushMock).not.toHaveBeenCalled()
  })

  it.each([
    [429, { status: 429, title: 'TooManyRequests', detail: '請稍後再試' }, '請稍後再試'],
    [400, { status: 400, title: 'Validation', detail: 'Email 格式不正確' }, 'Email 格式不正確'],
  ])('[BW-AUTH-CAPTCHA-002] submit_WhenRejectedBeforeCaptchaUsed_KeepsCaptcha（%s）', async (status, problem, message) => {
    vi.mocked(authApi.register).mockRejectedValue(new ApiError(status, problem))
    const wrapper = mountPage()

    await fillAndSubmit(wrapper)

    expect(wrapper.text()).toContain(message)
    expect(fieldValues(wrapper)).toEqual({ ...FILLED, captchaAnswer: 'TEST' })
    expect(captchaApi.getCaptcha).toHaveBeenCalledTimes(1)
  })
})
