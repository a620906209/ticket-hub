# 0002 改分區或座號等於移除舊座位、建立新座位

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-28
- 來源：change `seat-map-editing`（合併 `f28df80`），完整設計見 `openspec/changes/archive/2026-12-28-seat-map-editing/design.md`

## 背景

下單在交易外以未加鎖的資料比對分區，因此既有測試（TP-ORDER-031）要求座位的分區不可變。

## 選項

1. 移除舊座位、建立新座位；組合相同者保留原 Id
2. 讓 `ZoneCode`、`SeatNumber` 可以就地修改

## 選擇

選項 1。

## 理由

下單依賴的前提不變；未使用的座位圖沒有資料參照座位 Id，更換 Id 沒有影響，外鍵 Restrict 是最後防線。

## 取捨

整張修改同時追蹤新舊座位，記憶體用量高於建立座位圖。
