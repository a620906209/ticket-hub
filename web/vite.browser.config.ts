import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import baseConfig from './vite.config.ts'

// CSP 直接取自正式 nginx 設定，另抄一份會在兩邊不一致時讓測試失去意義
const securityHeaders = readFileSync(new URL('../deploy/nginx/security-headers.conf', import.meta.url), 'utf8')
const contentSecurityPolicy = /^add_header Content-Security-Policy "([^"]+)"/m.exec(securityHeaders)?.[1]
if (!contentSecurityPolicy) throw new Error('security-headers.conf 沒有 Content-Security-Policy')

// 瀏覽器測試用的靜態站台。preview 預設沿用 server 的 https 與 /api proxy：前者依本機有沒有憑證而不同，
// 後者會把漏模擬的 API 送到真實後端，所以不沿用 server 設定
export default defineConfig({
  plugins: baseConfig.plugins,
  build: { outDir: 'node_modules/.tmp/browser-test-dist' },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    headers: { 'Content-Security-Policy': contentSecurityPolicy },
  },
})
