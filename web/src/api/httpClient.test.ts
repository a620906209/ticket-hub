import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  RequestTimeoutError,
  authorizedRequest,
  configureHttpClientAuth,
  configureHttpClientRefresh,
  request,
  requestBlob,
} from './httpClient'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../stores/auth'
import { isUnknownResult } from '../utils/errors'
import { runExclusively } from '../utils/crossTabLock'
import { installFakeLockManager, uninstallFakeLockManager } from '../utils/fakeLockManager'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('httpClient request', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
  })

  it('帶入 Authorization Header 當有 access token 時', async () => {
    configureHttpClientAuth(() => 'test-token')
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    await request('/events')

    const [, init] = vi.mocked(fetch).mock.calls[0]
    const headers = init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer test-token')
  })

  it('[BW-TAB-010] 指定 Access Token 的請求帶該 Token，其他請求仍用目前的 Token', async () => {
    configureHttpClientAuth(() => 'current-token')
    vi.mocked(fetch).mockImplementation(async () => jsonResponse(200, { ok: true }))

    await request('/members/me', { accessToken: 'specified-token' })
    await request('/events')

    const authorizations = vi.mocked(fetch).mock.calls.map(([, init]) => (init?.headers as Record<string, string>).Authorization)
    expect(authorizations).toEqual(['Bearer specified-token', 'Bearer current-token'])
  })

  it('不帶 Authorization Header 當沒有 access token 時', async () => {
    configureHttpClientAuth(() => null)
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    await request('/events')

    const [, init] = vi.mocked(fetch).mock.calls[0]
    const headers = init?.headers as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
  })

  it('skipAuth 為 true 時即使有 token 也不帶 Authorization Header', async () => {
    configureHttpClientAuth(() => 'test-token')
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    await request('/auth/login', { method: 'POST', skipAuth: true, body: { email: 'a', password: 'b' } })

    const [, init] = vi.mocked(fetch).mock.calls[0]
    const headers = init?.headers as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
  })

  it('非 2xx 回應時，把 ProblemDetails 轉成 ApiError', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { status: 400, title: 'Validation', detail: 'Email 為必填。' }),
    )

    await expect(request('/auth/login', { method: 'POST', skipAuth: true, body: {} })).rejects.toMatchObject({
      status: 400,
      message: 'Email 為必填。',
    })
  })

  it('ApiError 帶有原始 ProblemDetails 物件供畫面判斷用', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(404, { status: 404, title: 'NotFound', detail: '找不到活動。' }))

    try {
      await request('/events/does-not-exist')
      expect.unreachable('應該要拋出例外')
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError)
      const apiError = error as ApiError
      expect(apiError.problem?.title).toBe('NotFound')
    }
  })

  it('204 No Content 回應時回傳 undefined，不嘗試解析 body', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }))

    await expect(request('/orders/some-id/confirm', { method: 'POST' })).resolves.toBeUndefined()
  })

  // [AER-009] title 是供程式判斷的機器代碼，不是給使用者看的文字；500 刻意無 detail，不能退回 title。
  it('有 title 無 detail 時，message 為含狀態碼的通用文字而非 title', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(500, { status: 500, title: 'InternalServerError' }))

    await expect(request('/orders')).rejects.toMatchObject({
      status: 500,
      message: 'API 請求失敗（狀態碼 500）',
    })
  })

  // 頁面以「錯誤訊息是否為空」判斷查詢失敗，空白訊息會讓失敗被當成沒有錯誤。
  it.each(['', '   '])('[AER-041] detail 為空白（%j）時，message 為含狀態碼的通用文字', async (detail) => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(500, { status: 500, detail }))

    await expect(request('/events')).rejects.toMatchObject({ message: 'API 請求失敗（狀態碼 500）' })
  })

  // 非字串的 detail 若讓建構子拋出 TypeError，呼叫端會失去狀態碼，401 也不會觸發換發。
  it('[AER-041] detail 不是字串時，仍為帶狀態碼的 ApiError', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(502, { detail: { reason: 'bad gateway' } }))

    await expect(request('/events')).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      message: 'API 請求失敗（狀態碼 502）',
    })
  })

  // [AER-010]
  it('有 detail 時，message 等於 detail', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(404, { status: 404, title: 'NotFound', detail: '找不到活動。' }),
    )

    await expect(request('/events/x')).rejects.toMatchObject({ message: '找不到活動。' })
  })

  // [AER-030]
  it('400 回應含 errors 時，problem.errors 原樣保留且 message 等於 detail', async () => {
    const errors = { title: ['標題過長。'], 'selections[0].quantity': ['數量至少為 1。'] }
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(400, { status: 400, title: 'Validation', detail: '標題過長。 數量至少為 1。', errors }),
    )

    const error = await request('/events').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).problem?.errors?.['selections[0].quantity']).toEqual(['數量至少為 1。'])
    expect((error as ApiError).problem?.errors).toEqual(errors)
    expect((error as ApiError).message).toBe('標題過長。 數量至少為 1。')
  })

  // [AER-011]
  it('非 JSON 失敗回應時，message 為通用文字且 problem 為 null', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('<html>Bad Gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } }),
    )

    await expect(request('/events')).rejects.toMatchObject({
      status: 502,
      message: 'API 請求失敗（狀態碼 502）',
      problem: null,
    })
  })
})

describe('requestBlob', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
  })

  it('帶入 Authorization Header 並回傳二進位內容', async () => {
    configureHttpClientAuth(() => 'test-token')
    vi.mocked(fetch).mockResolvedValueOnce(new Response('png-data', { status: 200, headers: { 'content-type': 'image/png' } }))

    const blob = await requestBlob('/tickets/ticket-1/qr-code')

    const [, init] = vi.mocked(fetch).mock.calls[0]
    const headers = init?.headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer test-token')
    await expect(blob.text()).resolves.toBe('png-data')
  })

  it('收到 401 後換發並以新 token 重試一次', async () => {
    let currentToken = 'expired-token'
    configureHttpClientAuth(() => currentToken)
    configureHttpClientRefresh(async () => {
      currentToken = 'new-token'
      return 'renewed' as const
    })
    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      const headers = init?.headers as Record<string, string>
      return headers.Authorization === 'Bearer new-token'
        ? new Response('png-data', { status: 200 })
        : jsonResponse(401, { status: 401, detail: 'expired' })
    })

    const blob = await requestBlob('/tickets/ticket-1/qr-code')
    await expect(blob.text()).resolves.toBe('png-data')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe('authorizedRequest single-flight 換發', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
  })

  it('多個並發請求同時收到 401 時，只呼叫一次 refresh，全部最終都用新 token 重放成功', async () => {
    let currentToken = 'expired-token'
    configureHttpClientAuth(() => currentToken)

    const refreshHandler = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      currentToken = 'new-token'
      return 'renewed' as const
    })
    configureHttpClientRefresh(refreshHandler)

    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      const headers = init?.headers as Record<string, string>
      if (headers.Authorization === 'Bearer new-token') {
        return jsonResponse(200, { ok: true })
      }
      return jsonResponse(401, { status: 401, detail: 'expired' })
    })

    const [resultA, resultB] = await Promise.all([authorizedRequest('/events'), authorizedRequest('/orders')])

    expect(resultA).toEqual({ ok: true })
    expect(resultB).toEqual({ ok: true })
    expect(refreshHandler).toHaveBeenCalledTimes(1)
  })

  it('換發後重試仍 401 時不再觸發第二次換發，直接把錯誤丟出去', async () => {
    configureHttpClientAuth(() => 'expired-token')
    const refreshHandler = vi.fn().mockResolvedValue('renewed')
    configureHttpClientRefresh(refreshHandler)

    vi.mocked(fetch).mockResolvedValue(jsonResponse(401, { status: 401, detail: 'still expired' }))

    await expect(authorizedRequest('/events')).rejects.toMatchObject({ status: 401 })
    expect(refreshHandler).toHaveBeenCalledTimes(1)
  })

  it('換發失敗時直接把原始 401 錯誤丟出去，不重放請求', async () => {
    configureHttpClientAuth(() => 'expired-token')
    const refreshHandler = vi.fn().mockResolvedValue('rejected')
    configureHttpClientRefresh(refreshHandler)

    vi.mocked(fetch).mockResolvedValue(jsonResponse(401, { status: 401, detail: 'expired' }))

    await expect(authorizedRequest('/events')).rejects.toMatchObject({ status: 401 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('有 getBody 時每次送出各呼叫一次，內容以 JSON 序列化並帶 Content-Type', async () => {
    configureHttpClientAuth(() => 'token')
    configureHttpClientRefresh(() => Promise.resolve('renewed'))
    const getBody = vi.fn().mockReturnValueOnce({ value: 'first' }).mockReturnValueOnce({ value: 'second' })
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse(401, { status: 401 }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    await authorizedRequest('/events', { method: 'POST', getBody })

    const sent = vi.mocked(fetch).mock.calls.map(([, init]) => ({
      body: init?.body,
      contentType: (init?.headers as Record<string, string>)['Content-Type'],
    }))
    expect(sent).toEqual([
      { body: '{"value":"first"}', contentType: 'application/json' },
      { body: '{"value":"second"}', contentType: 'application/json' },
    ])
    expect(getBody).toHaveBeenCalledTimes(2)
  })

  it('getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出', async () => {
    configureHttpClientAuth(() => 'token')
    const refreshHandler = vi.fn().mockResolvedValue('renewed')
    configureHttpClientRefresh(refreshHandler)
    vi.mocked(fetch).mockResolvedValue(jsonResponse(200, { ok: true }))
    // 用 503：401 本來就會觸發換發
    const thrown = new ApiError(503, { status: 503, title: 'SessionRenewalUnavailable' })
    const getBody = () => {
      throw thrown
    }

    const outcome = await authorizedRequest('/events', { method: 'POST', getBody }).catch((error: unknown) => error)

    expect.soft(fetch).not.toHaveBeenCalled()
    expect.soft(outcome).toBe(thrown)
    expect(refreshHandler).not.toHaveBeenCalled()
  })
})

describe('請求逾時與取消', () => {
  const GET_TIMEOUT = 30_000
  const WRITE_TIMEOUT = 90_000

  type Outcome = { value: unknown } | { error: unknown }

  /** 記錄結果而不等待，讓假計時器可以逐步推進 */
  function track(promise: Promise<unknown>): { outcome: Outcome | null } {
    const state: { outcome: Outcome | null } = { outcome: null }
    promise.then(
      (value) => (state.outcome = { value }),
      (error: unknown) => (state.outcome = { error }),
    )
    return state
  }

  /** 與瀏覽器相同：請求中止時以 signal 的原因結束 */
  function rejectOnAbort(signal: AbortSignal | null | undefined): Promise<never> {
    return new Promise((_resolve, reject) => {
      if (signal?.aborted) reject(signal.reason)
      signal?.addEventListener('abort', () => reject(signal.reason))
    })
  }

  function neverResponds(_url: unknown, init?: RequestInit): Promise<Response> {
    return rejectOnAbort(init?.signal)
  }

  function respondAfter(delay: number, response: () => Response) {
    return (_url: unknown, init?: RequestInit): Promise<Response> =>
      Promise.race([
        new Promise<Response>((resolve) => setTimeout(() => resolve(response()), delay)),
        rejectOnAbort(init?.signal),
      ])
  }

  /** 標頭已到、內容一直讀不完 */
  function stalledBody(status: number, delay = 0) {
    return (url: unknown, init?: RequestInit): Promise<Response> => {
      const response = new Response('{}', { status, headers: { 'content-type': 'application/json' } })
      const stalled = () => rejectOnAbort(init?.signal)
      Object.assign(response, { json: stalled, blob: stalled })
      return respondAfter(delay, () => response)(url, init)
    }
  }

  const unauthorized = () => jsonResponse(401, { status: 401, detail: 'expired' })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn())
    configureHttpClientAuth(() => 'token')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
  })

  it.each([
    { method: 'GET', limit: GET_TIMEOUT },
    { method: 'POST', limit: WRITE_TIMEOUT },
    { method: 'PUT', limit: WRITE_TIMEOUT },
    { method: 'PATCH', limit: WRITE_TIMEOUT },
    { method: 'DELETE', limit: WRITE_TIMEOUT },
  ] as const)('[WRT-TIMEOUT-001][WRT-TIMEOUT-002] $method 在 $limit 毫秒時才逾時，且不自動重送', async ({ method, limit }) => {
    vi.mocked(fetch).mockImplementation(neverResponds)
    const state = track(authorizedRequest('/events', { method }))

    await vi.advanceTimersByTimeAsync(limit - 1)
    expect(state.outcome).toBeNull()

    await vi.advanceTimersByTimeAsync(1)
    expect(state.outcome).toEqual({ error: expect.any(RequestTimeoutError) })
    expect(vi.mocked(fetch).mock.calls[0][1]?.signal?.aborted).toBe(true)

    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT * 2)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('[WRT-TIMEOUT-001] 沒有指定 method 時視為 GET', async () => {
    vi.mocked(fetch).mockImplementation(neverResponds)
    const state = track(request('/events'))

    await vi.advanceTimersByTimeAsync(GET_TIMEOUT)

    expect(state.outcome).toEqual({ error: expect.any(RequestTimeoutError) })
  })

  it.each([
    { kind: 'JSON', send: () => request('/events') },
    { kind: '二進位', send: () => requestBlob('/tickets/1/qrcode') },
  ])('[WRT-TIMEOUT-003] 第 20 秒收到標頭、$kind 內容停住時，仍在送出後 30 秒逾時', async ({ send }) => {
    vi.mocked(fetch).mockImplementation(stalledBody(200, 20_000))
    const state = track(send())

    await vi.advanceTimersByTimeAsync(GET_TIMEOUT - 1)
    expect(state.outcome).toBeNull()

    await vi.advanceTimersByTimeAsync(1)
    expect(state.outcome).toEqual({ error: expect.any(RequestTimeoutError) })
  })

  it('[WRT-TIMEOUT-004] 409 的內容停住時以狀態碼 409 結束，不視為逾時', async () => {
    vi.mocked(fetch).mockImplementation(stalledBody(409))
    const state = track(request('/orders', { method: 'POST' }))

    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT)

    expect(state.outcome).toEqual({ error: expect.any(ApiError) })
    expect(state.outcome).toMatchObject({ error: { status: 409 } })
  })

  it('[WRT-TIMEOUT-005] 401 的內容停住時，到達上限後換發一次並重送', async () => {
    const refreshHandler = vi.fn().mockResolvedValue('renewed')
    configureHttpClientRefresh(refreshHandler)
    vi.mocked(fetch)
      .mockImplementationOnce(stalledBody(401))
      .mockImplementationOnce(async () => jsonResponse(200, { ok: true }))
    const state = track(authorizedRequest('/events'))

    await vi.advanceTimersByTimeAsync(GET_TIMEOUT)

    expect(state.outcome).toEqual({ value: { ok: true } })
    expect(refreshHandler).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('[WRT-TIMEOUT-006] 換發後重送重新計時，合計超過 30 秒仍成功', async () => {
    configureHttpClientRefresh(() => Promise.resolve('renewed'))
    vi.mocked(fetch)
      .mockImplementationOnce(respondAfter(20_000, unauthorized))
      .mockImplementationOnce(respondAfter(20_000, () => jsonResponse(200, { ok: true })))
    const state = track(authorizedRequest('/events'))

    await vi.advanceTimersByTimeAsync(40_000)

    expect(state.outcome).toEqual({ value: { ok: true } })
  })

  it('[WRT-TIMEOUT-007] 重送的請求逾時後不再換發或重送', async () => {
    const refreshHandler = vi.fn().mockResolvedValue('renewed')
    configureHttpClientRefresh(refreshHandler)
    vi.mocked(fetch).mockImplementationOnce(async () => unauthorized()).mockImplementation(neverResponds)
    const state = track(authorizedRequest('/events'))

    await vi.advanceTimersByTimeAsync(GET_TIMEOUT)
    expect(state.outcome).toEqual({ error: expect.any(RequestTimeoutError) })

    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT)
    expect(refreshHandler).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('[WRT-TIMEOUT-008] 換發請求逾時時，保留 Refresh Token，原請求不重送並以暫時無法確認登入狀態結束', async () => {
    // 用真實 store 提供換發處理，才驗得到「逾時不清除登入狀態」
    setActivePinia(createPinia())
    localStorage.setItem('ticketing.refreshToken', 'refresh-1')
    useAuthStore()
    vi.mocked(fetch).mockImplementationOnce(async () => unauthorized()).mockImplementation(neverResponds)
    const state = track(authorizedRequest('/events'))

    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT - 1)
    expect(state.outcome).toBeNull()
    await vi.advanceTimersByTimeAsync(1)

    expect(state.outcome).toMatchObject({
      error: { status: 503, problem: { title: 'SessionRenewalUnavailable' }, message: '暫時無法確認登入狀態，請稍後再試一次。' },
    })
    expect(isUnknownResult((state.outcome as { error: unknown }).error)).toBe(false)
    expect(localStorage.getItem('ticketing.refreshToken')).toBe('refresh-1')
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(['/api/events', '/api/auth/refresh'])
    localStorage.clear()
  })

  it('[BW-RENEW-001][BW-RENEW-002] 換發暫時失敗的請求不重試，下一個 401 會重新換發', async () => {
    setActivePinia(createPinia())
    localStorage.setItem('ticketing.refreshToken', 'refresh-1')
    useAuthStore()
    vi.mocked(fetch)
      .mockImplementationOnce(async () => unauthorized())
      .mockImplementationOnce(async () => jsonResponse(500, { status: 500 }))
      .mockImplementationOnce(async () => unauthorized())
      .mockImplementationOnce(async () => jsonResponse(200, { accessToken: 'access-2', refreshToken: 'refresh-2' }))
      .mockImplementationOnce(async () => jsonResponse(200, { id: 'm1', role: 'Member' }))
      .mockImplementationOnce(async () => jsonResponse(200, { ok: true }))

    await expect(authorizedRequest('/events')).rejects.toMatchObject({
      status: 503,
      message: '暫時無法確認登入狀態，請稍後再試一次。',
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    await expect(authorizedRequest('/events')).resolves.toEqual({ ok: true })

    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      '/api/events', '/api/auth/refresh', '/api/events', '/api/auth/refresh', '/api/members/me', '/api/events',
    ])
    localStorage.clear()
  })

  it.each([
    { result: '成功', respond: async () => jsonResponse(200, { ok: true }) },
    { result: '失敗', respond: async () => jsonResponse(409, { status: 409 }) },
    { result: '網路中斷', respond: () => Promise.reject(new TypeError('Failed to fetch')) },
  ])('[WRT-TIMEOUT-009] 期限內$result後沒有殘留的計時', async ({ respond }) => {
    vi.mocked(fetch).mockImplementation(respond)
    const state = track(request('/events'))

    await vi.advanceTimersByTimeAsync(0)
    const settled = state.outcome
    expect(settled).not.toBeNull()
    // 先確認這次請求真的帶有逾時訊號，否則「沒有殘留」不具意義
    const signal = vi.mocked(fetch).mock.calls[0][1]?.signal
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT)
    expect(state.outcome).toBe(settled)
    expect(signal?.aborted).toBe(false)
  })

  describe('呼叫端傳入取消訊號', () => {
    const reason = new Error('呼叫端取消')

    it.each([
      { stage: '等待回應', respond: neverResponds },
      { stage: '讀取成功內容', respond: stalledBody(200) },
      { stage: '讀取 409 內容', respond: stalledBody(409) },
      { stage: '讀取 401 內容', respond: stalledBody(401) },
    ])('[WRT-SIGNAL-001] $stage時取消，立即以呼叫端的原因結束且不換發', async ({ respond }) => {
      const refreshHandler = vi.fn().mockResolvedValue('renewed')
      configureHttpClientRefresh(refreshHandler)
      vi.mocked(fetch).mockImplementation(respond)
      const controller = new AbortController()
      const state = track(authorizedRequest('/events', { signal: controller.signal }))
      await vi.advanceTimersByTimeAsync(1_000)
      expect(state.outcome).toBeNull()

      controller.abort(reason)
      await vi.advanceTimersByTimeAsync(0)

      expect(state.outcome).toEqual({ error: reason })
      expect((state.outcome as { error: unknown }).error).toBe(reason)
      expect(refreshHandler).not.toHaveBeenCalled()
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(0)
    })

    it('[WRT-SIGNAL-001] 傳入時已取消，以呼叫端的原因結束', async () => {
      vi.mocked(fetch).mockImplementation(neverResponds)
      const state = track(request('/events', { signal: AbortSignal.abort(reason) }))

      await vi.advanceTimersByTimeAsync(0)

      expect((state.outcome as { error: unknown }).error).toBe(reason)
    })

    it('[WRT-SIGNAL-002] 沒有取消時仍會逾時，逾時後才取消不影響結果', async () => {
      vi.mocked(fetch).mockImplementation(neverResponds)
      const controller = new AbortController()
      const state = track(request('/events', { signal: controller.signal }))

      await vi.advanceTimersByTimeAsync(GET_TIMEOUT)
      const settled = state.outcome
      expect(settled).toEqual({ error: expect.any(RequestTimeoutError) })

      controller.abort(reason)
      await vi.advanceTimersByTimeAsync(0)
      expect(state.outcome).toBe(settled)
    })
  })
})

describe('換發期間登入狀態改變時的原請求（BW-RENEW-006～011）', () => {
  const KEY = 'ticketing.refreshToken'
  const PROFILE_A = { id: 'm1', role: 'Member' }

  function deferredResponse() {
    let resolve!: (response: Response) => void
    const promise = new Promise<Response>((onResolve) => {
      resolve = onResolve
    })
    return { promise, resolve }
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
    localStorage.clear()
  })

  // 送出一個會收到 401 的請求，讓換發停在指定的回應
  async function sendWithHeldRenewal(held: '/api/auth/refresh' | '/api/members/me') {
    const renewal = deferredResponse()
    let isHeld = false
    vi.mocked(fetch).mockImplementation(async (url) => {
      if (url === held && !isHeld) {
        isHeld = true
        return renewal.promise
      }
      if (url === '/api/events') return jsonResponse(401, { status: 401 })
      if (url === '/api/auth/refresh') return jsonResponse(200, { accessToken: 'access-2', refreshToken: 'refresh-2' })
      if (url === '/api/auth/login') return jsonResponse(200, { accessToken: 'access-b', refreshToken: 'refresh-b' })
      if (url === '/api/members/me') return jsonResponse(200, PROFILE_A)
      return new Response(null, { status: 204 })
    })
    localStorage.setItem(KEY, 'refresh-1')
    const store = useAuthStore()
    const outcome = authorizedRequest('/events').then(
      () => null,
      (error: unknown) => error,
    )
    await vi.waitFor(() => expect(isHeld).toBe(true))
    const respond = () =>
      renewal.resolve(
        held === '/api/auth/refresh'
          ? jsonResponse(200, { accessToken: 'access-2', refreshToken: 'refresh-2' })
          : jsonResponse(200, PROFILE_A),
      )
    return { store, outcome, respond }
  }

  function countEventRequests() {
    return vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/events').length
  }

  const UNAVAILABLE = { status: 503, problem: { title: 'SessionRenewalUnavailable' } }

  it.each([
    ['006', '/api/auth/refresh'],
    ['007', '/api/members/me'],
  ] as const)('[BW-RENEW-%s] 換發途中登出：原請求只送一次並以 401 結束', async (_id, held) => {
    const { store, outcome, respond } = await sendWithHeldRenewal(held)

    await store.logout()
    respond()

    expect(await outcome).toMatchObject({ status: 401 })
    expect(countEventRequests()).toBe(1)
  })

  it('[BW-RENEW-008] 換發途中改登入另一帳號：原請求只送一次並以暫時無法確認登入狀態結束', async () => {
    const { store, outcome, respond } = await sendWithHeldRenewal('/api/auth/refresh')

    await store.logout()
    await store.login('b@example.com', 'password123', 'token-1', 'TEST')
    respond()

    expect(await outcome).toMatchObject(UNAVAILABLE)
    expect(countEventRequests()).toBe(1)
  })

  it('[BW-RENEW-010] 換發途中另一個分頁已換發：原請求只送一次並以暫時無法確認登入狀態結束', async () => {
    const { outcome, respond } = await sendWithHeldRenewal('/api/auth/refresh')

    localStorage.setItem(KEY, 'refresh-other')
    respond()

    expect(await outcome).toMatchObject(UNAVAILABLE)
    expect(countEventRequests()).toBe(1)
  })

  it('[BW-RENEW-011] 換發途中另一個分頁已登出：原請求只送一次並以 401 結束', async () => {
    const { outcome, respond } = await sendWithHeldRenewal('/api/auth/refresh')

    localStorage.removeItem(KEY)
    respond()

    expect(await outcome).toMatchObject({ status: 401 })
    expect(countEventRequests()).toBe(1)
  })
})

describe('跨分頁換發的原請求結果（BW-TAB）', () => {
  const KEY = 'ticketing.refreshToken'
  const PROFILE_A = { id: 'm1', role: 'Member' }
  const UNAVAILABLE = {
    status: 503,
    message: '暫時無法確認登入狀態，請稍後再試一次。',
    problem: { title: 'SessionRenewalUnavailable' },
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    setActivePinia(createPinia())
    localStorage.clear()
    installFakeLockManager()
  })

  afterEach(() => {
    uninstallFakeLockManager()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
    localStorage.clear()
  })

  function deferred() {
    let resolve!: () => void
    const promise = new Promise<void>((onResolve) => {
      resolve = onResolve
    })
    return { promise, resolve }
  }

  // access-1 視為已過期；每次換發輪替 Token，只接受目前有效的 Refresh Token
  function stubBackend({ holdFirstRefresh = false } = {}) {
    const firstRefresh = deferred()
    let validToken = 'refresh-1'
    let issued = 1
    let isHeld = holdFirstRefresh
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const authorization = (init?.headers as Record<string, string>).Authorization
      if (url === '/api/events') {
        return authorization && authorization !== 'Bearer access-1'
          ? jsonResponse(200, { ok: true })
          : jsonResponse(401, { status: 401 })
      }
      if (url === '/api/auth/refresh') {
        if (isHeld) {
          isHeld = false
          await firstRefresh.promise
        }
        if (JSON.parse(init?.body as string).refreshToken !== validToken) return jsonResponse(401, { status: 401 })
        issued++
        validToken = `refresh-${issued}`
        return jsonResponse(200, { accessToken: `access-${issued}`, refreshToken: validToken })
      }
      if (url === '/api/auth/login') {
        const isB = JSON.parse(init?.body as string).email === 'b@example.com'
        validToken = isB ? 'refresh-b' : 'refresh-1'
        return jsonResponse(200, { accessToken: isB ? 'access-b' : 'access-1', refreshToken: validToken })
      }
      if (url === '/api/members/me') return jsonResponse(200, PROFILE_A)
      return new Response(null, { status: 204 })
    })
    return { respondFirstRefresh: () => firstRefresh.resolve() }
  }

  async function loginAs(email: string) {
    const store = useAuthStore()
    await store.login(email, 'password123', 'token-1', 'TEST')
    return store
  }

  function send() {
    return authorizedRequest('/events').then(
      (value: unknown) => value,
      (error: unknown) => error,
    )
  }

  function countRequests(path: string) {
    return vi.mocked(fetch).mock.calls.filter(([url]) => url === path).length
  }

  async function holdLock() {
    const release = deferred()
    const holder = runExclusively(() => release.promise)
    await Promise.resolve()
    return async () => {
      release.resolve()
      await holder
    }
  }

  function pause() {
    return new Promise((resolve) => setTimeout(resolve, 20))
  }

  it('[BW-TAB-002] 等候期間 Token 被移除：原請求以 401 結束', async () => {
    stubBackend()
    await loginAs('a@example.com')
    const release = await holdLock()
    const outcome = send()
    await pause()

    localStorage.removeItem(KEY)
    await release()

    expect(await outcome).toMatchObject({ status: 401 })
    expect(countRequests('/api/auth/refresh')).toBe(0)
  })

  it('[BW-TAB-003] 等候滿 30 秒：原請求以暫時無法確認登入狀態結束', async () => {
    vi.useFakeTimers()
    stubBackend()
    const store = await loginAs('a@example.com')
    const release = await holdLock()
    const outcome = send()

    await vi.advanceTimersByTimeAsync(30_000)
    await release()

    expect(await outcome).toMatchObject(UNAVAILABLE)
    expect(store.isAuthenticated).toBe(true)
    expect(countRequests('/api/auth/refresh')).toBe(0)
  })

  it('[BW-TAB-004] 等候期間本分頁登出：原請求以 401 結束', async () => {
    stubBackend()
    const store = await loginAs('a@example.com')
    const release = await holdLock()
    const outcome = send()
    await pause()

    await store.logout()
    await release()

    expect(await outcome).toMatchObject({ status: 401 })
    expect(countRequests('/api/events')).toBe(1)
    expect(countRequests('/api/auth/refresh')).toBe(0)
  })

  it('[BW-TAB-004] 等候期間改登入：原請求以暫時無法確認登入狀態結束', async () => {
    stubBackend()
    const store = await loginAs('a@example.com')
    const release = await holdLock()
    const outcome = send()
    await pause()

    await store.logout()
    await store.login('b@example.com', 'password123', 'token-1', 'TEST')
    await release()

    expect(await outcome).toMatchObject(UNAVAILABLE)
    expect(countRequests('/api/events')).toBe(1)
    expect(countRequests('/api/auth/refresh')).toBe(0)
  })

  it('[BW-TAB-005] 瀏覽器不支援跨分頁鎖定：換發並重試成功', async () => {
    uninstallFakeLockManager()
    stubBackend()
    await loginAs('a@example.com')

    await expect(authorizedRequest('/events')).resolves.toEqual({ ok: true })
    expect(countRequests('/api/auth/refresh')).toBe(1)
  })

  it('[BW-TAB-006] 恢復尚未完成時請求收到 401：原請求重試成功', async () => {
    const backend = stubBackend({ holdFirstRefresh: true })
    const store = await loginAs('a@example.com')
    const bootstrap = store.bootstrapAsync()
    await vi.waitFor(() => expect(countRequests('/api/auth/refresh')).toBe(1))

    const outcome = send()
    await pause()
    backend.respondFirstRefresh()
    await bootstrap

    expect(await outcome).toEqual({ ok: true })
    expect(store.isAuthenticated).toBe(true)
    expect(store.bootstrapError).toBe(false)
  })

  it('[BW-TAB-006] 請求的換發尚未完成時按重試：原請求重試成功', async () => {
    const backend = stubBackend({ holdFirstRefresh: true })
    const store = await loginAs('a@example.com')
    const outcome = send()
    await vi.waitFor(() => expect(countRequests('/api/auth/refresh')).toBe(1))

    const bootstrap = store.bootstrapAsync()
    await pause()
    backend.respondFirstRefresh()
    await bootstrap

    expect(await outcome).toEqual({ ok: true })
    expect(store.isAuthenticated).toBe(true)
    expect(store.bootstrapError).toBe(false)
  })

  it('[BW-TAB-014] 恢復等候逾時、換發之後成功：原請求重試成功', async () => {
    vi.useFakeTimers()
    const backend = stubBackend({ holdFirstRefresh: true })
    localStorage.setItem(KEY, 'refresh-1')
    const store = useAuthStore()
    const outcome = send()
    await vi.advanceTimersByTimeAsync(0)

    const bootstrap = store.bootstrapAsync()
    await vi.advanceTimersByTimeAsync(30_000)
    backend.respondFirstRefresh()
    await bootstrap

    expect(await outcome).toEqual({ ok: true })
    expect(countRequests('/api/auth/refresh')).toBe(1)
    expect(store.isAuthenticated).toBe(true)
    expect(store.bootstrapError).toBe(false)
  })
})

describe('帳號已變更時的原請求（BW-TAB-007～009、011、013）', () => {
  const KEY = 'ticketing.refreshToken'
  const ACCOUNT_CHANGED = {
    status: 503,
    message: '登入的帳號已變更，請確認目前帳號後重新操作。',
    problem: { status: 503, title: 'SessionAccountChanged', detail: '登入的帳號已變更，請確認目前帳號後重新操作。' },
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    configureHttpClientAuth(() => null)
    configureHttpClientRefresh(() => Promise.resolve('rejected'))
    localStorage.clear()
  })

  // Access Token 是只有 payload 有意義的假 JWT；序號 1（登入取得的）視為已過期
  function fakeJwt(sub: string, serial: number) {
    return `header.${btoa(JSON.stringify({ sub, serial }))}.signature`
  }

  function readJwt(token: string): { sub: string; serial: number } {
    return JSON.parse(atob(token.split('.')[1]))
  }

  function stubBackend({ profileStatusAfterRefresh = 200 } = {}) {
    let serial = 1
    let releaseHeld: (() => void) | null = null
    let shouldHoldNext = false
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      const token = (init?.headers as Record<string, string>).Authorization?.replace('Bearer ', '')
      if (url === '/api/orders') {
        if (shouldHoldNext) {
          shouldHoldNext = false
          await new Promise<void>((resolve) => {
            releaseHeld = resolve
          })
        }
        return token && readJwt(token).serial > 1 ? jsonResponse(200, { ok: true }) : jsonResponse(401, { status: 401 })
      }
      if (url === '/api/auth/login') {
        const sub = JSON.parse(init?.body as string).email === 'b@example.com' ? 'm2' : 'm1'
        return jsonResponse(200, { accessToken: fakeJwt(sub, 1), refreshToken: `refresh-${sub}` })
      }
      if (url === '/api/auth/refresh') {
        const sub = (JSON.parse(init?.body as string).refreshToken as string).split('-')[1]
        serial++
        return jsonResponse(200, { accessToken: fakeJwt(sub, serial), refreshToken: `refresh-${sub}-${serial}` })
      }
      if (url === '/api/members/me') {
        const { sub, serial: issued } = readJwt(token!)
        if (issued > 1 && profileStatusAfterRefresh !== 200) return jsonResponse(profileStatusAfterRefresh, {})
        return jsonResponse(200, { id: sub, role: 'Member' })
      }
      return new Response(null, { status: 204 })
    })
    return {
      holdNextOrder: () => {
        shouldHoldNext = true
      },
      respondHeldOrder: () => releaseHeld!(),
    }
  }

  async function loginAs(email: string) {
    const store = useAuthStore()
    await store.login(email, 'password123', 'token-1', 'TEST')
    return store
  }

  // 另一個分頁改登入只會改到共用的 Refresh Token
  function loginAsBInAnotherTab() {
    localStorage.setItem(KEY, 'refresh-m2')
  }

  function placeOrder() {
    return authorizedRequest('/orders', { method: 'POST', body: {} }).then(
      (value: unknown) => value,
      (error: unknown) => error,
    )
  }

  function countRequests(path: string) {
    return vi.mocked(fetch).mock.calls.filter(([url]) => url === path).length
  }

  it.each([
    ['authorizedRequest', () => authorizedRequest('/orders', { method: 'POST', body: {} })],
    ['requestBlob', () => requestBlob('/orders')],
  ])('[BW-TAB-007] 另一個分頁已改登入其他帳號（%s）：原請求不重試', async (_name, send) => {
    stubBackend()
    const store = await loginAs('a@example.com')
    loginAsBInAnotherTab()

    const error = await send().then(
      () => null,
      (reason: unknown) => reason,
    )

    expect(error).toMatchObject(ACCOUNT_CHANGED)
    expect(isUnknownResult(error)).toBe(false)
    expect(countRequests('/api/orders')).toBe(1)
    expect(store.member?.id).toBe('m2')
  })

  it('[BW-TAB-008] 本分頁改登入後，較早的請求才收到 401：不換發也不重試', async () => {
    const backend = stubBackend()
    const store = await loginAs('a@example.com')
    backend.holdNextOrder()
    const outcome = placeOrder()
    await loginAs('b@example.com')
    const accessTokenOfB = store.accessToken

    backend.respondHeldOrder()

    expect(await outcome).toMatchObject(ACCOUNT_CHANGED)
    expect(countRequests('/api/orders')).toBe(1)
    expect(countRequests('/api/auth/refresh')).toBe(0)
    expect(store.accessToken).toBe(accessTokenOfB)
    expect(store.member?.id).toBe('m2')
    expect(localStorage.getItem(KEY)).toBe('refresh-m2')
  })

  it('[BW-TAB-009] 送出時沒有登入帳號：換發成功後重試原請求', async () => {
    stubBackend()
    loginAsBInAnotherTab()
    useAuthStore()

    expect(await placeOrder()).toEqual({ ok: true })
    expect(countRequests('/api/orders')).toBe(2)
  })

  it('[BW-TAB-011] 換發為另一個帳號但會員資料查詢暫時失敗：原請求不重試', async () => {
    stubBackend({ profileStatusAfterRefresh: 500 })
    const store = await loginAs('a@example.com')
    loginAsBInAnotherTab()

    expect(await placeOrder()).toMatchObject({ status: 503, problem: { title: 'SessionRenewalUnavailable' } })
    expect(countRequests('/api/orders')).toBe(1)
    expect(store.member?.id).toBe('m1')
  })

  it('[BW-TAB-013] 本分頁登出後，較早的請求才收到 401：以 401 結束且不換發', async () => {
    const backend = stubBackend()
    const store = await loginAs('a@example.com')
    backend.holdNextOrder()
    const outcome = placeOrder()
    await store.logout()
    loginAsBInAnotherTab()

    backend.respondHeldOrder()

    expect(await outcome).toMatchObject({ status: 401 })
    expect(countRequests('/api/orders')).toBe(1)
    expect(countRequests('/api/auth/refresh')).toBe(0)
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(KEY)).toBe('refresh-m2')
  })
})
