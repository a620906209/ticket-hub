import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import MyOrganizersPage from './MyOrganizersPage.vue'
import { configureHttpClientAuth, configureHttpClientRefresh } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'

// 重試帶舊 Refresh Token 的問題只在 auth store、httpClient 與頁面串起來時出現，因此這三者都不 mock

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const KEY = 'ticketing.refreshToken'
const SWITCH_PATH = '/api/organizers/org-1/switch-context'
const UNAVAILABLE_MESSAGE = '暫時無法確認登入狀態，請稍後再試一次。'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

// Access Token 是只有 payload 有意義的假 JWT
function fakeJwt(serial: string) {
  return `header.${btoa(JSON.stringify({ sub: 'm1', serial }))}.signature`
}

const SWITCHED_ACCESS_TOKEN = fakeJwt('switched')

// 與後端相同：只接受目前有效的 Access Token 與 Refresh Token，換發會輪替兩者
function stubBackend() {
  let issued = 1
  let validAccessToken: string | null = fakeJwt('1')
  let validRefreshToken = 'refresh-1'

  vi.mocked(fetch).mockImplementation(async (url, init) => {
    const authorization = (init?.headers as Record<string, string>).Authorization
    const body = init?.body ? JSON.parse(init.body as string) : null
    const isAuthorized = authorization === `Bearer ${validAccessToken}`

    if (url === '/api/auth/login') {
      return jsonResponse(200, { accessToken: validAccessToken, refreshToken: validRefreshToken })
    }
    if (url === '/api/auth/refresh') {
      if (body.refreshToken !== validRefreshToken) return jsonResponse(401, { status: 401 })
      issued++
      validAccessToken = fakeJwt(String(issued))
      validRefreshToken = `refresh-${issued}`
      return jsonResponse(200, { accessToken: validAccessToken, refreshToken: validRefreshToken })
    }
    if (url === '/api/members/me') return jsonResponse(200, { id: 'm1', role: 'Member' })
    if (!isAuthorized) return jsonResponse(401, { status: 401 })
    if (url === '/api/organizers/mine') {
      return jsonResponse(200, [{ id: 'org-1', name: 'Approved Org', status: 'Approved' }])
    }
    if (url === SWITCH_PATH) {
      if (body.refreshToken !== validRefreshToken) {
        return jsonResponse(401, { status: 401, detail: 'Refresh token 無效或已過期，請重新登入。' })
      }
      return jsonResponse(200, { accessToken: SWITCHED_ACCESS_TOKEN })
    }
    return new Response(null, { status: 404 })
  })

  return {
    expireAccessToken: () => {
      validAccessToken = null
    },
  }
}

function requestsTo(path: string) {
  return vi.mocked(fetch).mock.calls.filter(([url]) => url === path)
}

describe('MyOrganizersPage 切換時的登入狀態換發', () => {
  let pinia: Pinia

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    pinia = createPinia()
    setActivePinia(pinia)
    localStorage.clear()
    pushMock.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
    localStorage.clear()
  })

  async function openPage() {
    const backend = stubBackend()
    const store = useAuthStore()
    await store.login('a@example.com', 'password123', 'token-1', 'TEST')
    const wrapper = mount(MyOrganizersPage, {
      global: { plugins: [pinia, ElementPlus], stubs: { RouterLink: true } },
    })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Approved Org'))
    const switchButton = wrapper.findAll('button').find((b) => b.text() === '切換')!

    async function clickSwitch() {
      await switchButton.trigger('click')
      await vi.waitFor(() => expect(switchButton.classes()).not.toContain('is-loading'))
      await flushPromises()
    }

    return { backend, store, switchButton, clickSwitch }
  }

  it('[AWU-LIST-009] Access Token 過期後按一次切換即成功', async () => {
    const errorSpy = vi.spyOn(ElMessage, 'error')
    const { backend, store, clickSwitch } = await openPage()
    backend.expireAccessToken()

    await clickSwitch()

    expect(pushMock).toHaveBeenCalledExactlyOnceWith('/admin')
    expect(requestsTo(SWITCH_PATH)).toHaveLength(2)
    expect(JSON.parse(requestsTo(SWITCH_PATH)[1][1]?.body as string)).toEqual({ refreshToken: 'refresh-2' })
    expect(requestsTo('/api/auth/refresh')).toHaveLength(1)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(store.accessToken).toBe(SWITCHED_ACCESS_TOKEN)
  })

  it('[AWU-LIST-010] 點選切換時沒有保存的 Refresh Token：不送出並提示', async () => {
    const errorSpy = vi.spyOn(ElMessage, 'error')
    const { switchButton, clickSwitch } = await openPage()
    localStorage.removeItem(KEY)

    await clickSwitch()

    expect(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_MESSAGE)
    expect(requestsTo(SWITCH_PATH)).toHaveLength(0)
    expect(requestsTo('/api/auth/refresh')).toHaveLength(0)
    expect(pushMock).not.toHaveBeenCalled()
    expect(switchButton.attributes('disabled')).toBeUndefined()
    expect(switchButton.classes()).not.toContain('is-loading')
  })

  it('[AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示', async () => {
    const errorSpy = vi.spyOn(ElMessage, 'error')
    const { backend, store, clickSwitch } = await openPage()
    // auth store 建立時會注入自己的換發處理，因此要在建立 store 之後包裝
    configureHttpClientRefresh(async () => {
      const outcome = await store.refreshSession()
      localStorage.removeItem(KEY)
      return outcome
    })
    backend.expireAccessToken()

    await clickSwitch()

    expect.soft(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_MESSAGE)
    expect.soft(requestsTo(SWITCH_PATH)).toHaveLength(1)
    expect(requestsTo('/api/auth/refresh')).toHaveLength(1)
    expect(pushMock).not.toHaveBeenCalled()
  })
})
