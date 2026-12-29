# 0008 改排以活動列鎖與下單互斥，取不到就立即拒絕

- 狀態：由 Claude 代選，已實作，待 Hank 確認
- 日期：2026-12-28
- 來源：change `seat-map-row-correction`（合併 `238d78a`），完整設計見 `openspec/changes/archive/2026-12-28-seat-map-row-correction/design.md`

## 背景

檢查「沒有訂單」與寫入新排之間，買家可能剛好下單。

## 選項

1. 活動列取 `FOR NO KEY UPDATE NOWAIT`，取不到立即回 `409`
2. 設定 `lock_timeout` 等待一段時間
3. 鎖定該排的 `EventSeats`

## 選擇

選項 1。

## 理由

等待熱賣活動時會一直鎖住同一座位圖的其他活動，可能用完連線池；`lock_timeout` 只能縮短影響。鎖活動座位則要鎖「席數 × 活動數」列。

## 取捨

熱賣期間修改可能一直被拒絕；取得鎖後，大量改排會讓下單等待（50,000 席實測 6.9～11 秒），開賣期間不要改。
