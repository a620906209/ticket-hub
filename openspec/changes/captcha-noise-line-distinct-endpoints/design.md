## Context

`CaptchaImageGenerator.DrawImage` 畫 6 條干擾線，每條的起點與終點各自從 160 × 60 個整數座標中隨機選出。兩點相同時 `DrawLine` 拋出 `ClipperException`，`GET /api/captcha` 回 `500`。每張圖的機率約為 6 / 9600 = 1 / 1600；以產品的產生器實測 163394 張失敗 112 張，約 1 / 1459。

2026-12-30 在拋棄式容器內，以專案鎖定的 ImageSharp 2.1.11、ImageSharp.Drawing 1.0.0 確認：

- 起點與終點相同：9600 個位置全部失敗。
- 起點與終點不同：100000 條隨機線、38400 條相鄰座標的線（含繞回圖片另一側的情況）都沒有失敗。
- 採用決策 1 的算法連續畫 60000 張圖，沒有失敗。

## Goals / Non-Goals

**Goals:**

- 不論隨機結果為何，圖片都能產生。
- 測試能固定重現原本的失敗，不靠機率。

**Non-Goals:**

- 改變干擾線外觀或驗證碼的辨識難度。
- 處理繪圖套件的其他例外；沒有觀察到第二種原因，其他例外仍由全域例外處理回 `500`。

## Decisions

### 決策 1：終點從起點以外的座標中選（`docs/adr/0045-captcha-noise-line-end-point.md`）

把 160 × 60 個座標逐列編號為 0～9599：編號 `i` 對應 x = `i % 160`、y = `i / 160`。起點取 `Next(9600)`；終點為起點編號加上 `Next(1, 9600)` 後對 9600 取餘數。位移量介於 1～9599，所以終點必定不同於起點，而且在其餘 9599 個座標中機率相等。每條線固定取兩次亂數，沒有重試迴圈。

### 決策 2：以建構子傳入干擾線的亂數來源（`docs/adr/0046-captcha-noise-random-injection.md`）

`CaptchaImageGenerator` 新增接受 `Random` 的公開建構子，參數命名為 `noiseRandom`；原本的無參數建構子改為傳入 `Random.Shared`。測試傳入固定回傳最小值或最大值的 `Random`，經由公開的 `Generate()` 走完整的繪圖路徑。

- `Random` 不註冊到 DI 容器，容器只能使用無參數建構子，註冊方式與 Scoped 生命週期不變。
- 這個亂數來源只用於干擾線。答案內容仍使用 `RandomNumberGenerator`，`GenerateContent` 維持 `static`，取不到這個欄位。
- 既有測試 `GenerateContent_MethodBody_DoesNotUseGeneralPurposePseudoRandom` 以 `GenerateContent` 與 `DrawImage` 的方法簽章擷取原始碼，因此兩者的簽章與先後順序不變，新增的方法放在 `DrawImage` 之後。

### 決策 3：以 `mutate` 取代整檔的還原驗證

這是 bug fix，須證明測試在沒有這次修正時會失敗。整檔還原會連決策 2 的建構子一起移除，測試只會編譯失敗，不能當作證據。改以 `scripts/verify-test-evidence.sh mutate` 把位移量改為固定 0，只拿掉端點修正，確認兩個案例都拋出 `ClipperException`。

另以三個 mutation 確認測試守得住決策 1 的邊界：位移量下限 1 改為 0、上限 9600 改為 9601、移除取餘數。

2026-12-30 在同一個拋棄式容器內實測像素：最小值案例的 (0, 0) 與最大值案例的 (158, 59) 都由白色變為 212；移除取餘數時 (158, 59) 維持白色，因此最大值案例會失敗。

## 跨模組慣例對照

不適用：不新增或修改 API 端點、錯誤回應、認證、欄位命名或列表端點。正常回應與錯誤格式都不變，只是減少一種 `500`。

## 安全確認

- 輸入驗證、資料庫：此變更不接受外部輸入，也不讀寫資料庫。
- 權限：`GET /api/captcha` 維持匿名與既有限流。
- 干擾線位置不是秘密，可以使用一般亂數；答案仍使用密碼學安全亂數。

## Risks / Trade-offs

- [測試用的建構子是公開的，可能被誤用於答案] → 參數名稱標明用途，`GenerateContent` 為 `static`，既有的原始碼掃描測試仍會檢查。
- [終點的分布與原本略有不同] → 只排除了原本會失敗的那一個座標，外觀沒有差別。

## Migration Plan

沒有資料或設定變更，隨一般部署上線；回滾即還原程式碼。
