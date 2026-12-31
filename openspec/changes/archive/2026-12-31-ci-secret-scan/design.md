## Context

現況與缺口見 proposal。2026-12-31 以 TruffleHog 3.99.1 離線試跑（基準 `d5058d3`）：743 個 commit 共 4,900 個檔案版本，命中 36 筆，只有 4 個不同的值。改掃決策 2 的兩份副本後，仍然只有這 4 個值，全程約 26 秒（Windows）。4 個值都是 `SQLServer` 偵測器命中的測試用假密碼，來自遮蔽測試與壓測 seeder 測試，以及引用它們的規格文件。

另以隨機產生的假連線字串在拋棄式 repo 比較兩種做法：

| 金鑰出現的位置 | TruffleHog 內建的 git 掃描 | 把每個檔案版本匯出後掃描 |
|---|---|---|
| 加入後又刪除 | 有命中 | 有命中 |
| 只在合併 commit 加入 | **無** | 有命中 |
| 只在合併 commit 加入，之後刪除 | **無** | 有命中 |
| 改名的同時加入，之後刪除 | 未測 | 有命中 |
| commit 訊息 | 未測 | 有命中（訊息另外匯出） |

掃描器會依檔案開頭的特徵判斷類型，並**略過整個檔案**，與副檔名無關。以下是同一個假連線字串放進不同類型檔案的結果：

| 檔案類型 | 原檔 | 開頭加上一行 4 KB 純文字的副本 |
|---|---|---|
| SVG、PDF、PNG、GIF、JPEG、WOFF2 | **無** | 有命中 |
| gzip、zip | 有命中 | **無** |
| 純文字、tar、ELF、UTF-16 | 有命中 | 有命中 |

前綴只有 2 個位元組時 PDF 仍被略過，1,200 個位元組以上才會命中，因此取 4 KB。

單一檔案掃描失敗時，掃描器仍回報完成：無法讀取的檔案與部分損毀的壓縮檔只在 stderr 留下 `level` 為 `error` 的紀錄，結束碼是 0（另有命中時為 183），`--fail-on-scan-errors` 也不會改變它。掃描本專案時，stderr 每一行都是 JSON，且 `level` 都是 `info-0`。

有些損毀則連錯誤紀錄都沒有：

| 壓縮檔的狀態 | 命中 | 錯誤紀錄 |
|---|---|---|
| gzip 內容開頭損毀 | 無 | 有 |
| gzip 檢查碼錯誤 | 無 | **無** |
| 截斷的 gzip、tar.gz | 只有可讀的部分 | **無** |
| 截斷的 zip | 無 | **無** |

完整的 gzip 重複壓縮 8 層仍能掃到。

`filesystem` 模式的行號以整個檔案計算：355 KB 檔案的第 9001 行、234 KB 訊息檔的第 182 行，回報的行號都正確。

其他已確認的行為：`--no-ignore-tag` 會讓含 `trufflehog:ignore` 的行仍然命中；目標不存在時結束碼為 1；掃描空資料夾時結束碼為 **0**，完成訊息的 `chunks` 為 0。

## Goals / Non-Goals

**Goals**：公開 repo 的歷史或目前內容出現未確認的金鑰時，CI 失敗；掃描沒有完整執行時不會誤報通過。

**Non-Goals**：在金鑰推上 GitHub 之前攔截。直接 push 到 master 或 PR 分支時，內容在 CI 執行前就已公開，CI 只能盡快發現。事前攔截仍靠本機 hook 與 GitHub push protection。

## Decisions

### 1. 工具沿用 TruffleHog（ADR 0059，Hank 核准）

與本機 hook 同版本。映像寫成 `trufflesecurity/trufflehog:3.99.1@sha256:5c4d4838b96178c3577c4d2f3f131320991648cffd06ff66f01591f5fd5790cf`（多架構索引，已以 `docker buildx imagetools inspect` 確認）。只在 `scripts/scan-secrets.sh` 定義一處。

### 2. 每次都掃歷史中每個檔案的每個版本（ADR 0063）

TruffleHog 內建的 git 掃描看不到合併 commit 自己的變更，因此不使用。改成匯出內容後，以 `filesystem` 模式掃一次。

步驟：

1. 前置檢查：`git`、`jq`、`docker`、`sha256sum`、`base64` 可用；`git rev-parse --is-shallow-repository` 為 `false`；豁免清單可解析。
2. 以 `mktemp -d` 建立暫存目錄，結束時以 `trap` 刪除。
3. 在暫存目錄建立 bare repo，從受測 repo fetch `HEAD` 到 `refs/heads/scan`。暫存 repo 的指令以 `GIT_CONFIG_NOSYSTEM=1` 與空的 `GIT_CONFIG_GLOBAL` 執行，避免使用者的 git 設定改變輸出；空設定檔只加上受測 repo 的 `safe.directory`。範圍因此固定為 `HEAD` 可到達的歷史，detached HEAD（`actions/checkout`）與 worktree 都適用。
4. 以 `rev-list --objects --no-object-names scan` 與 `cat-file --batch-check` 列出全部 blob；結果含 `missing` 或 blob 數為 0 即失敗。再用 `git mktree` 組成以 blob SHA 為檔名的 tree，並以獨立的 `GIT_INDEX_FILE` 執行 `read-tree` 與 `checkout-index -a` 匯出到 `blobs/`。不逐一呼叫 `git cat-file`，在 Windows 上會太慢。匯出檔名是 SHA，所以 `.gitattributes` 與副檔名都不影響掃描；另設定 `core.autocrlf=false`。
5. 把 `blobs/` 複製到 `text/`，並在每個檔案最前面插入一行 4,095 個 `x`（加換行共 4 KB），其餘位元組不變（`LC_ALL=C sed -b`）。空檔案不需要插入。`blobs/` 與 `text/` 的檔案數都必須等於 blob 數；`blobs/` 的總位元組數必須等於 `cat-file` 回報的大小合計，`text/` 則再加上非空檔案數乘以 4,096。任一不符即失敗。
6. commit 訊息檔的第 1 行放步驟 5 的同一行 4,095 個 `x`。訊息檔由新到舊排列，實測沒有這一行時，較新的訊息開頭附近提到 `%PDF-`，掃描器會把整個訊息檔當成 PDF 略過，且沒有錯誤紀錄。接著以 `git log --format='====%n%w(0,1,1)%B' scan` 把 commit 訊息附加到這個檔案，另以 `git log --format=%H scan` 匯出同順序的 SHA 清單。訊息內文都縮排一格，因此行首的 `====` 只會是分隔行，第 N 個分隔行對應清單第 N 個 SHA；兩者數量不同即失敗。分隔行不放 SHA：實測前一則訊息含 `sonarqube` 時，SonarCloud 偵測器會把下一行的 40 位 SHA 當成金鑰。
7. 本機沒有該映像時先執行 `docker pull`，失敗即結束。下載訊息因此不會混進掃描器的 stderr。
8. `blobs/`、`text/` 與 commit 訊息檔放在暫存目錄下的專用子目錄，SHA 清單等其他暫存檔不放在裡面。整個子目錄以單一的 `--mount type=bind,source=<子目錄>,target=/scan,readonly` 掛載，執行一次掃描器。實測 Docker Desktop 在來源不存在時不會報錯，因此掛載是否有效靠執行前確認子目錄存在，以及決策 3 的 `chunks` 檢查。

兩份副本都要掃：`text/` 讓掃描器不會依檔頭略過 SVG、PDF 與圖片，`blobs/` 讓壓縮檔仍能解開。`text/` 的命中行號減 1，再以偵測器、SHA-256、blob、行號去除重複，之後的判定、筆數與輸出都用去除重複後的結果。

在 Git Bash 執行時，掛載路徑以 `cygpath -m` 轉換，`MSYS_NO_PATHCONV=1` 只加在 `docker` 指令。

步驟 3～7 任一指令失敗時以失敗結束，不執行掃描器。整支腳本（含決策 3～5 的 `jq`、`sha256sum`、`base64`）每個指令的輸出都先寫入檔案並檢查結束碼，不用管線或 process substitution，否則上游失敗會被下游的成功蓋掉；清單在上游就被截斷時，步驟 5 的數量比對也看不出來。

**對應回原始位置**：未豁免的命中才需要查。檔案的命中以 `git log --topo-order --reverse --diff-merges=separate --no-renames --raw --no-abbrev -z --format='commit %H' --find-object=<blob> scan` 取第一筆「變更後為該 blob」的 commit 與路徑。`--diff-merges=separate` 讓合併 commit 也列入，`-z` 讓特殊檔名不影響解析。同一個 blob 只查一次，查到就輸出。commit 訊息的命中取該行之前最近的分隔行，再對應到 SHA 清單。查不到位置時，仍列出 blob SHA 並視為未豁免的命中。

不做「PR 只掃差異」：全部掃完約 26 秒，省下的時間不值得多一套範圍計算。

受測 repo 預設是腳本所在的 repo，可用 `--repo <路徑>` 指定，豁免清單可用 `--allowlist <路徑>` 指定，兩者供測試使用。

### 3. 掃描參數與判定

`docker run --rm --network none`，掃描器參數為 `filesystem /scan --no-update --no-verification --no-ignore-tag --json --fail --fail-on-scan-errors`。

不做金鑰驗證（ADR 0065）：驗證會把命中的值送到對應服務。代價是無法區分有效與失效的金鑰，一律視為需要處理。

「匯出的檔案」指去掉 `/scan/` 前綴後，正好是 `blobs/<SHA>`、`text/<SHA>`（SHA 在步驟 4 的 blob 清單內）或 commit 訊息檔名。

判定依序如下：

| 條件 | 結果 |
|---|---|
| 結束碼不是 0 或 183 | 失敗：掃描沒有完成 |
| stdout 有任何一行不是 JSON，或命中缺少偵測器名稱、`Raw`、檔案，或檔案不是匯出的檔案 | 失敗：輸出無法判讀 |
| 結束碼 183 但沒有命中，或結束碼 0 卻有命中 | 失敗：輸出無法判讀 |
| stderr 沒有 `finished scanning` 訊息，或其 `chunks` 不大於 0 | 失敗：掃描內容不完整 |
| stderr 有任何一行不是 JSON，或 `level` 不是 `info` 開頭 | 失敗：有檔案沒有掃完，列出 `path` 對應的檔案 |
| 已豁免與未豁免的筆數相加，不等於去除重複後的總數 | 失敗：輸出無法判讀 |
| 有任一筆命中未豁免 | 失敗：列出未豁免的命中 |
| 其他 | 通過 |

結束碼：0 通過；1 有未豁免的命中；2 掃描沒有完整執行或前置條件不符。同時符合時回 2，並列出能解析的未豁免命中。命中缺少行號時輸出「行號不明」，其餘照常判定。

### 4. 以命中值豁免（ADR 0064）

`.security/secret-scan-allowlist.txt`，每筆一行：

```text
<偵測器名稱>:<值的 SHA-256，64 位小寫十六進位>  # <理由與日期>
```

- 值是掃描器輸出的 `Raw`，不加換行直接計算。以 `jq` 的 `@base64` 輸出後解碼再計算，避免換行與 Windows 的 CRLF 改變內容。
- 不用 `RawV2`：試跑時它包含主機與周圍的文字，同一個假密碼會變成許多筆，文件一改就要再加。
- 讀取時去掉行尾的 `\r`。空行與 `#` 開頭的行略過；其他行不符格式或理由空白即失敗。
- 收錄假值與已撤銷的金鑰，後者的理由要寫明撤銷日期。腳本只檢查理由不是空白，撤銷日期由審查確認。
- 初始內容為上述 4 個值。

清單與腳本都在 repo 內，PR 可以同時加入金鑰與豁免，因此清單的變更要在審查時確認。

### 5. 輸出不含金鑰

public repo 的 Actions log 任何人都能看。

- 每筆命中只輸出偵測器名稱、檔案、行號、commit、SHA-256。不輸出 `Raw`、`RawV2`、`Redacted`、`SecretParts`。偵測器名稱只接受英數字與 `-`、`_`、`.`，行號只接受整數，不符合時視為輸出無法判讀。
- **不轉印掃描器的訊息文字**，包含 stdout、stderr 與其中的 `msg` 欄位，因為無法保證其中沒有命中值。錯誤紀錄只取用 `path`：在 `jq` 內去掉 `/scan/` 前綴（避免 Git Bash 轉換路徑，並處理 `jq.exe` 輸出的 CRLF）後，必須是決策 3 定義的「匯出的檔案」，才用來列出該檔案的 blob SHA、commit 與路徑；不符合時只說明有檔案沒有掃完。失敗時只輸出本腳本自己的原因說明與結束碼；要看細節時在本機以說明文件的指令重跑。
- 檔案路徑以 JSON 字串輸出，並把 `##[` 改寫成 `##\u005b`，避免特殊檔名被 Actions 當成 workflow command。JSON 編碼能處理換行與行首的 `::`，但不會改變 `##[`。檔名不在掃描範圍內，檔名本身含金鑰時，輸出的路徑會帶出該值；檔名在公開 repo 本來就看得到，不另外處理。

SHA-256 可用來猜測低強度的密碼。命中值在公開 repo 中本來就能直接看到，沒有增加外洩；失敗後的處理以撤銷金鑰為準。

### 6. CI

`ci.yml` 新增 `security` job：`ubuntu-24.04`、逾時 10 分鐘、`actions/checkout` 設 `fetch-depth: 0` 與 `persist-credentials: false`。步驟依序為兩份自我測試與 `bash scripts/scan-secrets.sh`。沿用檔案頂層的觸發條件與 `contents: read`。不設 `needs`、`if`、`continue-on-error`，觸發條件不加路徑過濾，也不引用 secret，因此 fork 的 PR 也能執行。

pull request 掃的是 GitHub 產生的合併結果，歷史包含 PR 的每個 commit。

### 7. 測試方式

受測對象是 shell 腳本與 CI 設定，不是 .NET 或前端程式。

- `scripts/tests/scan-secrets.test.sh`：以放在 `PATH` 前面的假 `docker` 回傳指定的 stdout、stderr 與結束碼，並記錄參數。不需要 Docker。也檢查 `ci.yml` 的設定。
- `scripts/tests/scan-secrets-real.test.sh`：以真實掃描器掃描拋棄式 repo。假金鑰在執行時隨機產生，不寫入 repo，否則會被掃描自己命中。隨機部分只用數字，避免碰巧含有英文單字而被掃描器當成誤判略過；已確認純數字的密碼會命中。

兩份測試失敗時都要印出獨立一行的「兩個空格＋`N failed`」，`scripts/verify-test-evidence.sh` 才會認定為測試失敗。

**測試種類例外（Hank 已於 2026-12-31 核准）**：`.claude/rules/openspec.md` 要求 AC 對應 xUnit 或 Vitest 測試。本 change 的全部 AC 改用上述兩份 shell 測試與一次實際掃描。

| 範圍 | 替代驗證任務 |
|---|---|
| SCS-SCOPE-001～003、005～006、SCS-ALLOW-005 | 2.1（真實掃描器） |
| SCS-SCOPE-004、SCS-FAIL-001～005 | 1.1、1.2；SCS-FAIL-002、005 另有 1.3，SCS-FAIL-005 另有 2.1 |
| SCS-ALLOW-001～004 | 1.3 |
| SCS-OUTPUT-001～003、SCS-IMAGE-001 | 1.2、1.4；SCS-OUTPUT-001 另有 2.1 |
| SCS-CI-001 | 2.2 |
| SCS-CI-002 | 3.1 |

- 理由：xUnit 與 Vitest 無法有意義地驗證 shell 腳本與 workflow 設定。
- 可重現性：兩份測試都進 CI，有明確斷言，並取得真正的 RED。
- 解除條件：長期例外；掃描腳本改以 .NET 實作時改用 xUnit。

### 8. 安全確認問題

- **輸入驗證**：外部輸入是 PR 的內容、檔名與豁免清單。清單逐行以固定格式驗證；檔名與命中只經 `jq` 處理，不組成 shell 指令。沒有 SQL。
- **資料庫**：不涉及。
- **權限**：`contents: read`，不引用 secret，checkout 不保留憑證。任何人都能以 fork PR 觸發，影響限於該次 runner。
- **前端**：不涉及。
- **呼叫外部服務**：只從 Docker Hub 下載固定 digest 的映像；掃描器本身沒有網路。

### 9. 跨模組慣例對照

不適用：沒有 API、錯誤回應、認證、DTO 或列表端點的變更。

### 10. 同組待辦的已定決策

Hank 同時核准了三項屬於後續 change 的決策，先記成 ADR，不在本 change 實作：0060（Trivy 只擋已有修正版的漏洞）、0061（`npm audit` 納入 CI 的前置條件）、0062（ZAP 報告上傳前的檢查）。

## Risks / Trade-offs

- [金鑰推上公開 repo 後 CI 才發現] → 說明文件的第一步是立即撤銷，不是刪除 commit；清除歷史不能取代撤銷。
- [推上公開 repo 但沒有開 PR 的分支不會被掃描] → 接受。開 PR 或合併到 master 時會掃到完整歷史，在那之前靠本機 hook 與 push protection。
- [部分偵測器的 `Raw` 可能只是識別碼，豁免後同一識別碼搭配的其他密鑰也會被略過] → 說明文件要求加入豁免前確認命中值本身就是密碼或金鑰；只是識別碼時改用不會命中的假值，不加入清單。
- [掃描器的規則不含某種格式，或把密碼當成誤判略過] → 接受。試跑時，內含英文單字的假密碼確實沒有被命中。GitHub secret scanning 與審查作為補充。
- [壓縮檔內的 SVG、PDF、圖片等被依類型略過的檔案，以及圖片或 PDF 內以壓縮形式存放的文字，不會被掃到] → 接受，寫入說明文件。目前歷史中沒有 PDF。
- [壓縮檔內的檔案另依副檔名略過，內容是純文字的 `.bin`、`.dat`、`.exe` 等也不會被掃到] → 接受，寫入說明文件。目前歷史中沒有壓縮檔。
- [UTF-16 檔案的同一個命中可能列成兩筆，其中一筆是「行 0」] → 接受，寫入說明文件。檔案、commit 與結束碼仍正確。
- [同一個值在檔案較前面也出現過時，掃描器回報較早的那一行] → 接受，寫入說明文件。檔案、commit 與結束碼仍正確。
- [commit 訊息中 NUL 字元之後的內容不會被掃到；`encoding` 標頭錯誤的 commit 訊息可能轉碼成亂碼而漏掃，後者未重現] → 接受，寫入說明文件。前者要刻意製作才會發生。
- [截斷或損毀的壓縮檔可能整個或部分沒有掃到，掃描器也不回報錯誤，因此 CI 會通過] → 接受（見 ADR 0063）。這類檔案少見，要偵測就得自己逐一檢查各種壓縮格式；目前歷史中沒有壓縮檔。
- [壓縮檔超過掃描器的層數或大小上限時，超過的部分沒有掃到，也不一定有錯誤紀錄] → 接受（Hank 已於 2026-12-31 確認，見 ADR 0063），沿用掃描器預設值並寫入說明文件；實測層數超過上限時沒有錯誤紀錄，解壓縮逾時則有，會依決策 3 失敗。
- [豁免清單的某一行本身被偵測器命中] → 接受；結果是 CI 失敗，不會漏報，處理方式與其他命中相同。
- [PR 有合併衝突，或 commit 訊息含 `[skip ci]` 時，GitHub 不執行 workflow；連續 push 時，前一次執行可能被取消] → 接受；下一次執行會掃到完整歷史。
- [掃描器會回報錯誤的損毀壓縮檔進入歷史後，每次 CI 都會失敗] → 接受，目前歷史中沒有。PR 階段就會失敗，並指出檔案，由作者從分支移除該 commit；已進入 master 時由 Hank 決定。
- [同一檔案相鄰位置重複出現同一個值時，掃描器可能只回報其中一處] → 接受；仍會失敗，修正後重跑即可。
- [掃描器升版後出現新的命中，擋住所有 PR] → 版本固定，升版走一般 PR，在該 PR 內處理新命中。
- [Docker Hub 無法下載時 CI 失敗] → 接受，重跑即可；不改成略過。
- [真的有金鑰進入歷史後，每次 CI 都失敗] → 撤銷後依決策 4 列入清單並註明撤銷日期，或由 Hank 決定是否改寫歷史。

## Migration Plan

合併後 push 即生效，不需部署。push 後要確認 GitHub 上的 `security` job 實際通過，列為歸檔後的提醒事項。要撤回時移除 `ci.yml` 的 `security` job。

CI 的 `security` job 要成為合併的必要條件，須在 GitHub 設定 branch protection。這是 repo 設定，由 Hank 決定，本 change 不處理。

## Open Questions

無。
