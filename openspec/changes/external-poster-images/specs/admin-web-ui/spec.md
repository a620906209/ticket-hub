## ADDED Requirements

### Requirement: 海報網址的格式提示

建立活動表單的海報網址有填寫時，去除前後空白後 SHALL 為 `https://` 開頭（不分大小寫）、其後緊接主機名稱、不含帳號密碼且可解析的網址，或以單一 `/` 開頭且第二個字元不是 `\` 的站內路徑；不符合時系統 SHALL 在該欄位顯示「海報網址須以 https:// 開頭」，MUST NOT 送出建立請求。只含空白視為未填寫。送出的值 SHALL 為去除前後空白後的值。

#### Scenario: AWU-POSTER-URL-001 不接受的網址
- **WHEN** 海報網址為 `http://example.com/a.jpg`、`//example.com/a.jpg`、`example.com/a.jpg`、`https:///a.jpg`、`https://`、`/\example.com/a.jpg`、`https://example.com:abc/a.jpg`、`https://user@example.com/a.jpg` 或在主機名稱前同時帶帳號與密碼的 `https://` 網址（帳號 `user`、密碼 `pass`、主機 `example.com`、路徑 `/a.jpg`），按下送出
- **THEN** 欄位顯示「海報網址須以 https:// 開頭」，沒有送出建立請求

#### Scenario: AWU-POSTER-URL-002 接受的網址
- **WHEN** 海報網址為前後含空白的 `https://example.com/a.jpg`、`HTTPS://example.com/a.jpg`、`/posters/a.jpg`、只含空白，或未填寫，其餘欄位合法，按下送出
- **THEN** 建立請求送出，海報網址為去除空白後的值；未填寫或只含空白時請求不帶海報網址
