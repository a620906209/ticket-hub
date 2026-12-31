證據貼原文。1.x、2.1、3.1 依序：寫測試取得 RED、最小實作、GREEN、重構後重跑。還原驗證全部 N/A：不是 bug fix，也不涉及核心業務邏輯。

自我測試命令，GREEN 皆為全部 PASS、結束碼 0：

- A：`bash scripts/tests/scan-secrets.test.sh`（假的 `docker`，不需要 Docker）
- B：`bash scripts/tests/scan-secrets-real.test.sh`（真實掃描器）

兩份測試的假金鑰都在執行時隨機產生，隨機部分只用數字，不寫入 repo。測試失敗的訊息不得印出假金鑰，因為證據會貼進本檔並進入歷史。測試失敗時印出獨立一行的「兩個空格＋`N failed`」，`verify-test-evidence.sh` 才能判讀。

## 1. 掃描腳本（測試 A）

- [ ] 1.1 前置檢查與準備內容（SCS-SCOPE-004、SCS-FAIL-004，SCS-FAIL-001 的工具無法使用）
  - 測試：淺層 clone；`git`、`jq`、`docker`、`sha256sum`、`base64` 各自不存在；`docker pull` 失敗；受測 repo 沒有任何 commit；`cat-file` 回報 `missing`；另以假的 `git` 分別讓 `fetch`、`rev-list`、`cat-file`、`mktree`、`read-tree`、`checkout-index`、`log` 先輸出部分內容再以非 0 結束。各自結束碼 2，輸出含缺少的工具名稱或失敗的步驟名稱，且沒有通過訊息與 `docker run` 紀錄；淺層 clone 的輸出另須說明需要完整歷史。SHA 清單與分隔行數量不同時回 2。另以假的 `sed` 與 `cp` 中途失敗，以及 `sed` 輸出被截斷但結束碼為 0，確認 `text/` 產生不完整時回 2。結束後暫存目錄已刪除。
  - 先建立只回 0 的腳本骨架。預期 RED：上述情況都回 0。
  - 實作：design 決策 2 步驟 1～7，步驟 1 的豁免清單解析（1.3）與步驟 5 的 `blobs/` 檔案數及大小檢查（1.2）除外。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.2 執行掃描與完整性判定（SCS-FAIL-001～003、005、SCS-OUTPUT-003、SCS-IMAGE-001）
  - 測試：掃描器結束碼 1、結束碼 125、stdout 有非 JSON 行、命中缺少必要欄位、命中的檔案不是匯出的檔案、183 但沒有命中、0 但有命中、缺少完成訊息、`chunks` 為 0（後兩項的掃描器結束碼為 0、沒有命中）；另以假的 `git` 讓匯出少一個檔案；已回報完成，但 stderr 另有 `level` 為 `error` 的紀錄或非 JSON 行，結束碼分別為 0 與 183（兩者都依紀錄的 `path` 指出檔案與加入它的 commit；假 `docker` 回傳的路徑與真實掃描器相同，為 `/scan/blobs/<SHA>` 與 `/scan/text/<SHA>`；檔名含換行、`::error::` 或 `##[` 時同樣依 design 決策 5 輸出，`path` 不是「匯出的檔案」時不輸出它）。每項都是結束碼 2，且沒有通過訊息；輸出要能區分「沒有完成（含掃描器結束碼）」「輸出無法判讀」「內容不完整」「有檔案沒有掃完」。`text/` 與 `blobs/` 的相同命中只算一筆；行號在 1.4 才輸出，這裡以去除重複後的筆數為 1 證明 `text/` 的行號已減 1。另斷言 `docker run` 的參數含 `--network none`、`--no-verification`、`--no-update`、`--no-ignore-tag`、`--fail`、`--fail-on-scan-errors`，映像符合 digest 格式，掛載只有一個，且為 `--mount type=bind`、`target=/scan`、`readonly`；假 `docker` 另記錄掛載來源的內容，只有 `blobs/`、`text/` 與 commit 訊息檔。假的 `jq`、`sha256sum`、`base64` 分別在掃描後中途失敗時回 2。
  - 預期 RED：腳本尚未呼叫掃描器，這些情況都回 0，且沒有 `docker run` 紀錄。匯出少一個檔案的案例例外：1.1 的 `text/` 檢查已使它回 2，RED 以輸出沒有說明「內容不完整」取得。
  - 實作：design 決策 1、2 步驟 5 與 8、決策 2 的「對應回原始位置」、決策 3（筆數相加的檢查在 1.3），以及決策 5 的錯誤紀錄路徑處理與檔案路徑輸出。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.3 豁免清單（SCS-ALLOW-001～004）
  - 測試：全部命中已列入時回 0 並輸出筆數；全部命中已列入但 stderr 有錯誤紀錄時仍回 2（SCS-FAIL-005）；掃描器結束碼 183、全部命中已列入，但缺少完成訊息或 `chunks` 為 0 時回 2（SCS-FAIL-002）；比對豁免時的 `jq` 只輸出部分命中但結束碼為 0，已豁免與未豁免的筆數不等於總數時回 2；同檔案另有未列入的值時回 1 且只列出該筆；相同值但偵測器不同時回 1；值含換行時仍能比對；清單為 CRLF 換行且含空行時仍可解析；清單不存在、雜湊長度錯誤、大寫雜湊、缺少理由（含 CRLF 下只有 `#`）時回 2 並輸出清單路徑，後三者指出行號。
  - 預期 RED：尚未讀取清單，已列入的命中仍回 1，格式錯誤沒有被指出。
  - 實作：design 決策 4、決策 2 步驟 1 的清單解析、決策 3 的筆數相加檢查，含 `.security/secret-scan-allowlist.txt` 的初始 4 筆。
  - 紀錄（RED／GREEN／重構）：
- [ ] 1.4 輸出內容（SCS-OUTPUT-001、SCS-OUTPUT-002）
  - 測試：命中輸出含偵測器名稱、檔案、行號、commit、SHA-256；完整輸出不含 `Raw`、`RawV2`、`Redacted`、`SecretParts`。偵測器名稱含空白或 `::` 時回 2，且不輸出該名稱。掃描器失敗，且 stdout 的非 JSON 行、stderr 的 `msg` 或 `error` 含有該值時，完整輸出不含該值，但含掃描器的結束碼；其中一例的 stdout 是空的。命中沒有行號時輸出「行號不明」並回 1。查不到對應 commit 時列出 blob SHA 並回 1。檔名含換行與 `::error::` 時，沒有任何輸出行以 `::` 開頭；檔名含 `##[error]` 時，完整輸出不含 `##[`。掃描器結束碼 1 但已回報命中時回 2，仍列出命中。
  - 預期 RED：1.3 完成後的輸出只有筆數與判定，缺少位置資訊。不含值的斷言一開始就會通過，另以 `bash scripts/verify-test-evidence.sh mutate` 改成輸出 `Raw` 證明會失敗；再改成轉印 stderr，證明 stdout 為空的案例會失敗。
  - 實作：design 決策 5 其餘部分。
  - 紀錄（RED／mutate／GREEN／重構）：

## 2. 真實掃描器

- [ ] 2.1 拋棄式 repo（測試 B；SCS-SCOPE-001～003、005～006、SCS-FAIL-005、SCS-ALLOW-005、SCS-OUTPUT-001）
  - 測試：加入後刪除、只在合併 commit 加入、只在合併 commit 加入後刪除、改名同時加入後刪除、commit 訊息、加上 `trufflehog:ignore`，各自回 1 並指出正確的 commit、檔案與行號（commit 訊息只需正確 commit 與標示），輸出不含假金鑰；金鑰位於檔案約 300 KB 之後、位於前面已累積約 200 KB 訊息的 commit 訊息時，前者的 commit 與行號、後者的 commit 仍正確；金鑰以明文位於 SVG、PDF、PNG、GIF、JPEG、WOFF2 檔案時，指出正確的 commit、檔案與行號；位於完整的 gzip 內時，指出正確的 commit 與檔案；repo 含內容開頭損毀的 gzip（保留 10 位元組檔頭，其後改為 `0xff`）時回 2，並指出該檔案與加入它的 commit；沒有金鑰的 repo 回 0，其中一則 commit 訊息含 `sonarqube`，且不是最舊的 commit（後面才會有分隔行），確認分隔行不會造成命中；從 worktree 與 detached HEAD 執行結果相同；不可到達的分支上的金鑰不命中。
  - 掃描器行為由 1.x 的實作串起，可能一寫好就通過。RED 以 `mutate` 取得，一次一個：把 `rev-list --objects scan` 限制為只列最新 commit，加入後刪除的案例失敗；拿掉定位時的 `--diff-merges=separate`，合併 commit 的案例失敗；拿掉 commit 訊息匯出，該案例失敗；拿掉 `--no-ignore-tag`，忽略註解的案例失敗；不掃 `text/`，SVG 與 PDF 等案例失敗；不掃 `blobs/`，gzip 案例失敗。
  - 紀錄（mutate／GREEN／重構）：
- [ ] 2.2 掃描本專案（SCS-CI-001）
  - `bash scripts/scan-secrets.sh` 結束碼 0，輸出的豁免筆數大於 0。再以空的清單執行，結束碼 1，且列出的命中只有這 4 個值；有其他命中時停下回報，不得直接加入清單。記錄本機耗時；push 後另記錄 CI 的 `security` job 耗時，超過 5 分鐘時調高逾時設定。掃描只看已 commit 的內容，因此本 change 的檔案 commit 後、push 前要再執行一次。
  - TDD N/A：這是對實際內容的一次驗證，之後由 CI 每次執行。
  - 紀錄：

## 3. CI 與文件

- [ ] 3.1 `security` job（SCS-CI-002）
  - 測試：在測試 A 檢查 `ci.yml`：觸發條件含 `pull_request`、push 到 `master`、`workflow_dispatch`，沒有 `paths`、`paths-ignore`、`branches-ignore`、`types`，且 `branches` 只出現在 push；`security` job 有 `fetch-depth: 0` 與 `persist-credentials: false`，依序執行兩份自我測試與掃描腳本，掃描指令整行等於 `bash scripts/scan-secrets.sh`；job 內沒有 `needs:`、`if:`、`continue-on-error`、`secrets.`、`permissions:`；頂層權限只有 `contents: read`。
  - 預期 RED：`ci.yml` 沒有 `security` job。另以暫存副本逐一確認檢查會失敗：加入 `paths-ignore`、移除 `fetch-depth: 0`、加入 `continue-on-error`。
  - 實作：design 決策 6。
  - 紀錄（RED／GREEN／重構）：
- [ ] 3.2 說明文件
  - `docs/2026-12-31-secret-scanning.md`：失敗時的處理（先撤銷金鑰，再判斷是否清除歷史；force push 移除 commit 不能取代撤銷，GitHub 上仍可能以 SHA 讀到）、如何確認值無害並加入豁免（含命中值只是識別碼的情況、理由的寫法，以及審查時要確認已撤銷的金鑰有寫撤銷日期）、結束碼的意義、在本機查看掃描器原始訊息的指令、掃描器版本與 digest 的更新步驟（以 `docker buildx imagetools inspect` 取得多架構索引的 digest）、與本機 hook 及 GitHub push protection 的分工、掃不到的內容（design 的 Risks，以及掃描器對壓縮檔的層數、大小與時間上限）、有檔案沒有掃完時的處理。同一個 SHA-256 會在每個檔案版本各出現一次，最早的 commit 是加入它的位置，也要寫明。`docs/review/TODO.md` M-4 與階段 4 ⑪ 註記 secret 掃描由本 change 處理。
  - TDD N/A：純文件。驗證：`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：
- [ ] 3.3 hardener 最終檢查與送審前靜態檢查
  - hardener 的檢查項目針對 .NET 分層；本 change 只套用其中的資源釋放、失敗不得靜默與輸出遮蔽，逐項對照腳本。
  - 靜態檢查：`openspec validate ci-secret-scan`、`bash scripts/check-doc-paths.sh`、`bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`。
  - 紀錄：
