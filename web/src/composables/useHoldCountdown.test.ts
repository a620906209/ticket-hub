import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { useHoldCountdown } from './useHoldCountdown'

const NOW = new Date('2030-01-01T00:00:00Z')

enableAutoUnmount(afterEach)

function heldUntilAfter(milliseconds: number): string {
  return new Date(NOW.getTime() + milliseconds).toISOString()
}

function mountCountdown(initialHeldUntilUtc: string | null) {
  const heldUntilUtc = ref(initialHeldUntilUtc)
  const wrapper = mount(
    defineComponent({
      setup: () => useHoldCountdown(() => heldUntilUtc.value),
      template: '<p>{{ remainingText }}|{{ isExpired }}</p>',
    }),
  )
  return { wrapper, heldUntilUtc }
}

describe('useHoldCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('[BW-PAY-REMINDER-001] remaining_EverySecond_CountsDownFromHeldUntil', async () => {
    const { wrapper } = mountCountdown(heldUntilAfter(9 * 60_000 + 30_000))
    expect(wrapper.text()).toBe('09:30|false')

    await vi.advanceTimersByTimeAsync(1000)

    expect(wrapper.text()).toBe('09:29|false')
  })

  it.each([
    { when: '超過 60 分鐘', milliseconds: 75 * 60_000 + 5_000, expected: '75:05|false' },
    { when: '不足 1 秒', milliseconds: 1, expected: '00:01|false' },
    { when: '剛好到期', milliseconds: 0, expected: '00:00|true' },
    { when: '期限已過', milliseconds: -5_000, expected: '00:00|true' },
  ])('[BW-PAY-REMINDER-001] remaining_AtBoundaries_IsFormattedAndNeverNegative（$when）', ({ milliseconds, expected }) => {
    expect(mountCountdown(heldUntilAfter(milliseconds)).wrapper.text()).toBe(expected)
  })

  // 期限很少剛好落在整秒上；若固定每 1000ms 更新，歸零會晚到將近 1 秒。
  it('isExpired_WhenDeadlineIsNotOnWholeSecond_TurnsTrueExactlyAtDeadline', async () => {
    const { wrapper } = mountCountdown(heldUntilAfter(1300))

    await vi.advanceTimersByTimeAsync(1299)
    expect(wrapper.text()).toBe('00:01|false')

    await vi.advanceTimersByTimeAsync(1)
    expect(wrapper.text()).toBe('00:00|true')
  })

  it('isExpired_AfterDeadline_StopsTimer', async () => {
    const { wrapper } = mountCountdown(heldUntilAfter(1000))
    expect(vi.getTimerCount()).toBe(1)

    await vi.advanceTimersByTimeAsync(1000)

    expect(wrapper.text()).toBe('00:00|true')
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([{ heldUntilUtc: null }, { heldUntilUtc: 'not-a-date' }])(
    'heldUntil_WhenNoValidDeadline_DoesNotStartTimer（$heldUntilUtc）',
    ({ heldUntilUtc }) => {
      const { wrapper } = mountCountdown(heldUntilUtc)

      expect(wrapper.text()).toBe('|false')
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  // 背景分頁的計時器會被瀏覽器降頻：只改系統時間、不推進計時器，模擬回到前景那一刻。
  it('[BW-PAY-REMINDER-004] visibilityChange_WhenBackToForeground_CorrectsImmediately', async () => {
    const { wrapper } = mountCountdown(heldUntilAfter(10 * 60_000))
    expect(wrapper.text()).toBe('10:00|false')

    vi.setSystemTime(NOW.getTime() + 3 * 60_000)
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()

    expect(wrapper.text()).toBe('07:00|false')
    expect(vi.getTimerCount()).toBe(1)
  })

  it('[BW-PAY-REMINDER-005] heldUntilChanged_RestartsForNewDeadline', async () => {
    const { wrapper, heldUntilUtc } = mountCountdown(heldUntilAfter(1000))
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toBe('00:00|true')

    heldUntilUtc.value = heldUntilAfter(61_000)
    await nextTick()
    expect(wrapper.text()).toBe('01:00|false')

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toBe('00:59|false')
    expect(vi.getTimerCount()).toBe(1)
  })

  it('[BW-PAY-REMINDER-005] unmount_StopsTimerAndListener', () => {
    const addListener = vi.spyOn(document, 'addEventListener')
    const removeListener = vi.spyOn(document, 'removeEventListener')
    const { wrapper } = mountCountdown(heldUntilAfter(60_000))
    expect(vi.getTimerCount()).toBe(1)
    const registered = addListener.mock.calls.find(([type]) => type === 'visibilitychange')

    wrapper.unmount()

    expect(vi.getTimerCount()).toBe(0)
    expect(registered).toBeDefined()
    expect(removeListener).toHaveBeenCalledWith('visibilitychange', registered![1])
  })
})
