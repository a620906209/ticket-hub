import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus, { ElPagination } from 'element-plus'
import SeatMapManagementPage from './SeatMapManagementPage.vue'
import * as seatMapsApi from '../../api/seatMaps'
import { ApiError } from '../../api/httpClient'
import type { AdminSeatMapSummary, PagedResult } from '../../types/apiResponses'

vi.mock('../../api/seatMaps')

const unused: AdminSeatMapSummary = {
  id: 'map-1', venueId: 'venue-1', venueName: '大巨蛋', ordinal: 1, seatCount: 120, seatsWithoutRowCount: 7, isUsedByEvents: false,
}
const used: AdminSeatMapSummary = {
  id: 'map-2', venueId: 'venue-2', venueName: '小劇場', ordinal: 2, seatCount: 30, seatsWithoutRowCount: 30, isUsedByEvents: true,
}

function paged(items: AdminSeatMapSummary[], overrides: Partial<PagedResult<AdminSeatMapSummary>> = {}): PagedResult<AdminSeatMapSummary> {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides }
}

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/platform/seat-maps', name: 'platform-seat-maps', component: SeatMapManagementPage },
      { path: '/platform/seat-maps/:seatMapId', name: 'platform-seat-map-edit', component: { template: '<div />' } },
    ],
  })
  await router.push('/platform/seat-maps')
  const wrapper = mount(SeatMapManagementPage, { global: { plugins: [ElementPlus, router] } })
  await flushPromises()
  return { wrapper, router }
}

const findRows = (wrapper: VueWrapper) => wrapper.findAll('.el-table__body tbody tr')

enableAutoUnmount(afterEach)

describe('SeatMapManagementPage 座位圖管理', () => {
  beforeEach(() => {
    vi.mocked(seatMapsApi.getAdminSeatMaps).mockReset().mockResolvedValue(paged([unused, used]))
  })

  it('[AWU-SEATMAP-EDIT-001] 兩列顯示場館、標籤、沒有排的座位數與狀態，「編輯」前往編輯頁', async () => {
    const { wrapper, router } = await mountPage()

    expect(wrapper.find('h1').text()).toBe('座位圖管理')
    const cells = findRows(wrapper).map((row) => row.findAll('td').map((cell) => cell.text()))
    expect(cells).toEqual([
      ['大巨蛋', '座位圖 1（120 個座位）', '7', '未使用，可編輯', '編輯'],
      ['小劇場', '座位圖 2（30 個座位）', '30', '活動使用中，只能設定排', '編輯'],
    ])

    await findRows(wrapper)[1].find('a').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/platform/seat-maps/map-2')
  })

  it('[AWU-SEATMAP-EDIT-001] 查詢失敗顯示錯誤與「重試」，重試後顯示清單', async () => {
    vi.mocked(seatMapsApi.getAdminSeatMaps).mockRejectedValueOnce(new ApiError(500, { status: 500, detail: '伺服器錯誤' }))
    const { wrapper } = await mountPage()

    expect(wrapper.text()).toContain('伺服器錯誤')
    expect(wrapper.text()).not.toContain('目前沒有座位圖。')

    await wrapper.find('.seatmap-retry').trigger('click')
    await flushPromises()

    expect(findRows(wrapper)).toHaveLength(2)
    expect(wrapper.text()).not.toContain('伺服器錯誤')
  })

  it('[AWU-SEATMAP-EDIT-001] 空清單顯示「目前沒有座位圖。」', async () => {
    vi.mocked(seatMapsApi.getAdminSeatMaps).mockResolvedValue(paged([]))

    const { wrapper } = await mountPage()

    expect(wrapper.text()).toContain('目前沒有座位圖。')
  })

  it('[AWU-SEATMAP-EDIT-001] 換頁後較早的回應才抵達時不覆蓋目前頁', async () => {
    let resolveSecond!: (value: PagedResult<AdminSeatMapSummary>) => void
    vi.mocked(seatMapsApi.getAdminSeatMaps)
      .mockResolvedValueOnce(paged([unused], { totalCount: 60 }))
      .mockReturnValueOnce(new Promise((resolve) => { resolveSecond = resolve }))
      .mockResolvedValueOnce(paged([used], { page: 3, totalCount: 60 }))
    const { wrapper } = await mountPage()
    const pagination = wrapper.findComponent(ElPagination)

    pagination.vm.$emit('current-change', 2)
    pagination.vm.$emit('current-change', 3)
    await flushPromises()
    resolveSecond(paged([unused], { page: 2, totalCount: 60 }))
    await flushPromises()

    expect(findRows(wrapper)).toHaveLength(1)
    expect(findRows(wrapper)[0].text()).toContain('小劇場')
    expect(pagination.props('currentPage')).toBe(3)
    expect(vi.mocked(seatMapsApi.getAdminSeatMaps).mock.calls).toEqual([[1], [2], [3]])
  })
})
