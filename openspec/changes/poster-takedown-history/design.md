## Context

- 下架狀態存在 `Events` 的三個可為 null 欄位（時間、操作者、原因），恢復時三欄清空，之後只剩不含原因的日誌。
- 下架與恢復的 Handler 都在交易內以 `FOR UPDATE` 鎖住活動列，再檢查狀態與更新；同一活動的並行請求依序判定。
- 回滾到不認得這些欄位的版本時，已下架的海報會重新顯示。部署手冊已有手動 SQL 步驟，沒有檢查腳本。
- 專案的稽核表先例是 `SeatMapRowChange`：由 Domain 方法產生紀錄，與修改同一交易提交，只有 getter，Restrict 外鍵，查詢指令寫在部署手冊。

## Goals / Non-Goals

**Goals：** 查得到每張海報每次下架與恢復的操作者、時間與原因（舊版運作期間除外，見決策 6）；回滾前能用一個指令知道哪些海報會重新出現。

**Non-Goals：**
- 不提供查詢歷史的端點或畫面，需要時由資料庫查詢。「海報管理」頁維持只顯示目前的下架資訊。
- 不要求填寫恢復的原因。
- 重複操作回 `409`、買家端約 30 秒內更新，維持現狀。
- 不改其他用例的英文 404 說明。
- 腳本只列出，不自動清空網址：哪些要繼續隱藏由維運決定。

## Decisions

### 1. 每次操作一筆，只新增
新增 `PosterTakedownRecord`：`Id`、`EventId`、`Action`（`TakenDown`／`Restored`）、`Reason`（恢復時為 null）、`OperatorMemberId`、`OccurredAtUtc`。
替代方案是每段下架期間一筆，恢復時補上恢復時間與操作者；不採用，紀錄會被改寫，且與既有稽核表的作法不同。
`Action` 以字串儲存，與 `PurchaseQueueEntry.Status` 相同，直接查資料庫時可讀。`EventId` 與 `OperatorMemberId` 為 Restrict 外鍵。

### 2. `Events` 的三個欄位維持為目前狀態
公開查詢、清單與並行判定都讀這三欄，恢復時仍清空，歷史由新表保存。替代方案是移除三欄、改由最新一筆紀錄推算；不採用，每個公開查詢都要多一次關聯，舊版也無法繼續運作。

### 3. 由 Domain 方法產生紀錄，經獨立的 Repository 寫入
`Event.TakeDownPoster` 與 `Event.RestorePoster` 改為回傳 `PosterTakedownRecord`，呼叫端不可能只改狀態而拿不到紀錄。`RestorePoster` 新增操作者與時間參數，檢查規則與下架相同（操作者不為空、時間為 UTC）。
`IPosterTakedownRecordRepository.Add` 放 `Domain/Events`（有業務語意）。不加進 `IEventRepository`：寫入紀錄是獨立的職責，也不必讓所有既有實作多一個成員。
紀錄與狀態在同一交易提交，任一失敗則兩者都不生效。

### 4. migration 補登仍下架中的海報
建立資料表後，以 `INSERT … SELECT` 把 `PosterTakenDownAtUtc` 不為 null 的活動各補一筆 `TakenDown`，內容取自既有三欄。三欄由 Domain 保證同時有值；若有人直接改過資料庫而缺少操作者或原因，migration 會因不可為 null 與 check constraint 而整體失敗並回復，不會產生不完整的紀錄，維運須先補齊該筆資料。check constraint 只要求 `TakenDown` 必有原因、`Restored` 沒有原因。補登 MUST NOT 更動 `Events`。已恢復過的紀錄早已清除，無法補回。
使用原生 SQL 的理由：資料搬移必須與 migration 同一交易，EF Core 沒有對應的 API；語句沒有外部輸入。

### 5. 回滾檢查腳本
SQL 放在獨立檔案 `scripts/sql/list-taken-down-posters.sql`，由 `scripts/list-taken-down-posters.sh` 以 stdin 交給資料庫容器內的 psql。測試在實際 migration 建立的資料庫執行同一個檔案，欄位改名時會失敗。
- 預設以 `docker compose exec -T db` 執行；其他環境在 `--` 之後給執行前綴，例如 `-- kubectl exec -i -n projectc deploy/db --`。連線帳號與資料庫名稱取自容器的環境變數，腳本不接觸密碼。
- 查詢檔以唯讀的 `REPEATABLE READ` 交易執行兩個敘述：先列清單，最後輸出一列完成標記與筆數。腳本要求最後一列是完成標記且筆數等於清單列數，否則一律視為失敗：漏了 `kubectl exec -i` 時 psql 讀不到內容仍會以 0 結束，只看結束碼會誤報「沒有」。
- 名稱與網址由主辦方填寫，可能含換行或終端控制字元。查詢時把 C0、C1 控制字元、U+2028／2029 與雙向控制字元換成空白，避免偽造或蓋掉清單列。輸出的網址因此可能與原值不同，備份須直接從資料庫取。
- 腳本印出實際使用的執行前綴，避免漏帶前綴時查到另一個環境的資料庫而不自知。
- 結束碼：`0` 沒有已下架的海報；`2` 有，並列出清單；`1` 查詢失敗。查詢失敗不得被當成「沒有」。
- 只輸出活動 Id、名稱、下架時間與海報網址，不輸出原因（可能含個資，終端輸出常被貼到工單）；原因在「海報管理」頁可查。
- 只列出海報網址有值的活動：網址已清空者回滾後不會顯示海報，因此處理完再執行一次會得到 `0`，可當作回滾前的檢查。

### 6. 舊版期間的下架以補登腳本補上
升版期間的舊版實例，或回滾到前一版後的下架，不寫入紀錄；重新升版時 migration 已套用過，不會再補登，之後一恢復原因就消失。因此提供 `scripts/sql/backfill-poster-takedown-records.sql`，部署手冊規定舊版全部停止後執行一次。條件是「目前下架中，且沒有同活動、同下架時間的 `TakenDown` 紀錄」：以時間比對可處理舊版期間先恢復再下架的情況，也可重複執行。舊版期間已下架又恢復的那一段，以及舊版執行的恢復，沒有資料可補，接受缺漏。

## 跨模組慣例對照

- 錯誤格式：沿用 `ProblemDetails`，404 的 `title` 仍為 `NotFound`，只有說明文字改為中文「找不到這個活動。」。
- 認證與授權：沿用 `AdminOnly` 與 `api/admin/` 前綴，沒有新的 Policy 或 Claim。
- 欄位命名：時間屬性以 `Utc` 結尾；沒有新增或變更 JSON 欄位。
- 列表分頁：不涉及。

`docs/api-conventions.md` 不需更新。

## 安全確認

- 輸入驗證：原因沿用既有 FluentValidation 規則（Application）；活動 Id 由路由限制為 GUID。腳本沒有把任何輸入拼進 SQL。
- 資料庫：寫入經 EF Core；每次操作多一筆寫入，沒有額外查詢。migration 與兩個查詢檔的 SQL 為固定文字。
- 權限：Controller 的 `AdminOnly`；操作者 Id 取自 Token，不接受請求指定。
- 前端：沒有變更。
- 日誌：維持不記錄原因。目前的下架原因仍由 `Admin` 專用的清單回傳；歷史表的原因可能含個資，只有能連資料庫的人讀得到，任何 API 都不回傳。

## Risks / Trade-offs

- [升版期間舊版實例執行的下架與恢復不寫入紀錄] → 部署手冊寫明舊版全部停止且補登完成（決策 6）之前不要下架或恢復，否則尚未補登的原因會在恢復時遺失。
- [回滾後由舊版執行的下架與恢復不寫入紀錄] → 重新升版後執行補登；已恢復的那一段無法補回，屬可接受的缺漏，寫入部署手冊。
- [紀錄表持續成長，且原因會長期保存] → 只有 `Admin` 能操作，次數低；沒有清理機制，寫入部署手冊。
- [恢復後同一張海報再次下架的先後] → 以 `OccurredAtUtc` 排序；同一活動的操作受列鎖保護依序執行。系統時鐘回撥時，時間可能與實際先後不同，屬可接受。

## Migration Plan

1. 套用 migration `AddPosterTakedownRecords`（只新增資料表並補登，舊版可繼續運作）。
2. 部署新版。先部署新版才套用 migration 時，下架與恢復會因資料表不存在而回 `500`，不會部分寫入；其他功能不受影響。舊版全部停止後執行一次補登腳本。
3. 回滾到前一版：不需退回 migration，紀錄保留；退回會刪除全部歷史，手冊註明不要退回。重新升版後再執行補登腳本。
4. 回滾到不認得海報下架的版本：先執行 `bash scripts/list-taken-down-posters.sh`，依部署手冊處理後重跑到結束碼為 `0` 再部署。
