import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import AdminOrganizersPage from './AdminOrganizersPage.vue'
import * as organizersApi from '../../api/organizers'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { PendingOrganizer } from '../../types/apiResponses'

vi.mock('../../api/organizers')

function mountPage() {
  return mount(AdminOrganizersPage, { global: { plugins: [ElementPlus] } })
}

function findButtonsByText(wrapper: ReturnType<typeof mount>, text: string) {
  return wrapper.findAll('button').filter((b) => b.text() === text)
}

const pendingOrg = { id: 'org-1', name: 'Pending Org', createdByMemberId: 'member-1', createdByDisplayName: 'Alice', createdAtUtc: '2026-01-01T00:00:00Z' }
const otherPendingOrg = { id: 'org-2', name: 'Other Org', createdByMemberId: 'member-2', createdByDisplayName: 'Bob', createdAtUtc: '2026-01-02T00:00:00Z' }
const thirdPendingOrg = { id: 'org-3', name: 'Third Org', createdByMemberId: 'member-3', createdByDisplayName: 'Carol', createdAtUtc: '2026-01-03T00:00:00Z' }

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

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('AdminOrganizersPage 清單查詢重疊', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(organizersApi.getPendingOrganizers).mockReset()
    vi.mocked(organizersApi.approveOrganizer).mockReset()
    vi.mocked(organizersApi.rejectOrganizer).mockReset()
  })

  // 連續核准兩筆，讓兩次重新查詢同時進行中；有傳入錯誤時，第一筆核准以該錯誤失敗。
  async function approveBothWithOverlappingReloads(firstApprovalError?: Error) {
    const earlierReload = createDeferred<PendingOrganizer[]>()
    const laterReload = createDeferred<PendingOrganizer[]>()
    const secondApproval = createDeferred<void>()
    vi.mocked(organizersApi.getPendingOrganizers)
      .mockResolvedValueOnce([pendingOrg, otherPendingOrg])
      .mockReturnValueOnce(earlierReload.promise)
      .mockReturnValueOnce(laterReload.promise)
    vi.mocked(organizersApi.approveOrganizer)
      .mockImplementationOnce(async () => {
        if (firstApprovalError) throw firstApprovalError
      })
      .mockReturnValueOnce(secondApproval.promise)
    const wrapper = mountPage()
    await flushPromises()

    const approveButtons = findButtonsByText(wrapper, '核准')
    void approveButtons[0].trigger('click')
    void approveButtons[1].trigger('click')
    await flushPromises()
    secondApproval.resolve()
    await flushPromises()
    expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(3)
    return { wrapper, earlierReload, laterReload }
  }

  it('[AWU-REVIEW-002] loadPending_WhenEarlierResponseArrivesLast_KeepsLatestList', async () => {
    const { wrapper, earlierReload, laterReload } = await approveBothWithOverlappingReloads()

    laterReload.resolve([])
    await flushPromises()
    earlierReload.resolve([otherPendingOrg])
    await flushPromises()

    // 第二筆已核准，不得因較早的查詢晚到而重新出現。
    expect(wrapper.text()).not.toContain('Other Org')
    expect(wrapper.text()).toContain('目前沒有待審核的主辦方申請。')
  })

  it('[AWU-REVIEW-002] loadPending_WhenEarlierResponseArrivesFirst_KeepsLoadingUntilLatestArrives', async () => {
    const { wrapper, earlierReload, laterReload } = await approveBothWithOverlappingReloads()

    earlierReload.resolve([otherPendingOrg])
    await flushPromises()

    expect(wrapper.find('.el-skeleton').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Other Org')

    laterReload.resolve([])
    await flushPromises()
    expect(wrapper.find('.el-skeleton').exists()).toBe(false)
    expect(wrapper.text()).toContain('目前沒有待審核的主辦方申請。')
  })

  it('[AWU-REVIEW-002] loadPending_WhenEarlierRequestFailsLast_DoesNotShowError', async () => {
    const { wrapper, earlierReload, laterReload } = await approveBothWithOverlappingReloads()

    laterReload.resolve([])
    await flushPromises()
    earlierReload.reject(new ApiError(500, { status: 500, detail: '清單查詢失敗。' }))
    await flushPromises()

    expect(wrapper.find('.el-alert').exists()).toBe(false)
  })

  it('[AWU-WRITE-UNKNOWN-005] review_WhenReloadSupersededByFailedReload_AsksToReloadPage', async () => {
    const warningSpy = vi.spyOn(ElMessage, 'warning')
    const { wrapper, earlierReload, laterReload } = await approveBothWithOverlappingReloads(
      new RequestTimeoutError(),
    )

    earlierReload.resolve([otherPendingOrg])
    await flushPromises()
    // 畫面上的清單由較新的查詢決定，結果出來前不能先說「依最新清單」。
    expect(warningSpy).not.toHaveBeenCalled()

    laterReload.reject(new ApiError(500, { status: 500, detail: '清單查詢失敗。' }))
    await flushPromises()
    expect(warningSpy).toHaveBeenCalledExactlyOnceWith(
      '未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。',
    )
    expect(wrapper.find('.el-alert').text()).toContain('清單查詢失敗。')
  })

  it('[AWU-WRITE-UNKNOWN-003] review_WhenFailedReloadSupersededBySuccessfulReload_AsksToCheckLatestList', async () => {
    const warningSpy = vi.spyOn(ElMessage, 'warning')
    const { earlierReload, laterReload } = await approveBothWithOverlappingReloads(
      new RequestTimeoutError(),
    )

    earlierReload.reject(new ApiError(500, { status: 500, detail: '清單查詢失敗。' }))
    await flushPromises()
    // 較新的查詢還沒有結果，此時不知道畫面會不會是最新清單。
    expect(warningSpy).not.toHaveBeenCalled()

    laterReload.resolve([pendingOrg])
    await flushPromises()

    expect(warningSpy).toHaveBeenCalledExactlyOnceWith(
      '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。',
    )
  })

  // 連續核准三筆，讓三次重新查詢同時進行中；有傳入錯誤時，第一筆核准以該錯誤失敗。
  async function approveThreeWithOverlappingReloads(firstApprovalError?: Error) {
    const reloads = [1, 2, 3].map(() => createDeferred<PendingOrganizer[]>())
    const laterApprovals = [2, 3].map(() => createDeferred<void>())
    vi.mocked(organizersApi.getPendingOrganizers).mockResolvedValueOnce([pendingOrg, otherPendingOrg, thirdPendingOrg])
    for (const reload of reloads) vi.mocked(organizersApi.getPendingOrganizers).mockReturnValueOnce(reload.promise)
    vi.mocked(organizersApi.approveOrganizer).mockImplementationOnce(async () => {
      if (firstApprovalError) throw firstApprovalError
    })
    for (const approval of laterApprovals) vi.mocked(organizersApi.approveOrganizer).mockReturnValueOnce(approval.promise)
    const wrapper = mountPage()
    await flushPromises()

    for (const approveButton of findButtonsByText(wrapper, '核准')) void approveButton.trigger('click')
    await flushPromises()
    for (const approval of laterApprovals) {
      approval.resolve()
      await flushPromises()
    }
    expect(organizersApi.getPendingOrganizers).toHaveBeenCalledTimes(4)
    return { wrapper, reloads }
  }

  it('[AWU-REVIEW-002] loadPending_WhenThreeRequestsOverlap_KeepsOnlyLatestList', async () => {
    const { wrapper, reloads } = await approveThreeWithOverlappingReloads()

    // 中間那次不是最早也不是最新，同樣不得結束載入或寫入清單。
    reloads[1].resolve([thirdPendingOrg])
    await flushPromises()
    expect(wrapper.find('.el-skeleton').exists()).toBe(true)

    reloads[2].resolve([])
    await flushPromises()
    reloads[0].resolve([otherPendingOrg, thirdPendingOrg])
    await flushPromises()

    expect(wrapper.find('.el-skeleton').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Other Org')
    expect(wrapper.text()).not.toContain('Third Org')
    expect(wrapper.text()).toContain('目前沒有待審核的主辦方申請。')
  })

  it('[AWU-WRITE-UNKNOWN-005] review_WhenThreeReloadsOverlapAndLatestFails_AsksToReloadPageOnce', async () => {
    const warningSpy = vi.spyOn(ElMessage, 'warning')
    const { reloads } = await approveThreeWithOverlappingReloads(new RequestTimeoutError())

    reloads[0].resolve([otherPendingOrg, thirdPendingOrg])
    await flushPromises()
    reloads[1].resolve([thirdPendingOrg])
    await flushPromises()
    expect(warningSpy).not.toHaveBeenCalled()

    reloads[2].reject(new ApiError(500, { status: 500, detail: '清單查詢失敗。' }))
    await flushPromises()
    expect(warningSpy).toHaveBeenCalledExactlyOnceWith(
      '未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。',
    )
  })
})

describe('AdminOrganizersPage 同時審核多筆時的按鈕狀態', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(organizersApi.getPendingOrganizers).mockReset()
    vi.mocked(organizersApi.approveOrganizer).mockReset()
    vi.mocked(organizersApi.rejectOrganizer).mockReset()
  })

  function areRowButtonsDisabled(wrapper: ReturnType<typeof mount>, organizerName: string) {
    const row = wrapper.findAll('.el-table__body tr').find((tableRow) => tableRow.text().includes(organizerName))!
    return row.findAll('button').map((button) => button.attributes('disabled') !== undefined)
  }

  describe.each([
    { ...REVIEW_ACTIONS[0], scenario: 'AWU-REVIEW-002' },
    { ...REVIEW_ACTIONS[1], scenario: 'AWU-REVIEW-003' },
  ])('$button', ({ button, api, scenario }) => {
    async function reviewBoth() {
      const firstReview = createDeferred<void>()
      const secondReview = createDeferred<void>()
      vi.mocked(organizersApi[api])
        .mockReturnValueOnce(firstReview.promise)
        .mockReturnValueOnce(secondReview.promise)
      const wrapper = mountPage()
      await flushPromises()
      const reviewButtons = findButtonsByText(wrapper, button)
      await reviewButtons[0].trigger('click')
      await reviewButtons[1].trigger('click')
      return { wrapper, firstReview, secondReview }
    }

    it(`[${scenario}] review_WhenAnotherRowIsReviewed_KeepsBothRowsDisabledUntilEachFinishes`, async () => {
      vi.spyOn(ElMessage, 'error')
      vi.mocked(organizersApi.getPendingOrganizers).mockResolvedValue([pendingOrg, otherPendingOrg])
      const { wrapper, firstReview } = await reviewBoth()

      expect(areRowButtonsDisabled(wrapper, 'Pending Org')).toEqual([true, true])
      expect(areRowButtonsDisabled(wrapper, 'Other Org')).toEqual([true, true])

      // 409 不會重新查詢清單，兩列都留在畫面上，才看得出只有結束的那一列恢復。
      firstReview.reject(new ApiError(409, { status: 409, detail: '申請已處理。' }))
      await flushPromises()
      expect(areRowButtonsDisabled(wrapper, 'Pending Org')).toEqual([false, false])
      expect(areRowButtonsDisabled(wrapper, 'Other Org')).toEqual([true, true])
    })

    it(`[${scenario}] review_WhenOtherRowFinishesAndListReloads_KeepsPendingRowDisabled`, async () => {
      vi.mocked(organizersApi.getPendingOrganizers)
        .mockResolvedValueOnce([pendingOrg, otherPendingOrg])
        .mockResolvedValueOnce([otherPendingOrg])
      const { wrapper, firstReview } = await reviewBoth()

      firstReview.resolve()
      await flushPromises()

      // 第二筆的審核還沒有結果，清單重新顯示後仍不得重複送出。
      expect(wrapper.text()).not.toContain('Pending Org')
      expect(areRowButtonsDisabled(wrapper, 'Other Org')).toEqual([true, true])
      await findButtonsByText(wrapper, button)[0].trigger('click')
      expect(organizersApi[api]).toHaveBeenCalledTimes(2)
    })
  })
})
