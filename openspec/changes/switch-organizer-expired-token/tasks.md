# Tasks

在 worktree 內執行，測試命令為 `bash scripts/worktree-test.sh web run test -- <測試檔>`，GREEN 條件為所列測試全數通過。證據依 `.claude/rules/testing.md` 貼原文。還原驗證用 `bash scripts/verify-test-evidence.sh restore`，在正式程式碼尚未 commit 時執行。

## 1. 每次送出時取得 Refresh Token

下列輸出原文只移除 ANSI 顏色碼；測試輸出的節錄省略通過的個別案例與 compose 建置訊息。

- [x] 1.1 以頁面、auth store、`httpClient.ts` 的整合測試重現並修正（AWU-LIST-009、010、011，design 決策 1、2）
  - 測試：新增 `web/src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts`，不 mock auth store 與 API 模組，只以假的 `fetch` 模擬後端，切換端點只接受目前有效的 Access Token 與 Refresh Token。
    - `[AWU-LIST-009]`：登入後 Access Token 過期，按一次「切換」。斷言依序為：導向 `/admin`；切換端點共收到 2 次請求，第 2 次帶換發後的 Refresh Token；換發 1 次；沒有錯誤訊息；auth store 的 Access Token 為切換取得的值。
    - `[AWU-LIST-010]`：清單載入後移除保存的 Refresh Token，再按「切換」。斷言顯示「暫時無法確認登入狀態，請稍後再試一次。」、切換端點收到 0 次請求、換發 0 次、沒有導頁、按鈕恢復可按。
    - `[AWU-LIST-011]`：切換請求回 401、換發成功後，在重試送出前移除保存的 Refresh Token（以注入的換發處理包住 store 的 `refreshSession`，在它回傳後移除；auth store 建立時會自行注入一次，因此要在建立 store 之後才包裝）。斷言顯示同一訊息、切換端點只收到 1 次請求、沒有導頁。
  - 預期 RED（正式程式碼修改前，三項都應失敗）：009 沒有導向 `/admin`；010 沒有顯示訊息；011 切換端點收到 2 次請求，且訊息不同。
  - 實作：`httpClient.ts` 新增 `getBody` 並抽出共用的 `SessionRenewalUnavailable` 錯誤；`organizers.ts` 改收 `getRefreshToken`；兩個頁面傳入 `authStore.getCurrentRefreshToken` 並移除提前返回。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    - RED（正式程式碼修改前）命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts src/api/httpClient.test.ts src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts`。三項皆因目標行為不符而失敗：重試仍帶舊的請求內容，沒有 Token 時頁面直接返回。

    ```text
     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts (3 tests | 3 failed) 325ms
         × [AWU-LIST-009] Access Token 過期後按一次切換即成功 152ms
         × [AWU-LIST-010] 點選切換時沒有保存的 Refresh Token：不送出並提示 57ms
         × [AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示 114ms
    ```

    ```text
     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-009] Access Token 過期後按一次切換即成功
    AssertionError: expected "vi.fn()" to be called once with arguments: [ '/admin' ]

    Number of calls: 0

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:123:22
        121|     await clickSwitch()
        122|
        123|     expect(pushMock).toHaveBeenCalledExactlyOnceWith('/admin')
           |                      ^
        124|     expect(requestsTo(SWITCH_PATH)).toHaveLength(2)
        125|     expect(JSON.parse(requestsTo(SWITCH_PATH)[1][1]?.body as string)).…

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-010] 點選切換時沒有保存的 Refresh Token：不送出並提示
    AssertionError: expected "Mock" to be called once with arguments: [ '暫時無法確認登入狀態，請稍後再試一次。' ]

    Number of calls: 0

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:138:22
        136|     await clickSwitch()
        137|
        138|     expect(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_MESSA…
           |                      ^
        139|     expect(requestsTo(SWITCH_PATH)).toHaveLength(0)
        140|     expect(requestsTo('/api/auth/refresh')).toHaveLength(0)

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示
    AssertionError: expected "Mock" to be called once with arguments: [ '暫時無法確認登入狀態，請稍後再試一次。' ]

    Received:

      1st Mock call:

      [
    -   "暫時無法確認登入狀態，請稍後再試一次。",
    +   "Refresh token 無效或已過期，請重新登入。",
      ]


    Number of calls: 1

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:159:27
        157|     await clickSwitch()
        158|
        159|     expect.soft(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_…
           |                           ^
        160|     expect.soft(requestsTo(SWITCH_PATH)).toHaveLength(1)
        161|     expect(pushMock).not.toHaveBeenCalled()

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示
    AssertionError: expected [ [ …(2) ], [ …(2) ] ] to have a length of 1 but got 2

    - Expected
    + Received

    - 1
    + 2

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:160:42
        158|
        159|     expect.soft(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_…
        160|     expect.soft(requestsTo(SWITCH_PATH)).toHaveLength(1)
           |                                          ^
        161|     expect(pushMock).not.toHaveBeenCalled()
        162|   })
    ```

    ```text
     Test Files  2 failed | 1 passed (3)
          Tests  5 failed | 62 passed (67)
    ```

    - GREEN 命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers src/api/httpClient.test.ts src/stores/auth.test.ts src/layouts/AdminLayout.test.ts`

    ```text
     ✓ src/stores/auth.test.ts (89 tests) 157ms
     ✓ src/api/httpClient.test.ts (63 tests) 543ms
     ✓ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts (1 test) 117ms
     ✓ src/pages/organizers/OrganizerApplyPage.test.ts (10 tests) 212ms
     ✓ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts (3 tests) 384ms
     ✓ src/pages/organizers/MyOrganizersPage.test.ts (13 tests) 400ms
     ✓ src/layouts/AdminLayout.test.ts (28 tests) 3454ms
     Test Files  7 passed (7)
          Tests  207 passed (207)
    ```

    - 重構：N/A。抽出 `createSessionRenewalUnavailableError` 是實作的一部分，上列 GREEN 已涵蓋。
    - 還原驗證（2026-12-31，主 session 執行；四個正式程式碼檔案暫時移開後 7 項失敗，之後 pop 成功。AWU-LIST-002、AWU-APPLY-002 的兩項是斷言改為函式，舊版傳字串所以失敗）：

    ```text
    $ git stash push -u -- web/src/api/httpClient.ts web/src/api/organizers.ts web/src/pages/organizers/MyOrganizersPage.vue web/src/pages/organizers/OrganizerApplyPage.vue
    Saved working directory and index state WIP on feature/switch-organizer-expired-token: 94ec9ba 新增規格：Access Token 過期後第一次切換主辦方即可成功
    $ git stash list
    stash@{0}: WIP on feature/switch-organizer-expired-token: 94ec9ba 新增規格：Access Token 過期後第一次切換主辦方即可成功
    $ bash scripts/worktree-test.sh web run test -- src/pages/organizers src/api/httpClient.test.ts
    （省略通過的個別案例與 compose 建置訊息）
    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 7 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > 有 getBody 時每次送出各呼叫一次，內容以 JSON 序列化並帶 Content-Type
    AssertionError: expected [ { body: undefined, …(1) }, …(1) ] to deeply equal [ { …(2) }, { …(2) } ]

    - Expected
    + Received

      [
        {
    -     "body": "{\"value\":\"first\"}",
    -     "contentType": "application/json",
    +     "body": undefined,
    +     "contentType": undefined,
        },
        {
    -     "body": "{\"value\":\"second\"}",
    -     "contentType": "application/json",
    +     "body": undefined,
    +     "contentType": undefined,
        },
      ]

     ❯ src/api/httpClient.test.ts:290:18
        288|       contentType: (init?.headers as Record<string, string>)['Content-…
        289|     }))
        290|     expect(sent).toEqual([
           |                  ^
        291|       { body: '{"value":"first"}', contentType: 'application/json' },
        292|       { body: '{"value":"second"}', contentType: 'application/json' },

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/9]⎯

     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times

    Received:

      1st vi.fn() call:

        Array [
          "/api/events",
          Object {
            "body": undefined,
            "headers": Object {
              "Accept": "application/json",
              "Authorization": "Bearer token",
            },
            "method": "POST",
            "signal": AbortSignal {
              Symbol(kEvents): Map {},
              Symbol(events.maxEventTargetListeners): 0,
              Symbol(events.maxEventTargetListenersWarned): false,
              Symbol(kHandlers): Map {},
              Symbol(kAborted): false,
              Symbol(kReason): undefined,
              Symbol(kComposite): false,
            },
          },
        ]


    Number of calls: 1

     ❯ src/api/httpClient.test.ts:310:28
        308|     const outcome = await authorizedRequest('/events', { method: 'POST…
        309|
        310|     expect.soft(fetch).not.toHaveBeenCalled()
           |                            ^
        311|     expect.soft(outcome).toBe(thrown)
        312|     expect(refreshHandler).not.toHaveBeenCalled()

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/9]⎯

     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出
    AssertionError: expected { ok: true } to be ApiError: API 請求失敗（狀態碼 503） { …(2) } // Object.is equality

    - Expected
    + Received

    - ApiError {
    -   "message": "API 請求失敗（狀態碼 503）",
    -   "status": 503,
    -   "problem": {
    -     "status": 503,
    -     "title": "SessionRenewalUnavailable",
    -   },
    -   "name": "ApiError",
    + {
    +   "ok": true,
      }

     ❯ src/api/httpClient.test.ts:311:26
        309|
        310|     expect.soft(fetch).not.toHaveBeenCalled()
        311|     expect.soft(outcome).toBe(thrown)
           |                          ^
        312|     expect(refreshHandler).not.toHaveBeenCalled()
        313|   })

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/9]⎯

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-009] Access Token 過期後按一次切換即成功
    AssertionError: expected "vi.fn()" to be called once with arguments: [ '/admin' ]

    Number of calls: 0

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:123:22
        121|     await clickSwitch()
        122|
        123|     expect(pushMock).toHaveBeenCalledExactlyOnceWith('/admin')
           |                      ^
        124|     expect(requestsTo(SWITCH_PATH)).toHaveLength(2)
        125|     expect(JSON.parse(requestsTo(SWITCH_PATH)[1][1]?.body as string)).…

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/9]⎯

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-010] 點選切換時沒有保存的 Refresh Token：不送出並提示
    AssertionError: expected "Mock" to be called once with arguments: [ '暫時無法確認登入狀態，請稍後再試一次。' ]

    Number of calls: 0

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:138:22
        136|     await clickSwitch()
        137|
        138|     expect(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_MESSA…
           |                      ^
        139|     expect(requestsTo(SWITCH_PATH)).toHaveLength(0)
        140|     expect(requestsTo('/api/auth/refresh')).toHaveLength(0)

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/9]⎯

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示
    AssertionError: expected "Mock" to be called once with arguments: [ '暫時無法確認登入狀態，請稍後再試一次。' ]

    Received:

      1st Mock call:

      [
    -   "暫時無法確認登入狀態，請稍後再試一次。",
    +   "Refresh token 無效或已過期，請重新登入。",
      ]


    Number of calls: 1

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:159:27
        157|     await clickSwitch()
        158|
        159|     expect.soft(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_…
           |                           ^
        160|     expect.soft(requestsTo(SWITCH_PATH)).toHaveLength(1)
        161|     expect(pushMock).not.toHaveBeenCalled()

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[6/9]⎯

     FAIL  src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts > MyOrganizersPage 切換時的登入狀態換發 > [AWU-LIST-011] 換發後重試前 Refresh Token 消失：不重試並提示
    AssertionError: expected [ [ …(2) ], [ …(2) ] ] to have a length of 1 but got 2

    - Expected
    + Received

    - 1
    + 2

     ❯ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts:160:42
        158|
        159|     expect.soft(errorSpy).toHaveBeenCalledExactlyOnceWith(UNAVAILABLE_…
        160|     expect.soft(requestsTo(SWITCH_PATH)).toHaveLength(1)
           |                                          ^
        161|     expect(pushMock).not.toHaveBeenCalled()
        162|   })

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[7/9]⎯

     FAIL  src/pages/organizers/MyOrganizersPage.test.ts > MyOrganizersPage 我的主辦方清單 > 對 Approved 項目點選切換，帶目前的 Refresh Token 呼叫切換端點成功後導向後台首頁
    AssertionError: expected "vi.fn()" to be called with arguments: [ 'org-1', Any<Function> ]

    Received:

      1st vi.fn() call:

      [
        "org-1",
    -   Any<Function>,
    +   "current-refresh-token",
      ]


    Number of calls: 1

     ❯ src/pages/organizers/MyOrganizersPage.test.ts:73:50
         71|     await flushPromises()
         72|
         73|     expect(organizersApi.switchOrganizerContext).toHaveBeenCalledWith(…
           |                                                  ^
         74|     const [, getRefreshToken] = vi.mocked(organizersApi.switchOrganize…
         75|     expect(getRefreshToken()).toBe('current-refresh-token')

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[8/9]⎯

     FAIL  src/pages/organizers/OrganizerApplyPage.test.ts > OrganizerApplyPage 申請建立主辦方 > 申請成功後自動切換因 Pending 被拒絕，仍顯示已送出並導向清單頁，不顯示錯誤
    AssertionError: expected "vi.fn()" to be called with arguments: [ 'org-1', Any<Function> ]

    Received:

      1st vi.fn() call:

      [
        "org-1",
    -   Any<Function>,
    +   "current-refresh-token",
      ]


    Number of calls: 1

     ❯ src/pages/organizers/OrganizerApplyPage.test.ts:73:50
         71|     await flushPromises()
         72|
         73|     expect(organizersApi.switchOrganizerContext).toHaveBeenCalledWith(…
           |                                                  ^
         74|     const [, getRefreshToken] = vi.mocked(organizersApi.switchOrganize…
         75|     expect(getRefreshToken()).toBe('current-refresh-token')

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[9/9]⎯


     Test Files  4 failed | 1 passed (5)
          Tests  7 failed | 83 passed (90)
       Start at  20:53:42
       Duration  7.53s (transform 19.96s, setup 630ms, import 25.33s, tests 1.63s, environment 3.26s)

    npm notice
    npm notice New major version of npm available! 10.9.9 -> 12.2.3
    npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
    npm notice To update run: npm install -g npm@12.2.3
    npm notice

    結果：測試如預期失敗
    $ git stash pop
    On branch feature/switch-organizer-expired-token
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   docs/api-conventions.md
    	modified:   docs/todo/2026-12-24-buyer-ux-followup-todo.md
    	modified:   openspec/changes/switch-organizer-expired-token/tasks.md
    	modified:   web/src/api/httpClient.test.ts
    	modified:   web/src/api/httpClient.ts
    	modified:   web/src/api/organizers.ts
    	modified:   web/src/pages/organizers/MyOrganizersPage.test.ts
    	modified:   web/src/pages/organizers/MyOrganizersPage.vue
    	modified:   web/src/pages/organizers/OrganizerApplyPage.test.ts
    	modified:   web/src/pages/organizers/OrganizerApplyPage.vue

    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	web/src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts
    	web/src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts

    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (99d7cae3d31a114fb3cd7ca1fb6addc047d174b4)

    ```

    - 審查後補強：AWU-LIST-011 加上「換發 1 次」的斷言，避免換發失敗時因訊息相同而誤通過。沒有修改正式程式碼。命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts`

    ```text
     ✓ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts (3 tests) 377ms
     Test Files  1 passed (1)
          Tests  3 passed (3)
    ```

- [x] 1.2 申請後自動切換沒有保存 Token 時的行為（AWU-LIST-012）
  - 測試：在 `OrganizerApplyPage.test.ts` 之外新增 `OrganizerApplyPage.sessionRenewal.test.ts`，同 1.1 的做法：申請成功後保存的 Refresh Token 已消失，斷言切換端點收到 0 次請求、顯示「申請已送出，待平台審核」、導向清單頁、沒有錯誤訊息。
  - TDD：RED 標 N/A，修改前已是此結果，本測試防止移除提前返回後改變行為。另以 `bash scripts/verify-test-evidence.sh mutate` 移除 `switchOrganizerContext` 對 `null` 的檢查，確認測試會失敗。
  - 紀錄（GREEN／mutate）：

    - RED：N/A。正式程式碼修改前執行 `bash scripts/worktree-test.sh web run test -- src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts src/api/httpClient.test.ts src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts`，本測試即通過：

    ```text
     ✓ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts (1 test) 116ms
    ```

    - GREEN 命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers src/api/httpClient.test.ts src/stores/auth.test.ts src/layouts/AdminLayout.test.ts`

    ```text
     ✓ src/stores/auth.test.ts (89 tests) 157ms
     ✓ src/api/httpClient.test.ts (63 tests) 543ms
     ✓ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts (1 test) 117ms
     ✓ src/pages/organizers/OrganizerApplyPage.test.ts (10 tests) 212ms
     ✓ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts (3 tests) 384ms
     ✓ src/pages/organizers/MyOrganizersPage.test.ts (13 tests) 400ms
     ✓ src/layouts/AdminLayout.test.ts (28 tests) 3454ms
     Test Files  7 passed (7)
          Tests  207 passed (207)
    ```

    - mutate 命令：`bash scripts/verify-test-evidence.sh mutate --file web/src/api/organizers.ts --from "if (!refreshToken) throw createSessionRenewalUnavailableError()" --to "" -- bash scripts/worktree-test.sh web run test -- src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts`

    ```text
    mutation: if (!refreshToken) throw createSessionRenewalUnavailableError() ->
    $ bash scripts/worktree-test.sh web run test -- src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts
    time="2026-12-31T04:52:02+08:00" level=warning msg="a network with name projectc_default exists but was not created for project \"projectc-wt-switch-organizer-expired-token\".\nSet `external: true` to use an existing network"
     Container projectc-wt-switch-organizer-expired-token-web-run-6f30d2773516 Creating
     Container projectc-wt-switch-organizer-expired-token-web-run-6f30d2773516 Created

    > web@0.0.0 test
    > vitest run src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts


     RUN  v4.1.12 /app

     ❯ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts (1 test | 1 failed) 114ms
         × [AWU-LIST-012] 不呼叫切換端點，仍顯示已送出並導向清單頁 113ms

    ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

     FAIL  src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts > OrganizerApplyPage 自動切換時沒有保存的 Refresh Token > [AWU-LIST-012] 不呼叫切換端點，仍顯示已送出並導向清單頁
    AssertionError: expected [ [ …(2) ] ] to have a length of +0 but got 1

    - Expected
    + Received

    - 0
    + 1

     ❯ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts:69:64
         67|     await vi.waitFor(() => expect(pushMock).toHaveBeenCalledWith({ nam…
         68|
         69|     expect(requestsTo('/api/organizers/org-1/switch-context')).toHaveL…
           |                                                                ^
         70|     expect(successSpy).toHaveBeenCalledExactlyOnceWith('申請已送出，待平台審核')
         71|     expect(errorSpy).not.toHaveBeenCalled()

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


     Test Files  1 failed (1)
          Tests  1 failed (1)
       Start at  20:52:03
       Duration  6.13s (transform 4.34s, setup 104ms, import 5.28s, tests 114ms, environment 497ms)

    npm notice
    npm notice New major version of npm available! 10.9.9 -> 12.2.3
    npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
    npm notice To update run: npm install -g npm@12.2.3
    npm notice

    結果：測試如預期失敗
    ```

- [x] 1.3 更新既有測試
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

    - RED（`getBody` 兩項，正式程式碼修改前）命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts src/api/httpClient.test.ts src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts`。失敗原因：`RequestOptions` 尚無 `getBody`，送出的內容為 `undefined`，丟出錯誤的函式沒有被呼叫。

    ```text
     ❯ src/api/httpClient.test.ts (63 tests | 2 failed) 553ms
         × 有 getBody 時每次送出各呼叫一次，內容以 JSON 序列化並帶 Content-Type 10ms
         × getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出 3ms
    ```

    ```text
     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > 有 getBody 時每次送出各呼叫一次，內容以 JSON 序列化並帶 Content-Type
    AssertionError: expected [ { body: undefined, …(1) }, …(1) ] to deeply equal [ { …(2) }, { …(2) } ]

    - Expected
    + Received

      [
        {
    -     "body": "{\"value\":\"first\"}",
    -     "contentType": "application/json",
    +     "body": undefined,
    +     "contentType": undefined,
        },
        {
    -     "body": "{\"value\":\"second\"}",
    -     "contentType": "application/json",
    +     "body": undefined,
    +     "contentType": undefined,
        },
      ]

     ❯ src/api/httpClient.test.ts:290:18
        288|       contentType: (init?.headers as Record<string, string>)['Content-…
        289|     }))
        290|     expect(sent).toEqual([
           |                  ^
        291|       { body: '{"value":"first"}', contentType: 'application/json' },
        292|       { body: '{"value":"second"}', contentType: 'application/json' },

     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出
    AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times

    Received:

      1st vi.fn() call:

        Array [
          "/api/events",
          Object {
            "body": undefined,
            "headers": Object {
              "Accept": "application/json",
              "Authorization": "Bearer token",
            },
            "method": "POST",
            "signal": AbortSignal {
              Symbol(kEvents): Map {},
              Symbol(events.maxEventTargetListeners): 0,
              Symbol(events.maxEventTargetListenersWarned): false,
              Symbol(kHandlers): Map {},
              Symbol(kAborted): false,
              Symbol(kReason): undefined,
              Symbol(kComposite): false,
            },
          },
        ]


    Number of calls: 1

     ❯ src/api/httpClient.test.ts:310:28
        308|     const outcome = await authorizedRequest('/events', { method: 'POST…
        309|
        310|     expect.soft(fetch).not.toHaveBeenCalled()
           |                            ^
        311|     expect.soft(outcome).toBe(thrown)
        312|     expect(refreshHandler).not.toHaveBeenCalled()

     FAIL  src/api/httpClient.test.ts > authorizedRequest single-flight 換發 > getBody 丟出錯誤時不呼叫 fetch、不換發，錯誤原樣丟出
    AssertionError: expected { ok: true } to be ApiError: API 請求失敗（狀態碼 503） { …(2) } // Object.is equality

    - Expected
    + Received

    - ApiError {
    -   "message": "API 請求失敗（狀態碼 503）",
    -   "status": 503,
    -   "problem": {
    -     "status": 503,
    -     "title": "SessionRenewalUnavailable",
    -   },
    -   "name": "ApiError",
    + {
    +   "ok": true,
      }

     ❯ src/api/httpClient.test.ts:311:26
        309|
        310|     expect.soft(fetch).not.toHaveBeenCalled()
        311|     expect.soft(outcome).toBe(thrown)
           |                          ^
        312|     expect(refreshHandler).not.toHaveBeenCalled()
        313|   })
    ```

    ```text
     Test Files  2 failed | 1 passed (3)
          Tests  5 failed | 62 passed (67)
    ```

    - 既有頁面測試（AWU-LIST-002、AWU-APPLY-002）的斷言更新與 1.1 實作一併修改，其餘斷言不變。
    - GREEN 命令：`bash scripts/worktree-test.sh web run test -- src/pages/organizers src/api/httpClient.test.ts src/stores/auth.test.ts src/layouts/AdminLayout.test.ts`

    ```text
     ✓ src/stores/auth.test.ts (89 tests) 157ms
     ✓ src/api/httpClient.test.ts (63 tests) 543ms
     ✓ src/pages/organizers/OrganizerApplyPage.sessionRenewal.test.ts (1 test) 117ms
     ✓ src/pages/organizers/OrganizerApplyPage.test.ts (10 tests) 212ms
     ✓ src/pages/organizers/MyOrganizersPage.sessionRenewal.test.ts (3 tests) 384ms
     ✓ src/pages/organizers/MyOrganizersPage.test.ts (13 tests) 400ms
     ✓ src/layouts/AdminLayout.test.ts (28 tests) 3454ms
     Test Files  7 passed (7)
          Tests  207 passed (207)
    ```

## 2. 文件與收尾

- [x] 2.1 更新 `docs/api-conventions.md`（design「跨模組慣例對照」的兩項；`SessionRenewalUnavailable` 的說明要涵蓋沒有保存 Token、沒有換發的情況），並勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的對應待辦
  - TDD：N/A，純文件。以 `bash scripts/check-doc-paths.sh` 確認路徑。
  - 紀錄：

    - TDD：N/A，純文件。
    - `bash scripts/check-doc-paths.sh`

    ```text
    OK: 所有 docs 路徑引用都存在
    ```

- [x] 2.2 hardener 最終檢查與全套驗證
  - 程式碼全部完成後套用一次 `hardener`；本次只有前端，逐項寫明適用或不適用。
  - 前端全套測試、lint、build、`bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`、`openspec validate switch-organizer-expired-token`。
  - 紀錄：

    - hardener（只有前端，逐項核對）：
      - 參數驗證：適用。沒有保存的 Refresh Token 時在送出前丟出 `SessionRenewalUnavailable`，AWU-LIST-010、011、012 涵蓋。
      - Entity 存在性、狀態機、並發鎖定、`CancellationToken`：不適用，後端沒有修改；`signal` 的傳遞不變。
      - 例外邊界：適用。`MyOrganizersPage.vue` 顯示訊息並在 `finally` 解除按鈕載入中（AWU-LIST-010）；`OrganizerApplyPage.vue` 的自動切換依既有規格忽略失敗（AWU-LIST-012）。
      - 日誌與敏感資訊：適用。Refresh Token 只在請求內容，錯誤訊息為固定文字，不含 Token。
      - 結果：沒有需要補強的程式碼。
    - 全套驗證（只列命令、摘要行與結束碼）：

    ```text
    $ bash scripts/worktree-test.sh web run test
     Test Files  77 passed (77)
          Tests  1995 passed (1995)
    exit=0
    $ bash scripts/worktree-test.sh web run lint
    exit=0
    $ bash scripts/worktree-test.sh web run build
    ✓ built in 2.60s
    exit=0
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 764 ms - ProjectC.Architecture.Tests.dll (net10.0)
    exit=0
    $ openspec validate switch-organizer-expired-token
    Change 'switch-organizer-expired-token' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```
