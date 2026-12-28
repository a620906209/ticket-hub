## MODIFIED Requirements

### Requirement: 路由頁面延遲載入且路由行為不變
`web/src/router/index.ts` 中，除了 `BuyerLayout` 以外的每一個 route 元件（20 個頁面、`AdminLayout` 與 `PlatformLayout`）MUST 以動態 import 載入，各自成為以該元件為 facade 的獨立 chunk（22 個元件對應 22 個不同 chunk），且都不在 entry chunk 的靜態閉包內。路由的 path、name、meta、redirect 與巢狀結構 SHALL 與 BS-014 的預期樹一致，`beforeEach` 守衛行為 SHALL 不變。

#### Scenario: BS-004 頁面不在 entry 靜態閉包內
- **WHEN** 以正規表示式從 `web/src/router/index.ts` 原始碼取出所有 `import('...')` 的模組路徑，並在 bundle 報告中找出每一個模組所在的 chunk
- **THEN** 取出的路徑恰好 22 個（20 個頁面、`src/layouts/AdminLayout.vue` 與 `src/layouts/PlatformLayout.vue`），每一個都在報告中恰好一個 chunk 內找到；該 chunk 是 dynamic entry（`isDynamicEntry` 為 true），其 `facadeModuleId` 就是該模組，且不在 entry chunk 的靜態 import 遞迴閉包內；22 個模組對應的 chunk 兩兩不同（共 22 個不同的 chunk）

#### Scenario: BS-005 每個延遲載入的 route 元件都能載入
- **WHEN** 在獨立測試檔中以 `vi.resetModules()` 後動態 import `web/src/router/index.ts`，取得尚未導航過的全新 router，走訪 `router.getRoutes()`，對每個 `components.default` 為函式的 route 呼叫並等待（vue-router 導航後會把已解析的元件寫回 route record，所以不得與會導航的測試共用 router 實例）
- **THEN** 這類 route 恰好 22 個，每一個都解析成 `default` 為 Vue 元件物件的模組

#### Scenario: BS-014 路由設定與元件對應不變
- **WHEN** 在 BS-005 的獨立測試檔中，以 `vi.resetModules()` 後取得的全新 router，遞迴走訪 `router.options.routes`，把每個 route 轉成 `{ path, name, meta, redirect, children }`（未設定的欄位以 `undefined` 表示，`children` 依原順序遞迴轉換），與測試內寫死的預期樹做深度相等比對；預期樹為：bundle-splitting 基準（`/` 下 10 個子 route；`/admin` 下 9 個子 route，其中 `''` 為 `redirect: { name: 'admin-venues' }`），加上之後的變更——`/admin` 下的 `organizers` 改為 `redirect: { name: 'platform-organizers' }`、不再有元件與 meta；`/` 下的 `order-result/:id` 改為函式 redirect（導向 `order-detail`，行為見 `buyer-web-ui`）、不再有 name、元件與 meta；新增頂層 `/platform`（`''` 為 `redirect: { name: 'platform-organizers' }`，`organizers` 的 name 為 `platform-organizers`、meta 為 `{ requiresAdmin: true }`；其後的 `posters` 的 name 為 `platform-posters`、`seat-maps` 的 name 為 `platform-seat-maps`、`seat-maps/:seatMapId` 的 name 為 `platform-seat-map-edit`，三者 meta 皆為 `{ requiresAdmin: true }`）；最後為未知網址的 `/:pathMatch(.*)*`（`redirect: { name: 'events' }`）
- **THEN** 
  - 兩者深度相等（任何 path、name、meta、redirect、子 route 數量、順序或父子關係的差異都使比對失敗）；
  - 預期樹中每個有元件的 route，以測試內寫死的「route name（頂層 layout 以 path）→ 元件檔案路徑」對照表，解析出的 `default` 與直接 `import` 該檔案取得的 `default` 為同一物件（共 23 筆：20 個頁面與 3 個 layout；`BuyerLayout` 為靜態元件、直接比對）；
  - 對照表筆數等於預期樹中有元件的 route 數量，不得少比對

#### Scenario: BS-010 守衛與導航行為回歸
- **WHEN** 執行既有的 `router/index.test.ts`（守衛測試）、`App.test.ts`、`layouts/BuyerLayout.test.ts`、`layouts/AdminLayout.test.ts`
- **THEN** 全部通過；除了本次 change 明確修改的行為（審核頁路徑與選單項目），沒有放寬任何斷言（只允許調整等待非同步元件載入的方式）
