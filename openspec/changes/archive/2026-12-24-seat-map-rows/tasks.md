# Tasks

> 所有指令在容器內執行。證據一律貼原文。RED 須在修改正式程式碼前取得，且失敗原因是目標行為不符，不是編譯錯誤：先建立只有簽章的骨架（後端新增 `RowLabel` 欄位與參數但不寫入、不驗證；前端純函式回傳空結果），讓測試可執行再取得 RED。

## AC 與測試對應

測試檔縮寫：SMT＝`tests/ProjectC.Domain.Tests/Venues/SeatMapTests.cs`、CSV＝`tests/ProjectC.Application.Tests/Venues/CreateSeatMap/CreateSeatMapRequestValidatorTests.cs`、CSH＝同資料夾 `CreateSeatMapHandlerTests.cs`、GSM＝`tests/ProjectC.Application.Tests/Venues/GetSeatMapById/GetSeatMapByIdHandlerTests.cs`、ROWDB＝`tests/ProjectC.Infrastructure.Tests/Venues/SeatRowLabelPersistenceTests.cs`、AVC＝`tests/ProjectC.WebApi.Tests/Admin/AdminVenuesControllerTests.cs`、EVC＝`tests/ProjectC.WebApi.Tests/Events/EventsControllerTests.cs`、KES＝`tests/ProjectC.WebApi.Tests/RequestBodyLimits/RequestBodyLimitsKestrelTests.cs`、DRAFT＝`web/src/utils/seatMapDraft.test.ts`、EDITOR＝`web/src/pages/admin/SeatMapEditor.test.ts`、VENUE＝`web/src/pages/admin/VenueListPage.test.ts`、ROWS＝`web/src/utils/seatZoneRows.test.ts`、EDP＝`web/src/pages/buyer/EventDetailPage.test.ts`。

| AC | 測試 | 任務 |
| --- | --- | --- |
| EVT-SEAT-ROW-001 | SMT `AddSeat_WithSameNumberInDifferentRow_Throws` | 1.1 |
| 只有空白的排被拒絕 | SMT `AddSeat_WithBlankRowLabel_Throws` | 1.1 |
| EVT-SEAT-ROW-002 | ROWDB `Migration_FromPreviousVersion_KeepsExistingSeatsWithNullRowLabel`（先套用到前一版 migration、寫入座位，再升級後讀取） | 1.2 |
| 欄位寫入與讀回、長度上限 | ROWDB `SeatMap_WithAndWithoutRowLabel_RoundTrips`、`SeatMap_WithRowLabelOverTenCharacters_IsRejectedByDatabase` | 1.2 |
| EVT-VENUE-007 | CSH `HandleAsync_WithRowLabels_StoresThemOnSeats`；AVC `CreateSeatMap_WithRowLabels_ReturnsThemInSeatMapDetail`（原始 JSON，含 null 與未提供） | 1.3 |
| EVT-VENUE-008 | CSV `Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError`（空字串、空白、11 字）與 `Validate_WhenRowLabelIsNullOrTenCharacters_Passes`；AVC `CreateSeatMap_WithBlankRowLabel_Returns400AndCreatesNoSeatMap` | 1.3 |
| EVT-VENUE-009 | KES `CreateSeatMap_WithMaxSeatsAndLongestFields_FitsBodyLimit`：序列化 50,000 席最長欄位的本文，斷言位元組數不超過 `CreateSeatMapBytes` 且驗證器判定通過（不寫入資料庫，避免數萬筆寫入拖慢全套） | 1.3 |
| EVT-VENUE-QUERY-007 | GSM 既有明細測試加上排的斷言；AVC 同 EVT-VENUE-007 | 1.3 |
| TP-BROWSE-002 | EVC `GetEventSeats_WithAndWithoutRowLabel_ReturnsRowLabelInJson`（原始 JSON） | 1.3 |
| 其餘 MODIFIED（EVT-VENUE-001～006、EVT-VENUE-QUERY-001～006、008～012、TP-BROWSE-001、003、004、event-catalog 既有兩個座位圖情境） | 既有測試沿用 | 1.3、4.1 |
| AWU-SEATMAP-ROW-001～003 | DRAFT（預覽文字、編排、接續、刪除後不變、未填）；EDITOR 以真實輸入驗證預覽、表格與送出內容，並驗證加入後保留每排座位數 | 2.1 |
| AWU-SEATMAP-ROW-004 | DRAFT、EDITOR（VIP、空白、前後帶空白時送出去空白後的值且「2 個空白＋10 字＋2 個空白」可送出、10 與 11 字、只填排；只填排時 `hasContent` 為 true） | 2.1 |
| AWU-SEATMAP-ROW-006 | EDITOR：以真實的 `el-input-number` 輸入 0、-1、2.5 與清空，斷言欄位值與預覽 | 2.1 |
| AWU-SEATMAP-ROW-005 | VENUE：展開後的文字「A-21（2 排）」「B-1」 | 2.2 |
| admin-web-ui 其餘 MODIFIED 情境 | 既有測試沿用 | 2.1、2.2 |
| BW-ZONE-001、002 | EDP：標題完整文字、選取後「已選 2」且剩餘不變、已無可選座位、同名計數票種不影響；同一分區有兩筆座位制票種時，標題價格與結帳列總金額所用的相同 | 3.2 |
| BW-ZONE-003、004、005 | EDP：以 `isVisible()` 判斷座位區；`aria-expanded`、`aria-controls` 指向實際存在的 id；進出確認步驟與重新載入 | 3.2 |
| BW-ZONE-006 | EDP：尚未開賣與已停售各一例，按標題後座位可見且按鈕沒有 `disabled` | 3.2 |
| BW-ZONE-007 | EDP：自動選位展開 A 區後進出確認步驟並重新載入，A 區仍展開、B 區仍收合 | 3.2 |
| 標題高度至少 44px、標題層級 | EDP：樣式契約 `min-height: 44px`；按鈕的父元素為 `h3` | 3.2 |
| BW-ROW-001、002 | ROWS（分組與自然排序）；EDP（標籤與座位順序） | 3.1、3.2 |
| BW-ROW-003 | EDP：`aria-label`、`title`、排標籤 `aria-hidden` | 3.2 |
| BW-ROW-004 | EDP：掛在 document 上觸發鍵盤事件並檢查焦點 | 3.2 |
| BW-ROW-005 | EDP：樣式契約（排內座位 `flex-wrap: wrap`、排標籤 `flex-shrink: 0`、座位區沒有 `overflow-x`）。實際版面另由 3.3 量測 | 3.2 |
| BW-QUICK-011 | EDP：全部收合時自動選位後，抽中座位的分區皆展開、未抽中的維持收合，且捲動發生在展開之後；抽中多排座位時捲到排序最前的一席，而非號碼最小的一席；抽選失敗時不展開 | 3.2 |
| buyer-web-ui 其餘 MODIFIED 情境（瀏覽、BW-QUICK-001～010、BW-SEAT-A11Y-001～007、BW-FLOW-001～007） | 既有測試沿用；多分區的測試先展開分區再操作。BW-FLOW-001 與 BW-SEAT-A11Y-007 的版面位置另由 3.3 量測 | 3.2、3.3 |

## 1. 後端

- [x] 1.1 `Seat.RowLabel` 與 `SeatMap.AddSeat(zoneCode, seatNumber, rowLabel = null)`：拒絕只有空白的排；唯一性判斷不變。預期 RED：骨架不檢查空白、不保存排，斷言失敗。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests` 全過。
  - RED（修改正式程式碼前）：

    ```text
    == RED 1.1（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
    Failed ProjectC.Domain.Tests.Venues.SeatMapTests.AddSeat_WithBlankRowLabel_Throws(rowLabel: "") [22 ms]
      Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed ProjectC.Domain.Tests.Venues.SeatMapTests.AddSeat_WithBlankRowLabel_Throws(rowLabel: "   ") [3 ms]
      Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
    Failed ProjectC.Domain.Tests.Venues.SeatMapTests.AddSeat_WithSameNumberInDifferentRow_Throws [5 ms]
      Expected RowLabel[0] to be "1", but found <null>.
    Failed!  - Failed:     3, Passed:     8, Skipped:     0, Total:    11, Duration: 78 ms - ProjectC.Domain.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 1.1
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
    Passed!  - Failed:     0, Passed:    11, Skipped:     0, Total:    11, Duration: 54 ms - ProjectC.Domain.Tests.dll (net10.0)
    exit 0

    == mutation 1.1 唯一性納入排
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Venues/SeatMap.cs --from s.SeatNumber == seatNumber) --to s.SeatNumber == seatNumber && s.RowLabel == rowLabel) -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
    mutation: s.SeatNumber == seatNumber) -> s.SeatNumber == seatNumber && s.RowLabel == rowLabel)
    $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~SeatMapTests
    Failed ProjectC.Domain.Tests.Venues.SeatMapTests.AddSeat_WithSameNumberInDifferentRow_Throws [27 ms]
      Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 68 ms - ProjectC.Domain.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

- [x] 1.2 `SeatConfiguration`（長度 10、可為 null）與 migration `AddSeatRowLabel`（只加欄位）。骨架先以 `Ignore` 排除 `RowLabel`，讓模型與現有資料表一致。預期 RED：讀回的排為 null、超過 10 字未被拒絕、升級後查不到 `RowLabel` 欄位的斷言失敗；不得以資料表欄位不存在的例外當作 RED。GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatRowLabelPersistenceTests` 全過。
  - RED（修改正式程式碼前）：在 1.1 的 GREEN 之前、同一個骨架上取得：骨架以 `Ignore` 排除 `RowLabel`，而 EF 無法把建構子參數繫結到被排除的屬性，兩者不能分開取得。

    ```text
    == RED 1.2（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatRowLabelPersistenceTests
    Failed ProjectC.Infrastructure.Tests.Venues.SeatRowLabelPersistenceTests.Migration_FromPreviousVersion_KeepsExistingSeatsWithNullRowLabel [589 ms]
      Expected (RowLabelColumnExistsAsync(dbContext)) to be True, but found False.
    Failed ProjectC.Infrastructure.Tests.Venues.SeatRowLabelPersistenceTests.SeatMap_WithRowLabelOverTenCharacters_IsRejectedByDatabase [57 ms]
      Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
    Failed ProjectC.Infrastructure.Tests.Venues.SeatRowLabelPersistenceTests.SeatMap_WithAndWithoutRowLabel_RoundTrips [78 ms]
      Expected seats.Select(s => s.RowLabel) to be equal to {"VIP", <null>}, but {<null>, <null>} differs at index 0.
    Failed!  - Failed:     3, Passed:     0, Skipped:     0, Total:     3, Duration: 729 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 1.2
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatRowLabelPersistenceTests
    Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3, Duration: 673 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    exit 0

    == mutation 1.2 移除長度上限
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Migrations/20261224032345_AddSeatRowLabel.cs --from character varying(10) --to text -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatRowLabelPersistenceTests
    mutation: character varying(10) -> text
    $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~SeatRowLabelPersistenceTests
    Failed ProjectC.Infrastructure.Tests.Venues.SeatRowLabelPersistenceTests.SeatMap_WithRowLabelOverTenCharacters_IsRejectedByDatabase [53 ms]
      Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
    Failed!  - Failed:     1, Passed:     2, Skipped:     0, Total:     3, Duration: 709 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

- [x] 1.3 `SeatRequest.RowLabel` 與驗證、`CreateSeatMapHandler`、`SeatDto`、`EventSeatDto`、`GetEventSeatsHandler`；完成後對開發資料庫套用 migration。預期 RED：骨架不驗證也不傳遞排，400 與 JSON 內容的斷言失敗。GREEN：Application 與 WebApi 對應測試全過。DTO 欄位還原會造成編譯失敗，因此以 mutation 取代整檔還原：①移除驗證規則；②Handler 不傳排；③`GetEventSeatsHandler` 固定回傳 null；每項都須有測試失敗。
  - RED（修改正式程式碼前）：`CreateSeatMap_WithMaxSeatsAndLongestFields_FitsBodyLimit` 是上限守門測試，骨架階段就通過，沒有 RED。

    ```text
    == RED 1.3 Application（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap|FullyQualifiedName~Venues.GetSeatMapById
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "   ") [11 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "12345678901") [4 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed ProjectC.Application.Tests.Venues.GetSeatMapById.GetSeatMapByIdHandlerTests.HandleAsync_WithSeatMapBelongingToVenue_ReturnsFullSeatList [51 ms]
      Expected result.Value!.Seats {
      ProjectC.Application.Venues.GetSeatMapById.SeatDto
      {
      Id = {04ffc342-77b8-458f-bdcf-bcf1db039673},
      RowLabel = <null>,
      SeatNumber = "1",
      ZoneCode = "A"
      },
      ProjectC.Application.Venues.GetSeatMapById.SeatDto
      {
      Id = {81f085a6-93bd-400a-b4a7-84b9551377ae},
      RowLabel = <null>,
      SeatNumber = "2",
      ZoneCode = "A"
      }
      } to have an item matching (((s.ZoneCode == "A") AndAlso (s.SeatNumber == "1")) AndAlso (s.RowLabel == "3")).
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "") [3 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapHandlerTests.HandleAsync_WithRowLabels_StoresThemOnSeats [16 ms]
      Expected _seatMapRepository.Data.Single().Seats.Select(s => (s.SeatNumber, s.RowLabel)) to be equal to {
      {
      Item1 = "1",
      Item2 = "VIP"
      },
      {
      Item1 = "2",
      Item2 = <null>
      }
      }, but {
      {
      Item1 = "1",
      Item2 = <null>
      },
      {
      Item1 = "2",
      Item2 = <null>
      }
      } differs at index 0.
    Failed!  - Failed:     5, Passed:    16, Skipped:     0, Total:    21, Duration: 259 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 1

    == RED 1.3 WebApi（在修改正式程式碼之前執行）
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~AdminVenuesControllerTests|FullyQualifiedName~EventsControllerTests|FullyQualifiedName~CreateSeatMap_WithMaxSeatsAndLongestFields
    Failed ProjectC.WebApi.Tests.Admin.AdminVenuesControllerTests.CreateSeatMap_WithBlankRowLabel_Returns400AndCreatesNoSeatMap(rowLabel: "   ") [410 ms]
      Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
    Failed ProjectC.WebApi.Tests.Admin.AdminVenuesControllerTests.CreateSeatMap_WithBlankRowLabel_Returns400AndCreatesNoSeatMap(rowLabel: "") [379 ms]
      Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
    Failed ProjectC.WebApi.Tests.Events.EventsControllerTests.GetEventSeats_WithAndWithoutRowLabel_ReturnsRowLabelInJson [415 ms]
      Expected body.RootElement.EnumerateArray().OrderBy(seat => seat.GetProperty("seatNumber").GetString()).Select(seat => seat.GetProperty("rowLabel").GetString()) to be equal to {"2", <null>}, but {<null>, <null>} differs at index 0.
    Failed ProjectC.WebApi.Tests.Admin.AdminVenuesControllerTests.CreateSeatMap_WithRowLabels_ReturnsThemInSeatMapDetail [398 ms]
      Expected detail.RootElement.GetProperty("seats").EnumerateArray().OrderBy(seat => seat.GetProperty("seatNumber").GetString()).Select(seat => seat.GetProperty("rowLabel").GetString()) to be equal to {"VIP", <null>, <null>}, but {<null>, <null>, <null>} differs at index 0.
    Failed!  - Failed:     4, Passed:   106, Skipped:     0, Total:   110, Duration: 23 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 1.3 Application
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap|FullyQualifiedName~Venues.GetSeatMapById
    Passed!  - Failed:     0, Passed:    21, Skipped:     0, Total:    21, Duration: 279 ms - ProjectC.Application.Tests.dll (net10.0)
    exit 0

    == GREEN 1.3 WebApi
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~AdminVenuesControllerTests|FullyQualifiedName~EventsControllerTests|FullyQualifiedName~CreateSeatMap_WithMaxSeatsAndLongestFields
    Passed!  - Failed:     0, Passed:   110, Skipped:     0, Total:   110, Duration: 23 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0
    ```
  - 還原驗證（mutation）：

    ```text
    == mutation 1.3① 移除驗證規則
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/CreateSeatMap/CreateSeatMapRequestValidator.cs --from RuleFor(x => x.RowLabel).NotEmpty().MaximumLength(10).When(x => x.RowLabel is not null); --to  -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap
    mutation: RuleFor(x => x.RowLabel).NotEmpty().MaximumLength(10).When(x => x.RowLabel is not null); ->
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "   ") [21 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "12345678901") [4 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapRequestValidatorTests.Validate_WhenRowLabelIsInvalid_ReturnsRowLabelError(rowLabel: "") [3 ms]
      Expected result.Errors to contain a single item, but the collection is empty.
    Failed!  - Failed:     3, Passed:    14, Skipped:     0, Total:    17, Duration: 255 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0

    == mutation 1.3② Handler 不傳排
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Venues/CreateSeatMap/CreateSeatMapHandler.cs --from , seat.RowLabel); --to ); -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap
    mutation: , seat.RowLabel); -> );
    $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~Venues.CreateSeatMap
    Failed ProjectC.Application.Tests.Venues.CreateSeatMap.CreateSeatMapHandlerTests.HandleAsync_WithRowLabels_StoresThemOnSeats [50 ms]
      Expected _seatMapRepository.Data.Single().Seats.Select(s => (s.SeatNumber, s.RowLabel)) to be equal to {
      {
      Item1 = "1",
      Item2 = "VIP"
      },
      {
      Item1 = "2",
      Item2 = <null>
      }
      }, but {
      {
      Item1 = "1",
      Item2 = <null>
      },
      {
      Item1 = "2",
      Item2 = <null>
      }
      } differs at index 0.
    Failed!  - Failed:     1, Passed:    16, Skipped:     0, Total:    17, Duration: 287 ms - ProjectC.Application.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0

    == mutation 1.3③ GetEventSeats 固定 null
    $ bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEventSeats/GetEventSeatsHandler.cs --from seatTemplate.RowLabel) --to null) -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventsControllerTests
    mutation: seatTemplate.RowLabel) -> null)
    $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~EventsControllerTests
    Failed ProjectC.WebApi.Tests.Events.EventsControllerTests.GetEventSeats_WithAndWithoutRowLabel_ReturnsRowLabelInJson [399 ms]
      Expected body.RootElement.EnumerateArray().OrderBy(seat => seat.GetProperty("seatNumber").GetString()).Select(seat => seat.GetProperty("rowLabel").GetString()) to be equal to {"2", <null>}, but {<null>, <null>} differs at index 0.
    Failed!  - Failed:     1, Passed:    87, Skipped:     0, Total:    88, Duration: 23 s - ProjectC.WebApi.Tests.dll (net10.0)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：N/A。

## 2. 後台

- [x] 2.1 `seatMapDraft.ts` 與 `SeatMapEditor.vue`：每排座位數、接續排號、預覽、表格、手動排；`admin.ts` 的 `SeatInput` 加上選填 `rowLabel`；重新產生 `api.generated.ts`。預期 RED：沒有「每排座位數」欄位與排的內容。GREEN：DRAFT、EDITOR 全過。
  - RED（修改正式程式碼前）：部分編輯器測試的訊息是 `Cannot call setValue on an empty DOMWrapper`，原因是畫面還沒有「每排座位數」或「排」輸入框，即目標行為不存在。

    ```text
    == RED 2.1（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/pages/admin/SeatMapEditor.test.ts
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] formatBatchPreview_WhenSeatsPerRowIsSet_ShowsRowRange
      AssertionError: expected '將產生 A1~A45，共 45 席' to be '將產生 A1~A45，共 45 席，第 1~3 排' // Object.is equality
      Expected: "將產生 A1~A45，共 45 席，第 1~3 排"
      Received: "將產生 A1~A45，共 45 席"
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] expandSeats_WhenBatchHasRows_NumbersEveryNSeats
      AssertionError: expected [ undefined, undefined, …(4) ] to deeply equal [ '1', '1', '2', '2', '3', '3' ]
      - Expected
      + Received
      -   "1",
      -   "1",
      -   "2",
      -   "2",
      -   "3",
      -   "3",
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] expandSeats_WhenBatchDoesNotStartAtOne_CountsRowsFromItsFirstSeat
      AssertionError: expected [ undefined, undefined, …(2) ] to deeply equal [ '1', '1', '2', '2' ]
      - Expected
      + Received
      -   "1",
      -   "1",
      -   "2",
      -   "2",
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-002] addBatch_WhenZoneAlreadyHasRows_ContinuesAfterLargestRow
      AssertionError: expected { zoneCode: 'A', start: 61, end: 80 } to deeply equal { zoneCode: 'A', start: 61, …(3) }
      - Expected
      + Received
      -   "firstRow": 4,
      -   "seatsPerRow": 20,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-002] addBatch_WhenOnlyManualSeatsOrRowlessBatchesExist_StartsFromRowOne
      AssertionError: expected undefined to be 1 // Object.is equality
      - Expected:
      + Received:
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] expandSeats_TrimsRowLabelAndOmitsBlank
      AssertionError: expected [ …(2) ] to strictly equal [ { zoneCode: 'C', …(2) }, …(1) ]
      - Expected
      + Received
      -     "rowLabel": "VIP",
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] validateDraft_LimitsTrimmedRowLabelTo10Characters
      AssertionError: expected '' to be '排的長度不可超過 10 字' // Object.is equality
      - Expected
      + Received
      - 排的長度不可超過 10 字
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] validateDraft_WhenOnlyRowLabelIsFilled_MarksRowIncomplete
      AssertionError: expected [] to deeply equal [ +0 ]
      - Expected
      + Received
      - [
      -   0,
      - ]
      + []
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-001] 每排 20 席：預覽、表格與送出內容都帶排，加入後保留每排座位數
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-002] 同分區接續排號，刪除前一批後不變
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-003] 未填每排座位數時沒有排
      AssertionError: expected [ '刪除' ] to deeply equal [ '—' ]
      - Expected
      + Received
      -   "—",
      +   "刪除",
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 手動座位的排：去除前後空白、空白不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 手動座位的排超過 10 字時顯示原因且不送出，前後空白不計
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 只填排的列視為不完整，也視為尚未儲存的內容
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-006] 每排座位數只接受正整數，清空代表沒有排
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    Test Files  2 failed (2)
    Tests  15 failed | 53 passed (68)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 2.1
    $ docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/pages/admin/SeatMapEditor.test.ts
    Test Files  2 passed (2)
    Tests  68 passed (68)
    exit 0
    ```
  - 重構：N/A。
  - 還原驗證：

    ```text
    == 還原驗證 2.1
    $ bash scripts/verify-test-evidence.sh restore --path web/src/utils/seatMapDraft.ts --path web/src/pages/admin/SeatMapEditor.vue -- docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/pages/admin/SeatMapEditor.test.ts
    $ git stash push -u -- web/src/utils/seatMapDraft.ts web/src/pages/admin/SeatMapEditor.vue
    Saved working directory and index state WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ git stash list
    stash@{0}: WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ docker compose exec -T web npx vitest run src/utils/seatMapDraft.test.ts src/pages/admin/SeatMapEditor.test.ts
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] formatBatchPreview_WhenSeatsPerRowIsSet_ShowsRowRange
      AssertionError: expected '將產生 A1~A45，共 45 席' to be '將產生 A1~A45，共 45 席，第 1~3 排' // Object.is equality
      Expected: "將產生 A1~A45，共 45 席，第 1~3 排"
      Received: "將產生 A1~A45，共 45 席"
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] expandSeats_WhenBatchHasRows_NumbersEveryNSeats
      AssertionError: expected [ undefined, undefined, …(4) ] to deeply equal [ '1', '1', '2', '2', '3', '3' ]
      - Expected
      + Received
      -   "1",
      -   "1",
      -   "2",
      -   "2",
      -   "3",
      -   "3",
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-001] expandSeats_WhenBatchDoesNotStartAtOne_CountsRowsFromItsFirstSeat
      AssertionError: expected [ undefined, undefined, …(2) ] to deeply equal [ '1', '1', '2', '2' ]
      - Expected
      + Received
      -   "1",
      -   "1",
      -   "2",
      -   "2",
      +   undefined,
      +   undefined,
      +   undefined,
      +   undefined,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-002] addBatch_WhenZoneAlreadyHasRows_ContinuesAfterLargestRow
      AssertionError: expected { zoneCode: 'A', start: 61, end: 80 } to deeply equal { zoneCode: 'A', start: 61, …(3) }
      - Expected
      + Received
      -   "firstRow": 4,
      -   "seatsPerRow": 20,
    FAIL  src/utils/seatMapDraft.test.ts > 批次依每排座位數編排 > [AWU-SEATMAP-ROW-002] addBatch_WhenOnlyManualSeatsOrRowlessBatchesExist_StartsFromRowOne
      AssertionError: expected undefined to be 1 // Object.is equality
      - Expected:
      + Received:
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] expandSeats_TrimsRowLabelAndOmitsBlank
      AssertionError: expected [ …(2) ] to strictly equal [ { zoneCode: 'C', …(2) }, …(1) ]
      - Expected
      + Received
      -     "rowLabel": "VIP",
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] validateDraft_LimitsTrimmedRowLabelTo10Characters
      AssertionError: expected '' to be '排的長度不可超過 10 字' // Object.is equality
      - Expected
      + Received
      - 排的長度不可超過 10 字
    FAIL  src/utils/seatMapDraft.test.ts > 手動座位的排 > [AWU-SEATMAP-ROW-004] validateDraft_WhenOnlyRowLabelIsFilled_MarksRowIncomplete
      AssertionError: expected [] to deeply equal [ +0 ]
      - Expected
      + Received
      - [
      -   0,
      - ]
      + []
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-001] 每排 20 席：預覽、表格與送出內容都帶排，加入後保留每排座位數
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-002] 同分區接續排號，刪除前一批後不變
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-003] 未填每排座位數時沒有排
      AssertionError: expected [ '刪除' ] to deeply equal [ '—' ]
      - Expected
      + Received
      -   "—",
      +   "刪除",
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 手動座位的排：去除前後空白、空白不送出
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 手動座位的排超過 10 字時顯示原因且不送出，前後空白不計
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-004] 只填排的列視為不完整，也視為尚未儲存的內容
      Error: Cannot call setValue on an empty DOMWrapper.
    FAIL  src/pages/admin/SeatMapEditor.test.ts > SeatMapEditor 排 > [AWU-SEATMAP-ROW-006] 每排座位數只接受正整數，清空代表沒有排
      AssertionError: 欄位「每排座位數（選填）」: expected undefined to be defined
    Test Files  2 failed (2)
    Tests  15 failed | 53 passed (68)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (55960d4395881b0addd22c8c6bdbe5b21e87ecaf)
    exit 0
    ```


- [x] 2.2 `VenueListPage.vue` 座位清單顯示排。預期 RED：文字只有「A-21」。GREEN：VENUE 全過。
  - RED（修改正式程式碼前）：

    ```text
    == RED 2.2（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > 展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼
      AssertionError: expected [ 'A-21', 'B-1' ] to deeply equal [ 'A-21（2 排）', 'B-1' ]
      - Expected
      + Received
      -   "A-21（2 排）",
      +   "A-21",
    Test Files  1 failed (1)
    Tests  1 failed | 42 passed (43)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 2.2
    $ docker compose exec -T web npx vitest run src/pages/admin/VenueListPage.test.ts
    Test Files  1 passed (1)
    Tests  43 passed (43)
    exit 0
    ```
  - 重構：N/A。
  - 還原驗證：

    ```text
    == 還原驗證 2.2
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/VenueListPage.vue -- docker compose exec -T web npx vitest run src/pages/admin/VenueListPage.test.ts
    $ git stash push -u -- web/src/pages/admin/VenueListPage.vue
    Saved working directory and index state WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ git stash list
    stash@{0}: WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ docker compose exec -T web npx vitest run src/pages/admin/VenueListPage.test.ts
    FAIL  src/pages/admin/VenueListPage.test.ts > VenueListPage 座位圖摘要的空白訊息與展開 > 展開座位圖時以選定場館與座位圖 Id 查詢，並顯示每個座位的分區代碼與座位號碼
      AssertionError: expected [ 'A-21', 'B-1' ] to deeply equal [ 'A-21（2 排）', 'B-1' ]
      - Expected
      + Received
      -   "A-21（2 排）",
      +   "A-21",
    Test Files  1 failed (1)
    Tests  1 failed | 42 passed (43)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (ca803671949142c8afc43871de6e69b0ac15d8fe)
    exit 0
    ```


## 3. 前台

- [x] 3.1 `seatZoneRows.ts`：依排分組與排序。預期 RED：骨架回傳空清單。GREEN：ROWS 全過。
  - RED（修改正式程式碼前）：

    ```text
    == RED 3.1（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/utils/seatZoneRows.test.ts
    FAIL  src/utils/seatZoneRows.test.ts > groupSeatsByZone > [BW-ROW-001] groupSeatsByZone_WhenSeatsUnordered_SortsZonesRowsAndNumbersNaturally
      AssertionError: expected [] to deeply equal [ …(2) ]
      - Expected
      + Received
      - [
      -   {
      -     "rows": [
      -       [
      -         "1",
      -         [
      -           "2",
      -           "10",
      -         ],
      -       ],
      -       [
      -         "2",
      -         [
      -           "21",
      -         ],
      -       ],
      -       [
      -         "10",
      -         [
      -           "200",
      -         ],
      -       ],
      -     ],
      -     "zoneCode": "A",
      -   },
      -   {
      -     "rows": [
      -       [
      -         "1",
      -         [
      -           "1",
      -         ],
      -       ],
      -     ],
      -     "zoneCode": "B",
      -   },
      - ]
      + []
    FAIL  src/utils/seatZoneRows.test.ts > groupSeatsByZone > [BW-ROW-002] groupSeatsByZone_WhenSomeSeatsHaveNoRow_PutsThemInLastRowWithoutLabel
      AssertionError: expected [] to deeply equal [ …(2) ]
      - Expected
      + Received
      - [
      -   {
      -     "rows": [
      -       [
      -         "1",
      -         [
      -           "1",
      -         ],
      -       ],
      -       [
      -         null,
      -         [
      -           "2",
      -         ],
      -       ],
      -     ],
      -     "zoneCode": "A",
      -   },
      -   {
      -     "rows": [
      -       [
      -         null,
      -         [
      -           "9",
      -           "10",
      -         ],
      -       ],
      -     ],
      -     "zoneCode": "B",
      -   },
      - ]
      + []
    FAIL  src/utils/seatZoneRows.test.ts > groupSeatsByZone > [BW-ROW-004] groupSeatsByZone_WhenRowsHaveOverlappingNumbers_ListsSeatsInDisplayOrder
      AssertionError: expected undefined to deeply equal [ '1-5', '2-1', '2-3' ]
      - Expected:
      + Received:
    FAIL  src/utils/seatZoneRows.test.ts > groupSeatsByZone > [BW-ZONE-001] groupSeatsByZone_WithMixedStatuses_CountsOnlyAvailableSeats
      AssertionError: expected undefined to be 2 // Object.is equality
      - Expected:
      + Received:
    Test Files  1 failed (1)
    Tests  4 failed (4)
    exit 1
    ```
  - GREEN：

    ```text
    == GREEN 3.1
    $ docker compose exec -T web npx vitest run src/utils/seatZoneRows.test.ts
    Test Files  1 passed (1)
    Tests  4 passed (4)
    exit 0
    ```
  - 重構：N/A。

- [x] 3.2 `EventDetailPage.vue`：標題、收合、依排顯示、座位名稱、鍵盤順序、自動選位展開。預期 RED：標題只有「A 區」、沒有收合按鈕與排標籤。GREEN：EDP 全過。還原驗證：以腳本還原 `EventDetailPage.vue` 後新測試須失敗。mutation：①自動選位不展開分區；②預設全部展開；③方向鍵用未分組的順序；每項都須有測試失敗。
  - RED（修改正式程式碼前）：部分訊息為「找不到 A 區的標題按鈕」，原因是收合按鈕還不存在。

    ```text
    == RED 3.2（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-QUICK-011] 自動選位後捲到抽中座位中畫面順序最前面的一席，焦點留在按鈕上
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b) 方向鍵、Home、End 只在可選座位間移動、不循環，其他按鍵與修飾鍵組合不攔截
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b2) 焦點停在不可選座位（滑鼠點選 Held 座位）時，方向鍵與 Home／End 不攔截、焦點不移動
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (c) 滑鼠點選座位後，Tab 停留點移到該座位
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (d) 記錄的座位變成不可選並重新載入後，Tab 停留點回到第一個可選座位
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-001] zoneHeading_WithTicketType_ShowsPriceAndAvailableCountAndSelectedCount
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-001] zoneHeading_WithTwoSeatTicketTypesInZone_ShowsSamePriceAsCheckoutBar
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-002] zoneHeading_WhenNoAvailableSeatsOrNoSeatTicketType_ShowsReason
      Error: 找不到 B 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-003] zones_WhenOnlyOne_StartExpanded
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-003] zones_WhenSeveral_StartCollapsedWithHeadingsLinkedToTheirSeats
      AssertionError: expected [ 'A 區座位', 'B 區座位', '搖滾 C 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      +   "搖滾 C 區座位",
      + ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-004] zoneToggle_WhenSignedOut_TogglesOnlyThatZoneWithoutLogin
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-005] zoneExpansion_AfterConfirmStepAndReload_IsKeptWithSelection
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When尚未開賣_StillExpands
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When已停售_StillExpands
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-007] zoneExpandedByQuickPick_AfterConfirmStepAndReload_StaysExpanded
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal [ 'A 區座位' ]
      - Expected
      + Received
      +   "B 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-001、002] seatGrid_WithAndWithoutRows_GroupsByRowInNaturalOrder
      AssertionError: expected [] to deeply equal [ [ '1 排', [ '2', '10' ] ], …(3) ]
      - Expected
      + Received
      - [
      -   [
      -     "1 排",
      -     [
      -       "2",
      -       "10",
      -     ],
      -   ],
      -   [
      -     "2 排",
      -     [
      -       "21",
      -     ],
      -   ],
      -   [
      -     "10 排",
      -     [
      -       "200",
      -     ],
      -   ],
      -   [
      -     null,
      -     [
      -       "5",
      -     ],
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-003] seatName_WithRow_IncludesRowAndHidesVisualLabelFromAssistiveTechnology
      AssertionError: expected 'A 區 37 號，可選' to be 'A 區 2 排 37 號，可選' // Object.is equality
      Expected: "A 區 2 排 37 號，可選"
      Received: "A 區 37 號，可選"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-004] arrowKeys_AcrossRows_FollowDisplayOrderNotSeatNumber
      AssertionError: expected '-1' to be '0' // Object.is equality
      Expected: "0"
      Received: "-1"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenZonesCollapsed_ExpandsAllPickedZonesBeforeScrolling
      AssertionError: expected [ 'A 區座位', 'B 區座位', 'C 區座位' ] to deeply equal [ 'A 區座位', 'B 區座位' ]
      - Expected
      + Received
      +   "C 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenNotEnoughSeats_KeepsZonesCollapsed
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      + ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-005] seatRowStyles_WrapWithinRowWithoutHorizontalScroll
      AssertionError: expected '' to contain 'flex-wrap: wrap'
      - Expected
      + Received
      - flex-wrap: wrap
    Test Files  1 failed (1)
    Tests  21 failed | 238 passed (259)
    exit 1
    ```
  - GREEN：第一次執行有 1 個失敗，原因是測試元件沒有掛在 document 上，jsdom 沿用 `v-show` 切換前的樣式快取；改為掛載後通過，正式程式碼未因此修改。

    ```text
    == GREEN 3.2（分區測試改掛在 document 上）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts src/pages/buyer/orderConfirmationFlow.test.ts src/utils/seatZoneRows.test.ts
    Test Files  3 passed (3)
    Tests  267 passed (267)
    exit 0
    ```
  - 還原驗證：

    ```text
    == 還原驗證 3.2
    $ bash scripts/verify-test-evidence.sh restore --path web/src/pages/buyer/EventDetailPage.vue -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    $ git stash push -u -- web/src/pages/buyer/EventDetailPage.vue
    Saved working directory and index state WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ git stash list
    stash@{0}: WIP on feature/seat-map-rows: eb446f7 合併：event-card-info（活動卡片顯示海報、場館與票價區間）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-QUICK-011] 自動選位後捲到抽中座位中畫面順序最前面的一席，焦點留在按鈕上
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b) 方向鍵、Home、End 只在可選座位間移動、不循環，其他按鍵與修飾鍵組合不攔截
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b2) 焦點停在不可選座位（滑鼠點選 Held 座位）時，方向鍵與 Home／End 不攔截、焦點不移動
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (c) 滑鼠點選座位後，Tab 停留點移到該座位
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (d) 記錄的座位變成不可選並重新載入後，Tab 停留點回到第一個可選座位
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-001] zoneHeading_WithTicketType_ShowsPriceAndAvailableCountAndSelectedCount
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-001] zoneHeading_WithTwoSeatTicketTypesInZone_ShowsSamePriceAsCheckoutBar
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-002] zoneHeading_WhenNoAvailableSeatsOrNoSeatTicketType_ShowsReason
      Error: 找不到 B 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-003] zones_WhenOnlyOne_StartExpanded
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-003] zones_WhenSeveral_StartCollapsedWithHeadingsLinkedToTheirSeats
      AssertionError: expected [ 'A 區座位', 'B 區座位', '搖滾 C 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      +   "搖滾 C 區座位",
      + ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-004] zoneToggle_WhenSignedOut_TogglesOnlyThatZoneWithoutLogin
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-005] zoneExpansion_AfterConfirmStepAndReload_IsKeptWithSelection
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When尚未開賣_StillExpands
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When已停售_StillExpands
      Error: 找不到 A 區的標題按鈕
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-007] zoneExpandedByQuickPick_AfterConfirmStepAndReload_StaysExpanded
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal [ 'A 區座位' ]
      - Expected
      + Received
      +   "B 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-001、002] seatGrid_WithAndWithoutRows_GroupsByRowInNaturalOrder
      AssertionError: expected [] to deeply equal [ [ '1 排', [ '2', '10' ] ], …(3) ]
      - Expected
      + Received
      - [
      -   [
      -     "1 排",
      -     [
      -       "2",
      -       "10",
      -     ],
      -   ],
      -   [
      -     "2 排",
      -     [
      -       "21",
      -     ],
      -   ],
      -   [
      -     "10 排",
      -     [
      -       "200",
      -     ],
      -   ],
      -   [
      -     null,
      -     [
      -       "5",
      -     ],
      -   ],
      - ]
      + []
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-003] seatName_WithRow_IncludesRowAndHidesVisualLabelFromAssistiveTechnology
      AssertionError: expected 'A 區 37 號，可選' to be 'A 區 2 排 37 號，可選' // Object.is equality
      Expected: "A 區 2 排 37 號，可選"
      Received: "A 區 37 號，可選"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-004] arrowKeys_AcrossRows_FollowDisplayOrderNotSeatNumber
      AssertionError: expected '-1' to be '0' // Object.is equality
      Expected: "0"
      Received: "-1"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenZonesCollapsed_ExpandsAllPickedZonesBeforeScrolling
      AssertionError: expected [ 'A 區座位', 'B 區座位', 'C 區座位' ] to deeply equal [ 'A 區座位', 'B 區座位' ]
      - Expected
      + Received
      +   "C 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenNotEnoughSeats_KeepsZonesCollapsed
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      + ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-005] seatRowStyles_WrapWithinRowWithoutHorizontalScroll
      AssertionError: expected '' to contain 'flex-wrap: wrap'
      - Expected
      + Received
      - flex-wrap: wrap
    Test Files  1 failed (1)
    Tests  21 failed | 238 passed (259)
    結果：測試如預期失敗
    $ git stash pop
    Dropped refs/stash@{0} (6653f367e799fb97710fece3d4d76684e872b0a2)
    exit 0
    ```
  - mutation：

    ```text
    == mutation mutation 3.2① 自動選位不展開分區
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from   for (const { zoneCode } of picked) zoneExpansionOverrides.set(zoneCode, true) --to  -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation:   for (const { zoneCode } of picked) zoneExpansionOverrides.set(zoneCode, true) ->
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-007] zoneExpandedByQuickPick_AfterConfirmStepAndReload_StaysExpanded
      AssertionError: expected [] to deeply equal [ 'A 區座位' ]
      - Expected
      + Received
      - [
      -   "A 區座位",
      - ]
      + []
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenZonesCollapsed_ExpandsAllPickedZonesBeforeScrolling
      AssertionError: expected [] to deeply equal [ 'A 區座位', 'B 區座位' ]
      - Expected
      + Received
      - [
      -   "A 區座位",
      -   "B 區座位",
      - ]
      + []
    Test Files  1 failed (1)
    Tests  2 failed | 257 passed (259)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2② 預設全部展開
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from ?? seatZones.value.length === 1 --to ?? true -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation: ?? seatZones.value.length === 1 -> ?? true
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-QUICK-011] 自動選位後捲到抽中座位中畫面順序最前面的一席，焦點留在按鈕上
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b) 方向鍵、Home、End 只在可選座位間移動、不循環，其他按鍵與修飾鍵組合不攔截
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (b2) 焦點停在不可選座位（滑鼠點選 Held 座位）時，方向鍵與 Home／End 不攔截、焦點不移動
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (c) 滑鼠點選座位後，Tab 停留點移到該座位
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 結帳列與座位無障礙（purchase-flow-ux） > [BW-SEAT-A11Y-005、006] 座位網格 roving tabindex 與方向鍵 > (d) 記錄的座位變成不可選並重新載入後，Tab 停留點回到第一個可選座位
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-003] zones_WhenSeveral_StartCollapsedWithHeadingsLinkedToTheirSeats
      AssertionError: expected [ 'A 區座位', 'B 區座位', '搖滾 C 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      +   "搖滾 C 區座位",
      + ]
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-004] zoneToggle_WhenSignedOut_TogglesOnlyThatZoneWithoutLogin
      AssertionError: expected [ 'B 區座位' ] to deeply equal [ 'A 區座位' ]
      - Expected
      + Received
      -   "A 區座位",
      +   "B 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-005] zoneExpansion_AfterConfirmStepAndReload_IsKeptWithSelection
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When尚未開賣_StillExpands
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-006] zoneToggle_When已停售_StillExpands
      AssertionError: expected 'false' to be 'true' // Object.is equality
      Expected: "true"
      Received: "false"
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ZONE-007] zoneExpandedByQuickPick_AfterConfirmStepAndReload_StaysExpanded
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal [ 'A 區座位' ]
      - Expected
      + Received
      +   "B 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenZonesCollapsed_ExpandsAllPickedZonesBeforeScrolling
      AssertionError: expected [ 'A 區座位', 'B 區座位', 'C 區座位' ] to deeply equal [ 'A 區座位', 'B 區座位' ]
      - Expected
      + Received
      +   "C 區座位",
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-QUICK-011] quickPick_WhenNotEnoughSeats_KeepsZonesCollapsed
      AssertionError: expected [ 'A 區座位', 'B 區座位' ] to deeply equal []
      - Expected
      + Received
      - []
      + [
      +   "A 區座位",
      +   "B 區座位",
      + ]
    Test Files  1 failed (1)
    Tests  13 failed | 246 passed (259)
    結果：測試如預期失敗
    exit 0

    == mutation mutation 3.2③ 方向鍵用未分組的順序
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from handleSeatGridKeydown($event, zone.seats) --to handleSeatGridKeydown($event, [...zone.seats].sort((a, b) => Number(a.seatNumber) - Number(b.seatNumber))) -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    mutation: handleSeatGridKeydown($event, zone.seats) -> handleSeatGridKeydown($event, [...zone.seats].sort((a, b) => Number(a.seatNumber) - Number(b.seatNumber)))
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > [BW-ROW-004] arrowKeys_AcrossRows_FollowDisplayOrderNotSeatNumber
      AssertionError: expected [ 'A/1/5', 'A/1/5', 'A/2/1' ] to deeply equal [ 'A/2/1', 'A/2/3', 'A/1/5' ]
      - Expected
      + Received
      -   "A/2/1",
      -   "A/2/3",
      +   "A/1/5",
      +   "A/2/1",
    Test Files  1 failed (1)
    Tests  1 failed | 258 passed (259)
    結果：測試如預期失敗
    exit 0
    ```
  - 重構：排與排的間距由 8px 改為 12px（分隔換行後的兩排），重跑結果即 4.1 的前端全套。

- [x] 3.3 真實瀏覽器驗證（AC 以外的補充）：在後台建立帶排的座位圖與活動；桌面與 375×667 檢查標題、展開、排標籤對齊、排內換行、頁面 `scrollWidth` 不大於視窗寬度、同一排換行後第二行座位的左緣與第一行相同且大於排標籤右緣、第一個分區 400 席以上展開後「下一步」仍在視窗內、按 `End` 後焦點座位不被結帳列遮住、自動選位後座位不被結帳列遮住；既有沒有排的活動外觀正常。數字以頁面文字或資料庫核對。TDD：N/A（沒有程式碼變更）。
  - 結果：2026-12-24，開發伺服器，座位圖 470 席（A 區 425 席，含數字排與「貴賓包廂」排；B 區 3 排 30 席；C 區 12 席與未設定票種的 D 區 3 席沒有排）。偏離：瀏覽器登入的帳號沒有後台權限，資料改以開發資料庫直接建立；後台輸入流程由 2.1 的元件測試涵蓋。
    - 375×667（iframe，扣捲軸後 360）：四個標題為「A 區 · NT$2,000 · 剩 425 位」「B 區 · NT$1,500 · 剩 30 位」「C 區 · NT$800 · 剩 12 位」「D 區 · 尚未設定票種」，皆收合、高 44px；頁面 `scrollWidth` 360。
    - A 區展開高 3066px：第 1 排標籤右緣 60，換行後四行座位左緣皆 68；「貴賓包廂 排」右緣 79、座位左緣 87；「下一步」623～655（視窗高 667）。
    - 按 `End` 後焦點在「A 區 603 號」，底緣 570，結帳列頂緣 578。
    - 自動選位抽中「A 區 7 排 135 號」（490～518，結帳列頂緣 527），A 區自動展開並顯示「已選 1」，其他三區維持收合。此項與「貴賓包廂」排在排間距改為 12px 之前量測，間距只影響垂直位置；其餘數字為改後重量。
    - 桌面 1920×917：`scrollWidth` 1905；A 區每排 20 席換成兩行且對齊；結帳列底緣 917。
    - 沒有排的既有活動：單一「VIP 區 · NT$1,500 · 剩 40 位」預設展開，40 席平鋪、沒有排標籤。

## 4. 收尾

- [x] 4.1 hardener 最終檢查、後端與前端全套測試、`vue-tsc`、lint、`test:bundle`、`openspec validate`、`check-doc-paths.sh`；待辦文件更新。TDD：N/A（檢查與文件）。
  - hardener：已對照 `.claude/skills/hardener/SKILL.md`，沒有需要補的分支：
    - 輸入驗證：`rowLabel` 由 `CreateSeatMapRequestValidator` 驗證非空白與 10 字上限，Domain 再擋空白，資料庫有長度上限。
    - 權限：建立座位圖與查詢座位的既有 Policy 不變。
    - Repository、N+1、鎖：沒有新增查詢，排隨既有座位一起讀出；建立座位圖沒有共用資源需要鎖定。
    - `CancellationToken`、例外邊界：沿用既有流程，沒有新增 I/O。
    - 日誌：沒有新增，無個資。
    - 已知未處理：文字含 `\u0000` 時 PostgreSQL 拒絕寫入而回 500，`zoneCode`、`seatNumber` 原本就有，已記入 `docs/todo/2026-12-24-buyer-ux-followup-todo.md`。
  - 全套結果：後端第一次全套有 2 個失敗：`OrderCreatedAtBackfillMigrationTests` 停在舊 migration 時以目前的 EF model 寫入座位，舊 schema 沒有 `RowLabel`。該測試用不到座位，改為不建立座位後全過；正式程式碼未修改。

    ```text
    == 後端全套
    Passed!  - Failed:     0, Passed:   163, Skipped:     0, Total:   163, Duration: 136 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   664, Skipped:     0, Total:   664, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 880 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Failed ProjectC.Infrastructure.Tests.Orders.OrderCreatedAtBackfillMigrationTests.Up_WhenLegacyOrdersExist_BackfillsEachFromOwnHeldUntilAndMakesColumnNotNull [208 ms]
    ---- Npgsql.PostgresException : 42703: column "RowLabel" of relation "Seats" does not exist
    Failed ProjectC.Infrastructure.Tests.Orders.OrderCreatedAtBackfillMigrationTests.DownThenUp_KeepsOrdersAndRestoresSameCreatedAt [222 ms]
    ---- Npgsql.PostgresException : 42703: column "RowLabel" of relation "Seats" does not exist
    Failed!  - Failed:     2, Passed:   320, Skipped:     0, Total:   322, Duration: 1 m 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1014, Skipped:     0, Total:  1014, Duration: 3 m 32 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 1

    == 後端全套（修正舊 migration 測試後）
    $ docker compose exec -T api dotnet test
    Passed!  - Failed:     0, Passed:   163, Skipped:     0, Total:   163, Duration: 129 ms - ProjectC.Domain.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   664, Skipped:     0, Total:   664, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 941 ms - ProjectC.Architecture.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 11 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:   322, Skipped:     0, Total:   322, Duration: 1 m 15 s - ProjectC.Infrastructure.Tests.dll (net10.0)
    Passed!  - Failed:     0, Passed:  1014, Skipped:     0, Total:  1014, Duration: 3 m 45 s - ProjectC.WebApi.Tests.dll (net10.0)
    exit 0

    == 前端全套檢查
    $ docker compose exec -T web npx vitest run
    Test Files  63 passed (63)
    Tests  1172 passed (1172)
    exit 0
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0
    $ docker compose exec -T web npm run lint
    exit 0
    $ openspec validate --specs
    Totals: 39 passed, 0 failed (39 items)
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0

    == test:bundle
    $ docker compose exec -T web npm run test:bundle
    Test Files  1 passed (1)
    Tests  25 passed (25)
    exit 0

    == openspec validate seat-map-rows
    $ openspec validate seat-map-rows
    Change 'seat-map-rows' is valid
    exit 0
    ```

- [x] 4.2 審查修正：座位回應缺少 `rowLabel`（新 web 遇到舊 api）時，依 design.md「Migration Plan」當成沒有排，不顯示「undefined 排」。修改 `seatZoneRows.ts` 的分組鍵與 `EventDetailPage.vue` 的座位名稱。GREEN 即下方修正後的前端全套；重構：N/A。
  - RED（修改正式程式碼前）與修正後全套：

    ```text
    == RED B-001（在修改正式程式碼之前執行）
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t OmitsRowLabel
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > seatGrid_WhenResponseOmitsRowLabel_TreatsSeatsAsWithoutRow
      AssertionError: expected true to be false // Object.is equality
      - Expected
      + Received
      - false
      + true
    Test Files  1 failed (1)
    Tests  1 failed | 259 skipped (260)
    exit 1

    == 前端全套檢查
    $ docker compose exec -T web npx vitest run
    Test Files  63 passed (63)
    Tests  1173 passed (1173)
    exit 0
    $ docker compose exec -T web npx vue-tsc -b --noEmit
    exit 0
    $ docker compose exec -T web npm run lint
    exit 0
    $ openspec validate --specs
    Totals: 39 passed, 0 failed (39 items)
    exit 0
    $ bash scripts/check-doc-paths.sh
    OK: 所有 docs 路徑引用都存在
    exit 0

    == test:bundle
    $ docker compose exec -T web npm run test:bundle
    Test Files  1 passed (1)
    Tests  25 passed (25)
    exit 0
    ```
  - 還原驗證（mutation）：`seatZoneRows.ts` 是新檔、`EventDetailPage.vue` 的 HEAD 版本沒有排，整檔還原無法重現此缺陷，改為逐處改回。

    ```text
    == mutation 4.2① 分組鍵不正規化
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/utils/seatZoneRows.ts --from seat.rowLabel ?? null --to seat.rowLabel -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t OmitsRowLabel
    mutation: seat.rowLabel ?? null -> seat.rowLabel
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t OmitsRowLabel
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > seatGrid_WhenResponseOmitsRowLabel_TreatsSeatsAsWithoutRow
      AssertionError: expected true to be false // Object.is equality
      - Expected
      + Received
      - false
      + true
    Test Files  1 failed (1)
    Tests  1 failed | 259 skipped (260)
    結果：測試如預期失敗
    exit 0

    == mutation 4.2② 座位名稱只排除 null
    $ bash scripts/verify-test-evidence.sh mutate --file web/src/pages/buyer/EventDetailPage.vue --from seat.rowLabel ? ` ${seat.rowLabel} 排` : '' --to seat.rowLabel === null ? '' : ` ${seat.rowLabel} 排` -- docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t OmitsRowLabel
    mutation: seat.rowLabel ? ` ${seat.rowLabel} 排` : '' -> seat.rowLabel === null ? '' : ` ${seat.rowLabel} 排`
    $ docker compose exec -T web npx vitest run src/pages/buyer/EventDetailPage.test.ts -t OmitsRowLabel
    FAIL  src/pages/buyer/EventDetailPage.test.ts > EventDetailPage 座位分區與排（seat-map-rows） > seatGrid_WhenResponseOmitsRowLabel_TreatsSeatsAsWithoutRow
      AssertionError: expected 'A 區 undefined 排 1 號，可選' to be 'A 區 1 號，可選' // Object.is equality
      Expected: "A 區 1 號，可選"
      Received: "A 區 undefined 排 1 號，可選"
    Test Files  1 failed (1)
    Tests  1 failed | 259 skipped (260)
    結果：測試如預期失敗
    exit 0
    ```
