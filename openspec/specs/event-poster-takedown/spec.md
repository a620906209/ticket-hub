# event-poster-takedown Specification

## Purpose
TBD - created by archiving change event-poster-takedown. Update Purpose after archive.

## Requirements

### Requirement: 平台管理員可下架與恢復活動海報
系統 SHALL 提供 `PATCH /api/admin/posters/{eventId}/take-down` 與 `PATCH /api/admin/posters/{eventId}/restore`，僅限角色為 `Admin` 的使用者呼叫，不要求已切換 Organizer，且可操作任何主辦方的活動。成功時 SHALL 回應 `204`。

下架 SHALL 記錄下架時間、操作者與原因，並保留原海報網址；恢復 SHALL 清除這三項紀錄。兩者 MUST NOT 改變活動的其他資料、販售狀態、訂單或票券。

下架的 `reason` 為必填，去除前後空白後 SHALL 為 1 至 500 字且不含空字元，儲存去除空白後的內容；不符時回 `400 Validation`，`errors` 指出 `reason`。

活動不存在時 SHALL 回 `404`。活動沒有海報（網址為 null 或空字串）、海報已下架卻再次下架、海報未下架卻要求恢復時，SHALL 回 `409 Conflict` 並以中文說明原因，MUST NOT 改變既有紀錄。同一活動的多個請求同時到達時，SHALL 只有第一個完成的請求成功，其餘依完成後的狀態判定。

下架與恢復成功時，系統 SHALL 記錄活動 Id 與操作者 Id，MUST NOT 記錄原因內容。

#### Scenario: EPT-TAKEDOWN-001 下架海報
- **WHEN** `Admin` 對有海報的活動以原因「  圖片侵權  」呼叫下架
- **THEN** 回應 `204`；活動記錄下架時間、操作者 Id 與原因「圖片侵權」，海報網址與其他欄位不變

#### Scenario: EPT-TAKEDOWN-002 恢復海報
- **WHEN** `Admin` 對已下架海報的活動呼叫恢復
- **THEN** 回應 `204`；下架時間、操作者與原因皆清除，海報網址為下架前的值

#### Scenario: EPT-TAKEDOWN-003 重複下架保留原紀錄
- **WHEN** 海報已由管理員甲以原因 A 下架，管理員乙再以原因 B 呼叫下架
- **THEN** 回應 `409`，`title` 為 `Conflict`；紀錄仍為甲、原因 A 與原下架時間

#### Scenario: EPT-TAKEDOWN-004 未下架時要求恢復
- **WHEN** `Admin` 對海報未下架的活動呼叫恢復
- **THEN** 回應 `409`，活動資料不變

#### Scenario: EPT-TAKEDOWN-005 活動沒有海報
- **WHEN** `Admin` 對海報網址為 null 與為空字串的活動分別呼叫下架
- **THEN** 兩者皆回 `409`，沒有下架紀錄

#### Scenario: EPT-TAKEDOWN-006 活動不存在
- **WHEN** `Admin` 以不存在的活動 Id 分別呼叫下架與恢復
- **THEN** 兩者皆回 `404`

#### Scenario: EPT-TAKEDOWN-007 原因不符規則
- **WHEN** `Admin` 分別以缺少原因、只有空白、去除空白後 501 字、含空字元的原因呼叫下架
- **THEN** 皆回 `400`，`title` 為 `Validation`，`errors` 含 `reason`，海報未下架

#### Scenario: EPT-TAKEDOWN-008 原因長度上限
- **WHEN** `Admin` 以前後帶空白、去除空白後恰 500 字的原因呼叫下架
- **THEN** 回應 `204`

#### Scenario: EPT-TAKEDOWN-009 同時下架
- **WHEN** 兩個下架請求同時對同一活動送出
- **THEN** 恰有一個回 `204`、另一個回 `409`，紀錄為成功的那一個

#### Scenario: EPT-TAKEDOWN-013 與開關熱門搶購同時進行
- **WHEN** 同一活動的下架海報與開啟熱門搶購兩個請求同時進行
- **THEN** 兩者皆成功，活動同時有下架紀錄且已開啟熱門搶購

#### Scenario: EPT-TAKEDOWN-010 權限
- **WHEN** 未登入者，以及角色非 `Admin` 的使用者（含已切換至該活動所屬 Organizer 者）呼叫海報的列表、下架、恢復端點
- **THEN** 未登入者皆回 `401`，其餘皆回 `403`，資料不變

#### Scenario: EPT-TAKEDOWN-011 不影響販售
- **WHEN** 販售中的活動海報下架後，買家為該活動下單
- **THEN** 訂單照常成立

#### Scenario: EPT-TAKEDOWN-012 操作留下日誌
- **WHEN** `Admin` 成功下架再恢復同一活動的海報
- **THEN** 兩次操作各有一筆含活動 Id 與操作者 Id 的日誌，且都不含原因內容

### Requirement: 海報下架期間公開查詢不回傳海報網址
`GET /api/events` 與 `GET /api/events/{id}` 在活動海報下架期間 SHALL 以 null 回傳 `posterUrl`，恢復後 SHALL 回傳原網址；其他欄位不變，且 MUST NOT 回傳下架時間、操作者或原因。主辦方後台的活動列表 SHALL 維持回傳原海報網址。

#### Scenario: EPT-PUBLIC-001 下架後公開查詢沒有海報
- **WHEN** 活動列表快取已存在，`Admin` 下架某活動的海報後匿名呼叫兩個公開端點
- **THEN** 該活動的 `posterUrl` 皆為 null，其他欄位與下架前相同，回應不含下架紀錄；其他活動不變

#### Scenario: EPT-PUBLIC-002 恢復後公開查詢回傳原網址
- **WHEN** `Admin` 恢復該活動的海報後匿名呼叫兩個公開端點
- **THEN** `posterUrl` 皆為下架前的網址

#### Scenario: EPT-PUBLIC-003 主辦方後台仍看得到原網址
- **WHEN** 海報下架後，主辦方查詢自己的活動列表
- **THEN** 該活動的 `posterUrl` 為原網址

### Requirement: 平台管理員可查詢有海報的活動
系統 SHALL 提供 `GET /api/admin/posters`，僅限角色為 `Admin` 的使用者呼叫，分頁規則依 `list-pagination` 能力。範圍為所有主辦方（包含已停權者）中海報網址不為 null 且不為空字串的活動，包含已下架者；依 `CreatedAtUtc` 新到舊、null 排最後，相同時依 `Id` 升冪排序。

每筆 SHALL 包含活動 Id、名稱、開始時間、主辦方名稱、原海報網址、是否已下架，以及下架時間、操作者顯示名稱與原因；未下架時後三者為 null。主辦方與操作者名稱 SHALL 批次查詢，查詢次數 MUST NOT 隨筆數增加。

#### Scenario: EPT-LIST-001 只列出有海報的活動
- **WHEN** 資料庫有不同主辦方（其中一個已停權）的活動，海報分別為網址、已下架的網址、null、空字串，`Admin` 查詢列表
- **THEN** 只回傳前兩者，`totalCount` 為 2，主辦方名稱正確

#### Scenario: EPT-LIST-002 下架資訊
- **WHEN** `Admin` 查詢含已下架與未下架海報的列表
- **THEN** 已下架者含原海報網址、下架時間、操作者顯示名稱與原因；未下架者的後三個欄位為 null

#### Scenario: EPT-LIST-003 分頁與排序
- **WHEN** 有 5 個含海報的活動，其中兩個 `CreatedAtUtc` 相同、一個為 null，以 `pageSize=2` 逐頁查詢
- **THEN** 每筆恰好出現一次，順序為 `CreatedAtUtc` 新到舊、相同時 `Id` 升冪、null 最後，`totalCount` 為 5

#### Scenario: EPT-LIST-004 分頁參數越界
- **WHEN** `Admin` 帶 `page=0` 或 `pageSize=101` 查詢
- **THEN** 回應 `400 Validation`，`errors` 指出對應欄位

#### Scenario: EPT-LIST-005 查詢次數固定
- **WHEN** 分別在有 1 筆與 3 筆海報（不同主辦方與操作者，皆已下架）時查詢列表
- **THEN** 兩次的資料庫查詢次數相同
