// jsdom 沒有 navigator.locks；這裡只實作測試需要的部分：互斥、排隊、等待中可取消、回呼結束後釋放。
interface Waiter {
  grant: () => void
}

function createFakeLockManager() {
  const queues = new Map<string, Waiter[]>()
  const heldNames = new Set<string>()

  function grantNext(name: string): void {
    if (heldNames.has(name)) return
    const next = queues.get(name)?.shift()
    if (!next) return
    heldNames.add(name)
    next.grant()
  }

  function request<T>(name: string, options: { signal?: AbortSignal }, callback: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const queue = queues.get(name) ?? []
      queues.set(name, queue)
      const abort = () => {
        const index = queue.indexOf(waiter)
        if (index === -1) return
        queue.splice(index, 1)
        reject(new DOMException('The request was aborted.', 'AbortError'))
      }
      const waiter: Waiter = {
        grant: () => {
          options.signal?.removeEventListener('abort', abort)
          // 真實的 API 不會在 request() 呼叫當下同步執行回呼
          void Promise.resolve()
            .then(callback)
            .then(resolve, reject)
            .finally(() => {
              heldNames.delete(name)
              grantNext(name)
            })
        },
      }
      queue.push(waiter)
      options.signal?.addEventListener('abort', abort)
      grantNext(name)
    })
  }

  return { request }
}

export function installFakeLockManager(): ReturnType<typeof createFakeLockManager> {
  const locks = createFakeLockManager()
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true })
  return locks
}

export function uninstallFakeLockManager(): void {
  Reflect.deleteProperty(navigator, 'locks')
}
