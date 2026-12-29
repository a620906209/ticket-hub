# 0026 CSP 移除外站圖片，並固定升版與回滾順序

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-rehosting`（合併 `3df433d`），完整設計見 `openspec/changes/archive/2026-12-29-poster-rehosting/design.md`

## 背景

圖片改由本站提供後，可以禁止頁面載入外站圖片。

## 選項

1. 移除 `img-src https:`；順序為 migration、API、web；回滾時 API 與 web 一起退
2. 保留 `https:`

## 選擇

選項 1。

## 理由

由瀏覽器保證買家不會連到外站；依此順序時舊海報中斷最短。

## 取捨

只退回 API 而不退 web，海報會被擋下。
