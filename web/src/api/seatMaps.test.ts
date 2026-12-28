import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSeatMapRows, getAdminSeatMap, getAdminSeatMaps, replaceSeatMapSeats } from './seatMaps'

// 頁面測試只 mock 到 api 函式這一層，看不到實際送出的方法、路徑與 body
describe('seatMaps api（seat-map-editing）', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function sentRequests(): { url: string; method: string; body: unknown }[] {
    return (fetchMock.mock.calls as [string, RequestInit][]).map(([url, init]) => ({
      url,
      method: init.method ?? 'GET',
      body: init.body === undefined ? undefined : (JSON.parse(init.body as string) as unknown),
    }))
  }

  it('清單查詢帶分頁參數', async () => {
    await getAdminSeatMaps(3)

    expect(sentRequests()).toEqual([{ url: '/api/admin/seatmaps?page=3', method: 'GET', body: undefined }])
  })

  it('明細以座位圖 Id 查詢', async () => {
    await getAdminSeatMap('map-1')

    expect(sentRequests()).toEqual([{ url: '/api/admin/seatmaps/map-1', method: 'GET', body: undefined }])
  })

  it('整張修改以 PUT 送出版本與全部座位', async () => {
    await replaceSeatMapSeats('map-1', 4, [{ zoneCode: 'A', seatNumber: '1', rowLabel: '2' }, { zoneCode: 'A', seatNumber: '2' }])

    expect(sentRequests()).toEqual([
      {
        url: '/api/admin/seatmaps/map-1/seats',
        method: 'PUT',
        body: { version: 4, seats: [{ zoneCode: 'A', seatNumber: '1', rowLabel: '2' }, { zoneCode: 'A', seatNumber: '2' }] },
      },
    ])
  })

  it('設定排以 PATCH 送出版本與座位 Id', async () => {
    await updateSeatMapRows('map-1', 0, [{ seatId: 'seat-1', rowLabel: '3' }])

    expect(sentRequests()).toEqual([
      { url: '/api/admin/seatmaps/map-1/rows', method: 'PATCH', body: { version: 0, seats: [{ seatId: 'seat-1', rowLabel: '3' }] } },
    ])
  })
})
