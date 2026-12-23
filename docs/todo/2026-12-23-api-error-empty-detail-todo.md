# API 回傳空白錯誤說明時畫面不顯示錯誤（2026-12-23）

已完成（2026-12-23）：空白 `detail` 改用預設訊息；只防前端（後端沒有回空 `detail` 的已知路徑），`docs/api-conventions.md` 與主規格 `api-error-responses` 補上前端對缺漏、空白或非字串 `detail` 的處理。

## 問題

API 失敗且 `detail` 是空字串時，`ApiError` 的訊息也是空字串。以「錯誤訊息是否為空」判斷失敗的頁面會當成沒有錯誤：不顯示錯誤提示，「場館管理」還會顯示「這個場館還沒有任何座位圖」。

`venue-seat-map-empty-text` 的對抗式審查以模擬回應重現（`ApiError(500, { detail: '' })`）。目前沒有找到後端會回空 `detail` 的路徑，但只粗略搜尋過，屬於防禦性修正。

## 成因

`web/src/api/httpClient.ts` 的 `ApiError` 以 `problem?.detail ?? 預設文字` 取訊息，`??` 不會取代空字串。這是所有頁面共用的程式碼，影響範圍超出場館頁，因此未併入該次變更。

## 待辦

- [x] 先寫失敗測試：`detail` 為空字串（或只有空白）時，`ApiError` 的訊息為「API 請求失敗（狀態碼 …）」。
- [x] 修改 `ApiError`，將空白的 `detail` 視為缺漏；`detail` 有內容時維持原文。
- [x] 執行全套前端測試，確認其他頁面的錯誤顯示不受影響。
- [x] 確認 `docs/api-conventions.md` 是否要註明 `detail` 不得為空。
