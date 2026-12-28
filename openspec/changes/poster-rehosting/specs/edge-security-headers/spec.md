## REMOVED Requirements

### Requirement: CSP 限縮資源來源且禁止嵌入
**Reason**: 海報改由本站提供，不再需要允許外站圖片；原有情境「只有圖片可來自外站」不再成立。
**Migration**: 由「CSP 只允許同源資源且禁止嵌入」取代。

## ADDED Requirements

### Requirement: CSP 只允許同源資源且禁止嵌入
`Content-Security-Policy` 的值 SHALL 為：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`。`script-src` MUST NOT 含 `'unsafe-inline'`、`'unsafe-eval'` 或任何外部來源；`img-src` MUST NOT 允許外站來源；`style-src` 允許 `'unsafe-inline'` 是因為頁面與 Element Plus 以 `style` 屬性設定樣式。

#### Scenario: ESH-005 CSP 值逐字相符
- **WHEN** 請求任一 location 內的路徑（`/`、`/assets/...`、`/api/...`）
- **THEN** `Content-Security-Policy` 標頭值與本 Requirement 所列字串逐字相同

#### Scenario: ESH-006 買家、後台與核銷頁在 CSP 下正常運作
- **WHEN** 在真實瀏覽器以邊界 nginx 所送的 CSP 載入買家端頁面、後台頁面與核銷掃描頁並完成其主要操作
- **THEN** 瀏覽器 console 沒有任何 CSP 違規訊息，頁面功能（含核銷頁相機啟用）正常

#### Scenario: ESH-014 任何資源都不可來自外站
- **WHEN** 請求任一 location 內的路徑，解析 `Content-Security-Policy` 的各個指令
- **THEN** 所有指令都不含 `https:`、`http:`、`*` 或任何主機名稱
