import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import OrganizerApplyPage from './OrganizerApplyPage.vue'
import { configureHttpClientAuth, configureHttpClientRefresh } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const KEY = 'ticketing.refreshToken'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

// Access Token 是只有 payload 有意義的假 JWT
const ACCESS_TOKEN = `header.${btoa(JSON.stringify({ sub: 'm1' }))}.signature`

function requestsTo(path: string) {
  return vi.mocked(fetch).mock.calls.filter(([url]) => url === path)
}

describe('OrganizerApplyPage 自動切換時沒有保存的 Refresh Token', () => {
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

  it('[AWU-LIST-012] 不呼叫切換端點，仍顯示已送出並導向清單頁', async () => {
    const successSpy = vi.spyOn(ElMessage, 'success')
    const errorSpy = vi.spyOn(ElMessage, 'error')
    vi.mocked(fetch).mockImplementation(async (url) => {
      if (url === '/api/auth/login') {
        return jsonResponse(200, { accessToken: ACCESS_TOKEN, refreshToken: 'refresh-1' })
      }
      if (url === '/api/members/me') return jsonResponse(200, { id: 'm1', role: 'Member' })
      if (url === '/api/organizers') {
        // 申請期間另一個分頁移除了保存的 Token
        localStorage.removeItem(KEY)
        return jsonResponse(201, { id: 'org-1' })
      }
      return jsonResponse(409, { status: 409, title: 'Conflict' })
    })
    await useAuthStore().login('a@example.com', 'password123', 'token-1', 'TEST')
    const wrapper = mount(OrganizerApplyPage, { global: { plugins: [pinia, ElementPlus] } })

    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await vi.waitFor(() => expect(pushMock).toHaveBeenCalledWith({ name: 'my-organizers' }))

    expect(requestsTo('/api/organizers/org-1/switch-context')).toHaveLength(0)
    expect(successSpy).toHaveBeenCalledExactlyOnceWith('申請已送出，待平台審核')
    expect(errorSpy).not.toHaveBeenCalled()
    expect(wrapper.find('.el-alert').exists()).toBe(false)
  })
})
