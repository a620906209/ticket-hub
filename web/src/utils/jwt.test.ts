import { describe, expect, it } from 'vitest'
import { isSameAccount } from './jwt'

function fakeJwt(sub: string, nonce = 1) {
  return `header.${btoa(JSON.stringify({ sub, nonce }))}.signature`
}

describe('isSameAccount', () => {
  it('[BW-TAB-008] sub 相同的兩個 Token 是同一帳號', () => {
    expect(isSameAccount(fakeJwt('m1', 1), fakeJwt('m1', 2))).toBe(true)
  })

  it('[BW-TAB-008] sub 不同是不同帳號', () => {
    expect(isSameAccount(fakeJwt('m1'), fakeJwt('m2'))).toBe(false)
  })

  it('[BW-TAB-008] 兩邊都解不出 sub 時視為同一帳號', () => {
    expect(isSameAccount('opaque-1', 'opaque-2')).toBe(true)
  })

  it('[BW-TAB-008] 只有一邊解得出 sub 時視為不同帳號', () => {
    expect(isSameAccount(fakeJwt('m1'), 'opaque')).toBe(false)
    expect(isSameAccount('opaque', fakeJwt('m1'))).toBe(false)
  })
})
