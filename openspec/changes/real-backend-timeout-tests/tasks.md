證據貼原文。執行腳本的 task 依序：寫測試取得 RED、最小實作、GREEN。瀏覽器測試驗證既有行為，沒有自然的 RED（design 決策 10），改以 `bash scripts/verify-test-evidence.sh mutate` 一次改壞一處產品程式，確認測試因該行為而失敗，再還原。還原驗證（`restore`）全部 N/A：本 change 不改產品程式。

腳本自我測試命令：`bash scripts/tests/run-real-backend-tests.test.sh`，GREEN 為全部 PASS、結束碼 0；有失敗時最後單獨輸出一行 `  N failed`，`verify-test-evidence.sh mutate` 才能判定。瀏覽器測試命令：`bash scripts/run-real-backend-tests.sh <組別>`，GREEN 為全部通過、沒有略過、結束碼 0。

## 1. 執行腳本

- [x] 1.1 組別檢查與前置檢查（RBT-RUN-002、RBT-RUN-003 的缺少瀏覽器）
  - 測試：以假的 `docker`、`npm` 記錄呼叫。不存在的組別結束碼非 0、列出四個組別，且沒有呼叫 docker；Docker 無法使用、缺 `web/node_modules`、缺 Chromium 各自結束碼非 0 並指出原因，且沒有建立環境與鎖。
  - 先建立只印出用法並回 0 的腳本骨架。預期 RED：錯誤組別回 0。
  - 實作：design 決策 1 步驟 1。
  - 紀錄（RED／GREEN／重構）：

    RED（正式碼修改前，腳本為只印用法並回 0 的骨架）：`bash scripts/tests/run-real-backend-tests.test.sh`，結束碼 1。失敗原因是目標行為不符：錯誤組別與前置條件缺少時仍回 0。下方省略失敗時附印的腳本輸出（以 4 個空格開頭的行）。

    ```text
    FAIL: docker_unavailable：以非 0 結束（結束碼 0）
    PASS: docker_unavailable：沒有呼叫 container create
    PASS: docker_unavailable：沒有呼叫 compose
    FAIL: docker_unavailable：輸出含「無法使用 Docker」（結束碼 0）
    FAIL: empty_group：以非 0 結束（結束碼 0）
    PASS: empty_group：輸出含「timeout」
    PASS: empty_group：輸出含「gateway」
    PASS: empty_group：輸出含「reload」
    PASS: empty_group：輸出含「poster」
    PASS: empty_group：沒有呼叫 ^docker
    FAIL: missing_chromium：以非 0 結束（結束碼 0）
    PASS: missing_chromium：沒有呼叫 container create
    PASS: missing_chromium：沒有呼叫 compose
    FAIL: missing_chromium：輸出含「無法啟動 Chromium」（結束碼 0）
    FAIL: missing_chromium：輸出含「npx playwright install chromium」（結束碼 0）
    FAIL: missing_node_modules：以非 0 結束（結束碼 0）
    PASS: missing_node_modules：沒有呼叫 container create
    PASS: missing_node_modules：沒有呼叫 compose
    FAIL: missing_node_modules：輸出含「缺少 web/node_modules」（結束碼 0）
    FAIL: missing_node_modules：輸出含「npm --prefix web ci」（結束碼 0）
    FAIL: two_groups：以非 0 結束（結束碼 0）
    PASS: two_groups：輸出含「timeout」
    PASS: two_groups：輸出含「gateway」
    PASS: two_groups：輸出含「reload」
    PASS: two_groups：輸出含「poster」
    PASS: two_groups：沒有呼叫 ^docker
    FAIL: unknown_group：以非 0 結束（結束碼 0）
    PASS: unknown_group：輸出含「timeout」
    PASS: unknown_group：輸出含「gateway」
    PASS: unknown_group：輸出含「reload」
    PASS: unknown_group：輸出含「poster」
    PASS: unknown_group：沒有呼叫 ^docker
    PASS 21 項
      11 failed
    ```

    GREEN：同一指令，結束碼 0。

    ```text
    PASS: docker_unavailable：以非 0 結束
    PASS: docker_unavailable：沒有呼叫 container create
    PASS: docker_unavailable：沒有呼叫 compose
    PASS: docker_unavailable：輸出含「無法使用 Docker」
    PASS: empty_group：以非 0 結束
    PASS: empty_group：輸出含「timeout」
    PASS: empty_group：輸出含「gateway」
    PASS: empty_group：輸出含「reload」
    PASS: empty_group：輸出含「poster」
    PASS: empty_group：沒有呼叫 ^docker
    PASS: missing_chromium：以非 0 結束
    PASS: missing_chromium：沒有呼叫 container create
    PASS: missing_chromium：沒有呼叫 compose
    PASS: missing_chromium：輸出含「無法啟動 Chromium」
    PASS: missing_chromium：輸出含「npx playwright install chromium」
    PASS: missing_node_modules：以非 0 結束
    PASS: missing_node_modules：沒有呼叫 container create
    PASS: missing_node_modules：沒有呼叫 compose
    PASS: missing_node_modules：輸出含「缺少 web/node_modules」
    PASS: missing_node_modules：輸出含「npm --prefix web ci」
    PASS: two_groups：以非 0 結束
    PASS: two_groups：輸出含「timeout」
    PASS: two_groups：輸出含「gateway」
    PASS: two_groups：輸出含「reload」
    PASS: two_groups：輸出含「poster」
    PASS: two_groups：沒有呼叫 ^docker
    PASS: unknown_group：以非 0 結束
    PASS: unknown_group：輸出含「timeout」
    PASS: unknown_group：輸出含「gateway」
    PASS: unknown_group：輸出含「reload」
    PASS: unknown_group：輸出含「poster」
    PASS: unknown_group：沒有呼叫 ^docker
    PASS 32 項
    ```

    另以主目錄的 `web/node_modules` 實際執行一次 Chromium 檢查指令（唯讀），輸出 `chromium check exit=0`。

    Mutation（骨架本來就通過的斷言，各改壞一處；指令皆為 `bash scripts/verify-test-evidence.sh mutate --file scripts/run-real-backend-tests.sh --from <原> --to <改> -- bash scripts/tests/run-real-backend-tests.test.sh`）：

    ```text
    mutation: test_group="" -> docker info; test_group=""
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: empty_group：沒有呼叫 ^docker（結束碼 1）
    FAIL: two_groups：沒有呼叫 ^docker（結束碼 1）
    FAIL: unknown_group：沒有呼叫 ^docker（結束碼 1）
    PASS 29 項
      3 failed
    結果：測試如預期失敗
    mutation: fail "無法啟動 Chromium -> docker container create x; fail "無法啟動 Chromium
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: missing_chromium：沒有呼叫 container create（結束碼 1）
    PASS 31 項
      1 failed
    結果：測試如預期失敗
    mutation: fail "無法啟動 Chromium -> docker compose up; fail "無法啟動 Chromium
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: missing_chromium：沒有呼叫 compose（結束碼 1）
    PASS 31 項
      1 failed
    結果：測試如預期失敗
    mutation: |reload|poster]（ -> |reload]（
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: empty_group：輸出含「poster」（結束碼 1）
    FAIL: two_groups：輸出含「poster」（結束碼 1）
    FAIL: unknown_group：輸出含「poster」（結束碼 1）
    PASS 29 項
      3 failed
    結果：測試如預期失敗
    ```

    第一次執行 m11b、m11c 時結束碼 2（無法判定）：假的 `node` 錯誤訊息含 `browserType.launch:`，證據腳本視為瀏覽器沒有啟動。改掉該字串後重跑，即上方結果。

    重構：N/A。
- [x] 1.2 已有同名環境或另一次執行時拒絕（RBT-ENV-004）
  - 先建立最小流程骨架：`build`、migration、`up`、執行 Playwright、正常結束時 `down -v`，任一步失敗就以非 0 結束；沒有鎖、殘留檢查、就緒檢查與中斷處理。骨架只供取得 RED，不算完成。
  - 測試：分別只剩容器、網路、資料卷時都以非 0 結束碼拒絕並顯示清除方式，且從未呼叫 `down`、`unpause`、`up`、`build`；查詢指令失敗時也以非 0 結束碼拒絕。這些情況只移除自己建立的鎖。
  - 測試：假的 `docker` 讓第一次執行停在 `build`，此時沒有任何專案資源；啟動第二次，斷言第二次以非 0 結束碼拒絕並顯示清除方式，沒有呼叫 `build`、`up`、`unpause`、`down`，也沒有移除鎖。放行後第一次正常完成，鎖在 `down` 之後才移除。鎖因其他原因建立失敗時同樣拒絕，並顯示該原因。
  - 測試：清除方式包含提醒、三個指令與產物目錄路徑，compose 檔為絕對路徑，移除鎖的指令帶 `-v`。
  - 預期 RED（對骨架）：有殘留資源時仍繼續執行；第二次執行沒有被拒絕，並呼叫 `build` 與 `down`；沒有顯示清除方式。
  - 實作：design 決策 1 步驟 2～3，以及鎖的取得與移除（正常結束時在 `down` 之後以 `docker container rm -v` 移除）；拒絕時不執行環境清除。失敗、中斷與清除失敗的處理留給 1.3，不在此提前實作。
  - 紀錄（RED／GREEN／重構）：

    RED（對最小流程骨架：前置檢查後直接 build、migration、up、test、down -v，沒有鎖與殘留檢查；正式實作前）：`bash scripts/tests/run-real-backend-tests.test.sh`，結束碼 1。失敗原因是目標行為不符：有殘留資源仍繼續執行、第二次執行沒有被拒絕、沒有清除方式。下方省略失敗時附印的腳本輸出與呼叫紀錄（以 4 個空格開頭的行）。

    ```text
    FAIL: container_query_fails：以非 0 結束（結束碼 0）
    FAIL: container_query_fails：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: container_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/container_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: container_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/container_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: container_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: container_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/container_query_fails/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: container_query_fails：沒有呼叫 compose .* down（結束碼 0）
    PASS: container_query_fails：沒有呼叫 compose .* unpause
    FAIL: container_query_fails：沒有呼叫 compose .* up（結束碼 0）
    FAIL: container_query_fails：沒有呼叫 compose .* build（結束碼 0）
    PASS: container_query_fails：移除自己建立的鎖
    PASS: container_query_fails：沒有刪除產物目錄
    PASS: docker_unavailable：以非 0 結束
    PASS: docker_unavailable：沒有呼叫 container create
    PASS: docker_unavailable：沒有呼叫 compose
    PASS: docker_unavailable：輸出含「無法使用 Docker」
    PASS: empty_group：以非 0 結束
    PASS: empty_group：輸出含「timeout」
    PASS: empty_group：輸出含「gateway」
    PASS: empty_group：輸出含「reload」
    PASS: empty_group：輸出含「poster」
    PASS: empty_group：沒有呼叫 ^docker
    FAIL: lock_cannot_be_created：以非 0 結束（結束碼 0）
    FAIL: lock_cannot_be_created：輸出含「No such image: redis:7-alpine」（結束碼 0）
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* down（結束碼 0）
    PASS: lock_cannot_be_created：沒有呼叫 compose .* unpause
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* up（結束碼 0）
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* build（結束碼 0）
    PASS: lock_cannot_be_created：沒有呼叫 container rm
    FAIL: lock_cannot_be_created：有呼叫 ^docker container create --pull never --name projectc-real-backend-lock redis:7-alpine$（結束碼 0）
    PASS: lock_cannot_be_created：沒有刪除產物目錄
    PASS: missing_chromium：以非 0 結束
    PASS: missing_chromium：沒有呼叫 container create
    PASS: missing_chromium：沒有呼叫 compose
    PASS: missing_chromium：輸出含「無法啟動 Chromium」
    PASS: missing_chromium：輸出含「npx playwright install chromium」
    PASS: missing_node_modules：以非 0 結束
    PASS: missing_node_modules：沒有呼叫 container create
    PASS: missing_node_modules：沒有呼叫 compose
    PASS: missing_node_modules：輸出含「缺少 web/node_modules」
    PASS: missing_node_modules：輸出含「npm --prefix web ci」
    FAIL: network_query_fails：以非 0 結束（結束碼 0）
    FAIL: network_query_fails：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: network_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/network_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: network_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/network_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: network_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: network_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/network_query_fails/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: network_query_fails：沒有呼叫 compose .* down（結束碼 0）
    PASS: network_query_fails：沒有呼叫 compose .* unpause
    FAIL: network_query_fails：沒有呼叫 compose .* up（結束碼 0）
    FAIL: network_query_fails：沒有呼叫 compose .* build（結束碼 0）
    PASS: network_query_fails：移除自己建立的鎖
    PASS: network_query_fails：沒有刪除產物目錄
    FAIL: residue_containers：以非 0 結束（結束碼 0）
    FAIL: residue_containers：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: residue_containers：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_containers/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: residue_containers：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_containers/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: residue_containers：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: residue_containers：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_containers/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: residue_containers：沒有呼叫 compose .* down（結束碼 0）
    PASS: residue_containers：沒有呼叫 compose .* unpause
    FAIL: residue_containers：沒有呼叫 compose .* up（結束碼 0）
    FAIL: residue_containers：沒有呼叫 compose .* build（結束碼 0）
    PASS: residue_containers：移除自己建立的鎖
    PASS: residue_containers：沒有刪除產物目錄
    FAIL: residue_containers：有呼叫 ^docker container ls -a .*label=com.docker.compose.project=projectc-real-backend（結束碼 0）
    FAIL: residue_networks：以非 0 結束（結束碼 0）
    FAIL: residue_networks：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: residue_networks：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_networks/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: residue_networks：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_networks/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: residue_networks：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: residue_networks：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_networks/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: residue_networks：沒有呼叫 compose .* down（結束碼 0）
    PASS: residue_networks：沒有呼叫 compose .* unpause
    FAIL: residue_networks：沒有呼叫 compose .* up（結束碼 0）
    FAIL: residue_networks：沒有呼叫 compose .* build（結束碼 0）
    PASS: residue_networks：移除自己建立的鎖
    PASS: residue_networks：沒有刪除產物目錄
    FAIL: residue_networks：有呼叫 ^docker network ls .*label=com.docker.compose.project=projectc-real-backend（結束碼 0）
    FAIL: residue_volumes：以非 0 結束（結束碼 0）
    FAIL: residue_volumes：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: residue_volumes：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_volumes/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: residue_volumes：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_volumes/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: residue_volumes：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: residue_volumes：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/residue_volumes/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: residue_volumes：沒有呼叫 compose .* down（結束碼 0）
    PASS: residue_volumes：沒有呼叫 compose .* unpause
    FAIL: residue_volumes：沒有呼叫 compose .* up（結束碼 0）
    FAIL: residue_volumes：沒有呼叫 compose .* build（結束碼 0）
    PASS: residue_volumes：移除自己建立的鎖
    PASS: residue_volumes：沒有刪除產物目錄
    FAIL: residue_volumes：有呼叫 ^docker volume ls .*label=com.docker.compose.project=projectc-real-backend（結束碼 0）
    PASS: second_run_while_building：第一次執行停在 build
    FAIL: second_run_while_building：以非 0 結束（結束碼 0）
    FAIL: second_run_while_building：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: second_run_while_building：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/second_run_while_building/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: second_run_while_building：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/second_run_while_building/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: second_run_while_building：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: second_run_while_building：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/second_run_while_building/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: second_run_while_building：沒有呼叫 compose .* down（結束碼 0）
    PASS: second_run_while_building：沒有呼叫 compose .* unpause
    FAIL: second_run_while_building：沒有呼叫 compose .* up（結束碼 0）
    FAIL: second_run_while_building：沒有呼叫 compose .* build（結束碼 0）
    PASS: second_run_while_building：沒有呼叫 container rm
    FAIL: second_run_while_building：第一次執行的鎖仍在（結束碼 0）
    PASS: second_run_while_building：以 0 結束
    FAIL: second_run_while_building：呼叫順序 compose .* down -v 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    PASS: two_groups：以非 0 結束
    PASS: two_groups：輸出含「timeout」
    PASS: two_groups：輸出含「gateway」
    PASS: two_groups：輸出含「reload」
    PASS: two_groups：輸出含「poster」
    PASS: two_groups：沒有呼叫 ^docker
    PASS: unknown_group：以非 0 結束
    PASS: unknown_group：輸出含「timeout」
    PASS: unknown_group：輸出含「gateway」
    PASS: unknown_group：輸出含「reload」
    PASS: unknown_group：輸出含「poster」
    PASS: unknown_group：沒有呼叫 ^docker
    FAIL: volume_query_fails：以非 0 結束（結束碼 0）
    FAIL: volume_query_fails：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: volume_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/volume_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: volume_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/volume_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: volume_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: volume_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.5GY0Oq3cN9/volume_query_fails/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: volume_query_fails：沒有呼叫 compose .* down（結束碼 0）
    PASS: volume_query_fails：沒有呼叫 compose .* unpause
    FAIL: volume_query_fails：沒有呼叫 compose .* up（結束碼 0）
    FAIL: volume_query_fails：沒有呼叫 compose .* build（結束碼 0）
    PASS: volume_query_fails：移除自己建立的鎖
    PASS: volume_query_fails：沒有刪除產物目錄
    PASS 57 項
      74 failed
    ```

    GREEN：同一指令，結束碼 0。

    ```text
    PASS: container_query_fails：以非 0 結束
    PASS: container_query_fails：輸出含「先確認沒有另一次執行正在進行」
    PASS: container_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/container_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: container_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/container_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: container_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: container_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/container_query_fails/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: container_query_fails：沒有呼叫 compose .* down
    PASS: container_query_fails：沒有呼叫 compose .* unpause
    PASS: container_query_fails：沒有呼叫 compose .* up
    PASS: container_query_fails：沒有呼叫 compose .* build
    PASS: container_query_fails：移除自己建立的鎖
    PASS: container_query_fails：沒有刪除產物目錄
    PASS: docker_unavailable：以非 0 結束
    PASS: docker_unavailable：沒有呼叫 container create
    PASS: docker_unavailable：沒有呼叫 compose
    PASS: docker_unavailable：輸出含「無法使用 Docker」
    PASS: empty_group：以非 0 結束
    PASS: empty_group：輸出含「timeout」
    PASS: empty_group：輸出含「gateway」
    PASS: empty_group：輸出含「reload」
    PASS: empty_group：輸出含「poster」
    PASS: empty_group：沒有呼叫 ^docker
    PASS: lock_cannot_be_created：以非 0 結束
    PASS: lock_cannot_be_created：輸出含「No such image: redis:7-alpine」
    PASS: lock_cannot_be_created：沒有呼叫 compose .* down
    PASS: lock_cannot_be_created：沒有呼叫 compose .* unpause
    PASS: lock_cannot_be_created：沒有呼叫 compose .* up
    PASS: lock_cannot_be_created：沒有呼叫 compose .* build
    PASS: lock_cannot_be_created：沒有呼叫 container rm
    PASS: lock_cannot_be_created：有呼叫 ^docker container create --pull never --name projectc-real-backend-lock redis:7-alpine$
    PASS: lock_cannot_be_created：沒有刪除產物目錄
    PASS: missing_chromium：以非 0 結束
    PASS: missing_chromium：沒有呼叫 container create
    PASS: missing_chromium：沒有呼叫 compose
    PASS: missing_chromium：輸出含「無法啟動 Chromium」
    PASS: missing_chromium：輸出含「npx playwright install chromium」
    PASS: missing_node_modules：以非 0 結束
    PASS: missing_node_modules：沒有呼叫 container create
    PASS: missing_node_modules：沒有呼叫 compose
    PASS: missing_node_modules：輸出含「缺少 web/node_modules」
    PASS: missing_node_modules：輸出含「npm --prefix web ci」
    PASS: network_query_fails：以非 0 結束
    PASS: network_query_fails：輸出含「先確認沒有另一次執行正在進行」
    PASS: network_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/network_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: network_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/network_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: network_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: network_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/network_query_fails/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: network_query_fails：沒有呼叫 compose .* down
    PASS: network_query_fails：沒有呼叫 compose .* unpause
    PASS: network_query_fails：沒有呼叫 compose .* up
    PASS: network_query_fails：沒有呼叫 compose .* build
    PASS: network_query_fails：移除自己建立的鎖
    PASS: network_query_fails：沒有刪除產物目錄
    PASS: residue_containers：以非 0 結束
    PASS: residue_containers：輸出含「先確認沒有另一次執行正在進行」
    PASS: residue_containers：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_containers/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: residue_containers：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_containers/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: residue_containers：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: residue_containers：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_containers/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: residue_containers：沒有呼叫 compose .* down
    PASS: residue_containers：沒有呼叫 compose .* unpause
    PASS: residue_containers：沒有呼叫 compose .* up
    PASS: residue_containers：沒有呼叫 compose .* build
    PASS: residue_containers：移除自己建立的鎖
    PASS: residue_containers：沒有刪除產物目錄
    PASS: residue_containers：有呼叫 ^docker container ls -a .*label=com.docker.compose.project=projectc-real-backend
    PASS: residue_networks：以非 0 結束
    PASS: residue_networks：輸出含「先確認沒有另一次執行正在進行」
    PASS: residue_networks：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_networks/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: residue_networks：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_networks/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: residue_networks：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: residue_networks：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_networks/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: residue_networks：沒有呼叫 compose .* down
    PASS: residue_networks：沒有呼叫 compose .* unpause
    PASS: residue_networks：沒有呼叫 compose .* up
    PASS: residue_networks：沒有呼叫 compose .* build
    PASS: residue_networks：移除自己建立的鎖
    PASS: residue_networks：沒有刪除產物目錄
    PASS: residue_networks：有呼叫 ^docker network ls .*label=com.docker.compose.project=projectc-real-backend
    PASS: residue_volumes：以非 0 結束
    PASS: residue_volumes：輸出含「先確認沒有另一次執行正在進行」
    PASS: residue_volumes：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_volumes/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: residue_volumes：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_volumes/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: residue_volumes：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: residue_volumes：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/residue_volumes/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: residue_volumes：沒有呼叫 compose .* down
    PASS: residue_volumes：沒有呼叫 compose .* unpause
    PASS: residue_volumes：沒有呼叫 compose .* up
    PASS: residue_volumes：沒有呼叫 compose .* build
    PASS: residue_volumes：移除自己建立的鎖
    PASS: residue_volumes：沒有刪除產物目錄
    PASS: residue_volumes：有呼叫 ^docker volume ls .*label=com.docker.compose.project=projectc-real-backend
    PASS: second_run_while_building：第一次執行停在 build
    PASS: second_run_while_building：以非 0 結束
    PASS: second_run_while_building：輸出含「先確認沒有另一次執行正在進行」
    PASS: second_run_while_building：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/second_run_while_building/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: second_run_while_building：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/second_run_while_building/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: second_run_while_building：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: second_run_while_building：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/second_run_while_building/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: second_run_while_building：沒有呼叫 compose .* down
    PASS: second_run_while_building：沒有呼叫 compose .* unpause
    PASS: second_run_while_building：沒有呼叫 compose .* up
    PASS: second_run_while_building：沒有呼叫 compose .* build
    PASS: second_run_while_building：沒有呼叫 container rm
    PASS: second_run_while_building：第一次執行的鎖仍在
    PASS: second_run_while_building：以 0 結束
    PASS: second_run_while_building：呼叫順序 compose .* down -v 在 ^docker container rm -v lock-id-123$ 之前
    PASS: two_groups：以非 0 結束
    PASS: two_groups：輸出含「timeout」
    PASS: two_groups：輸出含「gateway」
    PASS: two_groups：輸出含「reload」
    PASS: two_groups：輸出含「poster」
    PASS: two_groups：沒有呼叫 ^docker
    PASS: unknown_group：以非 0 結束
    PASS: unknown_group：輸出含「timeout」
    PASS: unknown_group：輸出含「gateway」
    PASS: unknown_group：輸出含「reload」
    PASS: unknown_group：輸出含「poster」
    PASS: unknown_group：沒有呼叫 ^docker
    PASS: volume_query_fails：以非 0 結束
    PASS: volume_query_fails：輸出含「先確認沒有另一次執行正在進行」
    PASS: volume_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/volume_query_fails/project/deploy/docker-compose.real-backend.yml' unpause api」
    PASS: volume_query_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/volume_query_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」
    PASS: volume_query_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」
    PASS: volume_query_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.LL9ujstU1F/volume_query_fails/project/web/node_modules/.tmp/real-backend-test-results」
    PASS: volume_query_fails：沒有呼叫 compose .* down
    PASS: volume_query_fails：沒有呼叫 compose .* unpause
    PASS: volume_query_fails：沒有呼叫 compose .* up
    PASS: volume_query_fails：沒有呼叫 compose .* build
    PASS: volume_query_fails：移除自己建立的鎖
    PASS: volume_query_fails：沒有刪除產物目錄
    PASS 131 項
    ```

    Mutation（對骨架本來就通過的否定斷言：拒絕時不 `unpause`、移除自己的鎖、不刪產物目錄、不移除別人的鎖）。指令皆為 `bash scripts/verify-test-evidence.sh mutate --file scripts/run-real-backend-tests.sh --from <原> --to <改> -- bash scripts/tests/run-real-backend-tests.test.sh`，下方省略 `PASS:` 行與附印輸出。

    ```text
    mutation: release_lock || echo "錯誤：無法移除執行鎖。" >&2 -> :
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: container_query_fails：移除自己建立的鎖（結束碼 1）
    FAIL: network_query_fails：移除自己建立的鎖（結束碼 1）
    FAIL: residue_containers：移除自己建立的鎖（結束碼 1）
    FAIL: residue_networks：移除自己建立的鎖（結束碼 1）
    FAIL: residue_volumes：移除自己建立的鎖（結束碼 1）
    FAIL: volume_query_fails：移除自己建立的鎖（結束碼 1）
    PASS 125 項
      6 failed
    結果：測試如預期失敗

    mutation: echo "錯誤：$1" >&2
      release_lock -> echo "錯誤：$1" >&2; compose unpause api
      release_lock
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: container_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: network_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_containers：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_networks：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_volumes：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: volume_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    PASS 125 項
      6 failed
    結果：測試如預期失敗

    mutation: echo "錯誤：$1" >&2
      release_lock -> echo "錯誤：$1" >&2; rm -rf "$ARTIFACTS_DIR"
      release_lock
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: container_query_fails：沒有刪除產物目錄（結束碼 1）
    FAIL: network_query_fails：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_containers：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_networks：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_volumes：沒有刪除產物目錄（結束碼 1）
    FAIL: volume_query_fails：沒有刪除產物目錄（結束碼 1）
    PASS 125 項
      6 failed
    結果：測試如預期失敗

    mutation: *) fail "無法建立執行鎖 -> *) docker container rm -v x; fail "無法建立執行鎖
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: lock_cannot_be_created：沒有呼叫 container rm（結束碼 1）
    PASS 130 項
      1 failed
    結果：測試如預期失敗

    mutation: *) fail "無法建立執行鎖 -> *) compose unpause api; fail "無法建立執行鎖
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* unpause（結束碼 1）
    PASS 130 項
      1 failed
    結果：測試如預期失敗

    mutation: *) fail "無法建立執行鎖 -> *) rm -rf "$ARTIFACTS_DIR"; fail "無法建立執行鎖
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: lock_cannot_be_created：沒有刪除產物目錄（結束碼 1）
    PASS 130 項
      1 failed
    結果：測試如預期失敗

    mutation: echo "錯誤：另一次執行正在進行 -> docker container rm -v "$LOCK_NAME"; echo "錯誤：另一次執行正在進行
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: second_run_while_building：沒有呼叫 container rm（結束碼 1）
    PASS 130 項
      1 failed
    結果：測試如預期失敗

    mutation: echo "錯誤：另一次執行正在進行 -> compose unpause api; echo "錯誤：另一次執行正在進行
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: second_run_while_building：沒有呼叫 compose .* unpause（結束碼 1）
    PASS 130 項
      1 failed
    結果：測試如預期失敗

    ```

    重構：N/A。
- [x] 1.3 就緒檢查、失敗與中斷時的恢復與清除（RBT-CLEAN-001／002、RBT-ENV-003、RBT-RUN-001、RBT-RUN-003）
  - 測試：成功、建置失敗、migration 失敗、服務未就緒、測試失敗、收到 INT 與 TERM 時，都依序 `unpause`、`down -v`、刪除測試產物目錄、移除鎖；`unpause` 失敗仍執行 `down`；除成功外，每一種情況即使清除成功，結束碼都非 0，輸出並指出是哪一步失敗或已中斷；測試通過但 `down` 失敗時結束碼非 0、保留鎖並顯示清除方式；測試通過但產物目錄刪除失敗時結束碼非 0；機密缺少或為空時在建置前失敗；就緒檢查請求的是 `api` 的埠而不是 `web`，`api` 未就緒但 `web` 回 200 時仍判定未就緒，`web` 的 `/api/events` 回 HTML 時判定失敗；指定組別正確傳給 Playwright；所有 compose 呼叫都帶固定的專案名與檔案。等待就緒的上限可用環境變數縮短，供測試使用。
  - 預期 RED（對 1.2 完成後的腳本）：失敗或中斷後沒有呼叫 `unpause` 與 `down`，鎖仍在；`down` 失敗時沒有顯示清除方式；結束後產物目錄仍在；服務未就緒仍執行 Playwright；機密缺少或為空仍開始建置；沒有指出失敗的步驟。
  - 骨架已滿足的斷言（失敗時結束碼非 0、`down` 失敗時保留鎖、組別傳遞、compose 固定參數）沒有自然的 RED，不得記為 RED；GREEN 後以 `verify-test-evidence.sh mutate` 各改壞一次證明會失敗，其中一次必須是「清除成功後改回 0」。
  - 實作：design 決策 1 步驟 4 的其餘部分（EXIT／INT／TERM、`unpause`、產物目錄刪除、清除失敗）與步驟 5～6 的就緒檢查、機密檢查及失敗步驟輸出；機密隨機產生，只以環境變數傳入，不使用 `set -x` 與 `compose config`。
  - 紀錄（RED／GREEN／重構）：

    RED（對 1.2 完成後的腳本，1.3 正式實作前）：`bash scripts/tests/run-real-backend-tests.test.sh`，結束碼 1。失敗原因是目標行為不符：失敗或中斷後沒有呼叫 `unpause` 與 `down`、鎖與產物目錄仍在、清除失敗沒有顯示清除方式、服務未就緒仍執行測試、沒有機密、沒有指出失敗的步驟。下方只列失敗斷言與摘要。

    ```text
    FAIL: api_not_ready：以非 0 結束（結束碼 0）
    FAIL: api_not_ready：輸出含「失敗的步驟：等待就緒」（結束碼 0）
    FAIL: api_not_ready：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: api_not_ready：呼叫順序  unpause api$ 在  down -v  之前（結束碼 0）
    FAIL: api_not_ready：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 0）
    FAIL: api_not_ready：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    FAIL: api_not_ready：產物目錄已刪除（結束碼 0）
    FAIL: api_not_ready：輸出含「服務未就緒」（結束碼 0）
    FAIL: api_not_ready：沒有呼叫 ^npm（結束碼 0）
    FAIL: api_not_ready：有呼叫 ^curl http://127.0.0.1:18001/health/ready$（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：以非 0 結束（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/artifacts_cannot_be_deleted/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/artifacts_cannot_be_deleted/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/artifacts_cannot_be_deleted/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：保留鎖（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：輸出含「刪除測試產物目錄失敗」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：沒有呼叫 ^docker container rm（結束碼 0）
    FAIL: build_fails：輸出含「失敗的步驟：建置映像」（結束碼 1）
    FAIL: build_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: build_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: build_fails：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: build_fails：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: build_fails：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: build_fails：產物目錄已刪除（結束碼 1）
    FAIL: build_fails：鎖已移除（結束碼 1）
    FAIL: down_fails：輸出含「先確認沒有另一次執行正在進行」（結束碼 1）
    FAIL: down_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/down_fails/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 1）
    FAIL: down_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/down_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 1）
    FAIL: down_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 1）
    FAIL: down_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/down_fails/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 1）
    FAIL: down_fails：輸出含「清除測試環境失敗」（結束碼 1）
    FAIL: interrupted_before_ownership：鎖已移除（結束碼 130）
    FAIL: interrupted_by_int：輸出含「已中斷」（結束碼 1）
    FAIL: interrupted_by_int：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: interrupted_by_int：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: interrupted_by_int：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: interrupted_by_int：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: interrupted_by_int：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: interrupted_by_int：產物目錄已刪除（結束碼 1）
    FAIL: interrupted_by_int：鎖已移除（結束碼 1）
    FAIL: interrupted_by_int：輸出含「已中斷（步驟：執行測試）」（結束碼 1）
    FAIL: interrupted_by_term：輸出含「已中斷」（結束碼 143）
    FAIL: interrupted_by_term：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 143）
    FAIL: interrupted_by_term：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 143）
    FAIL: interrupted_by_term：呼叫順序  unpause api$ 在  down -v  之前（結束碼 143）
    FAIL: interrupted_by_term：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 143）
    FAIL: interrupted_by_term：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 143）
    FAIL: interrupted_by_term：產物目錄已刪除（結束碼 143）
    FAIL: interrupted_by_term：鎖已移除（結束碼 143）
    FAIL: interrupted_during_cleanup：有呼叫 ^completed down$（結束碼 143）
    FAIL: interrupted_during_cleanup：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 143）
    FAIL: interrupted_during_cleanup：呼叫順序  unpause api$ 在  down -v  之前（結束碼 143）
    FAIL: interrupted_during_cleanup：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 143）
    FAIL: interrupted_during_cleanup：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 143）
    FAIL: interrupted_during_cleanup：產物目錄已刪除（結束碼 143）
    FAIL: interrupted_during_cleanup：鎖已移除（結束碼 143）
    FAIL: interrupted_while_building：輸出含「已中斷」（結束碼 1）
    FAIL: interrupted_while_building：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: interrupted_while_building：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: interrupted_while_building：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: interrupted_while_building：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: interrupted_while_building：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: interrupted_while_building：產物目錄已刪除（結束碼 1）
    FAIL: interrupted_while_building：鎖已移除（結束碼 1）
    FAIL: lock_cannot_be_removed：輸出含「先確認沒有另一次執行正在進行」（結束碼 1）
    FAIL: lock_cannot_be_removed：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/lock_cannot_be_removed/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 1）
    FAIL: lock_cannot_be_removed：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/lock_cannot_be_removed/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 1）
    FAIL: lock_cannot_be_removed：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 1）
    FAIL: lock_cannot_be_removed：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.3ULevlpZa8/lock_cannot_be_removed/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 1）
    FAIL: lock_cannot_be_removed：輸出含「無法移除執行鎖」（結束碼 1）
    FAIL: migration_fails：輸出含「失敗的步驟：migration」（結束碼 1）
    FAIL: migration_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: migration_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: migration_fails：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: migration_fails：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: migration_fails：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: migration_fails：產物目錄已刪除（結束碼 1）
    FAIL: migration_fails：鎖已移除（結束碼 1）
    FAIL: secret_is_empty：以非 0 結束（結束碼 0）
    FAIL: secret_is_empty：輸出含「無法產生隨機機密」（結束碼 0）
    FAIL: secret_is_empty：沒有呼叫 compose .* build（結束碼 0）
    FAIL: secret_source_fails：以非 0 結束（結束碼 0）
    FAIL: secret_source_fails：輸出含「無法產生隨機機密」（結束碼 0）
    FAIL: secret_source_fails：沒有呼叫 compose .* build（結束碼 0）
    FAIL: secrets：有產生機密且輸出不含任何一個（結束碼 0）
    FAIL: secrets：管理員密碼符合產品的密碼強度規則（結束碼 0）
    FAIL: secrets：站台位址以環境變數傳給測試（結束碼 0）
    FAIL: secrets：有產生機密且輸出不含任何一個（結束碼 0）
    FAIL: secrets：兩次執行的機密不同（結束碼 0）
    FAIL: secrets_after_failure：有產生機密且輸出不含任何一個（結束碼 1）
    FAIL: start_fails：輸出含「失敗的步驟：啟動服務」（結束碼 1）
    FAIL: start_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: start_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: start_fails：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: start_fails：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: start_fails：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: start_fails：產物目錄已刪除（結束碼 1）
    FAIL: start_fails：鎖已移除（結束碼 1）
    FAIL: success_cleans_up：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: success_cleans_up：呼叫順序  unpause api$ 在  down -v  之前（結束碼 0）
    FAIL: success_cleans_up：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 0）
    FAIL: success_cleans_up：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    FAIL: success_cleans_up：產物目錄已刪除（結束碼 0）
    FAIL: tests_fail：輸出含「失敗的步驟：執行測試」（結束碼 1）
    FAIL: tests_fail：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: tests_fail：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: tests_fail：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: tests_fail：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: tests_fail：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: tests_fail：產物目錄已刪除（結束碼 1）
    FAIL: tests_fail：鎖已移除（結束碼 1）
    FAIL: unpause_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: unpause_fails：呼叫順序  unpause api$ 在  down -v  之前（結束碼 0）
    FAIL: unpause_fails：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 0）
    FAIL: unpause_fails：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    FAIL: unpause_fails：產物目錄已刪除（結束碼 0）
    FAIL: web_direct_returns_html：以非 0 結束（結束碼 0）
    FAIL: web_direct_returns_html：輸出含「失敗的步驟：等待就緒」（結束碼 0）
    FAIL: web_direct_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: web_direct_returns_html：呼叫順序  unpause api$ 在  down -v  之前（結束碼 0）
    FAIL: web_direct_returns_html：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 0）
    FAIL: web_direct_returns_html：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    FAIL: web_direct_returns_html：產物目錄已刪除（結束碼 0）
    FAIL: web_direct_returns_html：輸出含「服務未就緒」（結束碼 0）
    FAIL: web_direct_returns_html：沒有呼叫 ^npm（結束碼 0）
    FAIL: web_returns_html：以非 0 結束（結束碼 0）
    FAIL: web_returns_html：輸出含「失敗的步驟：等待就緒」（結束碼 0）
    FAIL: web_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: web_returns_html：呼叫順序  unpause api$ 在  down -v  之前（結束碼 0）
    FAIL: web_returns_html：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 0）
    FAIL: web_returns_html：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 0）
    FAIL: web_returns_html：產物目錄已刪除（結束碼 0）
    FAIL: web_returns_html：輸出含「服務未就緒」（結束碼 0）
    FAIL: web_returns_html：沒有呼叫 ^npm（結束碼 0）
    PASS 199 項
      136 failed
    ```

    GREEN：同一指令，結束碼 0。

    ```text
    PASS 335 項
    ```

    Mutation（骨架或前一版本來就通過的斷言；一次一個改動，最後以 `sha1sum -c` 確認腳本已還原）。指令皆為 `bash scripts/verify-test-evidence.sh mutate --file scripts/run-real-backend-tests.sh --from <原> --to <改> -- bash scripts/tests/run-real-backend-tests.test.sh`，下方省略 `PASS:` 行與附印輸出。`exit "$status" -> exit 0` 即「清除成功後改回 0」。

    ```text
    mutation:   exit "$status" ->   exit 0
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: api_not_ready：以非 0 結束（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：以非 0 結束（結束碼 0）
    FAIL: build_fails：以非 0 結束（結束碼 0）
    FAIL: container_query_fails：以非 0 結束（結束碼 0）
    FAIL: down_fails：以非 0 結束（結束碼 0）
    FAIL: interrupted_before_ownership：以非 0 結束（結束碼 0）
    FAIL: interrupted_by_int：以非 0 結束（結束碼 0）
    FAIL: interrupted_by_term：以非 0 結束（結束碼 0）
    FAIL: interrupted_while_building：以非 0 結束（結束碼 0）
    FAIL: lock_cannot_be_created：以非 0 結束（結束碼 0）
    FAIL: lock_cannot_be_removed：以非 0 結束（結束碼 0）
    FAIL: migration_fails：以非 0 結束（結束碼 0）
    FAIL: network_query_fails：以非 0 結束（結束碼 0）
    FAIL: residue_containers：以非 0 結束（結束碼 0）
    FAIL: residue_networks：以非 0 結束（結束碼 0）
    FAIL: residue_volumes：以非 0 結束（結束碼 0）
    FAIL: second_run_while_building：以非 0 結束（結束碼 0）
    FAIL: secret_is_empty：以非 0 結束（結束碼 0）
    FAIL: secret_source_fails：以非 0 結束（結束碼 0）
    FAIL: start_fails：以非 0 結束（結束碼 0）
    FAIL: tests_fail：以非 0 結束（結束碼 0）
    FAIL: volume_query_fails：以非 0 結束（結束碼 0）
    FAIL: web_direct_returns_html：以非 0 結束（結束碼 0）
    FAIL: web_returns_html：以非 0 結束（結束碼 0）
    PASS 311 項
      24 failed
    結果：測試如預期失敗

    mutation: [ "$is_removed" -eq 0 ] || return 1 -> :
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: artifacts_cannot_be_deleted：以非 0 結束（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/artifacts_cannot_be_deleted/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/artifacts_cannot_be_deleted/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/artifacts_cannot_be_deleted/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：保留鎖（結束碼 0）
    FAIL: artifacts_cannot_be_deleted：沒有呼叫 ^docker container rm（結束碼 0）
    FAIL: down_fails：以非 0 結束（結束碼 0）
    FAIL: down_fails：輸出含「先確認沒有另一次執行正在進行」（結束碼 0）
    FAIL: down_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/down_fails/project/deploy/docker-compose.real-backend.yml' unpause api」（結束碼 0）
    FAIL: down_fails：逐行顯示指令「docker compose -p projectc-real-backend -f 'C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/down_fails/project/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans」（結束碼 0）
    FAIL: down_fails：逐行顯示指令「docker container rm -v projectc-real-backend-lock」（結束碼 0）
    FAIL: down_fails：輸出含「C:/Users/2110062/AppData/Local/Temp/tmp.azWvuyV65N/down_fails/project/web/node_modules/.tmp/real-backend-test-results」（結束碼 0）
    FAIL: down_fails：保留鎖（結束碼 0）
    FAIL: down_fails：沒有呼叫 ^docker container rm（結束碼 0）
    PASS 319 項
      16 failed
    結果：測試如預期失敗

    mutation: ${test_group:+-- "--project=$test_group"} -> 
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: selected_group：有呼叫 ^npm --prefix web run test:real-backend -- --project=gateway$（結束碼 0）
    PASS 334 項
      1 failed
    結果：測試如預期失敗

    mutation: docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"; } -> docker compose -f "$COMPOSE_FILE" "$@"; }
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: api_not_ready：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: api_not_ready：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: api_not_ready：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: build_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: build_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: build_fails：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: interrupted_by_int：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 130）
    FAIL: interrupted_by_int：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 130）
    FAIL: interrupted_by_term：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 143）
    FAIL: interrupted_by_term：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 143）
    FAIL: interrupted_during_cleanup：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: interrupted_during_cleanup：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 0）
    FAIL: interrupted_while_building：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 130）
    FAIL: interrupted_while_building：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 130）
    FAIL: migration_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: migration_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: migration_fails：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: start_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: start_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: start_fails：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: success_cleans_up：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: success_cleans_up：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 0）
    FAIL: success_cleans_up：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 0）
    FAIL: tests_fail：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: tests_fail：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: tests_fail：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: unpause_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 0）
    FAIL: unpause_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 0）
    FAIL: web_direct_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: web_direct_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: web_direct_returns_html：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    FAIL: web_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml unpause api$（結束碼 1）
    FAIL: web_returns_html：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: web_returns_html：所有 compose 呼叫都帶固定的專案名與檔案（結束碼 1）
    PASS 301 項
      34 failed
    結果：測試如預期失敗

    mutation: [ "$status" -ne 0 ] || status=1 -> :
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: artifacts_cannot_be_deleted：以非 0 結束（結束碼 0）
    FAIL: down_fails：以非 0 結束（結束碼 0）
    FAIL: lock_cannot_be_removed：以非 0 結束（結束碼 0）
    PASS 332 項
      3 failed
    結果：測試如預期失敗

    mutation: compose --profile migrate build || exit 1 -> compose config; compose --profile migrate build || exit 1
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: api_not_ready：沒有呼叫 compose .* config（結束碼 1）
    FAIL: build_fails：沒有呼叫 compose .* config（結束碼 1）
    FAIL: migration_fails：沒有呼叫 compose .* config（結束碼 1）
    FAIL: start_fails：沒有呼叫 compose .* config（結束碼 1）
    FAIL: success_cleans_up：沒有呼叫 compose .* config（結束碼 0）
    FAIL: tests_fail：沒有呼叫 compose .* config（結束碼 1）
    FAIL: web_direct_returns_html：沒有呼叫 compose .* config（結束碼 1）
    FAIL: web_returns_html：沒有呼叫 compose .* config（結束碼 1）
    PASS 327 項
      8 failed
    結果：測試如預期失敗

    mutation:   [[ "$(probe "$api_url/health/ready")" == "200 "* ]] && ->   probe "$REAL_BACKEND_WEB_URL/health/ready" >/dev/null; [[ "$(probe "$api_url/health/ready")" == "200 "* ]] &&
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: api_not_ready：沒有呼叫 ^curl http://127.0.0.1:1800[23]/health（結束碼 1）
    PASS 334 項
      1 failed
    結果：測試如預期失敗

    mutation: docker info >/dev/null 2>&1 || fail -> docker info >/dev/null 2>&1 || rm -rf web/node_modules/.tmp/real-backend-test-results; docker info >/dev/null 2>&1 || fail
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: docker_unavailable：沒有刪除產物目錄（結束碼 1）
    PASS 334 項
      1 failed
    結果：測試如預期失敗

    mutation: fail "無法啟動 Chromium，請先安裝：cd web && npx playwright install chromium" -> { rm -rf "$ARTIFACTS_DIR"; fail "無法啟動 Chromium，請先安裝：cd web && npx playwright install chromium"; }
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: missing_chromium：沒有刪除產物目錄（結束碼 1）
    PASS 334 項
      1 failed
    結果：測試如預期失敗

    mutation: is_environment_owned=0 -> is_environment_owned=1
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: container_query_fails：沒有呼叫 compose .* down（結束碼 1）
    FAIL: container_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: container_query_fails：沒有刪除產物目錄（結束碼 1）
    FAIL: interrupted_before_ownership：沒有呼叫 compose .* down（結束碼 130）
    FAIL: interrupted_before_ownership：沒有呼叫 compose .* unpause（結束碼 130）
    FAIL: interrupted_before_ownership：沒有呼叫 compose .* down（結束碼 130）
    FAIL: interrupted_before_ownership：沒有刪除產物目錄（結束碼 130）
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* down（結束碼 1）
    FAIL: lock_cannot_be_created：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: lock_cannot_be_created：沒有呼叫 container rm（結束碼 1）
    FAIL: lock_cannot_be_created：沒有刪除產物目錄（結束碼 1）
    FAIL: network_query_fails：沒有呼叫 compose .* down（結束碼 1）
    FAIL: network_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: network_query_fails：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_containers：沒有呼叫 compose .* down（結束碼 1）
    FAIL: residue_containers：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_containers：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_networks：沒有呼叫 compose .* down（結束碼 1）
    FAIL: residue_networks：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_networks：沒有刪除產物目錄（結束碼 1）
    FAIL: residue_volumes：沒有呼叫 compose .* down（結束碼 1）
    FAIL: residue_volumes：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: residue_volumes：沒有刪除產物目錄（結束碼 1）
    FAIL: second_run_while_building：沒有呼叫 compose .* down（結束碼 1）
    FAIL: second_run_while_building：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: second_run_while_building：沒有呼叫 container rm（結束碼 1）
    FAIL: volume_query_fails：沒有呼叫 compose .* down（結束碼 1）
    FAIL: volume_query_fails：沒有呼叫 compose .* unpause（結束碼 1）
    FAIL: volume_query_fails：沒有刪除產物目錄（結束碼 1）
    PASS 306 項
      29 failed
    結果：測試如預期失敗

    mutation:   trap '' INT TERM ->   :
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: interrupted_during_cleanup：有呼叫 ^completed down$（結束碼 130）
    FAIL: interrupted_during_cleanup：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 130）
    FAIL: interrupted_during_cleanup：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 130）
    FAIL: interrupted_during_cleanup：產物目錄已刪除（結束碼 130）
    FAIL: interrupted_during_cleanup：鎖已移除（結束碼 130）
    PASS 330 項
      5 failed
    結果：測試如預期失敗

    mutation: REAL_BACKEND_POSTGRES_USER="real_backend" -> REAL_BACKEND_POSTGRES_USER="real_backend"; echo "$REAL_BACKEND_ADMIN_PASSWORD"
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: secrets：有產生機密且輸出不含任何一個（結束碼 0）
    FAIL: secrets：有產生機密且輸出不含任何一個（結束碼 0）
    FAIL: secrets_after_failure：有產生機密且輸出不含任何一個（結束碼 1）
    PASS 332 項
      3 failed
    結果：測試如預期失敗

    mutation: compose unpause api >/dev/null 2>&1 -> compose unpause api >/dev/null 2>&1 || exit 1
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: unpause_fails：以 0 結束（結束碼 1）
    FAIL: unpause_fails：有呼叫 ^docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate down -v --remove-orphans$（結束碼 1）
    FAIL: unpause_fails：呼叫順序  unpause api$ 在  down -v  之前（結束碼 1）
    FAIL: unpause_fails：呼叫順序  down -v  在 ^rm .*real-backend-test-results 之前（結束碼 1）
    FAIL: unpause_fails：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
    FAIL: unpause_fails：產物目錄已刪除（結束碼 1）
    FAIL: unpause_fails：鎖已移除（結束碼 1）
    PASS 328 項
      7 failed
    結果：測試如預期失敗

    mutation: compose up -d api web web-direct || exit 1 -> compose up -d api web web-direct || true
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: start_fails：以非 0 結束（結束碼 0）
    FAIL: start_fails：輸出含「失敗的步驟：啟動服務」（結束碼 0）
    FAIL: start_fails：沒有呼叫 ^npm（結束碼 0）
    PASS 332 項
      3 failed
    結果：測試如預期失敗
    ```

    ```text
    scripts/run-real-backend-tests.sh: OK
    ```

    重構：自我測試的斷言改用 bash 內建指令比對（原本每個斷言啟動 `grep`），只改測試、不改斷言內容，用以縮短執行時間；上列 GREEN 與 mutation 都是重構後的測試結果，RED 是重構前取得。
- [x] 1.4 把腳本自我測試加入 CI 的 docs job
  - TDD：N/A（CI 設定）。驗證：在 Linux 容器內執行同一指令通過；確認 job 沒有加入四組瀏覽器測試。
  - 紀錄：

    TDD：N/A（CI 設定）。在 `.github/workflows/ci.yml` 的 docs job 加上 `- run: bash scripts/tests/run-real-backend-tests.test.sh`。

    Linux 容器驗證（本機既有映像，不下載、無網路、worktree 唯讀掛載）：`MSYS_NO_PATHCONV=1 docker run --rm --pull never --network none -v "C:/AIArea/ProjectC/.claude/worktrees/real-backend-timeout-tests:/work:ro" -w /work --entrypoint bash projectc-api:latest scripts/tests/run-real-backend-tests.test.sh`，結束碼 0。

    ```text
    PASS 335 項
    ```

    最終版本重跑（2026-12-30，同一指令，映像改用本機既有的 `mcr.microsoft.com/dotnet/sdk:10.0.405`）：

    ```text
    PASS 352 項
    exit=0
    ```

    `real-backend-playwright-config.test.sh`（CI 的瀏覽器測試 job）只在 Windows 的 Git Bash 執行過：本機沒有同時含 bash 與 Node 的 Linux 映像，Linux 上的結果須以 push 後的 CI 為準。

    確認 job 沒有加入四組瀏覽器測試：`grep -nE 'run-real-backend|test:real-backend' .github/workflows/ci.yml` 只有自我測試一行。

    ```text
    107:      - run: bash scripts/tests/run-real-backend-tests.test.sh
    ```

## 2. 環境與測試骨架

- [x] 2.1 compose 檔與延長逾時的 nginx 設定（RBT-ENV-001／004）
  - 實作：design 決策 1～3。
  - TDD：N/A（環境設定）。驗證：開發環境執行中時啟動並清除一次，前後比對開發環境各容器的 ID、啟動時間、`RestartCount` 與暫停狀態不變，且測試環境沒有加入 `projectc_default`；開發資料庫各資料表的筆數，以及 `pg_stat_user_tables` 的新增、更新、刪除累計數前後相同，且查不到這次測試專用的 Email 網域（期間不操作開發環境；背景清理造成的差異須逐筆說明，不可直接略過；比對用的指令與前後輸出都貼在紀錄，供 7.3 重複使用）；`web` 內的 nginx 設定與 `deploy/nginx/default.conf` 相同；`nginx -T` 顯示只有 `web-direct` 有 `proxy_read_timeout 180s`；暫停 `api` 後，`web` 約 60 秒回 504，`web-direct` 在 100 秒時仍在等待。
  - 驗證同名拒絕與清除指令（RBT-ENV-004）：以真實 Docker 啟動環境並保持 `api` 暫停、鎖存在，再執行一次腳本，確認被拒絕且環境不變；移除鎖但保留環境，再執行一次，確認仍因殘留資源被拒絕、環境不變，且沒有留下新的鎖（環境不變以容器 ID 與暫停狀態前後比對）；重新建立鎖後，開一個沒有任何相關環境變數的新終端機，從其他目錄逐字貼上顯示的清除指令，確認全部成功且容器、網路、資料卷與鎖都沒有殘留。
  - 紀錄：
    - **前提（產品既有缺陷，未在本 task 修改）**：worktree 原樣的 `migrator` 映像無法套用 migration（原文見 2.3 的 migration 案例），本機既有的 `projectc/api-migrator:local` 同樣失敗。以下需要啟動環境的驗證，是在系統暫存目錄的 worktree 副本執行，副本只多一行 `<PackageReference Include="Serilog" />`（`src/ProjectC.WebApi/ProjectC.WebApi.csproj`）。這一行進版控前，`bash scripts/run-real-backend-tests.sh` 在本分支會停在 migration。（現況：migrator 的 Serilog 修正已併入本分支，直接在 worktree 執行腳本即可。）

    - 環境保持存活的方式（在腳本之外）：暫存腳本先 `docker container create --pull never --name projectc-real-backend-lock redis:7-alpine` 手動建立鎖，機密以 `od` 從 `/dev/urandom` 每次產生、只 `export` 在該程序的環境變數（`REAL_BACKEND_*`，不寫檔、不顯示），再執行 `docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml --profile migrate build`、`run --rm migrator`、`up -d api web web-direct`。用完以下方清除指令清除。

    - 開發環境快照腳本（唯讀，7.3 重複使用）

    ```text
    #!/usr/bin/env bash
    # 開發環境容器狀態與開發資料庫的唯讀快照
    set -euo pipefail
    echo '--- containers'
    docker ps -a --filter label=com.docker.compose.project=projectc --format '{{.Names}}' | sort | xargs docker inspect -f '{{.Name}} id={{.Id}} status={{.State.Status}} paused={{.State.Paused}} started={{.State.StartedAt}} restarts={{.RestartCount}}'
    echo '--- networks of projectc_default'
    docker network inspect projectc_default -f '{{range .Containers}}{{println .Name}}{{end}}' | sed '/^$/d' | sort
    echo '--- db'
    docker exec -i projectc-db-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q -At -F " " -f -' <<'SQL'
    BEGIN READ ONLY;
    SELECT 'rows', c.relname, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname = 'public' ORDER BY c.relname;
    SELECT 'stat(ins,upd,del)', relname, n_tup_ins, n_tup_upd, n_tup_del FROM pg_stat_user_tables ORDER BY relname;
    SELECT 'members_with_test_domain', count(*) FROM "Members" WHERE "Email" ILIKE '%@real-backend.example.test';
    COMMIT;
    SQL
    ```

    - 啟動前快照（2026-12-30 15:00:17）

    ```text
    --- containers
    /projectc-api-1 id=a56469dad8e7c7f3f4b4ba4617cbf117b0f863186c1141df6c98a1f93323b846 status=running paused=false started=2026-12-30T05:52:47.496263584Z restarts=0
    /projectc-db-1 id=c7d0d62ff58e10161c58f15950b5d1f7739b19f5e27f9589480d4bb681f4c685 status=running paused=false started=2026-12-30T05:52:42.150222631Z restarts=0
    /projectc-pgadmin-1 id=93aad760d951e0943069420854df123019276ad0002ee45382f0cf7429b4e2f8 status=exited paused=false started=2026-12-28T08:57:41.758310331Z restarts=0
    /projectc-redis-1 id=6a73e55a911eba1b3522997acae41f1ea1f3f45554d2b8ede7c57395af0017b3 status=running paused=false started=2026-12-30T05:52:41.942678094Z restarts=0
    /projectc-seq-1 id=f9956ebb4b231375ab5b337373ff95d6b0facea8d6763d6d70595557f0007751 status=running paused=false started=2026-12-30T05:52:42.297878936Z restarts=0
    /projectc-web-1 id=c97b20c45db89b59e382a5a38125053a7f7671385c86ec662be97b3ae5fcba05 status=exited paused=false started=2026-12-28T08:58:10.957111835Z restarts=0
    --- networks of projectc_default
    projectc-api-1
    projectc-db-1
    projectc-redis-1
    projectc-seq-1
    --- db
    rows EventSeats 5391
    rows Events 13
    rows Members 13
    rows OrderItems 37
    rows Orders 28
    rows OrganizerMembers 6
    rows Organizers 6
    rows PasswordResetTokens 1
    rows PosterImages 0
    rows PosterTakedownRecords 0
    rows PurchaseQueueEntries 1
    rows RefreshTokens 951
    rows SeatMapRowChanges 0
    rows SeatMaps 9
    rows Seats 3801
    rows TicketTypes 22
    rows Tickets 5
    rows Venues 7
    rows __EFMigrationsHistory 23
    stat(ins,upd,del) EventSeats 470 6 0
    stat(ins,upd,del) Events 1 17 0
    stat(ins,upd,del) Members 0 0 0
    stat(ins,upd,del) OrderItems 5 0 0
    stat(ins,upd,del) Orders 3 3 0
    stat(ins,upd,del) OrganizerMembers 0 0 0
    stat(ins,upd,del) Organizers 0 0 0
    stat(ins,upd,del) PasswordResetTokens 0 0 0
    stat(ins,upd,del) PosterImages 0 0 0
    stat(ins,upd,del) PosterTakedownRecords 0 0 0
    stat(ins,upd,del) PurchaseQueueEntries 8 10 8
    stat(ins,upd,del) RefreshTokens 66 357 0
    stat(ins,upd,del) SeatMapRowChanges 0 0 0
    stat(ins,upd,del) SeatMaps 1 0 0
    stat(ins,upd,del) Seats 470 0 0
    stat(ins,upd,del) TicketTypes 3 0 0
    stat(ins,upd,del) Tickets 0 0 0
    stat(ins,upd,del) Venues 0 0 0
    stat(ins,upd,del) __EFMigrationsHistory 7 0 0
    members_with_test_domain 0
    ```

    - 清除後快照（15:08:55）

    ```text
    --- containers
    /projectc-api-1 id=a56469dad8e7c7f3f4b4ba4617cbf117b0f863186c1141df6c98a1f93323b846 status=running paused=false started=2026-12-30T05:52:47.496263584Z restarts=0
    /projectc-db-1 id=c7d0d62ff58e10161c58f15950b5d1f7739b19f5e27f9589480d4bb681f4c685 status=running paused=false started=2026-12-30T05:52:42.150222631Z restarts=0
    /projectc-pgadmin-1 id=93aad760d951e0943069420854df123019276ad0002ee45382f0cf7429b4e2f8 status=exited paused=false started=2026-12-28T08:57:41.758310331Z restarts=0
    /projectc-redis-1 id=6a73e55a911eba1b3522997acae41f1ea1f3f45554d2b8ede7c57395af0017b3 status=running paused=false started=2026-12-30T05:52:41.942678094Z restarts=0
    /projectc-seq-1 id=f9956ebb4b231375ab5b337373ff95d6b0facea8d6763d6d70595557f0007751 status=running paused=false started=2026-12-30T05:52:42.297878936Z restarts=0
    /projectc-web-1 id=c97b20c45db89b59e382a5a38125053a7f7671385c86ec662be97b3ae5fcba05 status=exited paused=false started=2026-12-28T08:58:10.957111835Z restarts=0
    --- networks of projectc_default
    projectc-api-1
    projectc-db-1
    projectc-redis-1
    projectc-seq-1
    --- db
    rows EventSeats 5391
    rows Events 13
    rows Members 13
    rows OrderItems 37
    rows Orders 28
    rows OrganizerMembers 6
    rows Organizers 6
    rows PasswordResetTokens 1
    rows PosterImages 0
    rows PosterTakedownRecords 0
    rows PurchaseQueueEntries 1
    rows RefreshTokens 951
    rows SeatMapRowChanges 0
    rows SeatMaps 9
    rows Seats 3801
    rows TicketTypes 22
    rows Tickets 5
    rows Venues 7
    rows __EFMigrationsHistory 23
    stat(ins,upd,del) EventSeats 470 6 0
    stat(ins,upd,del) Events 1 17 0
    stat(ins,upd,del) Members 0 0 0
    stat(ins,upd,del) OrderItems 5 0 0
    stat(ins,upd,del) Orders 3 3 0
    stat(ins,upd,del) OrganizerMembers 0 0 0
    stat(ins,upd,del) Organizers 0 0 0
    stat(ins,upd,del) PasswordResetTokens 0 0 0
    stat(ins,upd,del) PosterImages 0 0 0
    stat(ins,upd,del) PosterTakedownRecords 0 0 0
    stat(ins,upd,del) PurchaseQueueEntries 8 10 8
    stat(ins,upd,del) RefreshTokens 66 357 0
    stat(ins,upd,del) SeatMapRowChanges 0 0 0
    stat(ins,upd,del) SeatMaps 1 0 0
    stat(ins,upd,del) Seats 470 0 0
    stat(ins,upd,del) TicketTypes 3 0 0
    stat(ins,upd,del) Tickets 0 0 0
    stat(ins,upd,del) Venues 0 0 0
    stat(ins,upd,del) __EFMigrationsHistory 7 0 0
    members_with_test_domain 0
    ```

    - `diff before.txt after21.txt`：無輸出（前後完全相同）。`members_with_test_domain 0`：開發資料庫本來就沒有任何測試網域的資料，而測試環境不連開發資料庫，所以這一項在本次是**空檢查**（不能單獨證明什麼），由 7.3 在四組測試實際建立帳號後重用時才有意義。

    - 檢查指令

    ```text
    c=(docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml)
    export MSYS_NO_PATHCONV=1
    run() { echo "\$ $*"; }
    for s in api web web-direct; do p=$("${c[@]}" port $s 8080); echo "$s port=$p"; done
    api=$("${c[@]}" port api 8080); web=$("${c[@]}" port web 8080); direct=$("${c[@]}" port web-direct 8080)
    echo '--- ready'
    curl -s -o /dev/null -w 'api /health/ready %{http_code} %{content_type}\n' "http://$api/health/ready"
    curl -s -o /dev/null -w 'web /api/events %{http_code} %{content_type}\n' "http://$web/api/events"
    curl -s -o /dev/null -w 'web-direct /api/events %{http_code} %{content_type}\n' "http://$direct/api/events"
    echo '--- networks of each test container'
    docker ps -q --filter label=com.docker.compose.project=projectc-real-backend | xargs docker inspect -f '{{.Name}} {{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' | sort
    echo '--- containers on projectc_default'
    docker network inspect projectc_default -f '{{range .Containers}}{{println .Name}}{{end}}' | sed '/^$/d' | sort
    echo '--- web default.conf vs deploy/nginx/default.conf'
    "${c[@]}" exec -T web cat /etc/nginx/conf.d/default.conf | cmp - deploy/nginx/default.conf && echo IDENTICAL
    "${c[@]}" exec -T web ls /etc/nginx/conf.d
    for s in web web-direct; do echo "--- $s: nginx -T | grep -n 'proxy_read_timeout\|configuration file'"; "${c[@]}" exec -T $s nginx -T 2>/dev/null | grep -n 'proxy_read_timeout\|^# configuration file'; echo "(結束)"; done
    ```

    - 輸出

    ```text
    api port=127.0.0.1:7487
    web port=127.0.0.1:7489
    web-direct port=127.0.0.1:7488
    --- ready
    api /health/ready 200 text/plain
    web /api/events 200 application/json; charset=utf-8
    web-direct /api/events 200 application/json; charset=utf-8
    --- networks of each test container
    /projectc-real-backend-api-1 projectc-real-backend_default
    /projectc-real-backend-db-1 projectc-real-backend_default
    /projectc-real-backend-redis-1 projectc-real-backend_default
    /projectc-real-backend-web-1 projectc-real-backend_default
    /projectc-real-backend-web-direct-1 projectc-real-backend_default
    --- containers on projectc_default
    projectc-api-1
    projectc-db-1
    projectc-redis-1
    projectc-seq-1
    --- web default.conf vs deploy/nginx/default.conf
    IDENTICAL
    default.conf
    --- web: nginx -T | grep -n 'proxy_read_timeout\|configuration file'
    1:# configuration file /etc/nginx/nginx.conf:
    40:# configuration file /etc/nginx/mime.types:
    141:# configuration file /etc/nginx/conf.d/default.conf:
    189:# configuration file /etc/nginx/security-headers.inc:
    (結束)
    --- web-direct: nginx -T | grep -n 'proxy_read_timeout\|configuration file'
    1:# configuration file /etc/nginx/nginx.conf:
    40:# configuration file /etc/nginx/mime.types:
    141:# configuration file /etc/nginx/conf.d/default.conf:
    189:# configuration file /etc/nginx/security-headers.inc:
    200:# configuration file /etc/nginx/conf.d/real-backend-direct.conf:
    203:proxy_read_timeout 180s;
    (結束)
    ```

    - 暫停 `api` 的 504 檢查

    ```text
    c=(docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml)
    web=$("${c[@]}" port web 8080); direct=$("${c[@]}" port web-direct 8080)
    "${c[@]}" pause api
    trap '"${c[@]}" unpause api' EXIT
    curl -s -o /dev/null -m 100 -w 'web        http=%{http_code} seconds=%{time_total}\n' "http://$web/api/events" & a=$!
    curl -s -o /dev/null -m 100 -w 'web-direct http=%{http_code} seconds=%{time_total}\n' "http://$direct/api/events" & b=$!
    wait $a; echo "web curl exit=$?"
    wait $b; echo "web-direct curl exit=$?"

    # 輸出
     Container projectc-real-backend-api-1 Paused
    web        http=504 seconds=60.059263
    web curl exit=0
    web-direct http=000 seconds=100.004932
    web-direct curl exit=28
     Container projectc-real-backend-api-1 Unpaused
    ```

    - RBT-ENV-004（真實 Docker；`api` 暫停、鎖存在）。比對的狀態為容器名稱與 ID、暫停與啟動時間、網路與資料卷 ID。第一次（鎖存在）與第二次（移除鎖、保留環境）執行 `bash scripts/run-real-backend-tests.sh`，清除方式三行與產物目錄說明兩次相同：

    ```text
    # 第一次
    錯誤：另一次執行正在進行，或前次執行的鎖沒有移除。
    清除方式（先確認沒有另一次執行正在進行，以下指令會刪掉它的環境與鎖）：
      docker compose -p projectc-real-backend -f 'C:/AIArea/ProjectC/.claude/worktrees/real-backend-timeout-tests/deploy/docker-compose.real-backend.yml' unpause api
      docker compose -p projectc-real-backend -f 'C:/AIArea/ProjectC/.claude/worktrees/real-backend-timeout-tests/deploy/docker-compose.real-backend.yml' --profile migrate down -v --remove-orphans
      docker container rm -v projectc-real-backend-lock
    測試產物目錄（仍存在時請手動刪除，失敗時的頁面快照可能含密碼）：C:/AIArea/ProjectC/.claude/worktrees/real-backend-timeout-tests/web/node_modules/.tmp/real-backend-test-results
    exit=1
    （狀態前後比對：UNCHANGED；容器 api 55769ddb8266 paused=true、db 0ee73e42aabc、lock 987aeb6d3aac、redis 15ee6478b695、web 6aaafab153b3、web-direct b7c0cd188175）

    # 第二次
    錯誤：已有同名的測試環境（可能是前次執行被強制終止）。
    （清除方式同上）
    exit=1
    （狀態前後比對：UNCHANGED；鎖的數量 0）
    ```

    - 清除指令逐字貼到新的 PowerShell（`powershell.exe -NoProfile -Command -`，目錄為 `%TEMP%`，`REAL_BACKEND*` 變數 0 個）與新的 Git Bash（`bash --login -i`，目錄 `/tmp`，變數 0 個），兩次之間重新建立環境、鎖並暫停 `api`：

    ```text
    # PowerShell
    清除前 containers=5 lock=1 networks=1 volumes=0（依專案標籤）
    unpause exit=0
    down exit=0（所有容器與網路已移除）
    projectc-real-backend-lock
    exit=0
    清除後 containers=0 lock=0 networks=0 volumes=0

    # Git Bash
    清除前 containers=5 lock=1 networks=1 全部資料卷=41（啟動前 38）
    unpause exit=0
    down exit=0
    lock rm exit=0
    清除後 containers=0 lock=0 networks=0 全部資料卷=38
    ```
- [x] 2.2 Playwright 設定、npm script 與略過偵測（RBT-ENV-002、RBT-RUN-003）
  - 先建立可執行的最小設定檔（尚無位址檢查與 reporter），避免 RED 只是找不到檔案。
  - 測試：新增 `scripts/tests/real-backend-playwright-config.test.sh`，直接執行 Playwright，加入 CI 的 frontend job（docs job 沒有安裝 Playwright）。沒有位址、位址為 `http://localhost:18080` 或外部主機時失敗並提到執行指令；以暫時目錄內含略過測試、或沒有測試的設定執行時失敗。
  - 預期 RED：有測試被略過時結束碼為 0；位址錯誤時仍開始執行。
  - 實作：design 決策 4；`vite.config.ts` 的 `exclude`、`tsconfig.browser.json` 的 `include`、`package.json` 的 script。
  - GREEN 另含：`npm --prefix web run lint`、`npm --prefix web run build`、`npm --prefix web run test` 通過，且 vitest 沒有執行新目錄。
  - 紀錄（RED／GREEN／重構）：
    - RED：最小設定檔（只有 `testDir`／`outputDir`／`workers: 1`／`list`／四個 project，尚無位址檢查與 reporter），在任何正式實作前執行 `bash scripts/tests/real-backend-playwright-config.test.sh`，結束碼 1。失敗原因是目標行為不符（位址錯誤仍開始執行、略過時結束碼 0）。逐項結果：

    ```text
    FAIL: no-address：結束碼非 0（結束碼 0）
    FAIL: no-address：指出執行指令 scripts/run-real-backend-tests.sh（結束碼 0）
    FAIL: no-address：沒有任何測試開始執行（結束碼 0）
    FAIL: localhost-web：結束碼非 0（結束碼 0）
    FAIL: localhost-web：指出執行指令 scripts/run-real-backend-tests.sh（結束碼 0）
    FAIL: localhost-web：沒有任何測試開始執行（結束碼 0）
    FAIL: localhost-direct：結束碼非 0（結束碼 0）
    FAIL: localhost-direct：指出執行指令 scripts/run-real-backend-tests.sh（結束碼 0）
    FAIL: localhost-direct：沒有任何測試開始執行（結束碼 0）
    FAIL: external-web：結束碼非 0（結束碼 0）
    FAIL: external-web：指出執行指令 scripts/run-real-backend-tests.sh（結束碼 0）
    FAIL: external-web：沒有任何測試開始執行（結束碼 0）
    FAIL: external-direct：結束碼非 0（結束碼 0）
    FAIL: external-direct：指出執行指令 scripts/run-real-backend-tests.sh（結束碼 0）
    FAIL: external-direct：沒有任何測試開始執行（結束碼 0）
    PASS: control：合法位址且測試通過時結束碼 0
    PASS: control：測試有執行
    FAIL: skipped：有測試被略過時結束碼非 0（結束碼 0）
    FAIL: skipped：指出有測試被略過（結束碼 0）
    FAIL: all-skipped：全部被略過時結束碼非 0（結束碼 0）
    FAIL: all-skipped：指出沒有任何測試被執行（結束碼 0）
    PASS: no-tests：沒有任何測試時結束碼非 0
    FAIL: empty-group：組別沒有測試且放行空集合時結束碼非 0（結束碼 0）
    FAIL: empty-group：指出沒有任何測試被執行（結束碼 0）
      21 failed
    ```

    - GREEN（含重構與 2.3 完成後的最後一次重跑），同一指令：

    ```text
    PASS: no-address：結束碼非 0
    PASS: no-address：指出執行指令 scripts/run-real-backend-tests.sh
    PASS: no-address：沒有任何測試開始執行
    PASS: localhost-web：結束碼非 0
    PASS: localhost-web：指出執行指令 scripts/run-real-backend-tests.sh
    PASS: localhost-web：沒有任何測試開始執行
    PASS: localhost-direct：結束碼非 0
    PASS: localhost-direct：指出執行指令 scripts/run-real-backend-tests.sh
    PASS: localhost-direct：沒有任何測試開始執行
    PASS: external-web：結束碼非 0
    PASS: external-web：指出執行指令 scripts/run-real-backend-tests.sh
    PASS: external-web：沒有任何測試開始執行
    PASS: external-direct：結束碼非 0
    PASS: external-direct：指出執行指令 scripts/run-real-backend-tests.sh
    PASS: external-direct：沒有任何測試開始執行
    PASS: control：合法位址且測試通過時結束碼 0
    PASS: control：測試有執行
    PASS: skipped：有測試被略過時結束碼非 0
    PASS: skipped：指出有測試被略過
    PASS: all-skipped：全部被略過時結束碼非 0
    PASS: all-skipped：指出沒有任何測試被執行
    PASS: no-tests：沒有任何測試時結束碼非 0
    PASS: empty-group：組別沒有測試且放行空集合時結束碼非 0
    PASS: empty-group：指出沒有任何測試被執行
    全部通過
    exit=0
    ```

    - 重構：只刪掉自我測試中一行多餘的 `sed`（GREEN 前）；之後的 GREEN 即為重構後結果。

    - `npm --prefix web run lint`：

    ```text

    > web@0.0.0 lint
    > eslint .

    exit=0
    ```

    - `npm --prefix web run build`（節錄結尾）：

    ```text
    dist/assets/RedemptionScannerPage-C98U_wQh.js      141.81 kB │ gzip: 52.46 kB

    ✓ built in 1.78s
    exit=0
    ```

    - `npm --prefix web run test`：**1 個失敗，與本 change 無關**。`dateTimeWithWeekday.test.ts`（commit 40c0560，本次未改）預期預設語系不是中文，本機 Windows 的 Node 語系是 zh-TW，設 `LANG=en_US.UTF-8` 仍相同。

    ```text
     FAIL  src/utils/dateTimeWithWeekday.test.ts > formatDateTimeWithWeekday > [BW-DATETIME-002] formatDateTimeWithWeekday_WhenBrowserLocaleIsNotChinese_StillUsesChineseFormat
    AssertionError: expected 'zh-TW' not to match /^zh/

    - Expected:
    /^zh/

    + Received:
    "zh-TW"

     ❯ src/utils/dateTimeWithWeekday.test.ts:31:68
         29|   // 測試環境預設語系是 en-US；瀏覽器語系不同時也必須是同一種寫法。
         30|   it('[BW-DATETIME-002] formatDateTimeWithWeekday_WhenBrowserLocaleIsN…
         31|     expect(new Intl.DateTimeFormat().resolvedOptions().locale).not.toM…
           |                                                                    ^
         32|     expect(formatDateTimeWithWeekday(localIso(2027, 2, 14, 19, 0, 0)))…
         33|   })

    ⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯


     Test Files  1 failed | 74 passed (75)
          Tests  1 failed | 1977 passed (1978)
       Start at  15:23:20
       Duration  65.34s (transform 171.10s, setup 17.62s, import 314.19s, tests 192.33s, environment 368.79s)

    exit=1
    ```

    - vitest 沒有執行新目錄（在暫存副本放一個探針 `real-backend-tests/zz-probe.spec.ts`，並以拿掉 `exclude` 作對照）：

    ```text
    $ npx vitest list --filesOnly | grep -c real-backend-tests
    有 exclude：0
    移除 exclude：real-backend-tests/zz-probe.spec.ts
    ```
- [x] 2.3 種子資料、登入與環境控制的共用程式（RBT-ENV-003）
  - 實作：design 決策 5「資料一致」與決策 9。暫停時一律以 `finally` 恢復。
  - 測試：煙霧測試建立一個買家、一個活動、一張待付款訂單，並以頁面與資料庫各讀到一次；另有七個故意失敗的案例：斷言失敗、登入表單的密碼欄填入失敗、密碼欄已填入時與 matcher 無關的失敗（直接丟出錯誤）、密碼欄已填入時頁面 matcher 斷言失敗（`toHaveTitle`）、密碼欄已填入時 locator 斷言失敗、帶 Token 的 API 請求失敗、migration 失敗。八種情況都以這次實際產生與取得的值（資料庫密碼、簽章金鑰、測試帳號密碼、Access Token、Refresh Token）逐一比對，執行腳本的完整輸出（含建置與啟動）都不得出現，且結束後測試產物目錄不存在。三個密碼欄已填入的案例另外直接執行 Playwright、略過腳本的刪除：與 matcher 無關的案例產物不得含密碼，移除 `PLAYWRIGHT_NO_COPY_PROMPT` 後必須含有，證明設定有作用；頁面 matcher 的案例產物必須含密碼，作為必須刪除目錄的依據；locator 的案例只記錄產物是否含密碼。驗證後刪除這些產物。比對用的值只在這項驗證時寫入系統暫存目錄的檔案，比對後立即刪除，驗證失敗或中斷時也以 trap 刪除，不顯示內容；先放入一個已知值確認比對會失敗，避免假通過。
  - TDD：N/A（測試用程式，沒有獨立的產品行為）。
  - 紀錄：
    - TDD：N/A（測試用程式）。共用程式在 `web/real-backend-tests/support/`：`apiClient.ts`、`browserSession.ts`、`database.ts`、`environment.ts`、`serverClock.ts`、`secretLog.ts`。驗證用的 spec 與比對腳本只放在系統暫存目錄，不進正式四組。

    - 目前結論：八種情況經執行腳本執行，輸出的機密命中行數都是 0，結束後產物目錄不存在、無殘留。`PLAYWRIGHT_NO_COPY_PROMPT` 只擋失敗後另外擷取的頁面快照：與 matcher 無關的失敗靠它讓產物不含密碼；`toHaveTitle` 這類 matcher 失敗時自帶頁面快照，有設定仍含密碼，靠執行腳本刪除產物目錄清掉。

    - 八種情況（經執行腳本，`timeout` 組，一次一個 spec；worktree 根目錄執行 `bash v23.sh <案例>`）。比對值：`docker` 包裝腳本記下執行腳本產生的資料庫密碼、兩把簽章金鑰、管理員密碼，共用函式記下測試帳號密碼、Access Token、Refresh Token；寫入 `mktemp` 檔（`umask 077`、`trap` 刪除、不顯示內容）。migration 失敗為刻意製造，不改 worktree：`BREAK_MIGRATION=1` 時包裝腳本在 `migrator` 的 `run` 尾端附上指向沒有服務的 port 的 `--connection`，取代 compose 的 command（此案例放煙霧測試的 spec，實際停在 migration、沒有執行測試）。

    ```text
    # v23.sh
    #!/usr/bin/env bash
    # 用法：bash v23.sh <案例名稱>（在 worktree 根目錄執行）
    set -u
    umask 077
    T="$(cd "$(dirname "$0")" && pwd)"
    case_name="$1"
    secrets="$(mktemp)"; control="$(mktemp)"
    spec="web/real-backend-tests/timeout-verify.spec.ts"
    trap 'rm -f "$secrets" "$control" "$spec"' EXIT
    trap 'exit 130' INT TERM
    REAL_DOCKER="$(command -v docker)"
    [ -f "$T/specs/$case_name.ts" ] && cp "$T/specs/$case_name.ts" "$spec"
    [ "$case_name" = migration ] && cp "$T/specs/smoke.ts" "$spec"
    BREAK_MIGRATION="$([ "$case_name" = migration ] && echo 1)" REAL_DOCKER="$REAL_DOCKER" REAL_BACKEND_SECRETS_FILE="$secrets" PATH="$T/shim:$PATH" \
      bash scripts/run-real-backend-tests.sh timeout > "$T/out/$case_name.txt" 2>&1
    echo "[$case_name] 執行腳本結束碼=$?"
    sed -i '/^$/d' "$secrets"
    sort -u -o "$secrets" "$secrets"
    echo "比對值筆數=$(wc -l < "$secrets")；管理員與帳號密碼(Aa1)=$(grep -c '^Aa1' "$secrets")，Access Token(eyJ)=$(grep -c '^eyJ' "$secrets")，64 位十六進位=$(grep -cE '^[0-9a-f]{64}$' "$secrets")，48 位十六進位=$(grep -cE '^[0-9a-f]{48}$' "$secrets")"
    { cat "$secrets"; echo "projectc-real-backend"; } > "$control"
    echo "放入已知值的比對，命中行數=$(grep -cF -f "$control" "$T/out/$case_name.txt")（須大於 0）"
    echo "機密比對，命中行數=$(grep -cF -f "$secrets" "$T/out/$case_name.txt")（須為 0）"
    [ -e web/node_modules/.tmp/real-backend-test-results ] && echo "產物目錄：仍存在" || echo "產物目錄：不存在"
    echo "殘留容器=$(docker ps -aq --filter name=projectc-real-backend | wc -l) 網路=$(docker network ls -q --filter name=projectc-real-backend | wc -l) 資料卷=$(docker volume ls -q --filter label=com.docker.compose.project=projectc-real-backend | wc -l)"

    # shim/docker
    #!/usr/bin/env bash
    # 驗證用：把執行腳本這次產生的機密抄到比對檔，再交給真正的 docker。
    for name in POSTGRES_PASSWORD JWT_SIGNING_KEY TICKET_SIGNING_KEY ADMIN_PASSWORD; do
      variable="REAL_BACKEND_$name"
      [ -z "${!variable:-}" ] || printf '%s\n' "${!variable}" >> "$REAL_BACKEND_SECRETS_FILE"
    done
    arguments=("$@")
    # migration 案例：run 尾端附上 --connection 取代 compose 的 command，指向沒有服務的 port。
    if [ "${BREAK_MIGRATION:-}" = 1 ] && [ "${arguments[*]: -4}" = "migrate run --rm migrator" ]; then
      arguments+=(--connection "Host=db;Port=1;Database=$REAL_BACKEND_POSTGRES_DB;Username=$REAL_BACKEND_POSTGRES_USER;Password=$REAL_BACKEND_POSTGRES_PASSWORD")
    fi
    exec "$REAL_DOCKER" "${arguments[@]}"
    ```

    - 煙霧測試與故意失敗的 spec（執行時複製為 `web/real-backend-tests/timeout-verify.spec.ts`，跑完即刪）

    ```text
    // smoke.ts
    import { expect, test } from '@playwright/test'
    import { callApi, createAccount, createEvent, createOrganizer, generateCredentials, placeOrder } from './support/apiClient.ts'
    import { loginViaForm, signIn } from './support/browserSession.ts'
    import { readOrder, readOrdersOfBuyer, readTicketStatus, waitUntilStable } from './support/database.ts'
    import { withApiPaused } from './support/environment.ts'
    import { assertServerClockInSync } from './support/serverClock.ts'

    test('煙霧測試：買家、活動、待付款訂單由頁面與資料庫各讀到一次', async ({ browser, page, context }) => {
      await assertServerClockInSync()
      const buyer = await createAccount()
      const event = await createEvent(await createOrganizer())
      const orderId = await placeOrder(buyer, event, event.seats.slice(0, 2))

      await signIn(context, buyer)
      await page.goto(`/orders/${orderId}`)
      await expect(page.getByRole('heading', { name: '訂單明細' })).toBeVisible()
      await expect(page.getByText(event.title)).toBeVisible()
      await expect(page.getByText('尚未出票').first()).toBeVisible()

      const stored = await waitUntilStable(() => readOrder(orderId))
      expect(stored).toEqual({ id: orderId, status: 'Pending', itemQuantity: 2, ticketCount: 0 })
      expect(await readOrdersOfBuyer(buyer.id)).toEqual([stored])

      // 以下確認其餘共用函式可用
      await withApiPaused(async () => {
        await expect(callApi('/api/events', { accessToken: undefined }).then(() => 'ok', (error: Error) => error.message)).resolves.toContain('/api/events')
      })
      await callApi(`/api/orders/${orderId}/confirm`, { method: 'POST', accessToken: buyer.accessToken })
      expect((await readOrder(orderId)).ticketCount).toBe(2)
      const detail = await callApi<{ items: { tickets: { id: string }[] }[] }>(`/api/orders/${orderId}`, { accessToken: buyer.accessToken })
      expect(await readTicketStatus(detail.items[0].tickets[0].id)).toBe('Issued')
      const formContext = await browser.newContext()
      const formPage = await formContext.newPage()
      await loginViaForm(formPage, buyer)
      await formContext.close()
      expect(generateCredentials().email).toContain('@real-backend.example.test')
      console.log('KNOWN-LEAK-CHECK')
    })

    // assert.ts
    import { expect, test } from '@playwright/test'
    import { createAccount } from './support/apiClient.ts'

    test('故意失敗：斷言失敗', async () => {
      await createAccount()
      expect(1).toBe(2)
    })

    // fillfail.ts
    import { test } from '@playwright/test'
    import { createAccount } from './support/apiClient.ts'
    import { fillPassword } from './support/browserSession.ts'

    test('故意失敗：登入表單的密碼欄填入失敗', async ({ page }) => {
      const account = await createAccount()
      await page.goto('/login')
      const field = page.getByLabel('密碼', { exact: true })
      await field.evaluate((input: HTMLInputElement) => { input.disabled = true })
      await fillPassword(field, account.password)
    })

    // pageerror.ts
    import { test } from '@playwright/test'
    import { createAccount } from './support/apiClient.ts'
    import { fillLoginForm } from './support/browserSession.ts'

    test('故意失敗：密碼欄已填入時與 matcher 無關的失敗', async ({ page }) => {
      await fillLoginForm(page, await createAccount())
      throw new Error('故意丟出的錯誤')
    })

    // pagelevel.ts
    import { expect, test } from '@playwright/test'
    import { createAccount } from './support/apiClient.ts'
    import { fillLoginForm } from './support/browserSession.ts'

    test('故意失敗：密碼欄已填入時頁面 matcher 斷言失敗', async ({ page }) => {
      await fillLoginForm(page, await createAccount())
      await expect(page).toHaveTitle('不存在的標題', { timeout: 1_000 })
    })

    // locator.ts
    import { expect, test } from '@playwright/test'
    import { createAccount } from './support/apiClient.ts'
    import { fillLoginForm } from './support/browserSession.ts'

    test('故意失敗：密碼欄已填入時 locator 斷言失敗', async ({ page }) => {
      await fillLoginForm(page, await createAccount())
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('不存在的文字', { timeout: 1_000 })
    })

    // apifail.ts
    import { test } from '@playwright/test'
    import { callApi, createAccount } from './support/apiClient.ts'

    test('故意失敗：帶 Token 的 API 請求失敗', async () => {
      const account = await createAccount()
      await callApi('/api/orders/00000000-0000-0000-0000-000000000001', { accessToken: account.accessToken })
    })
    ```

    - 比對結果

    ```text
    [smoke] 執行腳本結束碼=0
    比對值筆數=20；管理員與帳號密碼(Aa1)=4，Access Token(eyJ)=7，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 105s
    [assert] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 33s
    [fillfail] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 43s
    [pageerror] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 32s
    [pagelevel] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 33s
    [locator] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=63（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 33s
    [apifail] 執行腳本結束碼=1
    比對值筆數=7；管理員與帳號密碼(Aa1)=2，Access Token(eyJ)=1，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=62（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 31s
    [migration] 執行腳本結束碼=1
    比對值筆數=4；管理員與帳號密碼(Aa1)=1，Access Token(eyJ)=0，64 位十六進位=2，48 位十六進位=1
    放入已知值的比對，命中行數=27（須大於 0）
    機密比對，命中行數=0（須為 0）
    產物目錄：不存在
    殘留容器=0 網路=0 資料卷=0
    耗時 12s
    ```

    - 各案例的測試輸出原文（其後的容器清除訊息從略）

    ```text
    === smoke
    Running 1 test using 1 worker

    KNOWN-LEAK-CHECK
      ok 1 [timeout] › real-backend-tests\timeout-verify.spec.ts:8:1 › 煙霧測試：買家、活動、待付款訂單由頁面與資料庫各讀到一次 (42.5s)

      1 passed (43.4s)
    ```

    ```text
    === assert
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：斷言失敗 (1.1s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：斷言失敗 ─────────────────────────

        Error: expect(received).toBe(expected) // Object.is equality

        Expected: 2
        Received: 1

          4 | test('故意失敗：斷言失敗', async () => {
          5 |   await createAccount()
        > 6 |   expect(1).toBe(2)
            |             ^
          7 | })
          8 |
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:6:13

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：斷言失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：斷言失敗 ──────────────────────────
    失敗的步驟：執行測試
    ```

    ```text
    === fillfail
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：登入表單的密碼欄填入失敗 (12.9s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：登入表單的密碼欄填入失敗 ─────────────────

        Error: 密碼欄填入失敗

           at support\browserSession.ts:47

          45 |   } catch {
          46 |     // 不帶 cause：原始錯誤的呼叫紀錄含密碼
        > 47 |     throw new Error('密碼欄填入失敗')
             |           ^
          48 |   }
          49 | }
          50 |
            at fillPassword (C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\support\browserSession.ts:47:11)
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:10:3

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：登入表單的密碼欄填入失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：登入表單的密碼欄填入失敗 ──────────────────
    失敗的步驟：執行測試
    ```

    ```text
    === pageerror
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時與 matcher 無關的失敗 (1.5s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時與 matcher 無關的失敗 ───────

        Error: 故意丟出的錯誤

          5 | test('故意失敗：密碼欄已填入時與 matcher 無關的失敗', async ({ page }) => {
          6 |   await fillLoginForm(page, await createAccount())
        > 7 |   throw new Error('故意丟出的錯誤')
            |         ^
          8 | })
          9 |
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:7:9

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：密碼欄已填入時與-matcher-無關的失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時與 matcher 無關的失敗 ────────
    失敗的步驟：執行測試
    ```

    ```text
    === pagelevel
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時頁面 matcher 斷言失敗 (2.5s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時頁面 matcher 斷言失敗 ───────

        Error: expect(page).toHaveTitle(expected) failed

        Expected: "不存在的標題"
        Received: "售票平台"
        Timeout:  1000ms

        Call log:
          - Expect "toHaveTitle" with timeout 1000ms
            11 × locator resolved to <html lang="zh-Hant-TW">…</html>
               - unexpected value "售票平台"


          5 | test('故意失敗：密碼欄已填入時頁面 matcher 斷言失敗', async ({ page }) => {
          6 |   await fillLoginForm(page, await createAccount())
        > 7 |   await expect(page).toHaveTitle('不存在的標題', { timeout: 1_000 })
            |                      ^
          8 | })
          9 |
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:7:22

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：密碼欄已填入時頁面-matcher-斷言失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時頁面 matcher 斷言失敗 ────────
    失敗的步驟：執行測試
    ```

    ```text
    === locator
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時 locator 斷言失敗 (3.2s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時 locator 斷言失敗 ─────────

        Error: expect(locator).toHaveText(expected) failed

        Locator:  getByRole('heading', { level: 1 })
        Expected: "不存在的文字"
        Received: "登入"
        Timeout:  1000ms

        Call log:
          - Expect "toHaveText" getByRole('heading', { level: 1 }) with timeout 1000ms
          - waiting for getByRole('heading', { level: 1 })
            11 × locator resolved to <h1 data-v-4a866122="">登入</h1>
               - unexpected value "登入"


          5 | test('故意失敗：密碼欄已填入時 locator 斷言失敗', async ({ page }) => {
          6 |   await fillLoginForm(page, await createAccount())
        > 7 |   await expect(page.getByRole('heading', { level: 1 })).toHaveText('不存在的文字', { timeout: 1_000 })
            |                                                         ^
          8 | })
          9 |
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:7:57

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：密碼欄已填入時-locator-斷言失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時 locator 斷言失敗 ──────────
    失敗的步驟：執行測試
    ```

    ```text
    === apifail
    Running 1 test using 1 worker

      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：帶 Token 的 API 請求失敗 (1.1s)


      1) [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：帶 Token 的 API 請求失敗 ───────────

        Error: GET /api/orders/00000000-0000-0000-0000-000000000001 回應 404 NotFound

           at support\apiClient.ts:44

          42 |   if (!response.ok) {
          43 |     const code = /"title":"([A-Za-z0-9_.]+)"/.exec(text)?.[1] ?? ''
        > 44 |     throw new Error(`${failurePrefix} 回應 ${response.status} ${code}`.trim())
             |           ^
          45 |   }
          46 |   return (text === '' ? undefined : JSON.parse(text)) as T
          47 | }
            at callApi (C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\support\apiClient.ts:44:11)
            at C:\AIArea\ProjectC\.claude\worktrees\real-backend-timeout-tests\web\real-backend-tests\timeout-verify.spec.ts:6:3

        Error Context: node_modules\.tmp\real-backend-test-results\timeout-verify-故意失敗：帶-Token-的-API-請求失敗-timeout\error-context.md

      1 failed
        [timeout] › real-backend-tests\timeout-verify.spec.ts:4:1 › 故意失敗：帶 Token 的 API 請求失敗 ────────────
    失敗的步驟：執行測試
    ```

    ```text
    === migration（節錄例外與最後的失敗步驟）
    Npgsql.NpgsqlException (0x80004005): Failed to connect to 172.20.0.2:1
     ---> System.Net.Sockets.SocketException (111): Connection refused
    Failed to connect to 172.20.0.2:1
    失敗的步驟：migration
    ```

    - 直接執行 Playwright、略過腳本刪除（`bash direct.sh`：自行啟動測試環境；三個密碼欄已填入的案例各跑有、無 `PLAYWRIGHT_NO_COPY_PROMPT` 一次；「無」用只在執行期間存在的暫時設定檔，沿用正式設定後 `delete process.env.PLAYWRIGHT_NO_COPY_PROMPT`。`trap`（含 INT／TERM）刪除產物目錄、暫時 spec 與設定檔、機密比對檔，並清除環境）

    ```text
    # 直接執行 Playwright（不經執行腳本，所以產物目錄保留到比對完），有／無 PLAYWRIGHT_NO_COPY_PROMPT。
    set -u
    umask 077
    T=$(cd "$(dirname "$0")" && pwd)
    source "$T/envlib.sh"
    ARTIFACTS=web/node_modules/.tmp/real-backend-test-results
    SPEC=web/real-backend-tests/timeout-verify.spec.ts
    NOGUARD=web/playwright.zz-verify.config.ts
    secrets=$(mktemp); passwords=$(mktemp); output=$(mktemp)
    owned=0
    cleanup() {
      trap '' INT TERM
      rm -rf -- "$ARTIFACTS"
      rm -f -- "$SPEC" "$NOGUARD" "$secrets" "$passwords" "$output"
      [ "$owned" = 0 ] || env_down
      env_leftovers
      [ -e "$ARTIFACTS" ] && echo "產物目錄：仍存在" || echo "產物目錄：不存在"
    }
    trap cleanup EXIT
    trap 'exit 130' INT TERM
    env_secrets
    env_up "$T/out/direct-up.txt" || { echo "環境啟動失敗"; exit 1; }
    owned=1
    export REAL_BACKEND_SECRETS_FILE=$(cygpath -m "$secrets")
    cat > "$NOGUARD" <<'CONFIG'
    // 暫時檔：沿用正式設定，只移除 PLAYWRIGHT_NO_COPY_PROMPT
    import config from './playwright.real-backend.config.ts'

    delete process.env.PLAYWRIGHT_NO_COPY_PROMPT

    export default config
    CONFIG
    for case in pageerror pagelevel locator; do
      for guard in 有 無; do
        cp "$T/specs/$case.ts" "$SPEC"
        rm -rf -- "$ARTIFACTS"
        : > "$secrets"
        config=playwright.real-backend.config.ts
        [ "$guard" = 有 ] || config=playwright.zz-verify.config.ts
        (cd web && npx playwright test -c "$config" --project=timeout) > "$output" 2>&1
        status=$?
        grep '^Aa1' "$secrets" | sort -u > "$passwords"
        echo "[$case／$guard PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=$status 帳號密碼筆數=$(wc -l < "$passwords") 產物檔案數=$(find "$ARTIFACTS" -type f | wc -l) 含密碼的產物檔案數=$(grep -rlF -f "$passwords" "$ARTIFACTS" | wc -l) 輸出含密碼行數=$(grep -cF -f "$passwords" "$output")"
        grep -E '^ +(x|ok) +[0-9]|^ +[0-9]+ (failed|passed)|^ +Error:' "$output"
      done
    done
    ```

    ```text
    [pageerror／有 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=0 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時與 matcher 無關的失敗 (2.3s)
        Error: 故意丟出的錯誤
      1 failed
    [pageerror／無 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=1 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時與 matcher 無關的失敗 (930ms)
        Error: 故意丟出的錯誤
      1 failed
    [pagelevel／有 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=1 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時頁面 matcher 斷言失敗 (1.7s)
        Error: expect(page).toHaveTitle(expected) failed
      1 failed
    [pagelevel／無 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=1 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時頁面 matcher 斷言失敗 (1.7s)
        Error: expect(page).toHaveTitle(expected) failed
      1 failed
    [locator／有 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=0 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時 locator 斷言失敗 (1.7s)
        Error: expect(locator).toHaveText(expected) failed
      1 failed
    [locator／無 PLAYWRIGHT_NO_COPY_PROMPT] 結束碼=1 帳號密碼筆數=1 產物檔案數=2 含密碼的產物檔案數=0 輸出含密碼行數=0
      x  1 [timeout] › real-backend-tests\timeout-verify.spec.ts:5:1 › 故意失敗：密碼欄已填入時 locator 斷言失敗 (1.7s)
        Error: expect(locator).toHaveText(expected) failed
      1 failed
    殘留容器=0 網路=0 資料卷=0 鎖=0
    產物目錄：不存在
    ```

    - 判讀：`pageerror`（與 matcher 無關）有設定不含密碼、移除後含，設定有作用；`pagelevel`（`toHaveTitle`）兩種都含密碼，結束時刪除產物目錄是必要的；`locator` 兩種都不含。locator matcher 的快照在元素存在時只涵蓋該元素，元素找不到或不可見時會是整頁，所以不能依賴這一點。

## 3. 逾時

- [x] 3.1 下單、付款、取消（RBT-TIMEOUT-001／002、RBT-CONSIST-001／002）
  - 測試：design 決策 5 斷言表中下單、付款、取消的每一列（含選位步驟、重新載入逾時後訊息仍在、「重試」可按、沒有成功或失敗文字）；付款與取消都在訂單詳情頁操作。
  - 測試：恢復後先確認「我的訂單」載入結束（列表或空狀態可見），再比對頁面與資料庫的筆數、狀態與品項數量，並依 design 決策 5「出票數」比對資料庫 `Tickets` 的實際列數（已付款等於購買張數，待付款與已取消為 0）。下單用沒有任何訂單的專用買家，只按一次「確認訂單」，資料庫與頁面的訂單筆數各自斷言不超過 1（RBT-CONSIST-001）。
  - 測試：design 決策 5「付款後的兩種實際結果」各一個情境，斷言再付款一次的結果，以及資料庫 `Tickets` 的實際列數等於購買張數。
  - mutation：`isUnknownResult` 不認前端逾時；重新查詢失敗時 `resolveUnknownResult` 改回成功訊息；「我的訂單」的訂單狀態顯示錯誤，與資料庫的比對失敗（RBT-CONSIST-001）；`ConfirmOrderHandler` 付款時多建立一張票，兩個付款固定情境都因 `Tickets` 列數不符而失敗，且「我的訂單」張數仍不變（RBT-CONSIST-002）。一次一個。
  - 紀錄（GREEN／mutation）：
    - 測試檔 `web/real-backend-tests/timeout-orders.spec.ts`。「我的訂單」與訂單詳情的比對對象是當下從資料庫讀到的狀態。下面的 GREEN 與 mutation 同一次執行也包含 3.2 的兩個測試（同屬 `timeout` 組）。
    - GREEN
      ```text
      $ bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        ok 1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.3m)
        ok 2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.5s)
        ok 3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.9s)
        ok 5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.7s)
        5 passed (5.0m)
      exit=0 耗時=329s
      ```
    - mutation 1：`isUnknownResult` 不認前端逾時（3.2 共用這份證據）
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/utils/errors.ts --from 'return !(error instanceof ApiError) || error.status === 502 || error.status === 504' --to 'return !(error instanceof RequestTimeoutError) && (!(error instanceof ApiError) || error.status === 502 || error.status === 504)' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        x  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.6m)
        ok 2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.8s)
        x  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.7m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.9s)
        ok 5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.5s)
        1) [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          Error: 共 22 項失敗
          建立活動／訊息與時間: 30 秒內沒有出現「未收到建立結果，活動可能已建立。請先到活動列表確認，再決定是否重新建立。」
          切換主辦方／訊息與時間: 30 秒內沒有出現「未收到切換結果，請再切換一次。」
          登入／訊息與時間: 30 秒內沒有出現「未收到登入結果，請輸入新的驗證碼後再登入一次。」
          註冊／訊息與時間: 30 秒內沒有出現「未收到註冊結果，帳號可能已建立。請先嘗試登入，無法登入時再重新註冊。」
          申請主辦方／訊息與時間: 30 秒內沒有出現「未收到申請結果，申請可能已送出。請先到「我的主辦方」確認，再決定是否重新申請。」
          建立票種／訊息與時間: 30 秒內沒有出現「未收到建立結果，票種可能已建立，請先查看該活動的票種清單再重試」
          建立場館／訊息與時間: 30 秒內沒有出現「未收到建立結果，場館可能已建立，請先關閉對話框並重新整理列表確認，再決定是否重試」
          建立座位圖／訊息與時間: 30 秒內沒有出現「未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試」
          建立活動／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          核銷／訊息與時間: 30 秒內沒有出現「未收到核銷結果，這張票可能已核銷。請再核銷一次確認；若顯示已核銷過，可能就是這次核銷。」
          切換主辦方／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          登入／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          註冊／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          申請主辦方／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          建立票種／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          建立場館／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          建立座位圖／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          核銷／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          審核主辦方／訊息與時間: 65 秒內沒有出現「未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。」
          實名登記／訊息與時間: 65 秒內沒有出現「未收到登記結果，實名可能已登記。請稍後重新整理頁面確認，再決定是否重新送出。」
          審核主辦方／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          實名登記／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
        2) [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
          Error: 共 7 項失敗
          下單／訊息與時間: 30 秒內沒有出現「未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。」
          下單／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          下單／畫面狀態: 載入結束後訊息仍在 | expect(locator).toBeVisible() failed | Locator: getByText('未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。') | Expected: visible | Timeout: 5000ms | Error: element(s) not found
          付款／訊息與時間: 65 秒內沒有出現「未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。」
          取消／訊息與時間: 65 秒內沒有出現「未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。」
          取消／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          付款／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
        2 failed
          [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
        3 passed (5.8m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=381s
      git diff --stat -- src web/src: []
      ```
    - mutation 2：重新查詢失敗時 `resolveUnknownResult` 回成功訊息。付款、取消出現成功文字。另有一項「註冊／恢復後比對」按鈕為停用，與本 mutation 改的檔案無關，原因未確認（疑為下方記錄的驗證碼 500）。
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/composables/usePendingOrderActions.ts --from 'const status = order.value?.status' --to 'const status = hasRefreshFailed.value ? definition.targetStatus : order.value?.status' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        x  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.3m)
        ok 2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.9s)
        x  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.7m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.9s)
        x  5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (6.1s)
        1) [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          Error: 共 1 項失敗
          註冊／恢復後比對: expect(locator).toBeEnabled() failed | Locator:  getByRole('button', { name: '註冊', exact: true }) | Expected: enabled | Received: disabled | Timeout:  5000ms
        2) [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
          Error: 共 4 項失敗
          付款／訊息與時間: 65 秒內沒有出現「未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。」
          取消／訊息與時間: 65 秒內沒有出現「未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。」
          付款／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
          取消／沒有成功或失敗文字: 不應出現的文字 | expect(received).toEqual(expected) // deep equality | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [
        3) [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款
          Error: expect(locator).toBeVisible() failed
          Locator: getByText('未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。')
          Expected: visible
          Timeout: 5000ms
          Error: element(s) not found
        3 failed
          [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
          [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款
        2 passed (5.4m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=352s
      git diff --stat -- src web/src: []
      ```
    - mutation 3：「我的訂單」的狀態固定顯示已付款（RBT-CONSIST-001）
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/MyOrdersPage.vue --from '<OrderStatusTag :status="order.status" />' --to '<OrderStatusTag status="Paid" />' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        ok 1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.2m)
        ok 2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (7.2s)
        x  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.3m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.8s)
        ok 5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.6s)
        1) [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
          Error: 共 2 項失敗
          取消／恢復後比對: 「我的訂單」的狀態 | expect(locator).toContainText(expected) failed | Locator: locator('.order-card').first().locator('.order-card-header') | Expected substring: "待付款" | Received string:    "實測活動-1b1c6e08已付款" | Timeout: 5000ms
          付款／恢復後比對: 「我的訂單」的狀態 | expect(locator).toContainText(expected) failed | Locator: locator('.order-card').first().locator('.order-card-header') | Expected substring: "待付款" | Received string:    "實測活動-1b1c6e08已付款" | Timeout: 5000ms
        1 failed
          [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應
        4 passed (5.1m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=332s
      git diff --stat -- src web/src: []
      ```
    - mutation 4：`ConfirmOrderHandler` 付款時每個品項多建立一張票（RBT-CONSIST-002）。兩個固定情境都停在 `Tickets` 列數；同一輔助函式中排在前面的「我的訂單」張數斷言已通過。
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Orders/ConfirmOrderHandler.cs --from 'i < item.Quantity; i++' --to 'i <= item.Quantity; i++' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        ok 1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.2m)
        ok 2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.6s)
        ok 3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        x  4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.7s)
        x  5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.8s)
        1) [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票
          Error: Paid 訂單在 Tickets 的實際列數
          expect(received).toBe(expected) // Object.is equality
          Expected: 2
          Received: 4
        2) [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款
          Error: Paid 訂單在 Tickets 的實際列數
          expect(received).toBe(expected) // Object.is equality
          Expected: 2
          Received: 4
        2 failed
          [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票
          [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款
        3 passed (5.0m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=346s
      git diff --stat -- src web/src: []
      ```
- [x] 3.2 其他 11 個操作（RBT-TIMEOUT-003／004／005）
  - 測試：design 決策 5 的表，每項寫死完整訊息，一次列出所有失敗項目；恢復後依訊息指示確認結果，並依 design 決策 5 的表逐項先取得後端實際狀態，再斷言畫面相同；11 項都必須執行到這個比對。
  - 測試：design 決策 5「其他 11 項未生效時再執行一次」，11 項逐一執行，每項都必須走到第二次執行並斷言成功、只生效一次；任一項沒有執行第二次即失敗。
  - 切換與審核主辦方的訊息會自動消失，須在出現當下記錄文字與時間；審核用「待審核清單也更新失敗」的那一則；建立場館以略過座位圖送出，座位圖用獨立的新增對話框。
  - mutation：`isUnknownResult` 不認前端逾時，輸出須逐項列出 11 個操作都失敗，證明每一項都有自己的斷言；`LoginPage.vue` 失敗後不解除送出中狀態，登入的第二次執行失敗（RBT-TIMEOUT-005）；`VenueListPage.vue` 的「座位數」多顯示 1，訊息斷言仍通過，只有建立座位圖的恢復後比對失敗（RBT-TIMEOUT-004）。分三次。
  - 紀錄（GREEN／mutation）：
    - 測試檔 `web/real-backend-tests/timeout-operations.spec.ts`。GREEN 見 3.1（同一次執行，RBT-TIMEOUT-003／004／005 兩個測試皆通過）。
    - mutation 1（`isUnknownResult` 不認前端逾時）見 3.1 的 mutation 1：RBT-TIMEOUT-003／004 的「訊息與時間」逐項列出建立活動、切換主辦方、登入、註冊、申請主辦方、建立票種、建立場館、建立座位圖、核銷、審核主辦方、實名登記共 11 項。RBT-TIMEOUT-005 用中斷請求（不是逾時），因此仍通過。
    - mutation 2：`LoginPage.vue` 失敗後不解除送出中狀態。RBT-TIMEOUT-005 失敗在「登入／第二次執行」（第一次中斷與顯示訊息已通過）。
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/LoginPage.vue --from 'submitting.value = false' --to 'submitting.value = true' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        x  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.5m)
        x  2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (11.9s)
        ok 3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.7s)
        ok 5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.5s)
        1) [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          Error: 共 1 項失敗
          登入／載入中狀態結束: expect(locator).toHaveCount(expected) failed | Locator:  locator('.el-loading-mask:visible, .el-button.is-loading:visible') | Expected: 0 | Received: 1 | Timeout:  45000ms
        2) [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次
          Error: 共 1 項失敗
          登入／第二次執行: locator.click: Timeout 10000ms exceeded.
        2 failed
          [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次
        3 passed (5.3m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=346s
      git diff --stat -- src web/src: []
      ```
    - mutation 3：`VenueListPage.vue` 的「座位數」多 1。只有建立座位圖的恢復後比對失敗，訊息斷言全部通過。
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/VenueListPage.vue --from 'formatCount(row.seatCount)' --to 'formatCount(row.seatCount + 1)' -- bash scripts/run-real-backend-tests.sh timeout
      Running 5 tests using 1 worker
        x  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.3m)
        x  2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (8.7s)
        ok 3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        ok 4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.7s)
        ok 5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.5s)
        1) [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          Error: 共 1 項失敗
          建立座位圖／恢復後比對: 「座位數」欄 | expect(locator).toHaveText(expected) failed | Locator:  locator('.venue-table .el-table__row').filter({ hasText: '實測場館-b152340d' }).locator('td').nth(2) | Expected: "0" | Received: "1" | Timeout:  5000ms
        2) [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次
          Error: 共 1 項失敗
          建立座位圖／第二次執行: 「座位數」欄 | expect(locator).toHaveText(expected) failed | Locator:  locator('.venue-table .el-table__row').filter({ hasText: '實測場館-def3dfd0' }).locator('td').nth(2) | Expected: "3" | Received: "4" | Timeout:  5000ms
        2 failed
          [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應
          [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次
        3 passed (5.1m)
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=330s
      git diff --stat -- src web/src: []
      ```
    - 開發期間發現並修正的測試不穩定：建立活動的場館下拉清單不分主辦方（含其他操作建立、尚無座位圖的場館），原本選第一項會選錯；改為以場館名稱指定後，RBT-TIMEOUT-005 重複 30 次沒有再出現建立活動的失敗。
    - 重複執行時另觀察到（產品行為，未修改）：`GET /api/captcha` 偶爾回 500，api log 為 `SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException`，該次開發環境 5798 次請求中 3 次；發生時註冊頁的按鈕停用，測試會失敗。30 次重複中另有 1 次「註冊／第二次執行」點擊逾時，推測同一原因，未確認。

## 4. 閘道 504

- [x] 4.1 下單、付款、取消（RBT-GATEWAY-001／002／003）
  - 測試：與 3.1 相同的暫停流程與恢復後比對，改用 `web`；斷言收到 504、完整訊息、沒有該操作的成功或失敗文字，以及 design 決策 5 的時間（量的是訊息出現的時間）。付款的兩種實際結果與閘道無關，由 3.1 驗證，不重複。
  - mutation：`isUnknownResult` 不認 504。
  - 紀錄（GREEN／mutation）：
    - 測試檔 `web/real-backend-tests/gateway-orders.spec.ts`。恢復後付款訂單仍為待付款（閘道逾時時後端沒有處理），出票比對會是空檢查，因此在同一頁再付款一次並斷言已付款、2 張、`Tickets` 2 列。
    - GREEN
      ```text
      $ bash scripts/run-real-backend-tests.sh gateway
      Running 1 test using 1 worker
      恢復後的訂單：Pending／出票 0、Pending／出票 0
        ok 1 [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504 (1.9m)
        1 passed (1.9m)
      exit=0 耗時=131s
      ```
    - mutation：`isUnknownResult` 不認 504
      ```text
      $ bash scripts/verify-test-evidence.sh mutate --file web/src/utils/errors.ts --from 'error.status === 502 || error.status === 504' --to 'error.status === 502' -- bash scripts/run-real-backend-tests.sh gateway
      Running 1 test using 1 worker
        x  1 [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504 (2.1m)
        1) [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504
          Error: 共 4 項失敗
          下單／訊息與時間: 40 秒內沒有出現「未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。」
          下單／畫面狀態: 載入結束後訊息仍在 | expect(locator).toBeVisible() failed | Locator: getByText('未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。') | Expected: visible | Timeout: 5000ms | Error: element(s) not found
          付款／訊息與時間: 65 秒內沒有出現「未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。」
          取消／訊息與時間: 65 秒內沒有出現「未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。」
        1 failed
          [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504
      失敗的步驟：執行測試
      結果：測試如預期失敗
      mutate exit=0 耗時=152s
      git diff --stat -- src web/src: []
      ```

## 5. 重新查詢期間

- [x] 5.1 時序控制與遮罩實測
  - 實作：design 決策 6 的扣住、放行、丟棄；超過 25 秒時以「時序問題」失敗；不提供改寫回應的功能。
  - 驗證：首次與重試兩套順序各以一個最小流程做到訊息在頂端且加入排隊畫面出現；以真實滑鼠座標點擊「加入排隊」與關閉鈕各一次，記錄是否有反應。
  - TDD：N/A（測試用程式）。
  - 紀錄（含遮罩實測結果）：
    - 實作：`web/real-backend-tests/support/requestControl.ts`（扣住、放行、丟棄；送達後端前中斷沿用 `abortFirstRequest`；從最早扣住的 GET 起超過 25 秒以「時序問題」失敗；沒有改寫回應的功能）。
    - 遮罩實測：暫時的 `reload-probe.spec.ts`（實測後刪除）跑首次與重試兩套順序到訊息在頂端、加入排隊畫面出現，座位請求仍扣住時以 `page.mouse.click` 點元件中心。兩套結果相同，遮罩蓋住兩個按鈕，點擊沒有反應：
    ```text
    $ bash scripts/run-real-backend-tests.sh reload
    首次 遮罩可見=1 加入鈕可用=true
    首次 加入排隊：座標(496,364) 最上層元素 class=「el-loading-mask el-loading-fade-enter-active el-loading-fade-enter-to」 送出加入請求=0
    首次 關閉鈕：座標(1156,76) 最上層元素 class=「el-loading-mask」 頂端訊息剩=1
      ok 1 [reload] › real-backend-tests\reload-probe.spec.ts:16:3 › probe 首次 (46.5s)
    重試 遮罩可見=1 加入鈕可用=true
    重試 加入排隊：座標(496,397) 最上層元素 class=「el-loading-mask el-loading-fade-enter-active el-loading-fade-enter-to」 送出加入請求=0
    重試 關閉鈕：座標(1156,109) 最上層元素 class=「el-loading-mask」 頂端訊息剩=1
      ok 2 [reload] › real-backend-tests\reload-probe.spec.ts:16:3 › probe 重試 (45.1s)
      2 passed (1.5m)
    ```
    - 因此決策 7 的假設成立，變體以鍵盤送出加入排隊、以 `dispatchEvent` 觸發關閉鈕。
- [x] 5.2 重新加入排隊（RBT-RELOAD-001：025-a～c）
  - 測試：025-c 斷言「沒有提示訊息」前，先離開活動頁、放行或中斷座位請求，待目的頁標題可見且載入結束後再等 2 秒。
  - mutation：`resolveUnknownOrderByJoining` 不作用。
  - 紀錄（GREEN／mutation）：
    - GREEN（5.2～5.5 共用同一次執行，四個測試各含該組全部變體）：
    ```text
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.6s)
      ok 2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (53.4s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      ok 4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.1s)
      4 passed (4.4m)
    exit=0 耗時=293s
    ```
    - mutation（讓函式一律提早返回；單純刪成 `return` 會使變數未被讀取而建置失敗，exit=2，不算證據）：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'if (submittedOrderCount !== submittedOrderCountAtJoin) return' --to 'if (submittedOrderCount !== submittedOrderCountAtJoin || submittedOrderCount >= 0) return' -- bash scripts/run-real-backend-tests.sh reload
    mutation: if (submittedOrderCount !== submittedOrderCountAtJoin) return -> if (submittedOrderCount !== submittedOrderCountAtJoin || submittedOrderCount >= 0) return
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      x  1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (57.6s)
      ok 2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (54.4s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      x  4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (53.9s)
        Error: 共 3 項失敗
        025-c: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        025-b: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        025-a: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        Error: 共 3 項失敗
        028-b: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        028-a: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        028-c: 結帳列訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.checkout-bar .action-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
      2 failed
        [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025）
        [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028）
      2 passed (4.6m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=299s
    git diff --stat -- src web/src: []
    ```
- [x] 5.3 關閉訊息（RBT-RELOAD-002：026-a～d）
  - 測試：026-c 的否定斷言同 5.2。026-a、026-d 的下一筆請求在送達後端前中斷，座位仍可買，重新載入不會移除選擇，訊息只能來自這一筆的結果不明。
  - mutation：`dismissPageError` 不設定 `isUnknownReminderDismissed`（026-b、c、d 失敗）；`handleUnknownOrderResult` 不重設它（026-d 的下一筆訊息沒有出現），分兩次。
  - 紀錄（GREEN／mutation）：
    - GREEN：見 5.2（`RBT-RELOAD-002` 通過）。
    - mutation 一，`dismissPageError` 不設定旗標（026-b、c、d 失敗）：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'isUnknownReminderDismissed = true' --to '' -- bash scripts/run-real-backend-tests.sh reload
    mutation: isUnknownReminderDismissed = true ->
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.5s)
      x  2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (55.4s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      ok 4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.4s)
        Error: 共 3 項失敗
        026-c: 提示訊息 | expect(locator).toHaveCount(expected) failed | Locator:  locator('.el-message') | Expected: 0 | Received: 1 | Timeout:  5000ms
        026-b: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 1 | Array [ | -   "載入活動資訊失敗", | +   "載入活動資訊失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | ]
        026-d: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
      1 failed
        [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026）
      3 passed (4.5m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=286s
    git diff --stat -- src web/src: []
    ```
    - mutation 二，`handleUnknownOrderResult` 不重設旗標（只有 026-d 失敗）：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from $'isUnknownReminderDismissed = false\r\n  isAdmissionUsedByOrder = true' --to 'isAdmissionUsedByOrder = true' -- bash scripts/run-real-backend-tests.sh reload
    mutation: isUnknownReminderDismissed = false
      isAdmissionUsedByOrder = true -> isAdmissionUsedByOrder = true
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.5s)
      x  2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (58.4s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      ok 4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.8s)
        Error: 共 1 項失敗
        026-d: 結帳列訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.checkout-bar .action-error .el-alert__title') | Timeout: 5000ms | - Expected  - 3 | + Received  + 1 | - Array [ | -   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | - ] | + Array []
      1 failed
        [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026）
      3 passed (4.6m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=302s
    git diff --stat -- src web/src: []
    ```
- [x] 5.4 結帳列又出現（RBT-RELOAD-003：027-a～c）
  - mutation：`showCheckoutMessage` 移回結帳列時不從頂端移除。
  - 紀錄（GREEN／mutation）：
    - GREEN：見 5.2（`RBT-RELOAD-003` 通過）。
    - mutation（移回結帳列時不從頂端移除；028-c、d 走同一行，一併失敗）：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "if (retained !== '') errorMessage.value = errorMessage.value.replace(retained, '').trim()" --to 'void retained' -- bash scripts/run-real-backend-tests.sh reload
    mutation: if (retained !== '') errorMessage.value = errorMessage.value.replace(retained, '').trim() -> void retained
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.4s)
      ok 2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (53.5s)
      x  3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      x  4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (53.0s)
        Error: 共 3 項失敗
        027-c: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        027-b: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 1 | Array [ | -   "載入活動資訊失敗", | +   "載入活動資訊失敗 未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | ]
        027-a: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        Error: 共 2 項失敗
        028-d: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        028-c: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
      2 failed
        [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027）
        [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028）
      2 passed (4.6m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=289s
    git diff --stat -- src web/src: []
    ```
- [x] 5.5 加入排隊結果不明（RBT-RELOAD-004：028-a～d）
  - 測試：028-d 的下一筆請求在送達後端前中斷，先確認重新載入的排隊查詢已結束且仍為已入場，再丟棄加入的回應；否則以時序問題失敗。
  - mutation：`resolveUnknownOrderIfJoined` 不作用；加入確認時連下一筆的訊息也移除，分兩次。
  - 紀錄（GREEN／mutation）：
    - GREEN：見 5.2（`RBT-RELOAD-004` 通過）。
    - mutation 一，`resolveUnknownOrderIfJoined` 不作用：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "if (!status.queueModeEnabled || status.status === 'Waiting' || status.status === 'Admitted') resolveUnknownOrderByJoining()" --to '' -- bash scripts/run-real-backend-tests.sh reload
    mutation: if (!status.queueModeEnabled || status.status === 'Waiting' || status.status === 'Admitted') resolveUnknownOrderByJoining() ->
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.5s)
      ok 2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (55.0s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      x  4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (53.9s)
        Error: 共 3 項失敗
        028-b: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        028-a: 頂端訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.page-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
        028-c: 結帳列訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.checkout-bar .action-error .el-alert__title') | Timeout: 5000ms | - Expected  - 1 | + Received  + 3 | - Array [] | + Array [ | +   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | + ]
      1 failed
        [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028）
      3 passed (4.5m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=300s
    git diff --stat -- src web/src: []
    ```
    - mutation 二，加入確認時連下一筆的訊息也移除：
    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'if (submittedOrderCount !== submittedOrderCountAtJoin) return' --to 'void submittedOrderCountAtJoin' -- bash scripts/run-real-backend-tests.sh reload
    mutation: if (submittedOrderCount !== submittedOrderCountAtJoin) return -> void submittedOrderCountAtJoin
    $ bash scripts/run-real-backend-tests.sh reload
    Running 4 tests using 1 worker
      ok 1 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (55.6s)
      ok 2 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (54.9s)
      ok 3 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
      x  4 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (56.4s)
        Error: 共 1 項失敗
        028-d: 結帳列訊息 | expect(locator).toHaveText(expected) failed | Locator: locator('.checkout-bar .action-error .el-alert__title') | Timeout: 5000ms | - Expected  - 3 | + Received  + 1 | - Array [ | -   "未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。", | - ] | + Array []
      1 failed
        [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028）
      3 passed (4.6m)
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=303s
    git diff --stat -- src web/src: []
    ```
    - 備註：較早一輪的 m53a、m54 各有一個不相干變體（028-a、025-a）因 `GET /api/captcha 回應 500 InternalServerError` 失敗，上列兩項為重跑後的結果；其他輸出沒有出現 500。

## 6. 海報下架

- [x] 6.1 下架與恢復（RBT-POSTER-001／002）
  - 測試：design 決策 8；列表與詳情都檢查，對照活動的海報全程都在。
  - 列表與詳情的斷言獨立收集，一處失敗仍檢查另一處。斷言「不顯示海報」前，先確認該活動的標題可見且載入結束。
  - mutation：`GetEventsHandler` 下架時仍回傳海報網址（詳情取自同一份列表，只有這一處判斷），輸出須分別列出列表與詳情都失敗；`Event` 恢復海報時不清除下架時間，POSTER-002 失敗。分兩次。
  - 紀錄（GREEN／mutation）：完成（2026-12-30）。測試在 `web/real-backend-tests/poster.spec.ts`；`support/apiClient.ts` 的 `createEvent` 多一個選填的 `startAtUtc`（活動列表一頁 20 筆、依開始時間排序，四組一起跑時其他種子活動較多，海報活動的開始時間需較早才會在第一頁）。列表、詳情各用一個未登入的頁面同時輪詢、各自記錄失敗；每次觀察前先確認標題可見且 `el-loading-mask` 消失，對照活動的海報每次都斷言可見。

    ```text
    $ bash scripts/run-real-backend-tests.sh poster
    下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
    恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
      ok 1 [poster] › real-backend-tests\poster.spec.ts:56:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (6.8s)
      1 passed (7.7s)
    ```

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from 'e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e),' --to 'PosterPublicUrl.Resolve(e),' -- bash scripts/run-real-backend-tests.sh poster
      x  1 [poster] › real-backend-tests\poster.spec.ts:56:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (39.8s)
        Error: 共 2 項失敗
        下架後（RBT-POSTER-001）：活動列表: 按下確認 35 秒後海報仍顯示中
        下架後（RBT-POSTER-001）：活動詳情: 按下確認 35 秒後海報仍顯示中
    結果：測試如預期失敗
    mutate exit=0 耗時=92s
    git diff --stat -- src web/src: []
    ```

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/Event.cs --from 'PosterTakenDownAtUtc = null;' --to '_ = restoredAtUtc;' -- bash scripts/run-real-backend-tests.sh poster
    下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
      x  1 [poster] › real-backend-tests\poster.spec.ts:56:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (40.2s)
        Error: 共 2 項失敗
        恢復後（RBT-POSTER-002）：活動詳情: 按下確認 35 秒後海報仍未顯示
        恢復後（RBT-POSTER-002）：活動列表: 按下確認 35 秒後海報仍未顯示
    失敗的步驟：執行測試
    結果：測試如預期失敗
    mutate exit=0 耗時=94s
    git diff --stat -- src web/src: []
    ```

  - 審查後補強（2026-12-30）：`waitForPoster` 原本在期限前開始、期限後才讀到符合的結果時仍會通過，改為讀到符合後也比對期限。以同一個暫時改動（期限改為 1 毫秒）在修正前後各跑一次。

    RED（修改 `waitForPoster` 前，逾期仍通過）：

    ```text
    $ bash scripts/verify-test-evidence.sh mutate --file web/real-backend-tests/poster.spec.ts --from 'VISIBLE_WITHIN_MILLISECONDS = 35_000' --to 'VISIBLE_WITHIN_MILLISECONDS = 1' -- bash scripts/run-real-backend-tests.sh poster
    下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
    恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
      ok 1 [poster] › real-backend-tests\poster.spec.ts:56:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (7.5s)
      1 passed (8.3s)
    結果：測試仍通過，證據不成立
    exit=1
    ```

    修正後，同一指令：

    ```text
      x  1 [poster] › real-backend-tests\poster.spec.ts:61:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (4.6s)
        Error: 共 2 項失敗
        下架後（RBT-POSTER-001）：活動列表: 海報隱藏時已超過 0.001 秒的期限（多 515 毫秒）
        下架後（RBT-POSTER-001）：活動詳情: 海報隱藏時已超過 0.001 秒的期限（多 883 毫秒）
      1 failed
    結果：測試如預期失敗
    exit=0
    ```

    GREEN（期限還原為 35 秒）：

    ```text
    $ bash scripts/run-real-backend-tests.sh poster
    下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
    恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
      ok 1 [poster] › real-backend-tests\poster.spec.ts:61:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (6.5s)
      1 passed (7.3s)
    exit=0
    ```

## 7. 文件與收尾

- [x] 7.1 README 說明用途、指令、所需時間（以實測填寫）、前置需求與清除方式；在既有測試段落標明不進 CI
  - TDD：N/A（文件）。驗證：照 README 從頭執行一次；`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：完成（2026-12-30）。README 新增「真實後端瀏覽器測試（不進 CI，需手動執行）」。照 README 的指令（`bash scripts/run-real-backend-tests.sh`）執行的結果見 7.3；本機的映像與 `node_modules` 事先已備妥，未驗證全新機器上的第一次建置。清除指令以絕對路徑的相同指令在 7.3 實際用過一次，全部成功。
    ```text
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```
- [x] 7.2 更新來源待辦：四個項目依實測結果勾選並附日期與指令，沒有涵蓋的部分保留（包含取消訂單「實際已生效」「實際未生效」沒有各自的固定情境，只驗證恢復後一致）；5.1 確認遮罩擋住時，新增產品待辦
  - TDD：N/A（文件）。驗證：待辦的每一步都能對應到測試或「未涵蓋」；`bash scripts/check-doc-paths.sh` 通過。
  - 紀錄：完成（2026-12-30）。`docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的「真實測試」四項已勾選，各附日期、指令與情境編號：
    - 下單、付款、取消結果不明：`timeout`、`reload` 兩組。未涵蓋：下單與取消的「實際已生效」「實際未生效」沒有各自的固定情境（下單同樣沒有，不只取消）。
    - 閘道逾時（504）：`gateway` 組，對拋棄式環境的 `api`（原步驟寫開發環境）。
    - 其他 11 項操作：`timeout` 組。未涵蓋：審核的駁回與停權、建立場館後第二段座位圖失敗、相機掃描。
    - 海報下架：`poster` 組。未涵蓋：下架／恢復請求本身結果不明、下架後圖檔 404、外站海報下載。
  - 新增產品待辦 `docs/todo/2026-12-30-reload-mask-blocks-actions-todo.md`（依 5.1 實測，未決定修法）。
    ```text
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    ```
- [x] 7.3 全部四組連續執行兩次都通過，結束後沒有殘留容器、網路與資料卷，開發環境以 2.1 的方式前後比對不變；另在後端真的處於暫停時按 Ctrl+C 一次，結束碼非 0 且同樣沒有殘留（RBT-CLEAN-001）；輸出逐項列出每個測試的名稱與成敗（RBT-ENV-001、RBT-RUN-001）
  - TDD：N/A（整體驗證）。
  - 紀錄：完成（2026-12-30）。
    - 自我測試（中斷清除修正之後）：
      ```text
      $ bash scripts/tests/run-real-backend-tests.test.sh
      PASS 352 項
      run-real-backend-tests exit=0 耗時=37s
      $ bash scripts/tests/real-backend-playwright-config.test.sh
      全部通過
      real-backend-playwright-config exit=0 耗時=6s
      ```
    - 全部四組的完整執行（每次結束後容器、網路、資料卷、鎖容器皆無殘留，產物目錄不存在）。失敗的四次都是 `GET /api/captcha 回應 500`（產品既有問題，見 `docs/todo/2026-12-30-captcha-zero-length-line-todo.md`），沒有加重試，整次重跑：

      | 次 | 結束碼 | 秒 | 通過 | 失敗的測試 |
      | --- | --- | --- | --- | --- |
      | 1 | 1 | 574 | 10／11 | RBT-TIMEOUT-003／004（種子資料取驗證碼 500） |
      | 2 | 0 | 703 | 11／11 | |
      | 3 | 1 | 704 | 10／11 | RBT-RELOAD-002 的 026-d（驗證碼 500） |
      | 4 | 1 | 570 | 10／11 | RBT-TIMEOUT-003／004（驗證碼 500） |
      | 5 | 0 | 700 | 11／11 | |
      | 6 | 0 | 697 | 11／11 | |
      | 中斷清除修正 | | | | |
      | 7 | 1 | 696 | 10／11 | RBT-POSTER-001／002（驗證碼 500） |
      | 8 | 0 | 703 | 11／11 | |
      | 9 | 0 | 704 | 11／11 | |

      修正前第 5、6 次、修正後第 8、9 次各為連續兩次通過。第 9 次輸出：
      ```text
      Running 11 tests using 1 worker
        ok  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.2m)
        ok  2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.8s)
        ok  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.3m)
        ok  4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (14.0s)
        ok  5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.7s)
      恢復後的訂單：Pending／出票 0、Pending／出票 0
        ok  6 [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504 (1.9m)
        ok  7 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (52.8s)
        ok  8 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (55.8s)
        ok  9 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
        ok 10 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.8s)
      下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
      恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
        ok 11 [poster] › real-backend-tests\poster.spec.ts:56:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (4.7s)
        11 passed (11.4m)
      ```
    - 審查後重跑（2026-12-30，海報期限與 `reloadScenario.ts` 下單回應斷言修改之後，即最終版本）：全部四組連續兩次，中間沒有其他執行。`reloadScenario.ts` 原本以不等待的 promise 丟棄下單回應，現在等到後端回應並斷言是 `QueueAdmissionRequired`（停售情境為 `SalesClosed`）後才丟棄。

      殘留查詢（`docker ps -aq`、`docker network ls -q`、`docker volume ls -q` 各以 `label=com.docker.compose.project=projectc-real-backend` 過濾，鎖以 `name=projectc-real-backend-lock` 過濾）的輸出附在每次之後。

      第 1 次（2026-12-30 21:46:31 開始）：
      ```text
      $ bash scripts/run-real-backend-tests.sh
      Running 11 tests using 1 worker
        ok  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.2m)
        ok  2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.9s)
        ok  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        ok  4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.8s)
        ok  5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.6s)
      恢復後的訂單：Pending／出票 0、Pending／出票 0
        ok  6 [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504 (1.9m)
        ok  7 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (52.6s)
        ok  8 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (55.1s)
        ok  9 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
        ok 10 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.7s)
      下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
      恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
        ok 11 [poster] › real-backend-tests\poster.spec.ts:61:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (5.7s)
        11 passed (11.4m)
      exit=0 耗時=701s end 2026-12-30 21:58:12
      containers=[]
      networks=[]
      volumes=[]
      lock=[]
      results_dir=none
      ```

      第 2 次（2026-12-30 21:58:13 開始）：
      ```text
      $ bash scripts/run-real-backend-tests.sh
      Running 11 tests using 1 worker
        ok  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (2.2m)
        ok  2 [timeout] › real-backend-tests\timeout-operations.spec.ts:57:1 › RBT-TIMEOUT-005 請求沒有送達後端時可再執行一次 (6.8s)
        ok  3 [timeout] › real-backend-tests\timeout-orders.spec.ts:21:1 › RBT-TIMEOUT-001／002、RBT-CONSIST-001 下單、付款、取消時後端停止回應 (2.2m)
        ok  4 [timeout] › real-backend-tests\timeout-orders.spec.ts:34:1 › RBT-CONSIST-002 付款請求沒有送達後端，再付款一次只出一次票 (13.8s)
        ok  5 [timeout] › real-backend-tests\timeout-orders.spec.ts:54:1 › RBT-CONSIST-002 付款已生效但沒收到回應，重新開啟訂單為已付款 (7.6s)
      恢復後的訂單：Pending／出票 0、Pending／出票 0
        ok  6 [gateway] › real-backend-tests\gateway-orders.spec.ts:13:1 › RBT-GATEWAY-001／002／003 下單、付款、取消收到 504 (1.9m)
        ok  7 [reload] › real-backend-tests\reload.spec.ts:72:1 › RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025） (53.2s)
        ok  8 [reload] › real-backend-tests\reload.spec.ts:96:1 › RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026） (55.5s)
        ok  9 [reload] › real-backend-tests\reload.spec.ts:155:1 › RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027） (1.8m)
        ok 10 [reload] › real-backend-tests\reload.spec.ts:196:1 › RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028） (51.8s)
      下架後（RBT-POSTER-001）：兩處都符合，距按下確認 1 秒
      恢復後（RBT-POSTER-002）：兩處都符合，距按下確認 1 秒
        ok 11 [poster] › real-backend-tests\poster.spec.ts:61:1 › RBT-POSTER-001／002 海報下架後隱藏、恢復後重現 (4.5s)
        11 passed (11.4m)
      exit=0 耗時=703s end 2026-12-30 22:09:56
      containers=[]
      networks=[]
      volumes=[]
      lock=[]
      results_dir=none
      ```

      開發環境以 2.1 的快照腳本在兩次執行的前後各取一次：
      ```text
      $ diff snap-before.txt snap-after.txt
      diff exit=0
      ```
      `projectc-api-1` 在這兩份快照中都是 `exited`：它在 21:36（上面「第 9 次之後」的快照與這次重跑之間，沒有執行真實後端測試時）因 `dotnet watch` 輪詢檔案時拋出 `IOException: Cannot allocate memory` 而結束，結束碼 134。
    - 中斷：Windows 上以 PowerShell 另開一個隱藏的主控台執行腳本（`timeout` 組），`docker ps` 顯示 `api` 為 `Paused` 後，附掛到該主控台送出 `GenerateConsoleCtrlEvent(CTRL_C_EVENT)`，即鍵盤 Ctrl+C 所產生的同一種主控台事件（不是實體按鍵，也不是 `kill -INT`）。按一次：
      ```text
      20:54:10 started pid=69176
      20:54:36 paused: projectc-real-backend-api-1 Up 15 seconds (Paused)
      20:54:37 CTRL_C_EVENT sent=True
      20:54:39 wrapper exited; script exit=130
      已中斷（步驟：執行測試）
        x  1 [timeout] › real-backend-tests\timeout-operations.spec.ts:33:1 › RBT-TIMEOUT-003／004 其他操作送出時後端停止回應 (11.0s)
        1 interrupted
        4 did not run
      containers=[]
      networks=[]
      volumes=[]
      results_dir=none
      ```
    - 清除中再按一次（修正前）：原生的 `docker.exe` 不受 bash `trap ''` 保護，`compose down` 被中斷，環境與鎖殘留；腳本仍以 130 結束並印出清除指令，照該指令清除成功。
      ```text
      20:55:23 CTRL_C_EVENT sent=True
      20:55:24 cleanup in progress
      20:55:24 CTRL_C_EVENT sent=True
      20:55:24 wrapper exited; script exit=130
       Container projectc-real-backend-web-direct-1 Error Error while Stopping
       Container projectc-real-backend-web-1 Error Error while Stopping
      錯誤：清除測試環境失敗。
      containers=[projectc-real-backend-web-direct-1 projectc-real-backend-web-1 projectc-real-backend-api-1 projectc-real-backend-redis-1 projectc-real-backend-db-1 projectc-real-backend-lock ]
      networks=[projectc-real-backend_default ]
      ```
      修正：`remove_environment` 的 `compose down` 失敗時重做一次。自我測試新增 `cleanup_retries_interrupted_down`。
      ```text
      RED（修改腳本前）
      FAIL: cleanup_retries_interrupted_down：呼叫順序 ^rm .*real-backend-test-results 在 ^docker container rm -v lock-id-123$ 之前（結束碼 1）
      FAIL: cleanup_retries_interrupted_down：鎖已移除（結束碼 1）
      PASS 350 項
        2 failed
      GREEN
      PASS 352 項
      ```
      修正後以同樣方式按兩次：
      ```text
      20:57:51 CTRL_C_EVENT sent=True
      20:57:51 cleanup in progress
      20:57:52 CTRL_C_EVENT sent=True
      20:57:53 wrapper exited; script exit=130
       Container projectc-real-backend-web-direct-1 Error Error while Stopping
       Container projectc-real-backend-web-1 Error Error while Stopping
       ...（第二次 down）
       Network projectc-real-backend_default Removed
      containers=[]
      networks=[]
      volumes=[]
      results_dir=none
      ```
      限制：只重做一次，清除中按第三次仍可能殘留（會印出清除指令、鎖保留）。
    - 開發環境：以 2.1 的快照腳本在第 1 次執行前（19:47）與第 9 次之後（21:33）各取一次。
      ```text
      $ diff snap-before.txt snap-after.txt
      （無輸出，diff exit=0：容器 ID、啟動時間、RestartCount、暫停狀態、projectc_default 成員、各資料表筆數與異動累計數皆相同，測試網域會員 0 筆）
      ```
    - 靜態檢查：
      ```text
      $ npm --prefix web run lint    → eslint . ，exit=0
      $ npm --prefix web run build   → ✓ built，exit=0
      $ openspec validate real-backend-timeout-tests
      Change 'real-backend-timeout-tests' is valid
      $ git diff --stat -- src web/src
      （無輸出）
      ```
- [x] 7.4 hardener 最終檢查：執行腳本與環境控制程式的參數檢查、失敗與中斷路徑、逾時、輸出遮蔽
  - 紀錄：完成（2026-12-30）。依 `.claude/skills/hardener/SKILL.md` 中適用的項目（參數驗證、失敗與中斷路徑、逾時、例外邊界、輸出遮蔽）檢查 `scripts/run-real-backend-tests.sh` 與 `web/real-backend-tests/support/`。
    - 修改一處：`REAL_BACKEND_READY_TIMEOUT_SECONDS` 原本沒有檢查。`0` 會照常執行整輪並回報成功（替代指令下第一次探測就就緒），`abc` 在建置、migration、啟動服務之後才以 `abc: unbound variable` 中止。改為建立任何資源前檢查是否為正整數。

    RED（修改腳本前）：

    ```text
    $ bash scripts/tests/run-real-backend-tests.test.sh
    FAIL: ready_timeout_is_zero：以非 0 結束（結束碼 0）
    FAIL: ready_timeout_is_zero：沒有呼叫 container create（結束碼 0）
    FAIL: ready_timeout_is_zero：沒有呼叫 compose（結束碼 0）
    FAIL: ready_timeout_is_zero：沒有刪除產物目錄（結束碼 0）
    FAIL: ready_timeout_is_zero：輸出含「REAL_BACKEND_READY_TIMEOUT_SECONDS 必須是正整數」（結束碼 0）
    FAIL: ready_timeout_not_a_number：沒有呼叫 container create（結束碼 1）
        | …/project/scripts/run-real-backend-tests.sh: line 175: abc: unbound variable
    FAIL: ready_timeout_not_a_number：沒有呼叫 compose（結束碼 1）
    FAIL: ready_timeout_not_a_number：沒有刪除產物目錄（結束碼 1）
    FAIL: ready_timeout_not_a_number：輸出含「REAL_BACKEND_READY_TIMEOUT_SECONDS 必須是正整數」（結束碼 1）
    PASS 336 項
      9 failed
    exit=1
    ```

    GREEN（重構 N/A）：

    ```text
    $ bash scripts/tests/run-real-backend-tests.test.sh
    PASS 345 項
    exit=0
    ```

    - 兩個原本未實測的分支，用暫時程式（本機假伺服器與 Chromium，不啟動容器）各觸發一次，跑完已刪除：

    ```text
    $ node --experimental-strip-types node_modules/.tmp/hardener-probe.mjs
    時鐘偏移 0 秒: 沒有丟出錯誤
    時鐘偏移 10 秒: 時序問題：伺服器時鐘與主機相差約 10 秒（上限 2 秒）
    時鐘偏移 -10 秒: 時序問題：伺服器時鐘與主機相差約 -10 秒（上限 2 秒）
    扣住 26 秒後 release: 時序問題：請求已扣住 26 秒（上限 25 秒）
    扣住 26 秒後 abort: 時序問題：請求已扣住 26 秒（上限 25 秒）
    exit=0
    ```

    - 其他項目確認過、未改：組別只接受固定清單；清除失敗保留鎖、拒絕時不動別次環境（自我測試涵蓋）；機密只經環境變數；資料庫查詢條件限 GUID 且唯讀；`docker compose` 的 build／migration／up 沒有逾時，執行者可中斷並走清除流程。`withApiPaused` 若 `unpause` 本身失敗，該錯誤會取代原本的測試錯誤（整次仍失敗、腳本清除時再 unpause 一次），只影響診斷訊息，未改。

## Workflow follow-up

- 送審前靜態檢查：架構測試、`openspec validate`、`check-doc-paths.sh`、lint、build。
- `strict-reviewer` 與對抗式審查。
  - 第 1 輪（2026-12-30，審未提交的變更，基準 `7b7182b`）：`strict-reviewer` FAIL，兩項：7.3 缺少連續兩次執行的完整原文；`waitForPoster` 逾期仍會通過。修正見 6.1、7.3。
  - 第 2 輪（同基準）：`strict-reviewer` PASS；對抗式審查 PASS，並實跑 `gateway` 一組（結束碼 0，1 passed，無殘留）。
  - 未處理的 warning：中斷落在建立鎖的瞬間時鎖會殘留，且當下沒有提示（下次執行會被拒絕並印出清除指令）；清除後保留 `projectc-real-backend/*:test` 映像；從另一個 checkout 執行時，提示的產物目錄是目前 checkout 的路徑；025-c、026-c「離開後沒有提示訊息」與「80 秒時仍是處理中」沒有對應的 mutation。
- commit、歸檔、合併依使用者指示。
