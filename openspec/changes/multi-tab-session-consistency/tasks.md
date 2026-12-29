每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試與該檔既有測試全數通過。還原驗證（1.2～4.2）用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行，還原該項的正式程式碼後，新測試須因目標行為不符而失敗。先建立可編譯但沒有目標行為的空實作，避免 RED 變成載入錯誤。

## 1. 依序換發

- [x] 1.1 新增 `utils/crossTabLock.ts` 與測試用的假 LockManager
  - 測試 `utils/crossTabLock.test.ts`：兩次呼叫不重疊且依序執行；前者拋出例外後，後者仍可執行；等候滿 30 秒回報未取得鎖、callback 不執行，之後鎖釋放也不補執行；取得鎖後執行超過 30 秒不被中斷；取得鎖前 `locks.request` 失敗回報未取得鎖；callback 的例外原樣拋出；不支援時直接執行。
  - 假 LockManager 供 1.2 共用，每個測試後還原 `navigator.locks`。
  - 預期 RED（空實作直接執行 callback）：兩次呼叫重疊、等候 30 秒後 callback 仍被執行。「不支援時直接執行」與例外原樣拋出兩項在空實作就會通過，記為回歸保護。
  - 紀錄（RED／GREEN／重構）：
  - RED（空實作直接執行 callback，改正式程式碼前）：`bash scripts/worktree-test.sh web run test -- src/utils/crossTabLock.test.ts`
  ```text
  FAIL src/utils/crossTabLock.test.ts > runExclusively > [BW-TAB-001] 兩次呼叫不重疊且依序執行
  AssertionError: expected [ 'first:start', 'second:start' ] to deeply equal [ 'first:start' ]
  FAIL src/utils/crossTabLock.test.ts > runExclusively > [BW-TAB-003] 等待滿 30 秒回報沒取得，之後鎖釋放也不再執行
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/utils/crossTabLock.test.ts > runExclusively > [BW-TAB-003] 取得鎖之前請求失敗時回報沒取得
  AssertionError: expected 'ran' to be Symbol(lock-not-acquired) // Object.is equality
  Test Files 1 failed (1)
  Tests 3 failed | 4 passed (7)
  ```
  - 空實作即通過（回歸保護）：前者拋出例外後後者仍可執行、取得鎖後執行超過 30 秒不被中斷、callback 的例外原樣拋出、不支援時直接執行。
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/utils/crossTabLock.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 7 passed (7)
  ```
  - 重構：N/A

- [x] 1.2 `refreshSession` 與 `bootstrapAsync` 在鎖內執行（BW-TAB-001～006、014、015）
  - 測試：`stores/auth.test.ts` 以兩個 pinia 模擬兩個分頁共用 `localStorage` 與假 LockManager；涉及原請求結果的部分在 `api/httpClient.test.ts` 以真實 store 加假 `fetch` 驗證。
    - BW-TAB-001：假後端只接受目前有效的 Refresh Token，並記錄同時進行的換發數。斷言最大值為 1、第二次使用第一次取得的 Token、兩邊都維持登入。另一個案例讓第一個分頁的會員資料查詢暫不回應，斷言此時第二個分頁沒有送出換發，回應後兩邊的 `refreshSession` 都回 `renewed`。`httpClient` 的狀態是模組單例，兩個分頁的原請求結果由 5.1 驗證。
    - BW-TAB-002：等候期間保存的 Token 被移除；斷言換發次數為 0、登入狀態已清除、原請求為 `401`。
    - BW-TAB-003：請求與 App 啟動各一個案例，用假計時器推進 30 秒；斷言 Token 仍保存；請求案例另斷言錯誤訊息、`isAuthenticated` 仍為 `true`、Access Token 與會員資料不變；啟動案例另斷言 `bootstrapError` 為 `true`；兩者在鎖釋放後仍沒有換發。另測等候期間 Token 被移除後逾時：清除登入狀態、不顯示無法確認。
    - BW-TAB-004：登出、登出後改登入各一個案例；斷言操作在鎖釋放前就完成、鎖釋放後沒有換發、最終登入狀態與原請求的錯誤。
    - BW-TAB-005：移除 `navigator.locks`，斷言換發並重試成功（既有行為的回歸保護，預期一開始就通過）。
    - BW-TAB-006：恢復與換發重疊，兩種先後各一個案例；斷言原請求成功、`isAuthenticated` 為 `true` 且 `bootstrapError` 為 `false`。
    - BW-TAB-014：換發的會員資料查詢暫不回應時呼叫恢復，推進 30 秒後才回應；斷言 `isAuthenticated` 為 `true`、Access Token 為換發取得的值、`bootstrapError` 為 `false`、恢復沒有送出換發。原請求重試成功在 `api/httpClient.test.ts` 斷言，該檔改為讓換發請求（上限 90 秒）暫不回應，因為會員資料查詢 30 秒就會逾時。
    - BW-TAB-015：換發完成後才開始恢復，恢復分別在換發請求與會員資料查詢失敗，逾時、網路中斷、`500` 各一個案例；斷言 `isAuthenticated` 為 `true`、會員資料不變、保存的是最新的 Token、`bootstrapError` 為 `false`。
  - 預期 RED：001 同時換發數為 2；002、004 換發次數為 1；003 沒有等候就換發；006 其中一方以作廢結束；014 恢復沒有等候就換發；015 登入狀態被清除。另以 `verify-test-evidence.sh mutate` 分兩次證明 014、015 能驗到清除規則：各把未取得鎖、取得鎖後失敗的分支改回一律 `clearSession()`，對應測試須失敗。
  - 實作：依 `design.md` 決策 1。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - RED（改 `stores/auth.ts` 前）：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 兩個分頁同時換發時依序進行，後者使用前者取得的 Token
  AssertionError: expected 2 to be 1 // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 第一個分頁的會員資料查詢結束前，第二個分頁不送出換發
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-002] 等候期間保存的 Token 被移除：不換發並清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 請求的換發等候滿 30 秒：維持登入且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] App 啟動的恢復等候滿 30 秒：顯示無法確認登入狀態且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 等候期間 Token 被移除後逾時：清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間本分頁登出：登出立即完成，輪到時不換發
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間登出後改登入：登入立即完成，輪到時不換發
  AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 恢復等候期間改登入後逾時：維持新帳號且不顯示提示
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（恢復先）：依序完成並維持登入
  AssertionError: expected 'unavailable' to be 'renewed' // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（換發先）：依序完成並維持登入
  AssertionError: expected true to be false // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-014] 恢復等候逾時、換發之後成功：成為已登入且不顯示提示
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（逾時）：維持登入
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（網路中斷）：維持登入
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（500）：維持登入
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（逾時）：維持登入
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（網路中斷）：維持登入
  FAIL src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（500）：維持登入
  AssertionError: expected false to be true // Object.is equality
  Test Files 1 failed (1)
  Tests 18 failed | 57 passed (75)
  ```
  - RED：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-002] 等候期間 Token 被移除：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-003] 等候滿 30 秒：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間本分頁登出：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間改登入：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 恢復尚未完成時請求收到 401：原請求重試成功
  AssertionError: expected true to be false // Object.is equality
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 請求的換發尚未完成時按重試：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
  FAIL src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-014] 恢復等候逾時、換發之後成功：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
  Test Files 1 failed (1)
  Tests 7 failed | 47 passed (54)
  ```
  - 一開始就通過（回歸保護）：BW-TAB-005、`[BW-TAB-003] 恢復等候期間 Token 被移除後逾時`（不在上列失敗清單內）。
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 75 passed (75)
  ```
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 54 passed (54)
  ```
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/utils/crossTabLock.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 7 passed (7)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/stores/auth.ts`（以下為全部失敗測試，2.1、3.1、4.1 由同一次執行取得，各項另摘錄自己的失敗測試）
  ```text
  $ git stash push -u -- web/src/stores/auth.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts src/api/httpClient.test.ts
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-002] 等候期間 Token 被移除：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-003] 等候滿 30 秒：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間本分頁登出：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間改登入：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 恢復尚未完成時請求收到 401：原請求重試成功
  AssertionError: expected true to be false // Object.is equality
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 請求的換發尚未完成時按重試：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-014] 恢復等候逾時、換發之後成功：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-011] 換發為另一個帳號但會員資料查詢暫時失敗：原請求不重試
  AssertionError: expected ApiError: 登入的帳號已變更，請確認目前帳號後重新操作。 { …(2) } to match object { status: 503, …(1) }
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（500）時，保留另一個分頁寫入的 Refresh Token
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（逾時）時，保留另一個分頁寫入的 Refresh Token
  AssertionError: expected null to be 'refresh-other' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 查詢期間的換發已寫入 Access Token 後登入才失敗，不清除換發取得的登入狀態
  AssertionError: expected null to be 'access-2' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006] 與目前帳號相同時套用並回傳 true
  AssertionError: expected undefined to be true // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006／008] 目前已改為其他帳號時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-007] 已登出時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be null
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 兩個分頁同時換發時依序進行，後者使用前者取得的 Token
  AssertionError: expected 2 to be 1 // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 第一個分頁的會員資料查詢結束前，第二個分頁不送出換發
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-002] 等候期間保存的 Token 被移除：不換發並清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 請求的換發等候滿 30 秒：維持登入且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] App 啟動的恢復等候滿 30 秒：顯示無法確認登入狀態且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 等候期間 Token 被移除後逾時：清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間本分頁登出：登出立即完成，輪到時不換發
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間登出後改登入：登入立即完成，輪到時不換發
  AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 恢復等候期間改登入後逾時：維持新帳號且不顯示提示
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（恢復先）：依序完成並維持登入
  AssertionError: expected 'unavailable' to be 'renewed' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（換發先）：依序完成並維持登入
  AssertionError: expected true to be false // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-014] 恢復等候逾時、換發之後成功：成為已登入且不顯示提示
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（500）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（500）：維持登入
  AssertionError: expected false to be true // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-010] 會員資料查詢完成前仍是原帳號，完成後一起換成新帳號
  AssertionError: expected 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' to be 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（逾時）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（網路中斷）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（500）時維持原帳號，之後可重新換發
  AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
   Test Files  2 failed (2)
        Tests  36 failed | 112 passed (148)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (ca98aa013db4d4fdac37994622bea909849a54e3)
  ```
  - 兩次 mutate（一次一個改動，命令 `bash scripts/verify-test-evidence.sh mutate --file web/src/stores/auth.ts --from <原字串> --to <新字串> -- bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`；第一行為實際改動，還原由腳本以備份完成，之後的全套測試通過）。BW-TAB-014，退出碼 0：
  ```text
  mutation: if (!isAuthenticated.value) bootstrapError.value = true -> clearSession(); bootstrapError.value = true
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-014] 恢復等候逾時、換發之後成功：成為已登入且不顯示提示
  AssertionError: expected false to be true // Object.is equality
   Test Files  1 failed (1)
        Tests  1 failed | 88 passed (89)
  結果：測試如預期失敗
  ```
  - BW-TAB-015，退出碼 0：
  ```text
  mutation: if (!isAuthenticated.value) { -> if (true) {
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（500）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（500）：維持登入
  AssertionError: expected false to be true // Object.is equality
   Test Files  1 failed (1)
        Tests  6 failed | 83 passed (89)
  結果：測試如預期失敗
  ```

## 2. 帳號變更

- [x] 2.1 換發後的帳號與會員資料一起更換（BW-TAB-010、011、BW-RENEW-003）
  - 測試 `stores/auth.test.ts`，使用帶 `sub` 的假 JWT：
    - BW-TAB-010：會員資料查詢未回應時，斷言 Access Token 與會員仍屬於 A、`isAuthenticated` 全程為 `true`，查詢帶的是 B 的 Token；完成後兩者都屬於 B。
    - BW-TAB-011：逾時、網路中斷、`500` 各一個案例；斷言回報 `unavailable`、仍為 A、保存 B 的新 Token；再次換發成功後改為 B。另測查詢回應 `401`、`404` 時清除登入狀態。
    - BW-RENEW-003 改用同一 `sub` 的 Token，確認維持原行為（回歸保護）。
  - 另在 `api/httpClient.test.ts` 斷言指定 Access Token 的請求帶該 Token，其他請求不受影響。
  - 預期 RED：查詢期間 Access Token 已是 B；查詢失敗時回報 `renewed` 且會員仍為 A。
  - 實作：依 `design.md` 決策 2。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - RED（改 2.1 正式程式碼前）：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  FAIL src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-010] 會員資料查詢完成前仍是原帳號，完成後一起換成新帳號
  AssertionError: expected 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' to be 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoxfQ…' // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（逾時）時維持原帳號，之後可重新換發
  FAIL src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（網路中斷）時維持原帳號，之後可重新換發
  FAIL src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（500）時維持原帳號，之後可重新換發
  AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
  Test Files 1 failed (1)
  Tests 4 failed | 77 passed (81)
  ```
  - RED：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  FAIL src/api/httpClient.test.ts > httpClient request > [BW-TAB-010] 指定 Access Token 的請求帶該 Token，其他請求仍用目前的 Token
  AssertionError: expected [ 'Bearer current-token', …(1) ] to deeply equal [ 'Bearer specified-token', …(1) ]
  Test Files 1 failed (1)
  Tests 1 failed | 54 passed (55)
  ```
  - 一開始就通過（回歸保護）：BW-TAB-011 的 401／404 兩項、改用同一 `sub` Token 的 BW-RENEW-003。
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 81 passed (81)
  ```
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 55 passed (55)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/stores/auth.ts`，本項的失敗測試（摘要行為整次執行）
  ```text
  $ git stash push -u -- web/src/stores/auth.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts src/api/httpClient.test.ts
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-011] 換發為另一個帳號但會員資料查詢暫時失敗：原請求不重試
  AssertionError: expected ApiError: 登入的帳號已變更，請確認目前帳號後重新操作。 { …(2) } to match object { status: 503, …(1) }
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-010] 會員資料查詢完成前仍是原帳號，完成後一起換成新帳號
  AssertionError: expected 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' to be 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（逾時）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（網路中斷）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（500）時維持原帳號，之後可重新換發
  AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
   Test Files  2 failed (2)
        Tests  36 failed | 112 passed (148)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (ca98aa013db4d4fdac37994622bea909849a54e3)
  ```

- [x] 2.2 帳號不同時不重試原請求（BW-TAB-007～009、011、013）
  - 測試：
    - 新增 `utils/jwt.test.ts`：同帳號、不同帳號、兩方都不是 JWT（相同）、只有一方不是 JWT（不同）。
    - `api/httpClient.test.ts`，真實 store 加假 `fetch`：007 斷言原請求只送出一次、錯誤的 `status`、`title`、`detail`，且 `isUnknownResult` 為 `false`，並斷言本分頁的會員已改為 B；008 斷言原請求只送出一次、沒有換發、錯誤的 `status`、`title`、`detail` 與 007 相同，且 B 的登入狀態不變；009 斷言重試成功；011 斷言原請求只送出一次且為 `SessionRenewalUnavailable`；013 先登出、再寫入 B 的 Token，斷言沒有換發、錯誤為 `401`、本分頁未登入、保存的 Token 不變。007 另以 `requestBlob` 測一次。
    - `EventDetailPage` 的測試：下單回傳此錯誤時顯示該訊息、不顯示未收到下單結果、不導向登入頁（回歸保護）。
  - 預期 RED：007 原請求送出兩次；008、013 呼叫了換發。
  - 實作：依 `design.md` 決策 3。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - RED（`isSameAccount` 空實作固定回傳 `true`）：`bash scripts/worktree-test.sh web run test -- src/utils/jwt.test.ts`
  ```text
  FAIL src/utils/jwt.test.ts > isSameAccount > [BW-TAB-008] sub 不同是不同帳號
  AssertionError: expected true to be false // Object.is equality
  FAIL src/utils/jwt.test.ts > isSameAccount > [BW-TAB-008] 只有一邊解得出 sub 時視為不同帳號
  AssertionError: expected true to be false // Object.is equality
  Test Files 1 failed (1)
  Tests 2 failed | 2 passed (4)
  ```
  - GREEN（`isSameAccount`，2.1 需要它，因此先完成）：`bash scripts/worktree-test.sh web run test -- src/utils/jwt.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 4 passed (4)
  ```
  - RED（改 `httpClient.ts` 的帳號比對前）：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  FAIL src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-007] 另一個分頁已改登入其他帳號（authorizedRequest）：原請求不重試
  FAIL src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-007] 另一個分頁已改登入其他帳號（requestBlob）：原請求不重試
  AssertionError: expected null to match object { status: 503, …(2) }
  FAIL src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-008] 本分頁改登入後，較早的請求才收到 401：不換發也不重試
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
  FAIL src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-013] 本分頁登出後，較早的請求才收到 401：以 401 結束且不換發
  AssertionError: expected { ok: true } to match object { status: 401 }
  Test Files 1 failed (1)
  Tests 4 failed | 57 passed (61)
  ```
  - 實際失敗訊息與預期寫法不同：007、008、013 都停在第一個斷言（原請求重試成功或沒有錯誤），未走到「送出次數／是否換發」的斷言。
  - 一開始就通過：BW-TAB-009、BW-TAB-011（011 的行為已在 2.1 完成）。
  - `EventDetailPage` 回歸保護：第一次執行因測試寫錯 mock 函式名稱而以 `TypeError` 失敗（不算 RED）；修正後在改 `httpClient.ts` 前即通過：`Tests 1 passed | 513 skipped (514)`（加 `-t BW-TAB`）。
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 61 passed (61)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/api/httpClient.ts`
  ```text
  $ git stash push -u -- web/src/api/httpClient.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/api/httpClient.test.ts
   FAIL  src/api/httpClient.test.ts > httpClient request > [BW-TAB-010] 指定 Access Token 的請求帶該 Token，其他請求仍用目前的 Token
  AssertionError: expected [ 'Bearer current-token', …(1) ] to deeply equal [ 'Bearer specified-token', …(1) ]
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-007] 另一個分頁已改登入其他帳號（authorizedRequest）：原請求不重試
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-007] 另一個分頁已改登入其他帳號（requestBlob）：原請求不重試
  AssertionError: expected null to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-008] 本分頁改登入後，較早的請求才收到 401：不換發也不重試
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-011] 換發為另一個帳號但會員資料查詢暫時失敗：原請求不重試
  AssertionError: expected { ok: true } to match object { status: 503, …(1) }
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-013] 本分頁登出後，較早的請求才收到 401：以 401 結束且不換發
  AssertionError: expected { ok: true } to match object { status: 401 }
   Test Files  1 failed (1)
        Tests  6 failed | 55 passed (61)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (b37a70e940b7f3e820f8b8f5a08e9cae6457906f)
  ```

## 3. 登入未完成

- [x] 3.1 會員資料查詢失敗時不刪除保存的 Refresh Token（BW-TAB-012）
  - 測試 `stores/auth.test.ts`：查詢期間由另一個分頁寫入 Token，查詢以 `500` 與逾時失敗各一個案例；斷言該 Token 不變、本分頁未登入、錯誤原樣拋出，且以新的 pinia 執行恢復後登入另一個分頁的帳號。另測查詢期間同帳號的換發已寫入 Access Token 後登入才失敗：換發完成後 `isAuthenticated` 為 `true`，保存的 Token 為換發取得的值。既有 BW-AUTH-UNKNOWN-003、004 的測試須維持通過（沒有另一個分頁寫入時，不保存任何 Token）。
  - 預期 RED：保存的 Token 為 `null`；重疊換發的案例 Access Token 為 `null`。
  - 實作：依 `design.md` 決策 5。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - RED（改 `login()` 前）：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  FAIL src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（500）時，保留另一個分頁寫入的 Refresh Token
  FAIL src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（逾時）時，保留另一個分頁寫入的 Refresh Token
  AssertionError: expected null to be 'refresh-other' // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > [BW-TAB-012] 查詢期間的換發已寫入 Access Token 後登入才失敗，不清除換發取得的登入狀態
  AssertionError: expected null to be 'access-2' // Object.is equality
  Test Files 1 failed (1)
  Tests 3 failed | 81 passed (84)
  ```
  - GREEN（含 BW-AUTH-UNKNOWN-003、004）：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 84 passed (84)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/stores/auth.ts`，本項的失敗測試（摘要行為整次執行）
  ```text
  $ git stash push -u -- web/src/stores/auth.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts src/api/httpClient.test.ts
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（500）時，保留另一個分頁寫入的 Refresh Token
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（逾時）時，保留另一個分頁寫入的 Refresh Token
  AssertionError: expected null to be 'refresh-other' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 查詢期間的換發已寫入 Access Token 後登入才失敗，不清除換發取得的登入狀態
  AssertionError: expected null to be 'access-2' // Object.is equality
   Test Files  2 failed (2)
        Tests  36 failed | 112 passed (148)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (ca98aa013db4d4fdac37994622bea909849a54e3)
  ```

## 4. 切換主辦方

- [x] 4.1 `applySwitchedAccessToken` 只套用同一帳號的 Token，並回傳是否套用（AWU-LIST-006～008 的 Token 部分）
  - 測試 `stores/auth.test.ts`：同帳號時套用並回傳 `true`；已改為其他帳號、已登出時回傳 `false` 且 Access Token 不變。
  - 預期 RED：其他帳號與已登出時 Access Token 仍被改寫。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - 第一次執行（回傳型別仍為 `void`）3 項都停在回傳值斷言（`expected undefined to be true／false`）。改為固定回傳 `true`、照舊覆寫的空實作，並把 Token 斷言移到回傳值之前後重跑，作為下列 RED。同帳號一項在空實作即通過（回歸保護）。
  - RED：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  FAIL src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006／008] 目前已改為其他帳號時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' // Object.is equality
  FAIL src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-007] 已登出時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be null
  Test Files 1 failed (1)
  Tests 2 failed | 85 passed (87)
  ```
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
  Test Files 1 passed (1)
  Tests 87 passed (87)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/stores/auth.ts`，本項的失敗測試（摘要行為整次執行）
  ```text
  $ git stash push -u -- web/src/stores/auth.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts src/api/httpClient.test.ts
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006] 與目前帳號相同時套用並回傳 true
  AssertionError: expected undefined to be true // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006／008] 目前已改為其他帳號時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-007] 已登出時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be null
   Test Files  2 failed (2)
        Tests  36 failed | 112 passed (148)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (ca98aa013db4d4fdac37994622bea909849a54e3)
  ```

- [x] 4.2 頁面處理未套用的切換（AWU-LIST-006～008）
  - 測試：`MyOrganizersPage.test.ts` 在未套用時斷言提示文字、沒有導向 `/admin`；`OrganizerApplyPage.test.ts` 在未套用時斷言沒有切換未套用的提示，並依既有流程完成（回歸保護）。既有測試的 mock 改為回傳 `true`。
  - 預期 RED：`MyOrganizersPage` 仍導向 `/admin`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
  - RED（改 `MyOrganizersPage.vue` 前）：`bash scripts/worktree-test.sh web run test -- src/pages/organizers`
  ```text
  FAIL src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 我的主辦方清單 > [AWU-LIST-006／007] 切換結果未套用時顯示提示且不導向後台
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
  Test Files 1 failed | 1 passed (2)
  Tests 1 failed | 22 passed (23)
  ```
  - `OrganizerApplyPage` 的 AWU-LIST-008 一開始就通過（回歸保護）。
  - GREEN：`bash scripts/worktree-test.sh web run test -- src/pages/organizers`
  ```text
  Test Files 2 passed (2)
  Tests 23 passed (23)
  ```
  - 重構：N/A
  - 還原驗證（主 session，退出碼 0）：restore `web/src/pages/organizers/MyOrganizersPage.vue`
  ```text
  $ git stash push -u -- web/src/pages/organizers/MyOrganizersPage.vue
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/pages/organizers/MyOrganizersPage.test.ts
   FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 我的主辦方清單 > [AWU-LIST-006／007] 切換結果未套用時顯示提示且不導向後台
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   Test Files  1 failed (1)
        Tests  1 failed | 12 passed (13)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (ad79ca44458d6f6469beb71679c2076f702c7c78)
  ```

## 5. 瀏覽器驗證與文件

- [x] 5.1 新增 `browser-tests/multiTabSession.spec.ts`，以真正的 Web Locks 驗證 BW-TAB-001
  - 同一 context 開兩個頁面，假 API 只接受目前有效的 Refresh Token、使用過的回 `401`，並延遲換發與會員資料查詢的回應使兩個頁面重疊。斷言兩個頁面的原請求都重試成功並維持登入，且第二次換發在第一個頁面的會員資料查詢結束後才送出。
  - 撰寫注意：Refresh Token 只能寫入一次，不可用 `addInitScript` 重複寫入（第二個頁面載入時會蓋回舊值）；假 API 與未模擬請求的防護要掛在 context，涵蓋兩個頁面。
  - TDD 為 N/A（行為已在 1.2 完成）。改以反向驗證證明能失敗：以 `addInitScript` 在兩個頁面以 `Object.defineProperty` 將 `navigator.locks` 覆寫為 `undefined`（屬性在 prototype 上，`delete` 無效），先斷言兩個頁面讀到的都是 `undefined`，同一測試須因換發結果不符而失敗，貼出失敗訊息後還原該測試檔的暫時改動。
  - 依 `CLAUDE.md` 流程第 7 步，於 commit 後在主目錄執行反向驗證與 `npm --prefix web run test:browser`，後者全數通過。
  - 紀錄（反向驗證／通過）：
  - 在主目錄 detach 到 `d58fac7` 執行。正常執行 `npm --prefix web run test:browser -- multiTabSession`：
    ```
      ok 1 [chromium] › browser-tests\multiTabSession.spec.ts:89:1 › [BW-TAB-001] 兩個分頁同時換發時依序進行，兩邊的原請求都成功並維持登入 (6.9s)
      1 passed (15.4s)
    ```
  - 反向驗證：暫時加入下列兩行（第二行的斷言通過，確認兩個頁面都沒有 `navigator.locks`），同一測試失敗：有分頁沒有顯示訂單頁。之後以 `git checkout --` 還原該測試檔，工作樹無變更。
    ```
    +  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
    +  for (const page of [first, second]) expect(await page.evaluate(() => typeof navigator.locks)).toBe('undefined')

      x  1 [chromium] › browser-tests\multiTabSession.spec.ts:89:1 › [BW-TAB-001] 兩個分頁同時換發時依序進行，兩邊的原請求都成功並維持登入 (10.9s)
        Error: expect(locator).toBeVisible() failed
        Locator: getByText('目前沒有訂單')
        Expected: visible
        Timeout: 5000ms
        Error: element(s) not found
        > 113 |     await expect(page.getByText('目前沒有訂單')).toBeVisible()
      1 failed
    ```
  - 全部瀏覽器測試 `npm --prefix web run test:browser`：`46 passed (16.6s)`。
  - 真實 Chrome（claude-in-chrome，`https://localhost:15173`，兩個分頁）：登入需要驗證碼，因此在頁面內攔截 `fetch`，以假帳號 A、B 操作，請求沒有送到後端；未涵蓋真正的後端。
    - 分頁 1 為 A、分頁 2 改登入 B，分頁 1 按「切換」：切換請求只以 A 送出一次、沒有以 B 重試；會員名稱改為 B，顯示「登入的帳號已變更，請確認目前帳號後重新操作。」，留在 `/organizers`。
    - 切換的回應晚於換帳號：顯示「登入狀態已變更，這次切換沒有套用。」，留在 `/organizers`，沒有主辦方身分。
    - 兩個分頁同時換發：分頁 2 持有鎖 3 秒時分頁 1 等候，之後兩邊都換發成功並維持登入。
    - 正常切換：導向 `/admin/venues`，顯示「A 的主辦方」。

- [x] 5.2 更新 `docs/api-conventions.md` 與來源待辦
  - 前端認證列補上依序換發、帳號比對與 `SessionAccountChanged`；結果不明一節的例外與 503 說明補上同一 `title`。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md`：勾選已完成的四項與「同一分頁恢復登入與換發重疊」，補記 `design.md` Non-Goals 的三項既有行為；維持 CRLF。
  - TDD 為 N/A（純文件）。驗證：`bash scripts/check-doc-paths.sh` 通過，`git diff --stat` 只有預期的行。
  - 紀錄：
  - TDD N/A（純文件）。`bash scripts/check-doc-paths.sh`：
  ```text
  OK: 所有 docs 路徑引用都存在
  ```
  - `git diff --stat docs`（來源待辦勾選五項：依序換發、帳號不同不重試、切換主辦方、恢復與換發重疊、登入失敗不刪除 Token，另補三項既有行為）：
  ```text
  docs/api-conventions.md                        |  6 +++---
  docs/todo/2026-12-24-buyer-ux-followup-todo.md | 13 ++++++++-----
   2 files changed, 11 insertions(+), 8 deletions(-)
  ```

## 6. 最終檢查

- [x] 6.1 hardener 最終檢查：程式碼全部完成後套用一次，重點為取消與逾時、例外邊界、並發、日誌遮蔽；缺少的分支先補 RED 再修改
  - 紀錄（2026-12-29，未發現缺漏，沒有因此修改程式碼）：
  - 輸入驗證：外部輸入為伺服器核發的 Token 與 `localStorage` 的值；`sub` 解不出時只有兩邊都解不出才視為同一帳號。權限仍由後端判斷，前端比對只決定是否重試與是否套用。沒有 DB 查詢，N+1 與悲觀鎖不適用。
  - 取消與逾時：等鎖上限 30 秒，逾時後 callback 不補執行；鎖內的換發與會員資料查詢沿用 `httpClient` 的逾時，不會無限占用鎖。
  - 例外邊界：取得鎖前的失敗回報未取得鎖，取得後的例外原樣拋出；瀏覽器在 callback 結束、拋出例外或分頁關閉時釋放鎖。
  - 並發：取得鎖後先比對 `sessionEpoch` 再重讀保存的 Token；登入與登出不等鎖，由既有的作廢判斷處理。
  - 日誌遮蔽：沒有新增 log，錯誤訊息不含 Token 或帳號。
  - 審查後補強：沒有保存 Refresh Token 時不等鎖，直接依「沒有 Refresh Token」處理；否則另一個分頁的換發卡住時，未登入的頁面會停在載入中最多 30 秒。另補 BW-TAB-004 逾時時的序號比對測試（原行為正確，為回歸保護，以 mutate 證明能失敗）。
  - RED（改正式程式碼前）：`bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts`
  ```text
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-002] 一開始就沒有保存 Token：不等候其他分頁的換發
  AssertionError: expected "vi.fn()" to be called at least once
   Test Files  1 failed (1)
        Tests  1 failed | 88 passed (89)
  ```
  - GREEN（同一命令）；重構 N/A：
  ```text
   Test Files  1 passed (1)
        Tests  89 passed (89)
  ```
  - 還原驗證（退出碼 0）：
  ```text
  $ git stash push -u -- web/src/stores/auth.ts
  Saved working directory and index state WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ git stash list
  stash@{0}: WIP on feature/multi-tab-session-consistency: 8b28615 multi-tab-session-consistency 的 design 與 tasks 補上登入失敗與換發重疊的處理說明
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts src/api/httpClient.test.ts
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-002] 等候期間 Token 被移除：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-003] 等候滿 30 秒：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間本分頁登出：原請求以 401 結束
  AssertionError: expected { ok: true } to match object { status: 401 }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-004] 等候期間改登入：原請求以暫時無法確認登入狀態結束
  AssertionError: expected { ok: true } to match object { status: 503, …(2) }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 恢復尚未完成時請求收到 401：原請求重試成功
  AssertionError: expected true to be false // Object.is equality
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-006] 請求的換發尚未完成時按重試：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
   FAIL  src/api/httpClient.test.ts > 跨分頁換發的原請求結果（BW-TAB） > [BW-TAB-014] 恢復等候逾時、換發之後成功：原請求重試成功
  AssertionError: expected ApiError: 暫時無法確認登入狀態，請稍後再試一次。 { …(2) } to deeply equal { ok: true }
   FAIL  src/api/httpClient.test.ts > 帳號已變更時的原請求（BW-TAB-007～009、011、013） > [BW-TAB-011] 換發為另一個帳號但會員資料查詢暫時失敗：原請求不重試
  AssertionError: expected ApiError: 登入的帳號已變更，請確認目前帳號後重新操作。 { …(2) } to match object { status: 503, …(1) }
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（500）時，保留另一個分頁寫入的 Refresh Token
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 會員資料查詢失敗（逾時）時，保留另一個分頁寫入的 Refresh Token
  AssertionError: expected null to be 'refresh-other' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > [BW-TAB-012] 查詢期間的換發已寫入 Access Token 後登入才失敗，不清除換發取得的登入狀態
  AssertionError: expected null to be 'access-2' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006] 與目前帳號相同時套用並回傳 true
  AssertionError: expected undefined to be true // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-006／008] 目前已改為其他帳號時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 套用切換主辦方取得的 Access Token（AWU-LIST-006～008） > [AWU-LIST-007] 已登出時不套用並回傳 false
  AssertionError: expected 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoyfQ…' to be null
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 兩個分頁同時換發時依序進行，後者使用前者取得的 Token
  AssertionError: expected 2 to be 1 // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-001] 第一個分頁的會員資料查詢結束前，第二個分頁不送出換發
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-002] 等候期間保存的 Token 被移除：不換發並清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 請求的換發等候滿 30 秒：維持登入且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] App 啟動的恢復等候滿 30 秒：顯示無法確認登入狀態且之後不補送
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-003] 等候期間 Token 被移除後逾時：清除登入狀態
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間本分頁登出：登出立即完成，輪到時不換發
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 等候期間登出後改登入：登入立即完成，輪到時不換發
  AssertionError: expected 'rejected' to be 'unavailable' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 恢復等候期間改登入後逾時：維持新帳號且不顯示提示
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 恢復等候期間登出、另一個分頁登入後逾時：維持登出且不顯示提示
  AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（恢復先）：依序完成並維持登入
  AssertionError: expected 'unavailable' to be 'renewed' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-006] 同一分頁的恢復與換發重疊（換發先）：依序完成並維持登入
  AssertionError: expected true to be false // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-014] 恢復等候逾時、換發之後成功：成為已登入且不顯示提示
  AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在換發請求失敗（500）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（逾時）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（網路中斷）：維持登入
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-015] 換發成功後的恢復在會員資料查詢失敗（500）：維持登入
  AssertionError: expected false to be true // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-010] 會員資料查詢完成前仍是原帳號，完成後一起換成新帳號
  AssertionError: expected 'header.eyJzdWIiOiJtMiIsIm5vbmNlIjoxfQ…' to be 'header.eyJzdWIiOiJtMSIsIm5vbmNlIjoxfQ…' // Object.is equality
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（逾時）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（網路中斷）時維持原帳號，之後可重新換發
   FAIL  src/stores/auth.test.ts > auth store > 換發為另一個帳號（BW-TAB-010、011） > [BW-TAB-011] 會員資料查詢暫時失敗（500）時維持原帳號，之後可重新換發
  AssertionError: expected 'renewed' to be 'unavailable' // Object.is equality
   Test Files  2 failed (2)
        Tests  37 failed | 113 passed (150)
  結果：測試如預期失敗
  $ git stash pop
  Dropped refs/stash@{0} (9d54666e2416fadec60da35bf0912f7536332659)
  ```
  - mutate（移除逾時後的序號比對，退出碼 0）：
  ```text
  mutation: if (outcome !== LOCK_NOT_ACQUIRED) return outcome -> if (outcome !== LOCK_NOT_ACQUIRED) return outcome; epochAtStart = sessionEpoch
  $ bash scripts/worktree-test.sh web run test -- src/stores/auth.test.ts
   FAIL  src/stores/auth.test.ts > auth store > 多個分頁依序換發（BW-TAB-001～006、014、015） > [BW-TAB-004] 恢復等候期間登出、另一個分頁登入後逾時：維持登出且不顯示提示
  AssertionError: expected true to be false // Object.is equality
   Test Files  1 failed (1)
        Tests  1 failed | 88 passed (89)
  結果：測試如預期失敗
  ```

- [x] 6.2 全套前端測試與靜態檢查
  - `web run test`、`web run lint`、`web run build` 全數通過；`dotnet test tests/ProjectC.Architecture.Tests`（以 `worktree-test.sh api` 執行）、`openspec validate multi-tab-session-consistency`、`bash scripts/check-doc-paths.sh` 通過。貼出各命令的摘要行。
  - 紀錄（以 `bash scripts/worktree-test.sh` 執行，退出碼皆為 0）：
  ```text
  $ web run test
   Test Files  75 passed (75)
        Tests  1978 passed (1978)
  $ web run lint
  > eslint .
  $ web run build
  ✓ built in 2.24s
  $ api test tests/ProjectC.Architecture.Tests
  Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 836 ms - ProjectC.Architecture.Tests.dll (net10.0)
  $ openspec validate multi-tab-session-consistency
  Change 'multi-tab-session-consistency' is valid
  $ bash scripts/check-doc-paths.sh
  OK: 所有 docs 路徑引用都存在
  ```

- [x] 6.3 確認 AC 與測試對應：BW-TAB-001～015、BW-RENEW-003、AWU-LIST-006～008 的編號都出現在測試名稱中，以搜尋結果為證
  - 紀錄（各編號所在的測試檔）：
  ```text
  BW-TAB-001: auth.test.ts crossTabLock.test.ts multiTabSession.spec.ts
  BW-TAB-002: httpClient.test.ts auth.test.ts
  BW-TAB-003: httpClient.test.ts auth.test.ts crossTabLock.test.ts
  BW-TAB-004: httpClient.test.ts auth.test.ts
  BW-TAB-005: httpClient.test.ts crossTabLock.test.ts
  BW-TAB-006: httpClient.test.ts auth.test.ts
  BW-TAB-007: httpClient.test.ts EventDetailPage.test.ts
  BW-TAB-008: httpClient.test.ts jwt.test.ts
  BW-TAB-009: httpClient.test.ts
  BW-TAB-010: httpClient.test.ts auth.test.ts
  BW-TAB-011: httpClient.test.ts auth.test.ts
  BW-TAB-012: auth.test.ts
  BW-TAB-013: httpClient.test.ts
  BW-TAB-014: httpClient.test.ts auth.test.ts crossTabLock.test.ts
  BW-TAB-015: auth.test.ts
  BW-RENEW-003: auth.test.ts
  AWU-LIST-006: MyOrganizersPage.test.ts auth.test.ts
  AWU-LIST-007: MyOrganizersPage.test.ts（編號寫為 006／007）auth.test.ts
  AWU-LIST-008: OrganizerApplyPage.test.ts auth.test.ts（編號寫為 006／008）
  ```

## 審查紀錄

- 第 1 輪 `strict-reviewer`：FAIL，1 項文件 blocking（待辦漏勾「切換主辦方」、5.2 紀錄不實），已修正。
- 第 1 輪對抗式審查：PASS；未登入分頁也要等鎖等 warning 已補強（見 6.1）。
- 第 2 輪 `strict-reviewer`：PASS；`Test Files 75 passed (75)`、`Tests 1978 passed (1978)`。
- 第 2 輪對抗式審查：PASS；4 項 warning，未改程式。前 3 項為讀碼推演，未重現：
  - 本分頁登入 B、另一個分頁登入 C、本分頁按「重試」三者重疊時，已登入仍可能顯示「無法確認登入狀態」，按重試即恢復。
  - 恢復等鎖逾時後，卡住的換發才被拒絕時，提示會留到重試或登入為止。
  - 登入途中觸發換發，且兩次會員資料查詢都失敗時，可能留下新帳號的 Token 與舊的會員資料。
  - 瀏覽器測試的反向驗證依賴約 1 秒的時間差，須於 5.1 實際移除鎖驗證。
- 審查對象為 commit `8b28615` 加上未提交的實作；之後只補審查紀錄與 5.1 的執行結果。

## Workflow follow-up

- `strict-reviewer` 與對抗式審查、真實瀏覽器驗證（兩個分頁換帳號與切換主辦方）、歸檔與合併本機 master。
