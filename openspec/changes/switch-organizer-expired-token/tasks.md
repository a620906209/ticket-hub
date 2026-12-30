# Tasks

在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。還原驗證用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行。

## 1. 每次送出時取得 Refresh Token

- [ ] 1.1 以頁面、auth store、`httpClient.ts` 的整合測試重現並修正（AWU-LIST-009、010、011，design 決策 1、2）
  - 測試：新增 `web/src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts`，不 mock auth store 與 API 模組，只以假的 `fetch` 模擬後端，切換端點只接受目前有效的 Access Token 與 Refresh Token。
    - `[AWU-LIST-009]`：登入後 Access Token 過期，按一次「切換」。斷言依序為：導向 `/admin`；切換端點共收到 2 次請求，第 2 次帶換發後的 Refresh Token；換發 1 次；沒有錯誤訊息；auth store 的 Access Token 為切換取得的值。
    - `[AWU-LIST-010]`：清單載入後移除保存的 Refresh Token，再按「切換」。斷言顯示「暫時無法確認登入狀態，請稍後再試一次。」、切換端點收到 0 次請求、換發 0 次、沒有導頁、按鈕恢復可按。
    - `[AWU-LIST-011]`：切換請求回 401、換發成功後，在重試送出前移除保存的 Refresh Token（以注入的換發處理包住 store 的 `refreshSession`，在它回傳後移除；auth store 建立時會自行注入一次，因此要在建立 store 之後才包裝）。斷言顯示同一訊息、切換端點只收到 1 次請求、沒有導頁。
  - 預期 RED（正式程式碼修改前，三項都應失敗）：009 沒有導向 `/admin`；010 沒有顯示訊息；011 切換端點收到 2 次請求，且訊息不同。
  - 實作：`httpClient.ts` 新增 `getBody` 並抽出共用的 `SessionRenewalUnavailable` 錯誤；`organizers.ts` 改收 `getRefreshToken`；兩個頁面傳入 `authStore.getCurrentRefreshToken` 並移除提前返回。
  - 紀錄（RED／GREEN／重構／還原驗證）：

- [ ] 1.2 申請後自動切換沒有保存 Token 時的行為（AWU-LIST-012）
  - 測試：在 `OrganizerApplyPage.test.ts` 之外新增 `OrganizerApplyPage.sessionRenewal.test.ts`，同 1.1 的做法：申請成功後保存的 Refresh Token 已消失，斷言切換端點收到 0 次請求、顯示「申請已送出，待平台審核」、導向清單頁、沒有錯誤訊息。
  - TDD：RED 標 N/A，修改前已是此結果，本測試防止移除提前返回後改變行為。另以 `bash scripts/verify-test-evidence.sh mutate` 移除 `switchOrganizerContext` 對 `null` 的檢查，確認測試會失敗。
  - 紀錄（GREEN／mutate）：

- [ ] 1.3 更新既有測試
  - `MyOrganizersPage.test.ts`（AWU-LIST-002）、`OrganizerApplyPage.test.ts`（AWU-APPLY-002）原本斷言傳入 Token 字串，改為斷言傳入的函式回傳目前保存的 Token；其餘斷言不變。
  - `httpClient.test.ts` 新增：有 `getBody` 時每次送出各呼叫一次、內容以 JSON 序列化並帶 `Content-Type`；`getBody` 丟出錯誤時不呼叫 `fetch`、不換發，錯誤原樣丟出。
    丟出的錯誤用 503，不用 401，因為 401 本來就會觸發換發。
  - 其餘既有 Scenario 的行為不變，由既有測試驗證，須維持通過：
    - AWU-LIST-001、003、004、005：`MyOrganizersPage.test.ts`
    - AWU-LIST-002 的導覽列名稱：`web/src/layouts/AdminLayout.test.ts`
    - AWU-LIST-006、007：`MyOrganizersPage.test.ts`、`web/src/stores/auth.test.ts`
    - AWU-LIST-008：`OrganizerApplyPage.test.ts`、`web/src/stores/auth.test.ts`
    - AWU-APPLY-001、003、004：`OrganizerApplyPage.test.ts`
  - TDD：屬 1.1 介面調整的對應更新，`getBody` 測試在 1.1 實作前先寫，與 1.1 一起執行。預期 RED：前一項為 `fetch` 收到的內容為 `undefined`；丟出錯誤那一項為 `fetch` 仍被呼叫，且沒有丟出該錯誤。
  - 紀錄（RED／GREEN）：

## 2. 文件與收尾

- [ ] 2.1 更新 `docs/api-conventions.md`（design「跨模組慣例對照」的兩項；`SessionRenewalUnavailable` 的說明要涵蓋沒有保存 Token、沒有換發的情況），並勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的對應待辦
  - TDD：N/A，純文件。以 `bash scripts/check-doc-paths.sh` 確認路徑。
  - 紀錄：

- [ ] 2.2 hardener 最終檢查與全套驗證
  - 程式碼全部完成後套用一次 `hardener`；本次只有前端，逐項寫明適用或不適用。
  - 前端全套測試、lint、build、`bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`、`openspec validate switch-organizer-expired-token`。
  - 紀錄：
