import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useAuthStore } from './auth'
import { ApiError, RequestTimeoutError } from '../api/httpClient'
import * as authApi from '../api/auth'

vi.mock('../api/auth')

const REFRESH_TOKEN_STORAGE_KEY = 'ticketing.refreshToken'

const member = { id: 'm1', email: 'a@example.com', displayName: 'A', role: 'Member', isActive: true, hasRegisteredRealName: false, realName: null, nationalIdLast4Masked: null }
const adminMember = { ...member, role: 'Admin' }

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.mocked(authApi.login).mockReset()
    vi.mocked(authApi.refresh).mockReset()
    vi.mocked(authApi.logout).mockReset()
    vi.mocked(authApi.getMyProfile).mockReset()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('登入成功寫入 accessToken 與 member', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)

    const store = useAuthStore()
    await store.login('a@example.com', 'password123', 'token-1', 'TEST')

    expect(store.accessToken).toBe('access-1')
    expect(store.member).toEqual(member)
    expect(store.isAuthenticated).toBe(true)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-1')
  })

  it('登出清空 accessToken／member／localStorage 的 refresh token', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)
    vi.mocked(authApi.logout).mockResolvedValue(undefined)

    const store = useAuthStore()
    await store.login('a@example.com', 'password123', 'token-1', 'TEST')
    await store.logout()

    expect(store.accessToken).toBeNull()
    expect(store.member).toBeNull()
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
  })

  // 後端只憑 refresh token 撤銷（logout-revoke-by-refresh-token），store 只需要帶 refresh token；
  // 呼叫當下本地狀態必須已清空（本地狀態清空優先，ticketing-web-ui design.md）。
  it('logout_WhenLoggedIn_CallsApiWithRefreshTokenOnlyAfterClearingLocalState', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)
    const store = useAuthStore()
    let stateAtCall: { accessToken: string | null; storedRefreshToken: string | null } | null = null
    vi.mocked(authApi.logout).mockImplementation(async () => {
      stateAtCall = { accessToken: store.accessToken, storedRefreshToken: localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY) }
    })

    await store.login('a@example.com', 'password123', 'token-1', 'TEST')
    await store.logout()

    expect(authApi.logout).toHaveBeenCalledTimes(1)
    expect(authApi.logout).toHaveBeenCalledWith('refresh-1')
    expect(stateAtCall).toEqual({ accessToken: null, storedRefreshToken: null })
  })

  // 登出 API 是 best-effort：失敗（例如併發衝突 409、網路中斷）時仍完成本地登出、不拋錯，
  // 也不能為了重試而換發——refresh token 已從本地清空，換發只會把剛放棄的工作階段延續下去。
  it('logout_WhenLogoutApiRejects_StillClearsLocalStateWithoutRefreshing', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)
    vi.mocked(authApi.logout).mockRejectedValue(new ApiError(409, { status: 409, detail: '登出時 Token 狀態已變更' }))
    const store = useAuthStore()
    await store.login('a@example.com', 'password123', 'token-1', 'TEST')
    vi.mocked(authApi.refresh).mockClear()

    await expect(store.logout()).resolves.toBeUndefined()

    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
    expect(authApi.refresh).not.toHaveBeenCalled()
  })

  it('refreshSession 成功更新 access token', async () => {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'old-refresh')
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)

    const store = useAuthStore()
    const result = await store.refreshSession()

    expect(result).toBe('renewed')
    expect(store.accessToken).toBe('access-2')
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-2')
  })

  async function loginAsMember() {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(member)
    const store = useAuthStore()
    await store.login('a@example.com', 'password123', 'token-1', 'TEST')
    return store
  }

  function expectSessionKept(store: ReturnType<typeof useAuthStore>, accessToken: string, refreshToken: string) {
    expect(store.accessToken).toBe(accessToken)
    expect(store.member).toEqual(member)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe(refreshToken)
  }

  function expectSessionCleared(store: ReturnType<typeof useAuthStore>) {
    expect(store.accessToken).toBeNull()
    expect(store.member).toBeNull()
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
  }

  it.each([401, 404])('Refresh Token 也已失效：換發回應 %s 時清除登入狀態', async (status) => {
    const store = await loginAsMember()
    vi.mocked(authApi.refresh).mockRejectedValue(new ApiError(status, { status, detail: 'invalid' }))

    await expect(store.refreshSession()).resolves.toBe('rejected')

    expectSessionCleared(store)
  })

  const TEMPORARY_ERRORS: Array<[string, unknown]> = [
    ['逾時', new RequestTimeoutError()],
    ['網路中斷', new TypeError('Failed to fetch')],
    ['429', new ApiError(429, null)],
    ['500', new ApiError(500, null)],
    ['502', new ApiError(502, null)],
    ['503', new ApiError(503, null)],
    ['504', new ApiError(504, null)],
  ]

  it.each(TEMPORARY_ERRORS)('[BW-RENEW-001][WRT-TIMEOUT-008] 換發暫時失敗（%s）時維持登入並保留 Refresh Token', async (_kind, error) => {
    const store = await loginAsMember()
    vi.mocked(authApi.refresh).mockRejectedValue(error)

    await expect(store.refreshSession()).resolves.toBe('unavailable')

    expectSessionKept(store, 'access-1', 'refresh-1')
  })

  it('[BW-RENEW-002] 暫時失敗後再次換發成功', async () => {
    const store = await loginAsMember()
    vi.mocked(authApi.refresh)
      .mockRejectedValueOnce(new RequestTimeoutError())
      .mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' })

    await expect(store.refreshSession()).resolves.toBe('unavailable')
    await expect(store.refreshSession()).resolves.toBe('renewed')

    expectSessionKept(store, 'access-2', 'refresh-2')
    expect(authApi.refresh).toHaveBeenLastCalledWith('refresh-1')
  })

  it.each([
    ['逾時', new RequestTimeoutError()],
    ['網路中斷', new TypeError('Failed to fetch')],
    ['500', new ApiError(500, null)],
  ])('[BW-RENEW-003] 已取得新 Token、會員資料查詢暫時失敗（%s）時視為換發成功', async (_kind, error) => {
    const store = await loginAsMember()
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' })
    vi.mocked(authApi.getMyProfile).mockRejectedValue(error)

    await expect(store.refreshSession()).resolves.toBe('renewed')

    expectSessionKept(store, 'access-2', 'refresh-2')
  })

  it.each([401, 404])('[BW-RENEW-004] 會員資料查詢回應 %s 時清除登入狀態', async (status) => {
    const store = await loginAsMember()
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'access-2', refreshToken: 'refresh-2' })
    vi.mocked(authApi.getMyProfile).mockRejectedValue(new ApiError(status, null))

    await expect(store.refreshSession()).resolves.toBe('rejected')

    expectSessionCleared(store)
  })

  it('bootstrapAsync 沒有 refreshToken 時直接視為未登入', async () => {
    const store = useAuthStore()
    await store.bootstrapAsync()

    expect(store.isAuthenticated).toBe(false)
    expect(store.bootstrapError).toBe(false)
    expect(authApi.refresh).not.toHaveBeenCalled()
  })

  it('bootstrapAsync 有 refreshToken 且換發成功時寫入 member', async () => {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'old-refresh')
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 'access-3', refreshToken: 'refresh-3' })
    vi.mocked(authApi.getMyProfile).mockResolvedValue(adminMember)

    const store = useAuthStore()
    await store.bootstrapAsync()

    expect(store.isAuthenticated).toBe(true)
    expect(store.isAdmin).toBe(true)
    expect(store.bootstrapError).toBe(false)
  })

  it('bootstrapAsync 遇到 401（refresh token 失效）清空 localStorage 且視為未登入', async () => {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'expired-refresh')
    vi.mocked(authApi.refresh).mockRejectedValue(new ApiError(401, { status: 401, detail: 'invalid' }))

    const store = useAuthStore()
    await store.bootstrapAsync()

    expect(store.isAuthenticated).toBe(false)
    expect(store.bootstrapError).toBe(false)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('bootstrapAsync 遇到網路錯誤時保留 localStorage 的 refreshToken 並標記 bootstrapError', async () => {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'still-valid-refresh')
    vi.mocked(authApi.refresh).mockRejectedValue(new TypeError('Failed to fetch'))

    const store = useAuthStore()
    await expect(store.bootstrapAsync()).resolves.toBeUndefined()

    expect(store.isAuthenticated).toBe(false)
    expect(store.bootstrapError).toBe(true)
    expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('still-valid-refresh')
  })

  it.each([
    ['逾時', new RequestTimeoutError()],
    ['500', new ApiError(500, null)],
  ])(
    '[BW-AUTH-UNKNOWN-003／004] login_WhenProfileQueryFails_ThrowsAndLeavesNoSession（%s）',
    async (_kind, error) => {
      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-old')
      vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
      vi.mocked(authApi.getMyProfile).mockRejectedValue(error)
      const store = useAuthStore()

      await expect(store.login('a@example.com', 'password123', 'token-1', 'TEST')).rejects.toBe(error)

      expect(store.accessToken).toBeNull()
      expect(store.member).toBeNull()
      expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull()
    },
  )

  // 查詢途中關閉或重新整理分頁，不可留下可換發的登入狀態。
  it('[BW-AUTH-UNKNOWN-003] login_WhileProfileQueryIsPending_HasNotStoredRefreshToken', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'access-1', refreshToken: 'refresh-1' })
    let storedDuringQuery: string | null = 'not-called'
    vi.mocked(authApi.getMyProfile).mockImplementation(async () => {
      storedDuringQuery = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)
      return member
    })

    await useAuthStore().login('a@example.com', 'password123', 'token-1', 'TEST')

    expect(storedDuringQuery).toBeNull()
  })

  describe('作廢的換發結果（BW-RENEW-006～014）', () => {
    const memberB = { ...member, id: 'm2', email: 'b@example.com', displayName: 'B' }
    const NEW_TOKENS = { accessToken: 'access-2', refreshToken: 'refresh-2' }
    const B_TOKENS = { accessToken: 'access-b', refreshToken: 'refresh-b' }

    function deferred<T>() {
      let resolve!: (value: T) => void
      let reject!: (error: unknown) => void
      const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve
        reject = onReject
      })
      return { promise, resolve, reject }
    }

    type Store = ReturnType<typeof useAuthStore>
    type Phase = '換發未回應' | '會員資料查詢未回應'
    const PHASES: Phase[] = ['換發未回應', '會員資料查詢未回應']

    // 讓換發停在指定的時間點；respond／fail 決定之後的回應
    async function holdRenewal<T>(phase: Phase, start: () => Promise<T>) {
      const refresh = deferred<typeof NEW_TOKENS>()
      const profile = deferred<typeof member>()
      if (phase === '換發未回應') {
        vi.mocked(authApi.refresh).mockReturnValueOnce(refresh.promise)
        vi.mocked(authApi.getMyProfile).mockReset().mockResolvedValue(member)
      } else {
        vi.mocked(authApi.refresh).mockResolvedValueOnce(NEW_TOKENS)
        vi.mocked(authApi.getMyProfile).mockReturnValueOnce(profile.promise)
      }
      const result = start()
      await flushPromises()
      return {
        result,
        respond: () => (phase === '換發未回應' ? refresh.resolve(NEW_TOKENS) : profile.resolve(member)),
        fail: (error: unknown) => (phase === '換發未回應' ? refresh.reject(error) : profile.reject(error)),
      }
    }

    async function loginAsB(store: Store) {
      vi.mocked(authApi.login).mockResolvedValue(B_TOKENS)
      vi.mocked(authApi.getMyProfile).mockResolvedValueOnce(memberB)
      await store.login('b@example.com', 'password123', 'token-1', 'TEST')
    }

    function expectSessionOfB(store: Store) {
      expect(store.accessToken).toBe('access-b')
      expect(store.member).toEqual(memberB)
      expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-b')
    }

    function revokedTokens() {
      return vi.mocked(authApi.logout).mock.calls.map(([token]) => token)
    }

    async function loginAndForget() {
      const store = await loginAsMember()
      vi.mocked(authApi.logout).mockResolvedValue(undefined)
      return store
    }

    // 啟動恢復失敗後的狀態：保存 A 的 Refresh Token、頁面顯示無法確認登入狀態
    async function failBootstrap() {
      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-1')
      vi.mocked(authApi.logout).mockResolvedValue(undefined)
      vi.mocked(authApi.refresh).mockRejectedValueOnce(new ApiError(500, null))
      const store = useAuthStore()
      await store.bootstrapAsync()
      expect(store.bootstrapError).toBe(true)
      return store
    }

    it.each(PHASES)('[BW-RENEW-006][BW-RENEW-007] %s時登出：維持登出並撤銷這次取得的 Token', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      await store.logout()
      renewal.respond()

      await expect(renewal.result).resolves.toBe('rejected')
      expectSessionCleared(store)
      expect(revokedTokens()).toContain('refresh-2')
    })

    it('[BW-RENEW-006] 撤銷作廢的 Token 失敗時不拋出錯誤', async () => {
      const store = await loginAndForget()
      vi.mocked(authApi.logout).mockRejectedValue(new ApiError(409, null))
      const renewal = await holdRenewal('換發未回應', () => store.refreshSession())

      await store.logout()
      renewal.respond()

      await expect(renewal.result).resolves.toBe('rejected')
      await flushPromises()
      expect(revokedTokens()).toContain('refresh-2')
    })

    it.each(PHASES)('[BW-RENEW-008] %s時登出並以另一帳號登入，之後成功：維持新帳號', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      await store.logout()
      await loginAsB(store)
      renewal.respond()

      await expect(renewal.result).resolves.toBe('unavailable')
      expectSessionOfB(store)
      expect(revokedTokens()).toContain('refresh-2')
    })

    it.each(PHASES)('[BW-RENEW-008] %s時登出並以另一帳號登入，之後回應 401：維持新帳號', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      await store.logout()
      await loginAsB(store)
      renewal.fail(new ApiError(401, null))

      await expect(renewal.result).resolves.toBe('unavailable')
      expectSessionOfB(store)
    })

    const BOOTSTRAP_RESPONSES: Array<[string, unknown]> = [
      ['成功', null],
      ['401', new ApiError(401, null)],
      ['逾時', new RequestTimeoutError()],
    ]

    it.each(PHASES.flatMap((phase) => BOOTSTRAP_RESPONSES.map(([kind, error]) => [phase, kind, error] as const)))(
      '[BW-RENEW-009] 恢復登入狀態%s時登入，之後恢復%s：維持這次登入且不顯示提示',
      async (phase, _kind, error) => {
        const store = await failBootstrap()
        const renewal = await holdRenewal(phase, () => store.bootstrapAsync())

        await loginAsB(store)
        if (error) renewal.fail(error)
        else renewal.respond()
        await renewal.result

        expectSessionOfB(store)
        expect(store.bootstrapError).toBe(false)
      },
    )

    it.each(PHASES)('[BW-RENEW-010] %s時另一個分頁改寫 Refresh Token，之後成功：本分頁維持登入', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-other')
      renewal.respond()

      await expect(renewal.result).resolves.toBe('unavailable')
      expect(store.isAuthenticated).toBe(true)
      expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-other')
      expect(revokedTokens()).toEqual(['refresh-2'])
    })

    it.each(PHASES)('[BW-RENEW-010] %s時另一個分頁改寫 Refresh Token，之後回應 401：本分頁維持登入', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-other')
      renewal.fail(new ApiError(401, null))

      await expect(renewal.result).resolves.toBe('unavailable')
      expect(store.isAuthenticated).toBe(true)
      expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-other')
    })

    it.each(PHASES)('[BW-RENEW-011] %s時另一個分頁登出：清除本分頁登入狀態並撤銷新 Token', async (phase) => {
      const store = await loginAndForget()
      const renewal = await holdRenewal(phase, () => store.refreshSession())

      localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
      renewal.respond()

      await expect(renewal.result).resolves.toBe('rejected')
      expectSessionCleared(store)
      expect(revokedTokens()).toEqual(['refresh-2'])
    })

    it.each(PHASES)('[BW-RENEW-011] 恢復登入狀態%s時另一個分頁登出：不顯示提示', async (phase) => {
      const store = await failBootstrap()
      const renewal = await holdRenewal(phase, () => store.bootstrapAsync())

      localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
      renewal.respond()
      await renewal.result

      expectSessionCleared(store)
      expect(store.bootstrapError).toBe(false)
    })

    it.each(PHASES)('[BW-RENEW-012] 恢復登入狀態%s時另一個分頁已換發：顯示提示，重試以目前的 Token 恢復', async (phase) => {
      const store = await failBootstrap()
      const renewal = await holdRenewal(phase, () => store.bootstrapAsync())

      localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-other')
      renewal.fail(new ApiError(401, null))
      await renewal.result

      expect(store.bootstrapError).toBe(true)
      expect(localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-other')

      vi.mocked(authApi.refresh).mockResolvedValueOnce({ accessToken: 'access-3', refreshToken: 'refresh-3' })
      vi.mocked(authApi.getMyProfile).mockReset().mockResolvedValue(member)
      await store.bootstrapAsync()

      expect(authApi.refresh).toHaveBeenLastCalledWith('refresh-other')
      expectSessionKept(store, 'access-3', 'refresh-3')
      expect(store.bootstrapError).toBe(false)
    })

    // 登入 API 已成功、會員資料查詢尚未回應
    async function holdLoginProfile(store: Store) {
      const profile = deferred<typeof member>()
      vi.mocked(authApi.login).mockResolvedValue(B_TOKENS)
      vi.mocked(authApi.getMyProfile).mockReturnValueOnce(profile.promise)
      const result = store.login('b@example.com', 'password123', 'token-1', 'TEST')
      await flushPromises()
      return { result, profile }
    }

    it('[BW-RENEW-013] 登入 API 成功後才恢復登入狀態：不以舊 Token 換發，完成後屬於後登入的帳號', async () => {
      const store = await failBootstrap()
      vi.mocked(authApi.refresh).mockReset().mockResolvedValue(NEW_TOKENS)
      const login = await holdLoginProfile(store)

      await store.bootstrapAsync()
      login.profile.resolve(memberB)
      await login.result

      expect(authApi.refresh).not.toHaveBeenCalled()
      expectSessionOfB(store)
      expect(store.bootstrapError).toBe(false)
    })

    it('[BW-RENEW-013] 登入 API 成功後才收到 401 換發：不以舊 Token 換發，完成後屬於後登入的帳號', async () => {
      // 不呼叫 bootstrapAsync()：它一開始就清除 bootstrapError，會驗不到登入完成時的清除
      const store = await failBootstrap()
      vi.mocked(authApi.refresh).mockReset().mockResolvedValue(NEW_TOKENS)
      const login = await holdLoginProfile(store)
      expect(store.bootstrapError).toBe(true)

      await expect(store.refreshSession()).resolves.toBe('rejected')
      login.profile.resolve(memberB)
      await login.result

      expect(authApi.refresh).not.toHaveBeenCalled()
      expectSessionOfB(store)
      expect(store.bootstrapError).toBe(false)
    })

    const LOGIN_CANCELLED = {
      status: 409,
      problem: { title: 'LoginCancelled' },
      message: '登入期間已登出，請重新登入。',
    }

    it('[BW-RENEW-014] 登入 API 回應前登出：不完成登入並撤銷新舊 Token', async () => {
      const store = await loginAndForget()
      const tokens = deferred<typeof B_TOKENS>()
      vi.mocked(authApi.login).mockReturnValueOnce(tokens.promise)
      vi.mocked(authApi.getMyProfile).mockReset().mockResolvedValue(memberB)
      const result = store.login('b@example.com', 'password123', 'token-1', 'TEST')

      await store.logout()
      tokens.resolve(B_TOKENS)

      await expect(result).rejects.toMatchObject(LOGIN_CANCELLED)
      expectSessionCleared(store)
      expect(revokedTokens()).toEqual(expect.arrayContaining(['refresh-1', 'refresh-b']))
    })

    it('[BW-RENEW-014] 登出後登入 API 才回應失敗：保留登入 API 的失敗原因', async () => {
      const store = await loginAndForget()
      const tokens = deferred<typeof B_TOKENS>()
      vi.mocked(authApi.login).mockReturnValueOnce(tokens.promise)
      const invalidCredentials = new ApiError(401, { status: 401, title: 'Unauthorized', detail: '帳號或密碼錯誤。' })
      const result = store.login('b@example.com', 'password123', 'token-1', 'TEST')

      await store.logout()
      tokens.reject(invalidCredentials)

      await expect(result).rejects.toBe(invalidCredentials)
      expectSessionCleared(store)
      expect(revokedTokens()).toEqual(['refresh-1'])
    })

    it.each([
      ['成功', null],
      ['失敗', new ApiError(500, null)],
    ])('[BW-RENEW-014] 會員資料查詢期間登出、之後查詢%s：不完成登入並撤銷新舊 Token', async (_kind, error) => {
      const store = await loginAndForget()
      const login = await holdLoginProfile(store)

      await store.logout()
      if (error) login.profile.reject(error)
      else login.profile.resolve(memberB)

      await expect(login.result).rejects.toMatchObject(LOGIN_CANCELLED)
      expectSessionCleared(store)
      expect(revokedTokens()).toEqual(expect.arrayContaining(['refresh-1', 'refresh-b']))
    })
  })
})
