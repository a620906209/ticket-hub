import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import OrganizerApplyPage from './OrganizerApplyPage.vue'
import * as organizersApi from '../../api/organizers'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'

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
  return mount(OrganizerApplyPage, {
    global: { plugins: [ElementPlus] },
  })
}

describe('OrganizerApplyPage 申請建立主辦方', () => {
  beforeEach(() => {
    pushMock.mockReset()
    applySwitchedAccessTokenMock.mockReset()
    getCurrentRefreshTokenMock.mockReset()
    getCurrentRefreshTokenMock.mockReturnValue('current-refresh-token')
    vi.mocked(organizersApi.applyForOrganizer).mockReset()
    vi.mocked(organizersApi.switchOrganizerContext).mockReset()
  })

  // AWU-APPLY-001
  it('填寫有效名稱送出，呼叫申請端點成功', async () => {
    vi.mocked(organizersApi.applyForOrganizer).mockResolvedValue({ id: 'org-1' })
    vi.mocked(organizersApi.switchOrganizerContext).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = mountPage()

    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(organizersApi.applyForOrganizer).toHaveBeenCalledWith('My Organizer')
  })

  // AWU-APPLY-003
  it('名稱留空送出，顯示驗證錯誤，不呼叫申請端點', async () => {
    const wrapper = mountPage()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(organizersApi.applyForOrganizer).not.toHaveBeenCalled()
  })

  // AWU-APPLY-002：申請成功後自動切換，因 Pending 被拒絕（狀態衝突）
  it('申請成功後自動切換因 Pending 被拒絕，仍顯示已送出並導向清單頁，不顯示錯誤', async () => {
    vi.mocked(organizersApi.applyForOrganizer).mockResolvedValue({ id: 'org-1' })
    vi.mocked(organizersApi.switchOrganizerContext).mockRejectedValue(new ApiError(409, { status: 409, title: 'Conflict' }))
    const wrapper = mountPage()

    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(organizersApi.switchOrganizerContext).toHaveBeenCalledWith('org-1', expect.any(Function))
    const [, getRefreshToken] = vi.mocked(organizersApi.switchOrganizerContext).mock.calls[0]
    expect(getRefreshToken()).toBe('current-refresh-token')
    expect(applySwitchedAccessTokenMock).not.toHaveBeenCalled()
    expect(pushMock).toHaveBeenCalledWith({ name: 'my-organizers' })
    expect(wrapper.find('.el-alert').exists()).toBe(false)
  })

  it('[AWU-LIST-008] 自動切換的結果未套用時不提示，依既有流程完成', async () => {
    const warningSpy = vi.spyOn(ElMessage, 'warning')
    applySwitchedAccessTokenMock.mockReturnValue(false)
    vi.mocked(organizersApi.applyForOrganizer).mockResolvedValue({ id: 'org-1' })
    vi.mocked(organizersApi.switchOrganizerContext).mockResolvedValue({ accessToken: 'new-access-token' })
    const wrapper = mountPage()

    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(applySwitchedAccessTokenMock).toHaveBeenCalledWith('new-access-token')
    expect(warningSpy).not.toHaveBeenCalled()
    expect(pushMock).toHaveBeenCalledWith({ name: 'my-organizers' })
    expect(wrapper.find('.el-alert').exists()).toBe(false)
    warningSpy.mockRestore()
  })

  // AWU-APPLY-004：自動切換因非預期原因（網路逾時／5xx）失敗
  it('申請成功後自動切換因非預期錯誤失敗，仍顯示已送出並導向清單頁，不顯示錯誤', async () => {
    vi.mocked(organizersApi.applyForOrganizer).mockResolvedValue({ id: 'org-1' })
    vi.mocked(organizersApi.switchOrganizerContext).mockRejectedValue(new Error('network timeout'))
    const wrapper = mountPage()

    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ name: 'my-organizers' })
    expect(wrapper.find('.el-alert').exists()).toBe(false)
  })
})

const UNKNOWN_RESULTS = [
  { kind: '逾時', error: () => new RequestTimeoutError() },
  { kind: '網路中斷', error: () => new TypeError('Failed to fetch') },
  { kind: '502', error: () => new ApiError(502, null) },
  { kind: '504', error: () => new ApiError(504, null) },
]

describe('OrganizerApplyPage 申請結果不明（api-request-timeout）', () => {
  const UNKNOWN_MESSAGE = '未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申請。'

  beforeEach(() => {
    pushMock.mockReset()
    getCurrentRefreshTokenMock.mockReturnValue('current-refresh-token')
    vi.mocked(organizersApi.applyForOrganizer).mockReset()
    vi.mocked(organizersApi.switchOrganizerContext).mockReset()
  })

  async function submitName() {
    const wrapper = mountPage()
    await wrapper.find('input').setValue('My Organizer')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return wrapper
  }

  it.each(UNKNOWN_RESULTS)('[AWU-WRITE-UNKNOWN-002] apply_WhenResultUnknown_KeepsNameAndDoesNotSwitch（$kind）', async ({ error }) => {
    vi.mocked(organizersApi.applyForOrganizer).mockRejectedValue(error())

    const wrapper = await submitName()

    expect(wrapper.find('.el-alert').text()).toContain(UNKNOWN_MESSAGE)
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('My Organizer')
    expect(pushMock).not.toHaveBeenCalled()
    expect(organizersApi.switchOrganizerContext).not.toHaveBeenCalled()
    expect(organizersApi.applyForOrganizer).toHaveBeenCalledTimes(1)
  })

  it('[AWU-WRITE-UNKNOWN-002] apply_When500_KeepsExistingFailureMessage', async () => {
    vi.mocked(organizersApi.applyForOrganizer).mockRejectedValue(new ApiError(500, { status: 500, detail: '伺服器錯誤。' }))

    const wrapper = await submitName()

    expect(wrapper.find('.el-alert').text()).toContain('伺服器錯誤。')
    expect(wrapper.text()).not.toContain(UNKNOWN_MESSAGE)
  })
})
