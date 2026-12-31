# OWASP 安全測試自動化待辦（2026-12-31）

## 背景

承接 `docs/2026-12-31-project-analysis-report.md` 與 `docs/review/TODO.md`（M-4、M-6）。

目前專案在**白箱安全實作與自動化安全整合測試**（多租戶權限隔離、Refresh Token 輪替與重用偵測、SSRF Socket 層公網 IP 防護、9 種分區限流、Playwright CSP 測試、NuGet 弱點白名單）已具高水準，但仍缺少 CI 供應鏈安全閘道、全方案靜態安全分析與自動化動態掃描（DAST）。本文件整理可自動化的 OWASP 驗證項目與落地順序。

---

## 待辦清單（依優先順序）

### 1. CI 供應鏈與 Secret 安全閘道（優先度：高，PR / Push 必跑）

目標：在不顯著拖慢 PR CI 的前提下，攔截外洩金鑰、容器映像高風險 CVE 與 K8s 錯誤設定（對應 OWASP A05、A06、A08）。

- [ ] **Git Secret 掃描（Gitleaks）**
  - 於 `.github/workflows/ci.yml` 新增 `security` job，對 PR diff 與 repo 執行 `gitleaks` 掃描。
  - 如有測試用假金鑰（例如整合測試 fixture），於 `.gitleaksignore` 明確標註理由與範圍，避免誤報。
- [ ] **容器映像與 K8s 設定掃描（Trivy）**
  - 建置 `deploy/api.Dockerfile`（`runtime` 與 `migrator` target）及 `deploy/web.Dockerfile`，執行 `trivy image --severity HIGH,CRITICAL --exit-code 1`。
  - 對 `k8s/` 與 `deploy/` 執行 `trivy config` 檢查安全設定（非 root、capabilities、resource limits 等）。
  - 弱點白名單比照 `.security/vulnerability-allowlist.txt` 的治理原則，於 `.security/` 維護 `.trivyignore`（逐筆註明理由、日期與解除條件）。
- [ ] **全方案靜態分析（SAST）**
  - 新增根目錄 `Directory.Build.props`，將 `SonarAnalyzer.CSharp` 與 `Microsoft.CodeAnalysis.NetAnalyzers` 從僅限 `ProjectC.WebApi.csproj` 推廣至 `Domain`、`Application`、`Infrastructure` 全專案。
  - 檢視並修復現有安全相關警告後，評估分階段開啟安全規則為 Error。

**驗收條件**：
- PR 內故意放入模擬金鑰或 High 以上未豁免 CVE 時，CI `security` job 失敗。
- 既有測試與建置全數通過。

---

### 2. OWASP ZAP 自動化 API 動態掃描 DAST（優先度：中，Nightly / 手動觸發）

目標：補足靜態審查與單元測試看不到的真實部署拓樸問題（Header、CORS、錯誤訊息洩漏、常見注入與誤設定，對應 OWASP A03、A05、API8）。因需啟動完整服務且耗時約 5～10 分鐘，獨立於 PR CI 執行。

- [ ] **建立獨立 DAST Workflow（`.github/workflows/security-dast.yml`）**
  - 觸發條件：`schedule`（每週或每日 Nightly）＋ `workflow_dispatch`（發版前手動觸發）。
  - 在 runner 啟動隔離的完整環境（`nginx + api + db + redis`，並開啟 OpenAPI 端點供掃描器讀取）。
  - 透過官方 `zaproxy/action-api-scan` 匯入 `/openapi/v1.json` 執行掃描。
- [ ] **支援認證後掃描（Authenticated Scan）**
  - 掃描前先以測試帳號登入取得合法 JWT Access Token，透過 ZAP header 注入（`Authorization: Bearer <token>`），避免只掃到 401 而漏測受保護的買家／主辦方端點。
  - 調整掃描環境限流參數或於測試組態放寬限流，避免 ZAP 自身被 429 擋下導致覆蓋率不足。
- [ ] **誤報治理與報告留存**
  - 於 `.security/` 建立 ZAP 規則設定檔（例如 `zap-rules.tsv`），針對刻意設計的行為（如公開活動列表匿名可用）設定 `IGNORE` 或 `WARN` 並註明理由。
  - 產出 HTML 與 SARIF 報告，上傳為 GitHub Actions Artifact（及 GitHub Security 分頁）。

**驗收條件**：
- 手動觸發 workflow 可完整跑通並產出包含已認證端點的 ZAP 掃描報告。
- High 等級告警為 0（或已明確記錄於白名單）。

---

### 3. 商業邏輯安全回歸與人工灰箱滲透（優先度：中低，半自動）

目標：針對自動化掃描器無法理解的業務規則漏洞（對應 OWASP A01/API1 BOLA、A04、API6），建立「人工探索 → 轉為永久自動化回歸測試」的閉環。

- [ ] **安全回歸測試分類標記**
  - 為現有安全邊界測試（跨主辦方存取拒絕、IDOR 查單/查 QR、Refresh Token 重用偵測、HMAC 票券偽造、SSRF 阻擋、限流 429、併發核銷與審核衝突）加上 `[Trait("Category", "Security")]`。
  - 可單獨執行 `dotnet test --filter Category=Security` 快速驗證安全回歸基線。
- [ ] **建立重大發版前人工灰箱滲透 CheckList**
  - 搭配 Burp Suite 定期抽測以下高風險情境：
    1. 跨主辦方／跨會員竄改 Path 與 Body ID（BOLA / IDOR）。
    2. 下單請求竄改數量（負數、0、超過 50）、重複座位、非開賣期間送單。
    3. 熱門活動開啟排隊模式時，嘗試未排隊或持過期入場資格直接呼叫下單端點。
    4. 同時送出多筆核銷、取消或主辦方審核請求，確認狀態機與鎖定無競態漏洞。
  - 每次人工測出新問題，皆補寫對應的 xUnit / Playwright 測試納入長期回歸。

---

## 參考關聯

- 專案綜合分析報告：`docs/2026-12-31-project-analysis-report.md`
- 既有 Production Readiness 待辦：`docs/review/TODO.md`
- 現有 NuGet 弱點白名單：`.security/vulnerability-allowlist.txt`
