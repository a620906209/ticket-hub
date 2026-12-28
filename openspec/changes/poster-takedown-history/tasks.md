每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原或 mutation 驗證；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。

## 1. 後端

- [ ] 1.1 `PosterTakedownRecord` 與 `Event` 產生紀錄（EPT-HISTORY-001、EPT-TAKEDOWN-001、002）
  - 測試：`EventTests` 斷言下架回傳的紀錄含活動、操作種類、操作者、時間與原因；恢復回傳的紀錄原因為 null 且活動三欄清空；恢復時操作者為空或時間非 UTC 丟例外且狀態不變；既有的重複下架、未下架時恢復、沒有海報的測試維持通過。
  - 預期 RED：空殼回傳的紀錄內容不正確，恢復沒有檢查操作者與時間。
  - 紀錄（RED／GREEN／重構／mutation）：
- [ ] 1.2 資料表、Repository 與 migration（EPT-HISTORY-001、005、006、007）
  - 測試：`EventPosterTakedownRepositoryTests` 斷言下架、恢復、再下架後讀回三筆且內容正確、操作種類以字串儲存、操作者或活動不存在時違反外鍵、`TakenDown` 沒有原因時違反 check constraint；新增 migration 測試（沿用 `EventSalesWindowMigrationTests` 的作法）斷言升級後補登的操作者、時間、原因逐值相同，未下架者不補登，兩個活動的三個下架欄位與 `PosterUrl` 和升級前相同；原因或操作者為 null 時升級失敗、資料表不存在且活動不變；可退回；讀取並執行 `scripts/sql/backfill-poster-takedown-records.sql` 兩次，斷言只有甲新增一筆，其操作種類、操作者、時間、原因逐值等於 `Events` 目前三欄，乙丙不變，第二次不新增，執行前後三個活動的下架欄位與 `PosterUrl` 相同。mutation 至少含「補登後清空 `Events` 三欄」與「補登腳本移除時間比對」。
  - 預期 RED：Repository 空殼沒有寫入；補登測試在 migration 尚未加入補登語句時筆數為 0；補登腳本先為空查詢。
  - 紀錄（RED／GREEN／重構／mutation）：
- [ ] 1.3 下架與恢復的 Handler 寫入紀錄、404 改中文（EPT-HISTORY-001～003，EPT-TAKEDOWN-001～009、012）
  - 測試：`PosterTakedownHandlerTests` 斷言成功時各新增一筆且在提交之前加入、恢復的時間取自 `IDateTimeProvider`、每一種被拒絕的操作都沒有紀錄、404 說明為「找不到這個活動。」；日誌仍不含原因；取消要求照常傳遞。更新服務註冊快照。
  - 預期 RED：沒有新增紀錄；404 說明為英文。
  - 紀錄（RED／GREEN／重構／還原驗證）：
- [ ] 1.4 端點整合測試（EPT-HISTORY-001～004，EPT-TAKEDOWN-001～013，EPT-PUBLIC-001～003，EPT-LIST-001～005）
  - 測試：`PosterAdminEndpointTests` 新增：不同管理員下架、恢復、再下架後的三筆紀錄；被拒絕的操作不留紀錄；同時下架與同時恢復各只留一筆且為成功者；以資料庫觸發條件或等效方式讓紀錄寫入失敗時，下架與恢復都不改變活動；404 的 `detail`。既有測試（含公開端點、清單、權限、販售不受影響、與熱門搶購同時進行）維持通過。
  - 預期 RED：1.3 完成後新測試可能一次通過，此時以 mutation 證明能失敗：移除寫入紀錄、把紀錄移到提交之後另行儲存。
  - 紀錄（RED／GREEN／重構／mutation）：

## 2. 回滾檢查腳本

- [ ] 2.1 查詢檔與資料庫測試（EPT-ROLLBACK-001）
  - 測試：Infrastructure 整合測試讀取 `scripts/sql/list-taken-down-posters.sql`，在 migration 建立的資料庫執行，斷言四種活動只列出一筆、清單欄位恰為四個且沒有原因、控制字元（換行、歸位、ANSI 與 C1、U+2028、雙向控制各一個代表）換成空白，第二個結果為完成標記與正確筆數，並斷言查詢在唯讀交易執行、執行前後資料相同；沒有符合者時清單為空且筆數為 0。
  - 預期 RED：查詢檔先只放不篩選網址的版本，會多列兩筆。
  - 紀錄（RED／GREEN／重構／mutation）：
- [ ] 2.2 腳本與自我測試（EPT-ROLLBACK-002、003），加入 CI
  - 測試：`scripts/tests/list-taken-down-posters.test.sh` 以替代的執行前綴模擬：有資料且有完成標記時印出內容且結束碼 2、只有筆數為 0 的完成標記時 0、指令成功但沒有任何輸出時 1、有資料但缺完成標記或筆數不符時 1、指令失敗時 1 且沒有「沒有已下架的海報」字樣、指令有部分輸出後才失敗時仍為 1、執行前綴不存在時 1；每個失敗案例都斷言輸出含失敗原因（指令失敗時含該指令的錯誤訊息）；並斷言送進去的內容就是查詢檔、psql 帶有遇錯即停與安靜輸出設定（查詢檔由 Npgsql 測試共用，不得含 psql 中介指令，格式只在命令列設定）、輸出印出實際使用的執行前綴。
  - 預期 RED：腳本空殼固定以 0 結束。
  - 紀錄（RED／GREEN／重構／mutation）：
- [ ] 2.3 以真實 PostgreSQL 執行腳本一次（EPT-ROLLBACK-002、003）
  - TDD：N/A，手動驗證。以暫用的資料庫容器（不使用開發用 db）套用 migration 後，分別驗證有資料、沒有資料、資料表不存在、執行前綴漏了 `-i` 四種結束碼與輸出，完成後刪除暫用容器。
  - 紀錄（命令與輸出原文）：

## 3. 收尾

- [ ] 3.1 部署手冊（TDD：N/A，純文件）
  - `docs/todo/2026-11-02-deployment-prerequisites.md`：新增本次升版與回滾說明、歷史紀錄查詢指令、升版時在舊版全部停止且補登完成之前不要下架或恢復、舊版停止後與重新升版後執行補登腳本（指令帶 `-v ON_ERROR_STOP=1`、K8s 帶 `-i`，並註明成功會顯示 `INSERT 0 n`）、不要退回 migration、清空網址前的備份直接從資料庫取、紀錄沒有清理機制；「回滾到不認得海報下架的版本」第 1 步改為執行腳本，處理後重跑到結束碼 0，並逐一列出開發用 compose、正式 compose 與 K8s 的完整指令；註明腳本須在切換到舊版原始碼之前執行，且從執行到舊版部署完成期間停止使用下架功能；附查出下架資訊不完整的 SQL、修復後重跑 migration 的方式（K8s 須先刪除舊的 Job），並提醒資料庫錯誤訊息可能含下架原因。以 `bash scripts/check-doc-paths.sh` 檢查路徑。
  - 紀錄：
- [ ] 3.2 全套測試（六個後端測試專案、`scripts/tests/list-taken-down-posters.test.sh`、`scripts/tests/check-doc-paths.test.sh`），貼各專案摘要行
  - 紀錄：
- [ ] 3.3 hardener 最終檢查（參數驗證、存在性、狀態、`CancellationToken`、並發、例外邊界、日誌遮蔽）
  - 紀錄：
