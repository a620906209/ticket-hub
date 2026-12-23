# 場館明細過期回應的防護缺少測試（2026-12-23）

已完成（2026-12-23）：補 3 個測試，逐一改壞三處防護皆有測試失敗；正式程式碼未改。

## 問題

`web/src/pages/admin/VenueListPage.vue` 切換場館時的下列防護目前運作正確，但改壞後 `VenueListPage.test.ts` 的 35 個測試仍全部通過（`venue-seat-map-empty-text` 對抗式審查以 mutation 確認）：

- `loadSelectedVenueDetail` 的 `finally`：過期回應不得結束「載入中」。改壞時，點場館 A 再點場館 B，A 先回應而 B 仍在查詢，畫面會誤顯示「這個場館還沒有任何座位圖」。
- `loadSelectedVenueDetail` 的 `catch`：過期的失敗回應不得顯示在目前場館。
- `selectVenue` 清空座位圖清單：改壞時，A 有座位圖而 B 查詢失敗，B 的標題下會顯示 A 的座位圖。

既有測試只涵蓋 B 先回應、A 後回應的順序。

## 待辦

- [x] 補測試：A 先成功、B 尚未回應時，不顯示空白訊息且仍為載入中。
- [x] 補測試：A 先失敗、B 尚未回應時，不顯示 A 的錯誤與空白訊息。
- [x] 補測試：A 有座位圖、切換到 B 且查詢失敗時，不顯示 A 的座位圖。
- [x] 逐一改壞上述三處防護，確認對應測試會失敗。
