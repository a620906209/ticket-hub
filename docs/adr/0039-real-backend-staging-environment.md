# 0039 實測環境以 Staging 執行並接受任意驗證碼

- 狀態：已確認（2026-12-30）
- 日期：2026-12-29
- 來源：change `real-backend-timeout-tests`

## 背景

登入、註冊、加入排隊都需要圖形驗證碼。Production 禁止接受任意驗證碼。

## 選項

1. `Development`
2. `Staging`，`Captcha__VerificationMode=AcceptAny`
3. `Production`，從 Redis 讀出驗證碼答案

## 選擇

選項 2。

## 理由

`Staging` 使用與正式相同的映像、錯誤處理與背景服務。選項 1 會走開發專用的初始化。選項 3 要在測試裡繞過驗證碼，也依賴它的儲存方式。

## 取捨

不驗證圖形驗證碼本身與 Production 的啟動檢查，兩者已有其他測試。
