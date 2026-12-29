## MODIFIED Requirements

### Requirement: 平台管理員可以停權已核准的 Organizer
系統 SHALL 允許 `Admin` 角色使用者將狀態為 `Approved` 的 Organizer 轉為 `Suspended`。只有目前狀態為 `Approved` 的 Organizer 可以被停權；非 `Approved` 狀態（`Pending`／`Rejected`／已是 `Suspended`）呼叫停權端點 MUST 被拒絕，不改變其狀態。停權 MUST NOT 刪除或變更該 Organizer 既有的 Event／Order 等資料庫資料。

停權立即阻擋兩個由本能力自己保證的時機點：(a) 該 Organizer 成員之後嘗試切換操作情境進入該 Organizer（見「會員可以切換目前操作中的 Organizer」需求）；(b) 該成員下一次以 Refresh Token 換發 Access Token 時（見「切換操作情境時同步記錄於 Refresh Token」需求）。**至於既有其他能力要如何感知並強制這個狀態變化**（例如某個已核發、帶有該 Organizer `OrganizerId` claim 的 Access Token，是否可能在過期前仍通過某個其他能力的授權檢查），屬於採用該 claim 做為授權依據的能力自己的責任與範圍，不由本能力保證即時撤銷；這個議題在首個實際採用 `OrganizerId` claim 做授權依據的變更（`event-management-organizer-scoping`）中有明確定義與測試。

除 `event-poster-takedown` 能力的海報列表與 `poster-image-hosting` 能力的管理員圖片端點（皆含被停權 Organizer 的活動）外，平台管理員沒有繞過此限制查看被停權 Organizer 資料的能力，如需其他稽核能力需另開提案。

#### Scenario: ORG-SUSPEND-001 平台管理員停權已核准的 Organizer
- **WHEN** `Admin` 角色使用者對狀態為 `Approved` 的 Organizer 呼叫停權端點
- **THEN** 系統將該 Organizer 狀態轉為 `Suspended`，該 Organizer 全體成員此後 MUST NOT 能再成功切換操作情境進入該 Organizer

#### Scenario: ORG-SUSPEND-002 停權非 Approved 狀態的 Organizer
- **WHEN** `Admin` 角色使用者對狀態非 `Approved` 的 Organizer 呼叫停權端點
- **THEN** 系統 MUST 拒絕並回報狀態衝突，不改變其狀態

#### Scenario: ORG-SUSPEND-003 非 Admin 角色嘗試停權
- **WHEN** 角色非 `Admin` 的已登入使用者呼叫停權端點
- **THEN** 系統回傳 403 禁止存取錯誤，該 Organizer 狀態不變
