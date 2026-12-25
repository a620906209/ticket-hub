import { ref, watch, type Ref } from 'vue'
import type { QueueStatus } from '../types/apiResponses'

/** 排隊狀態每 5 秒查一次；每次都朗讀會讓螢幕閱讀器幾乎沒有空檔念其他內容。 */
const MIN_ANNOUNCEMENT_INTERVAL_MS = 30_000

/**
 * 等待人數的朗讀文字：開始等待時立即更新，之後最多每 30 秒更新一次；不在等待中時為空字串。
 * 畫面上的人數仍隨每次查詢更新，不受此間隔影響。
 */
export function useQueueWaitingAnnouncement(
  getQueueStatus: () => QueueStatus | null,
  isWaiting: () => boolean,
): Ref<string> {
  const announcement = ref('')
  let lastAnnouncedAtMs = 0

  watch(
    [getQueueStatus, isWaiting],
    () => {
      if (!isWaiting()) {
        announcement.value = ''
        return
      }
      // 用單調時鐘：系統時間被往回調整時，以時刻相減會讓朗讀長時間停止更新。
      const nowMs = performance.now()
      if (announcement.value !== '' && nowMs - lastAnnouncedAtMs < MIN_ANNOUNCEMENT_INTERVAL_MS) return
      const waitingCount = getQueueStatus()?.waitingCount ?? null
      announcement.value = waitingCount === null ? '排隊中' : `排隊中，目前前方還有 ${waitingCount} 人等待`
      lastAnnouncedAtMs = nowMs
    },
    { immediate: true },
  )

  return announcement
}
