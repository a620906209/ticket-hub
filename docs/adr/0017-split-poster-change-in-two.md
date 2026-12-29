# 0017 海報工作拆成「下架歷史」與「轉存」兩個 change

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-takedown-history`（合併 `2c766d1`），完整設計見 `openspec/changes/archive/2026-12-29-poster-takedown-history/design.md`

## 背景

原本規劃同一批處理下架歷史、回滾檢查與海報轉存。

## 選項

1. 拆成兩個，依序交付
2. 合併成一個

## 選擇

選項 1。

## 理由

兩者可獨立交付，審查範圍較小。

## 取捨

要跑兩次規格、審查與歸檔流程。
