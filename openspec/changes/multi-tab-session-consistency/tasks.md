每項依序：先寫測試並取得 RED、最小實作、GREEN；證據貼原文。在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試與該檔既有測試全數通過。還原驗證（1.2～4.2）用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行，還原該項的正式程式碼後，新測試須因目標行為不符而失敗。先建立可編譯但沒有目標行為的空實作，避免 RED 變成載入錯誤。

## 1. 依序換發

- [ ] 1.1 新增 `utils/crossTabLock.ts` 與測試用的假 LockManager
  - 測試 `utils/crossTabLock.test.ts`：兩次呼叫不重疊且依序執行；前者拋出例外後，後者仍可執行；等候滿 30 秒回報未取得鎖、callback 不執行，之後鎖釋放也不補執行；取得鎖後執行超過 30 秒不被中斷；取得鎖前 `locks.request` 失敗回報未取得鎖；callback 的例外原樣拋出；不支援時直接執行。
  - 假 LockManager 供 1.2 共用，每個測試後還原 `navigator.locks`。
  - 預期 RED（空實作直接執行 callback）：兩次呼叫重疊、等候 30 秒後 callback 仍被執行。「不支援時直接執行」與例外原樣拋出兩項在空實作就會通過，記為回歸保護。
  - 紀錄（RED／GREEN／重構）：

- [ ] 1.2 `refreshSession` 與 `bootstrapAsync` 在鎖內執行（BW-TAB-001～006、014、015）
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

## 2. 帳號變更

- [ ] 2.1 換發後的帳號與會員資料一起更換（BW-TAB-010、011、BW-RENEW-003）
  - 測試 `stores/auth.test.ts`，使用帶 `sub` 的假 JWT：
    - BW-TAB-010：會員資料查詢未回應時，斷言 Access Token 與會員仍屬於 A、`isAuthenticated` 全程為 `true`，查詢帶的是 B 的 Token；完成後兩者都屬於 B。
    - BW-TAB-011：逾時、網路中斷、`500` 各一個案例；斷言回報 `unavailable`、仍為 A、保存 B 的新 Token；再次換發成功後改為 B。另測查詢回應 `401`、`404` 時清除登入狀態。
    - BW-RENEW-003 改用同一 `sub` 的 Token，確認維持原行為（回歸保護）。
  - 另在 `api/httpClient.test.ts` 斷言指定 Access Token 的請求帶該 Token，其他請求不受影響。
  - 預期 RED：查詢期間 Access Token 已是 B；查詢失敗時回報 `renewed` 且會員仍為 A。
  - 實作：依 `design.md` 決策 2。
  - 紀錄（RED／GREEN／重構／還原驗證）：

- [ ] 2.2 帳號不同時不重試原請求（BW-TAB-007～009、011、013）
  - 測試：
    - 新增 `utils/jwt.test.ts`：同帳號、不同帳號、兩方都不是 JWT（相同）、只有一方不是 JWT（不同）。
    - `api/httpClient.test.ts`，真實 store 加假 `fetch`：007 斷言原請求只送出一次、錯誤的 `status`、`title`、`detail`，且 `isUnknownResult` 為 `false`，並斷言本分頁的會員已改為 B；008 斷言原請求只送出一次、沒有換發、錯誤的 `status`、`title`、`detail` 與 007 相同，且 B 的登入狀態不變；009 斷言重試成功；011 斷言原請求只送出一次且為 `SessionRenewalUnavailable`；013 先登出、再寫入 B 的 Token，斷言沒有換發、錯誤為 `401`、本分頁未登入、保存的 Token 不變。007 另以 `requestBlob` 測一次。
    - `EventDetailPage` 的測試：下單回傳此錯誤時顯示該訊息、不顯示未收到下單結果、不導向登入頁（回歸保護）。
  - 預期 RED：007 原請求送出兩次；008、013 呼叫了換發。
  - 實作：依 `design.md` 決策 3。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 3. 登入未完成

- [ ] 3.1 會員資料查詢失敗時不刪除保存的 Refresh Token（BW-TAB-012）
  - 測試 `stores/auth.test.ts`：查詢期間由另一個分頁寫入 Token，查詢以 `500` 與逾時失敗各一個案例；斷言該 Token 不變、本分頁未登入、錯誤原樣拋出，且以新的 pinia 執行恢復後登入另一個分頁的帳號。另測查詢期間同帳號的換發已寫入 Access Token 後登入才失敗：換發完成後 `isAuthenticated` 為 `true`，保存的 Token 為換發取得的值。既有 BW-AUTH-UNKNOWN-003、004 的測試須維持通過（沒有另一個分頁寫入時，不保存任何 Token）。
  - 預期 RED：保存的 Token 為 `null`；重疊換發的案例 Access Token 為 `null`。
  - 實作：依 `design.md` 決策 5。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 4. 切換主辦方

- [ ] 4.1 `applySwitchedAccessToken` 只套用同一帳號的 Token，並回傳是否套用（AWU-LIST-006～008 的 Token 部分）
  - 測試 `stores/auth.test.ts`：同帳號時套用並回傳 `true`；已改為其他帳號、已登出時回傳 `false` 且 Access Token 不變。
  - 預期 RED：其他帳號與已登出時 Access Token 仍被改寫。
  - 紀錄（RED／GREEN／重構／還原驗證）：

- [ ] 4.2 頁面處理未套用的切換（AWU-LIST-006～008）
  - 測試：`MyOrganizersPage.test.ts` 在未套用時斷言提示文字、沒有導向 `/admin`；`OrganizerApplyPage.test.ts` 在未套用時斷言沒有切換未套用的提示，並依既有流程完成（回歸保護）。既有測試的 mock 改為回傳 `true`。
  - 預期 RED：`MyOrganizersPage` 仍導向 `/admin`。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 5. 瀏覽器驗證與文件

- [ ] 5.1 新增 `browser-tests/multiTabSession.spec.ts`，以真正的 Web Locks 驗證 BW-TAB-001
  - 同一 context 開兩個頁面，假 API 只接受目前有效的 Refresh Token、使用過的回 `401`，並延遲換發與會員資料查詢的回應使兩個頁面重疊。斷言兩個頁面的原請求都重試成功並維持登入，且第二次換發在第一個頁面的會員資料查詢結束後才送出。
  - 撰寫注意：Refresh Token 只能寫入一次，不可用 `addInitScript` 重複寫入（第二個頁面載入時會蓋回舊值）；假 API 與未模擬請求的防護要掛在 context，涵蓋兩個頁面。
  - TDD 為 N/A（行為已在 1.2 完成）。改以反向驗證證明能失敗：以 `addInitScript` 在兩個頁面以 `Object.defineProperty` 將 `navigator.locks` 覆寫為 `undefined`（屬性在 prototype 上，`delete` 無效），先斷言兩個頁面讀到的都是 `undefined`，同一測試須因換發結果不符而失敗，貼出失敗訊息後還原該測試檔的暫時改動。
  - 依 `CLAUDE.md` 流程第 7 步，於 commit 後在主目錄執行反向驗證與 `npm --prefix web run test:browser`，後者全數通過。
  - 紀錄（反向驗證／通過）：

- [ ] 5.2 更新 `docs/api-conventions.md` 與來源待辦
  - 前端認證列補上依序換發、帳號比對與 `SessionAccountChanged`；結果不明一節的例外與 503 說明補上同一 `title`。
  - `docs/todo/2026-12-24-buyer-ux-followup-todo.md`：勾選已完成的四項與「同一分頁恢復登入與換發重疊」，補記 `design.md` Non-Goals 的三項既有行為；維持 CRLF。
  - TDD 為 N/A（純文件）。驗證：`bash scripts/check-doc-paths.sh` 通過，`git diff --stat` 只有預期的行。
  - 紀錄：

## 6. 最終檢查

- [ ] 6.1 hardener 最終檢查：程式碼全部完成後套用一次，重點為取消與逾時、例外邊界、並發、日誌遮蔽；缺少的分支先補 RED 再修改
  - 紀錄：

- [ ] 6.2 全套前端測試與靜態檢查
  - `web run test`、`web run lint`、`web run build` 全數通過；`dotnet test tests/ProjectC.Architecture.Tests`（以 `worktree-test.sh api` 執行）、`openspec validate multi-tab-session-consistency`、`bash scripts/check-doc-paths.sh` 通過。貼出各命令的摘要行。
  - 紀錄：

- [ ] 6.3 確認 AC 與測試對應：BW-TAB-001～015、BW-RENEW-003、AWU-LIST-006～008 的編號都出現在測試名稱中，以搜尋結果為證
  - 紀錄：

## Workflow follow-up

- `strict-reviewer` 與對抗式審查、真實瀏覽器驗證（兩個分頁換帳號與切換主辦方）、歸檔與合併本機 master。
