import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { enableAutoUnmount, mount, flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import ElementPlus, { ElMessage } from 'element-plus'
import VenueListPage from './VenueListPage.vue'
import * as adminApi from '../../api/admin'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { VenueDetail, VenueSummary } from '../../types/apiResponses'
import { addBatch, clickButton, fillField, findVisibleButton } from './seatMapTestActions'

vi.mock('../../api/admin')
enableAutoUnmount(afterEach)

beforeEach(() => {
  // 真的提示會在 3 秒後自行關閉並播放離場動畫，它不屬於掛載的元件、卸載清不掉；測試環境先拆除時就成為未處理例外。
  vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }))
})

describe('VenueListPage 座位圖摘要', () => {
  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenueById).mockReset()
  })

  // [AWU-SEATMAP-LABEL-001] 與 EventCreatePage.test.ts 同一組 fixture：後端沒有排序，兩頁須以同一規則編號，
  // 管理頁的「座位圖 2」才會是建立活動頁的「座位圖 2」；管理頁仍保留完整 Id 供對照。
  it('[AWU-SEATMAP-LABEL-001] selectVenue_WhenApiReturnsUnsortedSeatMaps_ShowsSameLabelsAsCreatePage', async () => {
    const seatMaps = [
      { id: 'f0e1d2c3-0000-4000-8000-000000000002', seatCount: 120 },
      { id: '0a1b2c3d-0000-4000-8000-000000000001', seatCount: 40 },
    ]
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({ id: 'venue-a', name: 'Venue A', seatMaps })
    const wrapper = mount(VenueListPage, { global: { plugins: [ElementPlus] } })
    await flushPromises()

    await wrapper.find('.el-table__row').trigger('click')
    await flushPromises()

    const rows = wrapper.find('.seat-map-summary').findAll('.el-table__row')
    const cellTexts = rows.map((row) => row.findAll('td').map((cell) => cell.text()).filter((text) => text !== ''))
    expect(cellTexts).toEqual([
      ['座位圖 1（40 個座位）', '0a1b2c3d-0000-4000-8000-000000000001', '40'],
      ['座位圖 2（120 個座位）', 'f0e1d2c3-0000-4000-8000-000000000002', '120'],
    ])
  })
})

describe('VenueListPage 座位圖摘要的空白訊息與展開', () => {
  const emptyMessage = '這個場館還沒有任何座位圖'
  const seatMap = { id: 'map-1', seatCount: 2 }
  const detailWith = (...seatMaps: VenueDetail['seatMaps']): VenueDetail => ({ id: 'venue-a', name: 'Venue A', seatMaps })
  const pendingDetail = () => new Promise<VenueDetail>(() => {})

  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockReset()
    vi.mocked(adminApi.getSeatMapById).mockReset()
  })

  async function mountAndSelectVenue(): Promise<VueWrapper> {
    const wrapper: VueWrapper = mount(VenueListPage, { global: { plugins: [ElementPlus] } })
    await flushPromises()
    await wrapper.find('.venue-table .el-table__row').trigger('click')
    await flushPromises()
    return wrapper
  }

  // 區塊不存在時否定斷言會誤通過，因此先確認區塊已渲染
  function summaryOf(wrapper: VueWrapper): DOMWrapper<Element> {
    const summary = wrapper.find('.seat-map-summary')
    expect(summary.exists()).toBe(true)
    return summary
  }

  function expectErrorWithoutEmptyMessage(wrapper: VueWrapper): void {
    const summary = summaryOf(wrapper)
    expect(summary.find('.el-alert').text()).toContain('載入場館明細失敗')
    expect(summary.text()).not.toContain(emptyMessage)
    expect(summary.text()).not.toContain('No Data')
  }

  it('展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼', async () => {
    vi.mocked(adminApi.getVenueById).mockResolvedValue(detailWith(seatMap))
    vi.mocked(adminApi.getSeatMapById).mockResolvedValue({
      id: 'map-1',
      venueId: 'venue-a',
      seats: [
        { id: 'seat-1', zoneCode: 'A', seatNumber: '21', rowLabel: '2' },
        { id: 'seat-2', zoneCode: 'B', seatNumber: '1', rowLabel: null },
      ],
    })
    const wrapper = await mountAndSelectVenue()

    await summaryOf(wrapper).find('.el-table__expand-icon').trigger('click')
    await flushPromises()

    expect(vi.mocked(adminApi.getSeatMapById).mock.calls).toEqual([['venue-a', 'map-1']])
    expect(summaryOf(wrapper).findAll('.seat-chip').map((chip) => chip.text())).toEqual(['A-21（2 排）', 'B-1'])
  })

  const seatMapDetail = { id: 'map-1', venueId: 'venue-a', seats: [{ id: 'seat-1', zoneCode: 'A', seatNumber: '1', rowLabel: null }] }
  const seatMapRequests = () => vi.mocked(adminApi.getSeatMapById).mock.calls
  const seatChipsOf = (wrapper: VueWrapper) => summaryOf(wrapper).findAll('.seat-chip').map((chip) => chip.text())

  async function toggleSeatMap(wrapper: VueWrapper): Promise<void> {
    await summaryOf(wrapper).find('.el-table__expand-icon').trigger('click')
    await flushPromises()
  }

  async function mountWithFailedSeatMap(): Promise<VueWrapper> {
    vi.mocked(adminApi.getVenueById).mockResolvedValue(detailWith(seatMap))
    vi.mocked(adminApi.getSeatMapById).mockRejectedValueOnce(new Error('network'))
    const wrapper = await mountAndSelectVenue()
    await toggleSeatMap(wrapper)
    expect(summaryOf(wrapper).find('.el-alert').text()).toContain('載入座位清單失敗')
    return wrapper
  }

  it('[AWU-SEATMAP-RETRY-001] 座位清單查詢失敗後按「重試」，成功時錯誤消失並顯示座位清單', async () => {
    const wrapper = await mountWithFailedSeatMap()
    vi.mocked(adminApi.getSeatMapById).mockResolvedValueOnce(seatMapDetail)

    await clickButton(wrapper, '重試')

    expect(seatMapRequests()).toEqual([['venue-a', 'map-1'], ['venue-a', 'map-1']])
    expect(seatChipsOf(wrapper)).toEqual(['A-1'])
    expect(summaryOf(wrapper).find('.el-alert').exists()).toBe(false)
    expect(findVisibleButton(wrapper, '重試')).toBeUndefined()
  })

  it('[WRT-MESSAGE-001] 座位清單查詢逾時後載入文字消失，說明逾時並可重試', async () => {
    vi.mocked(adminApi.getVenueById).mockResolvedValue(detailWith(seatMap))
    let rejectRequest: (error: unknown) => void = () => {}
    vi.mocked(adminApi.getSeatMapById)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => (rejectRequest = reject)))
      .mockResolvedValueOnce(seatMapDetail)
    const wrapper = await mountAndSelectVenue()
    await toggleSeatMap(wrapper)
    expect(summaryOf(wrapper).text()).toContain('載入座位清單中…')

    rejectRequest(new RequestTimeoutError())
    await flushPromises()
    expect(summaryOf(wrapper).text()).not.toContain('載入座位清單中…')
    expect(summaryOf(wrapper).find('.el-alert').text()).toContain('載入座位清單失敗（等候伺服器回應逾時）')

    await clickButton(wrapper, '重試')
    expect(seatChipsOf(wrapper)).toEqual(['A-1'])
  })

  it('[AWU-SEATMAP-RETRY-002] 重試仍失敗時顯示這次的錯誤，並可再次重試', async () => {
    const wrapper = await mountWithFailedSeatMap()
    vi.mocked(adminApi.getSeatMapById)
      .mockRejectedValueOnce(new ApiError(503, { detail: '服務暫時無法使用' }))
      .mockResolvedValueOnce(seatMapDetail)

    await clickButton(wrapper, '重試')
    expect(summaryOf(wrapper).find('.el-alert').text()).toContain('服務暫時無法使用')

    await clickButton(wrapper, '重試')
    expect(seatChipsOf(wrapper)).toEqual(['A-1'])
  })

  it('[AWU-SEATMAP-RETRY-003] 重試查詢中連按或收合再展開，都不送出第二次請求', async () => {
    const wrapper = await mountWithFailedSeatMap()
    vi.mocked(adminApi.getSeatMapById).mockImplementation(() => new Promise(() => {}))
    const retryButton = findVisibleButton(wrapper, '重試')
    expect(retryButton).toBeDefined()

    // 不等待畫面更新：模擬按鈕消失前的連按
    void retryButton!.trigger('click')
    void retryButton!.trigger('click')
    await flushPromises()
    await toggleSeatMap(wrapper)
    await toggleSeatMap(wrapper)

    expect(seatMapRequests()).toHaveLength(2)
    expect(summaryOf(wrapper).text()).toContain('載入座位清單中')
    expect(summaryOf(wrapper).find('.el-alert').exists()).toBe(false)
  })

  it('[AWU-SEATMAP-RETRY-004] 查詢失敗後收合再展開，不自動重新查詢，仍顯示錯誤與「重試」', async () => {
    const wrapper = await mountWithFailedSeatMap()

    await toggleSeatMap(wrapper)
    await toggleSeatMap(wrapper)

    expect(seatMapRequests()).toHaveLength(1)
    expect(summaryOf(wrapper).find('.el-alert').text()).toContain('載入座位清單失敗')
    expect(findVisibleButton(wrapper, '重試')).toBeDefined()
  })

  it('[AWU-SEATMAP-RETRY-005] 查詢成功後收合再展開，不重複查詢並顯示座位清單', async () => {
    vi.mocked(adminApi.getVenueById).mockResolvedValue(detailWith(seatMap))
    vi.mocked(adminApi.getSeatMapById).mockResolvedValue(seatMapDetail)
    const wrapper = await mountAndSelectVenue()

    await toggleSeatMap(wrapper)
    await toggleSeatMap(wrapper)
    await toggleSeatMap(wrapper)

    expect(seatMapRequests()).toHaveLength(1)
    expect(seatChipsOf(wrapper)).toEqual(['A-1'])
  })

  it('[AWU-SEATMAP-EMPTY-001] 明細查詢成功且沒有座位圖時顯示空白訊息', async () => {
    vi.mocked(adminApi.getVenueById).mockResolvedValue(detailWith())
    const summary = summaryOf(await mountAndSelectVenue())

    expect(summary.text()).toContain(emptyMessage)
    expect(summary.find('.el-alert').exists()).toBe(false)
  })

  it('[AWU-SEATMAP-EMPTY-002] 點選場館後明細尚未回應時不顯示空白訊息', async () => {
    vi.mocked(adminApi.getVenueById).mockImplementation(pendingDetail)
    const wrapper = await mountAndSelectVenue()

    expect(summaryOf(wrapper).text()).not.toContain(emptyMessage)
    expect(summaryOf(wrapper).text()).not.toContain('No Data')
  })

  it('[AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示', async () => {
    vi.mocked(adminApi.getVenueById).mockResolvedValueOnce(detailWith()).mockImplementation(pendingDetail)
    const wrapper = await mountAndSelectVenue()
    expect(summaryOf(wrapper).text()).toContain(emptyMessage)

    await clickButton(wrapper, '重新整理')

    expect(summaryOf(wrapper).text()).not.toContain(emptyMessage)
    expect(summaryOf(wrapper).text()).not.toContain('No Data')
  })

  it('[AWU-SEATMAP-EMPTY-003] 點選場館後明細查詢失敗時只顯示錯誤', async () => {
    vi.mocked(adminApi.getVenueById).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountAndSelectVenue()

    expectErrorWithoutEmptyMessage(wrapper)
  })

  it('[AWU-SEATMAP-EMPTY-003] 已顯示空白訊息後重新整理失敗時只顯示錯誤', async () => {
    vi.mocked(adminApi.getVenueById)
      .mockResolvedValueOnce(detailWith())
      .mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountAndSelectVenue()
    expect(summaryOf(wrapper).text()).toContain(emptyMessage)

    await clickButton(wrapper, '重新整理')

    expectErrorWithoutEmptyMessage(wrapper)
  })

  it('已有座位圖時重新整理失敗，顯示錯誤並保留先前查到的清單', async () => {
    vi.mocked(adminApi.getVenueById)
      .mockResolvedValueOnce(detailWith(seatMap))
      .mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountAndSelectVenue()

    await clickButton(wrapper, '重新整理')

    expectErrorWithoutEmptyMessage(wrapper)
    expect(summaryOf(wrapper).findAll('.el-table__body tr.el-table__row')).toHaveLength(1)
  })

  it.each([
    { result: '有座位圖時顯示清單', seatMaps: [seatMap], expectedRows: 1 },
    { result: '沒有座位圖時顯示空白訊息', seatMaps: [], expectedRows: 0 },
  ])('[AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且$result', async ({ seatMaps, expectedRows }) => {
    vi.mocked(adminApi.getVenueById)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(detailWith(...seatMaps))
    const wrapper = await mountAndSelectVenue()
    expectErrorWithoutEmptyMessage(wrapper)

    await clickButton(wrapper, '重新整理')

    const summary = summaryOf(wrapper)
    expect(summary.find('.el-alert').exists()).toBe(false)
    expect(summary.findAll('.el-table__body tr.el-table__row')).toHaveLength(expectedRows)
    expect(summary.text().includes(emptyMessage)).toBe(expectedRows === 0)
  })
})

// 既有測試只涵蓋「後選的場館先回應」；以下涵蓋先選的場館先回應，以及後選的場館失敗。
describe('VenueListPage 切換場館時的過期回應', () => {
  const emptyMessage = '這個場館還沒有任何座位圖'
  const seatMap = { id: 'map-a', seatCount: 2 }
  let venueARequest: { resolve: (detail: VenueDetail) => void; reject: (reason: unknown) => void }
  let venueBRequest: typeof venueARequest

  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([
      { id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 },
      { id: 'venue-b', name: 'Venue B', eventCount: 0, seatCount: 0 },
    ])
    vi.mocked(adminApi.getVenueById).mockReset()
    vi.mocked(adminApi.getVenueById).mockImplementation(
      (venueId) =>
        new Promise<VenueDetail>((resolve, reject) => {
          if (venueId === 'venue-a') venueARequest = { resolve, reject }
          else venueBRequest = { resolve, reject }
        }),
    )
  })

  async function mountPage(): Promise<VueWrapper> {
    const wrapper: VueWrapper = mount(VenueListPage, { global: { plugins: [ElementPlus] } })
    await flushPromises()
    return wrapper
  }

  async function selectVenueAt(wrapper: VueWrapper, index: number): Promise<void> {
    await wrapper.findAll('.venue-table .el-table__row')[index].trigger('click')
    await flushPromises()
  }

  function venueBSummary(wrapper: VueWrapper): DOMWrapper<Element> {
    const summary = wrapper.find('.seat-map-summary')
    expect(summary.find('h2').text()).toContain('Venue B')
    return summary
  }

  // v-loading 關閉後遮罩延遲移除 DOM，只能以「存在且可見」判斷
  function isLoading(summary: DOMWrapper<Element>): boolean {
    const mask = summary.find('.el-loading-mask')
    return mask.exists() && mask.isVisible()
  }

  it('先選的場館先成功、後選的場館尚未回應時，仍為載入中且不顯示空白訊息', async () => {
    const wrapper = await mountPage()
    await selectVenueAt(wrapper, 0)
    await selectVenueAt(wrapper, 1)

    venueARequest.resolve({ id: 'venue-a', name: 'Venue A', seatMaps: [seatMap] })
    await flushPromises()

    const summary = venueBSummary(wrapper)
    expect(isLoading(summary)).toBe(true)
    expect(summary.text()).not.toContain(emptyMessage)
    expect(summary.text()).not.toContain('map-a')
  })

  it('先選的場館先失敗、後選的場館尚未回應時，不顯示先選場館的錯誤與空白訊息', async () => {
    const wrapper = await mountPage()
    await selectVenueAt(wrapper, 0)
    await selectVenueAt(wrapper, 1)

    venueARequest.reject(new TypeError('Failed to fetch'))
    await flushPromises()

    const summary = venueBSummary(wrapper)
    expect(isLoading(summary)).toBe(true)
    expect(summary.find('.el-alert').exists()).toBe(false)
    expect(summary.text()).not.toContain(emptyMessage)
  })

  it('先選的場館有座位圖、後選的場館查詢失敗時，不顯示先選場館的座位圖', async () => {
    const wrapper = await mountPage()
    await selectVenueAt(wrapper, 0)
    venueARequest.resolve({ id: 'venue-a', name: 'Venue A', seatMaps: [seatMap] })
    await flushPromises()
    expect(wrapper.find('.seat-map-summary').text()).toContain('map-a')

    await selectVenueAt(wrapper, 1)
    venueBRequest.reject(new TypeError('Failed to fetch'))
    await flushPromises()

    const summary = venueBSummary(wrapper)
    expect(summary.find('.el-alert').text()).toContain('載入場館明細失敗')
    expect(summary.text()).not.toContain('map-a')
  })
})

describe('VenueListPage 場館列表欄位', () => {
  const venueId = '5d3f0c2a-9b1e-4f6a-8c7d-2e4b6a8c0d1f'

  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenueById).mockReset()
  })

  async function mountList() {
    const wrapper = mount(VenueListPage, { global: { plugins: [ElementPlus] } })
    await flushPromises()
    return wrapper
  }

  const rowCells = (wrapper: Awaited<ReturnType<typeof mountList>>) =>
    wrapper.find('.el-table__row').findAll('td').map((cell) => cell.text())

  // 場館是全平台共用，活動數只算目前主辦方，欄名須講明，否則會被誤讀為全部活動
  it('[AWU-VENUE-LIST-001] 顯示活動數與千分位座位數，沒有場館 Id 欄', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: 'Venue A', eventCount: 3, seatCount: 1500 }])
    const wrapper = await mountList()

    const headers = wrapper.findAll('th').map((th) => th.text()).filter((text) => text !== '')
    expect(headers.slice(0, 3)).toEqual(['名稱', '活動數（本主辦方）', '座位數'])
    expect(rowCells(wrapper).slice(0, 3)).toEqual(['Venue A', '3', '1,500'])
    expect(wrapper.text()).not.toContain(venueId)
  })

  it('[AWU-VENUE-LIST-002] 點選場館後明細區塊顯示場館 Id 與座位圖摘要', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: 'Venue A', eventCount: 0, seatCount: 40 }])
    vi.mocked(adminApi.getVenueById).mockResolvedValue({ id: venueId, name: 'Venue A', seatMaps: [{ id: 'map-1', seatCount: 40 }] })
    const wrapper = await mountList()

    await wrapper.find('.el-table__row').trigger('click')
    await flushPromises()

    const detail = wrapper.find('.seat-map-summary')
    expect(detail.find('.venue-detail-id').exists()).toBe(true)
    expect(detail.find('.venue-detail-id').text()).toContain(venueId)
    expect(detail.findAll('.el-table__row')).toHaveLength(1)
  })

  // 前端先於後端部署時回應沒有統計欄位，不可顯示成 0 讓人誤以為場館是空的
  it('[AWU-VENUE-LIST-004] 回應沒有活動數與座位數時顯示「—」', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: venueId, name: 'Venue A' } as never])
    const wrapper = await mountList()

    expect(rowCells(wrapper).slice(0, 3)).toEqual(['Venue A', '—', '—'])
    expect(wrapper.text()).not.toContain('NaN')
  })
})

describe('VenueListPage 建立入口與對話框', () => {
  const venueA: VenueSummary = { id: 'venue-a', name: 'Venue A', eventCount: 1, seatCount: 40 }
  const venueB: VenueSummary = { id: 'venue-b', name: 'Venue B', eventCount: 0, seatCount: 0 }
  const newVenue = (seatCount: number): VenueSummary => ({ id: 'venue-new', name: '場館 N', eventCount: 0, seatCount })
  const detailOf = (id: string, ...seatCounts: number[]): VenueDetail => ({
    id,
    name: id,
    seatMaps: seatCounts.map((seatCount, index) => ({ id: `${id}-map-${index + 1}`, seatCount })),
  })

  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB])
    vi.mocked(adminApi.getVenueById).mockReset()
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 40))
    vi.mocked(adminApi.createVenue).mockReset()
    vi.mocked(adminApi.createVenue).mockResolvedValue({ id: 'venue-new' })
    vi.mocked(adminApi.createSeatMap).mockReset()
    vi.mocked(adminApi.createSeatMap).mockResolvedValue({ id: 'seatmap-new' })
  })

  function createDeferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((done) => {
      resolve = done
    })
    return { promise, resolve }
  }

  async function mountPage(): Promise<VueWrapper> {
    const wrapper: VueWrapper = mount(VenueListPage, {
      attachTo: document.body,
      // el-dialog 在離場過場結束後才回報 update:modelValue，不能用 VTU 預設的過場替身
      global: { plugins: [ElementPlus], stubs: { transition: false } },
    })
    await flushPromises()
    return wrapper
  }

  const header = (wrapper: VueWrapper) => wrapper.find('.header')
  const venueRows = (wrapper: VueWrapper) => wrapper.findAll('.venue-table .el-table__body tr.el-table__row')
  const venueRow = (wrapper: VueWrapper, name: string) =>
    venueRows(wrapper).find((row) => row.find('td').text() === name)!
  const seatCountOf = (wrapper: VueWrapper, name: string) => venueRow(wrapper, name).findAll('td')[2]!.text()
  const openDialog = (wrapper: VueWrapper): DOMWrapper<Element> | undefined =>
    wrapper.findAll('.el-dialog').find((dialog) => dialog.isVisible())
  const summaryCounts = (wrapper: VueWrapper) =>
    wrapper
      .findAll('.seat-map-summary .el-table__body tr.el-table__row')
      .map((row) => row.findAll('td').at(-1)!.text())

  async function closeDialog(wrapper: VueWrapper): Promise<void> {
    await openDialog(wrapper)!.find('.el-dialog__headerbtn').trigger('click')
    await vi.waitFor(() => expect(openDialog(wrapper)).toBeUndefined())
    await flushPromises()
  }

  async function selectRow(wrapper: VueWrapper, name: string): Promise<void> {
    await venueRow(wrapper, name).trigger('click')
    await flushPromises()
  }

  async function goToSeatStepWithBatch(wrapper: VueWrapper): Promise<void> {
    await clickButton(wrapper, '建立場館')
    await fillField(wrapper, '場館名稱', '場館 N')
    await wrapper.find('.venue-name-step').trigger('submit')
    await flushPromises()
    await addBatch(wrapper, 'A', 1, 2)
  }

  async function openSeatMapDialogWithBatch(wrapper: VueWrapper, name: string, end = 100): Promise<void> {
    await venueRow(wrapper, name).find('.add-seat-map').trigger('click')
    await flushPromises()
    await addBatch(wrapper, 'A', 1, end)
  }

  it('[AWU-VENUE-LIST-003] 標題列有主要的「建立場館」與次要的「重新整理」，頁面沒有內嵌表單', async () => {
    const wrapper = await mountPage()

    const buttons = header(wrapper).findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['建立場館', '重新整理'])
    expect(buttons[0]!.classes()).toContain('el-button--primary')
    expect(buttons[1]!.classes()).not.toContain('el-button--primary')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('建立座位圖')
  })

  it('[AWU-EMPTY-001] 沒有場館時由空狀態開啟建立場館對話框', async () => {
    vi.mocked(adminApi.getVenues).mockResolvedValue([])
    const wrapper = await mountPage()

    const empty = wrapper.find('.el-table__empty-block')
    expect(empty.text()).toContain('還沒有場館，建立第一個')
    await empty.find('button').trigger('click')
    await flushPromises()

    expect(openDialog(wrapper)!.find('.el-dialog__title').text()).toBe('建立場館')
  })

  it('[AWU-EMPTY-003] 首次查詢尚未回應時不顯示「還沒有」', async () => {
    vi.mocked(adminApi.getVenues).mockReturnValue(createDeferred<VenueSummary[]>().promise)
    const wrapper = await mountPage()

    expect(wrapper.text()).not.toContain('還沒有場館')
  })

  it('[AWU-EMPTY-003] 查詢失敗時顯示錯誤，不顯示「還沒有」', async () => {
    vi.mocked(adminApi.getVenues).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await mountPage()

    expect(wrapper.find('.el-alert').text()).toContain('載入場館列表失敗')
    expect(wrapper.text()).not.toContain('還沒有場館')
  })

  it('建立場館：略過座位圖後重新查詢，新場館出現在列表並被選定', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(0)])

    await clickButton(wrapper, '建立場館')
    await fillField(wrapper, '場館名稱', '場館 N')
    await wrapper.find('.venue-name-step').trigger('submit')
    await flushPromises()
    await clickButton(wrapper, '略過座位圖')

    expect(adminApi.createSeatMap).not.toHaveBeenCalled()
    expect(venueRow(wrapper, '場館 N')).toBeDefined()
    expect(wrapper.find('.venue-detail-id').text()).toContain('venue-new')
  })

  it('重新整理頁面後場館列表仍保留：每次掛載都由查詢 API 取得', async () => {
    const first = await mountPage()
    first.unmount()
    vi.mocked(adminApi.getVenues).mockResolvedValue([newVenue(0)])

    const second = await mountPage()

    expect(venueRow(second, '場館 N')).toBeDefined()
    expect(adminApi.getVenues).toHaveBeenCalledTimes(2)
  })

  it('[AWU-VENUE-WIZARD-001] 建立場館與座位圖後刷新列表座位數並選定該場館', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(2)])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 2))

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')

    await vi.waitFor(() => expect(openDialog(wrapper)).toBeUndefined())
    expect(seatCountOf(wrapper, '場館 N')).toBe('2')
    expect(adminApi.getVenueById).toHaveBeenLastCalledWith('venue-new')
    expect(summaryCounts(wrapper)).toEqual(['2'])
  })

  it('[AWU-SEATMAP-ADD-001] 由場館列新增座位圖後刷新座位數並顯示該場館摘要', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, { ...venueB, seatCount: 100 }])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 100))

    await openSeatMapDialogWithBatch(wrapper, 'Venue B')
    expect(openDialog(wrapper)!.find('.venue-name').text()).toBe('Venue B')
    // 按鈕點擊不可同時觸發列點選
    expect(adminApi.getVenueById).not.toHaveBeenCalled()
    await clickButton(wrapper, '建立座位圖')

    expect(vi.mocked(adminApi.createSeatMap).mock.calls[0]![0]).toBe('venue-b')
    expect(vi.mocked(adminApi.createSeatMap).mock.calls[0]![1]).toHaveLength(100)
    await vi.waitFor(() => expect(openDialog(wrapper)).toBeUndefined())
    expect(seatCountOf(wrapper, 'Venue B')).toBe('100')
    expect(wrapper.find('.venue-detail-id').text()).toContain('venue-b')
    expect(summaryCounts(wrapper)).toEqual(['100'])
  })

  it('[AWU-VENUE-PARTIAL-002] 座位圖失敗後關閉，列表已有該場館且座位數為 0', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(0)])
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new ApiError(400, { detail: '座位圖格式錯誤' }))

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')
    await closeDialog(wrapper)

    expect(seatCountOf(wrapper, '場館 N')).toBe('0')
    expect(venueRow(wrapper, '場館 N').find('.add-seat-map').exists()).toBe(true)
  })

  it('[AWU-CREATE-RESULT-001] 既有場館座位圖結果不明，關閉後重新查詢列表與選定場館明細', async () => {
    const wrapper = await mountPage()
    await selectRow(wrapper, 'Venue B')
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, { ...venueB, seatCount: 100 }])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 40, 100))

    await openSeatMapDialogWithBatch(wrapper, 'Venue B')
    await clickButton(wrapper, '建立座位圖')
    await closeDialog(wrapper)

    expect(seatCountOf(wrapper, 'Venue B')).toBe('100')
    expect(summaryCounts(wrapper)).toEqual(['40', '100'])
  })

  it('[AWU-CREATE-RESULT-001] 建立場館流程的座位圖結果不明，關閉後重新查詢列表與選定場館明細', async () => {
    const wrapper = await mountPage()
    await selectRow(wrapper, 'Venue A')
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(0)])

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(2)])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 40, 7))
    await closeDialog(wrapper)

    expect(seatCountOf(wrapper, '場館 N')).toBe('2')
    expect(summaryCounts(wrapper)).toEqual(['40', '7'])
  })

  it('[AWU-CREATE-RESULT-001] 建立場館結果不明，關閉後重新查詢列表', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.createVenue).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, venueB, newVenue(0)])

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')
    await closeDialog(wrapper)

    expect(venueRow(wrapper, '場館 N')).toBeDefined()
  })

  it('[AWU-CREATE-RESULT-007] 結果不明且列表與明細刷新也失敗時顯示載入錯誤，重新整理可再次查詢', async () => {
    const wrapper = await mountPage()
    await selectRow(wrapper, 'Venue B')
    vi.mocked(adminApi.createSeatMap).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(adminApi.getVenues).mockRejectedValue(new TypeError('Failed to fetch'))
    vi.mocked(adminApi.getVenueById).mockRejectedValue(new TypeError('Failed to fetch'))

    await openSeatMapDialogWithBatch(wrapper, 'Venue B')
    await clickButton(wrapper, '建立座位圖')
    await closeDialog(wrapper)

    expect(wrapper.text()).toContain('載入場館列表失敗')
    expect(wrapper.text()).toContain('載入場館明細失敗')

    vi.mocked(adminApi.getVenues).mockResolvedValue([venueA, { ...venueB, seatCount: 100 }])
    vi.mocked(adminApi.getVenueById).mockImplementation(async (id) => detailOf(id, 100))
    await clickButton(wrapper, '重新整理')

    expect(wrapper.text()).not.toContain('載入場館列表失敗')
    expect(wrapper.text()).not.toContain('載入場館明細失敗')
    expect(seatCountOf(wrapper, 'Venue B')).toBe('100')
    expect(summaryCounts(wrapper)).toEqual(['100'])
  })

  it.each([
    { flow: '建立場館', failing: 'getVenues', message: '載入場館列表失敗' },
    { flow: '建立場館', failing: 'getVenueById', message: '載入場館明細失敗' },
    { flow: '新增座位圖', failing: 'getVenues', message: '載入場館列表失敗' },
    { flow: '新增座位圖', failing: 'getVenueById', message: '載入場館明細失敗' },
  ] as const)(
    '[AWU-CREATE-RESULT-004] $flow 成功但 $failing 失敗時關閉對話框並顯示載入錯誤',
    async ({ flow, failing, message }) => {
      const wrapper = await mountPage()
      vi.mocked(adminApi[failing]).mockRejectedValue(new TypeError('Failed to fetch'))

      if (flow === '建立場館') {
        await goToSeatStepWithBatch(wrapper)
        await clickButton(wrapper, '建立')
      } else {
        await openSeatMapDialogWithBatch(wrapper, 'Venue B', 2)
        await clickButton(wrapper, '建立座位圖')
      }

      await vi.waitFor(() => expect(openDialog(wrapper)).toBeUndefined())
      expect(wrapper.text()).toContain(message)
      expect(wrapper.text()).not.toContain('建立失敗')
      expect(findVisibleButton(wrapper, '重試建立座位圖')).toBeUndefined()
    },
  )

  it.each([
    { name: '改選另一個場館', second: 'Venue B' },
    { name: '同一場館再次查詢', second: 'Venue A' },
  ])('$name 時，較舊的明細回應較晚抵達不得覆蓋', async ({ second }) => {
    const older = createDeferred<VenueDetail>()
    const newer = createDeferred<VenueDetail>()
    vi.mocked(adminApi.getVenueById).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    const wrapper = await mountPage()

    await selectRow(wrapper, 'Venue A')
    await selectRow(wrapper, second)
    newer.resolve(detailOf('newer', 222))
    await flushPromises()
    older.resolve(detailOf('older', 111))
    await flushPromises()

    expect(summaryCounts(wrapper)).toEqual(['222'])
  })

  it('建立後列表刷新失敗時，座位圖標題改用明細的場館名稱', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockRejectedValue(new ApiError(500, {}))
    vi.mocked(adminApi.getVenueById).mockResolvedValue({ ...detailOf('venue-new', 2), name: '場館 N' })

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')

    expect(wrapper.find('.seat-map-summary h2').text()).toBe('座位圖（場館 N）')
  })

  it('列表與明細都還沒有場館名稱時，座位圖標題不顯示空括號', async () => {
    const wrapper = await mountPage()
    vi.mocked(adminApi.getVenues).mockRejectedValue(new ApiError(500, {}))
    vi.mocked(adminApi.getVenueById).mockRejectedValue(new ApiError(500, {}))

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')

    expect(wrapper.find('.seat-map-summary h2').text()).toBe('座位圖')
  })

  it('較舊的列表回應較晚抵達不得覆蓋建立完成後的座位數', async () => {
    const wrapper = await mountPage()
    const afterVenue = createDeferred<VenueSummary[]>()
    vi.mocked(adminApi.getVenues)
      .mockReturnValueOnce(afterVenue.promise)
      .mockResolvedValue([venueA, venueB, newVenue(2)])

    await goToSeatStepWithBatch(wrapper)
    await clickButton(wrapper, '建立')
    afterVenue.resolve([venueA, venueB, newVenue(0)])
    await flushPromises()

    expect(seatCountOf(wrapper, '場館 N')).toBe('2')
  })
})

describe('VenueListPage 重試後的焦點', () => {
  const seats = [{ id: 'seat-1', zoneCode: 'A', seatNumber: '1', rowLabel: null }]
  const detailOf = (id: string) => ({ id, venueId: 'venue-a', seats })

  beforeEach(() => {
    vi.mocked(adminApi.getVenues).mockReset()
    vi.mocked(adminApi.getVenues).mockResolvedValue([{ id: 'venue-a', name: 'Venue A', eventCount: 0, seatCount: 0 }])
    vi.mocked(adminApi.getVenueById).mockReset()
    vi.mocked(adminApi.getVenueById).mockResolvedValue({
      id: 'venue-a',
      name: 'Venue A',
      seatMaps: [{ id: 'map-1', seatCount: 1 }, { id: 'map-2', seatCount: 1 }],
    })
    vi.mocked(adminApi.getSeatMapById).mockReset()
    vi.mocked(adminApi.getSeatMapById).mockRejectedValue(new Error('network'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  function deferred() {
    let resolve!: (value: ReturnType<typeof detailOf>) => void
    const promise = new Promise<ReturnType<typeof detailOf>>((r) => (resolve = r))
    return { promise, resolve }
  }

  async function toggleRow(wrapper: VueWrapper, rowIndex: number): Promise<void> {
    await wrapper.findAll('.seat-map-summary .el-table__expand-icon')[rowIndex]!.trigger('click')
    await flushPromises()
  }

  async function mountWithFailedRows(rowCount = 1): Promise<VueWrapper> {
    const wrapper: VueWrapper = mount(VenueListPage, { attachTo: document.body, global: { plugins: [ElementPlus] } })
    await flushPromises()
    await wrapper.find('.venue-table .el-table__row').trigger('click')
    await flushPromises()
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) await toggleRow(wrapper, rowIndex)
    expect(wrapper.findAll('.seat-map-retry')).toHaveLength(rowCount)
    return wrapper
  }

  async function pressRetry(wrapper: VueWrapper, index = 0): Promise<void> {
    const button = wrapper.findAll('.seat-map-retry')[index]!
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
    await flushPromises()
  }

  it('[AWU-RETRY-FOCUS-001] retrySeatList_WhenFailsAgain_FocusesNewRetryButton', async () => {
    const wrapper = await mountWithFailedRows()
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)

    expect(adminApi.getSeatMapById).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(wrapper.find('.seat-map-retry').element)
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
  })

  it('[AWU-RETRY-FOCUS-002] retrySeatList_WhenSucceeds_FocusesSeatListWithoutScrolling', async () => {
    const wrapper = await mountWithFailedRows()
    vi.mocked(adminApi.getSeatMapById).mockResolvedValueOnce(detailOf('map-1'))
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    await pressRetry(wrapper)

    const list = wrapper.find('.seat-detail-list')
    expect(document.activeElement).toBe(list.element)
    expect(focusSpy).toHaveBeenLastCalledWith({ preventScroll: true })
    expect(list.attributes('role')).toBe('group')
    expect(list.attributes('aria-label')).toBe('座位清單')
  })

  it('[AWU-RETRY-FOCUS-003] retrySeatList_WhenFocusMovedWhileWaiting_LeavesFocusThere', async () => {
    const wrapper = await mountWithFailedRows()
    const request = deferred()
    vi.mocked(adminApi.getSeatMapById).mockReturnValueOnce(request.promise)
    await pressRetry(wrapper)
    const elsewhere = document.body.appendChild(document.createElement('button'))
    elsewhere.focus()

    request.resolve(detailOf('map-1'))
    await flushPromises()

    expect(wrapper.find('.seat-detail-list').exists()).toBe(true)
    expect(document.activeElement).toBe(elsewhere)
  })

  it('[AWU-RETRY-FOCUS-003] retrySeatList_WhenRowCollapsedWhileWaiting_DoesNotMoveFocus', async () => {
    const wrapper = await mountWithFailedRows()
    const request = deferred()
    vi.mocked(adminApi.getSeatMapById).mockReturnValueOnce(request.promise)
    await pressRetry(wrapper)
    await toggleRow(wrapper, 0)

    request.resolve(detailOf('map-1'))
    await flushPromises()

    expect(document.activeElement).toBe(document.body)
  })

  it('[AWU-RETRY-FOCUS-004] retrySeatList_WhenTwoRowsRetrying_OnlyLatestRowTakesFocus', async () => {
    const wrapper = await mountWithFailedRows(2)
    const requestA = deferred()
    const requestB = deferred()
    vi.mocked(adminApi.getSeatMapById).mockReturnValueOnce(requestA.promise).mockReturnValueOnce(requestB.promise)
    await pressRetry(wrapper, 0)
    // A 列查詢中按鈕已消失，剩下的第一顆是 B 列的
    await pressRetry(wrapper, 0)

    requestA.resolve(detailOf('map-1'))
    await flushPromises()
    expect(wrapper.findAll('.seat-detail-list')).toHaveLength(1)
    expect(document.activeElement).toBe(document.body)

    requestB.resolve(detailOf('map-2'))
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.findAll('.seat-detail-list')[1]!.element)
  })
})
