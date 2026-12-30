---
paths:
  - "**/*.cs"
  - "**/*.csproj"
---

# 後端規範（EF Core、DI、錯誤處理、非同步）

分層與資料存取規則在 `CLAUDE.md`「架構強制規則」，本檔不重複。

## EF Core

- 查詢檢查 N+1：依需求使用 `Include`、projection 或 `AsSplitQuery`
- Domain Entity 內部狀態一律 `private set`，外部只能透過方法修改（Rich Domain Model，禁止 Anemic Domain Model）。`DomainEntityEncapsulationTests` 強制 setter／欄位；集合型屬性的外部修改不在檢查範圍，靠 review
- Value Object、Domain Event 非必要不用；同一驗證邏輯在多處重複時才導入 Value Object

## DI 生命週期原則

依判準選擇 lifetime，不得憑直覺：

| Lifetime | 判準 | 典型例子 |
| --- | --- | --- |
| **Transient** | 無狀態、輕量，每次注入都該是新的 instance | Validator、Mapper |
| **Scoped** | 狀態綁定單一 HTTP request 生命週期 | `DbContext`、Unit of Work |
| **Singleton** | 全域共用、無狀態、必須 thread-safe | `IOptions<T>`、`IMemoryCache`、`IDateTimeProvider` |

- 禁止將 `DbContext` 或任何持有它的物件註冊為 Singleton（多執行緒共用同一個 context 會造成資料錯亂）。建構子相依由 `DependencyInjectionValidationTests`（`ValidateOnBuild`）強制；工廠 lambda 與 open generic 檢查不到，靠 review
- 不確定時用 **Scoped**，並在 commit／PR 說明標注理由待確認

## 錯誤處理與例外

- **例外拋出時機**：僅在「無法在當層合理處理」時才拋出；可預期的業務失敗優先用 Result 型別／明確回傳值，不以例外控制流程
- **全域處理**：一律由全域 `IExceptionHandler`／exception middleware 轉換為 `ProblemDetails`，Controller 內不散落 try-catch
- **例外包裝**：重拋須保留原始堆疊（`throw;` 而非 `throw ex;`），必要時包成領域例外並帶上內部例外
- **Log 規範**：錯誤一律結構化 log（含 correlation id），不得記錄敏感資訊（密碼、token、個資需遮蔽）
- 認證、`ProblemDetails` 的 `Title` 代碼與狀態碼對照、資料命名見 `docs/api-conventions.md`；新增 `ErrorType`、Policy、Claim 或路由前綴時須同步更新

## 非同步

- I/O 操作（DB、HTTP、檔案）一律 `async`／`await`，不用 `.Result`／`.Wait()` 阻塞
- 公開的非同步方法一律接受並向下傳遞 `CancellationToken`
- 方法名以 `Async` 結尾
