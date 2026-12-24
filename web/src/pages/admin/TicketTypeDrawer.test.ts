import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import TicketTypeDrawer from './TicketTypeDrawer.vue'
import * as adminApi from '../../api/admin'
import * as eventsApi from '../../api/events'
import { ApiError } from '../../api/httpClient'
import type { SeatMapDetail, TicketType } from '../../types/apiResponses'

vi.mock('../../api/admin')
vi.mock('../../api/events')

const eventA = { id: 'event-a', title: '演唱會 A', venueId: 'venue-a', seatMapId: 'seatmap-a' }
const eventB = { id: 'event-b', title: '演唱會 B', venueId: 'venue-b', seatMapId: 'seatmap-b' }

function buildSeatMap(zones: Record<string, number>): SeatMapDetail {
  const seats = Object.entries(zones).flatMap(([zoneCode, count]) =>
    Array.from({ length: count }, (_, index) => ({ id: `${zoneCode}-${index}`, zoneCode, seatNumber: String(index + 1), rowLabel: null })),
  )
  return { id: 'seatmap-a', venueId: 'venue-a', seats }
}

function buildTicketType(overrides: Partial<TicketType> = {}): TicketType {
  return { id: 'ticket-type-1', zoneCode: 'A', price: 1200, requiresSeat: true, availableQuantity: null, ...overrides }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

// 頁面提供的重新查詢函式（清列表快取後查詢）；抽屜只依賴其回傳值與例外
const reloadTicketTypes = vi.fn<(eventId: string) => Promise<TicketType[]>>()

function mockData(zones: Record<string, number>, ticketTypes: TicketType[] = []): void {
  vi.mocked(adminApi.getSeatMapById).mockResolvedValue(buildSeatMap(zones))
  vi.mocked(eventsApi.getTicketTypes).mockResolvedValue(ticketTypes)
}

async function mountDrawer(event = eventA): Promise<VueWrapper> {
  const wrapper = mount(TicketTypeDrawer, {
    props: { modelValue: true, event, reloadTicketTypes },
    global: { plugins: [ElementPlus] },
  })
  await flushPromises()
  return wrapper
}

function zoneOptions(wrapper: VueWrapper) {
  return wrapper.findAll('.el-radio')
}

function zoneTexts(wrapper: VueWrapper): string[] {
  return zoneOptions(wrapper).map((option) => option.text())
}

function submitButton(wrapper: VueWrapper) {
  return wrapper.find('button[type="submit"]')
}

async function submitForm(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

async function toggleRequiresSeat(wrapper: VueWrapper): Promise<void> {
  await wrapper.find('.el-switch__core').trigger('click')
  await flushPromises()
}

function formItem(wrapper: VueWrapper, label: string) {
  const item = wrapper.findAll('.el-form-item').find((candidate) => candidate.find('.el-form-item__label').exists() && candidate.find('.el-form-item__label').text() === label)
  if (!item) throw new Error(`找不到欄位 ${label}`)
  return item
}

async function fillPrice(wrapper: VueWrapper, value: string): Promise<void> {
  const input = formItem(wrapper, '票價').find('input')
  await input.setValue(value)
  await input.trigger('change')
  await flushPromises()
}

// Esc 由 document 層的焦點堆疊處理，前一案例未卸載的抽屜會攔走事件
enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.mocked(adminApi.getSeatMapById).mockReset()
  vi.mocked(adminApi.createTicketType).mockReset()
  vi.mocked(eventsApi.getTicketTypes).mockReset()
  reloadTicketTypes.mockReset()
  reloadTicketTypes.mockImplementation((eventId) => eventsApi.getTicketTypes(eventId))
})

describe('TicketTypeDrawer 分區載入與選取', () => {
  it('AWU-TICKET-ZONE-001 顯示活動名稱、分區與座位數，預設未選取', async () => {
    mockData({ A: 100, B: 50 })

    const wrapper = await mountDrawer()

    expect(wrapper.text()).toContain('演唱會 A')
    expect(zoneTexts(wrapper)).toEqual(['A · 100 席', 'B · 50 席'])
    expect(zoneOptions(wrapper).filter((option) => option.find('input').element.checked)).toHaveLength(0)
    expect(adminApi.getSeatMapById).toHaveBeenCalledWith('venue-a', 'seatmap-a')
    expect(eventsApi.getTicketTypes).toHaveBeenCalledWith('event-a')
  })

  it('AWU-TICKET-ZONE-002 已建立的分區停用並顯示票價，其他分區可選', async () => {
    mockData({ A: 1, B: 1 }, [buildTicketType({ zoneCode: 'A', price: 1200 })])

    const wrapper = await mountDrawer()

    const [zoneA, zoneB] = zoneOptions(wrapper)
    expect(zoneA?.find('input').element.disabled).toBe(true)
    expect(zoneA?.text()).toContain('已建立')
    expect(zoneA?.text()).toContain('NT$1,200')
    expect(zoneB?.find('input').element.disabled).toBe(false)
  })

  it('AWU-TICKET-ZONE-003 同名的計數制票種不停用分區', async () => {
    mockData({ A: 1 }, [buildTicketType({ zoneCode: 'A', requiresSeat: false, availableQuantity: 10 })])

    const wrapper = await mountDrawer()

    expect(zoneOptions(wrapper)).toHaveLength(1)
    expect(zoneOptions(wrapper)[0]?.find('input').element.disabled).toBe(false)
  })

  it.each(['分區', '票種'])('AWU-TICKET-ZONE-004 %s查詢失敗顯示錯誤與重試，重試成功後可送出', async (query) => {
    mockData({ A: 1 })
    if (query === '分區') vi.mocked(adminApi.getSeatMapById).mockRejectedValueOnce(new Error('boom'))
    else vi.mocked(eventsApi.getTicketTypes).mockRejectedValueOnce(new Error('boom'))

    const wrapper = await mountDrawer()

    expect(wrapper.find('.el-alert').exists()).toBe(true)
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    const retry = wrapper.findAll('button').find((button) => button.text() === '重試')
    expect(retry).toBeDefined()
    await retry?.trigger('click')
    await flushPromises()

    expect(zoneTexts(wrapper)).toEqual(['A · 1 席'])
    expect(wrapper.find('.el-alert').exists()).toBe(false)
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('AWU-TICKET-ZONE-005 切換活動後，先前活動較晚抵達的回應被捨棄', async () => {
    const seatMapA = createDeferred<SeatMapDetail>()
    vi.mocked(adminApi.getSeatMapById).mockReturnValueOnce(seatMapA.promise).mockResolvedValueOnce(buildSeatMap({ B: 2 }))
    vi.mocked(eventsApi.getTicketTypes).mockResolvedValue([])

    const wrapper = await mountDrawer()
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, event: eventB })
    await flushPromises()
    seatMapA.resolve(buildSeatMap({ A: 1 }))
    await flushPromises()

    expect(zoneTexts(wrapper)).toEqual(['B · 2 席'])
    expect(wrapper.text()).toContain('演唱會 B')
  })

  it.each([
    { name: '座位圖沒有座位', zones: {}, ticketTypes: [], message: '此座位圖沒有座位' },
    { name: '全部分區都已建立', zones: { A: 1 }, ticketTypes: [buildTicketType()], message: '所有分區都已建立票種' },
  ])('AWU-TICKET-ZONE-006 $name 時說明原因且不可送出座位制票種，仍可切換為不綁座位', async ({ zones, ticketTypes, message }) => {
    mockData(zones as Record<string, number>, ticketTypes)

    const wrapper = await mountDrawer()

    expect(wrapper.text()).toContain(message)
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    await toggleRequiresSeat(wrapper)

    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it('AWU-TICKET-ZONE-007 未選分區就送出時顯示驗證錯誤，不呼叫建立 API', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()

    await fillPrice(wrapper, '100')
    await submitForm(wrapper)

    await vi.waitFor(() => expect(wrapper.text()).toContain('請選擇分區'))
    expect(adminApi.createTicketType).not.toHaveBeenCalled()
  })

  it('選擇分區後「請選擇分區」的錯誤消失', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()
    await submitForm(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain('請選擇分區'))

    await selectZone(wrapper, 'A')

    await vi.waitFor(() => expect(wrapper.text()).not.toContain('請選擇分區'))
  })

  it.each(['分區', '票種'])('AWU-TICKET-ZONE-008 %s查詢尚未回應時顯示載入中且不可送出（含不綁座位）', async (query) => {
    mockData({ A: 1 })
    if (query === '分區') vi.mocked(adminApi.getSeatMapById).mockReturnValue(createDeferred<SeatMapDetail>().promise)
    else vi.mocked(eventsApi.getTicketTypes).mockReturnValue(createDeferred<TicketType[]>().promise)

    const wrapper = await mountDrawer()

    expect(wrapper.find('.el-loading-mask').exists()).toBe(true)
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    await toggleRequiresSeat(wrapper)
    await submitForm(wrapper)

    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    expect(adminApi.createTicketType).not.toHaveBeenCalled()
  })

  it('AWU-TICKET-ZONE-009 分區是同一 name 的原生 radio，已建立者為 disabled', async () => {
    mockData({ A: 1, B: 1, C: 1 }, [buildTicketType({ zoneCode: 'B' })])

    const wrapper = await mountDrawer()

    const inputs = wrapper.findAll<HTMLInputElement>('input[type="radio"]')
    expect(inputs).toHaveLength(3)
    expect(inputs[0]?.element.name).not.toBe('')
    expect(new Set(inputs.map((input) => input.element.name)).size).toBe(1)
    expect(inputs.map((input) => input.element.disabled)).toEqual([false, true, false])
  })

  it('AWU-TICKET-ZONE-010 同分區多筆座位制票種時停用並列出每一筆票價', async () => {
    mockData({ A: 1 }, [buildTicketType({ price: 1200 }), buildTicketType({ id: 'ticket-type-2', price: 1500 })])

    const wrapper = await mountDrawer()

    const zoneA = zoneOptions(wrapper)[0]
    expect(zoneA?.find('input').element.disabled).toBe(true)
    expect(zoneA?.text()).toContain('NT$1,200')
    expect(zoneA?.text()).toContain('NT$1,500')
  })
})

async function selectZone(wrapper: VueWrapper, zoneCode: string): Promise<void> {
  const option = zoneOptions(wrapper).find((candidate) => candidate.text().startsWith(`${zoneCode} ·`))
  if (!option) throw new Error(`找不到分區 ${zoneCode}`)
  await option.find('input').setValue(true)
  await flushPromises()
}

async function fillField(wrapper: VueWrapper, label: string, value: string): Promise<void> {
  const input = formItem(wrapper, label).find('input')
  await input.setValue(value)
  await input.trigger('change')
  await flushPromises()
}

function inputValue(wrapper: VueWrapper, label: string): string {
  return formItem(wrapper, label).find<HTMLInputElement>('input').element.value
}

function checkedZones(wrapper: VueWrapper): string[] {
  return zoneOptions(wrapper)
    .filter((option) => option.find('input').element.checked)
    .map((option) => option.text())
}

// 依模式填好一筆可送出的內容
async function fillValidForm(wrapper: VueWrapper, mode: '座位制' | '計數制'): Promise<void> {
  if (mode === '座位制') {
    await selectZone(wrapper, 'A')
  } else {
    await toggleRequiresSeat(wrapper)
    await fillField(wrapper, '票種名稱', '搖滾區')
    await fillField(wrapper, '可售總量', '10')
  }
  await fillPrice(wrapper, '100')
}

async function submitAndSettle(wrapper: VueWrapper): Promise<void> {
  await submitForm(wrapper)
  await vi.waitFor(() => expect(adminApi.createTicketType).toHaveBeenCalled())
  await flushPromises()
}

async function clickRetry(wrapper: VueWrapper): Promise<void> {
  const retry = wrapper.findAll('button').find((button) => button.text() === '重試')
  if (!retry) throw new Error('找不到重試按鈕')
  await retry.trigger('click')
  await flushPromises()
}

// 測試環境的過場為 stub，抽屜關閉時的 update:modelValue 不會發出；以遮罩是否隱藏判斷
function isDrawerOpen(wrapper: VueWrapper): boolean {
  return wrapper.find<HTMLElement>('.el-overlay').element.style.display !== 'none'
}

const closeActions: Array<[string, (wrapper: VueWrapper) => Promise<void>]> = [
  ['關閉按鈕', async (wrapper) => { await wrapper.find('.el-drawer__close-btn').trigger('click') }],
  ['Esc', async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' })) }],
  ['遮罩', async (wrapper) => {
    const mask = wrapper.find('.el-overlay')
    await mask.trigger('mousedown')
    await mask.trigger('mouseup')
    await mask.trigger('click')
  }],
]

const unknownResults: Array<[string, () => unknown]> = [
  ['網路例外', () => new TypeError('Failed to fetch')],
  ['502', () => new ApiError(502, null)],
  ['504', () => new ApiError(504, null)],
]

describe('TicketTypeDrawer 表單、送出與關閉', () => {
  beforeEach(() => {
    vi.mocked(adminApi.createTicketType).mockResolvedValue({ id: 'ticket-type-new' })
  })

  it('AWU-TICKET-DRAWER-002 座位制建立成功後維持開啟、清空表單、分區變為已建立，可接著建立下一區', async () => {
    mockData({ A: 1, B: 1 })
    reloadTicketTypes.mockResolvedValue([buildTicketType({ zoneCode: 'A', price: 100 })])
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)

    expect(adminApi.createTicketType).toHaveBeenCalledWith('event-a', 'A', 100, true, undefined)
    expect(reloadTicketTypes).toHaveBeenCalledWith('event-a')
    expect(isDrawerOpen(wrapper)).toBe(true)
    expect(inputValue(wrapper, '票價')).toBe('')
    expect(checkedZones(wrapper)).toEqual([])
    expect(zoneOptions(wrapper)[0]?.text()).toContain('已建立')

    await selectZone(wrapper, 'B')
    await fillPrice(wrapper, '200')
    await submitForm(wrapper)

    await vi.waitFor(() => expect(adminApi.createTicketType).toHaveBeenLastCalledWith('event-a', 'B', 200, true, undefined))
  })

  it('建立成功清空分區後不顯示「請選擇分區」', async () => {
    mockData({ A: 1, B: 1 })
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)
    // 欄位錯誤的顯示有 100ms 延遲，等過才能確認沒有出現
    await new Promise((resolve) => setTimeout(resolve, 200))

    expect(checkedZones(wrapper)).toEqual([])
    expect(wrapper.text()).not.toContain('請選擇分區')
  })

  it('計數制以票種名稱與可售總量建立', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '計數制')
    await submitAndSettle(wrapper)

    expect(adminApi.createTicketType).toHaveBeenCalledWith('event-a', '搖滾區', 100, false, 10)
  })

  it('AWU-TICKET-DRAWER-003 建立失敗時保留分區與票價並顯示錯誤，可再次送出，不提示可能已建立', async () => {
    mockData({ A: 1 })
    vi.mocked(adminApi.createTicketType).mockRejectedValue(new ApiError(400, { detail: '分區不存在' }))
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)

    expect(wrapper.text()).toContain('分區不存在')
    expect(wrapper.text()).not.toContain('可能已建立')
    expect(reloadTicketTypes).not.toHaveBeenCalled()
    expect(checkedZones(wrapper)).toEqual(['A · 1 席'])
    expect(inputValue(wrapper, '票價')).toBe('100.00')

    await submitForm(wrapper)
    await vi.waitFor(() => expect(adminApi.createTicketType).toHaveBeenCalledTimes(2))
  })

  it('AWU-TICKET-DRAWER-004 送出中只送出一次，關閉按鈕、Esc 與遮罩都不關閉', async () => {
    mockData({ A: 1 })
    const deferred = createDeferred<{ id: string }>()
    vi.mocked(adminApi.createTicketType).mockReturnValue(deferred.promise)
    const wrapper = await mountDrawer()
    await fillValidForm(wrapper, '座位制')

    await submitAndSettle(wrapper)
    await submitForm(wrapper)
    for (const [name, close] of closeActions) {
      await close(wrapper)
      await flushPromises()
      expect(isDrawerOpen(wrapper), name).toBe(true)
    }
    expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)

    // 對照組：送出結束後同樣的操作確實會要求關閉，避免上面的斷言因操作無效而通過
    deferred.resolve({ id: 'ticket-type-new' })
    await flushPromises()
    for (const [name, close] of closeActions) {
      await wrapper.setProps({ modelValue: false })
      await wrapper.setProps({ modelValue: true })
      await flushPromises()
      expect(isDrawerOpen(wrapper), name).toBe(true)
      await close(wrapper)
      await flushPromises()
      expect(isDrawerOpen(wrapper), name).toBe(false)
    }
  })

  it('AWU-TICKET-DRAWER-005 關閉後重新開啟時表單為空白', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()
    await fillValidForm(wrapper, '座位制')

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, event: eventB })
    await flushPromises()

    expect(checkedZones(wrapper)).toEqual([])
    expect(inputValue(wrapper, '票價')).toBe('')
  })

  it('建立票種未填票價時顯示驗證錯誤，不呼叫建立 API；票價欄標示 NT$', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()
    expect(formItem(wrapper, '票價').text()).toContain('NT$')
    expect(inputValue(wrapper, '票價')).toBe('')

    await selectZone(wrapper, 'A')
    await submitForm(wrapper)

    await vi.waitFor(() => expect(wrapper.text()).toContain('請輸入票價'))
    expect(adminApi.createTicketType).not.toHaveBeenCalled()
  })

  it.each(['', '0', '-1'])('計數制可售總量為「%s」時顯示驗證錯誤，不呼叫建立 API', async (quantity) => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()
    await toggleRequiresSeat(wrapper)
    await fillField(wrapper, '票種名稱', '搖滾區')
    await fillPrice(wrapper, '100')
    if (quantity) await fillField(wrapper, '可售總量', quantity)

    await submitForm(wrapper)

    await vi.waitFor(() => expect(wrapper.text()).toContain('可售總量須為大於 0 的整數'))
    expect(adminApi.createTicketType).not.toHaveBeenCalled()
  })

  it('切換綁座位模式時清空另一模式的欄位（雙向）', async () => {
    mockData({ A: 1 })
    const wrapper = await mountDrawer()

    await selectZone(wrapper, 'A')
    await toggleRequiresSeat(wrapper)
    await fillField(wrapper, '票種名稱', '搖滾區')
    await fillField(wrapper, '可售總量', '10')
    await toggleRequiresSeat(wrapper)
    expect(checkedZones(wrapper)).toEqual([])

    await toggleRequiresSeat(wrapper)
    expect(inputValue(wrapper, '票種名稱')).toBe('')
    expect(inputValue(wrapper, '可售總量')).toBe('')
  })

  it.each(unknownResults)('AWU-CREATE-RESULT-002 %s：座位制結果不明時重新查詢，A 區變已建立並取消選取，票價保留', async (_name, buildError) => {
    mockData({ A: 1, B: 1 })
    vi.mocked(adminApi.createTicketType).mockRejectedValue(buildError())
    reloadTicketTypes.mockResolvedValue([buildTicketType({ zoneCode: 'A' })])
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)

    expect(wrapper.text()).toContain('可能已建立')
    expect(reloadTicketTypes).toHaveBeenCalledWith('event-a')
    expect(zoneOptions(wrapper)[0]?.find('input').element.disabled).toBe(true)
    expect(checkedZones(wrapper)).toEqual([])
    expect(inputValue(wrapper, '票價')).toBe('100.00')

    await submitForm(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain('請選擇分區'))
    expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)
  })

  it.each(unknownResults)('AWU-CREATE-RESULT-003 %s：計數制結果不明時提示先查看票種清單、保留輸入並重新查詢', async (_name, buildError) => {
    mockData({ A: 1 })
    vi.mocked(adminApi.createTicketType).mockRejectedValue(buildError())
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '計數制')
    await submitAndSettle(wrapper)

    expect(wrapper.text()).toContain('票種可能已建立，請先查看該活動的票種清單再重試')
    expect(reloadTicketTypes).toHaveBeenCalledWith('event-a')
    expect(inputValue(wrapper, '票種名稱')).toBe('搖滾區')
    expect(inputValue(wrapper, '可售總量')).toBe('10')
    expect(inputValue(wrapper, '票價')).toBe('100.00')
  })

  it('AWU-CREATE-RESULT-003 結果不明後送出未填完的表單時，可能已建立的提示仍保留，直到真正送出下一筆', async () => {
    mockData({ A: 1 })
    vi.mocked(adminApi.createTicketType).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const wrapper = await mountDrawer()
    await fillValidForm(wrapper, '計數制')
    await submitAndSettle(wrapper)

    await fillField(wrapper, '可售總量', '')
    await submitForm(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain('可售總量須為大於 0 的整數'))

    expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('票種可能已建立')

    await fillField(wrapper, '可售總量', '10')
    await submitForm(wrapper)
    await vi.waitFor(() => expect(adminApi.createTicketType).toHaveBeenCalledTimes(2))
    await flushPromises()

    expect(wrapper.text()).not.toContain('票種可能已建立')
  })

  it.each(['座位制', '計數制'] as const)('AWU-CREATE-RESULT-005 %s建立成功但重新查詢失敗時不顯示建立失敗', async (mode) => {
    mockData({ A: 1 })
    reloadTicketTypes.mockRejectedValue(new ApiError(500, { detail: '查詢票種失敗' }))
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, mode)
    await submitAndSettle(wrapper)

    expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).not.toContain('建立票種失敗')
    expect(wrapper.text()).not.toContain('可能已建立')
    expect(wrapper.text()).toContain('查詢票種失敗')
    expect(inputValue(wrapper, '票價')).toBe('')
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').some((button) => button.text() === '重試')).toBe(true)
  })

  it('建立成功但重新查詢票種失敗時，剛建立的分區仍不可選', async () => {
    mockData({ A: 1, B: 1 })
    reloadTicketTypes.mockRejectedValue(new Error('boom'))
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)

    expect(zoneOptions(wrapper)[0]?.find('input').element.disabled).toBe(true)
    expect(zoneOptions(wrapper)[0]?.text()).toContain('NT$100')
    expect(zoneOptions(wrapper)[1]?.find('input').element.disabled).toBe(false)
  })

  it.each(['座位制', '計數制'] as const)('AWU-CREATE-RESULT-006 %s結果不明且重新查詢未回應或失敗時不可送出，重試成功後恢復', async (mode) => {
    mockData({ A: 1 })
    vi.mocked(adminApi.createTicketType).mockRejectedValue(new TypeError('Failed to fetch'))
    const deferred = createDeferred<TicketType[]>()
    reloadTicketTypes.mockReturnValueOnce(deferred.promise).mockResolvedValueOnce([])
    const wrapper = await mountDrawer()

    await fillValidForm(wrapper, mode)
    await submitAndSettle(wrapper)

    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    await submitForm(wrapper)
    expect(adminApi.createTicketType).toHaveBeenCalledTimes(1)

    deferred.reject(new ApiError(500, { detail: '查詢票種失敗' }))
    await flushPromises()

    expect(wrapper.text()).toContain('可能已建立')
    expect(wrapper.text()).toContain('查詢票種失敗')
    expect(inputValue(wrapper, '票價')).toBe('100.00')
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()

    await clickRetry(wrapper)

    expect(reloadTicketTypes).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('查詢票種失敗')
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it.each([
    ['成功', (deferred: ReturnType<typeof createDeferred<TicketType[]>>) => deferred.resolve([buildTicketType({ zoneCode: 'A' })])],
    ['失敗', (deferred: ReturnType<typeof createDeferred<TicketType[]>>) => deferred.reject(new ApiError(500, { detail: '查詢票種失敗' }))],
  ])('活動 A 建立後的重新查詢在改開活動 B 後才%s時，不影響活動 B', async (_name, settle) => {
    mockData({ A: 1 })
    const reloadOfEventA = createDeferred<TicketType[]>()
    reloadTicketTypes.mockReturnValueOnce(reloadOfEventA.promise)
    const wrapper = await mountDrawer()
    await fillValidForm(wrapper, '座位制')
    await submitAndSettle(wrapper)
    expect(reloadTicketTypes).toHaveBeenCalledWith('event-a')

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, event: eventB })
    await flushPromises()
    settle(reloadOfEventA)
    await flushPromises()

    expect(zoneTexts(wrapper)).toEqual(['A · 1 席'])
    expect(wrapper.text()).not.toContain('查詢票種失敗')
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
  })
})
