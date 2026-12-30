## Why

`GET /api/captcha` 約每 1500 次有 1 次回 `500`。註冊、登入、加入排隊都需要驗證碼，使用者會看到驗證碼載入失敗，必須重新取得；真實後端測試也會偶爾因此失敗。原因是干擾線的起點與終點隨機到同一個位置時，繪圖套件會拋出例外（待辦見 `docs/todo/2026-12-30-captcha-zero-length-line-todo.md`）。

## What Changes

- 產生驗證碼圖片時，每條干擾線的起點與終點一定不同，不再因隨機結果而失敗。

不在範圍內：

- 干擾線的數量、顏色與粗細，答案內容，圖片尺寸。
- API 路徑、回應欄位、限流、Redis 故障時的行為。
- 升級或更換繪圖套件。
- 前端載入驗證碼失敗時的畫面。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `captcha-verification`：「系統提供圖形驗證碼產生端點」加上干擾線端點必須不同、圖片產生不得因隨機位置而失敗。

## Impact

- 程式：`src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs`。沒有資料表、API 或設定的變更。
- 測試：`tests/ProjectC.Infrastructure.Tests/Captcha/CaptchaImageGeneratorTests.cs`。
- 文件：移除 `README.md` 真實後端測試一節的「已知問題」。
- 規模：1 個 capability、5 項 task，未達拆分門檻，不拆分。
