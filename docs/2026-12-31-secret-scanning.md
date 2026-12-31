# 金鑰掃描（CI `security` job）

`scripts/scan-secrets.sh` 以 TruffleHog 掃描目前 commit 可到達的歷史中，每個檔案的每個版本與全部 commit 訊息。CI 的 `security` job 每次執行它；本機也可直接執行（需要 git、jq、docker、sha256sum、base64 與完整歷史）。

```bash
bash scripts/scan-secrets.sh
```

## 結束碼

| 結束碼 | 意義 |
| --- | --- |
| 0 | 掃描完整執行，沒有未豁免的命中 |
| 1 | 有未豁免的命中 |
| 2 | 掃描沒有完整執行或前置條件不符；同時列出能解析的未豁免命中。修好原因重跑，不得當成通過 |

## 失敗時怎麼處理

這是公開 repo，內容一推上去就視為已外洩。

1. **先撤銷或更換金鑰。** 這是第一步，不是刪除 commit。
2. 再判斷是否清除歷史。force push 移除 commit 不能取代撤銷：GitHub 上仍可能以 SHA 讀到該 commit，別人也可能已經 clone。
3. 撤銷後金鑰仍在歷史中，CI 會持續失敗。依下節把它列入豁免清單並寫明撤銷日期，或由 Hank 決定是否改寫歷史。

輸出的每筆命中有偵測器名稱、檔案、行號、commit 與 SHA-256，不含金鑰本身。**例外：檔名本身含金鑰時，路徑會帶出該值**，這時 CI log 也要視為外洩。同一個值在每個檔案版本都會各出現一次；要找「誰加入的」，看其中最早的 commit。

行號只供參考，以下情況不準，但檔案、commit 與結束碼仍正確：

- UTF-16 檔案的同一個命中可能列成兩筆（「行 1」與「行 0」），筆數也會加倍。實際位置要自己在檔案內找。
- 同一個值在檔案較前面也出現過時，回報的是較早的那一行。

## 豁免

清單是 `.security/secret-scan-allowlist.txt`，每筆一行：

```text
<偵測器名稱>:<值的 SHA-256，64 位小寫十六進位>  # <理由與日期>
```

偵測器名稱與 SHA-256 直接從掃描輸出抄。同一個值被不同偵測器命中時要各列一筆。

加入前先到輸出指出的位置確認：

- 命中的值是假值（測試資料、範例），或是已經撤銷的金鑰。
- **命中值本身就是密碼或金鑰。** 有些偵測器回報的值只是識別碼（帳號、key ID），豁免後同一識別碼搭配的其他密鑰也會被略過。這種情況改用不會命中的假值，不加入清單。

理由要寫清楚它是什麼與日期；已撤銷的金鑰要寫撤銷日期。腳本只檢查理由不是空白，**審查清單變更時要確認已撤銷的金鑰有寫撤銷日期**。清單與腳本都在 repo 內，PR 可以同時加入金鑰與豁免，清單的任何變更都要審查。

## 在本機查看掃描器原始訊息

腳本刻意不轉印掃描器的訊息（可能含金鑰），暫存目錄也會刪除。要看細節時，把有問題的檔案版本匯出到空目錄再掃。**輸出含金鑰原文，只在本機看，不要貼到 issue、PR 或 log。**

```bash
dir="$(mktemp -d)"
git cat-file blob <blob SHA 或 commit:路徑> > "$dir/target"
image="$(sed -n 's/^readonly IMAGE="\(.*\)"$/\1/p' scripts/scan-secrets.sh)"
# Git Bash 需要轉換掛載路徑；Linux 直接用 $dir。
source="$(cygpath -m "$dir" 2>/dev/null || echo "$dir")"
MSYS_NO_PATHCONV=1 docker run --rm --network none \
  --mount "type=bind,source=$source,target=/scan,readonly" \
  "$image" filesystem /scan --no-update --no-verification --no-ignore-tag --json --fail-on-scan-errors
rm -rf "$dir"
```

SVG、PDF、圖片等依開頭特徵被略過的檔案，要先在最前面加一行 4 KB 的純文字再掃：

```bash
{ printf 'x%.0s' {1..4095}; echo; git cat-file blob <blob SHA>; } > "$dir/target"
```

## 有檔案沒有掃完時

掃描器對某個檔案回報錯誤（例如壓縮檔損毀、解壓縮逾時），即使結束碼是 0 也一律失敗。用上節指令查原因：

- 檔案本身損毀：在分支上移除加入它的 commit（只用後續 commit 刪除沒有用，歷史仍會掃到）。
- 已經進入 master：由 Hank 決定。

## 掃不到的內容

通過不代表沒有金鑰。

- 掃描器的規則不含的格式，或被當成誤判略過的值（試跑時，連線字串內含英文單字或 `2048` 的假密碼沒有命中，因此真實密碼含 `2048` 時也可能掃不到）。
- 壓縮檔內的 SVG、PDF、圖片等依類型略過的檔案；圖片或 PDF 內以壓縮形式存放的文字。
- 壓縮檔內依副檔名略過的檔案，即使內容是純文字。已實測略過的有 `.bin`、`.dat`、`.exe`、`.dll`、`.class`、`.pyc`、`.o`、`.so`、`.svg`、`.svgz`，不是完整清單。不在壓縮檔內的檔案不受影響。
- 截斷或損毀的壓縮檔可能整個或部分沒有掃到，且沒有錯誤紀錄（ADR `docs/adr/0063-secret-scan-every-file-version.md`）。
- 壓縮檔超過掃描器預設上限的部分。沿用預設值，3.99.1 原始碼為解壓層數 10、大小 2 GB、時間 60 秒；超過層數時沒有錯誤紀錄。
- 同一檔案相鄰位置重複出現同一個值時，可能只回報其中一處。
- commit 訊息中 NUL 字元之後的內容；`encoding` 標頭錯誤的 commit 訊息也可能漏掃（未重現）。
- 檔名、作者資訊、tag 訊息、stash 與未提交內容。檔名含金鑰時不會因此失敗；同一個值也出現在檔案內容而命中時，輸出的路徑會帶出檔名中的值。
- `HEAD` 到不了的 commit；推上 GitHub 但沒有開 PR 的分支。
- PR 有合併衝突，或 commit 訊息含 `[skip ci]` 時 GitHub 不執行 workflow。

## 更新掃描器版本

1. `docker buildx imagetools inspect trufflesecurity/trufflehog:<版本>`，取最上層的 `Digest`（多架構索引，不是個別平台的）。
2. 修改 `scripts/scan-secrets.sh` 的 `IMAGE`（只定義在這一處）。
3. 執行 `bash scripts/tests/scan-secrets.test.sh`、`bash scripts/tests/scan-secrets-real.test.sh`、`bash scripts/scan-secrets.sh`。新版本的新命中在同一個 PR 處理。
4. 本機 pre-commit hook 另外寫死版本（hook 不進版控），一併更新。

## 與其他防線的分工

| 防線 | 時機 | 範圍 |
| --- | --- | --- |
| 本機 pre-commit hook | commit 前 | 只有已安裝的機器，掃暫存的檔案 |
| GitHub push protection | push 時 | GitHub 支援的金鑰格式 |
| CI `security` job | push 到 master、PR、手動 | 完整歷史 |

只有前兩者能在金鑰公開之前攔截；CI 只能盡快發現。`security` job 要成為合併的必要條件，須另在 GitHub 設定 branch protection。
