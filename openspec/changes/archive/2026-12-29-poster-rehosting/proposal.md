## Why

買家目前直接向主辦方填的外站圖床讀取海報：買家的 IP 會外流給第三方，圖床可在審核後換圖或失效，內容安全政策也因此必須允許任何 `https:` 圖片。產品負責人於 2026-12-28 同意改為把海報存一份到本站。

## What Changes

- 建立活動時若填外站海報網址，系統下載該圖片、檢查格式與大小後存到本站；無法取得或不合規定時不建立活動，並說明原因。
- 買家只從本站讀海報：公開查詢的 `posterUrl` 改為本站網址；下架期間圖片端點也不提供該圖片。
- 既有活動的外站海報由新版啟動後自動補存；補存成功之前，買家看到的是沒有海報的樣式。
- 建立活動加上以主辦方計算的限流（規格寫在 `poster-image-hosting`），每個主辦方存到本站的海報預設最多 100 張。
- 後端開始檢查海報網址格式，並拒絕指定 443 以外連接埠的網址。
- 海報管理頁改用本站圖片當縮圖，仍顯示原始網址；尚未存到本站的海報會標示出來。
- **BREAKING**（部署設定）：內容安全政策的 `img-src` 移除 `https:`；API 需要能對外連線（DNS 與 443）。

不在範圍內：檔案上傳、更換既有活動的海報、縮圖或轉檔、主辦方檢視下架原因。

## Capabilities

### New Capabilities

- `poster-image-hosting`：下載、檢查、儲存、提供海報圖片，以及補存既有海報。

### Modified Capabilities

- `event-poster-takedown`：公開網址的定義、管理清單新增圖片網址。
- `edge-security-headers`：CSP 移除外站圖片。
- `admin-web-ui`：縮圖來源、未儲存提示、網址格式提示。
- `organizer-management`：管理員查看停權主辦方資料的例外加入圖片端點。
- `query-caching`：說明升版與回滾期間共用快取 key 時的海報網址。

## Impact

- 後端：新增 `PosterImage` Entity、Repository、下載器、兩個圖片端點、補存背景服務、migration（新增資料表與 `Events.PosterImageId`）。不新增套件。
- API 契約：`posterUrl` 型別不變、值改為本站路徑；`GET /api/admin/posters` 新增 `imageUrl`；新增 `GET /api/posters/{imageId}` 與 `GET /api/admin/posters/{eventId}/image`。
- 前端：海報管理頁、建立活動頁；買家頁面不需修改。
- 部署：nginx CSP、`scripts/verify-edge-headers.sh`、部署手冊；資料庫容量每張海報最多增加 2 MB。
- 顆粒度：影響 6 個 capability，超過 3 個。不拆分的理由：「公開網址改為本站」與「CSP 移除外站」必須一起交付，否則買家看不到海報或政策仍然寬鬆；`admin-web-ui` 是同一變更的顯示面，`organizer-management` 與 `query-caching` 只各改一段敘述；任務共 12 項。
