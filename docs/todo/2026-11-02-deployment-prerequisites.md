# 部署前置條件（2026-11-02）

適用於任何把 api 部署到本機開發以外環境的提案，包含 K8s 與 VPS（compose）。本文件 2026-11-02 建立時 repo 尚無 `k8s/` 與 production 映像；至 2026-11-12，`k8s/`（`k8s-local-manifests`）、`deploy/`（production 映像與 `docker-compose.verify.yml`）已存在，本機 K8s 部分的條件已逐項實測（狀態見各小節）。VPS（compose）線尚未實測。另見 `docs/review/production-readiness-report-2026-11-12.md` 的上線最低必要條件。

## 必要條件

提案須將下列項目列為 task 與 AC；缺少任一項不得進入實作。

### 1. 限制健康檢查端點的來源

`/health/ready` 匿名且不限流，每次探測建立一條不經連線池的實體連線，大量併發請求可能耗盡 PostgreSQL 的 `max_connections`，讓業務請求連不上 DB。2 秒逾時只限制單次檢查，不限制頻率或併發。理由與取捨見 `api-health-checks` 的 `design.md` Risks。

- 可信來源：部署平台的探針（K8s 為 kubelet，從節點發出）與維運人員。其他叢集內工作負載不因位於叢集內就視為可信。
- 以入口控制、NetworkPolicy 或等效機制，只讓可信來源存取 `/health/live` 與 `/health/ready`。
- AC 須實測：探針來源可達且 Pod 能 Ready；維運來源可達；不可信 workload 與外部來源不可達。
- 完成前，不得讓 api 暴露給不受信任的網路或工作負載。

本機實測狀態（`k8s-local-manifests`，2026-11-10，Docker Desktop kubeadm）：

- 已驗證：api 只有 ClusterIP，經 web NodePort 取不到 `/health/*`（nginx 只轉發 `/api/`），`kubectl port-forward` 可取得 `/health/live`，探針通過使 Pod Ready（`scripts/verify-k8s-manifests.sh` 斷言 8、9）。
- **已驗證（2026-11-12）**：不可信 workload 不可達。Docker Desktop 的 CNI 不執行 NetworkPolicy，改在 kind＋Calico 叢集（`VERIFY_CONTEXT=kind-npdemo bash scripts/verify-k8s-manifests.sh`）驗證：斷言 8c 通過，不可信 Pod 連不到 `api:8080`、`redis:6379`、`db:5432`，`app=web` 的 Pod 連得到 `api:8080`；全部 15 項斷言通過，探針不受 NetworkPolicy 影響。本機 K8s 部分的上線 gate 因此解除；VPS（compose）線仍須依本項必要條件自行實測。

實測時注意：

- NetworkPolicy 是否生效取決於 CNI，Docker Desktop 已實測**不執行**；規則也必須放行探針來源。
- K8s 的 `NodePort` 與 compose 未綁定 `127.0.0.1` 的 port 發布，都會繞過「僅內部可達」的假設。目前 `docker-compose.yml` 的 `API_HOST_PORT` 就沒有綁定，不符合此條件。
- VPS 綁定 `127.0.0.1` 不能取代實測，反向代理若轉送這兩個路徑，外部來源仍可達。

### 2. 完成例外日誌遮蔽（已完成）

`exception-log-masking` 已完成：Serilog 管線最外層的 `ExceptionMaskingSink` 遮蔽所有日誌來源（含 `GlobalExceptionHandler`、背景服務、框架來源與啟動階段的 bootstrap logger）帶出的例外文字，再轉給 Console、Seq 與測試用 sink。`api-health-checks` 的限期例外因此解除。

已知限制（部署前須知）：

- 只認指定格式：`password`／`passwd`／`pwd`、`api-key`／`secret`／`token` 後接 `=` 或 `:` 的值、`Bearer` token、JWT、`scheme://user:password@host`。沒有 key 的裸密碼不會被遮蔽；啟動失敗時 Program.cs 重擲的例外會由 .NET 執行階段以 `Unhandled exception.` 寫到 stderr，該文字不經 Serilog，不受遮蔽保護；大括號包住的連線字串值、雙寫引號跳脫、值中間夾引號的無引號值、簽章為空的 JWT 與緊接在 `_`／`-` 之後的 JWT、JSON 字串內再跳脫的 `\"password\":\"x\"`、無引號且含空白或逗號的 `secret`／`token`／`api-key` 值、含未編碼 `@` 的 URL 密碼也不會被完整遮蔽。
- 只處理例外文字；日誌訊息範本與屬性值不在範圍內。
- 已進入 Seq 的歷史日誌不會回溯清理。

細節見 `openspec/changes/exception-log-masking/design.md` 決策 3。

### 3. 設定探針參數

- 探針路徑須與 `/health/live`、`/health/ready` 完全相同，結尾不加斜線。加了斜線雖然仍命中端點，但不算探測路徑：設定 HTTPS 埠時會回 307，日誌也不會降級。
- `/health/ready` 的 2 秒上限不含 DB 主機名稱解析，DNS 無回應時實測可達 10 到 12 秒，所以探針的逾時不要假設回應一定在 2 秒內。探針逾時視同失敗，就緒判定結果不受影響。

### 4. 外層代理後須還原用戶端位址（後續 change ②，部署前必須處理）

- 若 web nginx 前還有外層代理（例如 VPS 的 NPM），nginx 的 `$remote_addr` 是外層代理位址，`X-Forwarded-For` 被覆寫成該位址後，全站共用一個限流分區，登入與 `public-read` 限流等同失效（一人超額全站被擋）。
- 須在 nginx 以 `real_ip` 模組（`set_real_ip_from` 限定外層代理位址、`real_ip_header`）還原真實用戶端位址，屬後續 change ②；在此之前不得把含外層代理的環境視為限流已生效。
- 申請重設密碼（`password-reset-request`，預設 5 次／300 秒）同樣受影響：未還原位址時全站共用此額度，任何人用完額度就能讓其他人都無法申請重設密碼。

### 5. 資料庫連線池容量（db-timeout-pool-tuning）

- 每個 API 實例最多 `Database:MaxPoolSize` 條連線（預設 100）。上限公式：`(副本數 + 滾動更新 surge) × MaxPoolSize + superuser_reserved_connections（預設 3） ≤ PostgreSQL max_connections`（預設 100）。
- k8s：`(2 + 1) × 25 + 3 = 78 ≤ 100`，`k8s/10-configmap.yaml` 設 `Database__MaxPoolSize: "25"`；25 為估算值，未經 k6 實測。調整副本數或 surge 時須重算。
- compose：單一副本，`100 = 100`，維持預設不調整。
- `/health/ready` 的探針連線不走 EF 連線池，但仍佔用 PostgreSQL `max_connections`，估算餘量時要計入。
- `Database:CommandTimeoutSeconds`、`ConnectionTimeoutSeconds`、`MaxPoolSize` 會覆寫連線字串內的同名參數（`Timeout`、`MaxPoolSize`）；調整請改 `Database` 設定，不要改連線字串。
- 命令逾時與池耗盡等待逾時回 503 `ServiceUnavailable`（見 `docs/api-conventions.md`）；重試（execution strategy）不在此 change，另案 `db-retry-execution-strategy`。

### 6. TLS 代理與 `AllowedHosts`（edge-security-headers）

- web nginx 只聽 HTTP，不終結 TLS；對外 HTTPS 由前方代理負責（VPS 的 80／443 由既有反向代理佔用，沿用它，見下方「VPS 部署的已知限制」）。該代理**必須把 `X-Forwarded-Proto` 覆寫為單一值 `https`**（用 `proxy_set_header` 覆寫，不是附加）：nginx 只在該標頭恰為 `https` 時送 `Strict-Transport-Security: max-age=15552000`；若被附加成 `https, http` 之類的多值，HSTS 不送（fail-safe，不會誤送，但也等於沒有 HSTS）。
- `AllowedHosts`（K8s 在 `k8s/10-configmap.yaml`）上線前**必須改為實際對外網域**（以分號分隔，須保留 `api` 供探針的 `Host: api`）；預設值 `localhost;api` 只適用本機驗證，忘了改會讓以真實網域送來的 `/api/` 請求全部得 400（fail-closed）。nginx 以原始 `Host` 轉發給 API，所以使用者實際使用的網域必須在清單內。
- 本機或維運以 port-forward／NodePort 存取須用清單內的主機名稱（如 `localhost`）：以 `127.0.0.1` 或節點 IP 經 nginx 呼叫 `/api/` 會得 400（靜態頁不受影響）；直連 API 的 port-forward 要帶 `-H 'Host: localhost'`。
- 部署順序：先更新 ConfigMap 的 `AllowedHosts` 與探針 `Host`，再部署新映像；順序顛倒時舊探針（無 `Host`）會被擋成 400，Pod 永遠 NotReady。
- 基底映像以 digest 釘版，安全更新須人工更新，步驟見 `docs/2026-11-13-image-pinning.md`。

## VPS 部署的已知限制（2026-10-17 記錄，開提案時須重新確認）

- 主機與其他專案共用，可用記憶體約 858MB，跑不動 K8s 控制平面，因此以 compose 部署。
- 80／443 已由既有的反向代理佔用，HTTPS 沿用它，不另外安裝。
- 規劃方向：各容器設記憶體上限；api 只綁定 `127.0.0.1`；映像在 CI 建置，不在 VPS 上建置；不部署 Seq，須先確認 api 在沒有 Seq 時可正常運作。
- 規劃拆成兩個 change：① production 映像、production compose、首位 Admin 建立方式（已由 `production-admin-bootstrap` 處理）；② CD 與維運手冊（反向代理、備份）。

主機位址與登入資訊不寫入版控。

## 含破壞性欄位改名的 migration（2026-11-08，time-field-naming-rule）

`RenameTokenExpiresAtToExpiresAtUtc` 把 `RefreshTokens.ExpiresAt`、`PasswordResetTokens.ExpiresAt` 改名為 `ExpiresAtUtc`。與先前加欄位的 migration 不同，新舊版程式碼不能共存：舊版讀 `ExpiresAt`，遷移後查詢失敗；新版讀 `ExpiresAtUtc`，遷移前查詢失敗。

- 順序：停止舊版 api（或不接受流量）→ 容器內 `dotnet ef database update` → 啟動新版 api。
- 回滾：停止新版 → `dotnet ef database update 20261014081305_AddOrderCreatedAt` → 啟動舊版。
- 影響：停機期間登入、換發 Token、忘記密碼不可用；下單、查詢等不碰這兩張表的流程不受影響。`RenameColumn` 只動 PostgreSQL catalog，不重寫資料表，既有 Token 保留、使用者不必重新登入。

## 海報下架的升版與回滾（2026-12-27，event-poster-takedown）

升版順序：先套用 migration `AddEventPosterTakedown`（只新增可為 null 的欄位、索引與外鍵，舊版可繼續運作），再部署新版。順序相反時，新版會查詢尚不存在的欄位，活動查詢全部失敗。舊版實例全部停止後才使用下架功能。

### 回滾到不認得海報下架的版本

下架狀態存在 `Events` 的可為 null 欄位（`PosterTakenDownAtUtc` 等），舊版程式碼不讀這些欄位，回滾後**已下架的海報會重新對買家顯示**。回滾不需要退回 migration。沒有對應的 API，以下由維運直接操作資料庫與 Redis。

回滾前：

1. 列出已下架且仍有網址的海報。**須在切換到舊版原始碼之前執行**（舊版沒有這支腳本），且**從執行到舊版部署完成期間停止使用下架功能**。腳本需要 bash 4 以上。若原始碼已經是沒有腳本的版本（例如先回滾到前一版、之後再往前退），先從含有 `poster-takedown-history` 的 commit 取出 `scripts/list-taken-down-posters.sh` 與 `scripts/sql/list-taken-down-posters.sql`，維持相對位置後執行。

   ```bash
   # 開發用 compose
   bash scripts/list-taken-down-posters.sh
   # 正式 compose（檔名與專案名稱代入實際值）
   bash scripts/list-taken-down-posters.sh -- docker compose -f <正式 compose 檔> -p <專案名稱> exec -T db
   # K8s（不可省略 -i）
   bash scripts/list-taken-down-posters.sh -- kubectl exec -i -n projectc deploy/db --
   ```

   結束碼 `0` 表示沒有，`2` 表示有（列出清單，不含下架原因），`1` 表示查詢失敗。腳本會印出實際使用的執行前綴，請核對是目標環境。
2. 對要繼續隱藏的活動，先備份 `Id` 與 `PosterUrl`（直接從資料庫取，不要抄腳本輸出，其中的控制字元已換成空白），再以參數化更新把網址清空（psql 變數，以 stdin 或互動模式執行，`-c` 不會代換變數；先執行 `\set event_id <活動 Id>`）：`UPDATE "Events" SET "PosterUrl" = NULL WHERE "Id" = :'event_id';`
3. 重跑第 1 步的指令直到結束碼為 `0`（決定讓某些海報重新顯示時，確認清單只剩這些）。
4. 部署上一版。
5. 刪除活動列表快取：Redis `DEL query-cache:events:list:v4`。

升回新版後：

- 以備份把網址寫回（先執行 `\set event_id <活動 Id>` 與 `\set poster_url '<網址>'`）：`UPDATE "Events" SET "PosterUrl" = :'poster_url' WHERE "Id" = :'event_id';`。活動仍是下架狀態，可從「海報管理」頁恢復顯示。寫回後同樣刪除活動列表快取。
- 沒有寫回的活動不會出現在「海報管理」頁（該頁只列出有海報網址的活動）。

## 海報下架歷史紀錄的升版與回滾（2026-12-28，poster-takedown-history）

升版順序：先套用 migration `AddPosterTakedownRecords`（只新增資料表 `PosterTakedownRecords` 並補登仍下架中的海報，舊版可繼續運作），再部署新版。順序相反時，新版的下架與恢復會回 `500`，不會部分寫入，其他功能不受影響。

**舊版實例全部停止且下方補登腳本執行完成之前，不要下架或恢復海報。** 舊版的操作不寫紀錄；尚未補登就恢復，下架原因會遺失。

### 補登腳本

舊版實例全部停止後執行一次；回滾到前一版又重新升版後，也要再執行一次。可依序重複執行，**但不要同時執行兩份**（會補出重複的紀錄），成功時顯示 `INSERT 0 n`（`n` 為補登筆數，可為 0）。以下指令在 repo 根目錄的 bash 執行：

```bash
# 開發用 compose
docker compose exec -T db sh -c 'exec psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < scripts/sql/backfill-poster-takedown-records.sql
# 正式 compose（repo 沒有正式環境的 compose 檔，檔名與專案名稱代入實際值）
docker compose -f <正式 compose 檔> -p <專案名稱> exec -T db sh -c 'exec psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < scripts/sql/backfill-poster-takedown-records.sql
# K8s（不可省略 -i）
kubectl exec -i -n projectc deploy/db -- sh -c 'exec psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < scripts/sql/backfill-poster-takedown-records.sql
```

已下架又恢復的舊版操作，以及舊版執行的恢復，沒有資料可補。

### 回滾到前一版（認得海報下架）

部署前一版即可。**不要退回 migration**：退回會刪除全部歷史紀錄。重新升版後執行補登腳本。

### 查詢歷史紀錄

沒有查詢端點或畫面，由維運直接查資料庫（psql 變數須以 stdin 或互動模式執行）：

```sql
\set event_id <活動 Id>
SELECT "OccurredAtUtc", "Action", "OperatorMemberId", "Reason"
FROM "PosterTakedownRecords"
WHERE "EventId" = :'event_id'
ORDER BY "OccurredAtUtc";
```

紀錄沒有清理機制，下架原因可能含個資且長期保存。

### migration 失敗時

下架資訊不完整（直接改過資料庫才會發生）時，`AddPosterTakedownRecords` 整支回復。資料庫的錯誤訊息可能含下架原因，轉貼前先遮蔽。查出不完整的資料並補齊後重跑：

```sql
SELECT "Id", "PosterTakenDownAtUtc", "PosterTakenDownByMemberId",
       "PosterTakedownReason" IS NULL AS "ReasonMissing"
FROM "Events"
WHERE "PosterTakenDownAtUtc" IS NOT NULL
  AND ("PosterTakenDownByMemberId" IS NULL OR "PosterTakedownReason" IS NULL);
```

- 開發用 compose：`docker compose exec api dotnet ef database update --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi`
- 正式 compose：以原本套用 migration 的方式重新執行 migrator 映像。
- K8s：先 `kubectl -n projectc delete job migrator`，再 `kubectl apply -f k8s/30-migrator-job.yaml`。

## 座位圖編輯的升版與回滾（2026-12-28，seat-map-editing）

升版順序：先套用 migration `AddSeatMapVersion`（只新增 `SeatMaps.Version`，不可為 null、預設 0，舊版可繼續運作），再部署新版。順序相反時，新版會查詢尚不存在的欄位，座位圖查詢與建立活動會失敗。

**舊版實例全部停止後才可使用「座位圖管理」的編輯功能。** 舊版建立活動時不檢查座位圖版本，若同時有人編輯同一張座位圖，可能建出缺少座位的活動，且沒有自動補救方式。

回滾：部署上一版即可，不需要退回 migration；已補上的排仍會顯示。回滾期間同樣不可編輯（舊版沒有編輯端點）。

## 使用中座位圖改排的升版、回滾與維運（2026-12-28，seat-map-row-correction）

升版順序：先套用 migration `AddSeatMapRowChanges`（只新增資料表 `SeatMapRowChanges`，舊版可繼續運作），再部署新版。順序相反時，新版的排端點（`PATCH /api/admin/seatmaps/{seatMapId}/rows`）會因資料表不存在而回 `500`，不會部分寫入。

回滾：部署前一版即可，不需要退回 migration；已修改的排與紀錄保留。舊版（含滾動升級期間的舊版實例）的排端點只能補空白的排，且不寫入紀錄表，只留日誌。

### 查詢修改紀錄

沒有查詢端點或畫面，由維運直接查資料庫（psql 變數須以 stdin 或互動模式執行，`-c` 不會代換變數）：

```sql
SELECT "ChangedAtUtc", "SeatMapVersion", "ChangedByMemberId", "ZoneCode",
       "PreviousRowLabel", "NewRowLabel", "SeatNumbers"
FROM "SeatMapRowChanges"
WHERE "SeatMapId" = :'seat_map_id'
ORDER BY "SeatMapVersion", "ZoneCode", "NewRowLabel";
```

`PreviousRowLabel` 為 null 表示原本沒有排。整張修改（`PUT …/seats`，只限沒有活動使用的座位圖）不寫入此表。

### 使用限制

- 開賣期間不要修改既有的排（補空白的排不受限）：改掉既有的排會鎖住使用該座位圖的全部活動，修改提交前這些活動的下單、加入排隊、排隊入場等都會等待；大量修改時等待中的下單可能占滿連線池而影響整個網站，超過資料庫指令逾時的下單回 `503`。
- 取不到活動鎖時排端點立即回 `409`，請管理員稍後再試；此時 EF Core 可能同時以 Error 層級記錄指令失敗（`55P03`），屬預期行為，不是故障。
- `SeatMapRowChanges` 沒有清理機制，排端點也沒有限流（僅限 `Admin`），資料表會持續成長。

## 海報存到本站的升版、回滾與維運（2026-12-29，poster-rehosting）

建立活動時 API 會下載外站海報存進資料庫（`PosterImages`），買家只從本站讀圖。以下 SQL 中的 psql 變數須以 stdin 或互動模式執行（`-c` 不會代換變數），進入方式：

```bash
# 開發用 compose（正式 compose 加上 -f <正式 compose 檔> -p <專案名稱>）
docker compose exec db sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
# K8s
kubectl exec -it -n projectc deploy/db -- sh -c 'exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

### 升版前

1. **確認 API 可對外連線**：需要 DNS 解析與 TCP 443。**必須經由代理才能對外的環境不支援**（下載器不使用代理，否則無法檢查目的位址）。
2. **盤點既有外站海報**，以「待補存筆數 × 2 MB」比對資料庫磁碟的可用空間，不足時先擴充磁碟：

   ```sql
   -- ws 是與應用程式 Trim() 相同的空白字元集合；下方各句都要在同一個 psql 連線執行。
   SELECT E' \t\n\x0B\f\r\u0085\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000' AS ws \gset

   SELECT count(*) AS pending, pg_size_pretty(count(*) * 2 * 1024 * 1024) AS worst_case
   FROM "Events" WHERE btrim("PosterUrl", :'ws') ILIKE 'https://%';

   -- 逐筆檢查用。網址可能帶存取權杖，轉貼前先遮蔽。
   SELECT "Id", "OrganizerId", "PosterUrl" FROM "Events" WHERE btrim("PosterUrl", :'ws') ILIKE 'https://%';
   ```

   前後帶空白的外站網址不會被補存，前面帶空白的站內路徑不會顯示，須先更新為去除空白後的值（沿用上面的 `ws`；升版前後皆可執行，升版後執行須再重啟 API）：

   ```sql
   UPDATE "Events" SET "PosterUrl" = btrim("PosterUrl", :'ws')
   WHERE (btrim("PosterUrl", :'ws') ILIKE 'https://%' OR btrim("PosterUrl", :'ws') LIKE '/%')
     AND "PosterUrl" <> btrim("PosterUrl", :'ws');
   ```

   ```bash
   docker compose exec db df -h /var/lib/postgresql/data
   kubectl exec -n projectc deploy/db -- df -h /var/lib/postgresql/data
   ```

   超過 2 MB、不是 JPEG／PNG／WebP、帶帳號資訊或非 443 連接埠、圖床拒絕伺服器下載的海報，升版後會持續不顯示，且沒有修改海報的功能，須先通知主辦方或依下方「補存失敗的處理」準備替代網址。`http://` 與 `//` 開頭的舊值同樣不顯示。

### 升版順序

1. 套用 migration `AddPosterImages`（只新增資料表 `PosterImages` 與可為 null 的 `Events.PosterImageId`，舊版可繼續運作）。順序相反時新版的活動查詢會失敗。
2. 部署 API，確認可對外連線，等補存完成的日誌出現，依失敗數量處理。
3. 部署 web（CSP 的 `img-src` 移除 `https:`）。先部署 web 時只是海報暫時不顯示。
4. 舊版 API 在補存之後建立的活動不會被存到，**所有舊版實例停止後再重啟一次 API**。

升版後最多 30 秒內，活動列表快取仍可能含外站網址，到期後自行正確。

### 補存確認與失敗處理

API 啟動後會補存一次尚未儲存的外站海報。查看日誌：

```bash
docker compose logs api | grep "Poster image backfill"
kubectl logs -n projectc -l app=api --prefix --tail=-1 | grep "Poster image backfill"
```

- 完成：`Poster image backfill completed: N pending, N succeeded, N failed.`
- 單筆失敗：`Poster image backfill failed for event {EventId}: {FailureCategory}`，分類為 `Unavailable`（連不到、非公開位址、轉址不合規則、逾時、HTTP 錯誤）、`TooLarge`、`UnsupportedFormat`、`PosterUrlChanged`（下載期間 `PosterUrl` 被更換或清空，舊圖不會存下；改成新網址者重啟 API 即可補存）、`UnexpectedError`。
- 整批無法執行：`Poster image backfill could not run`。
- 多副本各自執行一次，每個活動只會存一份。

失敗處理：來源暫時故障時重啟 API 即可再試（永久失效的來源每次啟動都會再試一次）。永久失敗者，取得主辦方提供的合規圖片網址後更新 `PosterUrl`（確認 `PosterImageId` 為 null），再重啟 API：

```sql
\set event_id <活動 Id>
\set poster_url '<網址>'
UPDATE "Events" SET "PosterUrl" = :'poster_url' WHERE "Id" = :'event_id' AND "PosterImageId" IS NULL;
```

**直接修改任何活動的 `PosterUrl` 時，須一併清空 `PosterImageId`**，否則買家看到的仍是舊圖，且不會重新下載；舊圖依下方步驟刪除。

### 容量、監看與上限

- 每張最多 2 MB。單一主辦方上限預設 100 張（約 200 MB），以 `PosterImageStorage__MaxImagesPerOrganizer` 調整，重啟 API 生效；調低不會刪除已存的圖。補存不受此上限限制。沒有全站上限。
- K8s 範例 PVC 為 1Gi，扣除其他資料前約可放 400 張最大尺寸的海報。
- **監看資料庫磁碟使用率**：70% 告警、80% 前須完成清除或擴充，必須在寫滿前處理。圖片隨資料庫備份，備份空間一併估算。

  ```sql
  SELECT count(*), pg_size_pretty(pg_total_relation_size('"PosterImages"')) FROM "PosterImages";
  ```

### 清除海報釋放空間

**磁碟已寫滿時，`UPDATE`／`DELETE` 本身也會失敗，須先擴充磁碟。**

1. 先匯出原網址留存（沒有其他地方可找回）。以下各步在同一個 psql 連線執行，變數才會保留：

   ```sql
   \set event_id <活動 Id>
   SELECT "Id", "PosterUrl", "PosterImageId" FROM "Events" WHERE "Id" = :'event_id';
   ```

2. 同一交易內清空 `PosterImageId` 與 `PosterUrl`，再刪除圖片。活動沒有海報圖片時 `\gset` 不會設定變數，`DELETE` 會出錯並使整個交易不生效：

   ```sql
   \set ON_ERROR_STOP on
   BEGIN;
   SELECT "PosterImageId" AS image_id FROM "Events" WHERE "Id" = :'event_id' FOR UPDATE \gset
   UPDATE "Events" SET "PosterImageId" = NULL, "PosterUrl" = NULL WHERE "Id" = :'event_id';
   DELETE FROM "PosterImages" WHERE "Id" = :'image_id';
   COMMIT;
   ```

   **只清 `PosterImageId` 會在下次啟動時被補存重新下載。**
3. 刪除活動列表快取：Redis `DEL query-cache:events:list:v4`。

刪除後的空間由 PostgreSQL 重複使用；要把磁碟空間還給作業系統須執行 `VACUUM FULL "PosterImages";`（期間鎖住該表，海報讀取會等待，且需要額外的暫存空間）。

### 限流

- 限流由各 API 副本各自計數，2 個副本時實際額度最多約為設定值的 2 倍。
- web nginx 前有外層代理且尚未還原用戶端位址時（見上方第 4 項），全站買家共用同一個 `poster-image` 額度（預設 600 次／60 秒，一頁列表最多 20 次），須先還原用戶端位址，或暫時調高 `PosterImageRateLimiting__PermitLimit`。

### 對外連線的限制

下載器只連公開位址的 443。使用公開位址的內部主機擋不到；有這種主機時另以網路政策限制 API 的對外連線（須保留 DNS、資料庫、Redis、Seq 與公開網際網路的 443）。

### 回滾

API 與 web 都退回前一版即可，不需要退回 migration。退回後刪除 `query-cache:events:list:v4` 或等待 30 秒，海報即恢復顯示外站原圖（依上方步驟人工清除者除外）。**只退回 API 而不退回 web，海報會被 CSP 擋下。** 再次升版後，期間建立的活動由補存處理。

## Refresh Token 寬限期的升版、回滾與緊急停用（2026-12-29，refresh-token-grace-period）

剛輪替的 Refresh Token 在接替者尚未使用時，可在寬限期內（預設 120 秒）重新換發。設定鍵為 `Auth__RefreshTokenReuseGraceSeconds`（0–600，0 為停用；超出範圍 API 啟動失敗）；compose 由 `.env` 的 `AUTH_REFRESH_TOKEN_REUSE_GRACE_SECONDS` 帶入，K8s 在 `k8s/10-configmap.yaml`。

### 升版順序

1. **先套用 migration** `AddRefreshTokenUsedAtUtc`（只新增可為 null 的欄位 `RefreshTokens.UsedAtUtc`，舊版可繼續運作）。順序相反時新版查詢不存在的欄位，登入與換發全部失敗。
2. **以寬限期 0 部署新版**（設定檔預設是 120，須自行改為 0）。
3. **舊版實例全部停止後**，再改為 120 並重新啟動所有副本。

理由：滾動期間新舊版並存，以舊 Token 登出若由舊版處理，不會撤銷接替者；寬限期若已開啟，之後仍可由新版以舊 Token 換發，使已登出的工作階段復活。另外，滾動期間由舊版處理的重試仍依嚴格規則撤銷該會員所有 Token。

### 套用設定

```bash
# compose：restart 不會重讀環境變數，須重建容器（正式 compose 加上 -f <正式 compose 檔> -p <專案名稱>）
docker compose up -d api
# K8s：ConfigMap 變更不會自動套用到執行中的 Pod
kubectl apply -f k8s/10-configmap.yaml
kubectl rollout restart deploy/api -n projectc
kubectl rollout status deploy/api -n projectc
```

### 回滾

1. 先將寬限期設為 0，並依上方方式重新啟動**所有**副本。
2. 再部署前一版，**不需退回 migration**：舊版忽略 `UsedAtUtc` 欄位，並恢復嚴格行為（已輪替的 Token 再次送出即撤銷該會員所有 Token）。

理由同升版：滾動回滾期間新舊版並存，以舊 Token 登出若由舊版處理，不會撤銷接替者，寬限期未關閉時仍可由新版以舊 Token 換發。情況緊急時可直接部署前一版，代價是滾動期間存在這個缺口。

### 緊急停用

寬限期疑似被濫用時：

1. 將寬限期設為 0，並依上方方式重新啟動**所有**副本。
2. 停用**不會撤銷已換到的 Token**；受影響的會員仍須重設密碼，或由管理員停用帳號。

以寬限期換發時會留下 Information 日誌 `Refresh token {RefreshTokenId} of member {MemberId} was reused within the grace period`，可據以找出受影響的會員。
