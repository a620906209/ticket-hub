import { afterEach } from 'vitest'
import { enableAutoUnmount } from '@vue/test-utils'

// 沒卸載的元件會繼續倒數、監聽 document 或回應共用的 mock route：輕則干擾同檔後面的案例，
// 重則計時器在測試環境拆除後才觸發，Vitest 以未處理例外讓整批測試失敗。
// 這裡已全域啟用；同一檔重複呼叫 enableAutoUnmount 會直接拋錯，測試檔不需也不能再呼叫。
enableAutoUnmount(afterEach)
