## Why

「未收到結果」的訊息目前只用假回應測試。真實後端停止回應或閘道回 504 時，瀏覽器畫面是否正確、訂單與票券是否一致，都還沒驗證。人工執行一輪要登入多個帳號、暫停後端並等待多次逾時，很難每次重做。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「真實測試」的四個未完成項目。

## What Changes

- 新增一個指令，建立用完即刪的獨立環境（正式映像、真實 API、PostgreSQL、Redis），以真實瀏覽器執行四組測試：
  1. **逾時**：後端停止回應時，下單、付款、取消，以及其他 11 個操作。
  2. **閘道 504**：經未改動的正式 nginx 設定，下單、付款、取消。
  3. **重新查詢期間**：`BW-ORDER-UNKNOWN-025`～`028`。
  4. **海報下架**：平台管理員下架與恢復，買家端跟著隱藏與重現。
- 可以只執行其中一組。
- 執行指令本身有自我測試，納入 CI；四組瀏覽器測試不進 CI。

不在範圍內：

- 修改產品程式碼。測試發現的產品問題另立待辦。
- 座位圖編輯、海報下架／恢復請求本身、審核的駁回與停權、建立場館後第二段座位圖失敗的結果不明。
- 下架後圖檔網址回 404（已有整合測試）與外站海報下載。
- 以相機掃描票券；核銷用手動輸入 Ticket ID。

## Capabilities

### New Capabilities

- `real-backend-timeout-verification`：以真實後端與瀏覽器驗證結果不明與海報下架的測試工具。

### Modified Capabilities

無。

## Impact

- 新增：執行腳本與自我測試、compose 檔、延長逾時的 nginx 設定、Playwright 設定與測試。
- 修改：`web/package.json`、`web/vite.config.ts`、`web/tsconfig.browser.json`、CI 的 docs 與 frontend job、README、來源待辦。
- API、資料庫結構、正式映像與部署設定不變。
- 首次執行可能需要從網路取得基底映像與套件。
- 規模：1 個 capability、20 項 task，未達拆分門檻，不拆分。
