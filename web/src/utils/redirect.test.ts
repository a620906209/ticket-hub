import { describe, expect, it } from 'vitest'
import { toSafeRedirect } from './redirect'

describe('toSafeRedirect', () => {
  it.each(['/', '/orders', '/events/event-1?from=mail', '/events/event-1?from=mail#seats'])(
    '[BW-AUTH-REDIRECT-004] toSafeRedirect_WhenSiteRelativePath_ReturnsItUnchanged（%s）',
    (value) => {
      expect(toSafeRedirect(value)).toBe(value)
    },
  )

  it.each<[string, unknown]>([
    ['protocol-relative', '//evil.example.com'],
    ['反斜線', '/\\evil.example.com'],
    ['絕對網址', 'https://evil.example.com'],
    ['不以 / 開頭', 'orders'],
    ['夾帶 tab', '/\t/evil.example.com'],
    ['夾帶換行', '/\n/evil.example.com'],
    ['夾帶歸位', '/\r/evil.example.com'],
    ['陣列', ['/orders', '/orders']],
    ['移除 tab 後不是合法網址', '/\t/'],
    ['移除 tab 後主機名稱不合法', '/\t/['],
    ['空字串', ''],
    ['缺少', undefined],
  ])('[BW-AUTH-REDIRECT-004][BW-AUTH-REDIRECT-006] toSafeRedirect_WhenUnsafe_ReturnsNull（%s）', (_kind, value) => {
    expect(toSafeRedirect(value)).toBeNull()
  })
})
