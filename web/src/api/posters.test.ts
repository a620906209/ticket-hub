import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPosters, restorePoster, takeDownPoster } from './posters'

// 頁面測試只 mock 到 api 函式這一層，看不到實際送出的方法、路徑與 body
describe('posters api（event-poster-takedown）', () => {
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

  it('查詢帶分頁參數', async () => {
    await getPosters(3)

    expect(sentRequests()).toEqual([{ url: '/api/admin/posters?page=3', method: 'GET', body: undefined }])
  })

  it('下架以 PATCH 送出原因', async () => {
    await takeDownPoster('event-1', '不當圖片')

    expect(sentRequests()).toEqual([
      { url: '/api/admin/posters/event-1/take-down', method: 'PATCH', body: { reason: '不當圖片' } },
    ])
  })

  it('恢復以 PATCH 送出且不帶 body', async () => {
    await restorePoster('event-1')

    expect(sentRequests()).toEqual([{ url: '/api/admin/posters/event-1/restore', method: 'PATCH', body: undefined }])
  })
})
