## MODIFIED Requirements

### Requirement: 編輯座位圖端點放寬本文上限
系統 SHALL 對整張修改座位圖（`PUT /api/admin/seatmaps/{seatMapId}/seats`）與設定排（`PATCH /api/admin/seatmaps/{seatMapId}/rows`）端點套用 10,485,760 bytes（10MB）的本文上限，取代全域上限。本文超過此上限時 MUST 回傳 413，不修改座位圖。

#### Scenario: RBL-016 編輯座位圖本文超過全域上限但未超過端點上限
- **WHEN** `Admin` 分別對兩個端點送出大於 1,048,576 bytes、小於 10,485,760 bytes 的有效內容
- **THEN** 系統皆回傳 204

#### Scenario: RBL-017 編輯座位圖本文超過端點上限
- **WHEN** `Admin` 分別對兩個端點送出 10,485,761 bytes 的本文
- **THEN** 系統皆回傳 413，座位圖不變
