import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import MyOrganizersPage from './MyOrganizersPage.vue'
import * as organizersApi from '../../api/organizers'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { OrganizerSummary } from '../../types/apiResponses'

vi.mock('../../api/organizers')

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const applySwitchedAccessTokenMock = vi.fn()
const getCurrentRefreshTokenMock = vi.fn()
vi.mock('../../stores/auth', () => ({
  useAuthStore: () => ({
    getCurrentRefreshToken: getCurrentRefreshTokenMock,
    applySwitchedAccessToken: applySwitchedAccessTokenMock,
  }),
}))

function mountPage() {
  return mount(MyOrganizersPage, {
    global: { plugins: [ElementPlus], stubs: { RouterLink: true } },
  })
}

function findSwitchButtons(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('button').filter((b) => b.text() === '切換')
}

describe('MyOrganizersPage 我的主辦方清單', () => {
  beforeEach(() => {
    pushMock.mockReset()
    applySwitchedAccessTokenMock.mockReset()
    applySwitchedAccessTokenMock.mockReturnValue(true)
    getCurrentRefreshTokenMock.mockReset()
    getCurrentRefreshTokenMock.mockReturnValue('current-refresh-token')
    vi.mocked(organizersApi.getMyOrganizers).mockReset()
    vi.mocked(organizersApi.switchOrganizerContext).mockReset()
  })

  // AWU-LIST-001
  it('顯示所屬主辦方清單與各自狀態', async () => {
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([
      { id: 'org-1', name: 'Approved Org', status: 'Approved' },
      { id: 'org-2', name: 'Pending Org', status: 'Pending' },
    ])
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('Approved Org')
    expect(wrapper.text()).toContain('Pending Org')
    expect(wrapper.text()).toContain('已核准')
    expect(wrapper.text()).toContain('待審核')
  })

  // AWU-LIST-002
  it('對 Approved 項目點選切換，帶目前的 Refresh Token 呼叫切換端點成功後導向後台首頁', async () => {
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([{ id: 'org-1', name: 'Approved Org', status: 'Approved' }])
    vi.mocked(organizersApi.switchOrganizerContext).mockResolvedValue({ accessToken: 'new-access-token' })
    const wrapper = mountPage()
    await flushPromises()

    const [switchButton] = findSwitchButtons(wrapper)
    expect(switchButton).toBeDefined()
    await switchButton.trigger('click')
    await flushPromises()

    expect(organizersApi.switchOrganizerContext).toHaveBeenCalledWith('org-1', expect.any(Function))
    const [, getRefreshToken] = vi.mocked(organizersApi.switchOrganizerContext).mock.calls[0]
    expect(getRefreshToken()).toBe('current-refresh-token')
    expect(applySwitchedAccessTokenMock).toHaveBeenCalledWith('new-access-token')
    expect(pushMock).toHaveBeenCalledWith('/admin')
  })

  it('[AWU-LIST-006／007] 切換結果未套用時顯示提示且不導向後台', async () => {
    const warningSpy = vi.spyOn(ElMessage, 'warning')
    applySwitchedAccessTokenMock.mockReturnValue(false)
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([{ id: 'org-1', name: 'Approved Org', status: 'Approved' }])
    vi.mocked(organizersApi.switchOrganizerContext).mockResolvedValue({ accessToken: 'new-access-token' })
    const wrapper = mountPage()
    await flushPromises()

    await findSwitchButtons(wrapper)[0].trigger('click')
    await flushPromises()

    expect(pushMock).not.toHaveBeenCalled()
    expect(warningSpy).toHaveBeenCalledExactlyOnceWith('登入狀態已變更，這次切換沒有套用。')
    warningSpy.mockRestore()
  })

  // AWU-LIST-003：Pending／Rejected／Suspended 皆不提供切換操作
  it.each(['Pending', 'Rejected', 'Suspended'])('狀態為 %s 的項目不提供切換操作', async (status) => {
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([
      { id: 'org-1', name: 'Org', status } as OrganizerSummary,
    ])
    const wrapper = mountPage()
    await flushPromises()

    expect(findSwitchButtons(wrapper)).toHaveLength(0)
  })

  // AWU-LIST-005：同名主辦方只靠名稱無法分辨要切換哪一個；預期值寫死，不以實作的截取方式計算
  it('[AWU-LIST-005] 兩筆同名主辦方各列顯示自己 Id 前 8 字元作為代碼', async () => {
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([
      { id: '3f2a9c1e-0b7d-4e21-9a5c-6d8e1f0a2b3c', name: '同名主辦方', status: 'Approved' },
      { id: 'a71b04d9-5c3e-4f8a-b2d6-9e0c7f1a3b5d', name: '同名主辦方', status: 'Approved' },
    ])
    const wrapper = mountPage()
    await flushPromises()

    const rows = wrapper.findAll('.el-table__body tr')
    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.find('td.organizer-code').text())).toEqual(['3f2a9c1e', 'a71b04d9'])
    expect(wrapper.find('.el-table__header').text()).toContain('代碼')
  })

  // AWU-LIST-004
  it('清單為空時顯示提示文字與前往申請表單的入口，不顯示錯誤', async () => {
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([])
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.find('.el-alert').exists()).toBe(false)
    expect(wrapper.text()).toContain('尚未加入任何主辦方')
    expect(wrapper.findComponent({ name: 'RouterLink' }).exists()).toBe(true)
  })
})

const UNKNOWN_RESULTS = [
  { kind: '逾時', error: () => new RequestTimeoutError() },
  { kind: '網路中斷', error: () => new TypeError('Failed to fetch') },
  { kind: '502', error: () => new ApiError(502, null) },
  { kind: '504', error: () => new ApiError(504, null) },
]

describe('MyOrganizersPage 切換結果不明（api-request-timeout）', () => {
  const UNKNOWN_MESSAGE = '未收到切換結果，請再切換一次。'

  beforeEach(() => {
    vi.restoreAllMocks()
    pushMock.mockReset()
    applySwitchedAccessTokenMock.mockReset()
    applySwitchedAccessTokenMock.mockReturnValue(true)
    getCurrentRefreshTokenMock.mockReturnValue('current-refresh-token')
    vi.mocked(organizersApi.getMyOrganizers).mockResolvedValue([{ id: 'org-1', name: 'Approved Org', status: 'Approved' }])
    vi.mocked(organizersApi.switchOrganizerContext).mockReset()
  })

  async function switchOrganizer() {
    const wrapper = mountPage()
    await flushPromises()
    await findSwitchButtons(wrapper)[0].trigger('click')
    await flushPromises()
  }

  it.each(UNKNOWN_RESULTS)('[AWU-WRITE-UNKNOWN-004] switch_WhenResultUnknown_StaysAndAsksToSwitchAgain（$kind）', async ({ error }) => {
    const errorSpy = vi.spyOn(ElMessage, 'error')
    vi.mocked(organizersApi.switchOrganizerContext).mockRejectedValue(error())

    await switchOrganizer()

    expect(errorSpy).toHaveBeenCalledExactlyOnceWith(UNKNOWN_MESSAGE)
    expect(pushMock).not.toHaveBeenCalled()
    expect(applySwitchedAccessTokenMock).not.toHaveBeenCalled()
    expect(organizersApi.switchOrganizerContext).toHaveBeenCalledTimes(1)
  })

  it('[AWU-WRITE-UNKNOWN-004] switch_When403_KeepsExistingFailureMessage', async () => {
    const errorSpy = vi.spyOn(ElMessage, 'error')
    vi.mocked(organizersApi.switchOrganizerContext).mockRejectedValue(new ApiError(403, { status: 403, detail: '沒有權限。' }))

    await switchOrganizer()

    expect(errorSpy).toHaveBeenCalledExactlyOnceWith('沒有權限。')
  })
})
