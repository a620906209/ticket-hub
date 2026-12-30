---
name: change-worktree
description: 為 change、輕量流程或 hotfix 建立、使用與移除 git worktree，以及在 worktree 內跑測試。開始實作、開 worktree、在 worktree 內測試、清理 worktree 時使用。
---

# worktree 隔離

subagent 或另一個 pane 的實作與審查在 worktree 內進行，不在主目錄改檔。

## 建立

- **有 change**：規格在主目錄的 feature 分支撰寫；規格 commit 後主目錄切回 master，再執行 `git worktree add .claude/worktrees/<change> feature/<change>`。
- **輕量流程或 hotfix**：`git worktree add -b fix/<名稱> .claude/worktrees/<名稱> master`。

## 使用

- 實作與唯讀審查依序共用同一個 worktree。會改檔的審查（mutation、臨時測試）另開 `git worktree add --detach`，用完移除。
- 測試一律用 `bash scripts/worktree-test.sh`（用法見檔頭）；`docker compose exec` 測到的是主目錄的程式碼。
- **不得在 worktree 執行 `docker compose up`**：會與主環境共用網路，可能連到開發資料庫。
- 會跑容器的工作依序執行，不要同時跑。
- git stash 在各 worktree 間共用，`scripts/verify-test-evidence.sh restore` 同一時間只能有一個在跑。
- `graphify-out/` 不進版控，worktree 沒有圖譜，查詢方式見 `CLAUDE.md`「graphify」。
- `.claude/rules/` 可能因為 session 是從主目錄啟動而沒有自動載入，動工前自行用 Read 讀取符合的檔案。

## 移除

1. 確認沒有未提交的變更。
2. 在 worktree 內執行 `bash scripts/worktree-test.sh clean`。
3. 回主目錄執行 `git worktree remove`。
