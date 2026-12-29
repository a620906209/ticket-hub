import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, onBeforeUnmount } from 'vue'
import { mount } from '@vue/test-utils'

// 沒卸載的元件會留下計時器，在測試環境拆除後才觸發，讓所有測試都通過的 CI 仍以失敗結束。
// 卸載發生在案例結束後，只能由下一個案例觀察，兩個案例須依序一起執行，所以不參與亂序。
describe('sharedSetup', { shuffle: false }, () => {
  const onUnmount = vi.fn()

  it('sharedSetup_WhenTestLeavesComponentMounted_KeepsItMountedDuringTest', () => {
    mount(defineComponent({ setup: () => (onBeforeUnmount(onUnmount), () => h('div')) }))
    expect(onUnmount).not.toHaveBeenCalled()
  })

  it('sharedSetup_AfterPreviousTestEnds_HasUnmountedItsComponent', () => {
    expect(onUnmount).toHaveBeenCalledTimes(1)
  })
})
