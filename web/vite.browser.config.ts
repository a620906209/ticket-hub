import { defineConfig } from 'vite'
import baseConfig from './vite.config.ts'

// 瀏覽器測試用的靜態站台。preview 預設沿用 server 的 https 與 /api proxy：前者依本機有沒有憑證而不同，
// 後者會把漏模擬的 API 送到真實後端，所以不沿用 server 設定
export default defineConfig({
  plugins: baseConfig.plugins,
  build: { outDir: 'node_modules/.tmp/browser-test-dist' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
