import { ApiError } from '../api/httpClient'

// 後端在比對帳密或建立帳號之前就會用掉驗證碼，只有限流與欄位驗證失敗是在用掉之前就拒絕
export function isCaptchaUnused(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 429 || (error.status === 400 && error.problem?.title === 'Validation'))
}
