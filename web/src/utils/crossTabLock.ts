export const LOCK_NOT_ACQUIRED = Symbol('lock-not-acquired')

// 所有同源分頁共用同一把鎖，名稱改變時舊版分頁與新版分頁會彼此擋不住
const LOCK_NAME = 'ticketing.session-renewal'
const WAIT_TIMEOUT_MS = 30_000

/**
 * 讓同源的分頁一次只有一個在執行 callback。等待滿時限或瀏覽器拒絕給鎖時回傳 LOCK_NOT_ACQUIRED，callback 不會執行；
 * 瀏覽器不支援 Web Locks 時直接執行。時限只限制等待，不限制 callback 的執行時間。
 */
export async function runExclusively<T>(callback: () => Promise<T>): Promise<T | typeof LOCK_NOT_ACQUIRED> {
  // 不支援的瀏覽器可能有這個屬性但值是 undefined，因此比對值而不是用 in
  const locks = navigator.locks
  if (!locks) return callback()

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), WAIT_TIMEOUT_MS)
  let isAcquired = false
  try {
    return await locks.request(LOCK_NAME, { signal: controller.signal }, async () => {
      isAcquired = true
      clearTimeout(timer)
      return await callback()
    })
  } catch (error) {
    // 取得鎖之後的例外來自 callback，原樣拋出；之前的失敗由呼叫端以「沒取得」處理
    if (isAcquired) throw error
    return LOCK_NOT_ACQUIRED
  } finally {
    clearTimeout(timer)
  }
}
