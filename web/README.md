# web — 售票平台前端

Vue 3（Composition API + `<script setup>`）+ TypeScript + Vite。跟後端一樣跑在 Docker Compose 裡，本機不需要安裝 Node.js。

## 啟動

在專案根目錄（`docker-compose.yml` 所在位置）執行：

```
docker compose up -d web
```

`web` service 會先在容器內執行 `npm install`（`node_modules` 是 named volume，不透過 bind mount），再啟動 Vite dev server。啟動後開啟 `http://localhost:${WEB_HOST_PORT:-5173}`。

原始碼以 bind mount 掛載，修改 `web/src` 底下的檔案會觸發 Vite HMR，不需要重啟容器。若修改了 `package.json`（新增套件），容器需要重啟一次讓 entrypoint 重新執行 `npm install`：

```
docker compose restart web
```

## 型別產生（`generate:api-types`）

`src/types/api.generated.ts` 是用 `openapi-typescript` 從後端的 OpenAPI 文件產生的，**禁止手動編輯**（下次重新產生會整檔覆蓋）。此檔案進版控，不是 build 產出物。

後端 Request DTO 有變動時，需要在 `web` 容器內重新產生（容器對容器連線，用 compose service name `api`，不是 `localhost`）：

```
docker compose up -d web api
docker compose exec web npm run generate:api-types
```

**已知限制**：`openapi-typescript` 只能反推出 Request 型別，後端 Controller 都用 `IActionResult` 回傳，Response 的 schema 反推不出來。Response DTO（`EventSummary`、`MemberProfile`、`OrderSummary` 等）改放在 `src/types/apiResponses.ts`，手寫維護——後端這幾個 DTO 改欄位時，這個檔案不會在編譯期自動抓到，需要開發者自行對照修改。

## 測試

```
docker compose exec web npm run test
```

主要是 Vitest 單元測試（`src/api/`、`src/stores/`、`src/router/`），涵蓋 API client、auth store、路由守衛的邏輯正確性；另外 `src/pages/admin/EventListPage.test.ts` 是目前唯一一個元件測試（`@vue/test-utils` 掛載，`ElSelect`／`ElDatePicker` 用 stub 取代，因為 popper + teleport 在 jsdom 下不好模擬），涵蓋建立活動表單場館/座位圖下拉選單的連動與過期回應防護邏輯。jsdom 沒有版面計算，窄螢幕溢出、換行、實際套用的顏色由下方的版面測試驗證；其餘畫面呈現與導頁行為仍要手動在瀏覽器驗證。

### 版面測試（Playwright）

`browser-tests/` 以真實 Chromium 量測版面，後端 API 全部以假資料代替，不需要啟動 compose 服務。web 容器是 alpine，Playwright 的瀏覽器無法在其中執行，所以在本機的 `web` 目錄執行（需要 Node.js 22 以上）：

```bash
npm ci
npx playwright install chromium   # 第一次執行，或 @playwright/test 升版後
npm run test:browser
```

## 其他指令

```
docker compose exec web npm run lint    # ESLint
docker compose exec web npm run build   # production build 健檢（vue-tsc + vite build）
```

## 已知限制

- 沒有串接後端的 E2E 測試（版面測試使用假 API），購票全流程只能靠瀏覽器手動驗證（見上方「測試」）。
- 首輪 `ticketing-web-ui` 時的兩個限制都已補齊：買家「我的訂單」列表／明細已串接 `GET /api/orders`、`GET /api/orders/{id}`（`src/api/orders.ts`）；Admin 場館／座位圖列表已串接真實查詢，建立活動表單改用下拉選單（`admin-venue-seatmap-query`）。歷史脈絡見 `openspec/changes/archive/2026-08-18-ticketing-web-ui/design.md`。
