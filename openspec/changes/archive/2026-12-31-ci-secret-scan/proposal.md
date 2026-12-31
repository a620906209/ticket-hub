## Why

repo 是公開的，但 CI 不檢查金鑰外洩。現有兩道防線都有缺口：

- 本機 pre-commit 以 TruffleHog 掃描 staged 檔案。hook 不在版控內，其他機器與 clone 沒有，也能用 `--no-verify` 跳過，而且從未掃過歷史。
- GitHub 的 secret scanning 與 push protection 已啟用，但只涵蓋特定服務商的金鑰格式；一般格式（non-provider patterns）的偵測未啟用，連線字串密碼這類內容可能不會被擋下。

來源：OWASP 安全測試自動化待辦第 1 組「CI 供應鏈與 Secret 安全閘道」的 Secret 掃描；`docs/review/TODO.md` M-4 的 secret 掃描部分。

## What Changes

- 新增掃描腳本：以固定版本的 TruffleHog 離線掃描目前 commit 可到達的歷史中，每個檔案的每個版本與 commit 訊息。
- 新增 `.security/secret-scan-allowlist.txt`：逐筆列出已確認無害的值（假值，或已撤銷的金鑰）與理由。沒有列入的命中一律失敗。
- CI 新增 `security` job，在 PR、push 到 master 與手動觸發時執行掃描，並執行腳本的自我測試。
- 新增說明文件：掃描失敗時的處理步驟（先撤銷金鑰）、豁免方式與掃描器版本更新。

不在範圍內：

- 同一組待辦的 Trivy、`npm audit` 與靜態分析，各自另開 change。
- 修改本機 pre-commit hook，或把它納入版控。
- 改寫 git 歷史。2026-12-31 試掃全部歷史，36 筆命中都是測試用假密碼，沒有需要清除的金鑰。
- 掃描 GitHub 上的 issue、PR 留言、Actions log 與 artifact。

## Capabilities

### New Capabilities

- `secret-scanning`：CI 對 git 歷史的金鑰外洩掃描、豁免規則與結果輸出。

### Modified Capabilities

無。

## Impact

- 新增：`scripts/scan-secrets.sh`、`scripts/tests/scan-secrets.test.sh`、`scripts/tests/scan-secrets-real.test.sh`、`.security/secret-scan-allowlist.txt`、`docs/2026-12-31-secret-scanning.md`、`docs/adr/0059`～`0065`。
- 修改：`.github/workflows/ci.yml`、`docs/review/TODO.md`（M-4 與階段 4 ⑪ 的註記）、`docs/adr/README.md`（索引）。
- 產品程式碼、API、資料庫、部署設定不變。
- CI 多一個並行的 job；本機試跑約 26 秒，另需下載約 64 MB 的掃描器映像。
- 規模：1 個 capability、9 項 task，未達拆分門檻，不拆分。
