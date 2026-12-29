# 0019 海報只比對檔頭、不解碼，上限 2 MB

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-29
- 來源：change `poster-rehosting`（合併 `3df433d`），完整設計見 `openspec/changes/archive/2026-12-29-poster-rehosting/design.md`

## 背景

專案的 ImageSharp 有已接受風險的弱點，不適合處理外部內容。

## 選項

1. 只比對檔頭，接受 JPEG／PNG／WebP，2 MB
2. 解碼驗證並轉檔
3. 另外支援 SVG 或 GIF

## 選擇

選項 1。

## 理由

避免用有弱點的套件處理不可信內容；SVG 可夾帶指令；一頁最多 20 張，更大會拖慢買家頁面。

## 取捨

檔頭正確但損壞的圖會被接受，瀏覽器顯示載入失敗；既有超過 2 MB 的海報升版後不再顯示。
