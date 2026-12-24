import { onBeforeUnmount, ref, watch } from 'vue'
import { useHoldCountdown } from './useHoldCountdown'

// 本機時鐘略快時，一歸零就查會得到仍為 Admitted，而每個到期時間只自動查一次；規格上限為 3 秒。
const EXPIRY_REFETCH_DELAY_MS = 2000

interface QueueAdmissionOptions {
  // 沒有入場資格、不適用倒數時回傳 null。
  getExpiresAtUtc: () => string | null
  isBusy: () => boolean
  refetchStatus: () => Promise<void>
}

// 排隊入場資格的倒數，歸零後向伺服器查詢一次；資格是否逾時由伺服器決定，這裡不判定。
export function useQueueAdmission({ getExpiresAtUtc, isBusy, refetchStatus }: QueueAdmissionOptions) {
  const { remainingText, isExpired: isElapsed } = useHoldCountdown(getExpiresAtUtc)
  const isDelayOver = ref(false)
  let refetchTimer: number | null = null
  let refetchedExpiresAtUtc: string | null = null

  function cancelRefetch(): void {
    if (refetchTimer !== null) window.clearTimeout(refetchTimer)
    refetchTimer = null
    isDelayOver.value = false
  }

  watch(
    [getExpiresAtUtc, isElapsed],
    ([expiresAtUtc, hasElapsed]) => {
      cancelRefetch()
      if (!hasElapsed || expiresAtUtc === refetchedExpiresAtUtc) return
      refetchTimer = window.setTimeout(() => {
        isDelayOver.value = true
      }, EXPIRY_REFETCH_DELAY_MS)
    },
    { immediate: true },
  )

  // 忙碌時先不查，結束後仍要查這一次，所以到真正送出查詢時才記為已查。
  watch(
    () => isDelayOver.value && !isBusy(),
    (canRefetch) => {
      if (!canRefetch) return
      refetchedExpiresAtUtc = getExpiresAtUtc()
      cancelRefetch()
      void refetchStatus()
    },
  )

  onBeforeUnmount(cancelRefetch)

  return { remainingText, isElapsed }
}
