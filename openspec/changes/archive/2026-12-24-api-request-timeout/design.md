# Design

## Context

- 所有 API 呼叫都經過 `httpClient.ts` 的 `request`（JSON）或 `requestBlobOnce`（QR Code），外層 `requestWithRefresh` 處理 401 換發與最多一次重送。
- `utils/errors.ts` 的 `isUnknownResult`（非 `ApiError`、502、504）已用於場館、座位圖、票種建立。
- 前端正式環境由 nginx 代理，沒有設定 `proxy_read_timeout`，採預設 60 秒，逾時回 504。
- 後端 DB 命令逾時 30 秒，逾時回 503，一般會回滾，因此 500／503 視為失敗（例外見 Risks）。

## Goals / Non-Goals

**Goals**：請求一定會結束；寫入逾時不顯示為失敗、不引導直接重送。

**Non-Goals**：不改後端、不加冪等鍵；不自動重試；不提供「取消等待」按鈕；不處理離線偵測。

## Decisions

### 決策 1：逾時放在單次請求的最內層

`request` 與 `requestBlobOnce` 各自包一層 `withTimeout`，範圍為 `fetch` 加讀取內容，因此原請求、換發、重送自然各自計時。實作為 `AbortController` 加 `setTimeout`，到期以 `RequestTimeoutError` 為原因中止；有呼叫端 `signal` 時以 `AbortSignal.any` 合併；`finally` 清除計時器。

不用 `AbortSignal.timeout()`：無法清除、測試的假計時器控制不到，且原因是 `TimeoutError`，與呼叫端自己的逾時訊號無法區分。

### 決策 2：判斷逾時的方式

捕捉到錯誤時：錯誤為 `ApiError` → 原樣丟出（狀態碼已知，內容讀不完由 `parseProblemDetails` 視為沒有內容）；合併訊號的 `reason` 是這次請求建立的 `RequestTimeoutError` → 丟出它；其他 → 原樣丟出。合併訊號的 `reason` 由先發生者決定，因此呼叫端先取消時不會變成逾時。

`parseProblemDetails` 會吞掉呼叫端在此時的取消，結果為 `ApiError` 而非取消原因。呼叫端已收到狀態碼，但規格要求以取消原因結束，因此呼叫端訊號已中止時改丟其 `reason`；401 時也就不會繼續換發。

### 決策 3：訊息

`toErrorMessage` 對 `RequestTimeoutError` 回傳「{fallback}（等候伺服器回應逾時）」，頁面不需逐一修改；直接寫死文字的畫面維持原樣。新增 `toWriteErrorMessage(error, fallback, unknownResultMessage)`：結果不明回傳專屬訊息，否則同 `toErrorMessage`。寫入操作一律用它，因此查詢逾時的文字不會出現在寫入操作。

### 決策 4：下單

`handleConfirmOrder` 既有的一般失敗分支負責退回選位、重新載入與移除失效項目，結果不明沿用同一路徑：

- 訂單可能已成立，入場紀錄可能已是 `Completed`，後端會改回傳更早的紀錄。因此重新載入前先設 `isAdmissionUsedByOrder = true`，不顯示「入場資格已到期」；查得仍為 `Admitted` 表示這次資格沒有用掉，由 `refreshQueueStatus` 恢復為 `false`，之後到期照常顯示。
- 重新載入後結帳列不存在（顯示加入排隊或等待畫面）時，改用 `showPageError`。若載入也失敗，不可呼叫 `showPageError`（它會重設 `isLoadFailed`，「重試」因此消失），改為把訊息接在載入失敗訊息之後。
- 結果不明的狀態以頁面內旗標 `isOrderResultUnknown` 記錄，`handleRetryLoad` 重試成功後據此沿用同一則訊息；移除說明只在這次重試有移除時接上（第一次查詢失敗時沒有移除任何項目）。只在 `handleConfirmOrder` 開始時清除：旗標只有 `handleRetryLoad` 會讀，而「下一步」與加入排隊都會收掉「重試」，之後要再出現「重試」必定先經過另一次送出。
- 排隊狀態查詢失敗或因已有查詢進行中而略過時，`isAdmissionUsedByOrder` 維持 `true`，下一次查得 `Admitted` 才恢復；在此之前查得 `Expired` 時無法分辨是到期還是已被訂單用掉，因此不顯示到期說明，加入排隊畫面照常顯示。
- 買家已離開本頁時，另以 `ElMessage`（10 秒、可關閉）告知；與既有「離頁後訂單成立」的做法一致。

### 決策 5：付款與取消

`usePendingOrderActions.runAction` 既有流程是操作後一定重新查詢。結果不明時改為查詢完成後才決定訊息：查詢成功且為目標狀態顯示成功提示；其他終態顯示既有失敗訊息；仍為 `Pending` 或查詢失敗顯示結果不明訊息。後端 `ChangeOrderStatusAsync` 在交易中鎖定座位或票種列後重新讀取訂單再判斷狀態，仍在執行的第一次付款與買家再次付款不會各自成立。

### 決策 6：加入排隊

結果不明時清空驗證碼並呼叫 `refreshQueueStatus`；已加入就走成功路徑（重設到期相關旗標），仍顯示加入畫面才顯示訊息並換發；熱門搶購模式已關閉時沒有加入畫面，不顯示訊息。後端對已在排隊或已入場的會員回傳同一筆紀錄，再次加入不影響順位。

### 決策 7：實名、註冊、登入

- 實名：結果不明時另外呼叫 `getMyProfile`（不重用 `loadProfile`：它失敗時會以載入錯誤取代表單，遺失輸入），已登記就顯示既有的「已登記過實名」，不導頁（與 409 相同）；否則保留輸入並顯示訊息。
- 註冊與登入：無法查詢結果，顯示訊息，清空驗證碼輸入並換發（驗證碼為一次性，可能已消耗）。
- 登入 API 成功但個人資料查詢失敗：`authStore.login` 清除 Access Token 與已存的 Refresh Token 後原樣丟出錯誤；新的 Refresh Token 在個人資料查詢成功後才寫入，查詢途中關閉或重新整理分頁也不會留下登入狀態。否則畫面停在登入頁、重新整理卻已登入，共用電腦上後續使用者可取得帳號。伺服器端留下的 Refresh Token 沒有任何人持有，到期失效。

### 決策 8：核銷

`performRedemption` 新增 `unknown-result`；其餘非預期錯誤仍為 `system-error`。`useRedemptionScanner` 對它不啟動自動恢復計時（顯示時與回到前景時共兩處），頁面以警示樣式、`role="alert"` 與「立即繼續掃描」呈現。需實名票券與手動輸入共用同一條路徑。

手動輸入（含手動進入的持票人確認）結果不明時，`useRedemptionScanner` 以 `unknownManualTicketId` 記下送出的 Ticket ID；操作者按繼續時，相機可用者設 `manualInputActive = true` 回到手動輸入表單（按鈕文字改為「繼續手動輸入」）（同「放棄」的既有做法），頁面把 Ticket ID 填回輸入欄。任何恢復都會清除這個值。其他結果維持原行為（回到相機、清空輸入）。

持票人查詢屬於 GET，失敗仍走既有「重試／放棄」。

再核銷一次是安全的：後端以狀態判斷，重複核銷回 409。

### 決策 9：後台與主辦方

建立活動、申請主辦方沒有防重複機制，訊息請使用者先確認。審核結果不明時重新載入待審核清單並以警告提示；已處理的申請後端會回 409，不會重複審核。切換主辦方重做沒有副作用。申請成功後的自動切換維持既有「忽略失敗」。

## 跨模組慣例對照

依 `docs/api-conventions.md`：不新增或修改端點、狀態碼、`Title`、認證、欄位命名、列表分頁；前端沿用「先判斷 `status` 與 `title`」的分流，結果不明只在這些分流之後判斷。不需修改該文件。

## 安全確認

- **輸入驗證**：沒有新增輸入；既有驗證不變。不拼接 SQL 或 shell。
- **資料庫**：沒有後端或查詢變更，不涉及 EF Core 或 N+1。
- **權限**：不變。401 仍只換發一次；401 觸發的換發逾時，或換發後的個人資料查詢逾時，都清除登入狀態（既有規則），不會以過期 Token 繼續操作。
- **前端**：訊息都是固定文字，以文字插值顯示，沒有 `v-html`；Auth Header 仍由 `httpClient` 統一帶入。逾時錯誤不含網址、Token 或請求內容。
- **重複執行**：所有逾時都不自動重送。

## Risks / Trade-offs

- 慢速網路下載較大的回應超過 30 秒會失敗 → 訊息說明逾時且可重試；最大的座位清單約數十 KB。
- 背景分頁的計時器會被瀏覽器降頻，逾時可能晚一點發生 → 使用者看不到該分頁，回到前景後照常結束。
- 開發環境的 Vite proxy 沒有 60 秒上限，寫入會等滿 90 秒；正式環境通常先收到 504 → 兩者都走結果不明。
- App 啟動時的換發（`bootstrapAsync`）最長等待 90 秒，加上個人資料查詢 30 秒；失敗時沿用既有處理：保留 Refresh Token 並顯示啟動錯誤與重試，與 401 路徑不同 → 原本會永久等待。
- 註冊、登入、實名、建立活動、申請與切換主辦方的 `try` 也包含成功後的導頁，導頁檔案載入失敗會顯示結果不明訊息 → 原本顯示為失敗，新訊息請使用者先確認，較不會造成重複建立。
- 提交交易時資料庫逾時或連線中斷，後端回 500／503 但資料可能已寫入，前端仍顯示為失敗 → 視窗很窄且與現況相同，前端無從分辨，接受此殘餘風險。
- 401 換發成功但個人資料查詢超過 30 秒，也會依換發失敗清除登入狀態 → 沿用既有規則。
- 排隊狀態輪詢失敗一次後不再輪詢是既有行為，逾時會多一種觸發方式 → 原本是永久等待；已記入 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`。
- `AbortSignal.any` 需要 Chrome 116、Safari 17.4、Firefox 124 以上 → 只有呼叫端傳入 `signal` 時才使用，目前沒有這種呼叫端。
