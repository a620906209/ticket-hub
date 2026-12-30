import { appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, relative, resolve } from 'node:path'

/**
 * 只供「輸出不含機密」的一次性驗證使用，預設關閉。
 * 驗證腳本設定 REAL_BACKEND_SECRETS_FILE 時，把本次產生與取得的值寫入該檔供比對。
 */
export function recordSecret(value: string): void {
  const file = process.env.REAL_BACKEND_SECRETS_FILE
  if (!file) return
  const pathFromTemporaryDirectory = relative(resolve(tmpdir()), resolve(file))
  // 寫到系統暫存目錄以外，可能落在版控或產物目錄內
  if (pathFromTemporaryDirectory.startsWith('..') || isAbsolute(pathFromTemporaryDirectory)) {
    throw new Error('REAL_BACKEND_SECRETS_FILE 必須位於系統暫存目錄內')
  }
  appendFileSync(file, `${value}\n`, { mode: 0o600 })
}
