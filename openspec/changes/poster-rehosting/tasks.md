每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證（mutation 紀錄附 `--file` 路徑）；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。測試一律不得連到外部網路：WebApi 測試的共用設定以假的下載器取代 `IPosterImageDownloader`。

## 1. 後端

- [ ] 1.1 海報網址規則與 `PosterImage`（PIH-CREATE-002、003、005 的規則）
  - 測試（Domain）：網址規則對 PIH-CREATE-005 每個網址、`https://example.com:443/a.jpg`、`HTTPS://`、站內路徑的判定；`PosterImage` 對各格式、空內容、檔頭不完整、恰上限與上限加 1 的結果與類型；`Event` 附加圖片只允許外站海報且尚未附加，否則丟例外，原始網址與下架狀態不變。
  - 預期 RED：空殼一律接受或回傳未知類型。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.2 位址規則與連線（PIH-FETCH-001、002）
  - 測試（Infrastructure）：PIH-FETCH-001 的每個位址與各排除區段的首尾位址被拒絕，區段外相鄰位址與一般公開 IPv4／IPv6 被接受；連線元件以可替換的解析與連線委派，斷言只收到公開位址、解析恰一次、沒有公開位址時不連線；以正式的 handler 對本機監聽的連接埠送出請求，監聽端沒有收到連線。
  - 預期 RED：空殼接受所有位址，監聽端收到連線。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.3 下載器（PIH-FETCH-003～008）
  - 測試（Infrastructure）：以假的 `HttpMessageHandler` 驗證轉址 3 次與 4 次、各種不合規轉址沒有送出下一個請求、相對轉址；宣告長度過大時不讀內容、未宣告長度時的讀取量上限；以可控時間驗證逾時（含等待名額與讀取內容），呼叫者取消時丟出 `OperationCanceledException`；第 5 個下載等待名額；非成功狀態、`HttpRequestException`、`IOException` 為無法取得；日誌含類別、不含路徑與查詢字串。正式 handler 的設定（代理、Cookie、轉址、追蹤）逐項斷言，並以記錄標頭的 handler 確認在有 `Activity` 時沒有四個標頭。
  - 預期 RED：空殼跟隨所有轉址、不限大小。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 資料表、Repository 與 migration `AddPosterImages`
  - 測試（Infrastructure）：圖片與活動同一筆交易存取且位元組相同；讀取中繼資料的查詢 SQL 不含 `Content`；依圖片 Id 讀取時排除已下架與沒有活動使用者；依活動 Id 讀取時不排除下架；待補存查詢只回傳外站未存者且順序為新到舊；同一圖片不可被兩個活動使用；從前一版 schema 升級後既有活動資料不變。
  - 預期 RED：空殼 Repository 回傳空結果、欄位不存在。
  - 另跑 `dotnet ef migrations has-pending-model-changes`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.5 建立活動時下載並儲存（PIH-CREATE-001～008、PIH-LIMIT-001、002、004）
  - 測試：Application 驗證 Validator（PIH-CREATE-005，含 `errors` 鍵）、三種失敗的說明且不含 `errors`、超過 500 字元仍被拒絕、場館或座位圖不存在與不需下載時下載器未被呼叫、下載時尚未開始交易、取消時不建立；WebApi 以真實資料庫驗證 001（含宣告類型不符與逐位元組相同）、003、004、006、008，008 以下載途中修改座位圖版本重現，斷言兩張表都沒有新增；LIMIT-001、002 以小額度設定驗證（001 另斷言額度用完後建立座位圖不受影響），004 驗證預設值與啟動失敗，並確認上限檢查在下載之前。其他測試的共用設定放寬建立活動的額度。
  - 預期 RED：沒有下載，任何網址都建立成功，也沒有限流與張數上限。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.6 公開網址與管理清單（EPT-PUBLIC-001～004、EPT-LIST-001～006、QC-EVT-VER-001～006）
  - 測試：WebApi 驗證 EPT-PUBLIC-004 與 EPT-LIST-006 的四種情況、恢復後與下架前相同、主辦方列表仍為原始網址；QC-EVT-VER-006 以預先寫入 v4 的外站網址驗證到期前後；既有 EPT 與 QC-EVT-VER 測試依新的公開網址調整並全數通過。
  - 預期 RED：公開查詢回傳外站網址，清單沒有 `imageUrl`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.7 圖片端點與限流（PIH-SERVE-001～009、ORG-SUSPEND-001～003）
  - 測試（WebApi）：內容、類型與標頭；`304` 時攔截的 SQL 不含 `Content`；下架期間含 `If-None-Match` 皆 `404` 與 `no-store`、恢復後同網址 `200`；管理端點的權限、下架後與主辦方停權後可讀、兩種 `404`；圖片額度用完後活動列表仍 `200`，且反向亦然；以可控的 Repository 卡住 8 個請求，驗證第 9 個圖片請求未進入、活動列表完成、釋放後第 9 個完成，排隊滿時回 `429` 且沒有 `Retry-After`；`PosterImageRateLimiting` 不合法時啟動失敗。既有 ORG-SUSPEND 測試不變並通過。更新 `ServiceRegistrationSnapshot.baseline.txt`。
  - 預期 RED：端點空殼回 `404`、沒有限流。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.8 補存背景服務（PIH-BACKFILL-001～006、PIH-LIMIT-003）
  - 測試（WebApi，直接啟動服務、真實資料庫、假下載器）：001 逐欄位比對前後；002 三個活動的結果與日誌內容（含開始與完成的數量；沒有待處理者時也有完成日誌），再次執行會重試前兩個；003 兩個服務以同步點同時補存，斷言圖片數為 1；004 查詢失敗與下載卡住時 `StartAsync` 都立即返回，查詢失敗有錯誤日誌；005 停止時在期限內結束且沒有失敗日誌；006 補存後移除快取項目模擬到期，公開列表回傳本站網址且可讀取。背景服務註冊測試同步更新。
  - 預期 RED：空殼不下載任何圖片。
  - 紀錄（RED／GREEN／重構／還原驗證）：

## 2. 前端與邊界

- [ ] 2.1 海報管理頁與建立活動頁（AWU-POSTER-001～015、AWU-POSTER-URL-001～005）
  - 重啟 api 後以 `generate:api-types` 重產型別，更新 `apiResponses.ts` 與瀏覽器測試資料。
  - 測試（Vitest）：未儲存時的文字且沒有 `img`；已下架者呼叫管理端點並以 `blob:` 顯示、顯示中者用 `imageUrl`、都不使用原始網址；讀取失敗顯示「圖片無法載入」且不影響其他列；重新載入時丟棄較早的結果並釋放資源、離開頁面時釋放；連接埠提示、`:443` 可送出、欄位說明、後端 `detail` 顯示且內容保留；張數已達上限的 `409` 顯示後端說明且內容保留；沒有說明的 `429` 顯示「請求過於頻繁，請稍後再試」且內容保留；已下架的站內路徑直接顯示且沒有呼叫管理端點；直接顯示的 `img` 維持 `referrerpolicy="no-referrer"`。既有 AWU-POSTER-001～006、008～010 與 URL-001、002 的 Vitest，以及 `narrowScreen.spec.ts` 的 AWU-POSTER-011，只依新資料調整、不刪減斷言，並全數通過。
  - 預期 RED：縮圖來源為原始網址、連接埠網址可送出、`429` 顯示「API 請求失敗（狀態碼 429）」。
  - 另跑：Vitest 全套、lint、`vue-tsc -b`、build、`test:browser`（本機）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 2.2 CSP 移除外站圖片（ESH-005、006、014）
  - 測試：先修改 `scripts/verify-edge-headers.sh` 的預期值與 ESH-014 檢查並執行取得 RED，再改 `deploy/nginx/security-headers.conf`。ESH-014 檢查另分別以保留 `https:` 與加入 `cdn.example.com` 的設定確認會失敗。ESH-006 新增 `web/browser-tests/contentSecurityPolicy.spec.ts`（做法見 design 決策 13）：走買家列表與詳情、海報管理（顯示中與已下架縮圖、下架操作）、核銷頁（以替身 `getUserMedia` 確認相機流程觸發），斷言文件回應帶有 CSP、頁面內容與圖片（`naturalWidth` 大於 0）已載入、沒有 `securitypolicyviolation` 事件；另以載入外站圖片的測試證明違規偵測有效。
  - 預期 RED：腳本回報 CSP 值不符且含 `https:`；瀏覽器測試中外站圖片在現行 CSP 下沒有違規事件。
  - 紀錄（RED／GREEN／還原驗證）：

## 3. 收尾

- [ ] 3.1 文件：`docs/api-conventions.md`（匿名端點、`poster-image` 與 `create-event` 限流、並行限制、海報下載失敗只有 `detail`）、部署手冊（升版順序、升版前盤點外站海報並以「待補存筆數 × 2 MB」比對可用磁碟空間、對外連線、容量估算與磁碟監看、張數上限的調整、補存確認與失敗處理、清除海報釋放空間的步驟（先匯出原網址，同一交易內清空 `PosterImageId` 與 `PosterUrl` 再刪除圖片，註明只清 `PosterImageId` 會在重啟後重新下載，以及刪除後空間供重用、歸還磁碟需 `VACUUM FULL`；磁碟使用率的監看門檻，須在寫滿前處理；已寫滿時要先擴充磁碟才能執行 `UPDATE`／`DELETE`）、限流由各副本各自計數、直接修改 `PosterUrl` 時須一併清空 `PosterImageId`、代理後共用來源 IP 時的 `poster-image` 額度、回滾）、`docs/todo/2026-12-24-buyer-ux-followup-todo.md`（CSP 決定更新、Safari 項目不再適用、網址提示一項的現況）；執行 `bash scripts/check-doc-paths.sh`。TDD：N/A，純文件。
  - 紀錄：
- [ ] 3.2 hardener 最終檢查與全套測試：依 `.claude/skills/hardener/SKILL.md` 檢查本次的 Handler、Repository、下載器與背景服務；發現缺口先補 RED 測試。之後後端六個測試專案全跑。真實瀏覽器以經過 nginx 的環境驗證（ESH-006 的補充確認）：買家列表與詳情、海報管理的顯示中／已下架縮圖、建立活動失敗訊息，console 沒有 CSP 違規，圖片請求都是本站網址。
  - 紀錄（hardener 結論、各專案摘要行、瀏覽器驗證結果）：
