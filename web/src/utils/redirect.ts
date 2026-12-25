// 回傳值可直接交給路由；不安全時回傳 null，呼叫端視為沒有 redirect。
export function toSafeRedirect(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null
  // `//host` 與 `/\host` 會被瀏覽器解讀成其他網站。
  if (value[1] === '/' || value[1] === '\\') return null
  // 瀏覽器解析網址時會移除 tab 與換行，只看開頭字元擋不住 `/<tab>/host`。
  try {
    return new URL(value, window.location.origin).origin === window.location.origin ? value : null
  } catch {
    // `/<tab>/` 之類移除後成為不合法網址，視為沒有 redirect，不可讓版面或登入流程因此丟出例外。
    return null
  }
}

// 登入與註冊之間傳遞 redirect 用的 query；不安全的值不帶。
export function toRedirectQuery(value: unknown): { redirect?: string } {
  const redirect = toSafeRedirect(value)
  return redirect ? { redirect } : {}
}
