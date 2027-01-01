# 決策紀錄（ADR）

記錄 Claude 替使用者選的規格決策，讓使用者事後能快速確認或推翻。一項決策一份，檔名為 `NNNN-<英文名稱>.md`，編號遞增、不重用。

- 何時寫：規格中有兩個以上可行選項，且由 Claude 採推薦選項、使用者沒有親自選擇時，在規格階段就寫。使用者親自定案的不用寫。
- 狀態：`由 Claude 代選，待 Hank 確認` → `已確認`；被推翻時改為 `已由 NNNN 取代` 並新增一份，不改寫原內容。已實作者在狀態中註明。
- 流程規則的事故經過與長篇理由也放在這裡，狀態寫「既有規則」；規則本身仍以 `CLAUDE.md`、`.claude/rules/` 與 skill 為準。
- 狀態改變時同步更新下表。

不在此列：使用中座位圖「只能補排」與後來放寬為「沒有訂單的排可以改」，都是使用者定案的規則。

`0001`～`0027` 為 2026-12-29 事後補寫；原 `design.md` 沒有列出替代方案的，選項 2 是依決策反推，不代表當時實際評估過。

## 範本

```markdown
# NNNN 標題

- 狀態：由 Claude 代選，待 Hank 確認
- 日期：YYYY-MM-DD
- 來源：change `名稱`

## 背景
## 選項
## 選擇
## 理由
## 取捨
```

## 索引

| 編號 | 決策 | change | 狀態 |
|---|---|---|---|
| [0001](0001-seat-map-edit-two-endpoints.md) | 座位圖編輯拆成兩個端點 | `seat-map-editing` | 已確認 |
| [0002](0002-replace-seats-instead-of-mutating.md) | 改分區或座號等於移除舊座位、建立新座位 | `seat-map-editing` | 已確認 |
| [0003](0003-seat-map-integer-version.md) | 以整數版本欄位偵測過期的編輯 | `seat-map-editing` | 已確認 |
| [0004](0004-seat-map-lock-with-event-creation.md) | 以座位圖列鎖處理編輯與建立活動的競態 | `seat-map-editing` | 已確認 |
| [0005](0005-seat-map-client-side-draft.md) | 前端先編輯草稿，再一次儲存 | `seat-map-editing` | 已確認 |
| [0006](0006-seat-map-edit-limits.md) | 座位圖編輯沿用 10 MB 上限、不另設頻率限制 | `seat-map-editing` | 已確認；頻率限制部分由 0056 取代 |
| [0007](0007-row-lock-by-order-items.md) | 「有訂單」以訂單明細判斷，含已取消的訂單 | `seat-map-row-correction` | 已確認 |
| [0008](0008-row-correction-nowait-event-lock.md) | 改排以活動列鎖與下單互斥，取不到就立即拒絕 | `seat-map-row-correction` | 已確認 |
| [0009](0009-row-change-merged-records.md) | 改排紀錄依「同分區、同前後排」合併 | `seat-map-row-correction` | 已確認 |
| [0010](0010-row-change-audit-scope.md) | 整張修改不寫紀錄，也不提供查詢畫面與清理 | `seat-map-row-correction` | 已確認 |
| [0011](0011-allow-move-into-ordered-row.md) | 允許把座位改到另一個已有訂單的排 | `seat-map-row-correction` | 已確認 |
| [0012](0012-row-comparison-rules.md) | 送出相同的排也算修改，排區分大小寫 | `seat-map-row-correction` | 已確認 |
| [0013](0013-poster-takedown-append-only-records.md) | 海報下架每次操作一筆紀錄，目前狀態留在活動上 | `poster-takedown-history` | 已確認 |
| [0014](0014-poster-takedown-history-scope.md) | 不要求恢復原因，也不提供歷史查詢與清理 | `poster-takedown-history` | 已確認 |
| [0015](0015-poster-rollback-check-script.md) | 回滾前以唯讀腳本列出會重新出現的海報 | `poster-takedown-history` | 已確認 |
| [0016](0016-poster-takedown-backfill.md) | 以 migration 與補登腳本補上既有的下架紀錄 | `poster-takedown-history` | 已確認 |
| [0017](0017-split-poster-change-in-two.md) | 海報工作拆成「下架歷史」與「轉存」兩個 change | `poster-takedown-history` | 已確認 |
| [0018](0018-poster-storage-in-postgresql.md) | 海報圖片存 PostgreSQL | `poster-rehosting` | 已確認 |
| [0019](0019-poster-format-validation-without-decoding.md) | 海報只比對檔頭、不解碼，上限 2 MB | `poster-rehosting` | 已確認 |
| [0020](0020-poster-synchronous-download.md) | 建立活動時同步下載海報，失敗就不建立 | `poster-rehosting` | 已確認 |
| [0021](0021-poster-download-ssrf-guard.md) | 在連線層防止海報下載存取內部網路 | `poster-rehosting` | 已確認 |
| [0022](0022-poster-write-limits.md) | 建立活動限流，並限制每個主辦方的海報張數 | `poster-rehosting` | 已確認 |
| [0023](0023-poster-public-url.md) | 買家端改用本站圖片網址，未儲存時不顯示 | `poster-rehosting` | 已確認 |
| [0024](0024-poster-image-endpoint-limits.md) | 海報端點使用獨立限流、並行上限與短期快取 | `poster-rehosting` | 已確認 |
| [0025](0025-poster-backfill-background-service.md) | 既有海報由背景服務在啟動時補存 | `poster-rehosting` | 已確認 |
| [0026](0026-poster-csp-and-rollout-order.md) | CSP 移除外站圖片，並固定升版與回滾順序 | `poster-rehosting` | 已確認 |
| [0027](0027-poster-rehosting-not-split.md) | 海報轉存不拆分 | `poster-rehosting` | 已確認 |
| [0028](0028-password-reset-rate-limit-quota.md) | 申請重設密碼限制為每個 IP 5 次／300 秒 | `password-reset-rate-limiting` | 已確認 |
| [0029](0029-password-reset-limit-by-ip-only.md) | 申請重設密碼只依來源 IP 限制，不依帳號限制 | `password-reset-rate-limiting` | 已確認 |
| [0030](0030-cross-tab-renewal-lock.md) | 各分頁以 Web Locks 依序換發，最多等候 30 秒 | `multi-tab-session-consistency` | 已確認 |
| [0031](0031-no-web-locks-fallback.md) | 瀏覽器不支援 Web Locks 時直接換發 | `multi-tab-session-consistency` | 已確認 |
| [0032](0032-adopt-other-tab-account.md) | 另一個分頁換帳號後，本分頁改用新帳號，但原請求不重試 | `multi-tab-session-consistency` | 已確認 |
| [0033](0033-stale-organizer-switch-notice.md) | 切換主辦方的回應過期時不套用並提示 | `multi-tab-session-consistency` | 已確認 |
| [0034](0034-refresh-token-grace-length.md) | 剛輪替的 Refresh Token 寬限期為 120 秒，可設定，上限 600 秒 | `refresh-token-grace-period` | 已確認 |
| [0035](0035-refresh-token-grace-reissue.md) | 寬限期內重複使用時發新的一組，並撤銷尚未使用的接替 Token | `refresh-token-grace-period` | 已確認 |
| [0036](0036-refresh-token-grace-storage.md) | 輪替時間存在資料庫，由應用程式時鐘判斷寬限期 | `refresh-token-grace-period` | 已確認 |
| [0037](0037-logout-revokes-successor.md) | 以已輪替的 Token 登出時，一併撤銷接替 Token | `refresh-token-grace-period` | 已確認 |
| [0038](0038-disposable-real-backend-environment.md) | 以用完即刪的獨立環境與真實瀏覽器自動化執行逾時實測 | `real-backend-timeout-tests` | 已確認 |
| [0039](0039-real-backend-staging-environment.md) | 實測環境以 Staging 執行並接受任意驗證碼 | `real-backend-timeout-tests` | 已確認 |
| [0040](0040-second-nginx-for-client-timeout.md) | 以延長逾時的第二個 nginx 服務測試前端 90 秒逾時 | `real-backend-timeout-tests` | 已確認 |
| [0041](0041-real-backend-tests-outside-ci.md) | 真實後端實測不進 CI，與既有瀏覽器測試分開 | `real-backend-timeout-tests` | 已確認 |
| [0042](0042-hold-or-drop-real-responses.md) | 以扣住或丟棄真實回應重現重新查詢期間的時序 | `real-backend-timeout-tests` | 已確認 |
| [0043](0043-in-site-poster-for-real-backend-test.md) | 海報實測使用站內圖片 | `real-backend-timeout-tests` | 已確認 |
| [0044](0044-operate-under-loading-overlay.md) | 載入遮罩下以鍵盤與直接觸發操作，產品問題另立待辦 | `real-backend-timeout-tests` | 已確認 |
| [0045](0045-captcha-noise-line-end-point.md) | 干擾線終點從起點以外的座標中選 | `captcha-noise-line-distinct-endpoints` | 已確認 |
| [0046](0046-captcha-noise-random-injection.md) | 以建構子傳入干擾線的亂數來源 | `captcha-noise-line-distinct-endpoints` | 已確認 |
| [0047](0047-review-loop-design.md) | 審查迴圈的設計理由 | 無（流程規則） | 既有規則 |
| [0048](0048-test-evidence-and-worktree-isolation.md) | 測試證據與 worktree 隔離的理由 | 無（流程規則） | 既有規則 |
| [0049](0049-small-change-flow.md) | 小改動流程的門檻與瀏覽器驗證退回規則 | 無（流程規則） | 已確認 |
| [0050](0050-split-claude-md.md) | CLAUDE.md 的拆分方式 | 無（流程規則） | 已確認 |
| [0051](0051-organizer-review-conflict-message.md) | 主辦方審核衝突的回應內容 | `organizer-review-concurrency` | 已確認 |
| [0052](0052-organizer-review-conflict-logging.md) | 主辦方審核衝突不另外記錄日誌 | `organizer-review-concurrency` | 已確認 |
| [0053](0053-join-queue-above-loading-mask.md) | 重新查詢期間讓加入排隊區塊與頂端訊息疊在載入遮罩之上 | 無（輕量流程） | 已確認 |
| [0054](0054-request-body-at-send-time.md) | 切換主辦方的請求內容在每次送出時產生 | `switch-organizer-expired-token` | 已確認 |
| [0055](0055-switch-without-stored-token.md) | 切換主辦方時沒有保存 Refresh Token 就提示稍後再試 | `switch-organizer-expired-token` | 已確認 |
| [0056](0056-seat-map-edit-rate-limit.md) | 座位圖修改端點加上頻率限制 | `seat-map-edit-rate-limiting` | 已確認 |
| [0057](0057-seat-map-edit-rate-limit-partition.md) | 座位圖修改的頻率限制以管理員帳號計數 | `seat-map-edit-rate-limiting` | 已確認 |
| [0058](0058-seat-map-edit-rate-limit-quota.md) | 座位圖的兩個修改端點共用 10 次／60 秒 | `seat-map-edit-rate-limiting` | 已確認 |
| [0059](0059-ci-secret-scan-tool.md) | CI 的 Secret 掃描沿用 TruffleHog | `ci-secret-scan` | 已確認 |
| [0060](0060-trivy-fixed-only.md) | Trivy 只擋已有修正版的高風險漏洞 | 未開（OWASP 待辦第 1 組） | 已確認，尚未實作 |
| [0061](0061-npm-audit-in-ci.md) | npm audit 納入 CI，先合併既有修正再定等級 | 未開（OWASP 待辦第 1 組） | 已確認，尚未實作 |
| [0062](0062-zap-report-upload-check.md) | ZAP 報告確認不含漏洞細節與 Token 後才上傳 | 未開（OWASP 待辦第 2 組） | 已確認，尚未實作 |
| [0063](0063-secret-scan-every-file-version.md) | 每次 CI 都掃歷史中每個檔案的每個版本 | `ci-secret-scan` | 已確認 |
| [0064](0064-secret-scan-allowlist-by-value.md) | Secret 掃描以命中值豁免，不以路徑豁免 | `ci-secret-scan` | 已確認 |
| [0065](0065-secret-scan-no-verification.md) | Secret 掃描不向外部服務驗證金鑰 | `ci-secret-scan` | 已確認 |
| [0066](0066-rejoin-after-admission-rejected-requery-failure.md) | 下單因排隊資格不足被拒、重新查詢也失敗時，顯示加入排隊畫面 | `purchase-queue-state-consistency` | 待確認 |
