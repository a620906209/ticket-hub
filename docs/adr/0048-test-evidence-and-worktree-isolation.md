# 0048 測試證據與 worktree 隔離的理由

- 狀態：既有規則，本份只保存理由，原文自 `CLAUDE.md` 移來
- 日期：2026-12-31
- 來源：流程規則，沒有對應的 change

## 背景

規則寫在 `.claude/rules/testing.md`、`.claude/skills/restore-verification/SKILL.md` 與 `.claude/skills/change-worktree/SKILL.md`。

## 理由

- **還原驗證**：「RED 發生在修改前」只能自行申報、無法查證，所以另外證明測試在沒有這次修改時會失敗。
- **一律用腳本執行**：手動操作曾連續遺漏命令與 pop 輸出。
- **`mutate` 一次一個改動**：合併改動曾遮蔽彼此的結果。
- **`mutate` 例外**：修改同時新增測試用的注入點時，還原整個檔案會讓測試無法編譯，得到的是編譯錯誤，不是目標行為失敗。
- **證據貼原文**：只寫數字或「全數通過」時，審查者無法核對。
- **實作在 worktree 進行**：主環境以 bind mount 執行主目錄的程式碼，在主目錄改檔會影響正在執行的服務與其他 session。
- **不在 worktree 執行 `docker compose up`**：會與主環境共用網路，可能連到開發資料庫。

## 取捨

每個適用的 task 多跑一次測試；worktree 內必須使用專用腳本。
