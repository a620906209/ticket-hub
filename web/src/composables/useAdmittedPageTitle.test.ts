import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { useAdmittedPageTitle } from './useAdmittedPageTitle'

const ORIGINAL_TITLE = '售票平台'
const ADMITTED_TITLE = '輪到你了｜售票平台'

enableAutoUnmount(afterEach)

function mountTitle(initialStatus: string | null) {
  const status = ref(initialStatus)
  const isAdmissionShown = ref(initialStatus === 'Admitted')
  const wrapper = mount(
    defineComponent({
      setup: () => useAdmittedPageTitle(() => status.value, () => isAdmissionShown.value),
      template: '<p />',
    }),
  )
  async function admit(): Promise<void> {
    status.value = 'Admitted'
    isAdmissionShown.value = true
    await nextTick()
  }
  return { wrapper, status, isAdmissionShown, admit }
}

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useAdmittedPageTitle', () => {
  beforeEach(() => {
    document.title = ORIGINAL_TITLE
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('[BW-ADMISSION-TITLE-001] title_WhenAdmittedInBackground_ChangesUntilTabIsVisible', async () => {
    const { admit } = mountTitle('Waiting')
    setVisibility('hidden')
    await admit()
    expect(document.title).toBe(ADMITTED_TITLE)

    setVisibility('visible')
    expect(document.title).toBe(ORIGINAL_TITLE)
  })

  it('[BW-ADMISSION-TITLE-002] title_WhenAdmittedInForeground_StaysUnchanged', async () => {
    const { admit } = mountTitle('Waiting')
    await admit()
    expect(document.title).toBe(ORIGINAL_TITLE)

    // 之後才切到背景也不改：買家已經看過入場畫面。
    setVisibility('hidden')
    await nextTick()
    expect(document.title).toBe(ORIGINAL_TITLE)
  })

  it('[BW-ADMISSION-TITLE-003] title_WhenAdmissionEndsInBackground_Restores', async () => {
    const { status, isAdmissionShown, admit } = mountTitle('Waiting')
    setVisibility('hidden')
    await admit()
    expect(document.title).toBe(ADMITTED_TITLE)

    status.value = 'Expired'
    isAdmissionShown.value = false
    await nextTick()
    expect(document.title).toBe(ORIGINAL_TITLE)
  })

  it('[BW-ADMISSION-TITLE-003] title_WhenUnmountedInBackground_Restores', async () => {
    const { wrapper, admit } = mountTitle('Waiting')
    setVisibility('hidden')
    await admit()
    expect(document.title).toBe(ADMITTED_TITLE)

    wrapper.unmount()
    expect(document.title).toBe(ORIGINAL_TITLE)
  })

  it('title_WhenAlreadyAdmittedOnFirstLoad_StaysUnchanged', async () => {
    const { admit } = mountTitle(null)
    setVisibility('hidden')
    await admit()
    expect(document.title).toBe(ORIGINAL_TITLE)
  })

  // 模式關閉、已停售時沒有入場提示，標題也不能說輪到買家。
  it('title_WhenAdmissionPromptIsNotShown_StaysUnchanged', async () => {
    const { status } = mountTitle('Waiting')
    setVisibility('hidden')
    status.value = 'Admitted'
    await nextTick()
    expect(document.title).toBe(ORIGINAL_TITLE)
  })
})
