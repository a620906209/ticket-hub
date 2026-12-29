## Why

換發登入狀態時，後端會輪替 Refresh Token。如果後端已完成換發、但回應在途中遺失，用戶端手上只剩已輪替的舊 Token；下一次換發會被判定為重複使用，撤銷該會員所有 Refresh Token，使所有裝置都被登出。網路不穩就會發生，並不是攻擊。

來源：`docs/todo/2026-12-24-buyer-ux-followup-todo.md`「登入狀態延續」。

## What Changes

- 剛輪替的 Refresh Token 在寬限期內（預設 120 秒）可以再次換發：發新的一組，並撤銷尚未使用的接替 Token。
- **放寬安全規則**：目前已輪替的 Token 一律視為重複使用。變更後，只有同時符合「在寬限期內」與「接替 Token 尚未使用或撤銷」才接受；其餘仍撤銷該會員所有 Refresh Token 並回 `401`。
- 寬限期可設定為 0～600 秒，0 為停用，超出範圍無法啟動。
- 以已輪替的 Token 登出時，一併撤銷仍有效的接替 Token。
- 每次寬限期內換發成功記錄一筆 Information log。

不在範圍內：

- 兩個換發**同時**送達時，敗方仍收到 `401`，該瀏覽器需重新登入，其他裝置不受影響。
- 換發端點的限流。
- 全面撤銷、重設密碼、停用帳號遇到併發衝突時回 `500` 的既有行為。
- 立即使已核發的 Access Token 失效；仍於 30 分鐘內自然到期。
- 前端：換發失敗後保留 Token 再試的既有流程已足夠。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `authentication`：新增寬限期規則；調整 Refresh Token 重複使用與登出的規則。

## Impact

- 程式：`RefreshToken`、`RefreshTokenHandler`、`LogoutHandler`、`AuthOptions` 與其註冊。API 路徑、請求與回應格式不變。
- 資料庫：`RefreshTokens` 新增可為 null 的 `UsedAtUtc`，需先套用 migration 再部署新版。
- 設定：`appsettings.json`、`docker-compose.yml`、`.env.example`、`k8s/10-configmap.yaml`。
- 文件：`docs/api-conventions.md`、`docs/2026-11-12-clock-dependencies.md`、`docs/todo/2026-11-02-deployment-prerequisites.md`。
- 規模：1 個 capability、11 項 task，未達拆分門檻，不拆分。
