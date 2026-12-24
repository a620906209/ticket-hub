## ADDED Requirements

### Requirement: 排隊狀態查詢回應附帶入場到期時間
`GET /api/events/{id}/queue/entries/me` 的回應 SHALL 包含 `admissionExpiresAtUtc`。回應的 `status` 為 `Admitted` 時，值為該筆排隊紀錄的入場資格到期時間（UTC）；`status` 為 `NotJoined`、`Waiting` 或 `Expired` 時 MUST 為 `null`，包含資料庫仍為 `Admitted` 但查詢時已推導為 `Expired` 的紀錄。此欄位不受 `queueModeEnabled` 影響。

#### Scenario: PQ-STATUS-009 已入場時回傳到期時間
- **WHEN** 已登入會員查詢自己狀態為 `Admitted` 且尚未逾時的排隊紀錄
- **THEN** 回應的 `admissionExpiresAtUtc` 等於該筆紀錄入場時設定的到期時間，並以 UTC 格式序列化

#### Scenario: PQ-STATUS-010 未入場或已逾時時不回傳到期時間
- **WHEN** 已登入會員的排隊狀態為尚未加入、等待中、已標記逾時，或資料庫仍為 `Admitted` 但到期時間已過
- **THEN** 回應的 `admissionExpiresAtUtc` 為 `null`

#### Scenario: PQ-STATUS-011 熱門搶購模式關閉後仍如實回傳
- **WHEN** 會員已入場且尚未逾時，活動的熱門搶購模式被關閉後查詢排隊狀態
- **THEN** 回應的 `queueModeEnabled` 為 `false`，`status` 為 `Admitted`，`admissionExpiresAtUtc` 為該筆紀錄的到期時間
