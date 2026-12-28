## Why

恢復海報時會清掉下架的時間、操作者與原因，事後查不到這張海報曾被誰、為什麼下架。回滾到不認得下架功能的版本時，已下架的海報也會重新對買家顯示，目前只靠部署手冊提醒。產品負責人於 2026-12-28 同意補上歷史紀錄與回滾前的檢查腳本。

## What Changes

- 每次下架與恢復各寫入一筆歷史紀錄（操作、操作者、時間、下架原因），只新增、不修改也不刪除；恢復不再讓下架紀錄消失。
- 升版時，目前仍下架中的海報自動補上一筆下架紀錄；另提供補登腳本，補上舊版運作期間的下架。
- 下架與恢復遇到不存在的活動時，404 的說明改為中文。
- 新增 `scripts/list-taken-down-posters.sh`，回滾前列出已下架的海報；部署手冊改為以此腳本為回滾的第一步。

## Capabilities

### New Capabilities

（無）

### Modified Capabilities

- `event-poster-takedown`：歷史紀錄、404 說明、回滾前檢查。

## Impact

- 後端：新增 `PosterTakedownRecord` Entity、Repository 介面與實作、migration（新增資料表並補登紀錄）；`Event.RestorePoster` 需要操作者與時間；兩個 Handler 寫入紀錄。
- API 契約：路由、請求與回應格式不變，前端不需修改。
- 腳本與 CI：`scripts/list-taken-down-posters.sh`、`scripts/sql/` 下的清單與補登查詢檔、腳本自我測試。
- 文件：`docs/todo/2026-11-02-deployment-prerequisites.md`。
- 顆粒度：海報這一批原有「下架歷史紀錄」與「站外海報存到自家網域」兩部分。後者需要對外下載、儲存空間與內容安全政策的變更，風險與審查重點不同，且兩者可各自交付，因此拆成兩個 change：本 change 先做歷史紀錄，海報儲存另立 change 接續。
