import { ApiError, RequestTimeoutError } from '../api/httpClient'

export function toErrorMessage(error: unknown, fallback = '發生錯誤，請稍後再試'): string {
  if (error instanceof ApiError) {
    return error.message
  }
  if (error instanceof RequestTimeoutError) {
    return `${fallback}（等候伺服器回應逾時）`
  }
  return fallback
}

/** 寫入操作用：結果不明時不可顯示為失敗，改顯示說明如何確認的訊息 */
export function toWriteErrorMessage(error: unknown, fallback: string, unknownResultMessage: string): string {
  return isUnknownResult(error) ? unknownResultMessage : toErrorMessage(error, fallback)
}

// 網路中斷、逾時（fetch 拋出非 ApiError）或閘道 502／504 時，後端可能已建立成功
export function isUnknownResult(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 502 || error.status === 504
}
