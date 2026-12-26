## MODIFIED Requirements

### Requirement: CSP 限縮資源來源且禁止嵌入
`Content-Security-Policy` 的值 SHALL 為：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`。`script-src` MUST NOT 含 `'unsafe-inline'`、`'unsafe-eval'` 或任何外部來源；`img-src` 允許任何 `https:` 來源以顯示主辦方指定的外站海報，MUST NOT 允許 `http:` 來源；`style-src` 允許 `'unsafe-inline'` 的理由與限制見 design.md。

#### Scenario: ESH-005 CSP 值逐字相符
- **WHEN** 請求任一 location 內的路徑（`/`、`/assets/...`、`/api/...`）
- **THEN** `Content-Security-Policy` 標頭值與本 Requirement 所列字串逐字相同

#### Scenario: ESH-006 買家、後台與核銷頁在 CSP 下正常運作
- **WHEN** 在真實瀏覽器經邊界 nginx 載入買家端頁面、後台頁面與核銷掃描頁並完成其主要操作
- **THEN** 瀏覽器 console 沒有任何 CSP 違規訊息，頁面功能（含核銷頁相機啟用）正常

#### Scenario: ESH-014 只有圖片可來自外站
- **WHEN** 請求任一 location 內的路徑，解析 `Content-Security-Policy` 的各個指令
- **THEN** `img-src` 含 `https:`，不含 `http:` 與 `*`；其他指令都不含 `https:`、`http:`、`*`
