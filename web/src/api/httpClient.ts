import { isSameAccount } from '../utils/jwt'

export interface ProblemDetails {
  status?: number
  title?: string
  detail?: string
  errors?: Record<string, string[]>
  [key: string]: unknown
}

export class ApiError extends Error {
  readonly status: number
  readonly problem: ProblemDetails | null

  constructor(status: number, problem: ProblemDetails | null) {
    // 頁面以訊息是否為空判斷有無錯誤，空白的 detail 須視為缺漏
    const hasDetail = typeof problem?.detail === 'string' && problem.detail.trim() !== ''
    super(hasDetail ? problem.detail : `API 請求失敗（狀態碼 ${status}）`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }
}

/** 等候伺服器回應超過上限。寫入操作可能已在後端完成，見 utils/errors.ts 的 isUnknownResult() */
export class RequestTimeoutError extends Error {
  constructor() {
    super('等候伺服器回應逾時')
    this.name = 'RequestTimeoutError'
  }
}

const QUERY_TIMEOUT_MILLISECONDS = 30_000
// 高於 nginx 預設的 60 秒，正式環境由閘道先回 504，這裡只處理連線中斷而收不到回應的情況
const WRITE_TIMEOUT_MILLISECONDS = 90_000

type AccessTokenGetter = () => string | null

// 用注入的方式取得目前的 access token，避免 httpClient 直接 import Pinia auth store
// 造成 stores/auth.ts → api/auth.ts → httpClient.ts → stores/auth.ts 的循環相依。
let getAccessToken: AccessTokenGetter = () => null

export function configureHttpClientAuth(getter: AccessTokenGetter): void {
  getAccessToken = getter
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 每次送出（含換發後的重試）時才產生請求內容，供含會隨換發改變的值使用；與 body 擇一 */
  getBody?: () => unknown
  signal?: AbortSignal
  /** 略過 Authorization Header（登入/註冊等不需要既有 token 的請求） */
  skipAuth?: boolean
  /** 改用指定的 Access Token，不用目前的；換發為另一個帳號時，查到會員資料前不能讓其他請求用到新 Token */
  accessToken?: string
  /** 內部旗標：這個請求是不是「401 換發後的重試」，呼叫端不要自己設定，見 authorizedRequest() */
  _retriedAfterRefresh?: boolean
}

async function parseProblemDetails(response: Response): Promise<ProblemDetails | null> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('json')) {
    return null
  }
  try {
    return (await response.json()) as ProblemDetails
  } catch {
    return null
  }
}

/** 限制單次請求（含讀取回應內容）的時間；換發與重送各自呼叫，因此各自計時 */
async function withTimeout<T>(
  options: RequestOptions,
  send: (options: RequestOptions) => Promise<T>,
): Promise<T> {
  const isQuery = (options.method ?? 'GET') === 'GET'
  const timeoutError = new RequestTimeoutError()
  // 不用 AbortSignal.timeout()：無法在請求完成後清除，也分不出是這裡還是呼叫端的逾時
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(timeoutError),
    isQuery ? QUERY_TIMEOUT_MILLISECONDS : WRITE_TIMEOUT_MILLISECONDS,
  )
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal

  try {
    return await send({ ...options, signal })
  } catch (error) {
    if (signal.aborted && signal.reason !== timeoutError) {
      throw signal.reason
    }
    // 已收到狀態碼、只有內容讀不完時，依狀態碼處理，不視為逾時
    if (signal.aborted && !(error instanceof ApiError)) {
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function fetchResponse(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }

  if (!options.skipAuth) {
    const token = options.accessToken ?? getAccessToken()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }

  const content = options.getBody ? options.getBody() : options.body
  let body: string | undefined
  if (content !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(content)
  }

  const response = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers,
    body,
    signal: options.signal,
  })

  if (!response.ok) {
    throw new ApiError(response.status, await parseProblemDetails(response))
  }

  return response
}

async function readJson<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('json')) {
    return undefined as T
  }
  return (await response.json()) as T
}

export function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return withTimeout(options, async (timedOptions) => readJson<T>(await fetchResponse(path, timedOptions)))
}

function requestBlobOnce(path: string, options: RequestOptions): Promise<Blob> {
  return withTimeout(options, async (timedOptions) => (await fetchResponse(path, timedOptions)).blob())
}

/** `rejected` 代表登入已失效；`unavailable` 代表這次無法確認，登入狀態保留 */
export type RefreshOutcome = 'renewed' | 'rejected' | 'unavailable'

type RefreshHandler = () => Promise<RefreshOutcome>

// 同樣用注入的方式取得「怎麼換發」，避免 httpClient 直接 import Pinia auth store（見上方 configureHttpClientAuth）。
let refreshSession: RefreshHandler = () => Promise.resolve('rejected')

export function configureHttpClientRefresh(handler: RefreshHandler): void {
  refreshSession = handler
}

// single-flight：同一時間只允許一個換發請求在進行中，後到的呼叫共用同一個 Promise（見設計文件決策 5）。
let inFlightRefresh: Promise<RefreshOutcome> | null = null

function refreshOnce(): Promise<RefreshOutcome> {
  if (!inFlightRefresh) {
    inFlightRefresh = refreshSession().finally(() => {
      inFlightRefresh = null
    })
  }
  return inFlightRefresh
}

// 以 503 表示「這次無法確認」：401 會讓頁面以為登入已失效而導向登入頁，503 也不會被當成寫入結果不明
export function createSessionRenewalUnavailableError(): ApiError {
  return new ApiError(503, {
    status: 503,
    title: 'SessionRenewalUnavailable',
    detail: '暫時無法確認登入狀態，請稍後再試一次。',
  })
}

// 重試會以目前的 Token 送出；帳號不同時，原請求會記到另一個帳號名下
function throwIfAccountChanged(sentAccessToken: string | null): void {
  const currentAccessToken = getAccessToken()
  if (!sentAccessToken || !currentAccessToken || isSameAccount(sentAccessToken, currentAccessToken)) return
  throw new ApiError(503, {
    status: 503,
    title: 'SessionAccountChanged',
    detail: '登入的帳號已變更，請確認目前帳號後重新操作。',
  })
}

/**
 * 一般業務 API 呼叫要用這個，不要直接用 request()。收到 401 時嘗試換發一次並重放原請求；
 * 換發本身呼叫的是 refreshSession()（內部用 authApi.refresh，走 request() 不掛這個攔截器，
 * 不會遞迴）。每個請求最多重試一次，重試後仍 401 就直接把錯誤丟出去，不再觸發第二次換發
 * （見設計文件決策 5 的防遞迴與重試邊界）。
 */
async function requestWithRefresh<T>(
  requestFunction: (path: string, options: RequestOptions) => Promise<T>,
  path: string,
  options: RequestOptions,
): Promise<T> {
  const sentAccessToken = getAccessToken()
  try {
    return await requestFunction(path, options)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && !options._retriedAfterRefresh) {
      // 本分頁已沒有登入帳號時不換發，否則剛登出的分頁會以另一個分頁保存的 Token 變成已登入
      if (sentAccessToken && !getAccessToken()) throw error
      throwIfAccountChanged(sentAccessToken)
      const outcome = await refreshOnce()
      if (outcome === 'renewed') {
        if (sentAccessToken && !getAccessToken()) throw error
        throwIfAccountChanged(sentAccessToken)
        return requestWithRefresh(requestFunction, path, { ...options, _retriedAfterRefresh: true })
      }
      if (outcome === 'unavailable') throw createSessionRenewalUnavailableError()
    }
    throw error
  }
}

export function authorizedRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return requestWithRefresh(request<T>, path, options)
}

/**
 * 取得需驗證的二進位 API 回應。與 authorizedRequest() 共用 Authorization 注入、
 * 401 single-flight 換發及最多一次重試邏輯，但成功時不解析 JSON。
 */
export function requestBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  return requestWithRefresh(requestBlobOnce, path, options)
}
