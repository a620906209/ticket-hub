import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import AdminOrganizersPage from './AdminOrganizersPage.vue'
import * as organizersApi from '../../api/organizers'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'

vi.mock('../../api/organizers')

function mountPage() {
  return mount(AdminOrganizersPage, { global: { plugins: [ElementPlus] } })
}

function findButtonsByText(wrapper: ReturnType<typeof mount>, text: string) {
  return wrapper.findAll('button').filter((b) => b.text() === text)
}

const pendingOrg = { id: 'org-1', name: 'Pending Org', createdByMemberId: 'member-1', createdByDisplayName: 'Alice', createdAtUtc: '2026-01-01T00:00:00Z' }
const otherPendingOrg = { id: 'org-2', name: 'Other Org', createdByMemberId: 'member-2', createdByDisplayName: 'Bob', createdAtUtc: '2026-01-02T00:00:00Z' }

describe('AdminOrganizersPage 主辦方審核清單', () => {
  beforeEach(() => {
    vi.mocked(organizersApi.getPendingOrganizers).mockReset()
    vi.mocked(organizersApi.approveOrganizer).mockReset()
    vi.mocked(organizersApi.rejectOrganizer).mockReset()
  })

  it('[AWU-REVIEW-001] 顯示目前所有待審核的主辦方申請與申請人', async () => {
    vi.mocked(organizersApi.getPendingOrganizers).mockResolvedValue([pendingOrg, otherPendingOrg])
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('Pending Org')
    expect(wrapper.text()).toContain('Alice')
    expect(wrapper.text()).toContain('Other Org')
    expect(wrapper.text()).toContain('Bob')
  })

  it('[AWU-REVIEW-002] 點選核准後呼叫核准端點成功，重新查詢清單，該筆申請自清單移除', async () => {
    vi.mocked(organizersApi.getPendingOrganizers)
      .mockResolvedValueOnce([pendingOrg, otherPendingOrg])
      .mockResolvedValueOnce([otherPendingOrg])
    vi.mocked(organizersApi.approveOrganizer).mockResolvedValue(undefined)
    const wrapper = mountPage()
    await flushPromises()

    await findButtonsByText(wrapper, '核准')[0].trigger('click')
    await flushPromises()

    expect(organizersApi.approveOrganizer).toHaveBeenCalledTimes(1)
    expect(organizersApi.approveOrganizer).toHaveBeenCalledWith('org-1')
    expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Pending Org')
    expect(wrapper.text()).toContain('Other Org')
  })

  it('[AWU-REVIEW-003] 點選駁回後呼叫駁回端點成功，重新查詢清單，該筆申請自清單移除', async () => {
    vi.mocked(organizersApi.getPendingOrganizers)
      .mockResolvedValueOnce([pendingOrg, otherPendingOrg])
      .mockResolvedValueOnce([otherPendingOrg])
    vi.mocked(organizersApi.rejectOrganizer).mockResolvedValue(undefined)
    const wrapper = mountPage()
    await flushPromises()

    await findButtonsByText(wrapper, '駁回')[0].trigger('click')
    await flushPromises()

    expect(organizersApi.rejectOrganizer).toHaveBeenCalledTimes(1)
    expect(organizersApi.rejectOrganizer).toHaveBeenCalledWith('org-1')
    // 避免兩個按鈕綁錯：駁回不得觸發核准端點。
    expect(organizersApi.approveOrganizer).not.toHaveBeenCalled()
    expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Pending Org')
    expect(wrapper.text()).toContain('Other Org')
  })
})

const UNKNOWN_RESULTS = [
  { kind: '逾時', error: () => new RequestTimeoutError() },
  { kind: '網路中斷', error: () => new TypeError('Failed to fetch') },
  { kind: '502', error: () => new ApiError(502, null) },
  { kind: '504', error: () => new ApiError(504, null) },
]

const REVIEW_ACTIONS = [
  { button: '核准', api: 'approveOrganizer' as const },
  { button: '駁回', api: 'rejectOrganizer' as const },
]

describe('AdminOrganizersPage 審核結果不明（api-request-timeout）', () => {
  const UNKNOWN_MESSAGE = '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。'

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(organizersApi.getPendingOrganizers).mockReset()
    vi.mocked(organizersApi.approveOrganizer).mockReset()
    vi.mocked(organizersApi.rejectOrganizer).mockReset()
  })

  async function review(button: string) {
    const wrapper = mountPage()
    await flushPromises()
    await findButtonsByText(wrapper, button)[0].trigger('click')
    await flushPromises()
    return wrapper
  }

  describe.each(REVIEW_ACTIONS)('$button', ({ button, api }) => {
    it.each(UNKNOWN_RESULTS)('[AWU-WRITE-UNKNOWN-003] review_WhenResultUnknown_ReloadsListThenWarns（$kind）', async ({ error }) => {
      const warningSpy = vi.spyOn(ElMessage, 'warning')
      const errorSpy = vi.spyOn(ElMessage, 'error')
      vi.mocked(organizersApi.getPendingOrganizers)
        .mockResolvedValueOnce([pendingOrg, otherPendingOrg])
        .mockResolvedValueOnce([otherPendingOrg])
      vi.mocked(organizersApi[api]).mockRejectedValue(error())

      const wrapper = await review(button)

      expect(warningSpy).toHaveBeenCalledExactlyOnceWith(UNKNOWN_MESSAGE)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).not.toContain('Pending Org')
      expect(organizersApi[api]).toHaveBeenCalledTimes(1)
    })

    it('[AWU-WRITE-UNKNOWN-005] review_WhenResultUnknownAndReloadFails_AsksToReloadPage', async () => {
      const warningSpy = vi.spyOn(ElMessage, 'warning')
      vi.mocked(organizersApi.getPendingOrganizers)
        .mockResolvedValueOnce([pendingOrg])
        .mockRejectedValueOnce(new ApiError(500, { status: 500, detail: '清單查詢失敗。' }))
      vi.mocked(organizersApi[api]).mockRejectedValue(new ApiError(504, null))

      const wrapper = await review(button)

      // 清單沒有更新成功，不能請使用者「依最新清單」確認。
      expect(warningSpy).toHaveBeenCalledExactlyOnceWith(
        '未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。',
      )
      expect(wrapper.find('.el-alert').text()).toContain('清單查詢失敗。')
      expect(wrapper.text()).toContain('Pending Org')
      expect(organizersApi[api]).toHaveBeenCalledTimes(1)
    })

    it('[AWU-WRITE-UNKNOWN-003] review_When409_KeepsExistingFailureMessage', async () => {
      const warningSpy = vi.spyOn(ElMessage, 'warning')
      const errorSpy = vi.spyOn(ElMessage, 'error')
      vi.mocked(organizersApi.getPendingOrganizers).mockResolvedValue([pendingOrg])
      vi.mocked(organizersApi[api]).mockRejectedValue(new ApiError(409, { status: 409, detail: '申請已處理。' }))

      await review(button)

      expect(errorSpy).toHaveBeenCalledExactlyOnceWith('申請已處理。')
      expect(warningSpy).not.toHaveBeenCalled()
      expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(1)
    })
  })
})
