import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus, { ElMessage, ElMessageBox } from 'element-plus'
import VenueCreateDialog from './VenueCreateDialog.vue'
import * as adminApi from '../../api/admin'
import { ApiError } from '../../api/httpClient'
import { addBatch, addManualRow, clickButton, fillField, findVisibleButton, invalidSeatContents } from './seatMapTestActions'

vi.mock('../../api/admin')
enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.restoreAllMocks()
  // 真的提示會在 3 秒後自行關閉並播放離場動畫，它不屬於掛載的元件、卸載清不掉；測試環境先拆除時就成為未處理例外。
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }))
  vi.mocked(adminApi.createVenue).mockReset()
  vi.mocked(adminApi.createVenue).mockResolvedValue({ id: 'venue-new' })
  vi.mocked(adminApi.createSeatMap).mockReset()
  vi.mocked(adminApi.createSeatMap).mockResolvedValue({ id: 'seatmap-new' })
})

function mountDialog(): VueWrapper {
  const wrapper: VueWrapper = mount(VenueCreateDialog, {
    attachTo: document.body,
    props: {
      modelValue: true,
      'onUpdate:modelValue': (value: boolean) => wrapper.setProps({ modelValue: value } as never),
    },
    // el-dialog 在離場過場結束後才回報 update:modelValue，不能用 VTU 預設的過場替身
    global: { plugins: [ElementPlus], stubs: { transition: false } },
  })
  return wrapper
}

// 離場過場是非同步的，「沒有關閉」要等過場有機會跑完才能判定
const waitForTransition = () => new Promise((resolve) => setTimeout(resolve, 100))
const isOpen = (wrapper: VueWrapper) => wrapper.find<HTMLElement>('.el-overlay').element.style.display !== 'none'
const stepText = (wrapper: VueWrapper) => wrapper.find('[aria-current="step"]').text()
const nameValue = (wrapper: VueWrapper) => (wrapper.find('.venue-name-step input').element as HTMLInputElement).value
const totalText = (wrapper: VueWrapper) => wrapper.find('.seat-total').text()

async function goToSeatStep(name = '場館 A'): Promise<VueWrapper> {
  const wrapper = mountDialog()
  await flushPromises()
  await fillField(wrapper, '場館名稱', name)
  await submitNameStep(wrapper)
  return wrapper
}

async function submitNameStep(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('.venue-name-step').trigger('submit')
  await flushPromises()
}

async function closeDialog(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('.el-dialog__headerbtn').trigger('click')
  await flushPromises()
}

async function expectClosedByUser(wrapper: VueWrapper): Promise<void> {
  await closeDialog(wrapper)
  await vi.waitFor(() => expect(wrapper.props()).toMatchObject({ modelValue: false }))
  await flushPromises()
}

async function goToSeatStepWithBatch(): Promise<VueWrapper> {
  const wrapper = await goToSeatStep()
  await addBatch(wrapper, 'A', 1, 2)
  return wrapper
}

const seats = [{ zoneCode: 'A', seatNumber: '1' }, { zoneCode: 'A', seatNumber: '2' }]

// 首個案例含 Element Plus 對話框的首次渲染，全套測試高負載時超過預設 5 秒
describe('VenueCreateDialog 兩步驟', { timeout: 30_000 }, () => {
  it('[AWU-VENUE-WIZARD-001] 依序建立場館與座位圖後關閉，通知刷新並選定', async () => {
    const wrapper = await goToSeatStepWithBatch()
    expect(stepText(wrapper)).toContain('座位圖')

    await clickButton(wrapper, '建立')

    expect(adminApi.createVenue).toHaveBeenCalledWith('場館 A')
    expect(adminApi.createSeatMap).toHaveBeenCalledWith('venue-new', seats)
    expect(wrapper.emitted('venue-created')).toHaveLength(1)
    expect(wrapper.emitted('completed')).toEqual([['venue-new']])
    expect(wrapper.emitted('needs-refresh')).toBeUndefined()
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it.each([
    { name: '   ', reason: '請輸入場館名稱' },
    { name: 'a'.repeat(201), reason: '場館名稱長度不可超過 200 字' },
  ])('[AWU-VENUE-WIZARD-002] 名稱無效時停在第一步 ($reason)', async ({ name, reason }) => {
    const wrapper = await goToSeatStep(name)

    expect(stepText(wrapper)).toContain('場館名稱')
    // el-form-item 的錯誤訊息有 100ms debounce
    await vi.waitFor(() => expect(wrapper.text()).toContain(reason))
    expect(adminApi.createVenue).not.toHaveBeenCalled()
  })

  it('名稱剛好 200 字可進入第二步', async () => {
    const wrapper = await goToSeatStep('a'.repeat(200))

    expect(stepText(wrapper)).toContain('座位圖')
  })

  it('[AWU-VENUE-WIZARD-003] 返回上一步修改名稱後，已加入的批次仍在', async () => {
    const wrapper = await goToSeatStepWithBatch()

    await clickButton(wrapper, '上一步')
    await fillField(wrapper, '場館名稱', '場館 B')
    await submitNameStep(wrapper)

    expect(totalText(wrapper)).toBe('總席數：2')
    expect(adminApi.createVenue).not.toHaveBeenCalled()
  })

  it('[AWU-VENUE-WIZARD-004] 場館建立失敗時保留輸入且不建立座位圖，可再次送出', async () => {
    vi.mocked(adminApi.createVenue).mockRejectedValueOnce(new ApiError(400, { detail: '名稱不合法' }))
    const wrapper = await goToSeatStepWithBatch()

    await clickButton(wrapper, '建立')

    expect(wrapper.text()).toContain('名稱不合法')
    expect(totalText(wrapper)).toBe('總席數：2')
    expect(nameValue(wrapper)).toBe('場館 A')
    expect(adminApi.createSeatMap).not.toHaveBeenCalled()

    await clickButton(wrapper, '建立')
    expect(adminApi.createVenue).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it.each([
    { kind: '批次', arrange: (wrapper: VueWrapper) => addBatch(wrapper, 'A', 1, 2) },
    { kind: '手動座位', arrange: (wrapper: VueWrapper) => addManualRow(wrapper, 'A', '1') },
  ])('[AWU-VENUE-WIZARD-005] 已有$kind時略過須先確認', async ({ arrange }) => {
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValueOnce('cancel').mockResolvedValue('confirm' as never)
    const wrapper = await goToSeatStep()
    await arrange(wrapper)

    await clickButton(wrapper, '略過座位圖')
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(adminApi.createVenue).not.toHaveBeenCalled()

    await clickButton(wrapper, '略過座位圖')
    expect(adminApi.createVenue).toHaveBeenCalledTimes(1)
    expect(adminApi.createSeatMap).not.toHaveBeenCalled()
    expect(wrapper.emitted('completed')).toEqual([['venue-new']])
  })

  it('沒有座位輸入時略過不需確認，只建立場館', async () => {
    const confirm = vi.spyOn(ElMessageBox, 'confirm')
    const wrapper = await goToSeatStep()

    await clickButton(wrapper, '略過座位圖')

    expect(confirm).not.toHaveBeenCalled()
    expect(adminApi.createVenue).toHaveBeenCalledWith('場館 A')
    expect(adminApi.createSeatMap).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it.each([
    { kind: '網路中斷', error: new TypeError('Failed to fetch') },
    { kind: '502', error: new ApiError(502, {}) },
  ])('[AWU-VENUE-WIZARD-006] 建立場館$kind時提示可能已建立，關閉後通知刷新', async ({ error }) => {
    vi.mocked(adminApi.createVenue).mockRejectedValue(error)
    const wrapper = await goToSeatStepWithBatch()

    await clickButton(wrapper, '建立')

    expect(wrapper.text()).toContain('場館可能已建立')
    expect(wrapper.text()).toContain('重新整理列表確認')
    expect(totalText(wrapper)).toBe('總席數：2')
    expect(nameValue(wrapper)).toBe('場館 A')
    expect(isOpen(wrapper)).toBe(true)
    expect(wrapper.emitted('needs-refresh')).toBeUndefined()

    await expectClosedByUser(wrapper)
    expect(wrapper.emitted('needs-refresh')).toHaveLength(1)
  })

  it('建立場館結果不明後返回上一步再回來，仍保留「可能已建立」的提醒', async () => {
    vi.mocked(adminApi.createVenue).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await goToSeatStepWithBatch()
    await clickButton(wrapper, '建立')

    await clickButton(wrapper, '上一步')
    expect(wrapper.text()).toContain('場館可能已建立')
    await submitNameStep(wrapper)

    expect(wrapper.text()).toContain('場館可能已建立')
  })

  it('略過的確認框重複開啟且都確認時，只建立一個場館', async () => {
    const confirmations: ((value: never) => void)[] = []
    vi.spyOn(ElMessageBox, 'confirm').mockImplementation(() => new Promise((resolve) => confirmations.push(resolve)))
    const wrapper = await goToSeatStepWithBatch()
    await clickButton(wrapper, '略過座位圖')
    await clickButton(wrapper, '略過座位圖')
    expect(confirmations).toHaveLength(2)

    confirmations.forEach((resolve) => resolve('confirm' as never))
    await flushPromises()

    expect(adminApi.createVenue).toHaveBeenCalledTimes(1)
  })

  it.each(invalidSeatContents)('[AWU-VENUE-WIZARD-007] 座位內容未通過檢查（$id）時兩支 API 都不呼叫', async ({ arrange, reason }) => {
    const wrapper = await goToSeatStep()
    await arrange(wrapper)

    await clickButton(wrapper, '建立')

    expect(adminApi.createVenue).not.toHaveBeenCalled()
    expect(adminApi.createSeatMap).not.toHaveBeenCalled()
    expect(stepText(wrapper)).toContain('座位圖')
    expect(wrapper.text()).toContain(reason)
  })

  it('送出中不可重複送出或關閉', async () => {
    let resolveVenue!: (value: { id: string }) => void
    vi.mocked(adminApi.createVenue).mockReturnValue(new Promise((resolve) => (resolveVenue = resolve)))
    const wrapper = await goToSeatStepWithBatch()

    await clickButton(wrapper, '建立')
    await findVisibleButton(wrapper, '建立')!.trigger('click')
    await findVisibleButton(wrapper, '略過座位圖')!.trigger('click')
    await closeDialog(wrapper)
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }))
    await waitForTransition()

    expect(adminApi.createVenue).toHaveBeenCalledTimes(1)
    expect(isOpen(wrapper)).toBe(true)

    resolveVenue({ id: 'venue-new' })
    await flushPromises()
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it('點選遮罩不關閉', async () => {
    const wrapper = await goToSeatStepWithBatch()
    const mask = wrapper.find('.el-overlay-dialog')

    await mask.trigger('mousedown')
    await mask.trigger('mouseup')
    await mask.trigger('click')
    await waitForTransition()

    expect(isOpen(wrapper)).toBe(true)
  })
})

describe('VenueCreateDialog 座位圖建立失敗', () => {
  async function failSeatMap(error: unknown = new ApiError(400, { detail: '座位重複' })): Promise<VueWrapper> {
    vi.mocked(adminApi.createSeatMap).mockRejectedValueOnce(error)
    const wrapper = await goToSeatStepWithBatch()
    await clickButton(wrapper, '建立')
    return wrapper
  }

  it('[AWU-VENUE-PARTIAL-001] 再次送出只重試座位圖', async () => {
    const wrapper = await failSeatMap()

    await clickButton(wrapper, '重試建立座位圖')

    expect(adminApi.createVenue).toHaveBeenCalledTimes(1)
    expect(vi.mocked(adminApi.createSeatMap).mock.calls).toEqual([['venue-new', seats], ['venue-new', seats]])
    expect(wrapper.emitted('completed')).toEqual([['venue-new']])
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it('[AWU-VENUE-PARTIAL-003] 說明場館已建立，沒有上一步、略過與名稱欄位', async () => {
    const wrapper = await failSeatMap()

    expect(wrapper.text()).toContain('場館「場館 A」已建立')
    expect(wrapper.text()).toContain('座位重複')
    expect(findVisibleButton(wrapper, '上一步')).toBeUndefined()
    expect(findVisibleButton(wrapper, '略過座位圖')).toBeUndefined()
    expect(wrapper.find('.venue-name-step').isVisible()).toBe(false)
    expect(totalText(wrapper)).toBe('總席數：2')
    expect(wrapper.emitted('venue-created')).toHaveLength(1)
  })

  it('再次送出被前端檢查擋下時，不留下前一次的 API 錯誤', async () => {
    const wrapper = await failSeatMap(new ApiError(429, { detail: '請求過於頻繁' }))
    await addManualRow(wrapper, 'C', '')

    await clickButton(wrapper, '重試建立座位圖')

    expect(wrapper.text()).toContain('手動新增的座位未填完整')
    expect(wrapper.text()).not.toContain('請求過於頻繁')
  })

  it('結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒', async () => {
    const wrapper = await failSeatMap(new TypeError('Failed to fetch'))
    await addManualRow(wrapper, 'C', '')

    await clickButton(wrapper, '重試建立座位圖')

    expect(wrapper.text()).toContain('手動新增的座位未填完整')
    expect(wrapper.text()).toContain('座位圖可能已建立')
  })

  it('[AWU-VENUE-PARTIAL-002] 關閉後重新開啟為空白初始狀態', async () => {
    const wrapper = await failSeatMap()

    await expectClosedByUser(wrapper)
    await wrapper.setProps({ modelValue: true } as never)
    await flushPromises()

    expect(stepText(wrapper)).toContain('場館名稱')
    expect(nameValue(wrapper)).toBe('')
    expect(wrapper.text()).not.toContain('已建立')
    await fillField(wrapper, '場館名稱', '場館 C')
    await submitNameStep(wrapper)
    expect(totalText(wrapper)).toBe('總席數：0')
    expect(findVisibleButton(wrapper, '略過座位圖')).toBeDefined()
  })

  it.each([
    { kind: '網路中斷', error: new TypeError('Failed to fetch') },
    { kind: '504', error: new ApiError(504, {}) },
  ])('[AWU-CREATE-RESULT-001] 建立座位圖$kind時提示可能已建立，關閉後通知刷新', async ({ error }) => {
    const wrapper = await failSeatMap(error)

    expect(wrapper.text()).toContain('座位圖可能已建立')
    expect(wrapper.text()).toContain('請先關閉對話框確認該場館的座位數')
    // 結果不明時不可斷言尚未建立，否則會誘導使用者重試而建出第二張座位圖
    expect(wrapper.text()).toContain('場館「場館 A」已建立')
    expect(wrapper.text()).not.toContain('座位圖尚未建立')
    expect(totalText(wrapper)).toBe('總席數：2')
    expect(isOpen(wrapper)).toBe(true)

    await expectClosedByUser(wrapper)
    expect(wrapper.emitted('needs-refresh')).toHaveLength(1)
  })
})
