# Proposal

## Why

審核與停權 Organizer 都是先讀取狀態、再存檔，資料列沒有併發控制。兩個請求都在對方存檔前讀到同一個狀態時，兩者都會通過狀態檢查並回報成功，後存檔的覆蓋先存檔的結果。例如一位管理員核准、另一位同時駁回，先完成的人看到成功，實際結果卻是另一個。

此問題由讀碼推論得出，尚未重現；本次以會失敗的整合測試先行重現（`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「結果不明訊息」）。

## What Changes

- 同一筆 Organizer 的核准、駁回、停權同時執行時，只有先完成的一筆生效；後完成的一筆回 409，不覆蓋、不自動重試。
- `Organizer` 以 PostgreSQL `xmin` 作為樂觀併發權杖，做法同 `RefreshToken`。
- 新增一支 migration 讓 EF model snapshot 與設定一致，預期不變更資料表。

不包含：前端行為調整、審核歷程紀錄、其他資料表的併發控制。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `organizer-management`：新增同時審核或停權同一筆 Organizer 時的行為。

規模：1 個 capability、8 項 task，未超過拆分門檻，不拆分。

## Impact

- 後端：`OrganizerConfiguration`、`ReviewOrganizerHandler`、`SuspendOrganizerHandler`、一支 migration。
- API：`PATCH /api/admin/organizers/{id}/approve`、`reject`、`suspend` 既有的 409 多一種成因，路由與回應格式不變。
- 前端：不修改；`AdminOrganizersPage.vue` 中「再審核一次不會重複生效」的註解在本次之後與實際行為相符，實作時核對。
- 部署：沒有資料異動，新舊版本可同時運作。
