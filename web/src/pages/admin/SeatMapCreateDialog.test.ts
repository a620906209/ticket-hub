import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import SeatMapCreateDialog from './SeatMapCreateDialog.vue'
import * as adminApi from '../../api/admin'
import { ApiError } from '../../api/httpClient'
import { addBatch, addManualRow, clickButton, findVisibleButton, invalidSeatContents } from './seatMapTestActions'

vi.mock('../../api/admin')
enableAutoUnmount(afterEach)

beforeEach(() => {
  // 真的提示會在 3 秒後自行關閉並播放離場動畫，它不屬於掛載的元件、卸載清不掉；測試環境先拆除時就成為未處理例外。
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }))
  vi.mocked(adminApi.createSeatMap).mockReset()
  vi.mocked(adminApi.createSeatMap).mockResolvedValue({ id: 'seatmap-new' })
})

const venue = { id: 'venue-b', name: '場館 B' }

async function mountDialog(): Promise<VueWrapper> {
  const wrapper: VueWrapper = mount(SeatMapCreateDialog, {
    attachTo: document.body,
    props: {
      modelValue: true,
      venue,
      'onUpdate:modelValue': (value: boolean) => wrapper.setProps({ modelValue: value } as never),
    },
    // el-dialog 在離場過場結束後才回報 update:modelValue，不能用 VTU 預設的過場替身
    global: { plugins: [ElementPlus], stubs: { transition: false } },
  })
  await flushPromises()
  return wrapper
}

// 離場過場是非同步的，「沒有關閉」要等過場有機會跑完才能判定
const waitForTransition = () => new Promise((resolve) => setTimeout(resolve, 100))
const isOpen = (wrapper: VueWrapper) => wrapper.find<HTMLElement>('.el-overlay').element.style.display !== 'none'
const totalText = (wrapper: VueWrapper) => wrapper.find('.seat-total').text()

async function closeByUser(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('.el-dialog__headerbtn').trigger('click')
  await vi.waitFor(() => expect(wrapper.props()).toMatchObject({ modelValue: false }))
  await flushPromises()
}

describe('SeatMapCreateDialog', () => {
  it('顯示場館名稱', async () => {
    const wrapper = await mountDialog()

    expect(wrapper.find('.el-dialog').text()).toContain('場館 B')
  })

  it('[AWU-SEATMAP-ADD-001] 批次產生大量座位並建立座位圖，完成後關閉並通知刷新', async () => {
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 100)

    await clickButton(wrapper, '建立座位圖')

    const [venueId, seats] = vi.mocked(adminApi.createSeatMap).mock.calls[0]!
    expect(venueId).toBe('venue-b')
    expect(seats).toHaveLength(100)
    expect(seats[0]).toEqual({ zoneCode: 'A', seatNumber: '1' })
    expect(seats[99]).toEqual({ zoneCode: 'A', seatNumber: '100' })
    expect(wrapper.emitted('completed')).toEqual([['venue-b']])
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it('手動新增少量座位並建立座位圖', async () => {
    const wrapper = await mountDialog()
    await addManualRow(wrapper, 'VIP', 'A1')
    await addManualRow(wrapper, 'VIP', 'A2')

    await clickButton(wrapper, '建立座位圖')

    expect(adminApi.createSeatMap).toHaveBeenCalledWith('venue-b', [
      { zoneCode: 'VIP', seatNumber: 'A1' },
      { zoneCode: 'VIP', seatNumber: 'A2' },
    ])
  })

  it.each([
    { kind: '驗證錯誤', error: new ApiError(400, { detail: '座位重複' }), message: '座位重複' },
    { kind: '請求過於頻繁', error: new ApiError(429, { detail: '請求過於頻繁' }), message: '請求過於頻繁' },
  ])('[AWU-SEATMAP-ADD-002] $kind時維持開啟、顯示錯誤並保留座位', async ({ error, message }) => {
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(error)
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)

    await clickButton(wrapper, '建立座位圖')
    await waitForTransition()

    expect(isOpen(wrapper)).toBe(true)
    expect(wrapper.text()).toContain(message)
    expect(totalText(wrapper)).toBe('總席數：2')

    await closeByUser(wrapper)
    expect(wrapper.emitted('needs-refresh')).toBeUndefined()
  })

  it('[AWU-SEATMAP-ADD-003] 點選遮罩不關閉', async () => {
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)
    const mask = wrapper.find('.el-overlay-dialog')

    await mask.trigger('mousedown')
    await mask.trigger('mouseup')
    await mask.trigger('click')
    await waitForTransition()

    expect(isOpen(wrapper)).toBe(true)
    expect(totalText(wrapper)).toBe('總席數：2')
  })

  it.each([
    { kind: '網路中斷', error: new TypeError('Failed to fetch') },
    { kind: '502', error: new ApiError(502, {}) },
  ])('[AWU-CREATE-RESULT-001] $kind時提示可能已建立並保留座位，關閉後通知刷新', async ({ error }) => {
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(error)
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)

    await clickButton(wrapper, '建立座位圖')

    expect(wrapper.text()).toContain('座位圖可能已建立')
    expect(wrapper.text()).toContain('請先關閉對話框確認該場館的座位數')
    expect(totalText(wrapper)).toBe('總席數：2')
    await closeByUser(wrapper)
    expect(wrapper.emitted('needs-refresh')).toHaveLength(1)
  })

  it.each(invalidSeatContents)('座位內容未通過檢查（$id）時不呼叫 API', async ({ arrange, reason }) => {
    const wrapper = await mountDialog()
    await arrange(wrapper)

    await clickButton(wrapper, '建立座位圖')

    expect(adminApi.createSeatMap).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain(reason)
  })

  it('再次送出被前端檢查擋下時，不留下前一次的 API 錯誤', async () => {
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new ApiError(429, { detail: '請求過於頻繁' }))
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)
    await clickButton(wrapper, '建立座位圖')
    await addManualRow(wrapper, 'C', '')

    await clickButton(wrapper, '建立座位圖')

    expect(wrapper.text()).toContain('手動新增的座位未填完整')
    expect(wrapper.text()).not.toContain('請求過於頻繁')
  })

  it('結果不明後再次送出被前端檢查擋下時，仍保留「可能已建立」的提醒', async () => {
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)
    await clickButton(wrapper, '建立座位圖')
    await addManualRow(wrapper, 'C', '')

    await clickButton(wrapper, '建立座位圖')

    expect(wrapper.text()).toContain('手動新增的座位未填完整')
    expect(wrapper.text()).toContain('座位圖可能已建立')
  })

  it('送出中不可重複送出或關閉', async () => {
    let resolveSeatMap!: (value: { id: string }) => void
    vi.mocked(adminApi.createSeatMap).mockReturnValue(new Promise((resolve) => (resolveSeatMap = resolve)))
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)

    await clickButton(wrapper, '建立座位圖')
    await findVisibleButton(wrapper, '建立座位圖')!.trigger('click')
    await wrapper.find('.el-dialog__headerbtn').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }))
    await waitForTransition()

    expect(adminApi.createSeatMap).toHaveBeenCalledTimes(1)
    expect(isOpen(wrapper)).toBe(true)

    resolveSeatMap({ id: 'seatmap-new' })
    await vi.waitFor(() => expect(isOpen(wrapper)).toBe(false))
  })

  it('重新開啟時為空白的初始狀態', async () => {
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new ApiError(400, { detail: '座位重複' }))
    const wrapper = await mountDialog()
    await addBatch(wrapper, 'A', 1, 2)
    await clickButton(wrapper, '建立座位圖')

    await closeByUser(wrapper)
    await wrapper.setProps({ modelValue: true } as never)
    await flushPromises()

    expect(totalText(wrapper)).toBe('總席數：0')
    expect(wrapper.text()).not.toContain('座位重複')
  })
})
