import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import EventCreatePage from './EventCreatePage.vue'
import * as adminApi from '../../api/admin'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { VenueDetail } from '../../types/apiResponses'

vi.mock('../../api/admin')

const pushMock = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

// ElSelect／ElOption 的真實實作走 popper + teleport + 虛擬清單，在 jsdom 下互動很脆弱；
// 這裡用行為等價的原生 <select>/<option> 取代，只驗證元件本身的邏輯（狀態、API 呼叫時機、
// 過期回應防護），不驗證 Element Plus 本身的下拉選單渲染細節。
const ElSelectStub = {
  props: ['modelValue', 'disabled', 'loading', 'placeholder', 'noDataText'],
  emits: ['update:modelValue', 'change'],
  template: `<select :disabled="disabled" :data-loading="loading"
      :value="modelValue" @change="$emit('update:modelValue', $event.target.value); $emit('change', $event.target.value)">
    <option value="" />
    <slot />
  </select>`,
}
const ElOptionStub = {
  props: ['value', 'label'],
  template: `<option :value="value">{{ label }}</option>`,
}
// ElDatePicker 的日曆彈窗互動在 jsdom 下同樣不好模擬，用一個普通文字輸入取代，
// 只需要能綁定 v-model 讓表單驗證通過即可，不驗證日期選擇器本身的行為。
const ElDatePickerStub = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: `<input :value="modelValue" @input="$emit('update:modelValue', $event.target.value)" />`,
}

function mountPage() {
  return mount(EventCreatePage, {
    global: {
      plugins: [ElementPlus],
      stubs: { ElSelect: ElSelectStub, ElOption: ElOptionStub, ElDatePicker: ElDatePickerStub, RouterLink: true },
    },
  })
}

describe('EventCreatePage 建立活動：場館／座位圖下拉選單', () => {
  beforeEach(() => {
    pushMock.mockReset()
  })

  it('選擇場館後，座位圖下拉選單顯示該場館底下的座位圖選項', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()

    expect(adminApi.getVenueById).toHaveBeenCalledWith('venue-a')
    expect(seatMapSelect.findAll('option').map((o) => o.attributes('value'))).toContain('seatmap-1')
  })

  // [AWU-SEATMAP-LABEL-001] 選項原本顯示 Id 前 8 碼，操作者無從辨識；後端也沒有排序，標籤須依 Id 排序後編號，
  // 與場館管理頁（VenueListPage.test.ts 同一組 fixture）指向同一張座位圖。
  it('[AWU-SEATMAP-LABEL-001] seatMapOptions_WhenApiReturnsUnsortedSeatMaps_ShowsNumberedLabelsWithoutId', async () => {
    const seatMaps = [
      { id: 'f0e1d2c3-0000-4000-8000-000000000002', seatCount: 120 },
      { id: '0a1b2c3d-0000-4000-8000-000000000001', seatCount: 40 },
    ]
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({ id: 'venue-a', name: 'Venue A', seatMaps })
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()

    const options = seatMapSelect.findAll('option').filter((option) => option.attributes('value'))
    expect(options.map((option) => [option.attributes('value'), option.text()])).toEqual([
      ['0a1b2c3d-0000-4000-8000-000000000001', '座位圖 1（40 個座位）'],
      ['f0e1d2c3-0000-4000-8000-000000000002', '座位圖 2（120 個座位）'],
    ])
    for (const seatMap of seatMaps) {
      expect(seatMapSelect.text()).not.toContain(seatMap.id.slice(0, 8))
    }
  })

  it('場館或座位圖尚無可選項目時，欄位為空且無法送出表單', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([])
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    expect(venueSelect.findAll('option')).toHaveLength(1) // 只有預設的空白選項
    expect(seatMapSelect.attributes('disabled')).toBeDefined()
  })

  it('已選座位圖後改選另一個場館，座位圖選擇值被清除、下拉選單改顯示新場館的選項', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([
      { id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 },
      { id: 'venue-b', name: 'Venue B', eventCount: 0, seatCount: 0 },
    ])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (venueId: string) => {
      if (venueId === 'venue-a') {
        return { id: 'venue-a', name: 'Venue A', seatMaps: [{ id: 'seatmap-a', seatCount: 1 }] }
      }
      return { id: 'venue-b', name: 'Venue B', seatMaps: [{ id: 'seatmap-b', seatCount: 2 }] }
    })
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-a')
    expect((seatMapSelect.element as HTMLSelectElement).value).toBe('seatmap-a')

    await venueSelect.setValue('venue-b')
    await flushPromises()

    expect((seatMapSelect.element as HTMLSelectElement).value).toBe('')
    expect(seatMapSelect.findAll('option').map((o) => o.attributes('value'))).toEqual(['', 'seatmap-b'])
  })

  it('快速連續切換兩次場館，較晚抵達但對應較舊選擇的回應不會覆蓋目前的選擇', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([
      { id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 },
      { id: 'venue-b', name: 'Venue B', eventCount: 0, seatCount: 0 },
    ])
    let resolveA: (value: VenueDetail) => void
    const venueAPromise = new Promise<VenueDetail>((resolve) => {
      resolveA = resolve
    })
    vi.mocked(adminApi.getVenueById).mockImplementation(async (venueId: string) => {
      if (venueId === 'venue-a') return venueAPromise
      return { id: 'venue-b', name: 'Venue B', seatMaps: [{ id: 'seatmap-b', seatCount: 2 }] }
    })
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a') // 觸發但先不 resolve
    await venueSelect.setValue('venue-b') // B 的請求會先 resolve
    await flushPromises()

    // 這時候才讓 A 的（較舊、較晚抵達的）回應完成
    resolveA!({ id: 'venue-a', name: 'Venue A', seatMaps: [{ id: 'seatmap-a', seatCount: 1 }] })
    await flushPromises()

    expect(seatMapSelect.findAll('option').map((o) => o.attributes('value'))).toEqual(['', 'seatmap-b'])
  })

  it('getVenues() 失敗時顯示錯誤訊息', async () => {
    vi.mocked(adminApi.getVenues).mockRejectedValue(new Error('network error'))
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.text()).toContain('載入場館列表失敗')
  })

  it('建立活動成功後導向活動列表頁，而不是停留在原頁重置表單', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
    vi.mocked(adminApi.createEvent).mockResolvedValue({ id: 'event-1' })
    const wrapper = mountPage()
    await flushPromises()

    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')

    const form = wrapper.find('form')
    await form.trigger('submit')
    await flushPromises()

    expect(pushMock).toHaveBeenCalledWith({ name: 'admin-events' })
  })
})

describe('EventCreatePage 需實名設定（real-name-verification）', () => {
  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset().mockResolvedValue({ id: 'event-1' })
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  async function fillRequiredFields(wrapper: ReturnType<typeof mountPage>): Promise<void> {
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')
  }

  function realNameCheckbox(wrapper: ReturnType<typeof mountPage>) {
    return wrapper.find('input[type="checkbox"][name="isRealNameRequired"]')
  }

  // isRealNameRequired 如何放進請求 body 由 api/admin.test.ts 驗證。
  function sentIsRealNameRequired(): unknown {
    return vi.mocked(adminApi.createEvent).mock.calls[0][0].isRealNameRequired
  }

  it('[AWU-EVENT-RN-003] 進入頁面時需實名勾選框未勾選，旁邊有建立後不可變更的說明', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect((realNameCheckbox(wrapper).element as HTMLInputElement).checked).toBe(false)
    expect(wrapper.text()).toContain('建立後不可變更；買家需先登記實名才能購票，入場時需核對證件')
  })

  it('[AWU-EVENT-RN-001] 勾選需實名後送出，isRealNameRequired 為 true', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await fillRequiredFields(wrapper)

    await realNameCheckbox(wrapper).setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentIsRealNameRequired()).toBe(true)
  })

  it('[AWU-EVENT-RN-002] 未勾選需實名送出，isRealNameRequired 為 false', async () => {
    const wrapper = mountPage()
    await flushPromises()
    await fillRequiredFields(wrapper)

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentIsRealNameRequired()).toBe(false)
  })
})

// 使用真實 el-input-number：夾值是元件本身的行為，stub 會讓測試只測到 stub（frontend-order-limit-hints design 決策 3）。
describe('EventCreatePage 每筆訂單限購（frontend-order-limit-hints）', () => {
  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset().mockResolvedValue({ id: 'event-1' })
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  async function mountWithRequiredFields() {
    const wrapper = mountPage()
    await flushPromises()
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')
    return wrapper
  }

  function limitInput(wrapper: ReturnType<typeof mountPage>) {
    return wrapper.find('.el-input-number input')
  }

  async function typeLimitAndLeave(wrapper: ReturnType<typeof mountPage>, value: string): Promise<void> {
    const input = limitInput(wrapper)
    await input.setValue(value)
    await input.trigger('change')
    await input.trigger('blur')
    await flushPromises()
  }

  async function submit(wrapper: ReturnType<typeof mountPage>): Promise<void> {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
  }

  function sentMaxTicketsPerOrder(): unknown {
    return vi.mocked(adminApi.createEvent).mock.calls[0][0].maxTicketsPerOrder
  }

  // 錯誤訊息延遲 100ms 才顯示，先等過這段時間，避免「沒有錯誤」的斷言在錯誤出現前就通過。
  async function expectNoFormErrorsAfterDebounce(wrapper: ReturnType<typeof mountPage>): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(wrapper.findAll('.el-form-item__error')).toHaveLength(0)
  }

  it('maxTicketsPerOrder_WhenInputBelowOne_ClampsToOne', async () => {
    const wrapper = await mountWithRequiredFields()

    await typeLimitAndLeave(wrapper, '0')

    expect((limitInput(wrapper).element as HTMLInputElement).value).toBe('1')
    await submit(wrapper)
    await expectNoFormErrorsAfterDebounce(wrapper)
    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentMaxTicketsPerOrder()).toBe(1)
  })

  it('[AWU-EVENT-LIMIT-001] maxTicketsPerOrder_WhenInputExceedsFifty_ClampsAndSubmitsFifty', async () => {
    const wrapper = await mountWithRequiredFields()

    await typeLimitAndLeave(wrapper, '80')

    expect((limitInput(wrapper).element as HTMLInputElement).value).toBe('50')
    await submit(wrapper)
    await expectNoFormErrorsAfterDebounce(wrapper)
    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentMaxTicketsPerOrder()).toBe(50)
  })

  // 留空時請求不帶限購，由後端與買家端套用系統上限；不可在前端自動補成 50，否則之後調整系統上限時既有活動會被鎖在舊值。
  it('maxTicketsPerOrder_WhenLeftEmpty_SubmitsUndefined', async () => {
    const wrapper = await mountWithRequiredFields()

    await submit(wrapper)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentMaxTicketsPerOrder()).toBeUndefined()
  })

  it('[AWU-EVENT-LIMIT-002] maxTicketsPerOrder_ShowsSystemLimitHint', async () => {
    const wrapper = mountPage()
    await flushPromises()

    const hint = limitInput(wrapper).element.closest('.el-form-item')!.querySelector('.field-hint')!.textContent
    expect(hint).toContain('最多 50 張')
    expect(hint).toContain('留空則套用系統上限 50 張')
  })
})

describe('EventCreatePage 販售期間（event-sales-window-web-ui）', () => {
  const START_AT = '2030-06-10T12:00:00Z'
  const SALES_END_ERROR = '停售時間不可晚於活動開始時間'
  const SALES_START_ERROR = '開賣時間須早於停售時間（未填停售時間時為活動開始時間）'

  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset().mockResolvedValue({ id: 'event-1' })
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  // 欄位順序：開始時間、開賣時間、停售時間
  function datePickers(wrapper: ReturnType<typeof mountPage>) {
    const [startAt, salesStartAt, salesEndAt] = wrapper.findAllComponents(ElDatePickerStub)
    return { startAt, salesStartAt, salesEndAt }
  }

  async function mountWithRequiredFields() {
    const wrapper = mountPage()
    await flushPromises()
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await datePickers(wrapper).startAt.setValue(START_AT)
    return wrapper
  }

  async function submit(wrapper: ReturnType<typeof mountPage>): Promise<void> {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
  }

  function sentInput() {
    return vi.mocked(adminApi.createEvent).mock.calls[0][0]
  }

  function formErrors(wrapper: ReturnType<typeof mountPage>): string[] {
    return wrapper.findAll('.el-form-item__error').map((error) => error.text())
  }

  // Element Plus 欄位錯誤訊息延遲 100ms 才顯示（validateStateDebounced），需等待而非立即斷言。
  async function expectFormErrors(wrapper: ReturnType<typeof mountPage>, expected: string[]): Promise<void> {
    await vi.waitFor(() => expect(formErrors(wrapper)).toEqual(expected))
  }

  it('[AWU-EVENT-SALES-001] 填寫開賣與停售時間後送出，請求內容為帶 Z 的 UTC 字串', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue('2030-06-01T01:00:00Z')
    await datePickers(wrapper).salesEndAt.setValue('2030-06-09T02:30:00Z')

    await submit(wrapper)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentInput().salesStartAtUtc).toBe('2030-06-01T01:00:00.000Z')
    expect(sentInput().salesEndAtUtc).toBe('2030-06-09T02:30:00.000Z')
  })

  it('[AWU-EVENT-SALES-002] 未填販售期間送出，兩個欄位皆為 undefined', async () => {
    const wrapper = await mountWithRequiredFields()

    await submit(wrapper)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentInput().salesStartAtUtc).toBeUndefined()
    expect(sentInput().salesEndAtUtc).toBeUndefined()
  })

  // el-date-picker 清空時 v-model 為 null；若對 null 呼叫 new Date() 會送出 1970-01-01。
  it('[AWU-EVENT-SALES-002] 選了開賣、停售時間後清空（null）送出，仍為 undefined', async () => {
    const wrapper = await mountWithRequiredFields()
    const { salesStartAt, salesEndAt } = datePickers(wrapper)
    await salesStartAt.setValue('2030-06-01T01:00:00Z')
    await salesEndAt.setValue('2030-06-09T02:30:00Z')
    salesStartAt.vm.$emit('update:modelValue', null)
    salesEndAt.vm.$emit('update:modelValue', null)
    await flushPromises()

    await submit(wrapper)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(sentInput().salesStartAtUtc).toBeUndefined()
    expect(sentInput().salesEndAtUtc).toBeUndefined()
  })

  it('[AWU-EVENT-SALES-003] 停售時間晚於活動開始時間，顯示錯誤且不呼叫 API', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesEndAt.setValue('2030-06-10T12:00:01Z')

    await submit(wrapper)

    await expectFormErrors(wrapper, [SALES_END_ERROR])
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-EVENT-SALES-004] 開賣時間等於停售時間，顯示錯誤且不呼叫 API', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue('2030-06-05T00:00:00Z')
    await datePickers(wrapper).salesEndAt.setValue('2030-06-05T00:00:00Z')

    await submit(wrapper)

    await expectFormErrors(wrapper, [SALES_START_ERROR])
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-EVENT-SALES-004] 開賣時間晚於停售時間，顯示錯誤且不呼叫 API', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue('2030-06-06T00:00:00Z')
    await datePickers(wrapper).salesEndAt.setValue('2030-06-05T00:00:00Z')

    await submit(wrapper)

    await expectFormErrors(wrapper, [SALES_START_ERROR])
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-EVENT-SALES-005] 未填停售時間且開賣時間等於活動開始時間，顯示錯誤且不呼叫 API', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue(START_AT)

    await submit(wrapper)

    await expectFormErrors(wrapper, [SALES_START_ERROR])
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-EVENT-SALES-005] 未填停售時間且開賣時間晚於活動開始時間，顯示錯誤且不呼叫 API', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue('2030-06-11T00:00:00Z')

    await submit(wrapper)

    await expectFormErrors(wrapper, [SALES_START_ERROR])
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-EVENT-SALES-006] 停售時間錯誤顯示後，把活動開始時間改到停售時間之後，錯誤消失並可送出', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesEndAt.setValue('2030-06-11T00:00:00Z')
    await submit(wrapper)
    await expectFormErrors(wrapper, [SALES_END_ERROR])

    await datePickers(wrapper).startAt.setValue('2030-06-12T00:00:00Z')
    await flushPromises()

    await expectFormErrors(wrapper, [])
    await submit(wrapper)
    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
  })

  // 斷言放在再次送出之前：送出會重新驗證全部欄位，無法分辨停售時間變更時是否有重新驗證開賣時間。
  it('[AWU-EVENT-SALES-009] 開賣時間錯誤顯示後，把停售時間改到開賣時間之後，開賣錯誤消失並可送出', async () => {
    const wrapper = await mountWithRequiredFields()
    await datePickers(wrapper).salesStartAt.setValue('2030-06-05T00:00:00Z')
    await datePickers(wrapper).salesEndAt.setValue('2030-06-04T00:00:00Z')
    await submit(wrapper)
    await expectFormErrors(wrapper, [SALES_START_ERROR])

    await datePickers(wrapper).salesEndAt.setValue('2030-06-06T00:00:00Z')
    await flushPromises()

    await expectFormErrors(wrapper, [])
    await submit(wrapper)
    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
  })

  it('[AWU-EVENT-SALES-007] 開賣與停售時間預設為空，並顯示留空語意與建立後不可變更的說明', async () => {
    const wrapper = mountPage()
    await flushPromises()

    const { salesStartAt, salesEndAt } = datePickers(wrapper)
    expect(salesStartAt.props('modelValue')).toBeFalsy()
    expect(salesEndAt.props('modelValue')).toBeFalsy()
    expect(wrapper.text()).toContain('留空代表建立後立即開賣；建立後不可變更')
    expect(wrapper.text()).toContain('留空代表活動開始時停售；建立後不可變更')
  })
})

// [AER-031] 400 帶 errors 時，表單頁仍只顯示 detail；逐欄位顯示不在本次範圍。
describe('EventCreatePage 驗證失敗回應（validation-error-fields）', () => {
  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  it('createEvent_WhenApiReturns400WithDetailAndErrors_ShowsDetailText', async () => {
    vi.mocked(adminApi.createEvent).mockRejectedValue(
      new ApiError(400, {
        status: 400,
        title: 'Validation',
        detail: '活動名稱過長。',
        errors: { title: ['欄位層級訊息不應被顯示'] },
      }),
    )
    const wrapper = mountPage()
    await flushPromises()
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.el-alert').text()).toContain('活動名稱過長。')
    expect(wrapper.text()).not.toContain('欄位層級訊息不應被顯示')
  })
})

const UNKNOWN_RESULTS = [
  { kind: '逾時', error: () => new RequestTimeoutError() },
  { kind: '網路中斷', error: () => new TypeError('Failed to fetch') },
  { kind: '502', error: () => new ApiError(502, null) },
  { kind: '504', error: () => new ApiError(504, null) },
]

describe('EventCreatePage 建立結果不明（api-request-timeout）', () => {
  const UNKNOWN_MESSAGE = '未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。'

  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  async function submitFilledForm() {
    const wrapper = mountPage()
    await flushPromises()
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return wrapper
  }

  it.each(UNKNOWN_RESULTS)('[AWU-WRITE-UNKNOWN-001] createEvent_WhenResultUnknown_KeepsFormAndAsksToCheckList（$kind）', async ({ error }) => {
    vi.mocked(adminApi.createEvent).mockRejectedValue(error())

    const wrapper = await submitFilledForm()

    expect(wrapper.find('.el-alert').text()).toContain(UNKNOWN_MESSAGE)
    expect((wrapper.find('input[maxlength="200"]').element as HTMLInputElement).value).toBe('Concert')
    expect(pushMock).not.toHaveBeenCalled()
    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
  })

  it('[AWU-WRITE-UNKNOWN-001] createEvent_When500_KeepsExistingFailureMessage', async () => {
    vi.mocked(adminApi.createEvent).mockRejectedValue(new ApiError(500, { status: 500, detail: '伺服器錯誤。' }))

    const wrapper = await submitFilledForm()

    expect(wrapper.find('.el-alert').text()).toContain('伺服器錯誤。')
    expect(wrapper.text()).not.toContain(UNKNOWN_MESSAGE)
  })
})

describe('EventCreatePage 海報網址的格式提示（external-poster-images）', () => {
  const ERROR_MESSAGE = '海報網址須以 https:// 開頭'
  // 執行時才組合：完整字面值會被 pre-commit 的 TruffleHog 誤判成憑證。
  const URL_WITH_USER_AND_PASSWORD = `https://${['user', 'pass'].join(':')}@example.com/a.jpg`

  beforeEach(() => {
    pushMock.mockReset()
    vi.mocked(adminApi.createEvent).mockReset().mockResolvedValue({ id: 'event-1' })
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'seatmap-1', seatCount: 10 }],
    })
  })

  async function submitWithPosterUrl(posterUrl: string | null) {
    const wrapper = mountPage()
    await flushPromises()
    const [venueSelect, seatMapSelect] = wrapper.findAll('select')
    await venueSelect.setValue('venue-a')
    await flushPromises()
    await seatMapSelect.setValue('seatmap-1')
    await wrapper.find('input[maxlength="200"]').setValue('Concert')
    await wrapper.findComponent(ElDatePickerStub).setValue('2026-12-31T20:00')
    if (posterUrl !== null) await wrapper.get('input[placeholder="選填，貼圖片網址"]').setValue(posterUrl)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return wrapper
  }

  it.each([
    ['http 協定', 'http://example.com/a.jpg'],
    ['沒有協定的雙斜線', '//example.com/a.jpg'],
    ['沒有協定的主機', 'example.com/a.jpg'],
    ['三個斜線', 'https:///a.jpg'],
    ['沒有主機', 'https://'],
    ['斜線加反斜線', '/\\example.com/a.jpg'],
    ['無法解析的連接埠', 'https://example.com:abc/a.jpg'],
    ['只帶帳號', 'https://user@example.com/a.jpg'],
    ['帶帳號與密碼', URL_WITH_USER_AND_PASSWORD],
    ['只帶密碼', URL_WITH_USER_AND_PASSWORD.replace(/\/\/[^:]+:/, '//:')],
  ])('[AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（%s）', async (_label, posterUrl) => {
    const wrapper = await submitWithPosterUrl(posterUrl)

    // 表單錯誤訊息有 100ms 的 debounce。
    await vi.waitFor(() => {
      expect(wrapper.find('.el-form-item__error').exists()).toBe(true)
    })
    const posterItem = wrapper.findAll('.el-form-item').find((item) => item.text().startsWith('海報網址'))!
    expect(posterItem.get('.el-form-item__error').text()).toBe(ERROR_MESSAGE)
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  const posterItemOf = (wrapper: ReturnType<typeof mountPage>) =>
    wrapper.findAll('.el-form-item').find((item) => item.text().startsWith('海報網址'))!
  const posterInputValue = (wrapper: ReturnType<typeof mountPage>) =>
    (wrapper.get('input[placeholder="選填，貼圖片網址"]').element as HTMLInputElement).value
  const titleValue = (wrapper: ReturnType<typeof mountPage>) =>
    (wrapper.get('input[maxlength="200"]').element as HTMLInputElement).value

  async function expectKeptAndResubmittable(wrapper: ReturnType<typeof mountPage>, posterUrl: string) {
    expect(titleValue(wrapper)).toBe('Concert')
    expect(posterInputValue(wrapper)).toBe(posterUrl)
    expect(pushMock).not.toHaveBeenCalled()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(adminApi.createEvent).toHaveBeenCalledTimes(2)
  }

  it('[AWU-POSTER-URL-003] submit_WhenPosterUrlHasOtherPort_ShowsPortHintAndSendsNothing', async () => {
    const wrapper = await submitWithPosterUrl('https://example.com:8443/a.jpg')

    await vi.waitFor(() => {
      expect(wrapper.find('.el-form-item__error').exists()).toBe(true)
    })
    expect(posterItemOf(wrapper).get('.el-form-item__error').text()).toBe('海報網址不可指定連接埠')
    expect(adminApi.createEvent).not.toHaveBeenCalled()
  })

  it('[AWU-POSTER-URL-003] submit_WhenPosterUrlHasDefaultPort_Sends', async () => {
    await submitWithPosterUrl('https://example.com:443/a.jpg')

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(vi.mocked(adminApi.createEvent).mock.calls[0][0].posterUrl).toBe('https://example.com:443/a.jpg')
  })

  it.each([
    ['海報不合規定', 400, '海報檔案不可超過 2 MB。'],
    ['張數已達上限', 409, '存到本站的海報已達上限，請不填海報建立活動，或聯絡平台管理員。'],
  ])('[AWU-POSTER-URL-004] submit_WhenBackendRejectsPoster_ShowsDetailAndKeepsForm（%s）', async (_label, status, detail) => {
    vi.mocked(adminApi.createEvent).mockRejectedValue(new ApiError(status, { status, detail }))

    const wrapper = await submitWithPosterUrl('https://example.com/a.jpg')

    expect(wrapper.find('.el-alert').text()).toContain(detail)
    await expectKeptAndResubmittable(wrapper, 'https://example.com/a.jpg')
  })

  it('[AWU-POSTER-URL-004] 欄位旁說明圖片規定', () => {
    const wrapper = mountPage()

    expect(posterItemOf(wrapper).text()).toContain('圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB 以下。')
  })

  it('[AWU-POSTER-URL-005] submit_WhenRateLimited_AsksToRetryLaterAndKeepsForm', async () => {
    vi.mocked(adminApi.createEvent).mockRejectedValue(new ApiError(429, { status: 429, title: 'TooManyRequests' }))

    const wrapper = await submitWithPosterUrl('https://example.com/a.jpg')

    expect(wrapper.find('.el-alert').text()).toContain('請求過於頻繁，請稍後再試')
    await expectKeptAndResubmittable(wrapper, 'https://example.com/a.jpg')
  })

  it.each([
    ['前後空白的 https 網址', '  https://example.com/a.jpg  ', 'https://example.com/a.jpg'],
    ['大寫協定', '  HTTPS://example.com/a.jpg  ', 'HTTPS://example.com/a.jpg'],
    ['站內路徑', '  /posters/a.jpg  ', '/posters/a.jpg'],
    ['只含空白', '   ', undefined],
    ['未填寫', null, undefined],
  ])('[AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（%s）', async (_label, posterUrl, expected) => {
    await submitWithPosterUrl(posterUrl)

    expect(adminApi.createEvent).toHaveBeenCalledTimes(1)
    expect(vi.mocked(adminApi.createEvent).mock.calls[0][0].posterUrl).toBe(expected)
  })
})
