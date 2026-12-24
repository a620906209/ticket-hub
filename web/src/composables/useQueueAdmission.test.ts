import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { useQueueAdmission } from './useQueueAdmission'

const NOW = new Date('2030-01-01T00:00:00Z')

enableAutoUnmount(afterEach)

function expiresAfter(milliseconds: number): string {
  return new Date(NOW.getTime() + milliseconds).toISOString()
}

function mountAdmission(initialExpiresAtUtc: string | null) {
  const expiresAtUtc = ref(initialExpiresAtUtc)
  const isBusy = ref(false)
  const refetchStatus = vi.fn(async () => {})
  const wrapper = mount(
    defineComponent({
      setup() {
        const { remainingText, isElapsed } = useQueueAdmission({
          getExpiresAtUtc: () => expiresAtUtc.value,
          isBusy: () => isBusy.value,
          refetchStatus,
        })
        return { remainingText, isElapsed }
      },
      template: '<p>{{ remainingText }}|{{ isElapsed }}</p>',
    }),
  )
  return { wrapper, expiresAtUtc, isBusy, refetchStatus }
}

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useQueueAdmission', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  // 延遲 2 秒：本機時鐘略快時一歸零就查，會得到仍為 Admitted 而白白用掉唯一一次查詢；規格上限 3 秒。
  it('[BW-ADMISSION-005] refetch_WhenElapsed_QueriesOnceTwoSecondsLater', async () => {
    const { wrapper, refetchStatus } = mountAdmission(expiresAfter(1000))
    expect(wrapper.text()).toBe('00:01|false')

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toBe('00:00|true')
    await vi.advanceTimersByTimeAsync(1900)
    expect(refetchStatus).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(refetchStatus).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(refetchStatus).toHaveBeenCalledTimes(1)
  })

  // 忙碌狀態在查詢後反覆切換（例如送出失敗再送出）也不能觸發第二次查詢。
  it('[BW-ADMISSION-005] refetch_WhenBusyTogglesAfterQuery_DoesNotQueryAgain', async () => {
    const { isBusy, refetchStatus } = mountAdmission(expiresAfter(1000))
    await vi.advanceTimersByTimeAsync(3000)
    expect(refetchStatus).toHaveBeenCalledTimes(1)

    isBusy.value = true
    await nextTick()
    isBusy.value = false
    await vi.advanceTimersByTimeAsync(10_000)

    expect(refetchStatus).toHaveBeenCalledTimes(1)
  })

  it('[BW-ADMISSION-006] refetch_WhileBusy_WaitsUntilNotBusy', async () => {
    const { isBusy, refetchStatus } = mountAdmission(expiresAfter(1000))
    isBusy.value = true

    await vi.advanceTimersByTimeAsync(10_000)
    expect(refetchStatus).not.toHaveBeenCalled()

    isBusy.value = false
    await nextTick()
    expect(refetchStatus).toHaveBeenCalledTimes(1)
  })

  it('[BW-ADMISSION-006] refetch_WhenAdmissionEndsWhileBusy_DoesNotQuery', async () => {
    const { expiresAtUtc, isBusy, refetchStatus } = mountAdmission(expiresAfter(1000))
    isBusy.value = true
    await vi.advanceTimersByTimeAsync(10_000)

    expiresAtUtc.value = null
    isBusy.value = false
    await vi.advanceTimersByTimeAsync(10_000)

    expect(refetchStatus).not.toHaveBeenCalled()
  })

  it('refetch_WhenAdmittedAgainWithNewExpiry_QueriesForTheNewExpiry', async () => {
    const { expiresAtUtc, refetchStatus } = mountAdmission(expiresAfter(1000))
    await vi.advanceTimersByTimeAsync(3000)
    expect(refetchStatus).toHaveBeenCalledTimes(1)

    expiresAtUtc.value = null
    await nextTick()
    expiresAtUtc.value = expiresAfter(63_000)
    await vi.advanceTimersByTimeAsync(61_900)
    expect(refetchStatus).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(100)
    expect(refetchStatus).toHaveBeenCalledTimes(2)
  })

  // 熱門搶購模式關閉後又開啟時，同一筆入場資格會先消失再以相同的到期時間出現。
  it('[BW-ADMISSION-005] refetch_WhenSameExpiryReappears_DoesNotQueryAgain', async () => {
    const { expiresAtUtc, refetchStatus } = mountAdmission(expiresAfter(1000))
    await vi.advanceTimersByTimeAsync(3000)
    expect(refetchStatus).toHaveBeenCalledTimes(1)

    expiresAtUtc.value = null
    await nextTick()
    expiresAtUtc.value = expiresAfter(1000)
    await vi.advanceTimersByTimeAsync(10_000)

    expect(refetchStatus).toHaveBeenCalledTimes(1)
  })

  // 延遲期間換成新的到期時間，舊的計時不能用在新的資格上。
  it('refetch_WhenExpiryChangesDuringDelay_CancelsPendingQuery', async () => {
    const { wrapper, expiresAtUtc, refetchStatus } = mountAdmission(expiresAfter(1000))
    await vi.advanceTimersByTimeAsync(2000)

    expiresAtUtc.value = expiresAfter(62_000)
    await vi.advanceTimersByTimeAsync(5000)

    expect(refetchStatus).not.toHaveBeenCalled()
    expect(wrapper.text()).toBe('00:55|false')
  })

  it.each([
    { caseName: '歸零前', elapsedMs: 500 },
    { caseName: '歸零後、查詢前', elapsedMs: 2000 },
  ])('[BW-ADMISSION-009] refetch_WhenUnmounted_DoesNotQuery（$caseName）', async ({ elapsedMs }) => {
    const { wrapper, refetchStatus } = mountAdmission(expiresAfter(1000))
    await vi.advanceTimersByTimeAsync(elapsedMs)

    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(10_000)

    expect(refetchStatus).not.toHaveBeenCalled()
  })

  // 背景分頁的計時器可能整段停頓：只推進系統時間、不推進計時器來模擬。
  it.each([
    { caseName: '尚未到期', awayMs: 60_000, expected: '01:00|false', expectedQueries: 0 },
    { caseName: '已過期', awayMs: 300_000, expected: '00:00|true', expectedQueries: 1 },
  ])('[BW-ADMISSION-011] remaining_WhenTabReturnsToForeground_CorrectsImmediately（$caseName）', async ({ awayMs, expected, expectedQueries }) => {
    const { wrapper, refetchStatus } = mountAdmission(expiresAfter(120_000))
    setVisibility('hidden')
    vi.setSystemTime(new Date(NOW.getTime() + awayMs))
    expect(wrapper.text()).toBe('02:00|false')

    setVisibility('visible')
    await nextTick()
    expect(wrapper.text()).toBe(expected)

    await vi.advanceTimersByTimeAsync(3000)
    expect(refetchStatus).toHaveBeenCalledTimes(expectedQueries)
  })

  it('refetch_WhenNoExpiry_NeverQueries', async () => {
    const { wrapper, refetchStatus } = mountAdmission(null)
    await vi.advanceTimersByTimeAsync(600_000)
    expect(wrapper.text()).toBe('|false')
    expect(refetchStatus).not.toHaveBeenCalled()
  })
})
