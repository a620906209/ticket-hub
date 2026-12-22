# Tasks

> 完成紀錄依 CLAUDE.md「證據貼原文」填寫；測試名稱含對應的 Scenario 編號。
> `T` = `docker compose exec -T web npm run test -- src/pages/admin/VenueListPage.test.ts`
> `scripts/verify-test-evidence.sh` 只認得 dotnet 的 `Failed!` 摘要行，跑 Vitest 會回 exit 2；是否成立以輸出列出的失敗測試與斷言判定，匯入或環境錯誤不算有效證據。每次執行後確認原始碼已還原。

## 1. 座位圖空白訊息

- [x] 1.1 為既有情境「展開座位圖查看完整座位清單」補上特性測試，以 `T` 全部通過驗證。本次修改的表格就是綁定展開事件的表格，目前沒有測試能發現它被改壞。測試須在 1.2 修改正式程式碼前寫好並通過，1.2 完成後再跑一次才勾選。
  - 測試：展開座位圖列後，`getSeatMapById` 以選定場館 Id 與該座位圖 Id 被呼叫一次，畫面出現 `{分區代碼}-{座位號碼}`。
  - TDD：N/A（既有行為，修改前就會通過），以 mutation 證明測試能失敗。
  - 通過紀錄（1.2 修改前、修改後各一次）：
    ```text
    # 修改前（T，同次執行的 6 個失敗屬於 1.2 的 RED）
    ✓ 展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼 83ms
    Test Files  1 failed (1)
    Tests  6 failed | 28 passed (34)
    # 修改後（2.1 全套測試）
    ✓ 展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼  336ms
    Test Files  59 passed (59)
    Tests  1012 passed (1012)
    ```
  - mutation 紀錄（移除 `@expand-change` 綁定，此測試須失敗）：
    ```text
    mutation: @expand-change="handleExpandSeatMap" ->
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > 展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼
    AssertionError: expected [] to deeply equal [ [ 'venue-a', 'map-1' ] ]
    Test Files  1 failed (1)
    Tests  1 failed | 33 passed (34)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    exit=2
    ```
- [x] 1.2 修正 `web/src/pages/admin/VenueListPage.vue` 的空白訊息條件，以 `T` 全部通過驗證。
  - 測試：先在 `VenueListPage.test.ts` 新增下列測試；否定斷言前先確認 `.seat-map-summary` 存在。
    - AWU-SEATMAP-EMPTY-001：點選場館，明細成功且座位圖為空，顯示「這個場館還沒有任何座位圖」，沒有錯誤提示。
    - AWU-SEATMAP-EMPTY-002：(a) 點選場館、明細尚未回應；(b) 已顯示空白訊息後按「重新整理」、明細尚未回應。兩者都不含該訊息，也不含 `No Data`。
    - AWU-SEATMAP-EMPTY-003：(a) 點選場館、明細失敗；(b) 已顯示空白訊息後按「重新整理」、明細失敗。兩者都顯示「載入場館明細失敗」且不含該訊息，也不含 Element Plus 預設空白文字（測試未設定 locale，字面值為 `No Data`）。
    - AWU-SEATMAP-EMPTY-004：明細失敗（此時不含該訊息）後按「重新整理」成功，錯誤消失；(a) 有座位圖時顯示清單，(b) 沒有座位圖時顯示該訊息。
  - 預期 RED：002、003、004 的「不含該訊息」斷言失敗，因為 `empty-text` 是寫死的。001 描述既有的正確行為，修改前就會通過，不列為 RED，由下方 mutation 證明它能失敗。
  - 實作：依 design.md 決策 1 新增 `computed` 並綁定 `empty-text`。
  - GREEN：`T` 全部通過，含既有測試。
  - RED 紀錄（修改正式程式碼前）：發生在修改 `VenueListPage.vue` 之前，失敗原因是 `empty-text` 寫死，查詢中與失敗時仍出現空白訊息。Vitest 會把訊息相同的失敗合併列出，004 的兩個測試共用最後一則訊息。002 的「不含 `No Data`」斷言是第一輪 strict-reviewer 後補上的，不在這次 RED 中，由下方 `undefined` mutation 證明它能失敗；GREEN、還原驗證與所有 mutation 都在補上後重跑。
    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 點選場館後明細尚未回應時不顯示空白訊息
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 點選場館後明細查詢失敗時只顯示錯誤
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 已顯示空白訊息後重新整理失敗時只顯示錯誤
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'有座位圖時顯示清單'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'沒有座位圖時顯示空白訊息'
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    Test Files  1 failed (1)
    Tests  6 failed | 28 passed (34)
    ```
  - GREEN 紀錄：
    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    ✓ src/pages/admin/VenueListPage.test.ts (34 tests) 4255ms
    Test Files  1 passed (1)
    Tests  34 passed (34)
    ```
  - 重構後重跑（或 N/A）：N/A，GREEN 後沒有重構。
  - 還原驗證紀錄（`bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/VenueListPage.vue -- <T 的命令>`，002、003、004 須失敗）：stash 指令輸出只去掉空行，測試輸出省略堆疊。
    ```text
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/VenueListPage.vue -- docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    $ git stash push -u -- web/src/pages/admin/VenueListPage.vue
    Saved working directory and index state WIP on feature/venue-seat-map-empty-text: 9d915da 文件：封存後台 UX 待辦，新增座位圖空白訊息誤顯示待辦
    $ git stash list
    stash@{0}: WIP on feature/venue-seat-map-empty-text: 9d915da 文件：封存後台 UX 待辦，新增座位圖空白訊息誤顯示待辦
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 點選場館後明細尚未回應時不顯示空白訊息
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 點選場館後明細查詢失敗時只顯示錯誤
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 已顯示空白訊息後重新整理失敗時只顯示錯誤
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'有座位圖時顯示清單'
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'沒有座位圖時顯示空白訊息'
    AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
    Test Files  1 failed (1)
    Tests  6 failed | 28 passed (34)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    $ git stash pop
    On branch feature/venue-seat-map-empty-text
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   web/src/pages/admin/VenueListPage.test.ts
    	modified:   web/src/pages/admin/VenueListPage.vue
    Untracked files:
      (use "git add <file>..." to include in what will be committed)
    	docs/todo/2026-12-23-admin-order-list-empty-text-todo.md
    	openspec/changes/venue-seat-map-empty-text/
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (35aad8e505c6ca2f8551b54809be9233f66d5729)
    exit=2
    ```
  - mutation 紀錄（`mutate`，一次一個改動）：
    - 空白文字一律回傳空字串 → 001 與 004(b) 須失敗：成立。002(b)、003(b) 也失敗，因為它們先確認空白訊息出現。
      ```text
      mutation: '' : '這個場館還沒有任何座位圖' -> '' : ''
      $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-001] 明細查詢成功且沒有座位圖時顯示空白訊息
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位數' to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位數' to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 已顯示空白訊息後重新整理失敗時只顯示錯誤
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位數' to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'沒有座位圖時顯示空白訊息'
      AssertionError: expected false to be true // Object.is equality
      Test Files  1 failed (1)
      Tests  4 failed | 30 passed (34)
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      exit=2
      ```
    - 移除載入中條件 → 002 須失敗：
      ```text
      mutation: venueDetailLoading.value || venueDetailError.value ? '' -> venueDetailError.value ? ''
      $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 點選場館後明細尚未回應時不顯示空白訊息
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain '這個場館還沒有任何座位圖'
      Test Files  1 failed (1)
      Tests  2 failed | 32 passed (34)
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      exit=2
      ```
    - 移除錯誤條件 → 003 與 004 須失敗：
      ```text
      mutation: venueDetailLoading.value || venueDetailError.value ? '' -> venueDetailLoading.value ? ''
      $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 點選場館後明細查詢失敗時只顯示錯誤
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-003] 已顯示空白訊息後重新整理失敗時只顯示錯誤
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'有座位圖時顯示清單'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-004] 失敗後重新整理成功，錯誤消失且'沒有座位圖時顯示空白訊息'
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a載入場館明細失敗 座位圖…' not to contain '這個場館還沒有任何座位圖'
      Test Files  1 failed (1)
      Tests  4 failed | 30 passed (34)
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      exit=2
      ```
    - 載入中改回傳 `undefined` → 002 須失敗（顯示預設的 `No Data`）：
      ```text
      mutation: venueDetailLoading.value || venueDetailError.value ? '' -> venueDetailLoading.value ? undefined : venueDetailError.value ? ''
      $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 點選場館後明細尚未回應時不顯示空白訊息
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain 'No Data'
      FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > [AWU-SEATMAP-EMPTY-002] 已顯示空白訊息後重新整理，明細尚未回應時不顯示
      AssertionError: expected '座位圖（Venue A）場館 Id：venue-a 座位圖座位圖 Id座位…' not to contain 'No Data'
      Test Files  1 failed (1)
      Tests  2 failed | 32 passed (34)
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      exit=2
      ```
- [x] 1.3 為 design.md Non-Goals「重新整理失敗時保留舊清單」補上特性測試，以 `T` 全部通過驗證。對抗式審查發現失敗時清空清單不會被任何測試抓到。
  - 測試：已有座位圖時按「重新整理」、明細失敗，顯示錯誤且清單仍有 1 列。
  - TDD：N/A（既有行為，未改正式程式碼），以 mutation 證明測試能失敗。
  - 此測試在 1.1、1.2 的紀錄之後才新增，因此那些紀錄的總數是 34（全套 1012），本項起是 35（全套 1013）。
  - 通過紀錄：
    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts -- --reporter=verbose
    Test Files  1 passed (1)
    Tests  35 passed (35)
    ```
  - mutation 紀錄（失敗時清空清單，此測試須失敗）：
    ```text
    mutation: venueDetailError.value = toErrorMessage( -> selectedVenueSeatMaps.value = []; venueDetailError.value = toErrorMessage(
    $ docker compose exec -T -e NO_COLOR=1 web npm run test -- src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > 已有座位圖時重新整理失敗，顯示錯誤並保留先前查到的清單
    AssertionError: expected [] to have a length of 1 but got +0
    Test Files  1 failed (1)
    Tests  1 failed | 34 passed (35)
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    exit=2
    ```

### 既有 Scenario 回歸對應

delta 沿用的既有 Scenario 行為不變，由下列測試把關，於 2.1 全套測試一併執行。

| Scenario | 測試 |
|---|---|
| AWU-SEATMAP-LABEL-001 | `VenueListPage.test.ts`「[AWU-SEATMAP-LABEL-001] …」；`EventCreatePage.test.ts` 使用同一組 fixture |
| 建立場館 | `VenueListPage.test.ts`「建立場館：略過座位圖後重新查詢…」 |
| 重新整理頁面後場館列表仍保留 | `VenueListPage.test.ts`「重新整理頁面後場館列表仍保留…」 |
| 手動新增少量座位並建立座位圖 | `SeatMapCreateDialog.test.ts:67`；刷新明細見 `VenueListPage.test.ts`「[AWU-SEATMAP-ADD-001] …」 |
| 批次產生大量座位並建立座位圖 | `SeatMapCreateDialog.test.ts:52`；刷新明細見 `VenueListPage.test.ts`「[AWU-SEATMAP-ADD-001] …」 |
| 快速連續點選不同場館 | `VenueListPage.test.ts`「$name 時，較舊的明細回應較晚抵達不得覆蓋」 |
| 展開座位圖查看完整座位清單 | 1.1 新增 |

## 2. 最終檢查

- [x] 2.1 執行 `docker compose exec -T web npm run test` 與 `docker compose exec -T web npm run build`，全部通過；貼上摘要行。TDD：N/A（整體回歸驗證，不新增行為）。
  - 紀錄（1.3 完成後重跑）：
    ```text
    $ docker compose exec -T -e NO_COLOR=1 web npm run test
    Test Files  59 passed (59)
    Tests  1013 passed (1013)
    Duration  30.72s (transform 161.99s, setup 0ms, import 281.01s, tests 133.52s, environment 99.78s)
    exit=0
    $ docker compose exec -T -e NO_COLOR=1 web npm run build
    ✓ built in 1.97s
    exit=0
    ```
- [x] 2.2 hardener 最終檢查：對照 `.claude/skills/hardener/SKILL.md` 檢查本次變更，記錄適用項目與結論。TDD：N/A（檢查工作；若發現缺漏，補強時另走 RED／GREEN）。
  - 紀錄：本次只新增一個純計算的 `computed` 並改一處綁定，沒有新的 I/O、資源管理、外部輸入或日誌；清單針對 C# 非同步方法，各節不適用。相關的失敗與過期回應處理沿用既有 `venueDetailError` 與 `venueDetailRequestSequence`，未修改。空白訊息以 Vue 文字輸出，不經 `v-html`。沒有發現缺漏，未改程式碼。
- [x] 2.3 真實瀏覽器驗證（claude-in-chrome）：在「場館管理」分別確認沒有座位圖的場館顯示該訊息、明細請求失敗時只顯示錯誤（在頁面攔截 `/venues/{id}` 明細請求使其失敗，不停掉 `api`，避免列表查詢一起失敗）、恢復後重新整理顯示正確內容；以頁面文字核對並記錄。TDD：N/A（行為已由 1.2 的自動化測試涵蓋）。
  - 紀錄：在 `https://localhost:5173/admin/venues` 選「測試場館乙」。開發 DB 沒有「沒有座位圖」的場館，為避免留下測試資料，改在頁面攔截明細回應：清空 `seatMaps`、延後回應或回 500；最後一次使用未修改的真實回應。因此「沒有座位圖」是模擬回應，不是真實資料。以下為 `.seat-map-summary` 的頁面文字（空白已合併，場館 Id 後段省略）：

    | 情境 | 頁面文字 |
    |---|---|
    | 沒有座位圖 | 座位圖（測試場館乙） 場館 Id：… 座位圖 座位圖 Id 座位數 這個場館還沒有任何座位圖 |
    | 重新整理，尚未回應 | 座位圖（測試場館乙） 場館 Id：… 座位圖 座位圖 Id 座位數 |
    | 重新整理失敗 | 座位圖（測試場館乙） 場館 Id：… API 請求失敗（狀態碼 500） 座位圖 座位圖 Id 座位數 |
    | 恢復，沒有座位圖 | 座位圖（測試場館乙） 場館 Id：… 座位圖 座位圖 Id 座位數 這個場館還沒有任何座位圖 |
    | 再次失敗後恢復，真實回應 | 座位圖（測試場館乙） 場館 Id：… 座位圖 座位圖 Id 座位數 座位圖 1（100 個座位） 5c748368-cdef-4980-a665-da7a2c042c20 100 |

## Workflow follow-up

- strict-reviewer 與對抗式審查都通過、使用者同意後才歸檔。
- 歸檔後詢問使用者是否將 `docs/todo/2026-12-22-venue-seat-map-empty-text-todo.md` 移到 `docs/archive/`。
