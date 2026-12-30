import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// 與 scripts/run-real-backend-tests.sh 相同的專案名與檔案；少帶任何一個都可能動到開發環境
const COMPOSE_ARGUMENTS = [
  'compose',
  '-p',
  'projectc-real-backend',
  '-f',
  fileURLToPath(new URL('../../../deploy/docker-compose.real-backend.yml', import.meta.url)),
]

export function runCompose(commandArguments: string[], standardInput = ''): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile('docker', [...COMPOSE_ARGUMENTS, ...commandArguments], { timeout: 60_000 }, (error, stdout, stderr) => {
      // 不使用 error.message：它包含完整指令列
      if (error) reject(new Error(`docker compose ${commandArguments[0]} 失敗：${stderr.trim()}`))
      else resolve(stdout.trim())
    })
    child.stdin?.end(standardInput)
  })
}

/** 暫停後端期間執行 action；不論成敗都恢復，否則之後的測試與清除都會卡住。 */
export async function withApiPaused<T>(action: () => Promise<T>): Promise<T> {
  await runCompose(['pause', 'api'])
  try {
    return await action()
  } finally {
    await runCompose(['unpause', 'api'])
  }
}
