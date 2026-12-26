每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證；證據貼原文。前端測試命令：`docker compose exec -T web npx vitest run <測試檔>`，GREEN 條件為該檔全數通過。

- [x] 1.1 CSP 的 `img-src`（ESH-005、ESH-014；ESH-006 行為不變，沿用 edge-security-headers 歸檔時的瀏覽器驗證，理由見 design.md 決策 5）
  - 先改 `scripts/verify-edge-headers.sh`：更新預期值，並新增 ESH-014 斷言（從回應標頭拆出各指令，檢查 `img-src` 含 `https:`、不含 `http:` 與 `*`，其他指令都不含 `https:`、`http:`、`*`；拆解時不可讓 `*` 被 shell 展開；沒有 CSP 標頭時判定 FAIL）；執行取得 RED（各路徑 CSP 比對與 `img-src` 含 `https:` 為 FAIL），再改 `deploy/nginx/security-headers.conf`，重跑全部 PASS。
  - 還原驗證：用 `verify-test-evidence.sh restore` 還原 `deploy/nginx/security-headers.conf`，另用 `mutate` 一次一個改動：`script-src` 加上 `https:`、`img-src` 加上 `http:`、`img-src` 加上 `*`；每次的 ESH-014 斷言都須 FAIL。它不認得此腳本的輸出，結束碼會是 2，改以完整輸出中的 `FAIL [...]` 行為證據並註明原因；結束後以 `git diff` 確認設定檔已還原，再重跑一次腳本全部 PASS。
  - 紀錄（RED／GREEN／還原驗證）：

    RED（改設定前，`bash scripts/verify-edge-headers.sh`；略去 PASS 行）：

    ```
    FAIL [ESH-001/005] http://127.0.0.1:1159/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-002/005] http://127.0.0.1:1159/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-004] http://127.0.0.1:1159/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003/005] http://127.0.0.1:1159/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:1159/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:1159/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-014] http://127.0.0.1:1159/ 的 img-src 沒有 https:
    FAIL [ESH-014] http://127.0.0.1:1159/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 沒有 https:
    FAIL [ESH-014] http://127.0.0.1:1159/api/ok 的 img-src 沒有 https:

    結果：PASS 18、FAIL 9
    exit=1
    ```

    GREEN（改設定後，`bash scripts/verify-edge-headers.sh`）：

    ```
    結果：PASS 27、FAIL 0
    exit=0
    ```

    還原驗證。腳本不認得 `verify-edge-headers.sh` 的輸出，所以各次回報「沒有測試失敗摘要」、結束碼 2；以輸出中的 `FAIL [...]` 行為證據（略去 PASS 行）。第一次 restore 的 `git stash pop` 因同時有其他 git 操作而失敗，工作樹經使用者核准後由主 session 復原；以下為復原後重跑的結果。

    `bash scripts/verify-test-evidence.sh restore --path deploy/nginx/security-headers.conf -- bash scripts/verify-edge-headers.sh`（exit=2）：

    ```
    $ git stash push -u -- deploy/nginx/security-headers.conf
    Saved working directory and index state WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ git stash list
    stash@{0}: WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ bash scripts/verify-edge-headers.sh
    FAIL [ESH-001/005] http://127.0.0.1:2877/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-002/005] http://127.0.0.1:2877/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-004] http://127.0.0.1:2877/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003/005] http://127.0.0.1:2877/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:2877/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:2877/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-014] http://127.0.0.1:2877/ 的 img-src 沒有 https:
    FAIL [ESH-014] http://127.0.0.1:2877/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 沒有 https:
    FAIL [ESH-014] http://127.0.0.1:2877/api/ok 的 img-src 沒有 https:

    結果：PASS 18、FAIL 9
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    $ git stash pop
    On branch feature/external-poster-images
    Changes not staged for commit:
      (use "git add <file>..." to update what will be committed)
      (use "git restore <file>..." to discard changes in working directory)
    	modified:   deploy/nginx/security-headers.conf
    	modified:   scripts/verify-edge-headers.sh
    	modified:   web/src/pages/admin/EventCreatePage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventListPage.test.ts

    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (cf2c3e5f296facdb64302fbadfb28c2e492b7caa)
    ```

    `bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "script-src 'self';" --to "script-src 'self' https:;" -- bash scripts/verify-edge-headers.sh`（exit=2）：

    ```
    mutation: script-src 'self'; -> script-src 'self' https:;
    $ bash scripts/verify-edge-headers.sh
    FAIL [ESH-001/005] http://127.0.0.1:6539/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-002/005] http://127.0.0.1:6539/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-004] http://127.0.0.1:6539/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003/005] http://127.0.0.1:6539/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:6539/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:6539/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self' https:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-014] http://127.0.0.1:6539/ 的 script-src 不應含 https:
    FAIL [ESH-014] http://127.0.0.1:6539/assets/RedemptionScannerPage-DuDr3aDd.js 的 script-src 不應含 https:
    FAIL [ESH-014] http://127.0.0.1:6539/api/ok 的 script-src 不應含 https:

    結果：PASS 18、FAIL 9
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

    `bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "blob: https:;" --to "blob: https: http:;" -- bash scripts/verify-edge-headers.sh`（exit=2）：

    ```
    mutation: blob: https:; -> blob: https: http:;
    $ bash scripts/verify-edge-headers.sh
    FAIL [ESH-001/005] http://127.0.0.1:12651/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-002/005] http://127.0.0.1:12651/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-004] http://127.0.0.1:12651/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003/005] http://127.0.0.1:12651/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:12651/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:12651/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-014] http://127.0.0.1:12651/ 的 img-src 不應含 http:
    FAIL [ESH-014] http://127.0.0.1:12651/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 不應含 http:
    FAIL [ESH-014] http://127.0.0.1:12651/api/ok 的 img-src 不應含 http:

    結果：PASS 18、FAIL 9
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

    `bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "blob: https:;" --to "blob: https: *;" -- bash scripts/verify-edge-headers.sh`（exit=2）：

    ```
    mutation: blob: https:; -> blob: https: *;
    $ bash scripts/verify-edge-headers.sh
    FAIL [ESH-001/005] http://127.0.0.1:10725/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-002/005] http://127.0.0.1:10725/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-004] http://127.0.0.1:10725/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003/005] http://127.0.0.1:10725/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:10725/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-003] http://127.0.0.1:10725/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: *; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
    FAIL [ESH-014] http://127.0.0.1:10725/ 的 img-src 不應含 *
    FAIL [ESH-014] http://127.0.0.1:10725/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 不應含 *
    FAIL [ESH-014] http://127.0.0.1:10725/api/ok 的 img-src 不應含 *

    結果：PASS 18、FAIL 9
    結果：沒有測試失敗摘要，視為環境或編譯錯誤
    ```

    最後以 `git diff deploy/` 確認只剩 `img-src` 加上 `https:` 的改動，再跑 `bash scripts/verify-edge-headers.sh`（exit=0）：

    ```
    PASS [ESH-001] deploy/web.Dockerfile 複製 security-headers.conf 至 /etc/nginx/snippets/security-headers.conf
    PASS [ESH-001] default.conf 的 location /api/ 有 include security-headers.conf
    PASS [ESH-001] default.conf 的 location /assets/ 有 include security-headers.conf
    PASS [ESH-001] default.conf 的 location / 有 include security-headers.conf
    PASS [ESH-001/005] http://127.0.0.1:10753/（200）五個安全標頭各一次且值相符
    PASS [ESH-002/005] http://127.0.0.1:10753/assets/RedemptionScannerPage-DuDr3aDd.js（200）五個安全標頭各一次且值相符
    PASS [ESH-004] http://127.0.0.1:10753/assets/does-not-exist.js（404）五個安全標頭各一次且值相符
    PASS [ESH-003/005] http://127.0.0.1:10753/api/ok（200）五個安全標頭各一次且值相符
    PASS [ESH-003] http://127.0.0.1:10753/api/client-error（404）五個安全標頭各一次且值相符
    PASS [ESH-003] http://127.0.0.1:10753/api/server-error（500）五個安全標頭各一次且值相符
    PASS [ESH-014] http://127.0.0.1:10753/ 只有 img-src 允許外站 https 來源
    PASS [ESH-014] http://127.0.0.1:10753/assets/RedemptionScannerPage-DuDr3aDd.js 只有 img-src 允許外站 https 來源
    PASS [ESH-014] http://127.0.0.1:10753/api/ok 只有 img-src 允許外站 https 來源
    PASS [ESH-002] 靜態資源同時保有長期快取的 Cache-Control
    PASS [ESH-007] /assets/RedemptionScannerPage-DuDr3aDd.js 帶 X-Forwarded-Proto: https 時 HSTS 為 max-age=15552000 且只出現一次
    PASS [ESH-007] /api/ok 帶 X-Forwarded-Proto: https 時 HSTS 為 max-age=15552000 且只出現一次
    PASS [ESH-008] /（X-Forwarded-Proto: http）沒有 HSTS
    PASS [ESH-008] /api/ok（X-Forwarded-Proto: http）沒有 HSTS
    PASS [ESH-008] /（無 X-Forwarded-Proto）沒有 HSTS
    PASS [ESH-008] /api/ok（無 X-Forwarded-Proto）沒有 HSTS
    PASS [ESH-010(js)] RedemptionScannerPage-DuDr3aDd.js 為 gzip、帶 Vary: Accept-Encoding，解壓後與原檔相同
    PASS [ESH-010(css)] index-B9ObGmIc.css 為 gzip、帶 Vary: Accept-Encoding，解壓後與原檔相同
    PASS [ESH-011] 帶 Content-Length 的小型回應未壓縮
    PASS [ESH-012] 未宣告 Accept-Encoding 時 RedemptionScannerPage-DuDr3aDd.js 不壓縮
    PASS [ESH-010] nginx -t 通過
    PASS [ESH-010] nginx -T 的 gzip_types 含 RedemptionScannerPage-DuDr3aDd.js 的 Content-Type（application/javascript）
    PASS [ESH-010] nginx -T 的 gzip_types 含 index-B9ObGmIc.css 的 Content-Type（text/css）

    結果：PASS 27、FAIL 0
    ```
- [x] 1.2 詳情頁海報載入失敗與不送來源網址（BW-POSTER-001～003；回歸 BW-CARD-004、005）
  - 測試檔：`src/pages/buyer/EventDetailPage.test.ts`、`src/pages/buyer/EventListPage.test.ts`
  - 測試：測試資料含非空的說明；對圖片觸發 `error` 後圖片移除、海報位置沒有其他 `img` 或佔位元素、沒有錯誤訊息，活動名稱、時間、說明與購票區塊仍在；下單失敗觸發活動資料重新載入後圖片再次出現；兩頁的圖片 `referrerpolicy` 為 `no-referrer`。
  - `mutate`：只拿掉「重新載入後清除旗標」，BW-POSTER-002 須單獨失敗。
  - 預期 RED：`error` 後圖片仍在；沒有 `referrerpolicy` 屬性。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/EventListPage.test.ts`，exit=1）：

    ```
         × [BW-POSTER-003] poster_WhenShown_SendsNoReferrer 11ms
         × [BW-POSTER-001] poster_WhenLoadFails_RemovesImageAndKeepsInformationAndPurchase 42ms
         × [BW-POSTER-002] poster_WhenReloadFails_StaysRemoved 45ms
         × [BW-POSTER-003] poster_WhenShown_SendsNoReferrer 20ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-001] poster_WhenLoadFails_RemovesImageAndKeepsInformationAndPurchase
    AssertionError: expected true to be false // Object.is equality
    - Expected
    + Received
    - false
    + true
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-002] poster_WhenReloadFails_StaysRemoved
    AssertionError: expected true to be false // Object.is equality
    - Expected
    + Received
    - false
    + true
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected undefined to be 'no-referrer' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected undefined to be 'no-referrer' // Object.is equality
    - Expected:
    + Received:
     Test Files  2 failed (2)
          Tests  4 failed | 539 passed (543)
    ```

    說明：「重新載入後再次出現」的 BW-POSTER-002 在 RED 時即通過（圖片本來就不會被移除），其失敗能力由下方 mutate 驗證。

    GREEN（`docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/EventListPage.test.ts`，exit=0）：

    ```
     Test Files  2 passed (2)
          Tests  543 passed (543)
    ```

    重構：N/A。

    `bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue --path web/src/pages/buyer/EventListPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/EventListPage.test.ts`（exit=0；略去通過測試的行）：

    ```
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue web/src/pages/buyer/EventListPage.vue
    Saved working directory and index state WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ git stash list
    stash@{0}: WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/EventListPage.test.ts
         × [BW-POSTER-003] poster_WhenShown_SendsNoReferrer 12ms
         × [BW-POSTER-001] poster_WhenLoadFails_RemovesImageAndKeepsInformationAndPurchase 42ms
         × [BW-POSTER-002] poster_WhenReloadFails_StaysRemoved 41ms
         × [BW-POSTER-003] poster_WhenShown_SendsNoReferrer 18ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-001] poster_WhenLoadFails_RemovesImageAndKeepsInformationAndPurchase
    AssertionError: expected true to be false // Object.is equality
    - Expected
    + Received
    - false
    + true
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-002] poster_WhenReloadFails_StaysRemoved
    AssertionError: expected true to be false // Object.is equality
    - Expected
    + Received
    - false
    + true
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected undefined to be 'no-referrer' // Object.is equality
    - Expected:
    + Received:
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected undefined to be 'no-referrer' // Object.is equality
    - Expected:
    + Received:
     Test Files  2 failed (2)
          Tests  4 failed | 539 passed (543)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/external-poster-images
    Changes not staged for commit:
    	modified:   deploy/nginx/security-headers.conf
    	modified:   scripts/verify-edge-headers.sh
    	modified:   web/src/pages/admin/EventCreatePage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/EventListPage.test.ts
    	modified:   web/src/pages/buyer/EventListPage.vue
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (e36fdd8df3eb50a6d950142cd314afa89c509870)
    ```

    `bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from "      isPosterLoadFailed.value = false" --to "" -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts`（exit=0；之後已 `touch`，`git diff` 確認還原）：

    ```
    mutation:       isPosterLoadFailed.value = false -> 
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
         × [BW-POSTER-002] poster_WhenEventReloadsAfterLoadFailure_ShowsImageAgain 69ms
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-002] poster_WhenEventReloadsAfterLoadFailure_ShowsImageAgain
    Error: Unable to get img.poster within: <div data-v-46b58d62="" class="event-detail-page el-loading-parent--relative" loading-number="2">
     Test Files  1 failed (1)
          Tests  1 failed | 512 passed (513)
    結果：測試如預期失敗
    ```
- [x] 1.3 建立活動表單的海報網址提示（AWU-POSTER-URL-001、002）
  - 測試檔：`src/pages/admin/EventCreatePage.test.ts`
  - 測試：Scenario 所列每個值（含只含空白）各一個案例，斷言欄位訊息、是否送出與送出的值。
  - 預期 RED：不接受的網址仍送出建立請求；送出的值含空白。
  - 紀錄（RED／GREEN／重構／還原驗證）：

    RED（`docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts`，exit=1）：

    ```
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（http 協定） 1047ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的雙斜線） 1040ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的主機） 1034ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（三個斜線） 1034ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有主機） 1033ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（斜線加反斜線） 1029ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（無法解析的連接埠） 1029ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（只帶帳號） 1031ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（帶帳號與密碼） 1036ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（前後空白的 https 網址） 35ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（大寫協定） 34ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（站內路徑） 29ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（只含空白） 36ms
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（http 協定）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的雙斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的主機）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（三個斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有主機）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（斜線加反斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（無法解析的連接埠）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（只帶帳號）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（帶帳號與密碼）
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（前後空白的 https 網址）
    AssertionError: expected '  https://example.com/a.jpg  ' to be 'https://example.com/a.jpg' // Object.is equality
    Expected: "https://example.com/a.jpg"
    Received: "  https://example.com/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（大寫協定）
    AssertionError: expected '  HTTPS://example.com/a.jpg  ' to be 'HTTPS://example.com/a.jpg' // Object.is equality
    Expected: "HTTPS://example.com/a.jpg"
    Received: "  HTTPS://example.com/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（站內路徑）
    AssertionError: expected '  /posters/a.jpg  ' to be '/posters/a.jpg' // Object.is equality
    Expected: "/posters/a.jpg"
    Received: "  /posters/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（只含空白）
    AssertionError: expected '   ' to be undefined // Object.is equality
    - Expected:
    + Received:
     Test Files  1 failed (1)
          Tests  13 failed | 32 passed (45)
    ```

    說明：「未填寫」案例在 RED 時即通過（既有行為）。帶帳號與密碼的網址在測試中於執行時組合。

    GREEN（`docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts`，exit=0）：

    ```
     Test Files  1 passed (1)
          Tests  45 passed (45)
    ```

    重構：N/A。

    `bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/EventCreatePage.vue --path web/src/utils/validators.ts -- docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts`（exit=0；略去通過測試的行）：

    ```
    $ git stash push -u -- web/src/pages/admin/EventCreatePage.vue web/src/utils/validators.ts
    Saved working directory and index state WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ git stash list
    stash@{0}: WIP on feature/external-poster-images: 884f4bb spec：external-poster-images（正式環境可顯示外站海報）提案文件
    $ docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（http 協定） 1038ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的雙斜線） 1035ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的主機） 1032ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（三個斜線） 1032ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有主機） 1040ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（斜線加反斜線） 1028ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（無法解析的連接埠） 1034ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（只帶帳號） 1031ms
         × [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（帶帳號與密碼） 1049ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（前後空白的 https 網址） 38ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（大寫協定） 38ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（站內路徑） 30ms
         × [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（只含空白） 42ms
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（http 協定）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的雙斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有協定的主機）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（三個斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（沒有主機）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（斜線加反斜線）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（無法解析的連接埠）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（只帶帳號）
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（帶帳號與密碼）
    AssertionError: expected false to be true // Object.is equality
    - Expected
    + Received
    - true
    + false
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（前後空白的 https 網址）
    AssertionError: expected '  https://example.com/a.jpg  ' to be 'https://example.com/a.jpg' // Object.is equality
    Expected: "https://example.com/a.jpg"
    Received: "  https://example.com/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（大寫協定）
    AssertionError: expected '  HTTPS://example.com/a.jpg  ' to be 'HTTPS://example.com/a.jpg' // Object.is equality
    Expected: "HTTPS://example.com/a.jpg"
    Received: "  HTTPS://example.com/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（站內路徑）
    AssertionError: expected '  /posters/a.jpg  ' to be '/posters/a.jpg' // Object.is equality
    Expected: "/posters/a.jpg"
    Received: "  /posters/a.jpg  "
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-002] submit_WhenPosterUrlAccepted_SendsTrimmedValue（只含空白）
    AssertionError: expected '   ' to be undefined // Object.is equality
    - Expected:
    + Received:
     Test Files  1 failed (1)
          Tests  13 failed | 32 passed (45)
    結果：測試如預期失敗
    $ git stash pop
    On branch feature/external-poster-images
    Changes not staged for commit:
    	modified:   deploy/nginx/security-headers.conf
    	modified:   scripts/verify-edge-headers.sh
    	modified:   web/src/pages/admin/EventCreatePage.test.ts
    	modified:   web/src/pages/admin/EventCreatePage.vue
    	modified:   web/src/pages/buyer/EventDetailPage.test.ts
    	modified:   web/src/pages/buyer/EventDetailPage.vue
    	modified:   web/src/pages/buyer/EventListPage.test.ts
    	modified:   web/src/pages/buyer/EventListPage.vue
    	modified:   web/src/utils/validators.ts
    no changes added to commit (use "git add" and/or "git commit -a")
    Dropped refs/stash@{0} (5af6d4db81f88bc6bfe0bf37502df48999d61e38)
    ```

    審查後補強：AWU-POSTER-URL-001 新增「只帶密碼」案例。程式原本就會拒絕，因此沒有 RED，改以 mutate 證明測試有效。`EventCreatePage.test.ts` 為 46 passed，`vue-tsc`、`eslint` exit 0。

    `bash scripts/verify-test-evidence.sh mutate --file web/src/utils/validators.ts --from "username === '' && password === ''" --to "username === ''" -- docker compose exec -T web npx vitest run src/pages/admin/EventCreatePage.test.ts`（exit=0）：

    ```
    mutation: username === '' && password === '' -> username === ''
     FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-001] submit_WhenPosterUrlNotAccepted_ShowsHintAndSendsNothing（只帶密碼）
    AssertionError: expected false to be true // Object.is equality
          Tests  1 failed | 45 passed (46)
    結果：測試如預期失敗
    ```
- [x] 1.4 hardener 最終檢查（TDD：N/A，檢查性質；補強時另附 RED）
  - 紀錄：

    依 `.claude/skills/hardener/SKILL.md` 檢查：本次只有前端與 nginx 設定，清單針對的 C# Handler／Repository／資源元件不適用。前端外部輸入：海報網址由表單規則檢查並去除前後空白，`new URL` 的例外轉為「不接受」；後端驗證不變（design.md 決策 4）。沒有補強，未修改程式碼。
- [x] 1.5 全套驗證：vitest、`npx vue-tsc -b --noEmit`、`npm run lint`、`npm run test:bundle`、`openspec validate external-poster-images`、`bash scripts/check-doc-paths.sh`（TDD：N/A）
  - 紀錄：

    `docker compose exec -T web npx vitest run`（exit=0）：

    ```
     Test Files  68 passed (68)
          Tests  1773 passed (1773)
    ```

    `docker compose exec -T web npx vue-tsc -b --noEmit`：

    ```
    （無輸出）
    vue-tsc exit=0
    ```

    `docker compose exec -T web npm run lint`：

    ```
    > web@0.0.0 lint
    > eslint .

    lint exit=0
    ```

    `docker compose exec -T web npm run test:bundle`（exit=0）：

    ```
    > web@0.0.0 test:bundle
    > BUNDLE_REPORT=1 vite build && vitest run --config vitest.bundle.config.ts
    ✓ built in 1.99s
     Test Files  1 passed (1)
          Tests  25 passed (25)
    ```

    `openspec validate external-poster-images`：

    ```
    Change 'external-poster-images' is valid
    exit=0
    ```

    `bash scripts/check-doc-paths.sh`：

    ```
    OK: 所有 docs 路徑引用都存在
    exit=0
    ```
- [x] 1.6 待辦：勾選 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的站外圖片項目，並新增待辦「桌面版詳情頁的海報沒有高度上限」（TDD：N/A，文件）
  - 紀錄：已勾選站外圖片項目並新增「桌面版詳情頁的海報沒有高度上限」。
- [x] 1.7 真實瀏覽器（Chrome）經邊界 nginx 驗證 CSP（額外確認，ESH-006 以外的 AC 已由 1.1～1.3 自動化測試覆蓋）
  - 以本次原始碼重建 `projectc/web` 映像，在開發環境 compose network 起暫時容器（上游沿用開發 `api`，瀏覽器以 `http://localhost:<port>` 開啟），開啟買家列表頁後在頁面內插入三種資源並監聽 `securitypolicyviolation`：外站 `https` 圖片須 `naturalWidth > 0` 且無違規；外站 `http` 圖片須有 `img-src` 違規；外站 `https` script 須有 `script-src` 違規。另以列表或詳情頁實際顯示的海報，以及平台海報管理頁的縮圖，確認能顯示且請求沒有 `Referer`。不符任一項即失敗；`http` 圖片的結果只適用於 HTTP 頁面，HTTPS 頁面會自動升級。
  - 紀錄（2026-12-27，映像 `projectc-verify/web:test` 以本次工作樹重建，`http://localhost:15180`，上游為開發 `api`；驗證後容器已停止、測試活動的 `PosterUrl` 已還原為 NULL）：符合預期。

    買家列表頁 `/` 插入三種資源（Chrome 159；script 的違規指令名稱為 `script-src-elem`，由 `script-src` 管轄）：

    ```
    https img -> load 172 / violations 0
    http img -> error 0 / violations 1 img-src blocked http: upload.wikimedia.org
    https script -> error  / violations 1 script-src-elem blocked https: cdn.jsdelivr.net
    ```

    詳情頁的外站海報（測試活動的 `PosterUrl` 暫設為外站 https 圖片）：`naturalWidth` 800、`referrerPolicy` 為 `no-referrer`。

    `Referer`：外站收到的標頭無法直接看到，改把海報暫設為站內路徑 `/favicon.svg?poster-check`，由 nginx 存取記錄核對（最後一欄為 `Referer`，略去來源位址與瀏覽器字串）。列表、海報管理頁縮圖、詳情頁三處皆為 `-`；同一頁由瀏覽器自行載入的 favicon 則帶有 `Referer`，證明記錄能分辨兩者。海報管理頁未以真實管理員登入，登入狀態與列表回應是在瀏覽器內模擬，其中外站縮圖 `naturalWidth` 172。

    ```
    [19:11:45] "GET /favicon.svg HTTP/1.1" 200 1646 "http://localhost:15180/events/0d5e0000-0000-4000-8000-000000000011"
    [19:12:23] "GET /favicon.svg?poster-check HTTP/1.1" 200 1646 "-"
    [19:12:27] "GET /favicon.svg?poster-check-admin HTTP/1.1" 200 1646 "-"
    [19:12:32] "GET /favicon.svg?poster-check HTTP/1.1" 304 0 "-"
    ```
- [x] 1.8 對抗式審查修正：海報 `<img>` 的 `src` 須排在 `referrerpolicy` 之後（BW-POSTER-003；同時修正海報管理頁的 AWU-POSTER-001）
  - 原因：Vue 依 template 順序設定屬性，WebKit（Safari）在設定 `src` 當下就發出請求，排在後面的 `referrerpolicy`、`loading` 對該次請求無效。1.7 的 `Referer` 結果只涵蓋 Chrome。
  - 審查者以 Playwright WebKit 27.2 開啟修正前的實際頁面（模擬 API 回應，自建 HTTPS 圖床），圖床端收到：

    ```
    webkit    /list   referer=https://localhost:15173/
    webkit    /list   referer=-
    webkit    /detail referer=https://localhost:15173/
    chromium  /list   referer=-
    chromium  /detail referer=-
    ```

    審查者另以最小 Vue 頁面對照：`referrerpolicy` 排在 `src` 前時，WebKit 不帶 `Referer`；`loading` 也排在前面時只請求一次。修正後的實際頁面尚未以 WebKit 重測，已列入 `docs/todo/2026-12-24-buyer-ux-followup-todo.md` 的「真實測試」。
  - RED（先改測試，`docker compose exec -T web npx vitest run src/pages/buyer/EventListPage.test.ts src/pages/buyer/EventDetailPage.test.ts src/pages/admin/PosterManagementPage.test.ts`，exit=1）：

    ```
     FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
    AssertionError: expected 4 to be less than 2
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected 4 to be less than 1
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected 5 to be less than 2
          Tests  3 failed | 570 passed (573)
    ```

    GREEN（同一命令，exit=0）：

    ```
     Test Files  3 passed (3)
          Tests  573 passed (573)
    ```

    重構：N/A。還原驗證以 `scripts/verify-test-evidence.sh mutate` 逐頁把 `referrerpolicy` 與 `:src` 對調，結束碼皆為 0。命令如下（`↵` 代表 CRLF 加該檔的縮排；測試命令皆為 `docker compose exec -T web npx vitest run <同頁的測試檔>`）：

    ```
    mutate --file web/src/pages/buyer/EventListPage.vue --from 'referrerpolicy="no-referrer"↵:src="event.posterUrl"' --to ':src="event.posterUrl"↵referrerpolicy="no-referrer"'
    mutate --file web/src/pages/buyer/EventDetailPage.vue --from 'referrerpolicy="no-referrer"↵:src="event.posterUrl"' --to ':src="event.posterUrl"↵referrerpolicy="no-referrer"'
    mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'referrerpolicy="no-referrer"↵loading="lazy"↵:src="row.posterUrl"' --to ':src="row.posterUrl"↵loading="lazy"↵referrerpolicy="no-referrer"'
    ```

    結果：

    ```
    ## web/src/pages/buyer/EventListPage.vue
    exit=0
     FAIL  src/pages/buyer/EventListPage.test.ts > EventListPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected 5 to be less than 4
          Tests  1 failed | 29 passed (30)
    結果：測試如預期失敗
    ## web/src/pages/buyer/EventDetailPage.vue
    exit=0
     FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 海報圖片的載入（external-poster-images） > [BW-POSTER-003] poster_WhenShown_SendsNoReferrer
    AssertionError: expected 4 to be less than 3
          Tests  1 failed | 512 passed (513)
    結果：測試如預期失敗
    ## web/src/pages/admin/PosterManagementPage.vue
    exit=0
     FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
    AssertionError: expected 5 to be less than 3
          Tests  1 failed | 29 passed (30)
    結果：測試如預期失敗
    ```

    全套（exit 皆為 0；`vue-tsc -b --noEmit`、`npm run lint` 沒有錯誤）：

    ```
    vitest run:   Test Files  68 passed (68) ／ Tests  1774 passed (1774)
    test:bundle:  Test Files  1 passed (1) ／ Tests  25 passed (25)
    ```

    修正後以重建的正式映像在 Chrome 重做 1.7 的三頁（方法與限制同 1.7，資料已還原、容器已停止）。渲染後的屬性順序：

    ```
    list 48 data-v-c65d46cb,class,alt,loading,referrerpolicy,src
    thumb localhost:15180 48 data-v-f522d574,class,alt,referrerpolicy,loading,src
    thumb upload.wikimedia.org 172 data-v-f522d574,class,alt,referrerpolicy,loading,src
    detail 48 data-v-6b6f1ae7,alt,class,referrerpolicy,src
    ```

    nginx 存取記錄（最後一欄為 `Referer`）：

    ```
    [19:29:58] "GET /favicon.svg?poster-check2 HTTP/1.1" 200 1646 "-"
    [19:30:02] "GET /favicon.svg?poster-check2-admin HTTP/1.1" 200 1646 "-"
    [19:30:07] "GET /favicon.svg?poster-check2 HTTP/1.1" 304 0 "-"
    ```
