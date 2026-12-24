import { describe, expect, it } from 'vitest'
import { ApiError, RequestTimeoutError } from '../api/httpClient'
import { isUnknownResult, toErrorMessage, toWriteErrorMessage } from './errors'

const unknownResults = [
  { name: '逾時', error: new RequestTimeoutError() },
  { name: '網路中斷', error: new TypeError('Failed to fetch') },
  { name: '502', error: new ApiError(502, { detail: 'Bad Gateway' }) },
  { name: '504', error: new ApiError(504, null) },
]
const failures = [400, 409, 500, 503].map((status) => ({
  status,
  error: new ApiError(status, { detail: `錯誤 ${status}` }),
}))

describe('toErrorMessage', () => {
  it('[WRT-MESSAGE-001] 逾時時在失敗說明後加上原因', () => {
    expect(toErrorMessage(new RequestTimeoutError(), '載入座位清單失敗')).toBe('載入座位清單失敗（等候伺服器回應逾時）')
  })

  it('[WRT-MESSAGE-002] 網路中斷與後端錯誤的訊息不變', () => {
    expect(toErrorMessage(new TypeError('Failed to fetch'), '載入座位清單失敗')).toBe('載入座位清單失敗')
    expect(toErrorMessage(new ApiError(503, { detail: '服務暫時無法使用' }), '載入座位清單失敗')).toBe('服務暫時無法使用')
  })
})

describe('寫入結果', () => {
  it.each(unknownResults)('[WRT-UNKNOWN-001] $name視為結果不明，顯示專屬訊息', ({ error }) => {
    expect(isUnknownResult(error)).toBe(true)
    expect(toWriteErrorMessage(error, '建立失敗', '未收到建立結果')).toBe('未收到建立結果')
  })

  it.each(failures)('[WRT-UNKNOWN-002] $status 仍為失敗，顯示後端訊息', ({ status, error }) => {
    expect(isUnknownResult(error)).toBe(false)
    expect(toWriteErrorMessage(error, '建立失敗', '未收到建立結果')).toBe(`錯誤 ${status}`)
  })
})
