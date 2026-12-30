# 待辦：驗證碼偶爾產生失敗（500）

- [x] `CaptchaImageGenerator` 不再產生起點與終點相同的干擾線，並補測試

## 現況

`GET /api/captcha` 偶爾回 500，API log 為 `SixLabors.ImageSharp.Drawing.Shapes.PolygonClipper.ClipperException`。註冊、登入、加入排隊都需要驗證碼，使用者會看到驗證碼載入失敗，須重新取得。

`real-backend-timeout-tests` 開發期間，一次執行的 5798 次請求中出現 3 次。

## 原因

`src/ProjectC.Infrastructure/Captcha/CaptchaImageGenerator.cs` 畫 6 條干擾線，每條的起點與終點各自隨機（160 × 60）。兩點相同時 `DrawLine` 會拋出例外。每張圖的機率約為 6 / 9600 = 1 / 1600，與觀察到的次數相符。

2026-12-30 在拋棄式容器內，以專案鎖定的 ImageSharp 2.1.11、ImageSharp.Drawing 1.0.0 逐點重現：

```text
zero-length: fail 9600/9600
  9600x ClipperException: An error occurred while attempting to clip the polygon. Check input for invalid entries.
short non-zero: fail 0/8448
random non-zero: fail 0/100000
```

另以產品的產生器連續產生圖片：35061 張失敗 19 張、128333 張失敗 93 張，合計約 1 / 1459，與推算相符，沒有看到第二種原因。

## 影響

- 使用者偶爾需要重新取得驗證碼。
- `scripts/run-real-backend-tests.sh` 每次執行會取得許多次驗證碼，偶爾會因此失敗；修好前遇到 `GET /api/captcha 回應 500` 重跑即可。

已由 change `captcha-noise-line-distinct-endpoints` 處理：終點改從起點以外的座標中選，測試以固定的亂數重現。
