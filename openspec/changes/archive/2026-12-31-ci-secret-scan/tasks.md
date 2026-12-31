證據貼原文。1.x、2.1、3.1 依序：寫測試取得 RED、最小實作、GREEN、重構後重跑。1.x、2.1、3.1 的還原驗證為 N/A：不是 bug fix，也不涉及核心業務邏輯。4.x 用 `mutate`。

自我測試命令，GREEN 皆為全部 PASS、結束碼 0：

- A：`bash scripts/tests/scan-secrets.test.sh`（假的 `docker`，不需要 Docker）
- B：`bash scripts/tests/scan-secrets-real.test.sh`（真實掃描器）

兩份測試的假金鑰都在執行時隨機產生，隨機部分只用數字，不寫入 repo。測試失敗的訊息不得印出假金鑰，因為證據會貼進本檔並進入歷史。測試失敗時印出獨立一行的「兩個空格＋`N failed`」，`verify-test-evidence.sh` 才能判讀。

## 1. 掃描腳本（測試 A）

- [x] 1.1 前置檢查與準備內容（SCS-SCOPE-004、SCS-FAIL-004，SCS-FAIL-001 的工具無法使用）
  - 測試：淺層 clone；`git`、`jq`、`docker`、`sha256sum`、`base64` 各自不存在；`docker pull` 失敗；受測 repo 沒有任何 commit；`cat-file` 回報 `missing`；另以假的 `git` 分別讓 `fetch`、`rev-list`、`cat-file`、`mktree`、`read-tree`、`checkout-index`、`log` 先輸出部分內容再以非 0 結束。各自結束碼 2，輸出含缺少的工具名稱或失敗的步驟名稱，且沒有通過訊息與 `docker run` 紀錄；淺層 clone 的輸出另須說明需要完整歷史。SHA 清單與分隔行數量不同時回 2。另以假的 `sed` 與 `cp` 中途失敗，以及 `sed` 輸出被截斷但結束碼為 0，確認 `text/` 產生不完整時回 2。結束後暫存目錄已刪除。
  - 先建立只回 0 的腳本骨架。預期 RED：上述情況都回 0。
  - 實作：design 決策 2 步驟 1～7，步驟 1 的豁免清單解析（1.3）與步驟 5 的 `blobs/` 檔案數及大小檢查（1.2）除外。
  - 紀錄（RED／GREEN／重構）：

    RED（正式實作前，`scripts/scan-secrets.sh` 只有 `exit 0` 的骨架；目標行為是前置條件或準備步驟失敗時回 2，骨架一律回 0）。

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: shallow clone status: expected [2], got [0]
    FAIL: shallow clone: output lacks [完整歷史]
    FAIL: missing git status: expected [2], got [0]
    FAIL: missing git: output lacks [缺少必要工具：git]
    FAIL: missing jq status: expected [2], got [0]
    FAIL: missing jq: output lacks [缺少必要工具：jq]
    FAIL: missing docker status: expected [2], got [0]
    FAIL: missing docker: output lacks [缺少必要工具：docker]
    FAIL: missing sha256sum status: expected [2], got [0]
    FAIL: missing sha256sum: output lacks [缺少必要工具：sha256sum]
    FAIL: missing base64 status: expected [2], got [0]
    FAIL: missing base64: output lacks [缺少必要工具：base64]
    FAIL: docker pull fails status: expected [2], got [0]
    FAIL: docker pull fails: output lacks [取得掃描器映像]
    FAIL: repository without commits status: expected [2], got [0]
    FAIL: repository without commits: output lacks [取得歷史]
    FAIL: cat-file reports missing object status: expected [2], got [0]
    FAIL: cat-file reports missing object: output lacks [列出檔案版本]
    FAIL: git fetch fails status: expected [2], got [0]
    FAIL: git fetch fails: output lacks [取得歷史]
    FAIL: git rev-list fails status: expected [2], got [0]
    FAIL: git rev-list fails: output lacks [列出檔案版本]
    FAIL: git cat-file fails status: expected [2], got [0]
    FAIL: git cat-file fails: output lacks [列出檔案版本]
    FAIL: git mktree fails status: expected [2], got [0]
    FAIL: git mktree fails: output lacks [匯出檔案]
    FAIL: git read-tree fails status: expected [2], got [0]
    FAIL: git read-tree fails: output lacks [匯出檔案]
    FAIL: git checkout-index fails status: expected [2], got [0]
    FAIL: git checkout-index fails: output lacks [匯出檔案]
    FAIL: git log fails status: expected [2], got [0]
    FAIL: git log fails: output lacks [匯出 commit 訊息]
    FAIL: commit list and separators differ status: expected [2], got [0]
    FAIL: commit list and separators differ: output lacks [匯出 commit 訊息]
    FAIL: sed fails status: expected [2], got [0]
    FAIL: sed fails: output lacks [匯出檔案]
    FAIL: cp fails status: expected [2], got [0]
    FAIL: cp fails: output lacks [匯出檔案]
    FAIL: sed truncates output and exits 0 status: expected [2], got [0]
    FAIL: sed truncates output and exits 0: output lacks [匯出檔案]
      40 failed
    exit=1
    ```

    測試含一個對照案例 `nothing fails`（沒有注入失敗時回 0），避免失敗案例因其他原因通過。實作途中它抓到受限 PATH 讓 `git fetch` 找不到 `sh`，之後改為只有缺工具案例使用受限 PATH；上面的 RED 是改完測試後以骨架重取的。

    GREEN：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    重構：N/A。
- [x] 1.2 執行掃描與完整性判定（SCS-FAIL-001～003、005、SCS-OUTPUT-003、SCS-IMAGE-001）
  - 測試：掃描器結束碼 1、結束碼 125、stdout 有非 JSON 行、命中缺少必要欄位、命中的檔案不是匯出的檔案、183 但沒有命中、0 但有命中、缺少完成訊息、`chunks` 為 0（後兩項的掃描器結束碼為 0、沒有命中）；另以假的 `git` 讓匯出少一個檔案；已回報完成，但 stderr 另有 `level` 為 `error` 的紀錄或非 JSON 行，結束碼分別為 0 與 183（兩者都依紀錄的 `path` 指出檔案與加入它的 commit；假 `docker` 回傳的路徑與真實掃描器相同，為 `/scan/blobs/<SHA>` 與 `/scan/text/<SHA>`；檔名含換行、`::error::` 或 `##[` 時同樣依 design 決策 5 輸出，`path` 不是「匯出的檔案」時不輸出它）。每項都是結束碼 2，且沒有通過訊息；輸出要能區分「沒有完成（含掃描器結束碼）」「輸出無法判讀」「內容不完整」「有檔案沒有掃完」。`text/` 與 `blobs/` 的相同命中只算一筆；行號在 1.4 才輸出，這裡以去除重複後的筆數為 1 證明 `text/` 的行號已減 1。另斷言 `docker run` 的參數含 `--network none`、`--no-verification`、`--no-update`、`--no-ignore-tag`、`--fail`、`--fail-on-scan-errors`，映像符合 digest 格式，掛載只有一個，且為 `--mount type=bind`、`target=/scan`、`readonly`；假 `docker` 另記錄掛載來源的內容，只有 `blobs/`、`text/` 與 commit 訊息檔。假的 `jq`、`sha256sum`、`base64` 分別在掃描後中途失敗時回 2。
  - 預期 RED：腳本尚未呼叫掃描器，這些情況都回 0，且沒有 `docker run` 紀錄。匯出少一個檔案的案例例外：1.1 的 `text/` 檢查已使它回 2，RED 以輸出沒有說明「內容不完整」取得。
  - 實作：design 決策 1、2 步驟 5 與 8、決策 2 的「對應回原始位置」、決策 3（筆數相加的檢查在 1.3），以及決策 5 的錯誤紀錄路徑處理與檔案路徑輸出。
  - 紀錄（RED／GREEN／重構）：

    RED（目標行為是呼叫掃描器並依結果判定；1.1 的腳本不呼叫掃描器，一律回 0）。以下是 GREEN 後把腳本暫時退回 1.1 的行為（移除掃描與判定、`blobs/` 檢查與「內容不完整」字樣）、用同一份測試重取的輸出；第一次在實作前取得的結果相同（81 failed）。

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: clean scan passes: output lacks [掃描通過]
    FAIL: clean scan passes: docker run lacks argument [--rm]
    FAIL: clean scan passes: docker run lacks argument [--network]
    FAIL: clean scan passes: docker run lacks argument [none]
    FAIL: clean scan passes: docker run lacks argument [filesystem]
    FAIL: clean scan passes: docker run lacks argument [/scan]
    FAIL: clean scan passes: docker run lacks argument [--no-update]
    FAIL: clean scan passes: docker run lacks argument [--no-verification]
    FAIL: clean scan passes: docker run lacks argument [--no-ignore-tag]
    FAIL: clean scan passes: docker run lacks argument [--json]
    FAIL: clean scan passes: docker run lacks argument [--fail]
    FAIL: clean scan passes: docker run lacks argument [--fail-on-scan-errors]
    FAIL: clean scan passes: network is not disabled
    FAIL: clean scan passes: image is not pinned by digest
    FAIL: clean scan passes mount count: expected [1], got []
    FAIL: clean scan passes: mount is not a read-only bind on /scan
    FAIL: clean scan passes mounted content: expected [blobs
    commit-messages.txt
    text], got []
    FAIL: scanner exits 1 status: expected [2], got [0]
    FAIL: scanner exits 1: output lacks [掃描沒有完成]
    FAIL: scanner exits 1: output lacks [掃描器結束碼 1]
    FAIL: scanner exits 125 status: expected [2], got [0]
    FAIL: scanner exits 125: output lacks [掃描沒有完成]
    FAIL: scanner exits 125: output lacks [掃描器結束碼 125]
    FAIL: stdout is not JSON status: expected [2], got [0]
    FAIL: stdout is not JSON: output lacks [輸出無法判讀]
    FAIL: hit without DetectorName status: expected [2], got [0]
    FAIL: hit without DetectorName: output lacks [輸出無法判讀]
    FAIL: hit without Raw status: expected [2], got [0]
    FAIL: hit without Raw: output lacks [輸出無法判讀]
    FAIL: hit without file status: expected [2], got [0]
    FAIL: hit without file: output lacks [輸出無法判讀]
    FAIL: hit in unexported file /scan/other.txt status: expected [2], got [0]
    FAIL: hit in unexported file /scan/other.txt: output lacks [輸出無法判讀]
    FAIL: hit in unexported file /scan/blobs/0000000000000000000000000000000000000000 status: expected [2], got [0]
    FAIL: hit in unexported file /scan/blobs/0000000000000000000000000000000000000000: output lacks [輸出無法判讀]
    FAIL: hit in unexported file /elsewhere/blobs/11a308a61ebab4b6a60ec7fb966570e4b7ff151c status: expected [2], got [0]
    FAIL: hit in unexported file /elsewhere/blobs/11a308a61ebab4b6a60ec7fb966570e4b7ff151c: output lacks [輸出無法判讀]
    FAIL: 183 without hits status: expected [2], got [0]
    FAIL: 183 without hits: output lacks [輸出無法判讀]
    FAIL: 0 with hits status: expected [2], got [0]
    FAIL: 0 with hits: output lacks [輸出無法判讀]
    FAIL: no finished message status: expected [2], got [0]
    FAIL: no finished message: output lacks [內容不完整]
    FAIL: zero chunks status: expected [2], got [0]
    FAIL: zero chunks: output lacks [內容不完整]
    FAIL: one file is not exported: output lacks [內容不完整]
    FAIL: file error with status 0 in blobs status: expected [2], got [0]
    FAIL: file error with status 0 in blobs: output lacks [有檔案沒有掃完]
    FAIL: file error with status 0 in blobs: output lacks ["notes.txt"]
    FAIL: file error with status 0 in blobs: output lacks [24cf85d6f58ffcb64bdd8df840a9a48c289152f6]
    FAIL: file error with status 0 in blobs: output lacks [87f0744339867d2feb5b9081c201371fc59292ce]
    FAIL: file error with status 0 in text status: expected [2], got [0]
    FAIL: file error with status 0 in text: output lacks [有檔案沒有掃完]
    FAIL: file error with status 0 in text: output lacks ["notes.txt"]
    FAIL: file error with status 0 in text: output lacks [24cf85d6f58ffcb64bdd8df840a9a48c289152f6]
    FAIL: file error with status 0 in text: output lacks [87f0744339867d2feb5b9081c201371fc59292ce]
    FAIL: non JSON stderr with status 0 status: expected [2], got [0]
    FAIL: non JSON stderr with status 0: output lacks [有檔案沒有掃完]
    FAIL: file error with status 183 in blobs status: expected [2], got [0]
    FAIL: file error with status 183 in blobs: output lacks [有檔案沒有掃完]
    FAIL: file error with status 183 in blobs: output lacks ["notes.txt"]
    FAIL: file error with status 183 in blobs: output lacks [24cf85d6f58ffcb64bdd8df840a9a48c289152f6]
    FAIL: file error with status 183 in blobs: output lacks [87f0744339867d2feb5b9081c201371fc59292ce]
    FAIL: file error with status 183 in text status: expected [2], got [0]
    FAIL: file error with status 183 in text: output lacks [有檔案沒有掃完]
    FAIL: file error with status 183 in text: output lacks ["notes.txt"]
    FAIL: file error with status 183 in text: output lacks [24cf85d6f58ffcb64bdd8df840a9a48c289152f6]
    FAIL: file error with status 183 in text: output lacks [87f0744339867d2feb5b9081c201371fc59292ce]
    FAIL: non JSON stderr with status 183 status: expected [2], got [0]
    FAIL: non JSON stderr with status 183: output lacks [有檔案沒有掃完]
    FAIL: error path is not an exported file status: expected [2], got [0]
    FAIL: error path is not an exported file: output lacks [有檔案沒有掃完]
    FAIL: file error on unusual file name status: expected [2], got [0]
    FAIL: file error on unusual file name: output lacks [有檔案沒有掃完]
    FAIL: file error on unusual file name: output lacks ["a\n::error::b##\u005berror]c"]
    FAIL: file error on unusual file name: output lacks [24fd0313e0722a015e202ed158fb2026f75cfa9b]
    FAIL: same hit in both copies counts once status: expected [1], got [0]
    FAIL: same hit in both copies counts once: output lacks [未豁免的命中：1 筆]
    FAIL: jq fails after scan status: expected [2], got [0]
    FAIL: sha256sum fails after scan status: expected [2], got [0]
    FAIL: base64 fails after scan status: expected [2], got [0]
      81 failed
    exit=1
    ```

    GREEN：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    實作中第一次 GREEN 前有 29 項失敗：`"${records[@]%$'\r'}"` 寫在陣列賦值內時，Git Bash 沒有去掉 `jq.exe` 的 CR。改用 CR 變數後通過。

    重構：N/A。
- [x] 1.3 豁免清單（SCS-ALLOW-001～004）
  - 測試：全部命中已列入時回 0 並輸出筆數；全部命中已列入但 stderr 有錯誤紀錄時仍回 2（SCS-FAIL-005）；掃描器結束碼 183、全部命中已列入，但缺少完成訊息或 `chunks` 為 0 時回 2（SCS-FAIL-002）；比對豁免時的 `jq` 只輸出部分命中但結束碼為 0，已豁免與未豁免的筆數不等於總數時回 2；同檔案另有未列入的值時回 1 且只列出該筆；相同值但偵測器不同時回 1；值含換行時仍能比對；清單為 CRLF 換行且含空行時仍可解析；清單不存在、雜湊長度錯誤、大寫雜湊、缺少理由（含 CRLF 下只有 `#`）時回 2 並輸出清單路徑，後三者指出行號。
  - 預期 RED：尚未讀取清單，已列入的命中仍回 1，格式錯誤沒有被指出。
  - 實作：design 決策 4、決策 2 步驟 1 的清單解析、決策 3 的筆數相加檢查，含 `.security/secret-scan-allowlist.txt` 的初始 4 筆。
  - 紀錄（RED／GREEN／重構）：


    RED（尚未讀取清單）：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: all hits are allowed status: expected [0], got [1]
    FAIL: all hits are allowed: output lacks [掃描通過]
    FAIL: all hits are allowed: output lacks [已豁免 2 筆]
    FAIL: allowlist matching is truncated status: expected [2], got [1]
    FAIL: allowlist matching is truncated: output lacks [輸出無法判讀]
    FAIL: another value in the same file: output lacks [未豁免的命中：1 筆]
    FAIL: another value in the same file: output lacks [已豁免 1 筆]
    FAIL: value with newline status: expected [0], got [1]
    FAIL: value with newline: output lacks [已豁免 1 筆]
    FAIL: allowlist with CRLF and blank lines status: expected [0], got [1]
    FAIL: allowlist is missing status: expected [2], got [0]
    FAIL: allowlist is missing: output must not contain [掃描通過]
    FAIL: allowlist is missing: output lacks [/tmp/tmp.cQ202VjqyP/case.vCqRrR/allowlist]
    FAIL: allowlist is missing: scanner was run
    FAIL: allowlist short hash status: expected [2], got [0]
    FAIL: allowlist short hash: output must not contain [掃描通過]
    FAIL: allowlist short hash: output lacks [/tmp/tmp.cQ202VjqyP/case.Q1wP7P/allowlist]
    FAIL: allowlist short hash: output lacks [第 2 行]
    FAIL: allowlist short hash: scanner was run
    FAIL: allowlist uppercase hash status: expected [2], got [0]
    FAIL: allowlist uppercase hash: output must not contain [掃描通過]
    FAIL: allowlist uppercase hash: output lacks [/tmp/tmp.cQ202VjqyP/case.MTVgkg/allowlist]
    FAIL: allowlist uppercase hash: output lacks [第 2 行]
    FAIL: allowlist uppercase hash: scanner was run
    FAIL: allowlist no reason status: expected [2], got [0]
    FAIL: allowlist no reason: output must not contain [掃描通過]
    FAIL: allowlist no reason: output lacks [/tmp/tmp.cQ202VjqyP/case.HXRFS3/allowlist]
    FAIL: allowlist no reason: output lacks [第 2 行]
    FAIL: allowlist no reason: scanner was run
    FAIL: allowlist empty reason status: expected [2], got [0]
    FAIL: allowlist empty reason: output must not contain [掃描通過]
    FAIL: allowlist empty reason: output lacks [/tmp/tmp.cQ202VjqyP/case.0Ci0hD/allowlist]
    FAIL: allowlist empty reason: output lacks [第 2 行]
    FAIL: allowlist empty reason: scanner was run
    FAIL: allowlist empty reason with CRLF status: expected [2], got [0]
    FAIL: allowlist empty reason with CRLF: output must not contain [掃描通過]
    FAIL: allowlist empty reason with CRLF: output lacks [/tmp/tmp.cQ202VjqyP/case.rZH7HV/allowlist]
    FAIL: allowlist empty reason with CRLF: output lacks [第 2 行]
    FAIL: allowlist empty reason with CRLF: scanner was run
      39 failed
    exit=1
    ```

    GREEN：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    清單初始 4 筆：以腳本的暫存副本（只把 `report` 換成印出偵測器與 SHA-256，不印命中值）掃描 HEAD，共 23 筆命中、4 個不同的值，全部是 `SQLServer`，出現位置為遮蔽測試、壓測 seeder 測試與引用它們的規格文件。

    重構：N/A，解析與比對各為一個 function，沒有重複。
- [x] 1.4 輸出內容（SCS-OUTPUT-001、SCS-OUTPUT-002）
  - 測試：命中輸出含偵測器名稱、檔案、行號、commit、SHA-256；完整輸出不含 `Raw`、`RawV2`、`Redacted`、`SecretParts`。偵測器名稱含空白或 `::` 時回 2，且不輸出該名稱。掃描器失敗，且 stdout 的非 JSON 行、stderr 的 `msg` 或 `error` 含有該值時，完整輸出不含該值，但含掃描器的結束碼；其中一例的 stdout 是空的。命中沒有行號時輸出「行號不明」並回 1。查不到對應 commit 時列出 blob SHA 並回 1。檔名含換行與 `::error::` 時，沒有任何輸出行以 `::` 開頭；檔名含 `##[error]` 時，完整輸出不含 `##[`。掃描器結束碼 1 但已回報命中時回 2，仍列出命中。
  - 預期 RED：1.3 完成後的輸出只有筆數與判定，缺少位置資訊。不含值的斷言一開始就會通過，另以 `bash scripts/verify-test-evidence.sh mutate` 改成輸出 `Raw` 證明會失敗；再改成轉印 stderr，證明 stdout 為空的案例會失敗。
  - 實作：design 決策 5 其餘部分。
  - 紀錄（RED／mutate／GREEN／重構）：


    RED（尚未輸出位置資訊）：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: hits list their location: output lacks [SQLServer]
    FAIL: hits list their location: output lacks [23f1311faad7f4f5dfde2c9a0fb7f3a4d8ceb809aa04a119c0de40ffa2960789]
    FAIL: hits list their location: output lacks [檔案 "app.conf"]
    FAIL: hits list their location: output lacks [50f3f33a37d38c3656175f3ddb84e57cbd5a5873]
    FAIL: hits list their location: output lacks [行 1]
    FAIL: hits list their location: output lacks [檔案 "notes.txt"]
    FAIL: hits list their location: output lacks [533f479e93e4088d6bdcbac00719c5c1c2a41bc6]
    FAIL: hits list their location: output lacks [行 2]
    FAIL: hit in commit message line 2: output lacks [commit 訊息  commit 533f479e93e4088d6bdcbac00719c5c1c2a41bc6]
    FAIL: hit in commit message line 2: output lacks [23f1311faad7f4f5dfde2c9a0fb7f3a4d8ceb809aa04a119c0de40ffa2960789]
    FAIL: hit in commit message line 6: output lacks [commit 訊息  commit 50f3f33a37d38c3656175f3ddb84e57cbd5a5873]
    FAIL: hit in commit message line 6: output lacks [23f1311faad7f4f5dfde2c9a0fb7f3a4d8ceb809aa04a119c0de40ffa2960789]
    FAIL: hit without line number: output lacks [行號不明]
    FAIL: hit without line number: output lacks [50f3f33a37d38c3656175f3ddb84e57cbd5a5873]
    FAIL: scanner exits 1 after reporting hits: output lacks [檔案 "app.conf"]
    FAIL: scanner exits 1 after reporting hits: output lacks [50f3f33a37d38c3656175f3ddb84e57cbd5a5873]
    FAIL: scanner exits 1 after reporting hits: output lacks [23f1311faad7f4f5dfde2c9a0fb7f3a4d8ceb809aa04a119c0de40ffa2960789]
    FAIL: allowed hit is not listed: output lacks [b908ad91d3e0b7c5783660de444a894cfdac620dbe354ff7eb814603d1c8c84f]
    FAIL: commit of hit is not found: output lacks [blob 11a308a61ebab4b6a60ec7fb966570e4b7ff151c]
    FAIL: looking up the commit fails status: expected [2], got [1]
    FAIL: looking up the commit fails: output lacks [blob 11a308a61ebab4b6a60ec7fb966570e4b7ff151c]
    FAIL: looking up the commit fails: output lacks [查詢 commit 失敗]
    FAIL: same blob is looked up once lookups: expected [1], got []
    FAIL: same blob is looked up once: output lacks [行 2]
    FAIL: hit on unusual file name: output lacks ["a\n::error::b##\u005berror]c"]
      25 failed
    exit=1
    ```

    mutate 1（輸出解碼後的 `Raw`）：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from '$blob_location  $line  SHA-256 $hash' --to '$blob_location  $line  SHA-256 $hash $(cat "$work_dir/value" 2>/dev/null)' -- bash scripts/tests/scan-secrets.test.sh
    mutation: $blob_location  $line  SHA-256 $hash -> $blob_location  $line  SHA-256 $hash $(cat "$work_dir/value" 2>/dev/null)
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: same hit in both copies counts once: output leaks a fake secret
    FAIL: hits list their location: output must not contain [db.example.internal]
    FAIL: hits list their location: output leaks a fake secret
      3 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate 2（轉印掃描器的 stderr；`stderr-only` 即 stdout 為空的案例）：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from '<掃描失敗的標題列>' --to '<同一列>; cat "$work_dir/stderr"' -- bash scripts/tests/scan-secrets.test.sh
    mutation: echo "掃描失敗：$reason（掃描器結束碼 $scanner_status）" -> echo "掃描失敗：$reason（掃描器結束碼 $scanner_status）"; cat "$work_dir/stderr"
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: file error with status 0 in blobs: output must not contain [unable to handle file]
    FAIL: file error with status 0 in text: output must not contain [unable to handle file]
    FAIL: non JSON stderr with status 0: output must not contain [panic: something]
    FAIL: file error with status 183 in blobs: output must not contain [unable to handle file]
    FAIL: file error with status 183 in text: output must not contain [unable to handle file]
    FAIL: non JSON stderr with status 183: output must not contain [panic: something]
    FAIL: error path is not an exported file: output must not contain [zzz-marker]
    FAIL: scanner fails with secret in stdout-and-stderr: output leaks a fake secret
    FAIL: scanner fails with secret in stderr-only: output leaks a fake secret
      9 failed
    結果：測試如預期失敗
    exit=0
    ```

    GREEN：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    重構：位置查詢、描述、列印拆成各自的 function；`print_unscanned` 沿用 `locate_blob`，沒有重複的查詢邏輯。mutate 1 第一次執行時發現測試的 `assert_excludes "$raw"` 失敗訊息會印出假值，已改用不印值的 `assert_no_secret`，上面是修正後的輸出。

## 2. 真實掃描器

- [x] 2.1 拋棄式 repo（測試 B；SCS-SCOPE-001～003、005～006、SCS-FAIL-005、SCS-ALLOW-005、SCS-OUTPUT-001）
  - 測試：加入後刪除、只在合併 commit 加入、只在合併 commit 加入後刪除、改名同時加入後刪除、commit 訊息、加上 `trufflehog:ignore`，各自回 1 並指出正確的 commit、檔案與行號（commit 訊息只需正確 commit 與標示），輸出不含假金鑰；金鑰位於檔案約 300 KB 之後、位於前面已累積約 200 KB 訊息的 commit 訊息時，前者的 commit 與行號、後者的 commit 仍正確；金鑰以明文位於 SVG、PDF、PNG、GIF、JPEG、WOFF2 檔案時，指出正確的 commit、檔案與行號；位於完整的 gzip 內時，指出正確的 commit 與檔案；repo 含內容開頭損毀的 gzip（保留 10 位元組檔頭，其後改為 `0xff`）時回 2，並指出該檔案與加入它的 commit；沒有金鑰的 repo 回 0，其中一則 commit 訊息含 `sonarqube`，且不是最舊的 commit（後面才會有分隔行），確認分隔行不會造成命中；從 worktree 與 detached HEAD 執行結果相同；不可到達的分支上的金鑰不命中。
  - 掃描器行為由 1.x 的實作串起，可能一寫好就通過。RED 以 `mutate` 取得，一次一個：把 `rev-list --objects scan` 限制為只列最新 commit，加入後刪除的案例失敗；拿掉定位時的 `--diff-merges=separate`，合併 commit 的案例失敗；拿掉 commit 訊息匯出，該案例失敗；拿掉 `--no-ignore-tag`，忽略註解的案例失敗；不掃 `text/`，SVG 與 PDF 等案例失敗；不掃 `blobs/`，gzip 案例失敗。
  - 紀錄（mutate／GREEN／重構）：


    測試 B 寫好後首次執行即通過（58 秒），以下依 task 用 `mutate` 取得 RED，一次一個；每次之後以 `cmp` 確認腳本已還原。

    mutate a 只列最新 commit 的物件：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: rev-list --objects --no-object-names scan -> rev-list --objects --no-object-names --max-count=1 scan
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: added then deleted status: expected [1], got [0]
    FAIL: added then deleted: output lacks [檔案 "app.conf"  commit 01586f56c5b2cc0f4d06ed7c2d76df922a64fd1a  行 1  SHA-256 ]
    FAIL: from a worktree status: expected [1], got [0]
    FAIL: from a detached HEAD status: expected [1], got [0]
    FAIL: added only in a merge commit then deleted status: expected [1], got [0]
    FAIL: added only in a merge commit then deleted: output lacks [檔案 "merge.conf"  commit d6285a90ee0a15b4c0dda45437ab58a706107bfe  行 1  SHA-256 ]
    FAIL: added while renaming then deleted status: expected [1], got [0]
    FAIL: added while renaming then deleted: output lacks [檔案 "new.conf"  commit 17339b7ad210412eb696e836d897bbfd95b299bb  行 21  SHA-256 ]
      8 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate b 定位時拿掉 --diff-merges=separate：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: --diff-merges=separate --no-renames -> --no-renames
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: added only in a merge commit: output lacks [檔案 "merge.conf"  commit f8fbd435546ecad15049bece6da24bb85fed0d45  行 1  SHA-256 ]
    FAIL: added only in a merge commit then deleted: output lacks [檔案 "merge.conf"  commit 8367ee6310541e3790eb18c1118572b17f7dccb5  行 1  SHA-256 ]
      2 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate c 不匯出訊息內文（只留分隔行）：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: --format='====%n%w(0,1,1)%B' -> --format='====%n'
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: commit message status: expected [1], got [0]
    FAIL: commit message: output lacks [commit 訊息  commit a66d5b2c4964ebc54c76485a5edf524675704557  SHA-256 ]
    FAIL: deep positions: output lacks [commit 訊息  commit a0b7fcec3c82c11b2d648f6f0ba5ffd165d48982  SHA-256 ]
      3 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate d 拿掉 --no-ignore-tag：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: --no-verification --no-ignore-tag -> --no-verification
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: ignore comment status: expected [1], got [0]
    FAIL: ignore comment: output lacks [檔案 "app.conf"  commit 548f17d8bcd7ac07f067af9cc5a8392c1bb46be7  行 1  SHA-256 ]
      2 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate e 不掃 text/：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: "$IMAGE" filesystem /scan  -> "$IMAGE" filesystem /scan/blobs /scan/commit-messages.txt 
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: file types skipped by their header status: expected [1], got [0]
    FAIL: file types skipped by their header: output lacks [檔案 "image.svg"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 2  SHA-256 ]
    FAIL: file types skipped by their header: output lacks [檔案 "document.pdf"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 2  SHA-256 ]
    FAIL: file types skipped by their header: output lacks [檔案 "image.png"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 4  SHA-256 ]
    FAIL: file types skipped by their header: output lacks [檔案 "image.gif"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 2  SHA-256 ]
    FAIL: file types skipped by their header: output lacks [檔案 "image.jpg"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 2  SHA-256 ]
    FAIL: file types skipped by their header: output lacks [檔案 "font.woff2"  commit 6da4d8bf4817bd3fd8abab98258d7b642857f883  行 2  SHA-256 ]
      7 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate f 不掃 blobs/：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from <原字串> --to <新字串> -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: "$IMAGE" filesystem /scan  -> "$IMAGE" filesystem /scan/text /scan/commit-messages.txt 
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: inside gzip status: expected [1], got [0]
    FAIL: inside gzip: output lacks [檔案 "data.gz"  commit 8745f38290949b715c197854c91c4eb30f0cd2f0  ]
    FAIL: corrupt gzip status: expected [2], got [0]
    FAIL: corrupt gzip: output lacks [有檔案沒有掃完]
    FAIL: corrupt gzip: output lacks [檔案 "broken.gz"  commit bb6d1caaa37080603113a18d588ef17f24a83161]
      5 failed
    結果：測試如預期失敗
    exit=0
    ```

    mutate c 第一次寫成 `--format='===='`，git 視為不合法的格式名稱而使匯出失敗（32 failed），不算證據，改為上面的 `====%n` 重做。

    GREEN（58 秒）：

    ```text
    $ bash scripts/tests/scan-secrets-real.test.sh
    all assertions passed
    exit=0
    ```

    重構：N/A。
- [x] 2.2 掃描本專案（SCS-CI-001）
  - `bash scripts/scan-secrets.sh` 結束碼 0，輸出的豁免筆數大於 0。再以空的清單執行，結束碼 1，且列出的命中只有這 4 個值；有其他命中時停下回報，不得直接加入清單。記錄本機耗時；push 後另記錄 CI 的 `security` job 耗時，超過 5 分鐘時調高逾時設定。掃描只看已 commit 的內容，因此本 change 的檔案 commit 後、push 前要再執行一次。
  - TDD N/A：這是對實際內容的一次驗證，之後由 CI 每次執行。
  - 紀錄：


    本機（Windows Git Bash），HEAD 為 `3ac0953`，耗時 35 秒：

    ```text
    $ bash scripts/scan-secrets.sh
    已豁免 23 筆
    掃描通過：沒有未豁免的命中
    exit=0
    ```

    實作 commit 後、push 前重跑，HEAD 為 `333bf1b`：

    ```text
    $ bash scripts/scan-secrets.sh
    已豁免 23 筆
    掃描通過：沒有未豁免的命中

    real	0m35.270s
    user	0m3.073s
    sys	0m14.230s
    exit=0
    ```

    push 後的 CI `security` job：首次執行（run 52921161260，`93fbe67`）在自我測試就失敗，掃描步驟未執行；修正自我測試（`e31e966`）後，run 52998798876（`8835ea0`）成功，整個 job 42 秒，其中掃描步驟 9 秒，未超過 5 分鐘，不調整逾時設定：

    ```text
    2026-12-31T16:23:24.9967801Z 已豁免 23 筆
    2026-12-31T16:23:24.9970001Z 掃描通過：沒有未豁免的命中
    ```

    空清單，耗時 37 秒；23 筆命中只有清單中的 4 個 SHA-256：

    ```text
    $ bash scripts/scan-secrets.sh --allowlist <空檔案>
    已豁免 0 筆
    掃描失敗：有未豁免的命中
    未豁免的命中：23 筆
    - 未豁免：SQLServer  檔案 "tests/ProjectC.LoadTest.Seeder.Tests/SeederEntryPointTests.cs"  commit eac16b9666e3b44f70dd3394340ece7b213f1f27  行 4  SHA-256 148de9c5a7a44d19e56cd9ae1a554bf67847afb0c58f6e12fa29ac7ddfca9940
    - 未豁免：SQLServer  檔案 "tests/ProjectC.LoadTest.Seeder.Tests/SeederEntryPointTests.cs"  commit eac16b9666e3b44f70dd3394340ece7b213f1f27  行 7  SHA-256 148de9c5a7a44d19e56cd9ae1a554bf67847afb0c58f6e12fa29ac7ddfca9940
    - 未豁免：SQLServer  檔案 "tests/ProjectC.LoadTest.Seeder.Tests/SeederEntryPointTests.cs"  commit eac16b9666e3b44f70dd3394340ece7b213f1f27  行 8  SHA-256 148de9c5a7a44d19e56cd9ae1a554bf67847afb0c58f6e12fa29ac7ddfca9940
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/specs/observability/spec.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 9  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 17  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 11  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 15  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 15  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 16  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/SensitiveTextMaskerTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 21  SHA-256 8807dc5577b4da26a162114fefce10d45b9a09efafe846b8c5d176d77160476d
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/ExceptionMaskingPipelineTests.cs"  commit dbb455a1a0d109b78b48a90beb9a934a8d75e88e  行 23  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "tests/ProjectC.WebApi.Tests/Logging/ExceptionMaskingPipelineTests.cs"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 23  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 62  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 43  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 60  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 61  SHA-256 596f4162a52f315b2ad0fa53fd30a2769d02a41ed7439123790966eee4ceb5cd
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 43  SHA-256 8807dc5577b4da26a162114fefce10d45b9a09efafe846b8c5d176d77160476d
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 157  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/specs/observability/spec.md"  commit b4dfc77f51250aec157add91940e9280ced0bf2d  行 104  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 49  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 64  SHA-256 8807dc5577b4da26a162114fefce10d45b9a09efafe846b8c5d176d77160476d
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 124  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    - 未豁免：SQLServer  檔案 "openspec/changes/exception-log-masking/tasks.md"  commit 262b4e634ecdac2e7a746358e3a8f935872e4cfe  行 205  SHA-256 e1e748fd3cd8c6cb8f19c746a76c041d0f4a8a7fa90097bce2b25469d05e2112
    exit=1
    ```

    實作 commit 後的重跑與 CI `security` job 耗時，皆已記錄於上方。

## 3. CI 與文件

- [x] 3.1 `security` job（SCS-CI-002）
  - 測試：在測試 A 檢查 `ci.yml`：觸發條件含 `pull_request`、push 到 `master`、`workflow_dispatch`，沒有 `paths`、`paths-ignore`、`branches-ignore`、`types`，且 `branches` 只出現在 push；`security` job 有 `fetch-depth: 0` 與 `persist-credentials: false`，依序執行兩份自我測試與掃描腳本，掃描指令整行等於 `bash scripts/scan-secrets.sh`；job 內沒有 `needs:`、`if:`、`continue-on-error`、`secrets.`、`permissions:`；頂層權限只有 `contents: read`。
  - 預期 RED：`ci.yml` 沒有 `security` job。另以暫存副本逐一確認檢查會失敗：加入 `paths-ignore`、移除 `fetch-depth: 0`、加入 `continue-on-error`。
  - 實作：design 決策 6。
  - 紀錄（RED／GREEN／重構）：


    RED（`ci.yml` 尚無 `security` job）。移除 `fetch-depth: 0` 與加入 `paths-ignore` 的兩個暫存副本檢查此時已能指出問題；`continue-on-error` 的副本因沒有 job 可加而失敗：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: ci workflow: security job lacks: runs-on: ubuntu-24.04
    FAIL: ci workflow: security job lacks: timeout-minutes: 10
    FAIL: ci workflow: security job lacks: fetch-depth: 0
    FAIL: ci workflow: security job lacks: persist-credentials: false
    FAIL: ci workflow: security job commands differ
    FAIL: ci check rejects security job contains: continue-on-error: output lacks [security job contains: continue-on-error]
      6 failed
    exit=1
    ```

    GREEN（含三個暫存副本：加入 `paths-ignore`、移除 `fetch-depth: 0`、加入 `continue-on-error`，檢查各自指出該問題）：

    ```text
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    重構：N/A。
- [x] 3.2 說明文件
  - `docs/2026-12-31-secret-scanning.md`：失敗時的處理（先撤銷金鑰，再判斷是否清除歷史；force push 移除 commit 不能取代撤銷，GitHub 上仍可能以 SHA 讀到）、如何確認值無害並加入豁免（含命中值只是識別碼的情況、理由的寫法，以及審查時要確認已撤銷的金鑰有寫撤銷日期）、結束碼的意義、在本機查看掃描器原始訊息的指令、掃描器版本與 digest 的更新步驟（以 `docker buildx imagetools inspect` 取得多架構索引的 digest）、與本機 hook 及 GitHub push protection 的分工、掃不到的內容（design 的 Risks，以及掃描器對壓縮檔的層數、大小與時間上限）、有檔案沒有掃完時的處理。同一個 SHA-256 會在每個檔案版本各出現一次，最早的 commit 是加入它的位置，也要寫明。`docs/review/TODO.md` M-4 與階段 4 ⑪ 註記 secret 掃描由本 change 處理。
  - TDD N/A：純文件。驗證：`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：


    新增 `docs/2026-12-31-secret-scanning.md`；`docs/review/TODO.md` 的 M-4 與階段 4 ⑪ 已註記。壓縮檔上限取自 TruffleHog v3.99.1 `pkg/handlers/archive.go`（`--help` 不列預設值，未另行實測大小與時間上限）。

    ```text
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit=0
    ```
- [x] 3.3 hardener 最終檢查與送審前靜態檢查
  - hardener 的檢查項目針對 .NET 分層；本 change 只套用其中的資源釋放、失敗不得靜默與輸出遮蔽，逐項對照腳本。
  - 靜態檢查：`openspec validate ci-secret-scan`、`bash scripts/check-doc-paths.sh`、`bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`。
  - 紀錄：


    hardener（只套用資源釋放、失敗不得靜默、輸出遮蔽），逐項對照 `scripts/scan-secrets.sh`，結果無需修改：

    | 項目 | 腳本的做法 |
    | --- | --- |
    | 資源釋放 | `mktemp -d` 後立即設 `trap ... EXIT`，INT／TERM 轉為 `exit 2` 後仍走 EXIT；掃描器容器用 `--rm`；測試 A 每個執行腳本的案例都斷言暫存目錄已刪除 |
    | 失敗不得靜默 | 沒有用管線或 process substitution 串接指令（搜尋到的 `\|` 只在 jq 程式與正規表示式內）；準備、解析、雜湊、比對的指令都檢查結束碼，逐行讀取中間檔的結果另以數量比對 |
    | 輸出遮蔽 | 掃描器的 stdout／stderr 只寫入暫存檔，只經固定欄位的 jq 解析；輸出只有偵測器名稱、位置與 SHA-256；檔名以 JSON 字串輸出並改寫 `##[`；清單格式錯誤只印路徑與行號，不印該行內容 |

    靜態檢查：

    ```text
    $ openspec validate ci-secret-scan
    Change 'ci-secret-scan' is valid
    exit=0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit=0
    $ bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests
    Test run for /src/tests/ProjectC.Architecture.Tests/bin/Debug/net10.0/ProjectC.Architecture.Tests.dll (.NETCoreApp,Version=v10.0)
    A total of 1 test files matched the specified pattern.
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 743 ms - ProjectC.Architecture.Tests.dll (net10.0)
    exit=0
    ```

## 4. 實作審查後的修正

- [x] 4.1 commit 訊息提到 `%PDF-` 時整個訊息檔被略過（SCS-SCOPE-005）
  - 測試：測試 B 加入「較舊的訊息含金鑰，較新的訊息同時含 `%PDF-` 與另一個金鑰」，須回 1 並指出兩個 commit。
  - 預期 RED：掃描器把訊息檔當成 PDF 略過，回 0。
  - 實作：design 決策 2 步驟 6 的第 1 行純文字。測試 A 的訊息檔行號因此加 1。
  - 紀錄（RED／GREEN／mutate／重構）：

    RED（修改 `scripts/scan-secrets.sh` 之前）：

    ```text
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: commit message after a newer one mentioning PDF status: expected [1], got [0]
    FAIL: commit message after a newer one mentioning PDF: output lacks [commit 訊息  commit ccdc32e999e26a0034bb1d36e1215fecbfe16938  SHA-256 ]
    FAIL: commit message after a newer one mentioning PDF: output lacks [commit 訊息  commit 02f1cf9718b70b932fc89296ee0ddbdee861d118  SHA-256 ]
      3 failed
    exit=1
    ```

    GREEN：

    ```text
    $ bash scripts/tests/scan-secrets-real.test.sh
    all assertions passed
    exit=0
    $ bash scripts/tests/scan-secrets.test.sh
    all assertions passed
    exit=0
    ```

    還原驗證用 `mutate`：腳本是新檔案，整檔還原會讓所有案例失敗，看不出是哪個行為造成。4.1、4.2 每次執行後都以 `cmp` 確認腳本與執行前相同；`exit=` 是另外印出的結束碼。

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from 'printf '\''%s\n'\'' "$text_prefix" > "$messages_file"' --to ': > "$messages_file"' -- bash scripts/tests/scan-secrets-real.test.sh
    mutation: printf '%s\n' "$text_prefix" > "$messages_file" -> : > "$messages_file"
    $ bash scripts/tests/scan-secrets-real.test.sh
    FAIL: commit message after a newer one mentioning PDF status: expected [1], got [0]
    FAIL: commit message after a newer one mentioning PDF: output lacks [commit 訊息  commit 98c27517e2ea326bf8b6932f11c0593085c73078  SHA-256 ]
    FAIL: commit message after a newer one mentioning PDF: output lacks [commit 訊息  commit 829a912a474e13f406dda721b1f63770f4b8154f  SHA-256 ]
      3 failed
    結果：測試如預期失敗
    exit=0
    ```

    修正後掃描本專案，HEAD 為 `3ac0953`：

    ```text
    $ bash scripts/scan-secrets.sh
    已豁免 23 筆
    掃描通過：沒有未豁免的命中

    real	0m34.663s
    user	0m3.023s
    sys	0m13.667s
    exit=0
    ```

    重構：前綴改由 `build_text_prefix` 產生，供 `text/` 與訊息檔共用；GREEN 為重構後的結果。

- [x] 4.2 補上既有防線的測試（SCS-FAIL-002～004）
  - 測試：測試 A 加入歷史中沒有任何檔案、`blobs/` 有檔案被截斷、解析命中的輸出被截斷、解析掃描器紀錄的輸出被截斷，都須回 2。
  - 防線在 1.1、1.2 已實作，新案例一寫好就通過，RED 以 `mutate` 取得，一次一個。
  - 紀錄（mutate／GREEN）：GREEN 與 4.1 是同一次執行。

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from '[ "${#blob_sizes[@]}" -gt 0 ] ||' --to 'true ||' -- bash scripts/tests/scan-secrets.test.sh
    mutation: [ "${#blob_sizes[@]}" -gt 0 ] || -> true ||
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: history without any file status: expected [2], got [0]
    FAIL: history without any file: output must not contain [掃描通過]
    FAIL: history without any file: output lacks [列出檔案版本]
    FAIL: history without any file: scanner was run
      4 failed
    結果：測試如預期失敗
    exit=0
    ```

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from '[ "${#records[@]}" -eq "${#lines[@]}" ]' --to 'true' -- bash scripts/tests/scan-secrets.test.sh
    mutation: [ "${#records[@]}" -eq "${#lines[@]}" ] -> true
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: parsing hits is truncated status: expected [2], got [0]
    FAIL: parsing hits is truncated: output must not contain [掃描通過]
    FAIL: parsing hits is truncated: output lacks [輸出無法判讀]
    FAIL: parsing the scanner log is truncated status: expected [2], got [0]
    FAIL: parsing the scanner log is truncated: output must not contain [掃描通過]
    FAIL: parsing the scanner log is truncated: output lacks [輸出無法判讀]
      6 failed
    結果：測試如預期失敗
    exit=0
    ```

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file scripts/scan-secrets.sh --from '[ "$bytes" -eq "$expected_bytes" ] ||' --to 'true ||' -- bash scripts/tests/scan-secrets.test.sh
    mutation: [ "$bytes" -eq "$expected_bytes" ] || -> true ||
    $ bash scripts/tests/scan-secrets.test.sh
    FAIL: sed truncates output and exits 0 status: expected [2], got [0]
    FAIL: sed truncates output and exits 0: output must not contain [掃描通過]
    FAIL: sed truncates output and exits 0: output lacks [匯出檔案]
    FAIL: sed truncates output and exits 0: scanner was run
    FAIL: one exported file is truncated status: expected [2], got [0]
    FAIL: one exported file is truncated: output must not contain [掃描通過]
    FAIL: one exported file is truncated: output lacks [內容不完整（blobs/]
    FAIL: one exported file is truncated: scanner was run
      8 failed
    結果：測試如預期失敗
    exit=0
    ```

- [x] 4.3 審查 warning 寫入文件（SCS-OUTPUT-001、已知限制）
  - 檔名含金鑰的例外寫入 spec；其餘已知限制寫入 design 的風險與 `docs/2026-12-31-secret-scanning.md`。程式碼未變動。
  - TDD N/A：純文件修改。
  - 紀錄：Hank 於 2026-12-31 同意只寫文件，且改完只跑文件檢查、不重跑整輪審查。修改前的第 2 輪 `strict-reviewer` 與對抗式審查（皆 Sonnet）為 PASS。

    ```text
    $ openspec validate ci-secret-scan
    Change 'ci-secret-scan' is valid
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```
