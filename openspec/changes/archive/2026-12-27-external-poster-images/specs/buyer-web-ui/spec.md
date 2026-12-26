## ADDED Requirements

### Requirement: 海報圖片的載入

活動列表與活動詳情頁載入海報時 MUST NOT 向圖片來源送出 `Referer`。活動詳情頁的海報載入失敗時，系統 SHALL 移除圖片，MUST NOT 顯示破圖、佔位圖或錯誤訊息，其他資訊與購票操作不受影響；頁面重新載入活動資料成功後 SHALL 再次嘗試載入。

#### Scenario: BW-POSTER-001 詳情頁海報載入失敗
- **WHEN** 活動詳情頁的海報圖片載入失敗
- **THEN** 頁面移除圖片，沒有錯誤訊息，活動名稱、時間、說明與購票區塊照常顯示

#### Scenario: BW-POSTER-002 失敗後重新載入活動
- **WHEN** 海報載入失敗後，頁面重新取得同一活動的資料並成功（例如下單失敗後更新座位狀態）
- **THEN** 頁面再次顯示海報圖片

#### Scenario: BW-POSTER-003 不送出來源網址
- **WHEN** 列表或詳情頁顯示海報
- **THEN** 圖片請求不帶 `Referer`
