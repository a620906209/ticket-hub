---
name: review-loop
description: 規格與實作的送審流程：規格審查順序、hardener 最終檢查、送審前靜態檢查、strict-reviewer 與對抗式審查迴圈、輪數上限、前端真實瀏覽器驗證與退回規則。規格寫完或程式碼變更完成、準備送審、審查 FAIL 要決定下一步、或要做瀏覽器驗證時使用。
---

# 審查迴圈

停點（不自動 commit／push、審查最多 2 輪）以 `CLAUDE.md`「不可跨越的停點」為準，本檔只寫操作細節。設計理由見 `docs/adr/0047-review-loop-design.md`。

## 1. 防禦性最終檢查

適用：會做 I/O（DB、HTTP、檔案、快取）、管理資源（交易、連線、鎖）或處理外部輸入的程式碼，例如 Handler、`OrderService`、Repository、`UnitOfWork`。不適用：純 Domain 方法、getter/setter、純計算邏輯。

- 程式碼變更**全部完成、確定不會再改**之後套用一次 `hardener` skill，不要每改一個檔案就套用一次。
- 此時的角色是查漏。發現缺少的防禦分支，一樣先補 RED 測試再改程式碼。
- 結果記在 `tasks.md` 的「hardener 最終檢查」task；因此補的程式碼可另列「hardener 補強」task。
- 套用後無論有沒有修改程式碼，都必須接著送審。

## 2. 送審前靜態檢查

全部通過才送審。以下是 worktree 內的指令；在主目錄時，把 `bash scripts/worktree-test.sh api` 換成 `docker compose exec api dotnet`、`bash scripts/worktree-test.sh web` 換成 `docker compose exec web npm`。`openspec` 與 `bash scripts/*.sh` 直接在本機執行。

- 一律：
  - `bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests`
  - `openspec validate <change>`（沒有 change 時略過）
  - `bash scripts/check-doc-paths.sh`
- 有改 `web/`：
  - `bash scripts/worktree-test.sh web run lint`
  - `bash scripts/worktree-test.sh web run build`（含 `vue-tsc -b`）
- 有改 Entity 或 EF 設定（須先跑過一次 `api test`）：
  - `bash scripts/worktree-test.sh api ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi`
- 有改 `k8s/`、邊界 nginx 或映像版本：分別執行 `scripts/verify-k8s-manifests.sh`、`scripts/verify-edge-headers.sh`、`scripts/verify-image-pinning.sh`

## 3. 每一輪

### 規格階段

1. 先通過 `openspec validate <change>` 與 `bash scripts/check-doc-paths.sh`，失敗先修再送審。
2. `spec-reviewer` 修到 PASS。
3. 一律接著跑 `design-hardener`。不符合其觸發條件時它會自行回 PASS，不需另行判斷或詢問。blocking 修正後只重跑它，除非改動到 AC 或測試對應。
4. 兩者都 PASS 後暫停，等使用者交叉審查並明確指示才實作。

### 實作階段

1. 跑 `strict-reviewer`。
2. 再跑一個**全新的**對抗式 general-purpose subagent：只給 change 名稱與審查目標，不給前一輪結論。前兩輪一律指定 `model: sonnet`，把 Opus 留給外部審查；不指定會沿用目前 session 的模型。
3. 修正後重跑，直到兩者都沒有 blocking。

- 兩者**依序**跑，不平行：會執行容器的審查同時進行曾造成大量假失敗。
- 例外：若 `git diff` 確認自上次雙方 PASS 後只改了 `tasks.md` 的證據紀錄，由一個 reviewer 核對紀錄即可，不需重跑全套測試。只要動到其他檔案，就回到完整流程。

## 4. 審查輪數上限

規格與實作分開計算，每個階段同一模型最多審 2 輪。規格一輪為 `spec-reviewer` 加 PASS 後的 `design-hardener`；實作一輪為 `strict-reviewer` 加對抗式審查；只核對證據也算一輪。warning 不需要為了消除而再跑一輪。

- **第 2 輪仍 FAIL**：不再用同一模型重審，改用 `cross-review` skill 換不同模型審查，同樣最多 2 輪。
  - 外部 reviewer 的模型不得與前兩輪任何 reviewer（含對抗式 subagent）實際用過的模型相同；只換 session 或 pane、模型相同不算換。送審前列出前兩輪與這次的模型，沒有可用的不同模型時停下回報。
  - 輕量流程不適用這一條，改為升級成完整流程，輪數重新計算（見 `small-change` skill）。緊急 hotfix 適用這一條，不升級。
- **外部 PASS 後的最後一次審查**：不計入「同一模型 2 輪」，只跑一次。
- **交叉審查後仍 FAIL，或最後一次審查 FAIL**：停下，列出剩餘 blocking 與失敗情境交給使用者決定。
- **第 2 輪仍出現新的 blocking**：同時重新評估是否拆分 change（見 `.claude/rules/openspec.md`「Change 顆粒度」）。
- **無法執行 `cross-review`**（例如不在 herdr 內）：停下回報，不以同一模型續審。

## 5. 外部交叉審查

使用者要求、想省主 session token、或第 2 輪仍 FAIL 時，用 `cross-review` skill。操作細節在該 skill，順序如下：

1. `strict-reviewer` PASS，或第 2 輪 FAIL 但 blocking 已修正後，才送外部審查（使用者要求或想省 token 而送外部時，外部審查前只需跑 `strict-reviewer`，是為加速審查的例外）。
2. 送外部審查。迴圈中執行端只修正、不自審。
3. 外部 PASS 後，實作 pane 依序再跑最後一次 `strict-reviewer` 與全新的對抗式 subagent，都 PASS 即結束並回報主 session。主 session 不做最終審查，只確保流程走完。

## 6. 前端真實瀏覽器驗證

有前端變更時，審查通過並 commit 後進行。主環境只跑主目錄的程式碼，因此：

1. 在主目錄執行 `git checkout --detach <分支>`（`feature/<change>` 或 `fix/<名稱>`）。
2. 執行 `npm --prefix web run test:browser`。
3. 主環境的 `web` 容器停著時先啟動（`docker compose start web`），驗證完再停回。
4. 以 claude-in-chrome 實際操作受影響流程。數字與狀態以頁面文字或 DB 核對，不只依截圖判讀。
5. 完成後主目錄切回 master。

**發現 bug 時的退回**：

- 主目錄先切回 master，回到實作步驟，在 worktree 依 TDD 修正，再重走本檔第 1～4 節的實作階段。通過並經使用者同意 commit 後（輕量流程依其 commit 規則），重新驗證所有受影響流程。輪數重新計算，因為審查的是新的 diff。
- 需要改變 spec 行為才能修正時，停下告知使用者，回到提案步驟。
- 同一個 change 第 2 次因瀏覽器驗證退回時，停下列出問題，由使用者決定怎麼繼續。
