## ADDED Requirements

### Requirement: 提交後的快取清除不受請求取消影響

建立活動、開關熱門搶購模式、建立票種，以及訂單建立、取消或逾時釋放造成的庫存異動，在資料庫交易提交成功之後、快取清除之前，若請求已被取消，系統 SHALL 仍清除依本能力其他 Requirement 應清除的每一個快取 key，且操作 SHALL 回報成功，MUST NOT 因該取消而以例外結束。提交之前的取消維持既有行為：不提交，也不清除快取。

#### Scenario: QC-INV-CANCEL-001 建立活動提交後請求被取消
- **WHEN** 建立活動的交易提交成功後，請求在清除快取之前被取消
- **THEN** `query-cache:events:list:v4` 仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-002 開關熱門搶購模式提交後請求被取消
- **WHEN** 開啟或關閉熱門搶購模式的交易提交成功後，請求在清除快取之前被取消
- **THEN** `query-cache:events:list:v4` 仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-003 建立票種提交後請求被取消
- **WHEN** 建立票種的交易提交成功後，請求在清除快取之前被取消
- **THEN** 該活動的票種列表快取與 `query-cache:events:list:v4` 都被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-004 含純計數票種的訂單建立後請求被取消
- **WHEN** 含純計數票種的訂單建立交易提交成功後，請求在清除快取之前被取消
- **THEN** 該活動的票種列表快取仍被清除，操作回報成功並回傳訂單 Id

#### Scenario: QC-INV-CANCEL-005 歸還庫存後請求被取消
- **WHEN** 含純計數票種的訂單取消或逾時釋放的交易提交成功後，該次呼叫在清除快取之前被取消
- **THEN** 該活動的票種列表快取仍被清除，操作回報成功

#### Scenario: QC-INV-CANCEL-006 提交前被取消
- **WHEN** 建立活動在交易提交之前被取消
- **THEN** 活動沒有建立，快取沒有被清除
