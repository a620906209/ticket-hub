import { readSiteUrls } from './siteUrls.ts'

const MAXIMUM_SKEW_MILLISECONDS = 2_000

/**
 * 容器時鐘（WSL2）可能與主機有偏差；容器慢超過 2 秒時，到期查詢會得到「已入場」且不再查。
 * 以回應的 Date 標頭量測，超過就以時序問題失敗，避免被誤認為產品錯誤。
 */
export async function assertServerClockInSync(): Promise<void> {
  const sentAt = Date.now()
  const response = await fetch(`${readSiteUrls().webUrl}/api/events`)
  const receivedAt = Date.now()
  const serverDate = Date.parse(response.headers.get('date') ?? '')
  if (Number.isNaN(serverDate)) throw new Error('回應沒有可解析的 Date 標頭，無法量測時鐘偏差')

  // Date 只精確到秒，取該秒的中點估計
  const skew = serverDate + 500 - (sentAt + receivedAt) / 2
  if (Math.abs(skew) > MAXIMUM_SKEW_MILLISECONDS) {
    throw new Error(`時序問題：伺服器時鐘與主機相差約 ${Math.round(skew / 1000)} 秒（上限 2 秒）`)
  }
}
