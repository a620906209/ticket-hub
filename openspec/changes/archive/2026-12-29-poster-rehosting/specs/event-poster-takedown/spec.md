## MODIFIED Requirements

### Requirement: 海報下架期間公開查詢不回傳海報網址
`GET /api/events` 與 `GET /api/events/{id}` 的 `posterUrl` SHALL 為買家可直接顯示的本站網址：海報已存到本站時為 `/api/posters/{imageId}`，原始網址為站內路徑時為該路徑；外站海報尚未存到本站時為 null，查詢資料庫所得的結果 MUST NOT 含外站網址；升版重疊期間由前一版寫入快取的內容，依 `query-caching` 能力在快取到期後消失。海報下架期間 SHALL 以 null 回傳，恢復後 SHALL 回傳與下架前相同的值；其他欄位不變，且 MUST NOT 回傳下架時間、操作者或原因。主辦方後台的活動列表 SHALL 維持回傳主辦方填寫的原始網址。

#### Scenario: EPT-PUBLIC-001 下架後公開查詢沒有海報
- **WHEN** 活動列表快取已存在，`Admin` 下架某活動的海報後匿名呼叫兩個公開端點
- **THEN** 該活動的 `posterUrl` 皆為 null，其他欄位與下架前相同，回應不含下架紀錄；其他活動不變

#### Scenario: EPT-PUBLIC-002 恢復後公開查詢回傳原網址
- **WHEN** `Admin` 恢復該活動的海報後匿名呼叫兩個公開端點
- **THEN** `posterUrl` 皆與下架前相同

#### Scenario: EPT-PUBLIC-003 主辦方後台仍看得到原網址
- **WHEN** 海報下架後，主辦方查詢自己的活動列表
- **THEN** 該活動的 `posterUrl` 為原網址

#### Scenario: EPT-PUBLIC-004 公開查詢只回傳本站網址
- **WHEN** 匿名查詢海報分別為已存到本站的外站網址、站內路徑 `/posters/a.jpg`、尚未儲存的外站網址、`http://` 網址的活動
- **THEN** 兩個公開端點的 `posterUrl` 依序為 `/api/posters/{imageId}`、`/posters/a.jpg`、null、null

### Requirement: 平台管理員可查詢有海報的活動
系統 SHALL 提供 `GET /api/admin/posters`，僅限角色為 `Admin` 的使用者呼叫，分頁規則依 `list-pagination` 能力。範圍為所有主辦方（包含已停權者）中海報網址不為 null 且不為空字串的活動，包含已下架者；依 `CreatedAtUtc` 新到舊、null 排最後，相同時依 `Id` 升冪排序。

每筆 SHALL 包含活動 Id、名稱、開始時間、主辦方名稱、原海報網址、圖片網址 `imageUrl`、是否已下架，以及下架時間、操作者顯示名稱與原因；未下架時後三者為 null。`imageUrl` SHALL 為海報未下架時公開查詢會回傳的 `posterUrl`，不受下架影響；尚未存到本站時為 null。主辦方與操作者名稱 SHALL 批次查詢，查詢次數 MUST NOT 隨筆數增加。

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

#### Scenario: EPT-LIST-006 圖片網址
- **WHEN** `Admin` 查詢含已存到本站、已存到本站且已下架、站內路徑、尚未儲存的列表
- **THEN** `imageUrl` 依序為該圖片的 `/api/posters/{imageId}`、該圖片的 `/api/posters/{imageId}`、站內路徑、null；`posterUrl` 皆為原始網址
