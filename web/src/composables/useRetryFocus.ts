import { nextTick } from 'vue'

export function useRetryFocus() {
  let latestSequence = 0

  // 重試按鈕在查詢期間會消失或停用，焦點會掉到 body；鍵盤與讀屏使用者需要被帶到重試的結果上
  async function retryWithFocus(
    event: Event,
    retry: () => Promise<unknown>,
    getTarget: () => HTMLElement | null | undefined,
  ): Promise<void> {
    const sequence = ++latestSequence
    // currentTarget 只在事件派送期間有值，須在任何 await 之前讀取
    const wasFocused = document.activeElement === event.currentTarget
    await retry()
    await nextTick()
    // 使用者在等待期間移到別處，或另一個較晚的重試已接手時，不搶走焦點
    if (!wasFocused || sequence !== latestSequence || document.activeElement !== document.body) return
    getTarget()?.focus({ preventScroll: true })
  }

  return { retryWithFocus }
}
