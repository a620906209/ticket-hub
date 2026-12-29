# 0021 在連線層防止海報下載存取內部網路

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-rehosting`（合併 `3df433d`），完整設計見 `openspec/changes/archive/2026-12-29-poster-rehosting/design.md`

## 背景

由伺服器抓取使用者提供的網址，可能被用來探測內部服務。

## 選項

1. 連線時檢查解析後的位址，只允許公開 IP 與 443、不用代理、手動處理最多 3 次轉址
2. 先檢查網址再交給一般 HTTP 用戶端
3. 使用 `IHttpClientFactory`

## 選擇

選項 1。

## 理由

解析後直接連線到已檢查的位址，沒有「檢查後又重新解析」的空窗；`IHttpClientFactory` 的預設日誌會記錄網址。

## 取捨

必須經代理才能對外的環境不支援；使用公開位址的內部主機擋不到。
