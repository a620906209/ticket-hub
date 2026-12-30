---
paths:
  - "**/openspec/**"
---

# OpenSpec 規格規範

## Task 執行前

1. 這個 task 對應哪一條 spec？必須能指向具體文件與段落。
2. Acceptance Criteria 是否已定義且可測量，且每一條至少對應一項測試任務（xUnit／Vitest 單元測試或整合測試）？未對應者禁止進入實作。
   - **例外**：`design.md` 已正式記錄、且經使用者核准的例外，列明適用的 AC 範圍、偏離理由、替代驗證任務與解除條件時，該範圍內可用替代驗證（例如腳本化的瀏覽器量測）。例外只豁免測試種類：替代驗證仍須可重現、有可判定的通過／失敗斷言，且在失敗情境下會失敗。未核准或範圍不明的例外不算。
3. 適用 TDD 的 task，是否列出測試先行步驟、預期 RED 失敗條件、GREEN／重構後的驗證方式與證據記錄位置？提案階段只檢查計畫與欄位，不要求測試檔或執行結果已存在。
4. task 完成後，哪些 spec 文件需要同步更新？

## Spec Review 與 Implementation Review 邊界

- **Spec review** 只審 `proposal.md`、`design.md`、`specs/**`、`tasks.md`：完整性、可測量性、AC 與測試任務的雙向映射、與既有規格的一致性。
- Spec review **不得把尚未實作的程式碼、測試檔或腳本不存在視為 blocker**；只檢查 task 的測試目標、TDD 計畫、預期 RED 失敗分支與證據欄位是否清楚。
- **Implementation／strict review** 才檢查檔案是否已建立、程式碼是否符合 spec、測試是否存在且通過。

## Spec 條文撰寫

- delta spec 的 Requirement 與 Scenario **只寫系統行為規則**，不寫審查歷程或修改來由（例如「第 N 輪審查發現」「因 X change 改動而新增」），因為歸檔會把原文複製進主 spec 並一直沿用。
- 審查歷程、修改來由、取捨理由寫在 `design.md`。
- 涉及 API 端點、錯誤回應、認證、欄位命名或列表端點的 change，`design.md` 須有「跨模組慣例對照」小節（見 `openspec/config.yaml`）；`spec-reviewer` 檢查該小節，`strict-reviewer` 檢查實作是否偏離 `docs/api-conventions.md`。
- 有兩個以上可行選項、由 Claude 代選的規格決策，一項寫一份 `docs/adr/NNNN-*.md`，並列在下一次回報。

## Change 顆粒度

- 預計影響**超過 3 個 spec capability**，或 tasks **超過約 30 項**時，必須評估拆分。**先列出可行的拆法（含不拆）讓使用者選，Claude 不自行決定**；proposal 記錄拆法、使用者的選擇，以及拆或不拆的理由。提案途中才超過門檻時，停下來問。
- 審查第 2 輪仍出現新的 blocking 時，重新評估拆分，同樣讓使用者選。
- 依可獨立交付的功能切分，依賴方向單向（A → B → C），依序 apply、merge；後續 change 的 proposal 引用前一個的 spec，不合併實作。
