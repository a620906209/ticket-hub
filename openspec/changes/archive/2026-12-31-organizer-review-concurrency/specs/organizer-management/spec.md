# Spec Delta

## ADDED Requirements

### Requirement: 同時審核或停權同一筆 Organizer 時只有先完成的操作生效
多個核准、駁回或停權請求在彼此寫入之前讀到同一筆 `Organizer` 的同一狀態時，系統 SHALL 只讓先完成寫入的請求生效並回報成功。請求在讀取該 Organizer 之後、寫入之前，該筆資料已被別的請求更新時，系統 MUST 拒絕並回傳 409 狀態衝突，MUST NOT 覆蓋已寫入的狀態、審核者與審核時間，MUST NOT 自動重試，也 MUST NOT 回傳 500。409 的說明 SHALL 告知資料已被更新，並請使用者重新整理後確認最新狀態。

#### Scenario: ORG-REVIEW-007 同時核准與駁回同一筆申請
- **WHEN** 兩位 `Admin` 對同一筆 `Pending` 的 Organizer 分別核准與駁回，兩個請求都在對方寫入前讀到 `Pending`
- **THEN** 先完成的請求成功；後完成的請求回傳 409，該 Organizer 的狀態、審核者與審核時間維持先完成者寫入的值

#### Scenario: ORG-REVIEW-008 同時核准同一筆申請
- **WHEN** 兩位 `Admin` 同時核准同一筆 `Pending` 的 Organizer，兩個請求都在對方寫入前讀到 `Pending`
- **THEN** 先完成的請求成功；後完成的請求回傳 409，審核者與審核時間維持先完成者寫入的值

#### Scenario: ORG-SUSPEND-004 同時停權同一筆 Organizer
- **WHEN** 兩個停權請求同時作用於同一筆 `Approved` 的 Organizer，兩者都在對方寫入前讀到 `Approved`
- **THEN** 先完成的請求成功；後完成的請求回傳 409，該 Organizer 狀態為 `Suspended`
