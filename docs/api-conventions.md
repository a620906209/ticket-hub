# API 跨模組共用慣例

> 本文件整理**目前程式碼實際採用**的跨模組決策（認證、錯誤格式、資料命名），來源以括號標註。
> 標「不一致」「待決定」者是現況與意圖不一致之處，尚未做決定，不代表已核准的規則。
> **長期有效的現況文件，請勿刪除或改名。** 被下列位置固定引用：`CLAUDE.md`、`.claude/rules/backend.md`、`.claude/rules/openspec.md`、`README.md`、`openspec/config.yaml`（design 規則）、`.claude/agents/` 的 `spec-reviewer`／`strict-reviewer`；`scripts/check-doc-paths.sh`（CI 的 docs 工作）會在路徑失效時失敗。刪除、改名或移動前須先更新這些引用。
> 2026-11-07 依 `src/` 與 `web/src/api/httpClient.ts` 反推建立。

## 1. 認證與授權

| 項目 | 現況 | 來源 |
|---|---|---|
| 機制 | JWT Bearer；Access Token + Refresh Token | `AuthenticationServiceCollectionExtensions.cs` |
| Access Token 效期 | 預設 30 分鐘（可設 1–1440） | `JwtOptions.AccessTokenExpirationMinutes` |
| Refresh Token 效期 | 預設 14 天 | `AuthOptions.RefreshTokenExpirationDays` |
| Refresh Token 寬限期 | 剛輪替的 Refresh Token 在接替者尚未使用時可再次換發（寬限期內可多次），每次以新的接替者取代前一個，預設 120 秒（0–600，0 停用），從第一次輪替起算；超出條件視為重複使用，撤銷該會員所有 Token。以已輪替的 Token 登出會撤銷接替者。切換主辦方不適用寬限期 | `AuthOptions.RefreshTokenReuseGraceSeconds`、`RefreshTokenHandler`、`LogoutHandler` |
| 驗證項目 | Issuer、Audience、Lifetime、簽章金鑰皆驗證；ClockSkew 30 秒；SigningKey ≥ 32 字元，啟動時驗證（Fail Fast） | 同上 |
| Claim | `MapInboundClaims = false`；角色用 `ClaimTypes.Role`；主辦方用自訂 `CustomClaimTypes.OrganizerId` | `JwtTokenService`、`CustomClaimTypes` |
| Policy | `AdminOnly`（角色 Admin）、`RequireOrganizerContext`（token 須帶合法 OrganizerId） | `AuthorizationPolicies` |
| Controller 預設 | 會員資源類 Controller 以 `[Authorize]` 保護；`/api/admin/*` 用 Policy；匿名端點僅 `auth`、`captcha`、公開活動查詢、海報圖片 `GET /api/posters/{imageId}`（只回傳未下架活動的圖片；已下架海報由 `AdminOnly` 的 `GET /api/admin/posters/{eventId}/image` 讀取） | 各 Controller |
| 前端 | 統一由 `httpClient.ts` 加 `Authorization: Bearer`；收到 401 時 single-flight 換發一次並重放原請求，重試後仍 401 則丟出錯誤。請求內容含會隨換發改變的值（切換主辦方的 Refresh Token）時，以 `getBody` 在每次送出時取得，不在呼叫當下固定。換發只有在後端回 401／404 時視為拒絕（清除登入狀態）；其他失敗保留 Refresh Token，丟出前端自建的 `ApiError(503, title: SessionRenewalUnavailable)`，原請求未執行。切換主辦方送出時沒有保存的 Refresh Token（首次送出，不經換發；或換發成功後、重試前消失）也丟出同一錯誤，該次請求不送出。同一瀏覽器的分頁以 Web Locks 依序換發（等候上限 30 秒，逾時視為暫時無法換發）。換發後的帳號（`sub`）與原請求送出時不同時不重放，丟出前端自建的 `ApiError(503, title: SessionAccountChanged)`。換發期間登出或改登入其他帳號時，結果作廢並撤銷新核發的 Token；登入期間在本分頁登出時，登入以前端自建的 `title: LoginCancelled` 失敗。這些 `title` 只存在於前端，不列入下方 `ErrorType` 對照 | `web/src/api/httpClient.ts`、`web/src/stores/auth.ts` |

## 2. 錯誤格式

所有錯誤回應為 RFC 7807 `ProblemDetails`（`application/problem+json`）。框架層錯誤（500／400／408／413／429／503）的 Content-Type 一律為 `application/problem+json`（不附 charset），唯一例外是 `HostFiltering` 的 400（見「框架層錯誤」，本文為框架預設、無 `ProblemDetails`），詳見 `api-error-responses` 主 spec；寫出統一走 `ProblemDetailsResponseWriter`。

### 業務錯誤（Handler 回傳 `Result`）

由 `ResultExtensions.CreateProblemResult` 統一轉換：`Title = ErrorType.ToString()`、`Detail = error.Message`、`Status` 依下表，並帶 `traceId` extension（值為 `HttpContext.TraceIdentifier`，與 log 的 `TraceId` 相同）。**`Title` 是前端判斷錯誤種類的穩定代碼**，不可隨意改名。

| ErrorType | HTTP | 備註 |
|---|---|---|
| Validation | 400 | |
| InvalidTicketSignature | 400 | 前端依 Title 區分泛用 400 |
| CaptchaInvalid | 400 | 同上 |
| Unauthorized | 401 | |
| Forbidden | 403 | |
| QueueAdmissionRequired | 403 | 前端據此導向排隊畫面 |
| RealNameRequired | 403 | 前端據此導向實名登記 |
| NotFound | 404 | |
| Conflict | 409 | |
| HolderVerificationRequired | 409 | 與「已核銷」的 Conflict 區分 |
| SalesNotOpen / SalesClosed | 409 | 活動狀態不允許，刻意不用 403 |

新增 `ErrorType` 時必須同步在 `ResultExtensions` 加對應 status；未列出的類型會落入 `_ => 400`。

### 框架層錯誤

- Host 驗證：`AllowedHosts` 設為明確清單時（K8s ConfigMap；`appsettings.json` 預設 `*` 不限制），`Host` 不在清單內的請求由框架 `HostFiltering` 在進入應用程式管線前回 400，**回應為框架預設，無 `ProblemDetails` 本文、無 `traceId`**（有意偏離，理由見 edge-security-headers design.md「跨模組慣例對照」）；不論路徑，含 `/health/*`。探針須帶清單內的 `Host`（`k8s/40-api.yaml` 為 `Host: api`），維運以 port-forward 直連須用 `-H 'Host: localhost'`。
- 同源、無 CORS：前端與 API 皆由同一個 nginx 來源提供，API 不註冊 CORS（沒有任何 `Access-Control-Allow-*` 標頭，預檢請求也不處理）；日後若前端與 API 分屬不同來源，須另開 change 決定 CORS 政策，不可只加一個寬鬆 policy。以 `EdgeBoundaryNoCorsNoHstsTests` 固定。
- `GlobalExceptionHandler`：未預期例外 → 500，`Title = "InternalServerError"`；`BadHttpRequestException` → 其原本狀態碼，`Title` 為機器代碼：413 `PayloadTooLarge`、408 `RequestTimeout`、400 `BadRequest`，其他狀態碼為 reason phrase 僅保留英數字元（框架無 reason phrase，或移除非英數字元後為空字串時 `BadRequest`）。皆帶 `traceId` extension，不含 `Detail`。
- 資料庫逾時：命令逾時（`Database:CommandTimeoutSeconds`）或連線池耗盡等待逾時（`Database:ConnectionTimeoutSeconds`）→ 503，`application/problem+json`，`Title = "ServiceUnavailable"`，帶 `traceId` extension，不含 `Detail`；Log 為 Warning 且不記錄例外物件。判定在 `DatabaseTimeoutDetector`：例外鏈中有內含 `TimeoutException` 的 `NpgsqlException`。其他資料庫例外仍為 500。
- 認證挑戰／授權拒絕：JWT 認證 scheme 產生的 401（未帶、無效或過期 token）與 403（角色或 Policy 不足、控制器 `Forbid()`）為 `application/problem+json`，含 `status`、`Title`（`Unauthorized`／`Forbidden`）與 `traceId`（`HttpContext.TraceIdentifier`），不含 `Detail`；401 的狀態碼與 `WWW-Authenticate` header 與框架預設逐字相同。業務失敗轉換的 401／403 不屬此類，仍帶原 `Detail`。實作在 `JwtBearerProblemDetailsResponses`。
- 限流：429，`Title = "TooManyRequests"`，帶 `Retry-After` header（若可得）與 `traceId`。
- 公開讀取限流：匿名 `GET /api/events*`（`EventsController` 類別層級 `[EnableRateLimiting("public-read")]`）超額回 429（格式同上），預設 120 次／60 秒，設定節 `PublicReadRateLimiting`（`PermitLimit`、`WindowSeconds`，啟動時 fail-fast 驗證）。限流分區 key（`public-read`、login、captcha、`password-reset-request` 共用）為還原後的用戶端 IP：`UseForwardedHeaders` 只信任 `ForwardedHeaders:TrustedNetworks`（CIDR 清單，預設 10/8、172.16/12、192.168/16、127/8、::1/128；`ForwardLimit=1`；格式錯誤啟動失敗）來源送的 `X-Forwarded-For`，非信任來源偽造的標頭一律忽略。nginx 須以 `$remote_addr` 覆寫（不可 append）`X-Forwarded-For`。compose 對外發布 API 連接埠（8080）時，宿主機直連的來源是 Docker bridge 閘道、落在預設信任網段，`X-Forwarded-For` 可被偽造，僅限開發環境。
- 申請重設密碼限流：匿名 `POST /api/auth/password-reset/request` 用獨立政策 `password-reset-request`（不與 `login` 共用計數），依用戶端 IP 分區，預設 5 次／300 秒，設定節 `PasswordResetRateLimiting`（`PermitLimit`、`WindowSeconds`，啟動時驗證）。驗證失敗的請求也計入額度；超額回 429（格式同上），且不產生重設 Token。
- 海報圖片限流：`GET /api/posters/{imageId}` 用獨立政策 `poster-image`（不共用 `public-read`，一頁活動列表就會讀 20 張），依用戶端 IP 分區，預設 600 次／60 秒，設定節 `PosterImageRateLimiting`（`PermitLimit`、`WindowSeconds`，啟動時驗證）。
- 海報圖片並行限制：兩個圖片端點在每個 API 實例合計最多同時處理 8 個請求，另可排隊 200 個，超過回 429（格式同上；沒有 `Retry-After`）。只套用在標記 `[PosterImageConcurrency]` 的端點。
- 建立活動限流：政策 `create-event`，依主辦方（`OrganizerId`）分區，預設 10 次／60 秒，設定節 `CreateEventRateLimiting`（啟動時驗證）。
- 座位圖編輯限流：整張修改與設定排兩個端點共用政策 `edit-seat-map`，依管理員會員 Id 分區，預設 10 次／60 秒，設定節 `SeatMapEditRateLimiting`（`PermitLimit`、`WindowSeconds`，啟動時驗證）。通過授權的請求不論結果都計入額度，401／403 不計；超額回 429（格式同上）。
- 限流與並行限制都由各 API 實例各自計數，多副本時實際額度最多約為設定值乘以副本數。

### 建立活動的海報錯誤

外站海報由後端在建立活動時下載。網址格式不符由 Validator 回 400 `Validation`（含 `errors`）；下載失敗、超過 2 MB、格式不是 JPEG／PNG／WebP 由 Handler 回 400 `Validation`，**只有 `detail`、沒有 `errors`**（前端直接顯示 `detail`）。主辦方存到本站的海報達上限（`PosterImageStorage:MaxImagesPerOrganizer`，預設 100）回 409 `Conflict`。下載的網路類失敗與被拒絕的位址用同一段訊息，不讓呼叫者藉此探測內部網路。

### 驗證錯誤的逐欄位 `errors`

- 請求 Validator（FluentValidation）失敗的 400 `Validation` 為 `ValidationProblemDetails`：除 `status`、`title`、`detail`、`traceId` 外，另含 `errors`（`{ "欄位": ["訊息", ...] }`）。`detail` 仍是所有訊息依回報順序以單一空白串接的字串，只讀 `detail` 的 client 不受影響。
- Handler 以 `ValidationResult.ToValidationError()` 轉換（`Error.Validation(message, fieldErrors)`）；業務規則類的 `Validation` 錯誤（例如下單「所選項目不屬於同一個活動」）沒有對應欄位，維持 `Error.Validation(message)`，回應不含 `errors`。
- 鍵格式由 WebApi 的 `FieldErrorKeyFormatter` 決定：以 `.` 分隔的每一段首字母轉小寫、其餘不變，集合索引保留（`Selections[0].Quantity` → `selections[0].quantity`）；轉換後相同的鍵合併其訊息。
- 模型繫結失敗（JSON 格式錯誤、型別不符、非 nullable 參考型別缺漏或為 null 的隱含必填）由 `InvalidModelStateResponseFactory` 輸出同格式：`title = Validation`、無 `detail`、`traceId` 取 `HttpContext.TraceIdentifier`（不再是 Activity id）。框架內部的鍵會被處理：移除 `$.` 前綴（括號路徑如 `$['x y']` 移除 `$` 後括號段原樣保留）、濾除 action 的 body 參數名稱鍵；只剩這類鍵或本文為空時，訊息列在空字串鍵 `""` 下。
- 前端 `ApiError.problem.errors` 保留此欄位，但 `ApiError.message` 仍取 `detail`（缺漏、空白或不是字串時改用含狀態碼的通用文字）；目前沒有畫面依 `errors` 逐欄位顯示。

### 前端逾時與結果不明

- 前端逾時由 `web/src/api/httpClient.ts` 設定：查詢（GET）30 秒、寫入（其餘方法）90 秒，含讀取回應內容；換發 Token 與重送各自計時。逾時丟出 `RequestTimeoutError`。寫入高於 nginx 預設的 60 秒，正式環境通常先收到閘道的 504。
- 寫入操作遇到逾時、網路中斷、502 或 504 時視為**結果不明**（`web/src/utils/errors.ts` 的 `isUnknownResult`）：後端可能已完成，前端不可顯示為失敗，須提示如何確認，也不自動重送。兩個例外：登出不顯示錯誤；換發 Token 逾時或失敗時，原請求確定沒有執行，以登入狀態的錯誤呈現（原請求的 401、`SessionRenewalUnavailable` 或 `SessionAccountChanged`），不視為結果不明。
- 500 與 503 仍視為失敗：503 由後端的資料庫逾時，或前端的 `SessionRenewalUnavailable`、`SessionAccountChanged` 產生。

### 不一致／待決定

（目前無）

## 3. 資料命名

| 項目 | 現況 | 來源 |
|---|---|---|
| 路由 | `api/{小寫複數資源}`；管理端為 `api/admin/{資源}`；例外：`api/auth`、`api/captcha`、`api/events/{id:guid}/queue`。無版本號 | `[Route]` 彙整 |
| JSON 欄位 | `AddControllers()` 預設 → camelCase；未自訂 `JsonNamingPolicy`、未註冊 `JsonStringEnumConverter`（enum 序列化方式需依個別 DTO 確認，已知狀態欄位多為 `ToString()` 後的字串） | `Program.cs` |
| DB | EF Core 預設：表名 PascalCase 複數（`Events`、`EventSeats`、`Members`），未使用 snake_case 轉換 | `Configurations/*` |
| 時間 | 一律 UTC，由 `IDateTimeProvider.UtcNow`（`DateTime`）取得，禁止直接用 `DateTime.UtcNow` | `IDateTimeProvider` |
| 時間欄位後綴 | `DateTime` 時間欄位一律以 `Utc` 結尾（`HeldUntilUtc`、`ExpiresAtUtc`）。範圍：Domain、Application、WebApi 組件中 public 型別的 public 實例屬性（不含方法參數）；唯一例外是 `IDateTimeProvider.UtcNow`（.NET 慣用名）。由 `UtcSuffixNamingRuleTests` 強制，新增例外須在該測試寫明理由 | `UtcSuffixNamingRuleTests` |
| 列表分頁 | offset 分頁（`list-pagination` 能力）：查詢參數 `page`（從 1 起，預設 1、上限 10000）、`pageSize`（預設 20、上限 100）；回應 `{ items, page, pageSize, totalCount }`；`page`／`pageSize` 越界或非整數回 400 `Validation`（逐欄位 `errors`，鍵為小寫 `page`／`pageSize`），不靜默截斷；`page` 超過最後一頁回 200 與空 `items`（`totalCount` 為實際總數）；排序必須確定（預設 `CreatedAtUtc` 新到舊、`Id` 升冪；`GET /api/events` 例外，見下）。共用型別為 `PageRequest`／`PageRequestValidator`／`PagedResultDto<T>`（`Application/Common/Paging`）。**已套用**：`GET /api/orders`、`GET /api/admin/orders`、`GET /api/admin/events`（`admin-event-list-pagination`，排序為 `CreatedAtUtc` 新到舊、null 最後、`Id` 升冪）、`GET /api/admin/posters`（`event-poster-takedown`，AdminOnly、跨主辦方列出有海報的活動，排序同 `GET /api/admin/events`）、`GET /api/admin/seatmaps`（`seat-map-editing`，AdminOnly、全部場館的座位圖；`SeatMap` 沒有建立時間，排序例外為場館名稱、場館 `Id`、座位圖 `Id` 升冪）。`GET /api/events`（`public-event-list-pagination`，公開；排序為販售中、尚未開賣、已停售，前兩組依 `StartAtUtc` 近到遠、已停售新到舊，同時間依 `Id` 升冪，每次請求依當下時間計算；後端單一整份快取 `query-cache:events:list:v4` 在記憶體排序與切頁，不同 `page`／`pageSize` 共用同一筆快取，舊鍵 `list`、`list:v2`、`list:v3` 不讀不寫；單一活動端點 `GET /api/events/{id}` 與分頁無關，仍可取得任何一頁的活動）。**判定不做分頁**：`GET /api/admin/venues`（少量固定資料）、`GET /api/organizers/mine`（受限於單一會員的 Organizer 數）、`GET /api/admin/organizers`（全平台主辦方清單，會隨申請增加，目前規模可接受並列為觀察項目，觸發條件與追蹤見 `docs/todo/2026-11-11-admin-organizers-pagination-todo.md`：超過 200 筆即另案分頁） | `order-list-pagination` |

## 4. 修改本文件的時機

- 新增 `ErrorType`、Policy、Claim 或路由前綴時。
- 決定上方「待決定」項目時：先在對應 change 的 `design.md` 記錄決策，再回頭更新本文件。
- 新增或改造列表端點的分頁（含 `GET /api/events`）時：更新第 3 節「列表分頁」列的「已套用」「後續 change」清單。
- 提案偏離本文件任何一條，或導入新的跨模組慣例時：在該 change 的 `design.md`「跨模組慣例對照」小節記錄理由，並於同一 change 更新本文件。
- 變更路由命名例外、新增回傳集合的 Handler（含判定不分頁的清單）時：同步更新 `ApiConventionRuleTests` 的例外清單與本文件第 3 節；新增例外須寫明理由。
- 變更時間欄位後綴規則或其例外清單時：同步更新 `UtcSuffixNamingRuleTests` 與本文件第 3 節。
