# secret-scanning Specification

## Purpose
在 CI 檢查 git 歷史中每個檔案的每個版本是否含有金鑰或密碼，讓未經確認的命中使 CI 失敗，且檢查本身沒有完整執行時不會被當成通過。

## Requirements

### Requirement: 掃描範圍涵蓋歷史與目前內容
掃描 SHALL 涵蓋目前 commit 可到達的每個 commit 中，每個受版控檔案的每個版本，包含合併 commit 的內容，以及這些 commit 的訊息。檔案 MUST NOT 因副檔名或內容類型而被略過。壓縮檔內被掃描器依內容類型略過的檔案（例如圖片、SVG、PDF）、圖片與 PDF 內以壓縮形式存放的文字、截斷或損毀的壓縮檔中掃描器無法讀取且沒有回報錯誤的部分、壓縮檔中超過掃描器層數或大小上限的部分、檔名、作者資訊、tag 訊息，以及目前 commit 不可到達的分支、stash 與未提交內容不在範圍內。

#### Scenario: SCS-SCOPE-001 已刪除但留在歷史的金鑰
- **WHEN** 某個 commit 加入金鑰，後續 commit 將它刪除，再對最新 commit 執行掃描
- **THEN** 掃描失敗，並指出加入該金鑰的 commit、檔案與行號

#### Scenario: SCS-SCOPE-002 只在合併 commit 出現的金鑰
- **WHEN** 金鑰不在任何一個父 commit，只在合併 commit 的內容中加入
- **THEN** 掃描失敗，並指出該合併 commit、檔案與行號
- **AND** 後續 commit 已刪除該金鑰時，結果相同

#### Scenario: SCS-SCOPE-003 沒有金鑰
- **WHEN** 範圍內沒有命中，且掃描完整執行
- **THEN** 掃描成功

#### Scenario: SCS-SCOPE-004 歷史不完整
- **WHEN** 在淺層 clone 的 repo 執行掃描
- **THEN** 掃描失敗，並說明需要完整歷史

#### Scenario: SCS-SCOPE-005 commit 訊息中的金鑰
- **WHEN** 某個 commit 的訊息含有金鑰
- **THEN** 掃描失敗，並指出該 commit，且標示命中位於 commit 訊息

#### Scenario: SCS-SCOPE-006 非純文字類型的檔案
- **WHEN** 金鑰以明文出現在 SVG、PDF、PNG、GIF、JPEG 或 WOFF2 檔案，或位於完整的 gzip 壓縮檔內
- **THEN** 掃描失敗，並指出該檔案與 commit；明文出現的命中，行號與原始檔案一致

### Requirement: 掃描沒有完整執行時不得視為通過
必要工具無法使用、準備內容失敗、掃描器執行中發生錯誤、輸出無法解析，掃描器回報有檔案沒有掃完，或沒有掃到任何內容時，掃描 SHALL 以失敗結束，且 MUST NOT 輸出代表通過的訊息。

#### Scenario: SCS-FAIL-001 掃描器無法執行或回報錯誤
- **WHEN** 必要工具無法使用，或掃描器以「沒有命中」與「有命中」以外的結束碼結束
- **THEN** 掃描失敗，並說明是哪個工具無法使用，或掃描器的結束碼

#### Scenario: SCS-FAIL-002 沒有掃到內容
- **WHEN** 掃描器沒有命中，或所有命中都已豁免，但沒有回報完成，或回報掃描的內容量為 0；或準備給掃描器的檔案數與歷史中的檔案版本數不同
- **THEN** 掃描失敗，並說明掃描內容不完整

#### Scenario: SCS-FAIL-004 準備內容失敗
- **WHEN** 取得歷史、列出檔案版本、匯出檔案、匯出 commit 訊息或取得掃描器映像的任一步驟失敗
- **THEN** 掃描失敗，說明是哪個步驟，且不執行掃描器

#### Scenario: SCS-FAIL-003 輸出與結束碼不一致
- **WHEN** 掃描器的結束碼代表有命中，但輸出中沒有可解析的命中；或輸出含有無法解析的內容
- **THEN** 掃描失敗，並說明掃描器的輸出無法判讀

#### Scenario: SCS-FAIL-005 部分檔案沒有掃完
- **WHEN** 掃描器回報完成，結束碼代表沒有命中，或所有命中都已豁免，但它的紀錄含有檔案掃描錯誤
- **THEN** 掃描失敗，並說明有檔案沒有掃完
- **AND** 掃描器的紀錄能對應到檔案時，指出該檔案與 commit

### Requirement: 已確認無害的值逐筆豁免
豁免 SHALL 只依版控內的豁免清單，以偵測器名稱與命中值的 SHA-256 比對。清單只收假值，以及已撤銷的金鑰；每一筆 MUST 附理由，已撤銷的金鑰 MUST 在理由寫明撤銷日期。MUST NOT 以檔案路徑豁免，原始碼中的忽略註解 MUST NOT 有效。

#### Scenario: SCS-ALLOW-001 命中值已列入清單
- **WHEN** 所有命中的偵測器名稱與值都列在豁免清單
- **THEN** 掃描成功，並輸出已豁免的命中筆數

#### Scenario: SCS-ALLOW-002 同一檔案出現未列入的值
- **WHEN** 某個檔案含有已豁免的值，又出現另一個未列入清單的金鑰
- **THEN** 掃描失敗，只列出未列入清單的命中

#### Scenario: SCS-ALLOW-003 偵測器不同
- **WHEN** 命中的值與清單某筆相同，但偵測器名稱不同
- **THEN** 該命中不被豁免，掃描失敗

#### Scenario: SCS-ALLOW-004 清單格式錯誤
- **WHEN** 豁免清單不存在，或任一筆的格式錯誤、缺少理由
- **THEN** 掃描失敗，並指出清單檔案；格式錯誤或缺少理由時一併指出行號

#### Scenario: SCS-ALLOW-005 以註解忽略
- **WHEN** 金鑰所在行含有掃描器的忽略註解
- **THEN** 該命中仍使掃描失敗

### Requirement: 掃描過程與輸出不外洩金鑰
掃描 MUST NOT 把命中值傳送到外部服務，掃描器執行時 MUST NOT 有網路連線。輸出 SHALL 含足以找到並豁免命中的資訊，且 MUST NOT 包含命中值或其部分內容，也 MUST NOT 轉印掃描器的原始輸出或錯誤訊息。例外：檔案路徑照原樣列出，檔名本身含有金鑰時，路徑會帶出該值。

#### Scenario: SCS-OUTPUT-001 命中的輸出內容
- **WHEN** 掃描發現未豁免的金鑰
- **THEN** 每筆輸出包含偵測器名稱、檔案、行號、commit 與值的 SHA-256；掃描器沒有提供行號時標示「行號不明」
- **AND** 命中位於 commit 訊息時，以「commit 訊息」的標示取代檔案與行號
- **AND** 查不到對應的 commit 與檔案時，改列出該檔案版本的 blob SHA
- **AND** 除檔案路徑本身含有該值外，完整輸出中不含該金鑰的值

#### Scenario: SCS-OUTPUT-002 掃描器錯誤的輸出
- **WHEN** 掃描器失敗，且其標準輸出或錯誤輸出含有命中值，不論是否已回報任何命中
- **THEN** 完整輸出中不含該值，也不含掃描器的原始文字，並說明失敗原因與結束碼
- **AND** 已能解析的未豁免命中，仍依 SCS-OUTPUT-001 的欄位列出

#### Scenario: SCS-OUTPUT-003 離線執行
- **WHEN** 執行掃描
- **THEN** 掃描器以停用網路、停用金鑰驗證與停用自動更新的方式執行

### Requirement: 掃描器版本固定
掃描器映像 SHALL 以 `<name>:<tag>@sha256:<digest>` 指定，digest MUST 為多架構索引的 digest。

#### Scenario: SCS-IMAGE-001 映像含 digest
- **WHEN** 執行掃描
- **THEN** 使用的掃描器映像符合 `<name>:<tag>@sha256:<64 位十六進位>`

### Requirement: CI 執行掃描
CI SHALL 在每個 pull request、每次 push 到 master 與手動觸發時執行掃描，MUST NOT 依變更的檔案路徑略過。掃描失敗時該次 CI MUST 失敗。執行掃描的 job MUST NOT 使用唯讀 repo 內容以外的權限，也 MUST NOT 引用 repo secret。

#### Scenario: SCS-CI-001 repo 目前內容通過
- **WHEN** 對本專案的完整歷史執行掃描
- **THEN** 掃描成功，所有命中都在豁免清單內

#### Scenario: SCS-CI-002 工作流程設定
- **WHEN** 檢查 CI 工作流程設定
- **THEN** 觸發條件沒有路徑過濾，除 push 限定 master 外也沒有分支過濾
- **AND** 掃描 job 取得完整歷史、不依賴其他 job、沒有執行條件、沒有設定失敗時繼續，也沒有引用 secret 或提高權限
