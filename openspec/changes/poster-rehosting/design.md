## Context

- `Event.PosterUrl` 由建構子指定、沒有修改端點；後端只檢查長度與空字元。後端目前沒有任何對外 HTTP 呼叫、檔案儲存或靜態檔機制。
- 公開查詢（`GetEventsHandler`，含 `GetEventById`）讀 `Event.PublicPosterUrl`，經 `query-cache:events:list:v4` 快取 30 秒。
- API 在 K8s 為 2 個副本、每個記憶體上限 512Mi、連線池 25；沒有共用磁碟。
- 專案的 ImageSharp（驗證碼用）有已接受風險的弱點，列在 `.security/vulnerability-allowlist.txt`。

## Goals / Non-Goals

**Goals**：買家只從本站取得海報；下載不成為攻擊內部網路的途徑；仍可下載且合規的既有海報不需人工重填；可安全回滾。

**Non-Goals**：檔案上傳、更換海報、縮圖與轉檔、CDN、圖片尺寸（像素）限制、清理機制（活動沒有刪除功能，圖片不會成為孤兒）。

## Decisions

1. **圖片存 PostgreSQL**：新資料表 `PosterImages`（`Id`、`Content` bytea、`ContentType` varchar(20)、`CreatedAtUtc`）與 `Events.PosterImageId`（可為 null、唯一、外鍵 Restrict）。多個副本可共用、與活動同一筆交易提交、隨資料庫備份。未採用：本機 volume（多副本不共用）、物件儲存（要新增基礎設施與憑證）。獨立資料表讓活動查詢不會載入圖片內容。以 Repository 介面存取，日後可換成物件儲存。
2. **建立活動時同步下載**：成功或失敗當場就知道，不需要「處理中」狀態；下載在場館與座位圖檢查之後、`BeginTransactionAsync` 之前。10 秒上限遠低於 nginx 60 秒與前端 90 秒。未採用：背景下載（主辦方事後才發現失敗，且沒有修改海報的功能可補救）。
3. **上限 2 MB**：列表一頁最多 20 張，更大的圖會拖慢買家頁面，也會壓迫 512Mi 的記憶體。
4. **只比對檔頭，不解碼**：不以有弱點的 ImageSharp 處理不可信內容。內容可能是檔頭正確但損壞的圖，瀏覽器會顯示載入失敗，既有畫面已處理。SVG 可夾帶指令，不支援；GIF 未支援以維持範圍最小。回應的 `nosniff` 由邊界 nginx 附加（`/api/` 已 include `security-headers.conf`），API 不重複送。
5. **SSRF 防護在連線層**：
   - 單例 `HttpClient` 加自訂 `SocketsHttpHandler`：`AllowAutoRedirect=false`、`UseProxy=false`、`UseCookies=false`、`ActivityHeadersPropagator=null`、不自動解壓縮、要求 `Accept-Encoding: identity`，帶固定的通用 `User-Agent`（部分圖床拒絕沒有此標頭的請求）。不用 `IHttpClientFactory`：其預設日誌會記錄網址。
   - `ConnectCallback` 解析主機名稱一次，濾除非公開位址後，直接對剩下的位址連線；憑證仍以主機名稱驗證。如此不存在「檢查後又重新解析」的空窗。連線池重用的連線在建立時已檢查過。
   - IPv4 排除：`0/8`、`10/8`、`100.64/10`、`127/8`、`169.254/16`、`172.16/12`、`192.0.0/24`、`192.0.2/24`、`192.88.99/24`、`192.168/16`、`198.18/15`、`198.51.100/24`、`203.0.113/24`、`224/4`、`240/4`。IPv6 只允許 `2000::/3`，再排除 `2001::/23`、`2001:db8::/32`、`2002::/16`、`3fff::/20`；IPv4-mapped 位址先轉回 IPv4 再判斷。
   - 只允許 443：避免被用來掃描他人主機或本站自己公開位址上的其他服務。
   - 轉址手動處理，每次重新套用網址規則；相對轉址以目前網址解析。
   - 所有網路類失敗與被拒絕的位址都回同一段說明，不讓呼叫者藉訊息探測內部網路。回應時間仍可能有差異，接受此風險：呼叫者須為已核准的主辦方。
6. **介面歸類**：`IPosterImageRepository` 放 `Domain`。`IPosterImageDownloader` 放 `Application/Common/Interfaces`：它只負責「把網址變成位元組」，換掉實作不影響業務規則。格式與大小規則放 `Domain` 的 `PosterImage` 建立方法；網址規則放 `Domain` 的單一型別，供驗證、下載（轉址）、公開網址與補存共用。上限由下載器的呼叫端傳入，不在兩處各寫一次。
7. **公開網址由 Application 組成**：`/api/posters/{id}` 是路由知識，不放 `Domain`；移除 `Event.PublicPosterUrl`，改由 Application 的單一方法計算，`GetEventsHandler`（套用下架）與 `GetPostersHandler`（不套用）共用。資料庫中不符規則的舊值（`http://`、`//` 等）視同沒有可顯示的海報。
8. **不升快取版本**：`posterUrl` 型別不變，欄位與順序也不變，不符合升版條件；升 v5 只能縮短至多 30 秒的過渡。升版後最多 30 秒內快取仍可能有外站網址，web 已升版時圖片被 CSP 擋下並依既有規則隱藏，尚未升版時照常顯示；到期後自行正確。補存也不清除快取，理由相同。
9. **圖片端點的快取**：`private` 避免共用代理留存已下架的圖；瀏覽器內最多保留 5 分鐘，但頁面在約 30 秒後就不再引用它。`ETag` 用圖片 Id（內容不可變）。`304` 前仍檢查是否下架，只查中繼資料。
10. **圖片端點的限流**：新政策 `poster-image`（`PosterImageRateLimiting`，預設 600 次／60 秒），不共用 `public-read` 的 120 次，因為一頁列表就會讀 20 張。另以 `GlobalLimiter` 的並行限制器控制同時處理數：只對帶有標記屬性的端點回傳並行分區，其他端點為 `NoLimiter`。8 個 × 2 MB 讓記憶體與連線池（25）都有餘裕；nginx 會緩衝回應，慢速用戶端不會長時間占用名額。並行限制先於 IP 額度取得，超過額度的請求也會先短暫排隊再被拒絕，因立即釋放而影響有限。直接暴露 API 而不經 nginx 時，慢速用戶端可占滿名額，但只影響海報。
11. **補存以背景服務執行一次**：比照既有背景服務，`Testing` 環境不註冊。查詢 `PosterImageId` 為 null 且網址為外站者，依 `CreatedAtUtc` 新到舊逐一處理：下載（交易外）→ 開交易、`GetForUpdateAsync` 鎖活動、確認仍未存且網址與下載時相同（已變更或清空則不存，記為失敗，下次啟動再試）→ 寫入圖片與 `PosterImageId` → 提交。不用分散式鎖：重複下載無害，活動列鎖保證只存一份。未採用：手動腳本（下載規則只存在於 C#）、管理頁按鈕（範圍較大）。永久失效的來源每次啟動都會再試一次，成本是一次請求。
12. **管理頁縮圖**：`<img>` 不能帶登入資訊，已下架且 `imageUrl` 以 `/api/posters/` 開頭的海報用 `requestBlob` 取得後轉成 `blob:` 網址（CSP 已允許），重新載入或離開時釋放；其他的直接用 `imageUrl`，保留延遲載入。以前綴判別即可，不另加欄位；主辦方自行填 `/api/posters/...` 當站內路徑時，下架後縮圖會顯示無法載入，不影響操作。
13. **ESH-006 改為自動化**：先前的核准例外以「專案引入無頭瀏覽器測試」為解除條件，`web/browser-tests` 已具備。測試站台的 preview 從 `deploy/nginx/security-headers.conf` 讀出 CSP 原字串附加到回應，不另抄一份；nginx 確實送出該字串由 ESH-005 驗證。3.2 再以經過 nginx 的真實瀏覽器確認一次。因此本 change 不需要例外。
14. **寫入端的上限**：活動與圖片都不能刪除，因此同時限制頻率與總量。
    - 新政策 `create-event`（`CreateEventRateLimiting`，預設 10 次／60 秒，依 `OrganizerId` 分區），比照 `create-seat-map`，避免單一主辦方長時間占滿 4 個下載名額；短時間的占用仍可能發生，其他主辦方會收到可重試的說明，接受此風險。
    - 張數上限（`PosterImageStorage:MaxImagesPerOrganizer`，預設 100 張，最多約 200 MB）在場館與座位圖檢查之後、下載之前以 Repository 計數。不加鎖：超出量受限流限制。用張數而非位元組，主辦方較容易理解。限流由各實例各自計數（專案既有做法），2 個副本時實際額度最多約為設定值的 2 倍。
    - 主辦方須經平台核准，因此不另設全站上限；資料庫磁碟用量的監看寫進部署手冊。用 `409` 而非 `400`：請求內容合法，是目前狀態不允許。
    - 三項設定與 `PosterImageRateLimiting` 都須在啟動時驗證；既有 `AddOptions().ValidateDataAnnotations()` 本身是延遲驗證，要以測試確認啟動失敗，必要時加 `ValidateOnStart`。

## 跨模組慣例對照

| 項目 | 對照 |
|---|---|
| 認證 | `GET /api/posters/{imageId}` 匿名，新增為 §1 匿名端點清單的一項；管理端點沿用 `AdminOnly` |
| 錯誤格式 | 沿用 `Validation`（400）、`NotFound`（404）與 `Conflict`（409，張數已達上限），不新增 `ErrorType`。網址格式由 Validator 檢查，含 `errors`；下載失敗、過大、格式不符由 Handler 判斷，依 `api-error-responses` 只有 `detail`，前端顯示 `detail` |
| 限流 | 429 沿用共用的 `OnRejected`；並行限制器沒有 `Retry-After` 可得，符合「若可得」。文件補上 `poster-image`、`create-event` 與並行限制 |
| 命名 | `CreatedAtUtc` 依時間欄位規則；`imageUrl` 為 camelCase |
| 列表端點 | `GET /api/admin/posters` 分頁規則不變 |
| 二進位回應 | 比照既有 `qr-code` 端點以檔案結果回傳 |

`docs/api-conventions.md` 同步更新。

## 安全確認

- **輸入驗證**：`CreateEventRequestValidator`（格式）與下載器（位址、轉址、大小、逾時）、`PosterImage`（內容）。沒有拼接 SQL 或指令。
- **資料庫**：EF Core 參數化；沒有 N+1；活動與清單查詢都不載入圖片內容。
- **權限**：建立活動沿用 `RequireOrganizerContext`；管理圖片端點 `AdminOnly`；匿名端點只回傳未下架活動的圖片，Id 為隨機 Guid。
- **外部呼叫**：見決策 5。
- **前端**：網址仍以純文字顯示；圖片只來自本站。管理員圖片端點經共用的 `requestBlob` 帶 Auth Header；公開圖片不需要。
- **日誌**：只記失敗類別與活動 Id，不記網址（可能含簽章參數）。

## Risks / Trade-offs

- [來源暫時故障會擋住建立活動] → 說明可稍後再試，或先不填海報；但日後不能補填，因為沒有修改海報的功能。
- [圖床防盜連或封鎖伺服器位址] → 說明為無法下載，主辦方改用其他圖床。
- [資料庫變大] → 每張最多 2 MB；K8s 範例 PVC 為 1Gi，約可放 400 張最大尺寸的海報；以決策 14 限制單一主辦方，並在部署手冊寫明容量估算、監看與清除步驟。清除時 MUST 同時清空 `PosterImageId` 與 `PosterUrl`（先匯出原網址留存）再刪除圖片；只清 `PosterImageId` 會在下次啟動時被補存重新下載。
- [既有海報超過 2 MB、格式不支援或圖床拒絕伺服器] → 升版後持續不顯示，且沒有修改海報的功能；部署手冊提供升版前盤點外站海報的查詢，以及失敗者的處理方式。
- [內部主機使用公開位址] → 位址規則擋不到；範例環境沒有這種主機，部署手冊註明可另以網路政策限制對外連線。
- [惡意的高像素圖片] → 只影響瀏覽器，與改版前相同；可由管理員下架。
- [必須經由代理才能對外的環境] → 不支援，寫進部署手冊。
- [補存完成前買家看不到舊海報] → 每張最多 10 秒，管理頁會標示尚未儲存。

## Migration Plan

1. 套用 migration `AddPosterImages`（只新增資料表與可為 null 的欄位，舊版可繼續運作）。
2. 部署 API，確認可對外連線 DNS 與 443；等補存完成的日誌出現，依失敗數量處理。
3. 部署 web（CSP 移除 `https:`）。順序相反時，只是海報暫時不顯示。
4. 舊版 API 在補存之後建立的活動不會被存到，所有舊版停止後再重啟一次 API。

回滾：API 與 web 都退回前一版即可，退回後刪除 `query-cache:events:list:v4` 或等待 30 秒，海報即恢復；原始網址一直保留（依部署手冊人工清除者除外），不需退回 migration；只退回 API 而不退回 web，海報會被 CSP 擋下。再次升版後，期間建立的活動由補存處理。

## Open Questions

無。
