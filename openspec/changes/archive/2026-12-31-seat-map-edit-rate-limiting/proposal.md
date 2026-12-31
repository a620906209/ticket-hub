# Proposal

## Why

建立座位圖有頻率限制，整張修改與設定排的端點沒有。設定排若改掉既有的排，會鎖住使用該座位圖的全部活動到提交為止，期間這些活動的下單都要等待；短時間大量呼叫會放大影響。整張修改 50,000 席在 512Mi／0.5 CPU 下曾量到 21.6 秒，連續呼叫也會占住 API 與資料庫。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「整張修改與排端點沒有限流」。原本不設限制的決定見 ADR 0006，本次改變該決定（ADR 0056）。

## What Changes

- 整張修改（`PUT /api/admin/seatmaps/{seatMapId}/seats`）與設定排（`PATCH /api/admin/seatmaps/{seatMapId}/rows`）加上頻率限制：每位平台管理員 60 秒內合計 10 次，超過回 429。
- 額度可用設定調整，設定錯誤時應用程式無法啟動。
- 編輯頁遇到 429 時顯示「請求過於頻繁，請稍後再試」，保留未儲存的變更。

不包含：查詢端點、建立座位圖的既有限制、跨 API 實例共用計數、縮短單次修改的鎖定時間。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `api-rate-limiting`：新增編輯座位圖端點的頻率限制與其設定規則。
- `admin-web-ui`：「平台管理員可在介面編輯座位圖與排」補上回應 429 時的行為。

規模：2 個 capability、7 項 task，未超過拆分門檻，不拆分。

## Impact

- 後端：`SeatMapsController`、限流註冊與啟動驗證、新的設定類別、`appsettings.json`。
- 前端：`SeatMapEditPage.vue`。
- 測試環境：`TestHostConfiguration.cs`、`deploy/docker-compose.real-backend.yml` 放寬額度。
- 文件：`docs/api-conventions.md`。
- 資料庫：不修改。
