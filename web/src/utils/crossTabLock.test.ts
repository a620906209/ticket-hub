import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCK_NOT_ACQUIRED, runExclusively } from './crossTabLock'
import { installFakeLockManager, uninstallFakeLockManager } from './fakeLockManager'

function deferred<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('runExclusively', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    installFakeLockManager()
  })

  afterEach(() => {
    uninstallFakeLockManager()
    vi.useRealTimers()
  })

  // 持有鎖直到測試放行
  async function holdLock() {
    const release = deferred()
    const holder = runExclusively(() => release.promise)
    await vi.advanceTimersByTimeAsync(0)
    return { release, holder }
  }

  it('[BW-TAB-001] 兩次呼叫不重疊且依序執行', async () => {
    const events: string[] = []
    const releaseFirst = deferred()

    const first = runExclusively(async () => {
      events.push('first:start')
      await releaseFirst.promise
      events.push('first:end')
      return 1
    })
    const second = runExclusively(async () => {
      events.push('second:start')
      return 2
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(events).toEqual(['first:start'])

    releaseFirst.resolve()

    await expect(first).resolves.toBe(1)
    await expect(second).resolves.toBe(2)
    expect(events).toEqual(['first:start', 'first:end', 'second:start'])
  })

  it('[BW-TAB-001] 第一個工作拋出例外後，第二個仍會執行', async () => {
    const first = runExclusively(() => Promise.reject(new Error('boom')))
    const firstRejection = expect(first).rejects.toThrow('boom')
    const second = runExclusively(async () => 'second')
    await vi.advanceTimersByTimeAsync(0)

    await firstRejection
    await expect(second).resolves.toBe('second')
  })

  it('[BW-TAB-003] 等待滿 30 秒回報沒取得，之後鎖釋放也不再執行', async () => {
    const { release, holder } = await holdLock()
    const callback = vi.fn(async () => 'ran')
    const settled = vi.fn()
    const waiting = runExclusively(callback).then(settled)

    await vi.advanceTimersByTimeAsync(29_999)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)

    expect(settled).toHaveBeenCalledWith(LOCK_NOT_ACQUIRED)
    release.resolve()
    await holder
    await waiting
    await vi.advanceTimersByTimeAsync(0)
    expect(callback).not.toHaveBeenCalled()
  })

  it('[BW-TAB-014] 取得鎖之後的工作超過 30 秒不會被中斷', async () => {
    const finish = deferred<string>()
    const running = runExclusively(() => finish.promise)

    await vi.advanceTimersByTimeAsync(90_000)
    finish.resolve('done')

    await expect(running).resolves.toBe('done')
  })

  it('[BW-TAB-003] 取得鎖之前請求失敗時回報沒取得', async () => {
    Object.defineProperty(navigator, 'locks', {
      value: { request: () => Promise.reject(new DOMException('denied', 'SecurityError')) },
      configurable: true,
    })
    const callback = vi.fn(async () => 'ran')

    await expect(runExclusively(callback)).resolves.toBe(LOCK_NOT_ACQUIRED)
    expect(callback).not.toHaveBeenCalled()
  })

  it('[BW-TAB-001] 工作本身的例外原樣拋出，不當成沒取得', async () => {
    const error = new Error('boom')

    await expect(runExclusively(() => Promise.reject(error))).rejects.toBe(error)
  })

  it('[BW-TAB-005] 瀏覽器不支援時直接執行', async () => {
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
    const callback = vi.fn(async () => 'ran')

    await expect(runExclusively(callback)).resolves.toBe('ran')
  })
})
