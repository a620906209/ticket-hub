# 0059 CI 的 Secret 掃描沿用 TruffleHog

- 狀態：已確認（2026-12-31）
- 日期：2026-12-31
- 來源：change `ci-secret-scan`

## 背景

待辦原本寫的是在 CI 加入 Gitleaks。本機 pre-commit hook 已使用 TruffleHog。

## 選項

1. CI 沿用 TruffleHog
2. CI 使用 Gitleaks，本機維持 TruffleHog
3. 兩邊都改用 Gitleaks

## 選擇

選項 1。

## 理由

同一個工具只有一套偵測規則，本機通過而 CI 失敗的情況較少，誤報也不用處理兩次。選項 3 要重做已經可用的本機 hook，沒有對應的好處。

## 取捨

少了第二個工具互補，TruffleHog 沒有規則的格式兩邊都不會發現。
