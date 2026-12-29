# 0018 海報圖片存 PostgreSQL

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-rehosting`（合併 `3df433d`），完整設計見 `openspec/changes/archive/2026-12-29-poster-rehosting/design.md`

## 背景

API 有 2 個副本、沒有共用磁碟，買家要從本站取得圖片。

## 選項

1. PostgreSQL 獨立資料表
2. 本機 volume
3. 物件儲存

## 選擇

選項 1。

## 理由

多個副本可共用，與活動同一交易提交並隨資料庫備份。volume 無法跨副本；物件儲存要新增基礎設施與憑證。

## 取捨

資料庫會變大，範例 PVC 1 Gi 約可放 400 張最大尺寸的海報；日後可由 Repository 換成物件儲存。
