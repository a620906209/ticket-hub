import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import ElementPlus, { ElMessage, ElMessageBox } from 'element-plus'
import SeatMapEditPage from './SeatMapEditPage.vue'
import * as seatMapsApi from '../../api/seatMaps'
import * as authApi from '../../api/auth'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'
import type { AdminSeat, AdminSeatMapDetail } from '../../types/apiResponses'

vi.mock('../../api/seatMaps')
vi.mock('../../api/auth')

const UNUSED_TEXT = '目前沒有活動使用這張座位圖，可以修改分區、座號、排，也可以增刪座位。'
const USED_TEXT = '已有活動使用這張座位圖，只能設定排；已有訂單的排不能修改。需要改分區、座號或座位時，請另建新座位圖。'
const UNKNOWN_TEXT = '未收到儲存結果，變更可能已儲存。請重新載入確認；直接再存一次也不會重複套用。'

const seat = (zoneCode: string, seatNumber: string, rowLabel: string | null = null, isRowLocked = false): AdminSeat => ({
  id: `${zoneCode}-${seatNumber}`,
  zoneCode,
  seatNumber,
  rowLabel,
  isRowLocked,
})

const range = (zoneCode: string, from: number, to: number, rowLabel: string | null = null, isRowLocked = false): AdminSeat[] =>
  Array.from({ length: to - from + 1 }, (_, index) => seat(zoneCode, String(from + index), rowLabel, isRowLocked))

function detail(seats: AdminSeat[], overrides: Partial<AdminSeatMapDetail> = {}): AdminSeatMapDetail {
  return {
    id: 'map-1',
    venueId: 'venue-1',
    venueName: '大巨蛋',
    ordinal: 2,
    seatCount: seats.length,
    seatsWithoutRowCount: seats.filter((item) => item.rowLabel === null).length,
    isUsedByEvents: false,
    version: 4,
    seats,
    ...overrides,
  }
}

const loadWith = (seats: AdminSeat[], overrides: Partial<AdminSeatMapDetail> = {}) =>
  vi.mocked(seatMapsApi.getAdminSeatMap).mockResolvedValue(detail(seats, overrides))

const stub = defineComponent({ render: () => h('div') })

let router: Router

async function openPage(): Promise<VueWrapper> {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/platform/seat-maps', name: 'platform-seat-maps', component: stub },
      { path: '/platform/seat-maps/:seatMapId', name: 'platform-seat-map-edit', component: SeatMapEditPage },
      { path: '/login', name: 'login', component: stub },
    ],
  })
  await router.push('/platform/seat-maps/map-1')
  const wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [ElementPlus, router] } })
  await flushPromises()
  return wrapper
}

const editPath = '/platform/seat-maps/map-1'
const findRows = (wrapper: VueWrapper) => wrapper.findAll('.seat-table .el-table__body tbody tr')
const rowInput = (wrapper: VueWrapper, key: string, label: string) => wrapper.find(`input[data-seat="${key}"][aria-label="${label}"]`)
const deleteButton = (wrapper: VueWrapper, key: string) => wrapper.find(`button[data-seat="${key}"]`)
const changeCount = (wrapper: VueWrapper) => wrapper.find('.change-count').text()
const saveButton = (wrapper: VueWrapper) => wrapper.find<HTMLButtonElement>('button.seatmap-save')
const isDisabled = (wrapper: VueWrapper, selector: string) => wrapper.find<HTMLButtonElement>(selector).element.disabled

async function setField(wrapper: VueWrapper, selector: string, value: unknown): Promise<void> {
  ;(wrapper.findComponent(selector) as VueWrapper).vm.$emit('update:modelValue', value)
  await flushPromises()
}

async function click(wrapper: VueWrapper, selector: string): Promise<void> {
  await wrapper.find(selector).trigger('click')
  await flushPromises()
}

async function editSeat(wrapper: VueWrapper, key: string, label: string, value: string): Promise<void> {
  await rowInput(wrapper, key, label).setValue(value)
  await flushPromises()
}

async function fillRows(wrapper: VueWrapper, fields: { zone?: string; start?: unknown; end?: unknown; mode?: 'fixed' | 'perRow'; rowLabel?: string; seatsPerRow?: unknown; firstRow?: unknown }): Promise<void> {
  if (fields.zone !== undefined) await setField(wrapper, '.rows-zone', fields.zone)
  if ('start' in fields) await setField(wrapper, '.rows-start', fields.start)
  if ('end' in fields) await setField(wrapper, '.rows-end', fields.end)
  if (fields.mode) await setField(wrapper, '.rows-mode', fields.mode)
  if (fields.rowLabel !== undefined) await setField(wrapper, '.rows-label', fields.rowLabel)
  if ('seatsPerRow' in fields) await setField(wrapper, '.rows-per-row', fields.seatsPerRow)
  if ('firstRow' in fields) await setField(wrapper, '.rows-first-row', fields.firstRow)
}

async function addBatch(wrapper: VueWrapper, zone: string, start: number, end: number, seatsPerRow?: number): Promise<void> {
  await setField(wrapper, '.batch-zone', zone)
  await setField(wrapper, '.batch-start', start)
  await setField(wrapper, '.batch-end', end)
  await setField(wrapper, '.batch-per-row', seatsPerRow)
}

const rowValues = (wrapper: VueWrapper, keys: string[]) => keys.map((key) => (rowInput(wrapper, key, '排').element as HTMLInputElement).value)

let confirmSpy: MockInstance
let successSpy: MockInstance

const confirmMessage = () => String(confirmSpy.mock.calls.at(-1)?.[0] ?? '')
const accept = () => confirmSpy.mockResolvedValue('confirm' as never)
const dismiss = () => confirmSpy.mockRejectedValue('cancel')

async function save(wrapper: VueWrapper): Promise<void> {
  await click(wrapper, 'button.seatmap-save')
}

function fireBeforeUnload(): boolean {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('SeatMapEditPage 編輯座位圖', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    setActivePinia(createPinia())
    const authStore = useAuthStore()
    authStore.accessToken = 'access-token'
    authStore.member = { id: '1', email: 'admin@example.com', displayName: 'Admin', role: 'Admin', isActive: true,
      hasRegisteredRealName: false, realName: null, nationalIdLast4Masked: null }
    vi.mocked(seatMapsApi.getAdminSeatMap).mockReset()
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockReset().mockResolvedValue(undefined as never)
    vi.mocked(seatMapsApi.updateSeatMapRows).mockReset().mockResolvedValue(undefined as never)
    vi.mocked(authApi.logout).mockReset().mockResolvedValue()
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm')
    accept()
    successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }))
  })

  it('[AWU-SEATMAP-EDIT-002] 未使用的座位圖顯示說明與全部操作', async () => {
    loadWith([seat('A', '1', '1'), seat('A', '2')])

    const wrapper = await openPage()

    expect(wrapper.text()).toContain(UNUSED_TEXT)
    expect(wrapper.text()).toContain('大巨蛋')
    expect(wrapper.text()).toContain('座位圖 2（2 個座位）')
    for (const selector of ['.rows-section', '.rename-section', '.delete-section', '.batch-section']) {
      expect(wrapper.find(selector).exists(), selector).toBe(true)
    }
    for (const label of ['分區代碼', '座位編號', '排']) {
      expect(rowInput(wrapper, 'A-1', label).exists(), label).toBe(true)
    }
    expect(deleteButton(wrapper, 'A-1').exists()).toBe(true)
  })

  it('[AWU-SEATMAP-EDIT-002] 使用中的座位圖只能設定沒有鎖住的座位的排', async () => {
    loadWith([seat('A', '1', '1', true), seat('A', '2'), seat('A', '3', '5')], { isUsedByEvents: true })

    const wrapper = await openPage()

    expect(wrapper.text()).toContain(USED_TEXT)
    expect(wrapper.find('.rows-section').exists()).toBe(true)
    for (const selector of ['.rename-section', '.delete-section', '.batch-section', 'button[data-seat]']) {
      expect(wrapper.find(selector).exists(), selector).toBe(false)
    }
    expect(wrapper.findAll('.seat-table input').map((input) => [input.attributes('data-seat'), input.attributes('aria-label')])).toEqual([
      ['A-2', '排'],
      ['A-3', '排'],
    ])
    expect(findRows(wrapper)[0].findAll('td')[2].text()).toBe('1')
    expect(findRows(wrapper).map((row) => row.text().includes('已有訂單'))).toEqual([true, false, false])
  })

  it('[AWU-SEATMAP-EDIT-003] 依每排座位數設定排，變更數為 45', async () => {
    loadWith(range('A', 1, 45))
    const wrapper = await openPage()

    await fillRows(wrapper, { zone: 'A', start: 1, end: 45, mode: 'perRow', seatsPerRow: 20, firstRow: 3 })
    await click(wrapper, 'button.rows-apply')

    expect(rowValues(wrapper, ['A-1', 'A-20', 'A-21', 'A-40', 'A-41', 'A-45'])).toEqual(['3', '3', '4', '4', '5', '5'])
    expect(changeCount(wrapper)).toContain('45')
  })

  it('[AWU-SEATMAP-EDIT-004] 使用中時套用前顯示設定、略過與改掉既有排的席數，鎖住的不變', async () => {
    loadWith([...range('A', 1, 2, '1', true), ...range('A', 3, 4, '5'), seat('A', '5', '2'), ...range('A', 6, 10)], {
      isUsedByEvents: true,
    })
    const wrapper = await openPage()

    await fillRows(wrapper, { zone: 'A', start: 1, end: 10, rowLabel: '2' })

    expect(wrapper.find('.rows-section').text()).toContain('將設定 8 席，略過 2 席，其中 2 席會改掉既有的排')
    await click(wrapper, 'button.rows-apply')
    expect(findRows(wrapper).slice(0, 2).map((row) => row.findAll('td')[2].text())).toEqual(['1', '1'])
    expect(rowValues(wrapper, ['A-3', 'A-5', 'A-10'])).toEqual(['2', '2', '2'])
    expect(changeCount(wrapper)).toContain('7')
  })

  it('沒有座位會改掉既有排時，不顯示改掉的席數', async () => {
    loadWith(range('A', 1, 3), { isUsedByEvents: true })
    const wrapper = await openPage()

    await fillRows(wrapper, { zone: 'A', start: 1, end: 3, rowLabel: '2' })

    expect(wrapper.find('.rows-section').text()).toContain('將設定 3 席，略過 0 席')
    expect(wrapper.find('.rows-section').text()).not.toContain('會改掉既有的排')
  })

  it('[AWU-SEATMAP-EDIT-005] 非整數座號不被批次設定，但可單獨設定', async () => {
    loadWith([seat('A', '1'), seat('A', '2'), seat('A', '05'), seat('A', 'A5')])
    const wrapper = await openPage()

    await fillRows(wrapper, { zone: 'A', start: 1, end: 10, rowLabel: '1' })
    await click(wrapper, 'button.rows-apply')

    expect(rowValues(wrapper, ['A-1', 'A-2', 'A-05', 'A-A5'])).toEqual(['1', '1', '', ''])
    await editSeat(wrapper, 'A-05', '排', '9')
    expect(rowValues(wrapper, ['A-05'])).toEqual(['9'])
    expect(changeCount(wrapper)).toContain('3')
  })

  it('[AWU-SEATMAP-EDIT-006] 改名、刪除、新增後以載入時版本送出整張座位一次', async () => {
    loadWith(range('A', 1, 10))
    const wrapper = await openPage()

    await setField(wrapper, '.rename-from', 'A')
    await setField(wrapper, '.rename-to', 'B')
    await click(wrapper, 'button.rename-apply')
    await setField(wrapper, '.delete-zone', 'B')
    await setField(wrapper, '.delete-start', 9)
    await setField(wrapper, '.delete-end', 10)
    expect(wrapper.find('.delete-section').text()).toContain('將刪除 2 席')
    await click(wrapper, 'button.delete-apply')
    await addBatch(wrapper, 'C', 1, 5)
    await click(wrapper, 'button.batch-add')

    expect(changeCount(wrapper)).toContain('15')
    await save(wrapper)

    expect(confirmMessage()).toContain('新增 5 席、修改 8 席、刪除 2 席')
    expect(seatMapsApi.replaceSeatMapSeats).toHaveBeenCalledTimes(1)
    const [id, version, seats] = vi.mocked(seatMapsApi.replaceSeatMapSeats).mock.calls[0]
    expect([id, version]).toEqual(['map-1', 4])
    expect(seats.map((item) => `${item.zoneCode}${item.seatNumber}`)).toEqual([
      'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'C1', 'C2', 'C3', 'C4', 'C5',
    ])
    expect(successSpy).toHaveBeenCalledTimes(1)
  })

  it('[AWU-SEATMAP-EDIT-007] 改名造成重複時不呼叫 API、不顯示確認', async () => {
    loadWith([seat('A', '1'), seat('B', '1')])
    const wrapper = await openPage()

    await setField(wrapper, '.rename-from', 'A')
    await setField(wrapper, '.rename-to', 'B')
    await click(wrapper, 'button.rename-apply')
    await save(wrapper)

    expect(wrapper.text()).toContain('座位重複：B 區 1 號')
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(seatMapsApi.replaceSeatMapSeats).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-008] 使用中時確認後只送出排有變更的座位，取消時不送出', async () => {
    const locked = range('A', 1, 2, '2', true)
    loadWith([...locked, ...range('A', 3, 5, '5'), ...range('A', 6, 100)], { isUsedByEvents: true })
    const wrapper = await openPage()
    await fillRows(wrapper, { zone: 'A', start: 6, end: 24, rowLabel: '1' })
    await click(wrapper, 'button.rows-apply')
    await editSeat(wrapper, 'A-25', '排', ' 2 ')
    await editSeat(wrapper, 'A-3', '排', '6')
    await editSeat(wrapper, 'A-4', '排', '6')
    await editSeat(wrapper, 'A-5', '排', '2')

    dismiss()
    await save(wrapper)
    for (const text of ['補上 20 席', '改掉 3 席', '有訂單後就不能再改', '2 席改到已有訂單的排', '儲存後就不能再改']) {
      expect(confirmMessage()).toContain(text)
    }
    expect(seatMapsApi.updateSeatMapRows).not.toHaveBeenCalled()
    expect(changeCount(wrapper)).toContain('23')

    accept()
    loadWith([...locked, ...range('A', 3, 100, '1')], { isUsedByEvents: true, version: 5 })
    await save(wrapper)

    expect(seatMapsApi.updateSeatMapRows).toHaveBeenCalledTimes(1)
    const [id, version, rows] = vi.mocked(seatMapsApi.updateSeatMapRows).mock.calls[0]
    expect([id, version]).toEqual(['map-1', 4])
    expect(rows).toEqual([
      { seatId: 'A-3', rowLabel: '6' },
      { seatId: 'A-4', rowLabel: '6' },
      { seatId: 'A-5', rowLabel: '2' },
      ...Array.from({ length: 19 }, (_, index) => ({ seatId: `A-${index + 6}`, rowLabel: '1' })),
      { seatId: 'A-25', rowLabel: '2' },
    ])
    expect(seatMapsApi.replaceSeatMapSeats).not.toHaveBeenCalled()
    expect(seatMapsApi.getAdminSeatMap).toHaveBeenCalledTimes(2)
    expect(changeCount(wrapper)).toContain('0')
    expect(saveButton(wrapper).element.disabled).toBe(true)
  })

  it('[AWU-SEATMAP-EDIT-008] 排名稱只有大小寫或分區不同時，不算改到已有訂單的排', async () => {
    loadWith([seat('A', '1', 'a', true), seat('A', '2'), seat('B', '1')], { isUsedByEvents: true })
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-2', '排', 'A')
    await editSeat(wrapper, 'B-1', '排', 'a')

    dismiss()
    await save(wrapper)

    expect(confirmMessage()).toContain('補上 2 席')
    expect(confirmMessage()).not.toContain('改到已有訂單的排')
  })

  it('[AWU-SEATMAP-EDIT-023] 使用中時不能清除排，改填後可以儲存', async () => {
    loadWith([seat('A', '1', '1')], { isUsedByEvents: true })
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '')

    await save(wrapper)

    expect(wrapper.find('.save-bar').text()).toContain('使用中的座位圖不能清除排')
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(seatMapsApi.updateSeatMapRows).not.toHaveBeenCalled()
    expect(changeCount(wrapper)).toContain('1')

    await editSeat(wrapper, 'A-1', '排', '3')
    await save(wrapper)

    expect(vi.mocked(seatMapsApi.updateSeatMapRows).mock.calls[0][2]).toEqual([{ seatId: 'A-1', rowLabel: '3' }])
  })

  it('[AWU-SEATMAP-EDIT-024] 儲存時該排已有訂單，重新載入後該排唯讀', async () => {
    loadWith([seat('A', '1', '2')], { isUsedByEvents: true })
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '3')
    vi.mocked(seatMapsApi.updateSeatMapRows).mockRejectedValue(new ApiError(409, { status: 409, detail: 'A 區第 2 排已有訂單，不能修改。' }))

    await save(wrapper)

    expect(wrapper.text()).toContain('A 區第 2 排已有訂單，不能修改。')
    expect(rowValues(wrapper, ['A-1'])).toEqual(['3'])

    loadWith([seat('A', '1', '2', true)], { isUsedByEvents: true })
    await click(wrapper, 'button.seatmap-reload')

    expect(rowInput(wrapper, 'A-1', '排').exists()).toBe(false)
    expect(findRows(wrapper)[0].findAll('td')[2].text()).toBe('2')
    expect(findRows(wrapper)[0].text()).toContain('已有訂單')
    expect(changeCount(wrapper)).toContain('0')
  })

  it('[AWU-SEATMAP-EDIT-009] 409 顯示原因並保留變更，確認重新載入後顯示最新內容', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(new ApiError(409, { status: 409, detail: '座位圖已被修改，請重新載入。' }))
    await save(wrapper)

    expect(wrapper.text()).toContain('座位圖已被修改，請重新載入。')
    expect(changeCount(wrapper)).toContain('1')
    expect(rowValues(wrapper, ['A-1'])).toEqual(['1'])

    loadWith([seat('A', '1', '7')], { version: 5 })
    dismiss()
    await click(wrapper, 'button.seatmap-reload')
    expect(rowValues(wrapper, ['A-1'])).toEqual(['1'])

    accept()
    await click(wrapper, 'button.seatmap-reload')
    expect(confirmMessage()).toContain('放棄')
    expect(rowValues(wrapper, ['A-1'])).toEqual(['7'])
    expect(changeCount(wrapper)).toContain('0')
    expect(wrapper.text()).not.toContain('座位圖已被修改')
  })

  it('[AWU-SEATMAP-EDIT-009] 重新載入失敗時保留尚未儲存的變更，可再次重新載入', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(new ApiError(409, { status: 409, detail: '座位圖已被修改，請重新載入。' }))
    await save(wrapper)
    vi.mocked(seatMapsApi.getAdminSeatMap).mockRejectedValueOnce(new ApiError(500, { status: 500, detail: '伺服器錯誤' }))

    await click(wrapper, 'button.seatmap-reload')

    expect(wrapper.text()).toContain('伺服器錯誤')
    expect(rowValues(wrapper, ['A-1'])).toEqual(['1'])
    expect(changeCount(wrapper)).toContain('1')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)
  })

  it.each([
    ['409', new ApiError(409, { status: 409, detail: '座位圖已被修改，請重新載入。' }), '座位圖已被修改，請重新載入。'],
    ['結果不明', new RequestTimeoutError(), UNKNOWN_TEXT],
  ])('[AWU-SEATMAP-EDIT-009] %s之後改出檢查不過的內容再儲存，仍可重新載入，修正後恢復原本的原因', async (_, error, reason) => {
    loadWith([seat('A', '1'), seat('A', '2')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(error)
    await save(wrapper)

    await editSeat(wrapper, 'A-1', '座位編號', '2')
    await save(wrapper)

    expect(wrapper.find('.save-error').text()).toContain('座位重複：A 區 2 號')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)

    await editSeat(wrapper, 'A-1', '座位編號', '3')

    expect(wrapper.find('.save-error').text()).toContain(reason)
    expect(wrapper.find('.save-error').text()).not.toContain('座位重複')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)
    expect(seatMapsApi.replaceSeatMapSeats).toHaveBeenCalledTimes(1)
  })

  it('[AWU-SEATMAP-EDIT-009] 檢查不過時重新載入失敗，顯示重新載入失敗的原因', async () => {
    loadWith([seat('A', '1'), seat('A', '2')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(new ApiError(409, { status: 409, detail: '座位圖已被修改，請重新載入。' }))
    await save(wrapper)
    await editSeat(wrapper, 'A-1', '座位編號', '2')
    await save(wrapper)
    vi.mocked(seatMapsApi.getAdminSeatMap).mockRejectedValueOnce(new ApiError(500, { status: 500, detail: '伺服器錯誤' }))

    await click(wrapper, 'button.seatmap-reload')

    expect(wrapper.find('.save-error').text()).toContain('伺服器錯誤')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)
  })

  it('[AWU-SEATMAP-EDIT-009] 409 之後再次儲存但取消確認，仍可重新載入', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(new ApiError(409, { status: 409, detail: '座位圖已被修改，請重新載入。' }))
    await save(wrapper)

    dismiss()
    await save(wrapper)

    expect(wrapper.find('.save-error').text()).toContain('座位圖已被修改，請重新載入。')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)
  })

  it.each([
    ['逾時', new RequestTimeoutError()],
    ['網路中斷', new TypeError('Failed to fetch')],
    ['502', new ApiError(502, { status: 502 })],
    ['504', new ApiError(504, { status: 504 })],
  ])('[AWU-SEATMAP-EDIT-010] 結果不明（%s）顯示說明並保留變更', async (_, error) => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockRejectedValue(error)

    await save(wrapper)

    expect(wrapper.text()).toContain(UNKNOWN_TEXT)
    expect(changeCount(wrapper)).toContain('1')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(true)
    expect(seatMapsApi.replaceSeatMapSeats).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['未使用', false],
    ['使用中', true],
  ])('[AWU-SEATMAP-EDIT-025] 超過限流（%s的座位圖）顯示訊息並保留變更，可直接再次儲存', async (_, isUsedByEvents) => {
    loadWith([seat('A', '1')], { isUsedByEvents })
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    const saveApi = vi.mocked(isUsedByEvents ? seatMapsApi.updateSeatMapRows : seatMapsApi.replaceSeatMapSeats)
    saveApi.mockRejectedValueOnce(new ApiError(429, { status: 429, title: 'TooManyRequests' }))

    await save(wrapper)

    expect(wrapper.find('.save-error').text()).toContain('請求過於頻繁，請稍後再試')
    expect(changeCount(wrapper)).toContain('1')
    expect(wrapper.find('button.seatmap-reload').exists()).toBe(false)
    expect(saveButton(wrapper).element.disabled).toBe(false)

    await save(wrapper)

    expect(saveApi).toHaveBeenCalledTimes(2)
    expect(saveApi.mock.calls[1]).toEqual(saveApi.mock.calls[0])
    expect(successSpy).toHaveBeenCalledWith('已儲存座位圖')
    expect(wrapper.find('.save-error').exists()).toBe(false)
  })

  it('[AWU-SEATMAP-EDIT-011] 儲存中不能再送出或編輯，失敗後顯示原因且可再次儲存', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    // 先填成可套用的狀態，儲存中的停用才不會是欄位不完整造成的
    await fillRows(wrapper, { zone: 'A', start: 1, end: 1, mode: 'fixed', rowLabel: '2' })
    await setField(wrapper, '.delete-zone', 'A')
    await setField(wrapper, '.delete-start', 1)
    await setField(wrapper, '.delete-end', 1)
    const bulkButtons = ['button.rows-apply', 'button.rename-apply', 'button.delete-apply', 'button.batch-add']
    for (const selector of bulkButtons) {
      expect(isDisabled(wrapper, selector), selector).toBe(false)
    }
    let reject!: (error: unknown) => void
    vi.mocked(seatMapsApi.replaceSeatMapSeats).mockReturnValueOnce(new Promise((_, rejectPromise) => { reject = rejectPromise }))

    await save(wrapper)
    await saveButton(wrapper).trigger('click')
    await flushPromises()

    expect(seatMapsApi.replaceSeatMapSeats).toHaveBeenCalledTimes(1)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    for (const label of ['分區代碼', '座位編號', '排']) {
      expect((rowInput(wrapper, 'A-1', label).element as HTMLInputElement).disabled, label).toBe(true)
    }
    expect(deleteButton(wrapper, 'A-1').attributes('disabled')).toBeDefined()
    for (const selector of bulkButtons) {
      expect(isDisabled(wrapper, selector), selector).toBe(true)
    }

    reject(new ApiError(500, { status: 500, detail: '儲存時發生錯誤' }))
    await flushPromises()

    expect(wrapper.text()).toContain('儲存時發生錯誤')
    expect(changeCount(wrapper)).toContain('1')
    expect(saveButton(wrapper).element.disabled).toBe(false)
  })

  it('[AWU-SEATMAP-EDIT-012] 有變更時離開須確認，取消留下、確認離開', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')

    dismiss()
    await router.push('/platform/seat-maps')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe(editPath)
    expect(rowValues(wrapper, ['A-1'])).toEqual(['1'])

    accept()
    await router.push('/platform/seat-maps')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/platform/seat-maps')
    expect(confirmSpy).toHaveBeenCalledTimes(2)
  })

  it('[AWU-SEATMAP-EDIT-012] 切換到另一張座位圖同樣須確認', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')
    dismiss()

    await router.push('/platform/seat-maps/map-2')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe(editPath)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
  })

  it('[AWU-SEATMAP-EDIT-012] 沒有變更時直接離開', async () => {
    loadWith([seat('A', '1')])
    await openPage()

    await router.push('/platform/seat-maps')

    expect(router.currentRoute.value.path).toBe('/platform/seat-maps')
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-012] beforeunload 只在有變更時攔下', async () => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    expect(fireBeforeUnload()).toBe(false)

    await editSeat(wrapper, 'A-1', '排', '1')
    expect(fireBeforeUnload()).toBe(true)

    wrapper.unmount()
    expect(fireBeforeUnload()).toBe(false)
  })

  it.each([
    ['登出', () => useAuthStore().logout()],
    // 沒有保存的 Refresh Token 時換發即判定登入失效
    ['登入失效', () => useAuthStore().refreshSession()],
  ])('[AWU-SEATMAP-EDIT-012] 有變更時%s，直接到登入頁不詢問', async (_, endSession) => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await editSeat(wrapper, 'A-1', '排', '1')

    await endSession()
    expect(fireBeforeUnload()).toBe(false)
    await router.push('/login')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/login')
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-013] 404 顯示找不到座位圖與返回清單連結', async () => {
    vi.mocked(seatMapsApi.getAdminSeatMap).mockRejectedValue(new ApiError(404, { status: 404 }))

    const wrapper = await openPage()

    expect(wrapper.text()).toContain('找不到這張座位圖')
    expect(wrapper.find('.seatmap-retry').exists()).toBe(false)
    await click(wrapper, 'a.back-to-list')
    expect(router.currentRoute.value.path).toBe('/platform/seat-maps')
  })

  it('[AWU-SEATMAP-EDIT-013] 載入失敗顯示錯誤與重試，重試後顯示座位', async () => {
    loadWith([seat('A', '1')])
    vi.mocked(seatMapsApi.getAdminSeatMap).mockRejectedValueOnce(new ApiError(500, { status: 500, detail: '伺服器錯誤' }))
    const wrapper = await openPage()
    expect(wrapper.text()).toContain('伺服器錯誤')

    await click(wrapper, '.seatmap-retry')

    expect(findRows(wrapper)).toHaveLength(1)
    expect(wrapper.text()).not.toContain('伺服器錯誤')
  })

  it.each([true, false])('[AWU-SEATMAP-EDIT-018] 沒有變更時儲存停用（使用中=%s）', async (isUsedByEvents) => {
    loadWith([seat('A', '1')], { isUsedByEvents })
    const wrapper = await openPage()

    expect(saveButton(wrapper).element.disabled).toBe(true)
    await save(wrapper)
    expect(seatMapsApi.replaceSeatMapSeats).not.toHaveBeenCalled()
    expect(seatMapsApi.updateSeatMapRows).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-018] 修改後可儲存，改回原值後再次停用', async () => {
    loadWith([seat('A', '1', '1')])
    const wrapper = await openPage()

    await editSeat(wrapper, 'A-1', '排', '2')
    expect(saveButton(wrapper).element.disabled).toBe(false)
    await editSeat(wrapper, 'A-1', '排', '1')
    expect(saveButton(wrapper).element.disabled).toBe(true)
  })

  it.each([
    { name: '分區代碼空白', act: (w: VueWrapper) => editSeat(w, 'A-1', '分區代碼', ' '), error: '分區代碼與座位號碼不可空白' },
    { name: '座位編號空白', act: (w: VueWrapper) => editSeat(w, 'A-1', '座位編號', ''), error: '分區代碼與座位號碼不可空白' },
    { name: '分區代碼 51 字', act: (w: VueWrapper) => editSeat(w, 'A-1', '分區代碼', 'Z'.repeat(51)), error: '分區代碼與座位號碼長度不可超過 50 字' },
    { name: '座位編號 51 字', act: (w: VueWrapper) => editSeat(w, 'A-1', '座位編號', '9'.repeat(51)), error: '分區代碼與座位號碼長度不可超過 50 字' },
    { name: '排 11 字', act: (w: VueWrapper) => editSeat(w, 'A-1', '排', 'R'.repeat(11)), error: '排的長度不可超過 10 字' },
    { name: '沒有任何座位', act: (w: VueWrapper) => click(w, 'button[data-seat="A-1"]'), error: '請至少加入一個座位' },
  ])('[AWU-SEATMAP-EDIT-015] $name 時不送出', async ({ act, error }) => {
    loadWith([seat('A', '1')])
    const wrapper = await openPage()
    await act(wrapper)

    await save(wrapper)

    expect(wrapper.find('.save-bar').text()).toContain(error)
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(seatMapsApi.replaceSeatMapSeats).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-015] 50,001 席時不送出，座位表仍只顯示 100 列', async () => {
    loadWith(range('A', 1, 50_001))
    const wrapper = await openPage()
    expect(findRows(wrapper)).toHaveLength(100)
    await editSeat(wrapper, 'A-1', '排', '1')

    await save(wrapper)

    expect(wrapper.find('.save-bar').text()).toContain('座位總數超過上限 50,000 席')
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(seatMapsApi.replaceSeatMapSeats).not.toHaveBeenCalled()
  })

  it('[AWU-SEATMAP-EDIT-016] 單席修改與刪除', async () => {
    loadWith(range('A', 1, 4))
    const wrapper = await openPage()

    await editSeat(wrapper, 'A-1', '分區代碼', 'B')
    await editSeat(wrapper, 'A-2', '座位編號', '20')
    await editSeat(wrapper, 'A-3', '排', '1')
    await click(wrapper, 'button[data-seat="A-4"]')
    await save(wrapper)

    expect(confirmMessage()).toContain('新增 0 席、修改 3 席、刪除 1 席')
    expect(vi.mocked(seatMapsApi.replaceSeatMapSeats).mock.calls[0][2]).toEqual([
      { zoneCode: 'B', seatNumber: '1' },
      { zoneCode: 'A', seatNumber: '20' },
      { zoneCode: 'A', seatNumber: '3', rowLabel: '1' },
    ])
  })

  it('[AWU-SEATMAP-EDIT-017] 分區篩選回到第 1 頁，並只標示已修改的座位', async () => {
    loadWith([...range('A', 1, 150), ...range('B', 1, 2)])
    const wrapper = await openPage()
    ;(wrapper.findComponent('.seat-pagination') as VueWrapper).vm.$emit('update:current-page', 2)
    await flushPromises()
    expect(findRows(wrapper)).toHaveLength(52)

    await setField(wrapper, '.zone-filter', 'B')

    expect(findRows(wrapper)).toHaveLength(2)
    await editSeat(wrapper, 'B-1', '排', '1')
    expect(findRows(wrapper).map((row) => row.text().includes('已修改'))).toEqual([true, false])
    expect(changeCount(wrapper)).toContain('1')
    await editSeat(wrapper, 'B-1', '排', '')
    expect(findRows(wrapper).map((row) => row.text().includes('已修改'))).toEqual([false, false])
    expect(changeCount(wrapper)).toContain('0')
  })

  it('篩選分區時修改分區代碼，正在編輯的列不會在輸入途中消失', async () => {
    loadWith([seat('A', '1'), seat('B', '1')])
    const wrapper = await openPage()
    await setField(wrapper, '.zone-filter', 'A')

    await rowInput(wrapper, 'A-1', '分區代碼').trigger('focusin')
    await editSeat(wrapper, 'A-1', '分區代碼', 'AB')

    expect(rowInput(wrapper, 'A-1', '分區代碼').exists()).toBe(true)
  })

  it('[AWU-SEATMAP-EDIT-017] 改掉分區後經過同列的刪除再離開座位表，該列不留在篩選結果', async () => {
    loadWith([seat('A', '1'), seat('A', '2'), seat('B', '1')])
    const wrapper = await openPage()
    await setField(wrapper, '.zone-filter', 'A')
    const focus = async (target: { element: Element }) => {
      ;(target.element as HTMLElement).focus()
      await flushPromises()
    }

    await focus(rowInput(wrapper, 'A-1', '分區代碼'))
    await editSeat(wrapper, 'A-1', '分區代碼', 'B')
    await focus(deleteButton(wrapper, 'A-1'))
    expect(rowInput(wrapper, 'A-1', '分區代碼').exists()).toBe(true)

    await focus(saveButton(wrapper))

    expect(rowInput(wrapper, 'A-1', '分區代碼').exists()).toBe(false)
    expect(findRows(wrapper)).toHaveLength(1)
  })

  it('[AWU-SEATMAP-EDIT-019] 批次新增接續既有排號，預覽與加入後一致', async () => {
    loadWith([...range('A', 1, 20, '1'), ...range('A', 21, 40, '2'), seat('A', 'VIP1', 'VIP'), seat('B', '1', 'VIP')])
    const wrapper = await openPage()
    const previews: string[] = []

    for (const [zone, start, end] of [['A', 41, 60], ['A', 61, 80], ['B', 2, 21]] as const) {
      await addBatch(wrapper, zone, start, end, 20)
      previews.push(wrapper.find('.batch-preview').text())
      await click(wrapper, 'button.batch-add')
    }

    expect(previews).toEqual([
      '將產生 A41~A60，共 20 席，第 3 排',
      '將產生 A61~A80，共 20 席，第 4 排',
      '將產生 B2~B21，共 20 席，第 1 排',
    ])
    await save(wrapper)
    const rows = new Map(vi.mocked(seatMapsApi.replaceSeatMapSeats).mock.calls[0][2].map((item) => [`${item.zoneCode}${item.seatNumber}`, item.rowLabel]))
    expect(['A41', 'A61', 'B2', 'B21'].map((key) => rows.get(key))).toEqual(['3', '4', '1', '1'])
  })

  it.each([
    { name: '未選分區', fields: { start: 1, end: 10, rowLabel: '1' } },
    { name: '起始號碼空白', fields: { zone: 'A', start: null, end: 10, rowLabel: '1' } },
    { name: '結束號碼空白', fields: { zone: 'A', start: 1, end: null, rowLabel: '1' } },
    { name: '起始號碼 0', fields: { zone: 'A', start: 0, end: 10, rowLabel: '1' } },
    { name: '起始大於結束', fields: { zone: 'A', start: 9, end: 1, rowLabel: '1' } },
    { name: '起始排號 0', fields: { zone: 'A', start: 1, end: 10, mode: 'perRow' as const, seatsPerRow: 5, firstRow: 0 } },
    { name: '固定排名稱空白', fields: { zone: 'A', start: 1, end: 10, rowLabel: ' ' } },
    { name: '固定排名稱 11 字', fields: { zone: 'A', start: 1, end: 10, rowLabel: 'R'.repeat(11) } },
    { name: '每排座位數空白', fields: { zone: 'A', start: 1, end: 10, mode: 'perRow' as const, seatsPerRow: null, firstRow: 1 } },
    { name: '起始排號空白', fields: { zone: 'A', start: 1, end: 10, mode: 'perRow' as const, seatsPerRow: 5, firstRow: null } },
    { name: '範圍內沒有座位', fields: { zone: 'A', start: 50, end: 60, rowLabel: '1' } },
  ])('[AWU-SEATMAP-EDIT-020] $name 時不能套用', async ({ fields }) => {
    loadWith(range('A', 1, 10))
    const wrapper = await openPage()

    await fillRows(wrapper, fields)

    expect(isDisabled(wrapper, 'button.rows-apply')).toBe(true)
    await click(wrapper, 'button.rows-apply')
    expect(changeCount(wrapper)).toContain('0')
  })

  it('[AWU-SEATMAP-EDIT-021] 清除排與修剪空白', async () => {
    loadWith(range('A', 1, 2, '1'))
    const wrapper = await openPage()

    await editSeat(wrapper, 'A-1', '排', '')
    await editSeat(wrapper, 'A-2', '排', ' 2 ')
    await save(wrapper)

    expect(confirmMessage()).toContain('修改 2 席')
    expect(vi.mocked(seatMapsApi.replaceSeatMapSeats).mock.calls[0][2]).toEqual([
      { zoneCode: 'A', seatNumber: '1' },
      { zoneCode: 'A', seatNumber: '2', rowLabel: '2' },
    ])
  })

  it('[AWU-SEATMAP-EDIT-022] 使用中時分組計入鎖住的座位', async () => {
    loadWith([...range('A', 1, 2, '1', true), ...range('A', 3, 10)], { isUsedByEvents: true })
    const wrapper = await openPage()

    await fillRows(wrapper, { zone: 'A', start: 1, end: 10, mode: 'perRow', seatsPerRow: 5, firstRow: 1 })
    expect(wrapper.find('.rows-section').text()).toContain('將設定 8 席，略過 2 席')
    await click(wrapper, 'button.rows-apply')

    expect(rowValues(wrapper, ['A-3', 'A-5', 'A-6', 'A-10'])).toEqual(['1', '1', '2', '2'])
  })
})
