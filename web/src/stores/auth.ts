import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import * as authApi from '../api/auth'
import { ApiError, configureHttpClientAuth, configureHttpClientRefresh } from '../api/httpClient'
import type { RefreshOutcome } from '../api/httpClient'
import { decodeJwtPayload, isSameAccount } from '../utils/jwt'
import { LOCK_NOT_ACQUIRED, runExclusively } from '../utils/crossTabLock'
import type { MemberProfile } from '../types/apiResponses'

const REFRESH_TOKEN_STORAGE_KEY = 'ticketing.refreshToken'

function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)
}

function storeRefreshToken(token: string): void {
  localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token)
}

function clearStoredRefreshToken(): void {
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY)
}

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null)
  const member = ref<MemberProfile | null>(null)
  // bootstrap 遇到網路錯誤/5xx 等非預期錯誤時設為 true，代表「還不確定是否登入」而非「確定未登入」（見設計文件決策 5）。
  const bootstrapError = ref(false)

  // 換發或恢復的回應可能晚於登出、登入；序號讓這些作廢的結果認得出來。
  // 另一個分頁的操作不會改到序號，所以同時比對保存的 Refresh Token。
  let sessionEpoch = 0
  // 只計登出：尚未完成的登入要以期間發生的登出為準
  let logoutCount = 0

  const isAuthenticated = computed(() => accessToken.value !== null && member.value !== null)
  const isAdmin = computed(() => member.value?.role === 'Admin')

  // 目前操作中的 Organizer Id，解碼自 Access Token 的 OrganizerId claim（不驗證簽章，見 utils/jwt.ts）；
  // 尚未切換過任何 Organizer 時 Access Token 不帶這個 claim，回傳 null（見設計文件決策 1）。
  const organizerId = computed(() => {
    if (!accessToken.value) return null
    return decodeJwtPayload<{ OrganizerId?: string }>(accessToken.value)?.OrganizerId ?? null
  })

  // httpClient 不直接 import 這個 store（避免循環相依），改由 store 建立時把「怎麼拿目前 token」
  // 與「怎麼換發」注入進去；refreshSession 是下面的函式宣告，會被提升（hoisting），這裡先呼叫沒問題。
  configureHttpClientAuth(() => accessToken.value)
  configureHttpClientRefresh(refreshSession)

  function clearSession(): void {
    accessToken.value = null
    member.value = null
  }

  async function revokeRefreshToken(token: string): Promise<void> {
    try {
      await authApi.logout(token)
    } catch {
      // best-effort：本地已不使用這個 Token，撤銷失敗（網路中斷、併發衝突 409 等）不影響畫面，也不阻擋導向登入頁（見設計文件決策 5）。
    }
  }

  async function login(email: string, password: string, captchaToken: string, captchaAnswer: string): Promise<void> {
    const logoutCountAtStart = logoutCount
    const isCancelled = () => logoutCount !== logoutCountAtStart

    function cancelLogin(issuedTokens: string[]): never {
      for (const token of issuedTokens) void revokeRefreshToken(token)
      // detail 必須帶，否則畫面只會顯示通用的狀態碼訊息
      throw new ApiError(409, { status: 409, title: 'LoginCancelled', detail: '登入期間已登出，請重新登入。' })
    }

    const tokens = await authApi.login(email, password, captchaToken, captchaAnswer)
    if (isCancelled()) cancelLogin([tokens.refreshToken])

    // 先移除舊 Token：會員資料查詢期間若有換發或恢復，不可換回先前帳號
    sessionEpoch++
    const previousRefreshToken = getStoredRefreshToken()
    clearStoredRefreshToken()
    const issuedTokens = previousRefreshToken ? [tokens.refreshToken, previousRefreshToken] : [tokens.refreshToken]

    accessToken.value = tokens.accessToken
    let profile: MemberProfile
    try {
      profile = await authApi.getMyProfile()
    } catch (error) {
      if (isCancelled()) cancelLogin(issuedTokens)
      // 這次的 Refresh Token 尚未保存，此時保存著的來自另一個分頁或另一次已成功的登入，不可刪除。
      // Access Token 已不是這次登入的值時，代表查詢期間的換發已寫入它的結果，清掉會只剩會員資料
      if (accessToken.value === tokens.accessToken) clearSession()
      throw error
    }
    if (isCancelled()) cancelLogin(issuedTokens)

    // 查詢期間的恢復或換發可能清掉了登入狀態，以這次登入的結果為準
    accessToken.value = tokens.accessToken
    member.value = profile
    // 查詢成功後才寫入：查詢途中關閉或重新整理分頁也不會留下登入狀態。
    storeRefreshToken(tokens.refreshToken)
    bootstrapError.value = false
  }

  async function logout(): Promise<void> {
    sessionEpoch++
    logoutCount++
    const refreshToken = getStoredRefreshToken()
    clearSession()
    clearStoredRefreshToken()
    if (refreshToken) await revokeRefreshToken(refreshToken)
  }

  /**
   * 給 httpClient 401 攔截器（single-flight 換發）使用。只有換發或會員資料查詢明確回應 401／404
   * 才清除登入狀態；網路、逾時、5xx 等暫時失敗保留 Refresh Token，讓之後的請求可以再試。
   */
  function isSessionRejected(error: unknown): boolean {
    return error instanceof ApiError && (error.status === 401 || error.status === 404)
  }

  function rejectSession(): 'rejected' {
    clearSession()
    clearStoredRefreshToken()
    return 'rejected'
  }

  function isSessionSwitched(epochAtStart: number): boolean {
    return sessionEpoch !== epochAtStart
  }

  // 啟動時的查詢失敗需要提示使用者重試，請求途中的換發則不需要，因此「已換發但查不到會員資料」另成一種結果。
  // `stale` 代表期間登出、登入或另一個分頁改了 Token，這次結果不可再改動登入狀態。
  async function renewSession(refreshToken: string): Promise<RefreshOutcome | 'renewed-without-profile' | 'stale'> {
    const epochAtStart = sessionEpoch
    let expectedToken = refreshToken
    const isSuperseded = () => isSessionSwitched(epochAtStart) || getStoredRefreshToken() !== expectedToken

    let issuedToken: string
    let issuedAccessToken: string
    // 另一個分頁改登入其他帳號時，換發取得的是那個帳號的 Token
    let isAccountChanged = false
    try {
      const tokens = await authApi.refresh(refreshToken)
      issuedToken = tokens.refreshToken
      issuedAccessToken = tokens.accessToken
      if (!isSuperseded()) {
        isAccountChanged = accessToken.value !== null && !isSameAccount(accessToken.value, issuedAccessToken)
        // 帳號已變更時等查到會員資料再一起換，避免 Access Token 與會員資料分屬兩個帳號
        if (!isAccountChanged) accessToken.value = issuedAccessToken
        storeRefreshToken(issuedToken)
        expectedToken = issuedToken
      }
    } catch (error) {
      if (isSuperseded()) return 'stale'
      return isSessionRejected(error) ? rejectSession() : 'unavailable'
    }

    // 作廢時新 Token 不會被任何地方使用，撤銷它
    const discard = (): 'stale' => {
      void revokeRefreshToken(issuedToken)
      return 'stale'
    }
    if (isSuperseded()) return discard()

    let profile: MemberProfile
    try {
      profile = await authApi.getMyProfile(isAccountChanged ? issuedAccessToken : undefined)
    } catch (error) {
      if (isSuperseded()) return discard()
      if (isSessionRejected(error)) return rejectSession()
      // 新的 Token 已經取得：帳號未變更時沿用原本的會員資料；已變更時沒有可沿用的資料
      return isAccountChanged ? 'unavailable' : 'renewed-without-profile'
    }
    if (isSuperseded()) return discard()
    if (isAccountChanged) accessToken.value = issuedAccessToken
    member.value = profile
    // 排在後面的恢復可能在這次換發完成前就逾時並顯示提示
    bootstrapError.value = false
    return 'renewed'
  }

  // 同一瀏覽器的分頁共用會輪替的 Refresh Token，並行換發會讓後到者被拒絕而登出，因此依序進行
  async function renewExclusively(
    epochAtStart: number,
  ): Promise<RefreshOutcome | 'renewed-without-profile' | 'stale' | 'not-acquired'> {
    // 沒有 Token 可換發時不等鎖，否則另一個分頁的換發卡住會讓未登入的頁面停在載入中
    if (!getStoredRefreshToken()) {
      clearSession()
      return 'rejected'
    }

    const outcome = await runExclusively(async () => {
      // 先比對序號：本分頁在等候期間登出或改登入時，保存的 Token 已不屬於這次換發
      if (isSessionSwitched(epochAtStart)) return 'stale'
      const refreshToken = getStoredRefreshToken()
      if (!refreshToken) {
        clearSession()
        return 'rejected'
      }
      return renewSession(refreshToken)
    })
    if (outcome !== LOCK_NOT_ACQUIRED) return outcome

    if (isSessionSwitched(epochAtStart)) return 'stale'
    if (!getStoredRefreshToken()) {
      clearSession()
      return 'rejected'
    }
    return 'not-acquired'
  }

  async function refreshSession(): Promise<RefreshOutcome> {
    const epochAtStart = sessionEpoch
    const outcome = await renewExclusively(epochAtStart)
    if (outcome === 'stale') {
      // 仍保存著 Token（可能是別的帳號的）：不重試原請求，也不讓頁面當成登入失效
      if (getStoredRefreshToken() !== null) return 'unavailable'
      // 另一個分頁登出；本分頁自己登出或登入時，狀態由該流程處理
      if (!isSessionSwitched(epochAtStart)) clearSession()
      return 'rejected'
    }
    if (outcome === 'not-acquired') return 'unavailable'
    return outcome === 'renewed-without-profile' ? 'renewed' : outcome
  }

  /**
   * App 啟動時呼叫一次，決定畫面初始的登入狀態。區分「預期錯誤」（refresh token 確定失效）
   * 與「非預期錯誤」（網路問題，還不確定登入狀態）——見設計文件決策 5。不拋出例外、不導頁。
   */
  async function bootstrapAsync(): Promise<void> {
    bootstrapError.value = false
    const epochAtStart = sessionEpoch
    const outcome = await renewExclusively(epochAtStart)
    if (outcome === 'not-acquired') {
      // 不清除登入狀態：排在前面的換發可能仍在進行，Access Token 是它剛寫入的
      if (!isAuthenticated.value) bootstrapError.value = true
    } else if (outcome === 'unavailable' || outcome === 'renewed-without-profile') {
      // 非預期錯誤（網路中斷、逾時、5xx）：保留 refresh token，可能只是這次請求失敗。
      // 本分頁已由另一次換發取得登入狀態時，這次失敗不使它失效
      if (!isAuthenticated.value) {
        clearSession()
        bootstrapError.value = true
      }
    } else if (outcome === 'stale' && !isSessionSwitched(epochAtStart)) {
      // 另一個分頁換了 Token 就提示重試；另一個分頁登出則視為未登入
      if (getStoredRefreshToken() !== null) bootstrapError.value = true
      else clearSession()
    }
  }

  /** 供切換操作情境的呼叫端使用：切換端點需要呼叫者目前持有的 Refresh Token 明文（見設計文件決策 1）。 */
  function getCurrentRefreshToken(): string | null {
    return getStoredRefreshToken()
  }

  /**
   * 切換操作情境成功後套用新 Access Token。刻意不比照 login/refresh 呼叫 storeRefreshToken——
   * 切換端點回應 MUST NOT 包含新的 Refresh Token，呼叫端沿用原本持有的那一組（ORG-SWITCH-007）。
   * 回應可能晚於登出或改登入其他帳號，因此只套用同一帳號的 Token，並回傳是否套用。
   */
  function applySwitchedAccessToken(newAccessToken: string): boolean {
    if (!accessToken.value || !isSameAccount(accessToken.value, newAccessToken)) return false
    accessToken.value = newAccessToken
    return true
  }

  return {
    accessToken,
    member,
    bootstrapError,
    isAuthenticated,
    isAdmin,
    organizerId,
    login,
    logout,
    refreshSession,
    bootstrapAsync,
    getCurrentRefreshToken,
    applySwitchedAccessToken,
  }
})
