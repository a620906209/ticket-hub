import { onBeforeUnmount, onMounted, watch } from 'vue'

const ADMITTED_PAGE_TITLE = '輪到你了｜售票平台'

// 買家切到其他分頁等待時被放行，用分頁標題提醒；正在看這個分頁時畫面已有提示，不改標題。
export function useAdmittedPageTitle(getStatus: () => string | null, isAdmissionShown: () => boolean): void {
  let originalTitle: string | null = null

  function restoreTitle(): void {
    if (originalTitle === null) return
    document.title = originalTitle
    originalTitle = null
  }

  function handleVisibilityChange(): void {
    if (document.visibilityState === 'visible') restoreTitle()
  }

  watch(getStatus, (status, previousStatus) => {
    if (previousStatus !== 'Waiting' || status !== 'Admitted') return
    if (!isAdmissionShown() || document.visibilityState !== 'hidden') return
    originalTitle = document.title
    document.title = ADMITTED_PAGE_TITLE
  })
  watch(isAdmissionShown, (isShown) => {
    if (!isShown) restoreTitle()
  })

  onMounted(() => document.addEventListener('visibilitychange', handleVisibilityChange))
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    restoreTitle()
  })
}
