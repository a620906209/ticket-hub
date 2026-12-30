# 0054 切換主辦方的請求內容在每次送出時產生

- 狀態：由 Claude 代選，待 Hank 確認
- 日期：2026-12-31
- 來源：change `switch-organizer-expired-token`

## 背景

切換主辦方的請求內容帶有 Refresh Token。Access Token 過期時前端會換發並重試，但重試沿用舊的請求內容，其中的 Refresh Token 已被輪替，後端回 401。

## 選項

1. 前端在每次送出時才產生請求內容
2. 頁面收到 401 後，自行以新的 Refresh Token 再呼叫一次
3. 後端接受寬限期內剛輪替的 Refresh Token

## 選擇

選項 1。

## 理由

Access Token 已是在送出時讀取，選項 1 讓請求內容採用同一個做法，兩個呼叫端不必各自處理重試。選項 2 會在既有的重試之外多一次重試，且兩個頁面要重複實作。選項 3 會放寬 Token 的使用條件，只為了配合前端送出舊值。

## 取捨

`httpClient.ts` 多一個目前只有一處使用的選用欄位。
