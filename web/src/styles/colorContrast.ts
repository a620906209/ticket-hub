type Rgb = [number, number, number]

// 缺少 token 或循環引用一律拋錯：若回傳空值，後續比較可能因 NaN 而假通過
export function resolveToken(name: string, scopes: Map<string, string>[], visiting: Set<string> = new Set()): string {
  if (visiting.has(name)) throw new Error(`var() 循環引用：${[...visiting, name].join(' → ')}`)
  const raw = scopes.find((scope) => scope.has(name))?.get(name)
  if (raw === undefined) throw new Error(`找不到 token：${name}`)
  const reference = raw.match(/^var\(\s*(--[\w-]+)\s*\)$/)
  if (!reference) return raw.toLowerCase()
  return resolveToken(reference[1], scopes, new Set([...visiting, name]))
}

export function parseHex(value: string): Rgb {
  const match = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (!match) throw new Error(`不是十六進位色碼：${value}`)
  const digits = match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join('') : match[1]
  return [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16)) as Rgb
}

export function toLinear(channel: number): number {
  const srgb = channel / 255
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}

export function getRelativeLuminance(hex: string): number {
  const [red, green, blue] = parseHex(hex).map(toLinear)
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

export function getContrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [getRelativeLuminance(foreground), getRelativeLuminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}
