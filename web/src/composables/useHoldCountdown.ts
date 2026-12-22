import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const SECOND_MS = 1000

// 沒有期限或格式無法解析時回傳 null：NaN 會讓計時器以 0ms 不斷重排。
function parseDeadlineMs(heldUntilUtc: string | null): number | null {
  const deadlineMs = heldUntilUtc === null ? Number.NaN : Date.parse(heldUntilUtc)
  return Number.isNaN(deadlineMs) ? null : deadlineMs
}

// 訂單保留期限的倒數。以期限與目前時間相減，不用遞減計數，背景分頁的計時器降頻才不會累積誤差。
export function useHoldCountdown(getHeldUntilUtc: () => string | null) {
  const nowMs = ref(Date.now())
  let timer: number | null = null

  const deadlineMs = computed(() => parseDeadlineMs(getHeldUntilUtc()))
  const remainingSeconds = computed(() =>
    deadlineMs.value === null ? null : Math.max(0, Math.ceil((deadlineMs.value - nowMs.value) / SECOND_MS)),
  )
  const isExpired = computed(() => remainingSeconds.value === 0)
  const remainingText = computed(() => {
    if (remainingSeconds.value === null) return ''
    const minutes = Math.floor(remainingSeconds.value / 60)
    const seconds = remainingSeconds.value % 60
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  })

  function stopTimer(): void {
    if (timer === null) return
    window.clearTimeout(timer)
    timer = null
  }

  function updateNow(): void {
    stopTimer()
    nowMs.value = Date.now()
    if (deadlineMs.value === null || deadlineMs.value <= nowMs.value) return
    // 對齊到剩餘秒數改變的那一刻，歸零才不會因為期限不在整秒上而晚到將近 1 秒。
    const delayMs = (deadlineMs.value - nowMs.value) % SECOND_MS || SECOND_MS
    timer = window.setTimeout(updateNow, delayMs)
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') updateNow()
  }

  watch(deadlineMs, updateNow, { immediate: true })
  onMounted(() => document.addEventListener('visibilitychange', handleVisibilityChange))
  onBeforeUnmount(() => {
    stopTimer()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return { remainingText, isExpired }
}
