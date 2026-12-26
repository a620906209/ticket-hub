共用命令：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`（樣式測試為 `src/pages/buyer/seatButtonStyle.test.ts`）。GREEN 條件皆為該檔全數通過。每項依序：先寫測試並取得 RED、最小實作、GREEN、`verify-test-evidence.sh` 還原驗證；證據貼原文。

## 1. 區域隨選與限購

- [x] 1.1 限購錯誤共用一句、未填張數提示（BW-QUICK-012、013 的顯示部分；回歸 BW-QUICK-004、BW-CONFIRM-012、BW-ORDER-LIMIT-005、006）
  - 測試：計數票占滿額度後點座位與按「自動選位」；清空張數後按「自動選位」，並斷言未加入座位、未呼叫下單 API、頁面頂端舊錯誤一併清除。
  - 預期 RED：文字仍為「請先取消已選的座位再選新的」；清空張數後沒有錯誤元素。
  - 實作：限購訊息抽成一個函式；張數為空時設定提示。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-QUICK-012|BW-QUICK-013"`
    ```
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'點選新座位'）
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'自動選位'）
    AssertionError: expected '這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] quickPick_WhenCountEmpty_ShowsHintAndClearsOldErrors
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be '請先填寫自動選位的張數' // Object.is equality
    Expected: "請先填寫自動選位的張數"
    Received: "下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次"
     Test Files  1 failed (1)
          Tests  3 failed | 405 skipped (408)
    ```
    GREEN（同命令不帶 `-t`）：
    ```
     Test Files  1 passed (1)
          Tests  408 passed (408)
    ```
    重構：N/A（限購訊息函式化已含在實作內）。
    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'點選新座位'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'自動選位'）
    AssertionError: expected '這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] quickPick_WhenCountEmpty_ShowsHintAndClearsOldErrors
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be '請先填寫自動選位的張數' // Object.is equality
    Expected: "請先填寫自動選位的張數"
    Received: "下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次"
     Test Files  1 failed (1)
          Tests  3 failed | 405 passed (408)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (682c956215eee4e942bbd86aba606c2daa6c1668)
    ```
- [x] 1.2 原因消失時自動清除（BW-FLOW-013～016、BW-QUICK-013 的清除部分；回歸 BW-FLOW-007）
  - 測試：取消座位、調低計數票各一；合計 4 → 3 → 2 張；出現未填張數提示後填入張數；自動選位超過額度後改填另一個值（只清空則仍在）；因點座位而出現的限購錯誤在改張數後仍在；未填張數提示在額度增加後仍在；座位不足與下單失敗的訊息在取消座位、點選座位、改張數後仍在；限購錯誤被下單失敗訊息取代後，減少選擇不清除後者。
  - 預期 RED：限購錯誤與未填張數提示仍在畫面上。不清除的案例在修改前即通過，以 `mutate`（不核對訊息、不檢查額度是否仍為負）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "選位訊息"`
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenSeatIsDeselected_Disappears
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenTicketCountIsLowered_Disappears
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-014] limitError_WhenStillOverLimit_StaysUntilWithinLimit
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] emptyCountHint_WhenCountIsFilled_Disappears
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenCountChangesToAnotherValue_Disappears
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenSeatIsDeselectedEnough_Disappears
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  6 failed | 9 passed | 405 skipped (420)
    ```
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```
     Test Files  1 passed (1)
          Tests  420 passed (420)
    ```
    重構：N/A。
    還原驗證（整份 `.vue` 還原到 HEAD，因此 1.1 的案例也一併失敗）：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- <上列命令>`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'點選新座位'）
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-012] limitError_WhenCountTicketsFillTheLimit_ShowsUnifiedMessage（'自動選位'）
    AssertionError: expected '這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] quickPick_WhenCountEmpty_ShowsHintAndClearsOldErrors
    AssertionError: expected '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次' to be '請先填寫自動選位的張數' // Object.is equality
    Expected: "請先填寫自動選位的張數"
    Received: "下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenSeatIsDeselected_Disappears
    AssertionError: expected '這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenTicketCountIsLowered_Disappears
    AssertionError: expected '這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 2 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 2 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-014] limitError_WhenStillOverLimit_StaysUntilWithinLimit
    AssertionError: expected true to be false // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] emptyCountHint_WhenCountIsFilled_Disappears
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] emptyCountHint_WhenCapacityIncreases_Stays
    Error: Cannot call text on an empty DOMWrapper.
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenCountChangesToAnotherValue_Disappears
    AssertionError: expected '這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenCountIsOnlyCleared_Stays
    AssertionError: expected '這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenSeatIsDeselectedEnough_Disappears
    AssertionError: expected '這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 4 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 4 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] seatClickLimitError_WhenQuickPickCountChanges_Stays
    AssertionError: expected '這個活動每筆訂單最多購買 1 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 1 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 1 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 1 張，請先取消已選的座位再選新的"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-015] orderFailureError_WhenItReplacedALimitError_StaysAfterReducingSelection
    AssertionError: expected '這個活動每筆訂單最多購買 1 張，請先取消已選的座位再選新的' to be '這個活動每筆訂單最多購買 1 張，請調整已選座位或購買數量' // Object.is equality
    Expected: "這個活動每筆訂單最多購買 1 張，請調整已選座位或購買數量"
    Received: "這個活動每筆訂單最多購買 1 張，請先取消已選的座位再選新的"
     Test Files  1 failed (1)
          Tests  13 failed | 407 passed (420)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   openspec/changes/event-detail-selection-polish/tasks.md
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (4f98996af3229a8b11f727790907a9e96c9d9b93)
    ```
    不清除案例的 mutate 1（不核對訊息）：`verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "if (actionErrorMessage.value === autoClearableError?.message) actionErrorMessage.value = ''" --to "if (autoClearableError) actionErrorMessage.value = ''" -- <上列命令>`（exit 0）
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-015] orderFailureError_WhenItReplacedALimitError_StaysAfterReducingSelection
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 419 passed (420)
    結果：測試如預期失敗
    ```
    mutate 2（不檢查額度是否仍為負）：`--from "if (capacity > previousCapacity && capacity >= 0)" --to "if (capacity > previousCapacity)"`（exit 0）
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-014] limitError_WhenStillOverLimit_StaysUntilWithinLimit
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 419 passed (420)
    結果：測試如預期失敗
    ```
    mutate 3（不區分限購錯誤來源）：`--from "(kind === 'quickPickLimit' && count !== countAtError)" --to "(kind !== 'emptyCount' && count !== countAtError)"`（exit 0）
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] seatClickLimitError_WhenQuickPickCountChanges_Stays
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed (1)
          Tests  1 failed | 419 passed (420)
    結果：測試如預期失敗
    ```
    mutate 後以 `cmp` 確認 `.vue` 與 mutate 前相同。
    補強 mutate（strict-reviewer 建議；指令皆為 `verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from <下列> --to <下列> -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t 選位訊息`，每次 exit 0 並以 `cmp` 確認復原）
    ```
    # --from "  if (autoClearableError?.kind === 'emptyCount') return" --to ""
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] emptyCountHint_WhenCapacityIncreases_Stays
     Test Files  1 failed (1)
          Tests  1 failed | 17 passed | 418 skipped (436)
    結果：測試如預期失敗
    # --from "if (count === null || !autoClearableError) return" --to "if (!autoClearableError) return"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenCountIsOnlyCleared_Stays
     Test Files  1 failed (1)
          Tests  1 failed | 17 passed | 418 skipped (436)
    結果：測試如預期失敗
    # --from "  if (capacity > previousCapacity && capacity >= 0) clearAutoClearableError()" --to "  if (capacity >= 0) actionErrorMessage.value = ''"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-015] insufficientSeatsError_WhenSelectionChanges_Stays
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-015] orderFailureError_WhenItReplacedALimitError_StaysAfterReducingSelection
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-015] orderFailureError_WhenSelectionChanges_Stays
     Test Files  1 failed (1)
          Tests  3 failed | 15 passed | 418 skipped (436)
    結果：測試如預期失敗
    # --from "  if (capacity > previousCapacity && capacity >= 0) clearAutoClearableError()" --to ""
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenSeatIsDeselected_Disappears
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-013] limitError_WhenTicketCountIsLowered_Disappears
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-014] limitError_WhenStillOverLimit_StaysUntilWithinLimit
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenSeatIsDeselectedEnough_Disappears
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  4 failed | 14 passed | 418 skipped (436)
    結果：測試如預期失敗
    # --from "  if (kind === 'emptyCount' || (kind === 'quickPickLimit' && count !== countAtError)) clearAutoClearableError()" --to ""
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-FLOW-016] quickPickLimitError_WhenCountChangesToAnotherValue_Disappears
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-013] emptyCountHint_WhenCountIsFilled_Disappears
    AssertionError: expected true to be false // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 16 passed | 418 skipped (436)
    結果：測試如預期失敗
    ```
    限制：「清空後填回原值」在介面上做不到（自動選位超額時，重新輸入原值會被 `handleQuickPickCountChange` 夾到剩餘額度，成為另一個值），案例只驗證清空後訊息仍在。「因點座位出現限購錯誤後修改自動選位張數」時該輸入為停用狀態，案例以直接送出元件事件模擬。
- [x] 1.3 限購說明朗讀與輸入上限（BW-QUICK-014、015、016；回歸 BW-QUICK-009）
  - 測試：選滿前後為同一個 `role="status"` 元素且文字改變；選 1 席後兩種輸入的 `aria-valuemax` 由 4 變 3、取消後為 4；已填 3、額度降為 2 時聚焦並改填 1，元素不變、焦點仍在、`aria-valuemax` 為 2（額度用完而停用的情況不在此限）。
  - 預期 RED：找不到 `role="status"` 的限購說明；`aria-valuemax` 停在 4 或 3。焦點案例以 `mutate`（改用上限當 `key`）證明會失敗。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-QUICK-01[456]"`
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-014] limitHint_WhenLimitReachedAndReleased_IsSameStatusElement
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-015] countInputs_WhenCapacityChanges_UpdateAriaValueMax
    AssertionError: expected [ '4', '4' ] to deeply equal [ '3', '3' ]
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-016] quickPickInput_WhenMaxChangesWhileFocused_KeepsElementAndFocus
    AssertionError: expected '4' to be '2' // Object.is equality
    Expected: "2"
    Received: "4"
     Test Files  1 failed (1)
          Tests  3 failed | 420 skipped (423)
    ```
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```
     Test Files  1 passed (1)
          Tests  423 passed (423)
    ```
    重構：N/A。
    還原驗證（整份 `.vue` 還原到 HEAD）：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- <RED 命令>`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-014] limitHint_WhenLimitReachedAndReleased_IsSameStatusElement
    AssertionError: expected false to be true // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-015] countInputs_WhenCapacityChanges_UpdateAriaValueMax
    AssertionError: expected [ '4', '4' ] to deeply equal [ '3', '3' ]
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-016] quickPickInput_WhenMaxChangesWhileFocused_KeepsElementAndFocus
    AssertionError: expected '4' to be '2' // Object.is equality
    Expected: "2"
    Received: "4"
     Test Files  1 failed (1)
          Tests  3 failed | 420 skipped (423)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   openspec/changes/event-detail-selection-polish/tasks.md
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (ee921f3f6122682043411e092d3312c55254b91a)
    ```
    焦點案例 mutate（改用上限當 key）：`verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from ':key="String(isOrderLimitReached)"' --to ':key="quickPickInputBounds.max"' -- <GREEN 命令>`（exit 0），之後以 `cmp` 確認檔案復原
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位選購（既有行為的基礎測試覆蓋） > [BW-QUICK-001] 連續使用自動選位：只從尚未選取的座位抽出，不會重複加入同一個座位
    AssertionError: expected 2 to be 3 // Object.is equality
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 選位訊息（event-detail-selection-polish） > [BW-QUICK-016] quickPickInput_WhenMaxChangesWhileFocused_KeepsElementAndFocus
    AssertionError: expected <input …(13)></input> to be <input …(13)></input> // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 421 passed (423)
    結果：測試如預期失敗
    ```

## 2. 手機版面與活動資訊

- [x] 2.1 前往按鈕的文字與海報高度（BW-JUMP-005、006；補強 BW-JUMP-001）
  - 測試：`NotJoined`、`Waiting`、`Expired` 為「前往購票」，轉為 `Admitted` 後為「前往選位」；樣式測試斷言單欄條件內海報 `max-height` 為 `40vh`、寬度依比例且不裁切，雙欄不受影響；BW-JUMP-001 補 `window.location.href` 與 `history.length` 前後相等。
  - 預期 RED：排隊畫面仍為「前往選位」；單欄條件內沒有海報規則。BW-JUMP-001 的補強在修改前即通過，以 `mutate`（按下時改變 `location.hash`）證明會失敗。
  - 首屏位置由 4.3 的瀏覽器量測驗證。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-JUMP"`
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（NotJoined），按鈕文字為「前往購票」
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（Waiting），按鈕文字為「前往購票」
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（Expired），按鈕文字為「前往購票」
    AssertionError: expected '前往選位' to be '前往購票' // Object.is equality
    Expected: "前往購票"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：入場後按鈕文字改為「前往選位」
    AssertionError: expected '前往選位' to be '前往購票' // Object.is equality
    Expected: "前往購票"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-006：單欄版面的海報限高 40vh、依比例縮小且不裁切，雙欄版面不受限
    AssertionError: expected [] to deeply equal [ { …(2) } ]
     Test Files  1 failed (1)
          Tests  5 failed | 6 passed | 417 skipped (428)
    ```
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```
     Test Files  1 passed (1)
          Tests  428 passed (428)
    ```
    重構：N/A。
    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- <RED 命令>`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（NotJoined），按鈕文字為「前往購票」
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（Waiting），按鈕文字為「前往購票」
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：購票欄是加入排隊或等待畫面時（Expired），按鈕文字為「前往購票」
    AssertionError: expected '前往選位' to be '前往購票' // Object.is equality
    Expected: "前往購票"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-005：入場後按鈕文字改為「前往選位」
    AssertionError: expected '前往選位' to be '前往購票' // Object.is equality
    Expected: "前往購票"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-006：單欄版面的海報限高 40vh、依比例縮小且不裁切，雙欄版面不受限
    AssertionError: expected [] to deeply equal [ { …(2) } ]
     Test Files  1 failed (1)
          Tests  5 failed | 6 passed | 417 skipped (428)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   openspec/changes/event-detail-selection-polish/tasks.md
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (8d4670d4ea0926a04559e5374cb48d76a7f7da5f)
    ```
    BW-JUMP-001 補強的 mutate（按下時改變 `location.hash`）：`verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "purchaseHeadingRef.value?.focus({ preventScroll: true })" --to "purchaseHeadingRef.value?.focus({ preventScroll: true }); window.location.hash = 'purchase'" -- <GREEN 命令> -t "BW-JUMP-001"`（exit 0），之後以 `cmp` 確認檔案復原
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 窄螢幕前往選位（待辦第 14 項） > BW-JUMP-001：按「前往選位」捲到「選位購票」標題，焦點也移到該標題，不改變網址
    AssertionError: expected 'http://localhost:3000/#purchase' to be 'http://localhost:3000/' // Object.is equality
    Expected: "http://localhost:3000/"
    Received: "http://localhost:3000/#purchase"
     Test Files  1 failed (1)
          Tests  1 failed | 427 skipped (428)
    結果：測試如預期失敗
    ```
- [x] 2.2 顯示場館名稱（BW-DETAIL-006、007）
  - 測試：活動時間的下一個元素為場館名稱；長字串的文字內容完整；樣式測試斷言該元素為 `overflow-wrap: anywhere`，且沒有 `nowrap`、`text-overflow`、`overflow: hidden`。
  - 預期 RED：找不到場館名稱；找不到樣式規則。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t "BW-DETAIL-00[67]"`
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > ['BW-DETAIL-006'] eventInfo_ShowsFullVenueNameRightAfterStartTime
    AssertionError: expected '前往選位' to be '城市音樂廳' // Object.is equality
    Expected: "城市音樂廳"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > ['BW-DETAIL-007'] eventInfo_ShowsFullVenueNameRightAfterStartTime
    AssertionError: expected '前往選位' to be 'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV…' // Object.is equality
    Expected: "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > [BW-DETAIL-007] venueNameStyle_WrapsAnywhereWithoutTruncation
    AssertionError: expected [] to have a length of 1 but got +0
     Test Files  1 failed (1)
          Tests  3 failed | 428 skipped (431)
    ```
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`
    ```
     Test Files  1 passed (1)
          Tests  431 passed (431)
    ```
    重構：N/A。
    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- <RED 命令>`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > ['BW-DETAIL-006'] eventInfo_ShowsFullVenueNameRightAfterStartTime
    AssertionError: expected '前往選位' to be '城市音樂廳' // Object.is equality
    Expected: "城市音樂廳"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > ['BW-DETAIL-007'] eventInfo_ShowsFullVenueNameRightAfterStartTime
    AssertionError: expected '前往選位' to be 'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV…' // Object.is equality
    Expected: "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"
    Received: "前往選位"
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 場館名稱（event-detail-selection-polish） > [BW-DETAIL-007] venueNameStyle_WrapsAnywhereWithoutTruncation
    AssertionError: expected [] to have a length of 1 but got +0
     Test Files  1 failed (1)
          Tests  3 failed | 428 skipped (431)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   openspec/changes/event-detail-selection-polish/tasks.md
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    Dropped refs/stash@{0} (9eee5c7b276cc4038d38adafa9c2463986c4069f)
    ```

## 3. 座位與步驟標題

- [x] 3.1 Tab 進入座位時依結帳列實際高度預留空間（BW-SEAT-A11Y-010；回歸 BW-SEAT-A11Y-007、BW-QUICK-011）
  - 測試：以假的 `ResizeObserver` 觸發，並 stub 結帳列 `offsetHeight` 為 240 與 100（`contentRect` 給不同的值），斷言購票欄的 CSS 變數為 248px 與 108px；結帳列因進入確認步驟消失再出現時觀察新元素；離頁時解除；沒有 `ResizeObserver` 時頁面照常載入；樣式測試斷言 `.seat-btn` 的 `scroll-margin-bottom` 使用該變數且後備值為 160px。
  - 預期 RED：沒有寫入變數；樣式仍為固定 160px。
  - 實際位置由 4.3 的瀏覽器量測驗證。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    RED（實作前）：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/seatButtonStyle.test.ts -t "BW-SEAT-A11Y-010"`（通過的 1 項是「沒有 ResizeObserver 時照常載入」的回歸保護，實作前本來就成立）
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] checkoutBarResize_WritesOffsetHeightPlusGapOnPurchaseColumn
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] checkoutBar_WhenRemovedAndShownAgain_ObservesTheNewElement
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] unmount_DisconnectsCheckoutBarObserver
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/seatButtonStyle.test.ts > 座位捲動預留空間樣式 > BW-SEAT-A11Y-010 座位下方的捲動預留空間使用結帳列高度變數，沒有變數時退回 160px
    AssertionError: expected '160px' to be 'var(--seat-scroll-margin, 160px)' // Object.is equality
    Expected: "var(--seat-scroll-margin, 160px)"
    Received: "160px"
     Test Files  2 failed (2)
          Tests  4 failed | 1 passed | 438 skipped (443)
    ```
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/seatButtonStyle.test.ts`（含 BW-SEAT-A11Y-007、BW-QUICK-011 回歸）
    ```
     Test Files  2 passed (2)
          Tests  443 passed (443)
    ```
    重構：N/A。
    還原驗證：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- <RED 命令>`（exit 0），之後 `git stash list` 為空
    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
    $ git stash list
    stash@{0}: WIP on feature/event-detail-selection-polish: d401a0d spec：event-detail-selection-polish（活動詳情頁選位訊息與版面）提案文件
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] checkoutBarResize_WritesOffsetHeightPlusGapOnPurchaseColumn
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] checkoutBar_WhenRemovedAndShownAgain_ObservesTheNewElement
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] unmount_DisconnectsCheckoutBarObserver
    AssertionError: expected [] to have a length of 1 but got +0
     FAIL  src/pages/buyer/seatButtonStyle.test.ts > 座位捲動預留空間樣式 > BW-SEAT-A11Y-010 座位下方的捲動預留空間使用結帳列高度變數，沒有變數時退回 160px
    AssertionError: expected '160px' to be 'var(--seat-scroll-margin, 160px)' // Object.is equality
    Expected: "var(--seat-scroll-margin, 160px)"
    Received: "160px"
     Test Files  2 failed (2)
          Tests  4 failed | 1 passed | 438 skipped (443)
    結果：測試如預期失敗
    $ git stash pop
    Changes not staged for commit:
    	modified:   openspec/changes/event-detail-selection-polish/tasks.md
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/seatButtonStyle.test.ts
    Dropped refs/stash@{0} (8778bdaafacf8a558097babec067c6e81795e7ee)
    ```
    離頁解除的 mutate（刪除 `onUnmounted` 的 `checkoutBarObserver?.disconnect()`）：`verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue ... -- <GREEN 命令> -t "unmount_DisconnectsCheckoutBarObserver"`（exit 0），之後以 `cmp` 確認檔案復原
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位捲動預留空間（event-detail-selection-polish） > [BW-SEAT-A11Y-010] unmount_DisconnectsCheckoutBarObserver
    AssertionError: expected 1 to be +0 // Object.is equality
     Test Files  1 failed | 1 skipped (2)
          Tests  1 failed | 442 skipped (443)
    結果：測試如預期失敗
    ```
- [x] 3.2 步驟標題與座位樣式的測試補強（BW-CONFIRM-022、BW-SEAT-A11Y-008、009）
  - BW-SEAT-A11Y-008 的對比度由既有 `seatButtonStyle.test.ts` 的邊框對比案例覆蓋，本次只釐清規格文字，不新增測試。
  - 測試：下單成功後導向尚未完成、已選內容已清空時顯示「選位購票」；`--seat-width`／`--seat-height` 在所有樣式中只出現於預設與滑鼠條件兩處。
  - TDD：現行程式已符合，RED 為 N/A；以 `mutate`（標題條件改為 `!isConfirmStepRequested`；在窄螢幕條件加入較小的座位尺寸）證明測試會失敗。
  - 紀錄（GREEN／mutate）：
    RED：N/A（現行程式已符合，以下列 mutate 證明測試會失敗）。
    GREEN：`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/seatButtonStyle.test.ts`
    ```
     Test Files  2 passed (2)
          Tests  445 passed (445)
    ```
    mutate 1：`verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "<h2 v-if=\"!showConfirmStep\"" --to "<h2 v-if=\"!isConfirmStepRequested\"" -- <GREEN 命令> -t "BW-CONFIRM-022"`（exit 0），之後以 `cmp` 確認檔案復原
    ```
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 確認步驟（order-confirmation-page） > [BW-CONFIRM-022] purchaseHeading_WhenOrderSucceedsWhileLeavingAndStepQueryRemains_ShowsSelectionTitle
    Error: Cannot call text on an empty DOMWrapper.
     Test Files  1 failed | 1 skipped (2)
          Tests  1 failed | 444 skipped (445)
    結果：測試如預期失敗
    ```
    mutate 2：同上腳本，在 `@media (max-width: 720px)` 的 `.poster` 之前插入 `.seat-grid { --seat-width: 30px; --seat-height: 30px; }`，`-t "BW-SEAT-A11Y-009"`（exit 0），之後以 `cmp` 確認檔案復原
    ```
     FAIL  src/pages/buyer/seatButtonStyle.test.ts > 座位按鈕樣式 > BW-SEAT-A11Y-009 座位尺寸只在預設與滑鼠條件兩處定義
    AssertionError: expected [ …(3) ] to have a length of 2 but got 3
     Test Files  1 failed | 1 skipped (2)
          Tests  1 failed | 2 passed | 442 skipped (445)
    結果：測試如預期失敗
    ```

## 4. 收尾

- [x] 4.1 hardener 最終檢查：並發、取消、資源釋放（觀察器與監聽）、例外邊界。
  - 紀錄：
    依 `.claude/skills/hardener/SKILL.md` 檢查（清單以 C# 後端為主，本次為前端變更，只套用對應的項目），沒有缺漏，未修改程式碼。
    - 並發：新增的 watch 與觀察器回呼都是同步執行，沒有新的非同步流程或請求。自動清除只在畫面上仍是當初那則訊息時清除，不會蓋掉下單失敗等其他訊息。
    - 取消：沒有新增請求或計時器。
    - 資源釋放：`ResizeObserver` 在結帳列更換時先 `disconnect`、`onUnmounted` 再解除（3.1 有測試與 mutate）；watch 隨元件範圍停止；`v-aria-value-max` 指令不持有監聽或參考。
    - 例外邊界：沒有 `ResizeObserver` 時不建立觀察器；回呼在結帳列不存在時直接返回；指令以 `?.` 處理找不到內層 input。觀察器回呼只改座位的捲動預留，不影響結帳列尺寸，不會形成回呼迴圈。
- [x] 4.2 全套驗證：vitest、`vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate event-detail-selection-polish`、`bash scripts/check-doc-paths.sh`。
  - 紀錄：
    - `docker compose exec -T web npx vitest run`（exit 0）
    ```
     Test Files  66 passed (66)
          Tests  1625 passed (1625)
    ```
    - `docker compose exec -T web npx vue-tsc -b --noEmit`：第一次 exit 2，原文如下；將測試的假觀察器改為一般欄位宣告後重跑 exit 0（無輸出），之後重跑上面的全套 vitest 與 lint。
    ```
    src/pages/buyer/EventDetailPage.test.ts(7853,15): error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.
    ```
    - `docker compose exec -T web npm run lint`（exit 0）
    ```
    > web@0.0.0 lint
    > eslint .
    ```
    - `docker compose exec -T web npm run test:bundle`（exit 0）
    ```
    ✓ built in 2.16s
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```
    - `openspec validate event-detail-selection-polish`（exit 0）
    ```
    Change 'event-detail-selection-polish' is valid
    ```
    - `bash scripts/check-doc-paths.sh`（exit 0）
    ```
    OK: 所有 docs 路徑引用都存在
    ```
- [x] 4.3 真實瀏覽器驗證（單元與樣式測試之外的額外確認）。每項以頁面內量測取得數值，找不到元素即為失敗：
  - 首屏：375×667、`scrollY` 為 0、2:3 海報、名稱與場館名稱各一行。海報高度 ≤ 267px、寬高比 0.66～0.68、按鈕下緣 ≤ `innerHeight`。
  - 橫向捲動：320px 寬、場館名稱為 60 個無空格字元。`document.documentElement.scrollWidth` ≤ `clientWidth`，場館名稱高度大於一行。
  - Tab 與 Shift+Tab：結帳列高於 160px（先記錄高度），目標座位分別先位於視窗下緣之外、以及位於視窗內但被結帳列蓋住。以真實按鍵進入後，座位下緣 ≤ 結帳列上緣。
  - 結帳列高度改變（增減已選座位）後重做一次，座位的 `scroll-margin-bottom` 等於新高度加 8px，位置條件相同。
  - 紀錄：Chrome 開啟 https://localhost:15173，以同源 iframe 提供指定的視窗尺寸，只改寫活動詳情回應中的海報、名稱、場館與限購張數；登入以前端假狀態模擬，寫入請求一律擋下。真實資料活動「分排測試活動」，按鍵為瀏覽器真實 Tab／Shift+Tab。
    首屏（375×667）：
    ```
    {"iw":375,"ih":667,"scrollY":0,"ph":266.796875,"ratio":0.6666471449487555,"btnBottom":512.796875,"btn":"前往選位","h1":"33/33px/22px","venue":"24/24px/16px"}
    ```
    橫向捲動（320px，場館名稱 60 個無空格字元；一行高 24px）：
    ```
    {"sw":305,"cw":305,"vh":72}
    ```
    座位捲動，欄位依序為案例、結帳列高度、CSS 變數、`scroll-margin-bottom`、座位下緣、結帳列上緣、焦點在目標座位、未被遮住：
    ```
    ["Tab offscreen",232,"240px","240px",228,435,true,true]
    ["Tab covered",232,"240px","240px",427,435,true,true]
    ["ShiftTab offscreen",232,"240px","240px",228,435,true,true]
    ["ShiftTab covered",232,"240px","240px",427,435,true,true]
    ["2 Tab offscreen",141,"149px","149px",273,527,true,true]
    ["2 Tab covered",141,"149px","149px",518,527,true,true]
    ["2 ShiftTab offscreen",141,"149px","149px",273,527,true,true]
    ["2 ShiftTab covered",141,"149px","149px",518,527,true,true]
    ```
    「2」開頭為取消 15 個座位、限購錯誤消失後（結帳列 232px → 141px）重做。結論：全部符合。
