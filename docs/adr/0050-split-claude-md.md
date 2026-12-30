# 0050 CLAUDE.md 的拆分方式

- 狀態：拆分方向由 Hank 指定；以下細節由 Claude 代選，待 Hank 確認
- 日期：2026-12-31
- 來源：流程規則，沒有對應的 change

## 背景

`CLAUDE.md` 超過 400 行，每個 session 都會完整載入。Hank 指定拆成主檔（120～150 行）、有 `paths` 的 rules、用到才載入的 skills，並把長篇理由移到 ADR。

## 選項

1. 只建立前端、測試、後端三份 rules，OpenSpec 規範留在主檔
2. 另加一份 `openspec.md` rules
3. OpenSpec 規範做成 skill

## 選擇

選項 2。流程操作拆成 `review-loop`、`change-worktree`、`restore-verification`、`small-change`、`archive-and-merge` 五個 skill。

## 理由

留在主檔會超過 150 行。這些規範只在碰到 `openspec/` 的檔案時需要，以路徑載入比 skill 可靠。

## 取捨

- skill 可能沒有被觸發，所以不自動 commit／push、規格審查後暫停、審查 2 輪等停點留在主檔。
- rules 以讀寫檔案觸發。審查用的 subagent 與 Devin 不一定會自動載入，因此在 agent 定義與主檔寫明要自行讀取。
