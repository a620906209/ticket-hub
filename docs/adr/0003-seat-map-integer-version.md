# 0003 以整數版本欄位偵測過期的編輯

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-28
- 來源：change `seat-map-editing`（合併 `f28df80`），完整設計見 `openspec/changes/archive/2026-12-28-seat-map-editing/design.md`

## 背景

兩位管理員同時編輯，或結果不明後重送，都不可覆蓋別人的修改。

## 選項

1. `SeatMap.Version` 整數，每次成功編輯加 1，請求必須帶版本
2. PostgreSQL `xmin`

## 選擇

選項 1。

## 理由

只修改座位時座位圖那一列不會變動，`xmin` 偵測不到；整數版本也讓重送得到 `409` 而不會重複套用。

## 取捨

需要 migration；請求缺少版本時須明確回驗證錯誤，不能當成 0。
