## MODIFIED Requirements

### Requirement: 平台管理員可透過介面下架與恢復海報
系統 SHALL 在 `/platform/posters` 提供「海報管理」頁，列出 `GET /api/admin/posters` 回傳的活動。頁首 SHALL 固定顯示用途說明：「下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售出的票券不受影響；買家會看到沒有海報的樣式，之後可以恢復顯示。」

每列 SHALL 顯示海報縮圖、活動名稱、主辦方名稱、活動時間、海報網址與狀態（「顯示中」或「已下架」）；已下架者另顯示下架時間、操作者與原因。縮圖 SHALL 只從本站讀取，MUST NOT 以原始的外站網址載入：已下架且 `imageUrl` 以 `/api/posters/` 開頭的海報以管理員身分讀取，其他海報（顯示中者，以及已下架的站內路徑海報）直接以 `imageUrl` 顯示。縮圖載入失敗時 SHALL 顯示「圖片無法載入」；`imageUrl` 為 null 時 SHALL 顯示「圖片沒有存到本站，買家看不到」，MUST NOT 發出圖片請求。直接以圖片元素載入的縮圖 MUST NOT 送出 `Referer`。海報網址 SHALL 只以純文字顯示，MUST NOT 作為連結；所有內容 MUST NOT 以 HTML 解析。

顯示中的列 SHALL 提供「下架海報」：開啟對話框，顯示活動名稱與上述用途說明，並要求填寫原因；原因去除空白後為空時 MUST NOT 送出。已下架的列 SHALL 提供「恢復顯示」：先以對話框確認活動名稱與「買家會重新看到這張海報」。請求進行中 MUST NOT 能重複送出。

成功後 SHALL 顯示結果並重新查詢目前頁。回應 `409` 或 `404` 時 SHALL 顯示原因、關閉對話框並重新查詢；其他失敗時 SHALL 顯示原因並保留對話框與已填的原因。清單超過一頁時 SHALL 提供分頁；查詢失敗時 SHALL 顯示錯誤與「重試」，MUST NOT 顯示空清單的文字；沒有資料時顯示「目前沒有設定海報的活動。」。較早送出的查詢較晚回應時，MUST NOT 覆蓋較新的結果。

#### Scenario: AWU-POSTER-001 顯示清單與用途說明
- **WHEN** `Admin` 開啟 `/platform/posters`，清單有顯示中與已下架的活動各一
- **THEN** 頁首顯示完整用途說明；兩列顯示各自的活動、主辦方、時間、網址與狀態；已下架者另顯示下架時間、操作者與原因，按鈕為「恢復顯示」，顯示中者按鈕為「下架海報」

#### Scenario: AWU-POSTER-002 下架海報
- **WHEN** `Admin` 點「下架海報」、填寫原因並確認
- **THEN** 對話框含活動名稱與用途說明；以該活動 Id 與原因呼叫下架 API 一次，成功後對話框關閉、重新查詢目前頁，該列狀態變為「已下架」

#### Scenario: AWU-POSTER-003 未填原因
- **WHEN** `Admin` 在下架對話框的原因留空或只輸入空白後確認
- **THEN** 顯示必填提示，不呼叫下架 API

#### Scenario: AWU-POSTER-004 恢復顯示
- **WHEN** `Admin` 點「恢復顯示」並確認；另一次點「恢復顯示」後取消
- **THEN** 確認時呼叫恢復 API 一次並重新查詢；取消時不呼叫

#### Scenario: AWU-POSTER-005 狀態已改變或活動不存在
- **WHEN** 下架或恢復的請求回 `409`；另一次回 `404`
- **THEN** 顯示後端回傳的原因，對話框關閉並重新查詢目前頁

#### Scenario: AWU-POSTER-006 其他失敗保留輸入
- **WHEN** 下架的請求回 `500`
- **THEN** 顯示失敗原因，對話框維持開啟且原因保留，可再次送出

#### Scenario: AWU-POSTER-007 縮圖載入失敗
- **WHEN** 某列的海報圖片載入失敗
- **THEN** 該列顯示「圖片無法載入」，網址與操作按鈕仍可使用，其他列不受影響

#### Scenario: AWU-POSTER-008 網址不可執行
- **WHEN** 某活動的海報網址為 `javascript:alert(1)`，活動名稱與原因含 HTML 標籤
- **THEN** 三者皆以原文顯示，頁面沒有以該網址為 `href` 的元素，也沒有產生對應的 HTML 元素

#### Scenario: AWU-POSTER-009 分頁與過期回應
- **WHEN** 清單有 25 筆，`Admin` 換到第 2 頁後，第 1 頁較早的查詢才回應
- **THEN** 清單維持第 2 頁的內容

#### Scenario: AWU-POSTER-010 清單查詢失敗與空清單
- **WHEN** 清單查詢失敗後按「重試」，第二次回傳空清單
- **THEN** 失敗時顯示錯誤與「重試」且不顯示空清單文字；重試後顯示「目前沒有設定海報的活動。」

#### Scenario: AWU-POSTER-011 窄螢幕可操作
- **WHEN** 在瀏覽器中以寬 320 CSS px 開啟頁面並開啟下架對話框，清單含 500 字元無斷點的網址
- **THEN** 頁面沒有水平捲軸（清單可在自身容器內橫向捲動），對話框不超出視窗且原因欄位與按鈕可操作

#### Scenario: AWU-POSTER-012 尚未存到本站
- **WHEN** 清單中某活動的 `imageUrl` 為 null
- **THEN** 該列顯示「圖片沒有存到本站，買家看不到」，沒有圖片元素，網址與操作按鈕仍可使用

#### Scenario: AWU-POSTER-013 已下架的縮圖
- **WHEN** 清單有已下架且存到本站的海報與顯示中的海報
- **THEN** 前者帶登入資訊呼叫管理員圖片端點並顯示取得的圖片；後者以公開的圖片網址顯示；兩者的圖片來源都不是原始網址

#### Scenario: AWU-POSTER-014 離開或重新載入時的縮圖
- **WHEN** 已下架的縮圖讀取中時重新載入清單，之後離開頁面
- **THEN** 較早讀取的結果不覆蓋新清單，已取得的圖片資源都被釋放

#### Scenario: AWU-POSTER-015 已下架的站內路徑海報
- **WHEN** 清單有已下架且 `imageUrl` 為 `/posters/a.jpg` 的海報
- **THEN** 縮圖直接以 `/posters/a.jpg` 顯示，沒有呼叫管理員圖片端點

### Requirement: 海報網址的格式提示

建立活動表單的海報網址有填寫時，去除前後空白後 SHALL 為 `https://` 開頭（不分大小寫）、其後緊接主機名稱、不含帳號密碼且可解析的網址，或以單一 `/` 開頭且第二個字元不是 `\` 的站內路徑；不符合時系統 SHALL 在該欄位顯示「海報網址須以 https:// 開頭」，MUST NOT 送出建立請求。外站網址指定 443 以外的連接埠時 SHALL 改為顯示「海報網址不可指定連接埠」，同樣不送出。欄位旁 SHALL 說明「圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB 以下。」後端回應海報無法下載、不合規定或張數已達上限時，SHALL 顯示後端的說明並保留已填內容；回應 `429` 時 SHALL 顯示「請求過於頻繁，請稍後再試」並保留已填內容。只含空白視為未填寫。送出的值 SHALL 為去除前後空白後的值。

#### Scenario: AWU-POSTER-URL-001 不接受的網址
- **WHEN** 海報網址為 `http://example.com/a.jpg`、`//example.com/a.jpg`、`example.com/a.jpg`、`https:///a.jpg`、`https://`、`/\example.com/a.jpg`、`https://example.com:abc/a.jpg`、`https://user@example.com/a.jpg` 或在主機名稱前同時帶帳號與密碼的 `https://` 網址（帳號 `user`、密碼 `pass`、主機 `example.com`、路徑 `/a.jpg`），按下送出
- **THEN** 欄位顯示「海報網址須以 https:// 開頭」，沒有送出建立請求

#### Scenario: AWU-POSTER-URL-002 接受的網址
- **WHEN** 海報網址為前後含空白的 `https://example.com/a.jpg`、`HTTPS://example.com/a.jpg`、`/posters/a.jpg`、只含空白，或未填寫，其餘欄位合法，按下送出
- **THEN** 建立請求送出，海報網址為去除空白後的值；未填寫或只含空白時請求不帶海報網址

#### Scenario: AWU-POSTER-URL-003 指定連接埠
- **WHEN** 海報網址分別為 `https://example.com:8443/a.jpg` 與 `https://example.com:443/a.jpg`，其餘欄位合法，按下送出
- **THEN** 前者顯示「海報網址不可指定連接埠」且沒有送出；後者送出

#### Scenario: AWU-POSTER-URL-004 圖片說明與後端拒絕
- **WHEN** 開啟建立活動表單，填寫外站海報網址並送出，後端回 `400` 與說明「海報檔案不可超過 2 MB。」
- **THEN** 欄位旁有圖片規定的說明；送出後顯示該說明，已填的內容保留，可修改後再次送出

#### Scenario: AWU-POSTER-URL-005 建立活動過於頻繁
- **WHEN** 送出建立活動，後端回 `429` 且沒有說明文字
- **THEN** 顯示「請求過於頻繁，請稍後再試」，已填的內容保留，可再次送出
