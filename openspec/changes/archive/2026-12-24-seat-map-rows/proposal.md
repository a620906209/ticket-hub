## Why

活動詳情頁把一個分區的座位依號碼平鋪，350 席連成一片，看不出第幾排；分區標題只有「A 區」，價格在另一欄的票種表，剩餘席數完全沒有。買家要先往返比對才知道該看哪一區。

來源：`docs/todo/2026-12-22-buyer-purchase-ux-todo.md` 第 4 項。

## What Changes

- 座位樣板新增選填的「排」（`RowLabel`），資料庫加一個可為 null 的欄位。
- 建立座位圖 API 每席可選填 `rowLabel`；座位圖明細與活動座位查詢 API 每席多回傳 `rowLabel`。
- 後台座位圖編輯：批次產生可填「每排座位數」，自動編成第 1、2、3…排；手動新增可填排。
- 活動詳情頁：有排的座位依排分組並顯示排標籤；分區標題顯示價格與剩餘席數，可展開與收合。

只新增選填輸入與回應欄位，不是破壞性變更。既有座位圖沒有排，維持平鋪。

## 規格決定（Hank 授權先採推薦方案）

完整理由見 design.md。

| 決定 | 選擇 | 其他選項 |
| --- | --- | --- |
| 排的意義 | 只描述位置；座號在分區內仍不可重複 | 排＋座號共同作為座位身分 |
| 後台輸入排 | 批次填「每排座位數」，自動編號並在同分區接續 | 逐批指定排號；分區層級設定每排席數 |
| 既有座位圖 | 維持平鋪，不補排 | 依固定席數推算排 |
| 剩餘席數 | 用這次載入的座位狀態計算 | 後端另外回傳 |
| 預設展開 | 只有一區時展開，多區時全部收合 | 全部展開；只展開第一區 |
| 收合元件 | 標題內的原生按鈕 | `el-collapse` |
| 自動選位後 | 展開所有抽中座位的分區再捲動 | 只展開第一席所在分區 |

## 不包含

- 編輯既有座位圖或替既有座位補上排（目前沒有編輯端點，記入後續待辦）。
- 訂單、票券、信件、驗票畫面與結帳列的座位代碼：座號在分區內仍唯一，維持「A-37」。
- 舞台方向、走道、弧形等視覺化座位圖。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `event-catalog`：座位樣板可帶排。
- `event-management`：建立與查詢座位圖支援排。
- `ticket-purchase`：活動座位查詢回傳排。
- `admin-web-ui`：座位圖編輯可設定每排座位數與排。
- `buyer-web-ui`：座位依排顯示、分區標題與收合。

影響 5 個 capability，超過 3 個，評估後不拆：三個後端 capability 是同一個選填欄位的寫入、儲存與讀取，單獨上線沒有可見效果；後台少了輸入就沒有任何座位會帶排。分區標題與收合可以獨立，但與依排分組改的是同一段樣板與鍵盤順序，拆開要審同一段兩次。tasks 共 9 項。

## Impact

- 後端：`Seat`、`SeatMap.AddSeat`、`SeatConfiguration`、一個只加欄位的 migration、`CreateSeatMapRequest` 與驗證、`SeatDto`、`EventSeatDto` 與對應 Handler。
- 前端：`seatMapDraft.ts`、`SeatMapEditor.vue`（由 `SeatMapCreateDialog.vue` 與 `VenueCreateDialog.vue` 共用，兩者不需修改）、`VenueListPage.vue`、`EventDetailPage.vue`、新增 `seatZoneRows.ts`、回應型別與 `api.generated.ts`。
- 部署：先套用 migration 再更新 api，最後更新 web。
