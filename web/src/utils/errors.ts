import { ApiError } from '../api/httpClient'

export function toErrorMessage(error: unknown, fallback = '發生錯誤，請稍後再試'): string {
  if (error instanceof ApiError) {
    return error.message
  }
  return fallback
}

// 網路中斷、逾時（fetch 拋出非 ApiError）或閘道 502／504 時，後端可能已建立成功
export function isUnknownResult(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 502 || error.status === 504
}
