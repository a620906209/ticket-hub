import { randomBytes } from 'node:crypto'
import type { AuthTokens, EventSeat, TicketType } from '../../src/types/apiResponses.ts'
import { recordSecret } from './secretLog.ts'
import { readSiteUrls } from './siteUrls.ts'

export interface Credentials {
  email: string
  password: string
}

export interface Account extends Credentials {
  id: string
  accessToken: string
  refreshToken: string
}

export interface ApiRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
  accessToken?: string
  body?: unknown
}

/** 失敗訊息只含方法、路徑、狀態碼與錯誤代碼，不含 Token 與請求本文。 */
export async function callApi<T>(path: string, { method = 'GET', accessToken, body }: ApiRequest = {}): Promise<T> {
  const failurePrefix = `${method} ${path}`
  const headers: Record<string, string> = {}
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${readSiteUrls().webUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new Error(`${failurePrefix} 沒有收到回應`)
  }
  const text = await response.text()
  if (!response.ok) {
    const code = /"title":"([A-Za-z0-9_.]+)"/.exec(text)?.[1] ?? ''
    throw new Error(`${failurePrefix} 回應 ${response.status} ${code}`.trim())
  }
  return (text === '' ? undefined : JSON.parse(text)) as T
}

// 測試環境用 AcceptAny 模式，任何答案都通過，但仍需要一個真的驗證碼 Token
export async function solveCaptcha(): Promise<{ captchaToken: string; captchaAnswer: string }> {
  const { token } = await callApi<{ token: string }>('/api/captcha')
  return { captchaToken: token, captchaAnswer: 'any' }
}

/** 只產生帳密、不建立帳號，供註冊畫面的測試使用。前綴讓密碼符合產品的強度規則。 */
export function generateCredentials(): Credentials {
  const password = `Aa1${randomBytes(16).toString('hex')}`
  recordSecret(password)
  return { email: `member-${randomBytes(8).toString('hex')}@real-backend.example.test`, password }
}

export async function login({ email, password }: Credentials): Promise<AuthTokens> {
  const tokens = await callApi<AuthTokens>('/api/auth/login', {
    method: 'POST',
    body: { email, password, ...(await solveCaptcha()) },
  })
  recordSecret(tokens.accessToken)
  recordSecret(tokens.refreshToken)
  return tokens
}

export async function createAccount(): Promise<Account> {
  const credentials = generateCredentials()
  const { id } = await callApi<{ id: string }>('/api/auth/register', {
    method: 'POST',
    body: { ...credentials, displayName: '實測帳號', ...(await solveCaptcha()) },
  })
  return { ...credentials, id, ...(await login(credentials)) }
}

/** 平台管理員由執行腳本產生帳密、api 啟動時建立。 */
export function readAdminCredentials(): Credentials {
  const email = process.env.REAL_BACKEND_ADMIN_EMAIL
  const password = process.env.REAL_BACKEND_ADMIN_PASSWORD
  if (!email || !password) throw new Error('缺少管理員帳密，請改用 bash scripts/run-real-backend-tests.sh 執行')
  recordSecret(password)
  return { email, password }
}

export interface Organizer {
  id: string
  name: string
  owner: Account
  /** 已切換到本主辦方的 Access Token，呼叫 /api/admin/* 用 */
  accessToken: string
}

export async function createOrganizer(): Promise<Organizer> {
  const owner = await createAccount()
  const name = `實測主辦方-${randomBytes(4).toString('hex')}`
  const { id } = await callApi<{ id: string }>('/api/organizers', {
    method: 'POST',
    accessToken: owner.accessToken,
    body: { name },
  })
  const admin = await login(readAdminCredentials())
  await callApi(`/api/admin/organizers/${id}/approve`, { method: 'PATCH', accessToken: admin.accessToken })
  const { accessToken } = await callApi<{ accessToken: string }>(`/api/organizers/${id}/switch-context`, {
    method: 'POST',
    accessToken: owner.accessToken,
    body: { refreshToken: owner.refreshToken },
  })
  recordSecret(accessToken)
  return { id, name, owner, accessToken }
}

export interface SeededEvent {
  id: string
  title: string
  venueId: string
  seatMapId: string
  ticketType: TicketType
  seats: EventSeat[]
}

export interface EventOptions {
  seatCount?: number
  posterUrl?: string
  salesEndAtUtc?: string
  isQueueModeEnabled?: boolean
  startAtUtc?: string
}

/** 建立場館、座位圖（單一分區 A）、活動與一個指定座位的票種。 */
export async function createEvent(organizer: Organizer, options: EventOptions = {}): Promise<SeededEvent> {
  const { seatCount = 4, posterUrl, salesEndAtUtc, isQueueModeEnabled = false } = options
  const { accessToken } = organizer
  const suffix = randomBytes(4).toString('hex')
  const post = <T>(path: string, body: unknown) => callApi<T>(path, { method: 'POST', accessToken, body })

  const { id: venueId } = await post<{ id: string }>('/api/admin/venues', { name: `實測場館-${suffix}` })
  const { id: seatMapId } = await post<{ id: string }>(`/api/admin/venues/${venueId}/seat-maps`, {
    seats: Array.from({ length: seatCount }, (_, index) => ({ zoneCode: 'A', seatNumber: String(index + 1) })),
  })
  const title = `實測活動-${suffix}`
  const startAtUtc = options.startAtUtc ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  const { id } = await post<{ id: string }>('/api/admin/events', {
    title,
    startAtUtc,
    venueId,
    seatMapId,
    posterUrl,
    salesEndAtUtc,
  })
  await post(`/api/admin/events/${id}/ticket-types`, { zoneCode: 'A', price: 1000, requiresSeat: true })
  if (isQueueModeEnabled) await setQueueMode(organizer, id, true)

  const [ticketType] = await callApi<TicketType[]>(`/api/events/${id}/ticket-types`)
  const seats = await callApi<EventSeat[]>(`/api/events/${id}/seats`)
  return { id, title, venueId, seatMapId, ticketType, seats }
}

export async function setQueueMode(organizer: Organizer, eventId: string, enabled: boolean): Promise<void> {
  await callApi(`/api/admin/events/${eventId}/queue-mode`, {
    method: 'PATCH',
    accessToken: organizer.accessToken,
    body: { enabled },
  })
}

/** 經 API 下單，回傳待付款訂單的 id。 */
export async function placeOrder(buyer: Account, event: SeededEvent, seats: EventSeat[]): Promise<string> {
  const { id } = await callApi<{ id: string }>('/api/orders', {
    method: 'POST',
    accessToken: buyer.accessToken,
    body: {
      selections: seats.map((seat) => ({ eventSeatId: seat.eventSeatId, ticketTypeId: event.ticketType.id, quantity: 1 })),
    },
  })
  return id
}
