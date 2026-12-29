## MODIFIED Requirements

### Requirement: 使用者可透過介面查看與切換自己所屬的主辦方
系統 SHALL 提供「我的主辦方」清單頁，顯示使用者目前所屬的所有 Organizer 及其狀態（`Pending`／`Approved`／`Rejected`／`Suspended`），以及每筆 Organizer 的「代碼」（Organizer Id 的前 8 個字元），讓同名的 Organizer 可以區分。狀態為 `Approved` 的項目 SHALL 提供「切換」操作，呼叫切換操作情境端點時 MUST 一併帶入使用者目前持有的 Refresh Token，成功後系統 SHALL 導向一般後台首頁；非 `Approved` 狀態的項目 SHALL 顯示對應狀態說明文字，不提供切換操作。導覽列 SHALL 顯示使用者目前切換所在的 Organizer 名稱（尚未切換時顯示提示文字），並提供快速前往「我的主辦方」清單頁的入口。切換成功的回應到達時，若本分頁已登出或已改為其他帳號，系統 MUST NOT 套用這次切換取得的 Access Token，MUST NOT 導向後台首頁，並 SHALL 提示「登入狀態已變更，這次切換沒有套用。」；申請主辦方後的自動切換 SHALL 同樣不套用，但不顯示此提示。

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
