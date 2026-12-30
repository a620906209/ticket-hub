---
name: archive-and-merge
description: 審查與瀏覽器驗證都通過後，歸檔 change、合併回本機 master、清理 worktree 並提醒 push。使用者說「歸檔」「合併」「收尾」時使用。
---

# 歸檔與合併

## 前提

- 最後一輪審查 PASS，有前端變更時已完成真實瀏覽器驗證。
- 使用者已明確同意歸檔與合併；各階段轉換分開確認。
- 任何步驟都不自動 commit／push，輕量流程的自動 commit 例外不適用於這裡。

## 步驟

1. **歸檔**（有 change 時）：`/opsx:archive`，含主 spec 同步。輕量流程與 hotfix 沒有 change，略過。
2. **合併**：merge 回本機 master。
3. **清理**：依 `change-worktree` skill「移除」清掉該 change 的 worktree。
4. **更新圖譜**：在主目錄執行 `graphify update .`。
5. **提醒 push**：回報中明確提醒使用者 push，寫出本機 master 領先 origin/master 幾個 commit，不自行 push。
6. **待辦**：若 proposal 引用的 `docs/todo/` 待辦已完成，詢問使用者是否執行 `bash scripts/archive-todo.sh <檔名>` 搬進 `docs/archive/`。腳本只搬檔並同步路徑引用，是否完成由使用者決定。
7. **hotfix**：提醒仍須補上或更新對應 spec，完成前列為未完成事項。
