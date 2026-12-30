---
name: restore-verification
description: 執行 RED 還原驗證，證明測試在沒有這次修改時會失敗。bug fix，以及下單、排隊、座位／庫存等核心業務邏輯的 task 在 GREEN 之後必須使用；要用 verify-test-evidence.sh 的 restore 或 mutate 時也使用。
---

# RED 還原驗證

由主 agent 執行（非 `strict-reviewer`，其維持唯讀）。為什麼需要這一步，見 `docs/adr/0048-test-evidence-and-worktree-isolation.md`。

## 預設：`restore`

尚未 commit 的修改一律執行：

```bash
bash scripts/verify-test-evidence.sh restore --path <正式程式碼路徑> -- <測試命令>   # 參數見檔頭
```

腳本做的事：`git stash push -u -- <正式程式碼路徑>` → 在容器內跑相關測試，確認因目標行為不符而失敗 → `git stash pop`。

- pop 前先以 `git stash list` 確認該 stash 存在。
- **pop 失敗或有衝突時立即停止並回報，不得自行修復工作樹。**
- git stash 在各 worktree 間共用，`restore` 同一時間只能有一個在跑。

## 例外：整檔還原會編譯失敗時改用 `mutate`

只適用於這次修改新增了測試用的注入點（例如建構子可傳入 `Random`），還原整個檔案會連注入點一起移除、測試無法編譯的情況。其他情況一律用 `restore`。

- 保留注入點，用 `bash scripts/verify-test-evidence.sh mutate` 只把修正的邏輯改回舊行為，測試必須以預期的錯誤失敗。
- 改回的必須正好是造成 bug 的那幾行。
- 在 `tasks.md` 寫明使用例外的理由（輕量流程與 hotfix 寫在 commit message）。

其他需要暫時改動正式程式碼的驗證，也用 `mutate`，一次一個改動。

## 紀錄

把命令、失敗輸出與 `git stash` 指令輸出的原文，記在 RED 證據旁（見 `.claude/rules/testing.md`「證據貼原文」）。
