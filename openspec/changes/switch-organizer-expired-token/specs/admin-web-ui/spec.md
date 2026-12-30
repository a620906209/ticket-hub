# Spec Delta

## MODIFIED Requirements

### Requirement: 使用者可透過介面申請建立主辦方
系統 SHALL 提供申請建立主辦方的表單頁面，供已登入使用者填寫主辦方名稱並呼叫 `organizer-management` 能力的申請端點。申請成功後，系統 SHALL 立即呼叫切換操作情境端點——呼叫時 MUST 一併帶入每次送出當下瀏覽器保存的 Refresh Token（比照既有 `/api/auth/refresh` 流程既有的儲存機制，不新增儲存），與一般「我的主辦方」清單頁的切換操作使用同一個前端呼叫邏輯（見「使用者可透過介面查看與切換自己所屬的主辦方」需求）；送出當下沒有保存 Refresh Token 時，系統 MUST NOT 呼叫切換操作情境端點，介面仍依下述方式顯示申請結果（見 `AWU-LIST-012`）。但因新申請預設狀態為 `Pending`，這次自動切換 MUST 被後端依 `organizer-management` 能力的 `ORG-APPLY-005` 規則拒絕；介面 SHALL 依此預期的拒絕結果顯示「申請已送出，待平台審核」，並導向「我的主辦方」清單頁，不導向一般後台頁面，也 MUST NOT 因為自動切換呼叫失敗而顯示錯誤訊息（因為對這個流程而言，切換被拒絕是預期行為，不是異常）。若自動切換呼叫因非預期原因失敗（例如網路逾時、伺服器錯誤，而非 `ORG-APPLY-005` 的預期拒絕），介面 SHALL 仍正常顯示「申請已送出，待平台審核」並導向清單頁（申請本身已成功，自動切換只是附帶的使用者體驗優化，不影響申請結果的呈現，見 `AWU-APPLY-004`）。

#### Scenario: AWU-APPLY-001 申請建立主辦方成功
- **WHEN** 已登入使用者在申請表單填寫有效名稱並送出
- **THEN** 系統呼叫申請端點成功

#### Scenario: AWU-APPLY-002 申請成功後自動嘗試切換，因 Pending 被拒絕
- **WHEN** AWU-APPLY-001 的申請成功後，系統立即帶著使用者目前持有的 Refresh Token 呼叫切換操作情境端點
- **THEN** 後端依新申請的 `Pending` 狀態拒絕這次切換；介面 SHALL 顯示「申請已送出，待平台審核」，導向「我的主辦方」清單頁，MUST NOT 顯示錯誤訊息，也 MUST NOT 導向一般後台頁面

#### Scenario: AWU-APPLY-003 申請表單名稱留空
- **WHEN** 已登入使用者在申請表單留空名稱並嘗試送出
- **THEN** 系統顯示驗證錯誤，不呼叫申請端點

#### Scenario: AWU-APPLY-004 申請成功後自動嘗試切換，因非預期原因失敗
- **WHEN** AWU-APPLY-001 的申請成功後，系統立即呼叫切換操作情境端點，但該次呼叫因網路逾時或伺服器錯誤等非預期原因失敗（並非 `ORG-APPLY-005` 的預期拒絕）
- **THEN** 介面 SHALL 仍顯示「申請已送出，待平台審核」，導向「我的主辦方」清單頁，MUST NOT 顯示錯誤訊息

### Requirement: 使用者可透過介面查看與切換自己所屬的主辦方
系統 SHALL 提供「我的主辦方」清單頁，顯示使用者目前所屬的所有 Organizer 及其狀態（`Pending`／`Approved`／`Rejected`／`Suspended`），以及每筆 Organizer 的「代碼」（Organizer Id 的前 8 個字元），讓同名的 Organizer 可以區分。狀態為 `Approved` 的項目 SHALL 提供「切換」操作，呼叫切換操作情境端點時 MUST 一併帶入每次送出當下瀏覽器保存的 Refresh Token（包含換發登入狀態後的重試），成功後系統 SHALL 導向一般後台首頁；非 `Approved` 狀態的項目 SHALL 顯示對應狀態說明文字，不提供切換操作。導覽列 SHALL 顯示使用者目前切換所在的 Organizer 名稱（尚未切換時顯示提示文字），並提供快速前往「我的主辦方」清單頁的入口。切換成功的回應到達時，若本分頁已登出或已改為其他帳號，系統 MUST NOT 套用這次切換取得的 Access Token，MUST NOT 導向後台首頁，並 SHALL 提示「登入狀態已變更，這次切換沒有套用。」；申請主辦方後的自動切換 SHALL 同樣不套用，但不顯示此提示。送出當下瀏覽器沒有保存 Refresh Token 時，系統 MUST NOT 送出切換請求，並 SHALL 提示「暫時無法確認登入狀態，請稍後再試一次。」，不導向其他頁面；申請主辦方後的自動切換 SHALL 同樣不送出，但不顯示此提示。

#### Scenario: AWU-LIST-001 查看所屬主辦方清單
- **WHEN** 已登入使用者開啟「我的主辦方」清單頁
- **THEN** 系統顯示該使用者目前所屬的所有 Organizer 及其狀態

#### Scenario: AWU-LIST-002 切換到已核准的主辦方
- **WHEN** 已登入使用者在清單頁對一筆狀態為 `Approved` 的 Organizer 點選「切換」
- **THEN** 系統帶著使用者目前持有的 Refresh Token 呼叫切換操作情境端點成功，導向一般後台首頁，導覽列顯示該 Organizer 名稱

#### Scenario: AWU-LIST-003 待審核、已駁回或已停權的主辦方不提供切換操作
- **WHEN** 已登入使用者在清單頁查看一筆狀態為 `Pending`、`Rejected` 或 `Suspended` 的 Organizer
- **THEN** 系統顯示對應狀態說明文字，不提供「切換」操作

#### Scenario: AWU-LIST-004 尚未加入任何主辦方
- **WHEN** 已登入使用者的「我的主辦方」清單為空
- **THEN** 系統顯示提示文字與前往申請表單的入口，不顯示錯誤

#### Scenario: AWU-LIST-005 同名主辦方以代碼區分
- **WHEN** 已登入使用者的清單中有兩筆名稱相同、Id 不同的 Organizer
- **THEN** 兩列各自顯示自己 Id 的前 8 個字元作為代碼，兩列的代碼不同

#### Scenario: AWU-LIST-006 切換回應到達前已改登入其他帳號
- **WHEN** 使用者以 A 帳號點選「切換」，回應到達前本分頁已改為 B 帳號，之後切換成功
- **THEN** 請求使用的 Access Token 仍屬於 B 帳號，不導向後台首頁，並顯示「登入狀態已變更，這次切換沒有套用。」

#### Scenario: AWU-LIST-007 切換回應到達前已登出
- **WHEN** 使用者點選「切換」，回應到達前在本分頁登出，之後切換成功
- **THEN** 本分頁維持登出，之後的請求不帶這次切換取得的 Access Token，不導向後台首頁，並顯示「登入狀態已變更，這次切換沒有套用。」

#### Scenario: AWU-LIST-008 申請後的自動切換回應到達前已換帳號
- **WHEN** 使用者申請主辦方成功後，自動切換的回應到達前本分頁已改為其他帳號，之後切換成功
- **THEN** 請求使用的 Access Token 仍屬於目前的帳號，不顯示切換沒有套用的提示

#### Scenario: AWU-LIST-009 Access Token 過期後第一次切換
- **WHEN** 使用者的 Access Token 已過期、Refresh Token 仍有效，在清單頁對一筆狀態為 `Approved` 的 Organizer 點選一次「切換」
- **THEN** 系統換發登入狀態後，以換發取得的新 Refresh Token 重試切換並成功，導向一般後台首頁，不顯示錯誤訊息

#### Scenario: AWU-LIST-010 點選切換時沒有保存的 Refresh Token
- **WHEN** 清單頁已載入後，瀏覽器保存的 Refresh Token 因另一個分頁而消失，使用者點選「切換」
- **THEN** 系統不呼叫切換操作情境端點，停留在清單頁，並顯示「暫時無法確認登入狀態，請稍後再試一次。」

#### Scenario: AWU-LIST-011 換發後重試前 Refresh Token 消失
- **WHEN** 切換請求回應 `401` 且換發成功，重試送出前瀏覽器保存的 Refresh Token 已消失
- **THEN** 系統不送出重試，停留在清單頁，並顯示「暫時無法確認登入狀態，請稍後再試一次。」

#### Scenario: AWU-LIST-012 申請後的自動切換沒有保存的 Refresh Token
- **WHEN** 使用者申請主辦方成功後，自動切換送出時瀏覽器沒有保存 Refresh Token
- **THEN** 系統不呼叫切換操作情境端點，仍顯示「申請已送出，待平台審核」並導向「我的主辦方」清單頁，不顯示錯誤訊息
