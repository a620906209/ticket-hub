export interface SiteUrls {
  webUrl: string
  webDirectUrl: string
}

function readSiteUrl(name: string): string {
  const value = process.env[name]
  // 這些測試會建立帳號與訂單、暫停後端，只能對執行腳本建立的本機環境執行；localhost 可能指到開發中的站台
  if (!value || !URL.canParse(value) || new URL(value).hostname !== '127.0.0.1') {
    throw new Error(`${name} 未設定或主機不是 127.0.0.1。請改用 bash scripts/run-real-backend-tests.sh 執行。`)
  }
  return new URL(value).origin
}

export function readSiteUrls(): SiteUrls {
  return {
    webUrl: readSiteUrl('REAL_BACKEND_WEB_URL'),
    webDirectUrl: readSiteUrl('REAL_BACKEND_WEB_DIRECT_URL'),
  }
}
