## Context

- Refresh Token 存在 `localStorage`，各分頁共用；Access Token 與會員資料只在各分頁的記憶體，因此每個分頁都要各自換發。
- 後端每次換發都輪替 Refresh Token。已輪替的 Token 再被使用時撤銷該會員所有 Token；兩個換發同時寫入時，敗方只收到 `401`（`RefreshTokenHandler`）。
- `httpClient` 收到 `401` 時，同一分頁共用一次換發；`stores/auth.ts` 以 `sessionEpoch` 與保存的 Token 判斷換發結果是否作廢。這兩個機制不能防止跨分頁同時換發，也沒有比對帳號。
- Access Token 帶 `sub`（會員 Id）。前端已有只解碼、不驗證簽章的 `decodeJwtPayload`。

## Goals / Non-Goals

**Goals:** 解決 proposal 列出的四種錯亂；同一分頁的恢復登入與換發重疊一併解決。

**Non-Goals:**

- 後端對剛輪替的 Refresh Token 提供寬限期：另開 change。
- 分頁之間主動同步登入狀態：本分頁仍在下一次換發或重新整理時才得知另一個分頁的變更。
- 帳號改變後重新載入頁面上的既有資料（ADR 0032 的取捨）。
- 持鎖的分頁在換發途中關閉或沒收到回應：伺服器可能已輪替 Token，下一個分頁會以舊 Token 換發而使全部登入狀態被撤銷。這是既有問題，由後端寬限期處理。
- 下列既有行為，實作時補進來源待辦：
  - 另一個分頁登入時，保存的 Refresh Token 在會員資料查詢完成前會暫時消失；本分頁若在這段期間換發，會清除登入狀態。
  - Access Token 過期後第一次切換主辦方會失敗：重試仍帶換發前的 Refresh Token，後端回 `401`，再按一次即可。
  - 同一帳號在另一個分頁切換到別的主辦方後，本分頁換發會取得該主辦方的 Token，並以它重試原請求。

## Decisions

### 1. 以 Web Locks 依序換發（ADR 0030、0031）

新增 `web/src/utils/crossTabLock.ts`：

- `runExclusively(callback)` 以固定名稱取得獨占鎖後執行 callback，回傳 callback 的結果，或「未取得鎖」。
- 等候上限 30 秒，以 `AbortController` 加 `setTimeout` 取消；取得鎖後清除計時器，不限制 callback 的執行時間（內部請求各有逾時）。
- `locks.request` 在取得鎖之前失敗（逾時或瀏覽器拒絕）→「未取得鎖」。callback 本身拋出的例外照原樣拋出，不可誤判為未取得鎖。
- `navigator.locks` 不存在時直接執行 callback。

`refreshSession` 與 `bootstrapAsync` 都改為在鎖內執行，順序為：

1. 等鎖前記下 `sessionEpoch`。此時沒有保存 Refresh Token 就依既有規則清除並結束，不等鎖，避免未登入的頁面被另一個分頁的換發拖住。
2. 取得鎖後先比對 `sessionEpoch`，已改變即為作廢，不送出換發。
3. **此時才**讀取保存的 Refresh Token；沒有就清除登入狀態。
4. 換發、保存、查詢會員資料，完成後釋放鎖。

未取得鎖時：`sessionEpoch` 已改變同樣視為作廢；保存的 Refresh Token 已消失則清除登入狀態；其餘視為暫時無法換發。偵測是否支援時判斷 `navigator.locks` 的值，不用 `in`。登入與登出不取鎖，既有的作廢判斷會處理它們與換發的重疊。鎖由瀏覽器管理，分頁關閉或當掉時自動釋放。

`App` 啟動時要等恢復完成才顯示畫面，因此最長多等 30 秒；換發請求本身既有的上限是 90 秒。

恢復登入暫時失敗時，不可清掉同一分頁另一次換發的結果：

- 未取得鎖：不呼叫 `clearSession()`；`isAuthenticated` 為 `false` 時才設定 `bootstrapError`。另一次換發可能已寫入 Access Token、還在查詢會員資料，清掉後就會只剩會員資料。該換發成功時會把 `bootstrapError` 設回 `false`（決策 2）。
- 取得鎖後暫時失敗：失敗當下 `isAuthenticated` 為 `true` 就維持原狀、不設定 `bootstrapError`；否則依既有規則清除並提示。
- 結果作廢時沿用既有規則，不看 `isAuthenticated`：另一個分頁改了 Token 就提示重試。

等候期間本分頁登出、另一個分頁又登入時，瀏覽器仍保存 Token，原請求依既有的作廢規則以暫時無法確認結束；BW-TAB-004 的 `401` 指沒有其他分頁登入。

### 2. 帳號改變時的換發（ADR 0032）

換發回應的帳號與本分頁目前 Access Token 的帳號不同時：

1. 先保存新的 Refresh Token（舊的已失效），但**不**更改 Access Token 與會員資料。
2. 以新的 Access Token 查詢會員資料。`getMyProfile` 增加可選的 Access Token 參數，`RequestOptions` 增加對應欄位，其他呼叫維持使用目前的 Token。
3. 查詢成功才同時更改 Access Token 與會員資料。
4. 查詢暫時失敗：維持原狀，回報暫時無法換發。查詢被拒絕（`401`、`404`）：依既有規則清除登入狀態。

不採用「先清空會員資料再查詢」，因為 `App.vue` 在會員資料變空時會導向登入頁。帳號相同，或本分頁沒有 Access Token 時，流程不變。換發成功且取得會員資料時，一併把 `bootstrapError` 設為 `false`。

### 3. 帳號改變時不重試（ADR 0032）

`httpClient` 的 `requestWithRefresh` 在送出前記下目前的 Access Token：

- 收到 `401` 時，若送出時有 Access Token 而目前沒有，不換發，直接拋出原本的 `401`。否則剛登出的分頁會以另一個分頁保存的 Token 變成已登入。
  - 目前沒有 Access Token 的原因可能是登出、換發被拒絕、登入未完成或恢復失敗，不需要區分：本分頁當時都沒有登入帳號，以 `401` 結束即可。
- 收到 `401` 時，若目前的 Access Token 屬於另一個帳號，不換發，直接以下述錯誤結束。
- 換發成功後再比對一次，不同就不重試。
- 錯誤為前端自建的 `ApiError(503, title: SessionAccountChanged, detail: 登入的帳號已變更，請確認目前帳號後重新操作。)`。用 503 的理由與 `SessionRenewalUnavailable` 相同：不會被頁面當成登入失效，也不會被 `isUnknownResult` 視為結果不明。

比對函式放在 `utils/jwt.ts`，以 `sub` 判斷。送出時沒有 Token 就不比對；兩方都解不出 `sub` 時視為相同，只有一方解不出時視為不同。`sub` 只用來避免誤送，不是權限判斷，權限仍由後端驗證。

### 4. 過期的切換回應（ADR 0033）

`applySwitchedAccessToken` 只在目前有 Access Token 且與新 Token 屬於同一帳號時套用，並回傳是否套用。`MyOrganizersPage` 未套用時以警告訊息提示、不導向；`OrganizerApplyPage` 忽略回傳值。

### 5. 登入未完成時不刪除保存的 Token

登入 API 成功時已移除舊 Token，這次的 Token 要到會員資料查詢成功後才保存。因此查詢失敗時若有保存的 Token，不會是這次登入寫入的，而是來自另一個分頁，或本分頁另一次重疊且已成功的登入，都不應刪除；因此移除該處的 `clearStoredRefreshToken()`。

登入失敗時也只在 Access Token 仍是這次登入的值時清除登入狀態。查詢期間若另一個分頁已登入、本分頁又按「重試」，換發可能已寫入自己的 Access Token，清掉會只剩會員資料。這時換發成功後本分頁會改為保存的 Token 所屬帳號，與重新整理的結果相同，可以接受。不以 `sessionEpoch` 使該換發作廢，因為作廢會撤銷它剛保存的 Token。

## 跨模組慣例對照

| 項目 | `docs/api-conventions.md` 現況 | 本次 |
|---|---|---|
| 認證 | 收到 401 時 single-flight 換發一次並重放原請求 | 沿用；加上跨分頁依序換發與帳號比對 |
| 錯誤格式 | 前端自建 `ApiError` 的 `title` 只存在於前端，不列入 `ErrorType` 對照 | 沿用；新增 `SessionAccountChanged` |
| 結果不明 | 503 視為失敗，不視為結果不明 | 沿用；補上新的 `title` |
| 逾時 | 查詢 30 秒、寫入 90 秒，各自計時 | 不變；等候鎖的 30 秒另計 |
| 路由、欄位命名、列表端點、Claim | — | 不涉及變更；只讀取既有的 `sub` |

## 安全確認

- **輸入驗證**：沒有新的使用者輸入，不涉及 SQL 或 shell。
- **資料庫**：不涉及。
- **權限**：端點與權限不變：會員資料與切換主辦方由 Controller 的 `[Authorize]` 檢查，切換時 Refresh Token 是否屬於目前會員由 Handler 檢查，換發端點只憑 Refresh Token。前端解碼的 `sub` 只用來停止重試或停止套用，偽造它不會取得額外權限。
- **前端**：提示為固定文字，不渲染使用者輸入。Auth Header 仍由 `httpClient` 統一加入；換帳號期間不以新帳號送出會員資料查詢以外的請求。
- **機敏資訊**：鎖的名稱固定，不含 Token 或會員資料；不新增 log，不改變 Token 的保存位置。

## Risks / Trade-offs

- [jsdom 與測試容器的 Node 沒有 `navigator.locks`] → 單元測試使用自製的假 LockManager，真正的跨分頁行為以 Playwright 同一 context 的兩個頁面驗證。
- [假 LockManager 與瀏覽器行為不同] → 只模擬獨占、排隊、`signal` 取消與結束後釋放，由瀏覽器測試補足。
- [新舊版前端分頁同時開啟] → 舊版不取鎖，行為與目前相同，重新整理後即消失。
- [取得鎖時 `localStorage` 可能尚未同步] → 平台沒有保證跨行程的鎖與 `localStorage` 的先後，理論上輪到的分頁仍可能讀到舊 Token 而使全部登入狀態被撤銷。只有第三方專案回報過，未重現；保存 Token 後還要查詢會員資料才釋放鎖，發生的機會很小。由後端寬限期補足，5.1 的測試不能證明它不會發生。
- [持鎖的分頁被手機瀏覽器凍結] → 鎖不會釋放，其他分頁每次換發都等 30 秒後以暫時無法確認登入狀態結束，直到該分頁恢復或關閉。登入狀態與保存的 Token 不受影響，因此接受。
- [按「重試」後等候鎖] → 提示會先消失，最多 30 秒後才再出現；與既有的換發等候相同，不另加進度提示。
- [回滾] → 只有前端變更，還原後沒有殘留資料。

## Open Questions

無。
