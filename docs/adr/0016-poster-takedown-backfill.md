# 0016 以 migration 與補登腳本補上既有的下架紀錄

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-takedown-history`（合併 `2c766d1`），完整設計見 `openspec/changes/archive/2026-12-29-poster-takedown-history/design.md`

## 背景

升版前已下架的海報，以及升版期間舊版執行的下架，都沒有紀錄。

## 選項

1. migration 補登仍下架者，舊版全停後再執行一次可重複的補登腳本
2. 只記錄升版後的操作

## 選擇

選項 1。

## 理由

否則這些海報一恢復，原因就永久遺失。

## 取捨

升版期間在補登完成前不要下架或恢復；已恢復過的無法補回。
