# 0027 海報轉存不拆分

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-rehosting`（合併 `3df433d`），完整設計見 `openspec/changes/archive/2026-12-29-poster-rehosting/design.md`

## 背景

影響 6 個 capability，超過「3 個」的門檻，且當時沒有先列拆法讓 Hank 選。

## 選項

1. 一次交付
2. 先交付儲存與下載，再交付公開網址與 CSP

## 選擇

選項 1。

## 理由

公開網址與 CSP 必須一起交付，否則海報會被擋下或仍連到外站。

## 取捨

變更較大，審查 4 輪才通過。之後超過門檻一律先由使用者選擇。
