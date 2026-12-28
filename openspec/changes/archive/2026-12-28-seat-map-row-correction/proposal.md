## Why

使用中的座位圖補上排之後就無法再改，填錯一個排號只能另建整張座位圖。產品負責人於 2026-12-28 同意放寬：某一排還沒有任何訂單或保留座位時，平台管理員可以修改該排的排號，每次修改留下紀錄。

## What Changes

- 使用中的座位圖，已有排的座位也能改排，條件是該排（同分區、同排號）在所有活動中都沒有出現在任何訂單裡；一有訂單就鎖住整排。
- 判斷與下單同時發生時，結果等同先後執行，不會改到已有訂單的排。
- 改掉既有的排時，若該座位圖的活動正有下單、加入排隊等操作進行中，會立即回 `409` 請管理員稍後再試，不排隊等待；只補空白的排不受影響。
- 每次以排端點修改（補上或改掉）都寫入新的紀錄表：操作者、時間、修改前後的排、座位編號。
- 座位圖明細標示每席的排是否已鎖住；編輯頁據此開放或鎖住欄位，並更新說明文字與確認對話框。

## Capabilities

### New Capabilities

（無）

### Modified Capabilities

- `seat-map-editing`：排端點的規則、明細欄位、並發保證、修改紀錄。
- `admin-web-ui`：座位圖清單的狀態文字與編輯頁。
- `request-body-limits`：端點描述由「補上排」改為「設定排」，上限不變。

## Impact

- 後端：`SeatMap.FillRows` 改為可改排、新增 `SeatMapRowChange` Entity 與 migration、`FillSeatMapRows` 用例改名為 `UpdateSeatMapRows`（路由不變）、`IEventRepository` 與 `IOrderRepository` 各新增一個查詢、明細 DTO 新增欄位。
- 前端：`seatMapEdit.ts`、編輯頁與兩個子元件、清單頁、API 型別。
- 部署：先套用 migration 再部署新版。
- 文件：`docs/todo/2026-11-02-deployment-prerequisites.md`、`docs/todo/2026-12-24-buyer-ux-followup-todo.md`。
- 顆粒度：三個 capability、11 項 task，不需拆分。
