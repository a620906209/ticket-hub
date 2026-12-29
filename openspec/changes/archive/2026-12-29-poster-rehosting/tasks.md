每項依序：先寫測試並取得 RED、最小實作、GREEN、`bash scripts/verify-test-evidence.sh` 還原驗證（mutation 紀錄附 `--file` 路徑）；證據貼原文。後端測試命令：`docker compose exec -T api dotnet test tests/<專案> --filter <類別>`；前端：`docker compose exec -T web npx vitest run <檔案>`。GREEN 條件為所列測試全數通過。新類別或新成員造成的編譯失敗不算 RED：先建立可編譯的空殼，再取得斷言失敗。測試一律不得連到外部網路：WebApi 測試的共用設定以假的下載器取代 `IPosterImageDownloader`。

## 1. 後端

- [x] 1.1 海報網址規則與 `PosterImage`（PIH-CREATE-002、003、005 的規則）
  - 測試（Domain）：網址規則對 PIH-CREATE-005 每個網址、`https://example.com:443/a.jpg`、`HTTPS://`、站內路徑的判定；`PosterImage` 對各格式、空內容、檔頭不完整、恰上限與上限加 1 的結果與類型；`Event` 附加圖片只允許外站海報且尚未附加，否則丟例外，原始網址與下架狀態不變。
  - 預期 RED：空殼一律接受或回傳未知類型。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（空殼一律接受、類型固定 application/octet-stream；此時尚未寫任何實作）：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenPosterIsNotExternal_Throws(posterUrl: null) [33 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "posters/a.jpg") [33 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentExceedsSizeLimitByOneByte_RejectsAsTooLarge [33 ms]
         Expected rejection to be PosterImageRejection.TooLarge {value: 1}, but found <null>.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://@example.com/a.jpg") [3 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "html", content: [60, 33, 68, 79, 67, ···]) [3 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because html, but found <null>.
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenPosterIsNotExternal_Throws(posterUrl: "/posters/a.jpg") [3 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "http://example.com/a.jpg") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "svg", content: [60, 115, 118, 103, 32, ···]) [3 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because svg, but found <null>.
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenPosterIsNotExternal_Throws(posterUrl: "") [3 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https:example.com/a.jpg") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "incomplete webp", content: [82, 73, 70, 70, 1, ···]) [2 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because incomplete webp, but found <null>.
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenPosterIsNotExternal_Throws(posterUrl: "http://example.com/a.jpg") [3 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https:///a.jpg") [1 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "incomplete png", content: [137, 80, 78, 71, 13, ···]) [2 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because incomplete png, but found <null>.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://\\example.com/a.jpg") [6 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenImageIdIsEmpty_Throws [8 ms]
         Expected a <System.ArgumentException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "empty", content: []) [7 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because empty, but found <null>.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://user@example.com/a.jpg") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "incomplete jpeg", content: [255, 216]) [2 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because incomplete jpeg, but found <null>.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "/\\example.com/a.jpg") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "riff but not webp", content: [82, 73, 70, 70, 46, ···]) [2 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because riff but not webp, but found <null>.
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenImageAlreadyAttached_ThrowsAndKeepsFirstImage [3 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(caseName: "gif", content: [71, 73, 70, 56, 57, ···]) [2 ms]
         Expected rejection to be PosterImageRejection.UnsupportedFormat {value: 0} because gif, but found <null>.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "//example.com/a.jpg") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://example.com:8443/a.jpg") [3 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "javascript:alert(1)") [2 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentHasSupportedSignature_CreatesImageWithDetectedType(caseName: "webp", content: [82, 73, 70, 70, 1, ···], contentType: "image/webp") [8 ms]
         Expected image.ContentType to be a match with the expectation because webp, but it differs at index 0:
         ↓ (actual)
        "application/octet-stream"
        "image/webp"
         ↑ (expected)
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenUrlIsConformingHttps_ReturnsParsedUri(url: "https://example.com:443/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenUrlIsConformingHttps_ReturnsParsedUri(url: "https://example.com/a.jpg?token=x@y") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenUrlIsConformingHttps_ReturnsParsedUri(url: "https://example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenUrlIsConformingHttps_ReturnsParsedUri(url: "HTTPS://example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentHasSupportedSignature_CreatesImageWithDetectedType(caseName: "jpeg", content: [255, 216, 255, 224], contentType: "image/jpeg") [3 ms]
         Expected image.ContentType to be a match with the expectation because jpeg, but it differs at index 0:
         ↓ (actual)
        "application/octet-stream"
        "image/jpeg"
         ↑ (expected)
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsSitePath_WhenPathStartsWithSingleSlash_ReturnsTrueAndIsNotExternal(url: "/") [2 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentHasSupportedSignature_CreatesImageWithDetectedType(caseName: "png", content: [137, 80, 78, 71, 13, ···], contentType: "image/png") [2 ms]
         Expected image.ContentType to be a match with the expectation because png, but it differs at index 0:
         ↓ (actual)
        "application/octet-stream"
        "image/png"
         ↑ (expected)
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsSitePath_WhenPathStartsWithSingleSlash_ReturnsTrueAndIsNotExternal(url: "/posters/a.jpg") [3 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed!  - Failed:    36, Passed:     2, Skipped:     0, Total:    38, Duration: 100 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 58 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from 'authority.IsEmpty || authority.Contains('@')' --to 'authority.IsEmpty' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      mutation: authority.IsEmpty || authority.Contains('@') -> authority.IsEmpty
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://@example.com/a.jpg") [27 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://user@example.com/a.jpg") [5 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
      Failed!  - Failed:     2, Passed:    36, Skipped:     0, Total:    38, Duration: 69 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from 'url[1] is not ('/' or '\\')' --to 'url[1] is not '/'' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      mutation: url[1] is not ('/' or '\\') -> url[1] is not '/'
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "/\\example.com/a.jpg") [25 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
      Failed!  - Failed:     1, Passed:    37, Skipped:     0, Total:    38, Duration: 66 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from 'parsed.Port != 443' --to 'parsed.Port < 0' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      mutation: parsed.Port != 443 -> parsed.Port < 0
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlBreaksRules_ReturnsFalse(url: "https://example.com:8443/a.jpg") [26 ms]
         Expected PosterUrlRule.IsAllowed(url) to be False, but found True.
      Failed!  - Failed:     1, Passed:    37, Skipped:     0, Total:    38, Duration: 71 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterImage.cs --from 'content.Length > MaxSizeInBytes' --to 'content.Length > MaxSizeInBytes + 1' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      mutation: content.Length > MaxSizeInBytes -> content.Length > MaxSizeInBytes + 1
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage
        Failed ProjectC.Domain.Tests.Events.PosterImageTests.TryCreate_WhenContentExceedsSizeLimitByOneByte_RejectsAsTooLarge [31 ms]
         Expected rejection to be PosterImageRejection.TooLarge {value: 1}, but found <null>.
      Failed!  - Failed:     1, Passed:    37, Skipped:     0, Total:    38, Duration: 67 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/Event.cs --from 'if (PosterImageId is not null)' --to 'if (PosterImageId == posterImageId)' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage"`
      ```text
      mutation: if (PosterImageId is not null) -> if (PosterImageId == posterImageId)
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests|FullyQualifiedName~PosterImageTests|FullyQualifiedName~AttachPosterImage
        Failed ProjectC.Domain.Tests.Events.EventTests.AttachPosterImage_WhenImageAlreadyAttached_ThrowsAndKeepsFirstImage [25 ms]
         Expected a <System.InvalidOperationException> to be thrown, but no exception was thrown.
      Failed!  - Failed:     1, Passed:    37, Skipped:     0, Total:    38, Duration: 65 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A（實作即最小版本）。還原驗證以逐項 mutation 進行：本項全是新類型與新成員，以 restore 移開 Domain 修改會使測試無法編譯、無法判定。
- [x] 1.2 位址規則與連線（PIH-FETCH-001、002）
  - 測試（Infrastructure）：PIH-FETCH-001 的每個位址與各排除區段的首尾位址被拒絕，區段外相鄰位址與一般公開 IPv4／IPv6 被接受；連線元件以可替換的解析與連線委派，斷言只收到公開位址、解析恰一次、沒有公開位址時不連線；以正式的 handler 對本機監聽的連接埠送出請求，監聽端沒有收到連線。
  - 預期 RED：空殼接受所有位址，監聽端收到連線。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（空殼接受所有位址、只連第一個解析結果；尚未寫實作）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff") [30 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.168.0.0") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "224.0.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "198.18.0.1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "239.255.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "203.0.113.0") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "203.0.113.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "169.254.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.88.99.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "fe80::1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "100.127.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "198.18.0.0") [4 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "10.0.0.1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "127.0.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "100.64.0.1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2002:a00:1::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "198.51.100.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "::ffff:10.0.0.1") [4 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "10.0.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:db8::1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.0.0.0") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "255.255.255.255") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "127.255.255.255") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.0.2.255") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "172.16.0.1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.168.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2002::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.0.2.0") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "fc00::1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "64:ff9b::a00:1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "4000::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "127.0.0.1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "ff02::1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "198.51.100.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "0.255.255.255") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.168.0.1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "::1") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "172.16.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "169.254.169.254") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "100.64.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "0.0.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "172.31.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.0.0.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "3fff::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "169.254.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:db8::") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "240.0.0.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "198.19.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "192.88.99.0") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "10.255.255.255") [2 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "224.0.0.1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ProductionHandler_WhenTargetIsLoopback_NeverOpensConnection [2 s]
         Expected listener.Pending() to be False because 被拒絕的位址不得建立連線, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenFirstPublicAddressFails_TriesNextPublicAddress [1 ms]
         System.Net.Sockets.SocketException : Connection refused
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenNameResolvesToPrivateAndPublic_ResolvesOnceAndConnectsOnlyToPublic [12 ms]
         Expected attempts to be equal to {93.184.216.34:443}, but {10.0.0.1:443} differs at index 0.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenNoResolvedAddressIsPublic_ThrowsWithoutConnecting [4 ms]
         Expected a <System.IO.IOException> to be thrown, but no exception was thrown.
      Failed!  - Failed:    61, Passed:    36, Skipped:     0, Total:    97, Duration: 2 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests`
      ```text
      Passed!  - Failed:     0, Passed:    97, Skipped:     0, Total:    97, Duration: 68 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PublicAddressPolicy.cs --from 'address = address.MapToIPv4();' --to 'return true;' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PublicAddressConnectionTests"`
      ```text
      mutation: address = address.MapToIPv4(); -> return true;
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "::ffff:10.0.0.1") [26 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
      Failed!  - Failed:     1, Passed:    96, Skipped:     0, Total:    97, Duration: 96 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PublicAddressPolicy.cs --from '"2001::/23", ' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PublicAddressConnectionTests"`
      ```text
      mutation: "2001::/23",  -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001::") [22 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
      Failed!  - Failed:     2, Passed:    95, Skipped:     0, Total:    97, Duration: 95 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PublicAddressConnector.cs --from 'addresses.Where(PublicAddressPolicy.IsPublic).ToList()' --to 'addresses.ToList()' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PublicAddressConnectionTests"`
      ```text
      mutation: addresses.Where(PublicAddressPolicy.IsPublic).ToList() -> addresses.ToList()
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ProductionHandler_WhenTargetIsLoopback_NeverOpensConnection [2 s]
         Expected listener.Pending() to be False because 被拒絕的位址不得建立連線, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenNameResolvesToPrivateAndPublic_ResolvesOnceAndConnectsOnlyToPublic [7 ms]
         Expected attempts to be equal to {93.184.216.34:443}, but {10.0.0.1:443} differs at index 0.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenNoResolvedAddressIsPublic_ThrowsWithoutConnecting [4 ms]
         Expected a <System.IO.IOException> to be thrown, but no exception was thrown.
      Failed!  - Failed:     3, Passed:    94, Skipped:     0, Total:    97, Duration: 2 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PublicAddressConnector.cs --from 'when (index < publicAddresses.Count - 1)' --to 'when (index < 0)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PublicAddressConnectionTests"`
      ```text
      mutation: when (index < publicAddresses.Count - 1) -> when (index < 0)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PublicAddressConnectionTests
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.ConnectAsync_WhenFirstPublicAddressFails_TriesNextPublicAddress [3 ms]
         System.Net.Sockets.SocketException : Connection refused
      Failed!  - Failed:     1, Passed:    96, Skipped:     0, Total:    97, Duration: 71 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A。還原驗證以逐項 mutation 進行（本項全是新類型，restore 會使測試無法編譯）。
- [x] 1.3 下載器（PIH-FETCH-003～008）
  - 測試（Infrastructure）：以假的 `HttpMessageHandler` 驗證轉址 3 次與 4 次、各種不合規轉址沒有送出下一個請求、相對轉址；宣告長度過大時不讀內容、未宣告長度時的讀取量上限；以可控時間驗證逾時（含等待名額與讀取內容），呼叫者取消時丟出 `OperationCanceledException`；第 5 個下載等待名額；非成功狀態、`HttpRequestException`、`IOException` 為無法取得；日誌含類別、不含路徑與查詢字串。正式 handler 的設定（代理、Cookie、轉址、追蹤）逐項斷言，並以記錄標頭的 handler 確認在有 `Activity` 時沒有四個標頭。
  - 預期 RED：空殼跟隨所有轉址、不限大小。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（空殼跟隨所有轉址、不限大小、不逾時、未設定 handler）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectedFourTimes_IsUnavailableWithoutFifthRequest [52 ms]
         Expected download to be ProjectC.Application.Common.Interfaces.PosterImageDownload
      {
          Content = <null>,
          Failure = PosterImageDownloadFailure.Unavailable {value: 0}
      }, but found ProjectC.Application.Common.Interfaces.PosterImageDownload
      {
          Content = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01},
          Failure = <null>
      }.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "ftp://images.example.com/a.png") [4 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "http://images.example.com/a.png") [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://images.example.com:8443/a.png") [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://user@images.example.com/a.png") [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "//user@images.example.com/a.png") [2 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression [5 ms]
         Expected handler.UseProxy to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenDeclaredLengthExceedsLimit_IsTooLargeWithoutReadingContent [504 ms]
         System.OutOfMemoryException : Array dimensions exceeded supported range.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "status", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_0(), Target = <>c { } }, category: "HttpStatus") [5 ms]
         Expected download.Content to be <null> because status, but found {empty}.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "redirect", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_1(), Target = <>c { } }, category: "RedirectNotAllowed") [5 ms]
         Expected download.Content to be <null> because redirect, but found {empty}.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "request", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_2(), Target = <>c { } }, category: "HttpRequestException") [< 1 ms]
         System.Net.Http.HttpRequestException : cannot reach https://images.example.com/secret-path/poster.png?token=secret-query
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "io", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_3(), Target = <>c { } }, category: "IOException") [< 1 ms]
         System.IO.IOException : broken https://images.example.com/secret-path/poster.png?token=secret-query
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "size", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_4(), Target = <>c { } }, category: "TooLarge") [4 ms]
         Expected download.Content to be <null> because size, but found {0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, …99969 more…}.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenContentStallsPastTimeout_IsUnavailable [5 s]
         System.TimeoutException : The operation has timed out.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_AtSizeLimitWithoutDeclaredLength_AcceptsOnlyUpToLimit(length: 100001, failure: TooLarge) [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.TooLarge {value: 1}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenResponseDoesNotArriveInTenSeconds_IsUnavailable [5 s]
         System.TimeoutException : The operation has timed out.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenWaitingForSlotPastTimeout_IsUnavailableWithoutRequest [3 ms]
         System.ArgumentOutOfRangeException : Index was out of range. Must be non-negative and less than the size of the collection. (Parameter 'index')
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_WhenActivityIsRunningAndCookieWasSet_SendsNoIdentifyingHeaders [39 ms]
         Expected names {"host", "traceparent"} to not contain {"cookie", "authorization", "referer", "traceparent", "tracestate", "request-id", "baggage"}, but found {"traceparent"}.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenUndeclaredContentExceedsLimit_StopsWithinOneBuffer [4 ms]
         Expected download.Failure to be PosterImageDownloadFailure.TooLarge {value: 1}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenFourDownloadsAreRunning_FifthWaitsForASlot [205 ms]
         Expected handler.Requests to contain 4 item(s), but found 5: {https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query}.
      Failed!  - Failed:    20, Passed:     7, Skipped:     0, Total:    27, Duration: 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests`
      ```text
      Passed!  - Failed:     0, Passed:    27, Skipped:     0, Total:    27, Duration: 337 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'if (redirects == MaxRedirects)' --to 'if (redirects == 10)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: if (redirects == MaxRedirects) -> if (redirects == 10)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectedFourTimes_IsUnavailableWithoutFifthRequest [47 ms]
         Expected download to be ProjectC.Application.Common.Interfaces.PosterImageDownload
      {
          Content = <null>,
          Failure = PosterImageDownloadFailure.Unavailable {value: 0}
      }, but found ProjectC.Application.Common.Interfaces.PosterImageDownload
      {
          Content = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01},
          Failure = <null>
      }.
      Failed!  - Failed:     1, Passed:    26, Skipped:     0, Total:    27, Duration: 375 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from '|| !PosterUrlRule.TryParseExternal(next.AbsoluteUri, out var allowed))' --to '|| next is not { } allowed)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: || !PosterUrlRule.TryParseExternal(next.AbsoluteUri, out var allowed)) -> || next is not { } allowed)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "ftp://images.example.com/a.png") [24 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "http://images.example.com/a.png") [4 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://images.example.com:8443/a.png") [2 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://user@images.example.com/a.png") [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "//user@images.example.com/a.png") [2 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "redirect", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_1(), Target = <>c { } }, category: "RedirectNotAllowed") [4 ms]
         Expected _logger.Messages[0] "海報下載失敗：TooManyRedirects" to contain "RedirectNotAllowed".
      Failed!  - Failed:     6, Passed:    21, Skipped:     0, Total:    27, Duration: 381 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'if (content.Headers.ContentLength > maxSizeInBytes)' --to 'if (content.Headers.ContentLength > long.MaxValue - 1)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: if (content.Headers.ContentLength > maxSizeInBytes) -> if (content.Headers.ContentLength > long.MaxValue - 1)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenDeclaredLengthExceedsLimit_IsTooLargeWithoutReadingContent [26 ms]
         Expected content.BytesRead to be 0L, but found 114688L (difference of 114688).
      Failed!  - Failed:     1, Passed:    26, Skipped:     0, Total:    27, Duration: 358 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'if (received.Length + read > maxSizeInBytes)' --to 'if (received.Length + read > int.MaxValue)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: if (received.Length + read > maxSizeInBytes) -> if (received.Length + read > int.MaxValue)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_AtSizeLimitWithoutDeclaredLength_AcceptsOnlyUpToLimit(length: 100001, failure: TooLarge) [27 ms]
         Expected download.Failure to be PosterImageDownloadFailure.TooLarge {value: 1}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenUndeclaredContentExceedsLimit_StopsWithinOneBuffer [9 ms]
         Expected download.Failure to be PosterImageDownloadFailure.TooLarge {value: 1}, but found <null>.
      Failed!  - Failed:     2, Passed:    25, Skipped:     0, Total:    27, Duration: 382 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'using var timeout = new CancellationTokenSource(Timeout, _timeProvider);' --to 'using var timeout = new CancellationTokenSource();' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: using var timeout = new CancellationTokenSource(Timeout, _timeProvider); -> using var timeout = new CancellationTokenSource();
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenContentStallsPastTimeout_IsUnavailable [5 s]
         System.TimeoutException : The operation has timed out.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenResponseDoesNotArriveInTenSeconds_IsUnavailable [5 s]
         System.TimeoutException : The operation has timed out.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenWaitingForSlotPastTimeout_IsUnavailableWithoutRequest [2 ms]
         System.ArgumentOutOfRangeException : Index was out of range. Must be non-negative and less than the size of the collection. (Parameter 'index')
      Failed!  - Failed:     3, Passed:    24, Skipped:     0, Total:    27, Duration: 10 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'private const int MaxConcurrentDownloads = 4;' --to 'private const int MaxConcurrentDownloads = 5;' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: private const int MaxConcurrentDownloads = 4; -> private const int MaxConcurrentDownloads = 5;
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenWaitingForSlotPastTimeout_IsUnavailableWithoutRequest [26 ms]
         Expected handler.Requests to contain 4 item(s), but found 5: {https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query}.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenFourDownloadsAreRunning_FifthWaitsForASlot [205 ms]
         Expected handler.Requests to contain 4 item(s), but found 5: {https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query, https://images.example.com/secret-path/poster.png?token=secret-query}.
      Failed!  - Failed:     2, Passed:    25, Skipped:     0, Total:    27, Duration: 358 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from 'cancellationToken.ThrowIfCancellationRequested();' --to '_ = 0;' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: cancellationToken.ThrowIfCancellationRequested(); -> _ = 0;
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenCallerCancels_ThrowsOperationCanceled [33 ms]
         Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenWaitingForSlotPastTimeout_IsUnavailableWithoutRequest [8 ms]
         Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
      Failed!  - Failed:     2, Passed:    25, Skipped:     0, Total:    27, Duration: 366 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs --from '_logger.LogWarning("海報下載失敗：{FailureCategory}", category);' --to '_logger.LogWarning("海報下載失敗");' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: _logger.LogWarning("海報下載失敗：{FailureCategory}", category); -> _logger.LogWarning("海報下載失敗");
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "status", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_0(), Target = <>c { } }, category: "HttpStatus") [23 ms]
         Expected _logger.Messages[0] "海報下載失敗" to contain "HttpStatus".
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "redirect", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_1(), Target = <>c { } }, category: "RedirectNotAllowed") [4 ms]
         Expected _logger.Messages[0] "海報下載失敗" to contain "RedirectNotAllowed".
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "request", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_2(), Target = <>c { } }, category: "HttpRequestException") [2 ms]
         Expected _logger.Messages[0] "海報下載失敗" to contain "HttpRequestException".
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "io", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_3(), Target = <>c { } }, category: "IOException") [7 ms]
         Expected _logger.Messages[0] "海報下載失敗" to contain "IOException".
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "size", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_4(), Target = <>c { } }, category: "TooLarge") [3 ms]
         Expected _logger.Messages[0] "海報下載失敗" to contain "TooLarge".
      Failed!  - Failed:     5, Passed:    22, Skipped:     0, Total:    27, Duration: 372 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterDownloadHandlerFactory.cs --from 'UseProxy = false,' --to 'UseProxy = true,' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: UseProxy = false, -> UseProxy = true,
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression [24 ms]
         Expected handler.UseProxy to be False, but found True.
      Failed!  - Failed:     1, Passed:    26, Skipped:     0, Total:    27, Duration: 354 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterDownloadHandlerFactory.cs --from 'UseCookies = false,' --to 'UseCookies = true,' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: UseCookies = false, -> UseCookies = true,
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression [23 ms]
         Expected handler.UseCookies to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_WhenActivityIsRunningAndCookieWasSet_SendsNoIdentifyingHeaders [37 ms]
         Expected names {"host", "user-agent", "accept-encoding", "cookie"} to not contain {"cookie", "authorization", "referer", "traceparent", "tracestate", "request-id", "baggage"}, but found {"cookie"}.
      Failed!  - Failed:     2, Passed:    25, Skipped:     0, Total:    27, Duration: 367 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterDownloadHandlerFactory.cs --from 'ActivityHeadersPropagator = null,' --to 'ActivityHeadersPropagator = System.Diagnostics.DistributedContextPropagator.Current,' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: ActivityHeadersPropagator = null, -> ActivityHeadersPropagator = System.Diagnostics.DistributedContextPropagator.Current,
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression [33 ms]
         Expected handler.ActivityHeadersPropagator to be <null>, but found System.Diagnostics.W3CPropagator
      {
          Fields = {"traceparent", "tracestate", "baggage", "Correlation-Context"}
      }.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_WhenActivityIsRunningAndCookieWasSet_SendsNoIdentifyingHeaders [38 ms]
         Expected names {"host", "user-agent", "accept-encoding", "traceparent"} to not contain {"cookie", "authorization", "referer", "traceparent", "tracestate", "request-id", "baggage"}, but found {"traceparent"}.
      Failed!  - Failed:     2, Passed:    25, Skipped:     0, Total:    27, Duration: 379 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Posters/PosterDownloadHandlerFactory.cs --from 'AllowAutoRedirect = false,' --to 'AllowAutoRedirect = true,' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageDownloaderTests"`
      ```text
      mutation: AllowAutoRedirect = false, -> AllowAutoRedirect = true,
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageDownloaderTests
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.ProductionHandler_HasNoProxyCookiesRedirectTracingOrDecompression [21 ms]
         Expected handler.AllowAutoRedirect to be False, but found True.
      Failed!  - Failed:     1, Passed:    26, Skipped:     0, Total:    27, Duration: 361 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A。還原驗證以逐項 mutation 進行（本項全是新類型，restore 會使測試無法編譯）。下載器用的 TimeProvider、handler 由建構子傳入，DI 註冊在 1.5。
- [x] 1.4 資料表、Repository 與 migration `AddPosterImages`
  - 測試（Infrastructure）：圖片與活動同一筆交易存取且位元組相同；讀取中繼資料的查詢 SQL 不含 `Content`；依圖片 Id 讀取時排除已下架與沒有活動使用者；依活動 Id 讀取時不排除下架；待補存查詢只回傳外站未存者且順序為新到舊；同一圖片不可被兩個活動使用；從前一版 schema 升級後既有活動資料不變。
  - 預期 RED：空殼 Repository 回傳空結果、欄位不存在。
  - 另跑 `dotnet ef migrations has-pending-model-changes`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（空殼 Repository 回傳空結果、尚未對映也沒有 migration；其中一項因 PosterImage 尚未在模型中而以例外失敗）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests`
      ```text
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst [50 ms]
         Expected pending to be equal to {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {4a22341b-e595-44e4-9d76-c1245aea7e7d},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {376de91a-5ccb-4eba-8cb1-7fb2a71de7fe},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {51700ab2-36e7-40b4-babf-ef745a294056},
              PosterUrl = "https://example.com/legacy.png"
          }
      }, but found empty collection.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.CountByOrganizerIdAsync_CountsOnlyThatOrganizersStoredImages [23 ms]
         Expected (ReadAsync(repository => repository.CountByOrganizerIdAsync(seed.OrganizerId, default))) to be 2, but found 0 (difference of -2).
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublicMetadataAsync_WhenImageIsPublic_DoesNotSelectContent [49 ms]
         Expected metadata to be ProjectC.Domain.Events.PosterImageMetadata
      {
          ContentType = "image/png",
          Id = {8eb96211-52d5-41b0-a426-8abf0e393e4c}
      }, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublic_WhenTakenDownOrUnused_ReturnsNullWhileEventReadStillReturnsImage [10 ms]
         System.InvalidOperationException : The entity type 'PosterImage' was not found. Ensure that the entity type has been added to the model.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.Migration_WhenUpgradingFromPreviousSchema_KeepsExistingEventData [267 ms]
         Npgsql.PostgresException : 42703: column "PosterImageId" does not exist
      POSITION: 81
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.Add_WhenSavedWithEvent_StoresIdenticalBytesAndLinksEvent [10 ms]
         Expected byId not to be <null>.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.SaveChanges_WhenTwoEventsUseTheSameImage_ViolatesUniqueIndexAndSavesNeither [12 ms]
         Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed!  - Failed:     7, Passed:     1, Skipped:     0, Total:     8, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests`
      ```text
      Passed!  - Failed:     0, Passed:     8, Skipped:     0, Total:     8, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 整個 Infrastructure 測試專案（含修改後的 PosterTakedownHistoryMigrationTests）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests`
      ```text
      Passed!  - Failed:     0, Passed:   504, Skipped:     0, Total:   504, Duration: 1 m 27 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - `docker compose exec -T api dotnet ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi` 輸出：`No changes have been made to the model since the last migration.`
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Migrations/20261228165507_AddPosterImages.cs --from 'unique: true);' --to 'unique: false);' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: unique: true); -> unique: false);
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.SaveChanges_WhenTwoEventsUseTheSameImage_ViolatesUniqueIndexAndSavesNeither [66 ms]
         Expected a <Microsoft.EntityFrameworkCore.DbUpdateException> to be thrown, but no exception was thrown.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from '&& _dbContext.Events.Any(e => e.PosterImageId == imageId && e.PosterTakenDownAtUtc == null));' --to '&& _dbContext.Events.Any(e => e.PosterImageId == imageId));' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: && _dbContext.Events.Any(e => e.PosterImageId == imageId && e.PosterTakenDownAtUtc == null)); -> && _dbContext.Events.Any(e => e.PosterImageId == imageId));
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublic_WhenTakenDownOrUnused_ReturnsNullWhileEventReadStillReturnsImage [74 ms]
         Expected (ReadAsync(repository => repository.GetPublicMetadataAsync(image.Id, default))) to be <null>, but found ProjectC.Domain.Events.PosterImageMetadata
      {
          ContentType = "image/png",
          Id = {65247e95-550f-49bb-b1c9-458d521926e8}
      }.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 18 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from '.Select(p => new PosterImageMetadata(p.Id, p.ContentType))' --to '.Select(p => new PosterImageMetadata(p.Id, p.Content.Length > 0 ? p.ContentType : ""))' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: .Select(p => new PosterImageMetadata(p.Id, p.ContentType)) -> .Select(p => new PosterImageMetadata(p.Id, p.Content.Length > 0 ? p.ContentType : ""))
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublicMetadataAsync_WhenImageIsPublic_DoesNotSelectContent [89 ms]
         Did not expect recorder.Commands[0] "SELECT p."Id", CASE
          WHEN length(p."Content") > 0 THEN p."ContentType"
          ELSE ''
      END
      FROM "PosterImages" AS p
      WHERE p."Id" = @imageId AND EXISTS (
          SELECT 1
          FROM "Events" AS e
          WHERE e."PosterImageId" = @imageId1 AND e."PosterTakenDownAtUtc" IS NULL)
      LIMIT 2" to contain ""Content"".
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 18 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from '.Where(e => e.PosterImageId == null && e.PosterUrl' --to '.Where(e => e.PosterUrl' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: .Where(e => e.PosterImageId == null && e.PosterUrl -> .Where(e => e.PosterUrl
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst [77 ms]
         Expected pending to be equal to {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {4a8cc516-be1e-4d7f-9c2d-9dd5f8422983},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {9cedf150-b800-47dc-9bde-21a0979c8389},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {e7cea4d0-aba7-45bd-b711-e4c12cc76e60},
              PosterUrl = "https://example.com/legacy.png"
          }
      }, but {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {4a8cc516-be1e-4d7f-9c2d-9dd5f8422983},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {9cedf150-b800-47dc-9bde-21a0979c8389},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {25a29f55-9540-465e-93d2-31c9fdbb6ef8},
              PosterUrl = "https://example.com/poster.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {e7cea4d0-aba7-45bd-b711-e4c12cc76e60},
              PosterUrl = "https://example.com/legacy.png"
          }
      } contains 1 item(s) too many.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 22 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from '.ThenByDescending(e => e.CreatedAtUtc)' --to '.ThenBy(e => e.CreatedAtUtc)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: .ThenByDescending(e => e.CreatedAtUtc) -> .ThenBy(e => e.CreatedAtUtc)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst [75 ms]
         Expected pending to be equal to {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {901e1140-9c10-484e-9bb2-7e4c33840884},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {814ee68f-9890-44e9-830e-a73da13ea659},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {3300e146-b630-4476-8857-9f346e6e090a},
              PosterUrl = "https://example.com/legacy.png"
          }
      }, but {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {814ee68f-9890-44e9-830e-a73da13ea659},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {901e1140-9c10-484e-9bb2-7e4c33840884},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {3300e146-b630-4476-8857-9f346e6e090a},
              PosterUrl = "https://example.com/legacy.png"
          }
      } differs at index 0.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from 'return candidates.Where(c => PosterUrlRule.TryParseExternal(c.PosterUrl, out _)).ToList();' --to 'return candidates;' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: return candidates.Where(c => PosterUrlRule.TryParseExternal(c.PosterUrl, out _)).ToList(); -> return candidates;
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst [74 ms]
         Expected pending to be equal to {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {a4ad78dc-73fd-45c6-80d9-2fd8bef3c016},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {81c0cb1e-b0bd-44c4-a95f-d447abd9c6c6},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {f9b09c44-4856-437d-b47e-b23341f083b5},
              PosterUrl = "https://example.com/legacy.png"
          }
      }, but {
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {a4ad78dc-73fd-45c6-80d9-2fd8bef3c016},
              PosterUrl = "HTTPS://example.com/newer.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {5418ea46-299c-4b3f-9f99-b4e55d250cb8},
              PosterUrl = "https://example.com:8443/a.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {68932ba9-a8dc-4074-85c7-d469399fce16},
              PosterUrl = "https://user@example.com/a.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {81c0cb1e-b0bd-44c4-a95f-d447abd9c6c6},
              PosterUrl = "https://example.com/older.png"
          },
          ProjectC.Domain.Events.PendingPosterImage
          {
              EventId = {f9b09c44-4856-437d-b47e-b23341f083b5},
              PosterUrl = "https://example.com/legacy.png"
          }
      } contains 2 item(s) too many.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 18 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from 'e.OrganizerId == organizerId && e.PosterImageId != null' --to 'e.PosterImageId != null' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: e.OrganizerId == organizerId && e.PosterImageId != null -> e.PosterImageId != null
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.CountByOrganizerIdAsync_CountsOnlyThatOrganizersStoredImages [55 ms]
         Expected (ReadAsync(repository => repository.CountByOrganizerIdAsync(seed.OrganizerId, default))) to be 2, but found 3.
      Failed!  - Failed:     1, Passed:     7, Skipped:     0, Total:     8, Duration: 18 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs --from 'public void Add(PosterImage image) => _dbContext.PosterImages.Add(image);' --to 'public void Add(PosterImage image) { }' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "PosterImageRepositoryTests"`
      ```text
      mutation: public void Add(PosterImage image) => _dbContext.PosterImages.Add(image); -> public void Add(PosterImage image) { }
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter PosterImageRepositoryTests
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetByEventIdAsync_WhenEventOrImageIsMissing_ReturnsNull [398 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPendingPosterImagesAsync_ReturnsOnlyUnstoredExternalPostersNewestFirst [11 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.CountByOrganizerIdAsync_CountsOnlyThatOrganizersStoredImages [30 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublicMetadataAsync_WhenImageIsPublic_DoesNotSelectContent [9 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.GetPublic_WhenTakenDownOrUnused_ReturnsNullWhileEventReadStillReturnsImage [8 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.Add_WhenSavedWithEvent_StoresIdenticalBytesAndLinksEvent [8 ms]
         Microsoft.EntityFrameworkCore.DbUpdateException : An error occurred while saving the entity changes. See the inner exception for details.
      ---- Npgsql.PostgresException : 23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information.
        Failed ProjectC.Infrastructure.Tests.Events.PosterImageRepositoryTests.SaveChanges_WhenTwoEventsUseTheSameImage_ViolatesUniqueIndexAndSavesNeither [33 ms]
         Expected (act "23503: insert or update on table "Events" violates foreign key constraint "FK_Events_PosterImages_PosterImageId"
      DETAIL: Detail redacted as it may contain sensitive data. Specify 'Include Error Detail' in the connection string to include this information." to contain "IX_Events_PosterImageId".
      Failed!  - Failed:     7, Passed:     1, Skipped:     0, Total:     8, Duration: 17 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A。還原驗證以逐項 mutation 進行（新類型與新 migration，整批移開會使測試無法編譯）。待補存查詢放在 `IPosterImageRepository`（不擴充 `IEventRepository`）。
- [x] 1.5 建立活動時下載並儲存（PIH-CREATE-001～008、PIH-LIMIT-001、002、004）
  - 測試：Application 驗證 Validator（PIH-CREATE-005，含 `errors` 鍵）、三種失敗的說明且不含 `errors`、超過 500 字元仍被拒絕、場館或座位圖不存在與不需下載時下載器未被呼叫、下載時尚未開始交易、取消時不建立；WebApi 以真實資料庫驗證 001（含宣告類型不符與逐位元組相同）、003、004、006、008，008 以下載途中修改座位圖版本重現，斷言兩張表都沒有新增；LIMIT-001、002 以小額度設定驗證（001 另斷言額度用完後建立座位圖不受影響），004 驗證預設值與啟動失敗，並確認上限檢查在下載之前。其他測試的共用設定放寬建立活動的額度。
  - 預期 RED：沒有下載，任何網址都建立成功，也沒有限流與張數上限。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED Application（空殼：Handler 收下下載器、圖片 Repository、上限設定但不使用）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithSitePathOrNoPoster_DoesNotDownloadOrCheckCap(posterUrl: "   ", expected: null) [22 ms]
         Expected _eventRepository.Data.Single().PosterUrl to be <null>, but found "   ".
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "//example.com/a.jpg") [1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "/\\example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "javascript:alert(1)") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https://example.com:8443/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "http://example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https:///a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https://user@example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "contentTooLarge", message: "海報檔案不可超過 2 MB。") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "gif", message: "海報必須是 JPEG、PNG 或 WebP 圖片。") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "downloadTooLarge", message: "海報檔案不可超過 2 MB。") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "empty", message: "海報必須是 JPEG、PNG 或 WebP 圖片。") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "unavailable", message: "無法下載海報，請確認網址可公開開啟，或稍後再試。") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_With500CharacterPosterUrlSurroundedBySpaces_Succeeds [11 ms]
         Expected result.IsSuccess to be True, but found False.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithExternalPoster_StoresImageAndTrimmedUrlWithDownloadBeforeTransaction [5 ms]
         Expected var call = _downloader.Calls to contain a single item, but the collection is empty.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenCanceledDuringDownload_CreatesNothing [8 ms]
         Expected a <System.OperationCanceledException> to be thrown, but no exception was thrown.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenOrganizerIsOneBelowImageCap_Downloads [4 ms]
         Expected _imageRepository.Added to contain a single item, but the collection is empty.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenOrganizerReachedImageCap_ReturnsConflictBeforeDownloading [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
      Failed!  - Failed:    18, Passed:     6, Skipped:     0, Total:    24, Duration: 125 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - RED WebApi（同一空殼：沒有下載、沒有限流與張數上限、啟動不驗證）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPoster|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "PosterImageStorage:MaxImagesPerOrganizer", value: "-1") [435 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:PermitLimit", value: "-1") [91 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:PermitLimit", value: "0") [51 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:WindowSeconds", value: "0") [57 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:WindowSeconds", value: "-1") [48 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "PosterImageStorage:MaxImagesPerOrganizer", value: "0") [36 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError [7 s]
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterLimitTests.CreateEvent_WhenOrganizerMembersExceedLimit_Returns429WithoutDownloadingAndLeavesOthersAlone [7 s]
         Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterLimitTests.CreateEvent_WhenOrganizerReachedImageCap_RejectsExternalPosterBeforeDownloading [2 s]
         Expected rejected.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithSitePathOrNoPoster_DoesNotDownload(posterUrl: "   ", expected: null) [3 s]
         Expected @event.PosterUrl to be <null>, but found "   ".
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WhenPosterCannotBeFetched_ReturnsDetailOnlyAndCreatesNothing(failure: "connect") [2 s]
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WhenPosterCannotBeFetched_ReturnsDetailOnlyAndCreatesNothing(failure: "status") [2 s]
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WhenSeatMapChangesDuringDownload_ReturnsConflictAndKeepsNothing [2 s]
         Expected response.StatusCode to be HttpStatusCode.Conflict {value: 409}, but found HttpStatusCode.Created {value: 201}.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithExternalPosterDeclaredAsText_StoresIdenticalBytesAsPng [2 s]
         Expected @event.PosterUrl to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "  https://example.com/poster.png  "
        "https://example.com/poster.png"
         ↑ (expected)
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithPosterAtAndOverTwoMegabytes_AcceptsOnlyTheLimit [2 s]
         System.NullReferenceException : Object reference not set to an instance of an object.
      Failed!  - Failed:    15, Passed:     3, Skipped:     0, Total:    18, Duration: 27 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN Application.Tests 全專案：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests`
      ```text
      Passed!  - Failed:     0, Passed:   830, Skipped:     0, Total:   830, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      ```
    - WebApi.Tests 全專案（實作後第一次；唯一失敗是 DI 基準檔尚未更新）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests`
      ```text
        Failed ProjectC.WebApi.Tests.Startup.ServiceRegistrationSnapshotTests.ServiceRegistrations_MatchCommittedBaseline [51 ms]
         Expected (missing.Count + unexpected.Count) to be 0 because DI 圖與基準檔不一致。缺少的項目：；多出的項目：Scoped | ProjectC.Domain.Events.IPosterImageRepository | ProjectC.Infrastructure.Persistence.Repositories.PosterImageRepository || Singleton | Microsoft.Extensions.Options.IConfigureOptions`1[ProjectC.Application.Common.CreateEventRateLimitingOptions] | instance || Singleton | Microsoft.Extensions.Options.IConfigureOptions`1[ProjectC.Application.Common.PosterImageStorageOptions] | instance || Singleton | Microsoft.Extensions.Options.IOptionsChangeTokenSource`1[ProjectC.Application.Common.CreateEventRateLimitingOptions] | instance || Singleton | Microsoft.Extensions.Options.IOptionsChangeTokenSource`1[ProjectC.Application.Common.PosterImageStorageOptions] | instance || Singleton | Microsoft.Extensions.Options.IValidateOptions`1[ProjectC.Application.Common.CreateEventRateLimitingOptions] | instance || Singleton | Microsoft.Extensions.Options.IValidateOptions`1[ProjectC.Application.Common.PosterImageStorageOptions] | instance || Singleton | ProjectC.Application.Common.CreateEventRateLimitingOptions | factory || Singleton | ProjectC.Application.Common.Interfaces.IPosterImageDownloader | factory || Singleton | ProjectC.Application.Common.PosterImageStorageOptions | factory, but found 10 (difference of 10).
      Failed!  - Failed:     1, Passed:  1084, Skipped:     0, Total:  1085, Duration: 4 m 47 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 以 UPDATE_SERVICE_REGISTRATION_SNAPSHOT=1 更新基準檔後重跑：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~ServiceRegistrationSnapshot|FullyQualifiedName~CreateEventPoster|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      Passed!  - Failed:     0, Passed:    19, Skipped:     0, Total:    19, Duration: 35 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from 'if (storedCount >= _posterImageStorageOptions' --to 'if (storedCount > _posterImageStorageOptions' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: if (storedCount >= _posterImageStorageOptions -> if (storedCount > _posterImageStorageOptions
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenOrganizerReachedImageCap_ReturnsConflictBeforeDownloading [1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
      Failed!  - Failed:     1, Passed:    23, Skipped:     0, Total:    24, Duration: 114 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from '_posterImageRepository.Add(posterImage);' --to '_ = posterImage;' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: _posterImageRepository.Add(posterImage); -> _ = posterImage;
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithExternalPoster_StoresImageAndTrimmedUrlWithDownloadBeforeTransaction [21 ms]
         Expected var image = _imageRepository.Added to contain a single item, but the collection is empty.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenOrganizerIsOneBelowImageCap_Downloads [5 ms]
         Expected _imageRepository.Added to contain a single item, but the collection is empty.
      Failed!  - Failed:     2, Passed:    22, Skipped:     0, Total:    24, Duration: 119 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from ': request.PosterUrl.Trim();' --to ': request.PosterUrl;' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: : request.PosterUrl.Trim(); -> : request.PosterUrl;
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_With500CharacterPosterUrlSurroundedBySpaces_Succeeds [20 ms]
         Expected _eventRepository.Data.Single().PosterUrl to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "  https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…"
        "https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…"
         ↑ (expected)
      Full expectation:
          "https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      Full subject:
          "  https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  "
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithExternalPoster_StoresImageAndTrimmedUrlWithDownloadBeforeTransaction [5 ms]
         Expected var call = _downloader.Calls to contain a single item, but the collection is empty.
      Failed!  - Failed:     2, Passed:    22, Skipped:     0, Total:    24, Duration: 123 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from 'download.Failure == PosterImageDownloadFailure.TooLarge' --to 'download.Failure != PosterImageDownloadFailure.TooLarge' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: download.Failure == PosterImageDownloadFailure.TooLarge -> download.Failure != PosterImageDownloadFailure.TooLarge
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "downloadTooLarge", message: "海報檔案不可超過 2 MB。") [23 ms]
         Expected result.Error.Message to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "無法下載海報，請確認網址可公開開啟，或稍後再試。"
        "海報檔案不可超過 2 MB。"
         ↑ (expected)
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(failure: "unavailable", message: "無法下載海報，請確認網址可公開開啟，或稍後再試。") [5 ms]
         Expected result.Error.Message to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "海報檔案不可超過 2 MB。"
        "無法下載海報，請確認網址可公開開啟，或稍後再試。"
         ↑ (expected)
      Failed!  - Failed:     2, Passed:    22, Skipped:     0, Total:    24, Duration: 131 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventRequestValidator.cs --from '|| PosterUrlRule.IsAllowed(value))' --to '|| value.Length > 0)' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: || PosterUrlRule.IsAllowed(value)) -> || value.Length > 0)
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "//example.com/a.jpg") [1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "/\\example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "javascript:alert(1)") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https://example.com:8443/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "http://example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https:///a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(posterUrl: "https://user@example.com/a.jpg") [< 1 ms]
         System.NullReferenceException : Object reference not set to an instance of an object.
      Failed!  - Failed:     7, Passed:    17, Skipped:     0, Total:    24, Duration: 114 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs --from '@event.AttachPosterImage(posterImage.Id);' --to '_ = posterImage.Id;' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~CreateEventPoster"`
      ```text
      mutation: @event.AttachPosterImage(posterImage.Id); -> _ = posterImage.Id;
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~CreateEventPoster
        Failed ProjectC.Application.Tests.Events.CreateEvent.CreateEventPosterHandlerTests.HandleAsync_WithExternalPoster_StoresImageAndTrimmedUrlWithDownloadBeforeTransaction [29 ms]
         Expected created.PosterImageId to be {079f074c-7328-4f0b-a224-df8b7197c34a}, but found <null>.
      Failed!  - Failed:     1, Passed:    23, Skipped:     0, Total:    24, Duration: 127 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/AdminEventsController.cs --from '[EnableRateLimiting("create-event")]' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterLimit"`
      ```text
      mutation: [EnableRateLimiting("create-event")] -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~CreateEventPosterLimit
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterLimitTests.CreateEvent_WhenOrganizerMembersExceedLimit_Returns429WithoutDownloadingAndLeavesOthersAlone [6 s]
         Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.Created {value: 201}.
      Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 9 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs --from 'app.Services.GetRequiredService<CreateEventRateLimitingOptions>();' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: app.Services.GetRequiredService<CreateEventRateLimitingOptions>(); -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:PermitLimit", value: "-1") [245 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:PermitLimit", value: "0") [69 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:WindowSeconds", value: "0") [55 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "CreateEventRateLimiting:WindowSeconds", value: "-1") [37 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed!  - Failed:     4, Passed:     3, Skipped:     0, Total:     7, Duration: 664 ms - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs --from 'app.Services.GetRequiredService<PosterImageStorageOptions>();' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: app.Services.GetRequiredService<PosterImageStorageOptions>(); -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "PosterImageStorage:MaxImagesPerOrganizer", value: "-1") [405 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterLimit_FailsToStart(key: "PosterImageStorage:MaxImagesPerOrganizer", value: "0") [76 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed!  - Failed:     2, Passed:     5, Skipped:     0, Total:     7, Duration: 590 ms - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs --from ': "no-organizer";' --to ': "no-organizer"; organizerId = Guid.Empty; partitionKey = "shared";' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterLimit"`
      ```text
      mutation: : "no-organizer"; -> : "no-organizer"; organizerId = Guid.Empty; partitionKey = "shared";
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~CreateEventPosterLimit
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterLimitTests.CreateEvent_WhenOrganizerMembersExceedLimit_Returns429WithoutDownloadingAndLeavesOthersAlone [7 s]
         Expected (CreateEventAsync(other, otherSeatMap, ExternalUrl)).StatusCode to be HttpStatusCode.Created {value: 201}, but found HttpStatusCode.TooManyRequests {value: 429}.
      Failed!  - Failed:     1, Passed:     1, Skipped:     0, Total:     2, Duration: 10 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證以逐一 mutate 進行（新增檔案多、整批 stash 會造成編譯失敗而無法判定，故未用 restore），各次命令與輸出如上。服務註冊快照 baseline 已改為只插入新增行、保留原順序，重跑輸出：Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 365 ms - ProjectC.WebApi.Tests.dll (net10.0)。
- [x] 1.6 公開網址與管理清單（EPT-PUBLIC-001～004、EPT-LIST-001～006、QC-EVT-VER-001～006）
  - 測試：WebApi 驗證 EPT-PUBLIC-004 與 EPT-LIST-006 的四種情況、恢復後與下架前相同、主辦方列表仍為原始網址；QC-EVT-VER-006 以預先寫入 v4 的外站網址驗證到期前後；既有 EPT 與 QC-EVT-VER 測試依新的公開網址調整並全數通過。
  - 預期 RED：公開查詢回傳外站網址，清單沒有 `imageUrl`。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（Application；DTO 僅先加回傳 null 的 ImageUrl 空殼）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests"`
      ```text
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: True, isTakenDown: False, expected: "local") [24 ms]
         Expected page.Items.Single().PosterUrl to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "https://example.com/a.jpg"
        "/api/posters/787f6454-60c7-4899-b0bc-130e9a9b6544"
         ↑ (expected)
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "http://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [9 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "http://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [5 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "https://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "//example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "//example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "/\\example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "/\example.com/a.jpg".
        Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_ForEachPosterKind_ReturnsImageUrlRegardlessOfTakedown [18 ms]
         Expected result.Value!.Items.Select(item => item.ImageUrl) to be equal to {"/api/posters/bb462937-73c8-4629-a7f5-b82df5524abf", "/api/posters/1f1f2b7c-0451-4362-8812-8d5a59eeab1d", "/posters/a.jpg", <null>}, but {<null>, <null>, <null>, <null>} differs at index 0.
      Failed!  - Failed:     6, Passed:    37, Skipped:     0, Total:    43, Duration: 228 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - RED（WebApi）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterAdminEndpointTests|FullyQualifiedName~QueryCachingComponentTests"`
      ```text
        Failed ProjectC.WebApi.Tests.Events.QueryCachingComponentTests.GetEvents_WhenV4HoldsExternalPosterUrl_ReturnsSiteUrlAfterExpiry [2 s]
         Expected (ReadPosterUrlAsync()) to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "https://example.com/poster.png"
        "/api/posters/6871dd76-c9d9-4832-9c4d-a8a0d237ed67"
         ↑ (expected)
        Failed ProjectC.WebApi.Tests.Admin.PosterAdminEndpointTests.PublicQueriesAndAdminList_ForEachPosterKind_ReturnOnlySiteHostedUrls [2 s]
         Expected (ReadPublicListItemAsync(anonymous, eventId)).GetProperty("posterUrl").GetString() to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "https://example.com/poster.png"
        "/api/posters/d3cfe490-0a8a-41f4-8e68-2a37888f2392"
         ↑ (expected)
      Failed!  - Failed:     2, Passed:    32, Skipped:     0, Total:    34, Duration: 1 m - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN（Application 全部）：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests`
      ```text
      Passed!  - Failed:     0, Passed:   840, Skipped:     0, Total:   840, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      ```
    - GREEN（Domain 全部）：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests`
      ```text
      Passed!  - Failed:     0, Passed:   237, Skipped:     0, Total:   237, Duration: 141 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - GREEN（WebApi 相關；唯一失敗為與本 change 無關的既有時序測試，見下一段單獨重跑）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~Poster|FullyQualifiedName~QueryCaching|FullyQualifiedName~Event"`
      ```text
        Failed ProjectC.WebApi.Tests.BackgroundServices.PurchaseQueueAdmissionServiceTests.AdvanceQueueOnceAsync_WhenQueueModeIsDisabledAfterTheEventLockIsReleasedButBeforeRedisAndPostgresWritebackCompletes_StillCompletesThisRoundWithoutCausingHarm [30 s]
         Expected finalEvent.IsQueueModeEnabled to be False because Admin 的關閉指令本身確實生效，不受這一輪推進影響, but found True.
      Failed!  - Failed:     1, Passed:   313, Skipped:     0, Total:   314, Duration: 3 m 41 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 上述失敗測試所在類別單獨重跑：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PurchaseQueueAdmissionServiceTests`
      ```text
      Passed!  - Failed:     0, Passed:    14, Skipped:     0, Total:    14, Duration: 3 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN（Infrastructure 相關）：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~Poster|FullyQualifiedName~QueryCache"`
      ```text
      Passed!  - Failed:     0, Passed:   183, Skipped:     0, Total:   183, Duration: 38 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from 'e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e),' --to 'PosterPublicUrl.Resolve(e),' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests"`
      ```text
      mutation: e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e), -> PosterPublicUrl.Resolve(e),
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "/posters/a.jpg", isStored: False, isTakenDown: True, expected: null) [28 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "/posters/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: True, isTakenDown: True, expected: null) [5 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "/api/posters/52846bd0-613e-4228-8942-5ac7a57c9943".
      Failed!  - Failed:     2, Passed:    41, Skipped:     0, Total:    43, Duration: 222 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs --from 'e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e),' --to 'e.IsPosterTakenDown ? null : e.PosterUrl,' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests"`
      ```text
      mutation: e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e), -> e.IsPosterTakenDown ? null : e.PosterUrl,
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: True, isTakenDown: False, expected: "local") [23 ms]
         Expected page.Items.Single().PosterUrl to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "https://example.com/a.jpg"
        "/api/posters/01029594-899a-493f-91bf-e121a9b9c682"
         ↑ (expected)
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "http://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [8 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "http://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "https://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "//example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "//example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "/\\example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "/\example.com/a.jpg".
      Failed!  - Failed:     5, Passed:    38, Skipped:     0, Total:    43, Duration: 231 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/GetPosters/GetPostersHandler.cs --from 'PosterPublicUrl.Resolve(e),' --to 'e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e),' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests"`
      ```text
      mutation: PosterPublicUrl.Resolve(e), -> e.IsPosterTakenDown ? null : PosterPublicUrl.Resolve(e),
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests
        Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_ForEachPosterKind_ReturnsImageUrlRegardlessOfTakedown [36 ms]
         Expected result.Value!.Items.Select(item => item.ImageUrl) to be equal to {"/api/posters/a7e1a445-0096-4875-915d-e0e361298ee7", "/api/posters/a35f7070-b156-4f3a-9704-6bf7ec78b271", "/posters/a.jpg", <null>}, but {"/api/posters/a7e1a445-0096-4875-915d-e0e361298ee7", <null>, "/posters/a.jpg", <null>} differs at index 1.
      Failed!  - Failed:     1, Passed:    42, Skipped:     0, Total:    43, Duration: 226 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/PosterPublicUrl.cs --from '&& PosterUrlRule.IsSitePath(posterUrl) ? posterUrl : null' --to '? posterUrl : null' -- docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests"`
      ```text
      mutation: && PosterUrlRule.IsSitePath(posterUrl) ? posterUrl : null -> ? posterUrl : null
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~GetEventsHandlerTests|FullyQualifiedName~GetPostersHandlerTests
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "http://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [27 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "http://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "https://example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [5 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "https://example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "//example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "//example.com/a.jpg".
        Failed ProjectC.Application.Tests.Events.GetEvents.GetEventsHandlerTests.HandleAsync_ForPoster_ReturnsOnlySiteHostedUrl(posterUrl: "/\\example.com/a.jpg", isStored: False, isTakenDown: False, expected: null) [3 ms]
         Expected page.Items.Single().PosterUrl to be <null>, but found "/\example.com/a.jpg".
        Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_WhenEventsHaveDifferentStates_MapsNamesAndTakedownRecord [162 ms]
         Expected result.Value.Items to be equal to {
          ProjectC.Application.Posters.GetPosters.AdminPosterDto
          {
              EventId = {62617740-c614-4e3c-b7bf-bd9762456bff},
              ImageUrl = <null>,
              IsTakenDown = False,
              OrganizerName = "主辦方甲",
              PosterUrl = "https://example.com/shown.png",
              StartAtUtc = <2027-06-01>,
              TakedownReason = <null>,
              TakenDownAtUtc = <null>,
              TakenDownByDisplayName = <null>,
              Title = "Concert"
          },
          ProjectC.Application.Posters.GetPosters.AdminPosterDto
          {
              EventId = {6f7ee8de-0fae-4030-840e-9e90bdabf365},
              ImageUrl = <null>,
              IsTakenDown = True,
              OrganizerName = "主辦方甲",
              PosterUrl = "https://example.com/hidden.png",
              StartAtUtc = <2027-06-01>,
              TakedownReason = "原因",
              TakenDownAtUtc = <2027-02-01>,
              TakenDownByDisplayName = "管理員",
              Title = "Concert"
          }
      }, but {
          ProjectC.Application.Posters.GetPosters.AdminPosterDto
          {
              EventId = {62617740-c614-4e3c-b7bf-bd9762456bff},
              ImageUrl = "https://example.com/shown.png",
              IsTakenDown = False,
              OrganizerName = "主辦方甲",
              PosterUrl = "https://example.com/shown.png",
              StartAtUtc = <2027-06-01>,
              TakedownReason = <null>,
              TakenDownAtUtc = <null>,
              TakenDownByDisplayName = <null>,
              Title = "Concert"
          },
          ProjectC.Application.Posters.GetPosters.AdminPosterDto
          {
              EventId = {6f7ee8de-0fae-4030-840e-9e90bdabf365},
              ImageUrl = "https://example.com/hidden.png",
              IsTakenDown = True,
              OrganizerName = "主辦方甲",
              PosterUrl = "https://example.com/hidden.png",
              StartAtUtc = <2027-06-01>,
              TakedownReason = "原因",
              TakenDownAtUtc = <2027-02-01>,
              TakenDownByDisplayName = "管理員",
              Title = "Concert"
          }
      } differs at index 0.
        Failed ProjectC.Application.Tests.Posters.GetPostersHandlerTests.HandleAsync_ForEachPosterKind_ReturnsImageUrlRegardlessOfTakedown [17 ms]
         Expected result.Value!.Items.Select(item => item.ImageUrl) to be equal to {"/api/posters/358fd452-141c-47b2-8d2b-2c56f2f26e1b", "/api/posters/30675c2b-56c9-48d6-9b49-afad8c43a64d", "/posters/a.jpg", <null>}, but {"/api/posters/358fd452-141c-47b2-8d2b-2c56f2f26e1b", "/api/posters/30675c2b-56c9-48d6-9b49-afad8c43a64d", "/posters/a.jpg", "https://example.com/poster.png"} differs at index 3.
      Failed!  - Failed:     6, Passed:    37, Skipped:     0, Total:    43, Duration: 224 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 移除 Event.PublicPosterUrl 後，Domain／Infrastructure 既有 EPT 測試中對該屬性的斷言改為斷言下架狀態，公開網址的行為改由 Application 的 GetEventsHandlerTests 驗證。QC-EVT-VER-006 以移除 v4 項目模擬到期。
- [x] 1.7 圖片端點與限流（PIH-SERVE-001～009、ORG-SUSPEND-001～003）
  - 測試（WebApi）：內容、類型與標頭；`304` 時攔截的 SQL 不含 `Content`；下架期間含 `If-None-Match` 皆 `404` 與 `no-store`、恢復後同網址 `200`；管理端點的權限、下架後與主辦方停權後可讀、兩種 `404`；圖片額度用完後活動列表仍 `200`，且反向亦然；以可控的 Repository 卡住 8 個請求，驗證第 9 個圖片請求未進入、活動列表完成、釋放後第 9 個完成，排隊滿時回 `429` 且沒有 `Retry-After`；`PosterImageRateLimiting` 不合法時啟動失敗。既有 ORG-SUSPEND 測試不變並通過。更新 `ServiceRegistrationSnapshot.baseline.txt`。
  - 預期 RED：端點空殼回 `404`、沒有限流。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（端點為回 404 的空殼、尚無限流）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithoutPosterImageRateLimitSettings_UsesDefaults [434 ms]
         System.InvalidOperationException : No service for type 'ProjectC.Application.Common.PosterImageRateLimitingOptions' has been registered.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "-1") [82 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "-1") [60 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "0") [38 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "0") [39 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetAdminImage_WhenNotAdminOrNothingStored_IsRejected [7 s]
         Expected (ReadProblemShapeAsync(response))["title"] to be a match with the expectation, but it differs at index 4:
             ↓ (actual)
        ""Not Found""
        ""NotFound""
             ↑ (expected)
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenShown_ReturnsStoredBytesWithCacheHeaders [2 s]
         Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenImageQuotaIsExhausted_EventListStillResponds [2 s]
         Expected (anonymous.GetAsync(poster.PublicPath)).StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenTakenDownOrMissing_Returns404NoStoreUntilRestored [2 s]
         Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetAdminImage_WhenTakenDownAndOrganizerSuspended_ReturnsImageNoStore [2 s]
         Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenEightImageRequestsAreInFlight_NinthWaitsAndOtherEndpointsRespond [22 s]
         Expected (DateTime.UtcNow < deadline) to be True because 等待同步點逾時, but found False.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenQueueIsFull_Returns429WithoutRetryAfter [22 s]
         Expected (DateTime.UtcNow < deadline) to be True because 等待同步點逾時, but found False.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenPublicReadQuotaIsExhausted_ImageStillResponds [2 s]
         Expected (anonymous.GetAsync(poster.PublicPath)).StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenETagMatches_Returns304WithoutReadingContent [2 s]
         Expected response.StatusCode to be HttpStatusCode.OK {value: 200}, but found HttpStatusCode.NotFound {value: 404}.
      Failed!  - Failed:    14, Passed:     7, Skipped:     0, Total:    21, Duration: 1 m 6 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN（含既有停權測試）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup|FullyQualifiedName~Suspend"`
      ```text
      Passed!  - Failed:     0, Passed:    27, Skipped:     0, Total:    27, Duration: 40 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/PosterImagesController.cs --from 'useStrongComparison: false)))' --to 'useStrongComparison: false) && false))' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: useStrongComparison: false))) -> useStrongComparison: false) && false))
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenETagMatches_Returns304WithoutReadingContent [2 s]
         Expected second.StatusCode to be HttpStatusCode.NotModified {value: 304}, but found HttpStatusCode.OK {value: 200}.
      Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 29 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/PosterImagesController.cs --from '[PosterImageConcurrency]' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: [PosterImageConcurrency] -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenEightImageRequestsAreInFlight_NinthWaitsAndOtherEndpointsRespond [3 s]
         Expected gate.Entered to be 8, but found 9.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenQueueIsFull_Returns429WithoutRetryAfter [23 s]
         System.TimeoutException : The operation has timed out.
      Failed!  - Failed:     2, Passed:    19, Skipped:     0, Total:    21, Duration: 52 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/PosterImagesController.cs --from '[EnableRateLimiting(PosterImageRateLimiting.PolicyName)]' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: [EnableRateLimiting(PosterImageRateLimiting.PolicyName)] -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenImageQuotaIsExhausted_EventListStillResponds [2 s]
         Expected rejected.StatusCode to be HttpStatusCode.TooManyRequests {value: 429}, but found HttpStatusCode.OK {value: 200}.
      Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 29 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Common/PosterImageRateLimiting.cs --from 'ConcurrentRequestLimit = 8;' --to 'ConcurrentRequestLimit = 9;' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: ConcurrentRequestLimit = 8; -> ConcurrentRequestLimit = 9;
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenEightImageRequestsAreInFlight_NinthWaitsAndOtherEndpointsRespond [3 s]
         Expected gate.Entered to be 8, but found 9.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenQueueIsFull_Returns429WithoutRetryAfter [22 s]
         System.TimeoutException : The operation has timed out.
      Failed!  - Failed:     2, Passed:    19, Skipped:     0, Total:    21, Duration: 47 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Common/PosterImageRateLimiting.cs --from 'QueuedRequestLimit = 200;' --to 'QueuedRequestLimit = 201;' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: QueuedRequestLimit = 200; -> QueuedRequestLimit = 201;
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenQueueIsFull_Returns429WithoutRetryAfter [22 s]
         System.TimeoutException : The operation has timed out.
      Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 48 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/PostersController.cs --from 'Response.Headers.CacheControl = "no-store";' --to 'Response.Headers.CacheControl = "private";' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: Response.Headers.CacheControl = "no-store"; -> Response.Headers.CacheControl = "private";
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetAdminImage_WhenTakenDownAndOrganizerSuspended_ReturnsImageNoStore [3 s]
         Expected response.Headers.CacheControl!.NoStore to be True, but found False.
      Failed!  - Failed:     1, Passed:    20, Skipped:     0, Total:    21, Duration: 29 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs --from 'app.Services.GetRequiredService<PosterImageRateLimitingOptions>();' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup"`
      ```text
      mutation: app.Services.GetRequiredService<PosterImageRateLimitingOptions>(); -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "-1") [92 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "-1") [48 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "PermitLimit", value: "0") [35 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
        Failed ProjectC.WebApi.Tests.Startup.PosterImageOptionsStartupTests.CreatingHost_WithNonPositivePosterImageRateLimit_FailsToStartNamingTheSetting(name: "WindowSeconds", value: "0") [46 ms]
         Expected a <System.Exception> to be thrown, but no exception was thrown.
      Failed!  - Failed:     4, Passed:    17, Skipped:     0, Total:    21, Duration: 28 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構後重跑（兩處 404 不快取抽成 ToUncachedProblem；註冊快照以 UPDATE_SERVICE_REGISTRATION_SNAPSHOT=1 重產後保留原順序、只插入新行）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests|FullyQualifiedName~PosterImageOptionsStartup|FullyQualifiedName~ServiceRegistrationSnapshot"`
      ```text
      Passed!  - Failed:     0, Passed:    22, Skipped:     0, Total:    22, Duration: 30 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Controllers/PosterImagesController.cs --from 'Response.Headers.CacheControl = "no-store";' --to 'Response.Headers.CacheControl = "private";' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageEndpointTests"`
      ```text
      mutation: Response.Headers.CacheControl = "no-store"; -> Response.Headers.CacheControl = "private";
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageEndpointTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageEndpointTests.GetPoster_WhenTakenDownOrMissing_Returns404NoStoreUntilRestored [3 s]
         Expected response.Headers.CacheControl!.NoStore to be True, but found False.
      Failed!  - Failed:     1, Passed:     8, Skipped:     0, Total:     9, Duration: 32 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 以上 mutation 均各自單獨執行、由腳本自動還原（退出碼 0）。
- [x] 1.8 補存背景服務（PIH-BACKFILL-001～006、PIH-LIMIT-003）
  - 測試（WebApi，直接啟動服務、真實資料庫、假下載器）：001 逐欄位比對前後；002 三個活動的結果與日誌內容（含開始與完成的數量；沒有待處理者時也有完成日誌），再次執行會重試前兩個；003 兩個服務以同步點同時補存，斷言圖片數為 1；004 查詢失敗與下載卡住時 `StartAsync` 都立即返回，查詢失敗有錯誤日誌；005 停止時在期限內結束且沒有失敗日誌；006 補存後移除快取項目模擬到期，公開列表回傳本站網址且可讀取。背景服務註冊測試同步更新。
  - 預期 RED：空殼不下載任何圖片。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（服務為不做事的空殼、尚未註冊）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
        Failed ProjectC.WebApi.Tests.Startup.BackgroundServiceRegistrationTests.AddBackgroundServices_WhenNotTestingEnvironment_RegistersEveryBackgroundService(environmentName: "Development") [119 ms]
         Expected GetHostedServiceImplementationTypes(services) to contain exactly 3 items in any order, but it misses {ProjectC.WebApi.BackgroundServices.PosterImageBackfillService}
      With configuration:
      - Prefer the declared type of the members
      - Compare enums by value
      - Compare tuples by their properties
      - Compare anonymous types by their properties
      - Compare records by their members
      - Include non-browsable members
      - Include all non-private properties
      - Include all non-private fields
      - Match (JSON) member by name (or throw)
      - Be strict about the order of items in byte arrays
      - Without automatic conversion
        Failed ProjectC.WebApi.Tests.Startup.BackgroundServiceRegistrationTests.AddBackgroundServices_WhenNotTestingEnvironment_RegistersEveryBackgroundService(environmentName: "Production") [5 ms]
         Expected GetHostedServiceImplementationTypes(services) to contain exactly 3 items in any order, but it misses {ProjectC.WebApi.BackgroundServices.PosterImageBackfillService}
      With configuration:
      - Prefer the declared type of the members
      - Compare enums by value
      - Compare tuples by their properties
      - Compare anonymous types by their properties
      - Compare records by their members
      - Include non-browsable members
      - Include all non-private properties
      - Include all non-private fields
      - Match (JSON) member by name (or throw)
      - Be strict about the order of items in byte arrays
      - Without automatic conversion
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_StoresOnlyUnstoredExternalPostersAndChangesNothingElse [6 s]
         Expected factory.Downloader.Calls.Select(u => u.AbsoluteUri) to contain exactly 2 items in any order, but it misses {"https://example.com/shown.png", "https://example.com/taken-down.png"}
      With configuration:
      - Prefer the declared type of the members
      - Compare enums by value
      - Compare tuples by their properties
      - Compare anonymous types by their properties
      - Compare records by their members
      - Include non-browsable members
      - Include all non-private properties
      - Include all non-private fields
      - Match (JSON) member by name (or throw)
      - Be strict about the order of items in byte arrays
      - Without automatic conversion
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_AfterListCacheExpires_BuyerSeesSiteHostedPoster [2 s]
         Expected posterUrl to be "/api/posters/", but found <null>.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenTwoInstancesRunTogether_StoresOneImage [2 s]
         Expected downloads to be 2, but found 0 (difference of -2).
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenNothingIsPending_StillLogsStartAndCompletion [4 s]
         Expected logger.Entries {empty} to have an item matching ((Convert(e.Level, Int32) == 2) AndAlso e.Message.Contains("started")).
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPendingQueryFails_StartsAndLogsError [3 s]
         Expected logger.Entries to contain a single item matching (Convert(e.Level, Int32) == 4), but the collection is empty.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenSomeEventsFail_ContinuesLogsEachAndRetriesNextTime [2 s]
         Expected factory.Downloader.Calls.Select(u => u.AbsolutePath) to be equal to {"/download-secret.png", "/save-secret.png", "/ok-secret.png"}, but found empty collection.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenOrganizerReachedImageCap_StillStoresExistingPoster [2 s]
         Expected a value.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenStoppedDuringDownload_StopsWithoutRecordingFailure [22 s]
         Expected (DateTime.UtcNow < deadline) to be True because 等待同步點逾時, but found False.
      Failed!  - Failed:    10, Passed:     1, Skipped:     0, Total:    11, Duration: 47 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      Passed!  - Failed:     0, Passed:    11, Skipped:     0, Total:    11, Duration: 24 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 註冊快照（加入 BackfillPosterImageHandler 後重產，保留原順序只插入新行）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~ServiceRegistrationSnapshot"`
      ```text
      Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1, Duration: 419 ms - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs --from 'if (@event is null || @event.PosterImageId is not null)' --to 'if (@event is null)' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: if (@event is null || @event.PosterImageId is not null) -> if (@event is null)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenTwoInstancesRunTogether_StoresOneImage [2 s]
         Expected logger.Entries {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill started.",
              Properties = {[{OriginalFormat}, Poster image backfill started.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.InvalidOperationException: Event poster image is already attached.
         at ProjectC.Domain.Events.Event.AttachPosterImage(Guid posterImageId) in /src/src/ProjectC.Domain/Events/Event.cs:line 146
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 70
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 74
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event 1093f30b-a217-4b32-a302-acf150bffb68: UnexpectedError.",
              Properties = {[EventId, 1093f30b-a217-4b32-a302-acf150bffb68], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill completed: 1 pending, 0 succeeded, 1 failed.",
              Properties = {[PendingCount, 1], [SucceededCount, 0], [FailedCount, 1], [{OriginalFormat}, Poster image backfill completed: {PendingCount} pending, {SucceededCount} succeeded, {FailedCount} failed.]}
          }
      } to not have any items matching (Convert(e.Level, Int32) >= 3), but found {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.InvalidOperationException: Event poster image is already attached.
         at ProjectC.Domain.Events.Event.AttachPosterImage(Guid posterImageId) in /src/src/ProjectC.Domain/Events/Event.cs:line 146
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 70
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 74
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event 1093f30b-a217-4b32-a302-acf150bffb68: UnexpectedError.",
              Properties = {[EventId, 1093f30b-a217-4b32-a302-acf150bffb68], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          }
      }.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 29 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs --from 'catch (Exception exception) when (!cancellationToken.IsCancellationRequested)' --to 'catch (Exception exception)' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: catch (Exception exception) when (!cancellationToken.IsCancellationRequested) -> catch (Exception exception)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenStoppedDuringDownload_StopsWithoutRecordingFailure [2 s]
         Expected logger.Entries {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill started.",
              Properties = {[{OriginalFormat}, Poster image backfill started.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event 4423190e-83b7-4738-bf65-eee90e57ddf2: UnexpectedError.",
              Properties = {[EventId, 4423190e-83b7-4738-bf65-eee90e57ddf2], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill completed: 1 pending, 0 succeeded, 1 failed.",
              Properties = {[PendingCount, 1], [SucceededCount, 0], [FailedCount, 1], [{OriginalFormat}, Poster image backfill completed: {PendingCount} pending, {SucceededCount} succeeded, {FailedCount} failed.]}
          }
      } to not have any items matching (Convert(e.Level, Int32) >= 3), but found {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event 4423190e-83b7-4738-bf65-eee90e57ddf2: UnexpectedError.",
              Properties = {[EventId, 4423190e-83b7-4738-bf65-eee90e57ddf2], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          }
      }.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 26 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs --from 'catch (Exception exception) when (!cancellationToken.IsCancellationRequested)' --to 'catch (Exception exception) when (exception is OperationCanceledException)' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: catch (Exception exception) when (!cancellationToken.IsCancellationRequested) -> catch (Exception exception) when (exception is OperationCanceledException)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenSomeEventsFail_ContinuesLogsEachAndRetriesNextTime [2 s]
         Expected factory.Downloader.Calls.Select(u => u.AbsolutePath) to be equal to {"/download-secret.png", "/save-secret.png", "/ok-secret.png"}, but {"/download-secret.png", "/save-secret.png"} contains 1 item(s) less.
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenStoppedDuringDownload_StopsWithoutRecordingFailure [2 s]
         Expected logger.Entries {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill started.",
              Properties = {[{OriginalFormat}, Poster image backfill started.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event b5642076-c4df-404c-a62a-27ae94d7586b: UnexpectedError.",
              Properties = {[EventId, b5642076-c4df-404c-a62a-27ae94d7586b], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill completed: 1 pending, 0 succeeded, 1 failed.",
              Properties = {[PendingCount, 1], [SucceededCount, 0], [FailedCount, 1], [{OriginalFormat}, Poster image backfill completed: {PendingCount} pending, {SucceededCount} succeeded, {FailedCount} failed.]}
          }
      } to not have any items matching (Convert(e.Level, Int32) >= 3), but found {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill failed for event b5642076-c4df-404c-a62a-27ae94d7586b: UnexpectedError.",
              Properties = {[EventId, b5642076-c4df-404c-a62a-27ae94d7586b], [FailureCategory, UnexpectedError], [{OriginalFormat}, Poster image backfill failed for event {EventId}: {FailureCategory}.]}
          }
      }.
      Failed!  - Failed:     2, Passed:     9, Skipped:     0, Total:    11, Duration: 24 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs --from 'catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)' --to 'catch (ArgumentException) when (stoppingToken.IsCancellationRequested)' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) -> catch (ArgumentException) when (stoppingToken.IsCancellationRequested)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenStoppedDuringDownload_StopsWithoutRecordingFailure [2 s]
         Expected logger.Entries {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = <null>,
              Level = LogLevel.Information {value: 2},
              Message = "Poster image backfill started.",
              Properties = {[{OriginalFormat}, Poster image backfill started.]}
          },
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.BackfillAsync(CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 51
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.ExecuteAsync(CancellationToken stoppingToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 22,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill could not run; will retry on next startup.",
              Properties = {[{OriginalFormat}, Poster image backfill could not run; will retry on next startup.]}
          }
      } to not have any items matching (Convert(e.Level, Int32) >= 3), but found {
          ProjectC.WebApi.Tests.TestSupport.RecordedLogEntry
          {
              Exception = System.Threading.Tasks.TaskCanceledException: A task was canceled.
         at ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.NeverCompletesAsync(CancellationToken cancellationToken) in /src/tests/ProjectC.WebApi.Tests/Posters/PosterImageBackfillTests.cs:line 193
         at ProjectC.Application.Posters.BackfillPosterImage.BackfillPosterImageHandler.HandleAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs:line 46
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.TryBackfillAsync(PendingPosterImage pending, CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 74
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.BackfillAsync(CancellationToken cancellationToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 51
         at ProjectC.WebApi.BackgroundServices.PosterImageBackfillService.ExecuteAsync(CancellationToken stoppingToken) in /src/src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs:line 22,
              Level = LogLevel.Error {value: 4},
              Message = "Poster image backfill could not run; will retry on next startup.",
              Properties = {[{OriginalFormat}, Poster image backfill could not run; will retry on next startup.]}
          }
      }.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 24 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs --from '                failedCount++;' --to '                succeededCount++;' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation:                 failedCount++; ->                 succeededCount++;
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenSomeEventsFail_ContinuesLogsEachAndRetriesNextTime [2 s]
         Expected ReadCompletionCounts(logger)[0] to be equal to {
          Item1 = 3,
          Item2 = 1,
          Item3 = 2
      }, but found {
          Item1 = 3,
          Item2 = 3,
          Item3 = 0
      }.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 24 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs --from '_logger.LogError(exception, "Poster image backfill could not run; will retry on next startup.");' --to 'throw;' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: _logger.LogError(exception, "Poster image backfill could not run; will retry on next startup."); -> throw;
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPendingQueryFails_StartsAndLogsError [2 s]
         System.InvalidOperationException : 模擬查詢失敗
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 23 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/BackgroundServiceCollectionExtensions.cs --from 'services.AddHostedService<PosterImageBackfillService>();' --to '' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests"`
      ```text
      mutation: services.AddHostedService<PosterImageBackfillService>(); -> 
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests|FullyQualifiedName~BackgroundServiceRegistrationTests
        Failed ProjectC.WebApi.Tests.Startup.BackgroundServiceRegistrationTests.AddBackgroundServices_WhenNotTestingEnvironment_RegistersEveryBackgroundService(environmentName: "Development") [129 ms]
         Expected GetHostedServiceImplementationTypes(services) to contain exactly 3 items in any order, but it misses {ProjectC.WebApi.BackgroundServices.PosterImageBackfillService}
      With configuration:
      - Prefer the declared type of the members
      - Compare enums by value
      - Compare tuples by their properties
      - Compare anonymous types by their properties
      - Compare records by their members
      - Include non-browsable members
      - Include all non-private properties
      - Include all non-private fields
      - Match (JSON) member by name (or throw)
      - Be strict about the order of items in byte arrays
      - Without automatic conversion
        Failed ProjectC.WebApi.Tests.Startup.BackgroundServiceRegistrationTests.AddBackgroundServices_WhenNotTestingEnvironment_RegistersEveryBackgroundService(environmentName: "Production") [5 ms]
         Expected GetHostedServiceImplementationTypes(services) to contain exactly 3 items in any order, but it misses {ProjectC.WebApi.BackgroundServices.PosterImageBackfillService}
      With configuration:
      - Prefer the declared type of the members
      - Compare enums by value
      - Compare tuples by their properties
      - Compare anonymous types by their properties
      - Compare records by their members
      - Include non-browsable members
      - Include all non-private properties
      - Include all non-private fields
      - Match (JSON) member by name (or throw)
      - Be strict about the order of items in byte arrays
      - Without automatic conversion
      Failed!  - Failed:     2, Passed:     9, Skipped:     0, Total:    11, Duration: 23 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A（未調整）。以上 mutation 均各自單獨執行、由腳本自動還原（退出碼 0）。

## 2. 前端與邊界

- [x] 2.1 海報管理頁與建立活動頁（AWU-POSTER-001～015、AWU-POSTER-URL-001～005）
  - 重啟 api 後以 `generate:api-types` 重產型別，更新 `apiResponses.ts` 與瀏覽器測試資料。
  - 測試（Vitest）：未儲存時的文字且沒有 `img`；已下架者呼叫管理端點並以 `blob:` 顯示、顯示中者用 `imageUrl`、都不使用原始網址；讀取失敗顯示「圖片無法載入」且不影響其他列；重新載入時丟棄較早的結果並釋放資源、離開頁面時釋放；連接埠提示、`:443` 可送出、欄位說明、後端 `detail` 顯示且內容保留；張數已達上限的 `409` 顯示後端說明且內容保留；沒有說明的 `429` 顯示「請求過於頻繁，請稍後再試」且內容保留；已下架的站內路徑直接顯示且沒有呼叫管理端點；直接顯示的 `img` 維持 `referrerpolicy="no-referrer"`。既有 AWU-POSTER-001～006、008～010 與 URL-001、002 的 Vitest，以及 `narrowScreen.spec.ts` 的 AWU-POSTER-011，只依新資料調整、不刪減斷言，並全數通過。
  - 預期 RED：縮圖來源為原始網址、連接埠網址可送出、`429` 顯示「API 請求失敗（狀態碼 429）」。
  - 另跑：Vitest 全套、lint、`vue-tsc -b`、build、`test:browser`（本機）。
  - 紀錄（RED／GREEN／重構／還原驗證）：
    - RED（正式頁面修改前；只先加了 `AdminPoster.imageUrl` 型別與 `getPosterImage` api 函式讓測試可執行）：`docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-003] submit_WhenPosterUrlHasOtherPort_ShowsPortHintAndSendsNothing
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-004] 欄位旁說明圖片規定
      AssertionError: expected '海報網址' to contain '圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB…'
      Expected: "圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB 以下。"
      Received: "海報網址"
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-005] submit_WhenRateLimited_AsksToRetryLaterAndKeepsForm
      AssertionError: expected 'API 請求失敗（狀態碼 429）' to contain '請求過於頻繁，請稍後再試'
      Expected: "請求過於頻繁，請稍後再試"
      Received: "API 請求失敗（狀態碼 429）"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
      AssertionError: expected [ 'https://example.com/a.png', …(1) ] to deeply equal [ '/api/posters/image-1', …(1) ]
      - Expected
      + Received
        [
      -   "/api/posters/image-1",
      -   "blob:thumb-1",
      +   "https://example.com/a.png",
      +   "https://example.com/b.png",
        ]
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-012] 尚未存到本站時顯示文字、沒有圖片元素，網址與按鈕仍可使用
      AssertionError: expected '春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00htt…' to contain '圖片沒有存到本站，買家看不到'
      Expected: "圖片沒有存到本站，買家看不到"
      Received: "春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00https://example.com/a.png顯示中 下架海報"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-013] 已下架者以管理員身分讀取、顯示中者用公開網址，都不使用原始網址
      AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-007] 已下架的圖片讀取失敗只影響該列
      AssertionError: expected '秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00http…' to contain '圖片無法載入'
      Expected: "圖片無法載入"
      Received: "秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00https://example.com/b.png已下架 下架時間：2029/01/02 03:04操作者：平台管理員甲原因：圖片侵權 恢復顯示"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 重新載入時釋放先前的圖片資源，離開頁面時釋放目前的
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1', 'blob:thumb-2' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      -   "blob:thumb-2",
      - ]
      + []
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      - ]
      + []
       Test Files  2 failed | 1 passed (3)
            Tests  9 failed | 85 passed (94)
      ```
    - GREEN：`docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
       Test Files  3 passed (3)
            Tests  94 passed (94)
      ```
    - 還原驗證（移開兩個頁面與 validators，退出碼 0）：`bash scripts/verify-test-evidence.sh restore --path web/src/pages/admin/PosterManagementPage.vue --path web/src/pages/admin/EventCreatePage.vue --path web/src/utils/validators.ts -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      $ git stash push -u -- web/src/pages/admin/PosterManagementPage.vue web/src/pages/admin/EventCreatePage.vue web/src/utils/validators.ts
      Saved working directory and index state WIP on feature/poster-rehosting: 8c894da 規格：poster-rehosting（海報存一份到本站，買家只從本站讀圖）
      $ git stash list
      stash@{0}: WIP on feature/poster-rehosting: 8c894da 規格：poster-rehosting（海報存一份到本站，買家只從本站讀圖）
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-003] submit_WhenPosterUrlHasOtherPort_ShowsPortHintAndSendsNothing
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-004] 欄位旁說明圖片規定
      AssertionError: expected '海報網址' to contain '圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB…'
      Expected: "圖片會存到本站供買家觀看，支援 JPEG、PNG、WebP，大小 2 MB 以下。"
      Received: "海報網址"
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-005] submit_WhenRateLimited_AsksToRetryLaterAndKeepsForm
      AssertionError: expected 'API 請求失敗（狀態碼 429）' to contain '請求過於頻繁，請稍後再試'
      Expected: "請求過於頻繁，請稍後再試"
      Received: "API 請求失敗（狀態碼 429）"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
      AssertionError: expected [ 'https://example.com/a.png', …(1) ] to deeply equal [ '/api/posters/image-1', …(1) ]
      - Expected
      + Received
        [
      -   "/api/posters/image-1",
      -   "blob:thumb-1",
      +   "https://example.com/a.png",
      +   "https://example.com/b.png",
        ]
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-012] 尚未存到本站時顯示文字、沒有圖片元素，網址與按鈕仍可使用
      AssertionError: expected '春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00htt…' to contain '圖片沒有存到本站，買家看不到'
      Expected: "圖片沒有存到本站，買家看不到"
      Received: "春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00https://example.com/a.png顯示中 下架海報"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-013] 已下架者以管理員身分讀取、顯示中者用公開網址，都不使用原始網址
      AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-007] 已下架的圖片讀取失敗只影響該列
      AssertionError: expected '秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00http…' to contain '圖片無法載入'
      Expected: "圖片無法載入"
      Received: "秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00https://example.com/b.png已下架 下架時間：2029/01/02 03:04操作者：平台管理員甲原因：圖片侵權 恢復顯示"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 重新載入時釋放先前的圖片資源，離開頁面時釋放目前的
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1', 'blob:thumb-2' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      -   "blob:thumb-2",
      - ]
      + []
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      - ]
      + []
       Test Files  2 failed | 1 passed (3)
            Tests  9 failed | 85 passed (94)
      結果：測試如預期失敗
      $ git stash pop
      On branch feature/poster-rehosting
      Changes not staged for commit:
        (use "git add <file>..." to update what will be committed)
        (use "git restore <file>..." to discard changes in working directory)
      	modified:   openspec/changes/poster-rehosting/tasks.md
      	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
      	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventRequestValidator.cs
      	modified:   src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs
      	modified:   src/ProjectC.Application/Posters/GetPosters/AdminPosterDto.cs
      	modified:   src/ProjectC.Application/Posters/GetPosters/GetPostersHandler.cs
      	modified:   src/ProjectC.Domain/Events/Event.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/ApplicationDbContext.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/EventConfiguration.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
      	modified:   src/ProjectC.WebApi/Controllers/AdminEventsController.cs
      	modified:   src/ProjectC.WebApi/Controllers/PostersController.cs
      	modified:   src/ProjectC.WebApi/Extensions/ApplicationHandlerServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/BackgroundServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/PersistenceServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Program.cs
      	modified:   tests/ProjectC.Application.Tests/Common/CommittedEventCacheInvalidationTests.cs
      	modified:   tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Events/GetEvents/GetEventsHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Posters/GetPostersHandlerTests.cs
      	modified:   tests/ProjectC.Domain.Tests/Events/EventTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/EventPosterTakedownRepositoryTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/PosterTakedownHistoryMigrationTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/QueryCacheEventInvalidationOrderingTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Admin/PosterAdminEndpointTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Events/QueryCachingComponentTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Startup/BackgroundServiceRegistrationTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
      	modified:   tests/ProjectC.WebApi.Tests/TestSupport/TestHostConfiguration.cs
      	modified:   web/browser-tests/fixtures.ts
      	modified:   web/src/api/posters.test.ts
      	modified:   web/src/api/posters.ts
      	modified:   web/src/pages/admin/EventCreatePage.test.ts
      	modified:   web/src/pages/admin/EventCreatePage.vue
      	modified:   web/src/pages/admin/PosterManagementPage.test.ts
      	modified:   web/src/pages/admin/PosterManagementPage.vue
      	modified:   web/src/types/api.generated.ts
      	modified:   web/src/types/apiResponses.ts
      	modified:   web/src/utils/validators.ts
      Untracked files:
        (use "git add <file>..." to include in what will be committed)
      	src/ProjectC.Application/Common/CreateEventRateLimitingOptions.cs
      	src/ProjectC.Application/Common/Interfaces/IPosterImageDownloader.cs
      	src/ProjectC.Application/Common/PosterImageRateLimitingOptions.cs
      	src/ProjectC.Application/Common/PosterImageStorageOptions.cs
      	src/ProjectC.Application/Posters/BackfillPosterImage/
      	src/ProjectC.Application/Posters/GetPosterImage/
      	src/ProjectC.Application/Posters/PosterPublicUrl.cs
      	src/ProjectC.Domain/Events/IPosterImageRepository.cs
      	src/ProjectC.Domain/Events/PosterImage.cs
      	src/ProjectC.Domain/Events/PosterUrlRule.cs
      	src/ProjectC.Infrastructure/Persistence/Configurations/PosterImageConfiguration.cs
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261228165507_AddPosterImages.Designer.cs
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261228165507_AddPosterImages.cs
      	src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs
      	src/ProjectC.Infrastructure/Posters/
      	src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs
      	src/ProjectC.WebApi/Common/PosterImageRateLimiting.cs
      	src/ProjectC.WebApi/Controllers/PosterImagesController.cs
      	src/ProjectC.WebApi/Extensions/PosterImageServiceCollectionExtensions.cs
      	tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventPosterHandlerTests.cs
      	tests/ProjectC.Application.Tests/TestSupport/FakePosterImageDownloader.cs
      	tests/ProjectC.Application.Tests/TestSupport/FakePosterImageRepository.cs
      	tests/ProjectC.Domain.Tests/Events/PosterImageTests.cs
      	tests/ProjectC.Domain.Tests/Events/PosterUrlRuleTests.cs
      	tests/ProjectC.Infrastructure.Tests/Events/PosterImageRepositoryTests.cs
      	tests/ProjectC.Infrastructure.Tests/Posters/
      	tests/ProjectC.WebApi.Tests/Admin/CreateEventPosterEndpointTests.cs
      	tests/ProjectC.WebApi.Tests/Admin/CreateEventPosterLimitTests.cs
      	tests/ProjectC.WebApi.Tests/Posters/
      	tests/ProjectC.WebApi.Tests/Startup/PosterImageOptionsStartupTests.cs
      	tests/ProjectC.WebApi.Tests/TestSupport/FakePosterImageDownloader.cs
      	tests/ProjectC.WebApi.Tests/TestSupport/StubPosterSource.cs
      no changes added to commit (use "git add" and/or "git commit -a")
      Dropped refs/stash@{0} (1998dde6428dabe182dd9e3a95aad826410805c3)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'return poster.isTakenDown && poster.imageUrl' --to 'return poster.imageUrl' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: return poster.isTakenDown && poster.imageUrl -> return poster.imageUrl
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入
      AssertionError: expected [ 'blob:thumb-1', 'blob:thumb-2' ] to deeply equal [ '/api/posters/image-1', …(1) ]
      - Expected
      + Received
        [
      -   "/api/posters/image-1",
          "blob:thumb-1",
      +   "blob:thumb-2",
        ]
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-013] 已下架者以管理員身分讀取、顯示中者用公開網址，都不使用原始網址
      AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-007] 已下架的圖片讀取失敗只影響該列
      AssertionError: expected '圖片無法載入春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12…' not to contain '圖片無法載入'
      Expected: "圖片無法載入"
      Received: "圖片無法載入春季音樂會主辦方：甲主辦 活動時間：2030/03/01 12:00https://example.com/a.png顯示中 下架海報"
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 重新載入時釋放先前的圖片資源，離開頁面時釋放目前的
      AssertionError: expected [ Array(4) ] to deeply equal [ 'blob:thumb-1', 'blob:thumb-2' ]
      - Expected
      + Received
        [
          "blob:thumb-1",
          "blob:thumb-2",
      +   "blob:thumb-3",
      +   "blob:thumb-4",
        ]
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源
      AssertionError: expected [ Array(3) ] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
        [
          "blob:thumb-1",
      +   "blob:thumb-2",
      +   "blob:thumb-3",
        ]
       Test Files  1 failed | 2 passed (3)
            Tests  5 failed | 89 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'if (generation === imageGeneration) adminImageUrls' --to 'if (generation >= 0) adminImageUrls' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: if (generation === imageGeneration) adminImageUrls -> if (generation >= 0) adminImageUrls
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源
      AssertionError: expected [ 'blob:thumb-1', 'blob:thumb-2' ] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
        [
          "blob:thumb-1",
      +   "blob:thumb-2",
        ]
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中離開頁面時，晚到的結果不建立圖片資源
      AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
      Received:
        1st vi.fn() call:
          Array [
            Blob {},
          ]
      Number of calls: 1
       Test Files  1 failed | 2 passed (3)
            Tests  2 failed | 92 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'adminImageUrls.value.forEach((url) => URL.revokeObjectURL(url))' --to 'adminImageUrls.value.forEach((url) => url)' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: adminImageUrls.value.forEach((url) => URL.revokeObjectURL(url)) -> adminImageUrls.value.forEach((url) => url)
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 重新載入時釋放先前的圖片資源，離開頁面時釋放目前的
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      - ]
      + []
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源
      AssertionError: expected [] to deeply equal [ 'blob:thumb-1' ]
      - Expected
      + Received
      - [
      -   "blob:thumb-1",
      - ]
      + []
       Test Files  1 failed | 2 passed (3)
            Tests  2 failed | 92 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'if (isUnmounted) return true' --to 'if (isUnmounted) void 0' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: if (isUnmounted) return true -> if (isUnmounted) void 0
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-014] 清單尚未回應就離開頁面時，不讀取圖片
      AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
      Received:
        1st vi.fn() call:
          Array [
            "event-2",
          ]
      Number of calls: 1
       Test Files  1 failed | 2 passed (3)
            Tests  1 failed | 93 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/PosterManagementPage.vue --from 'if (generation === imageGeneration) failedImageEventIds' --to 'if (generation < 0) failedImageEventIds' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: if (generation === imageGeneration) failedImageEventIds -> if (generation < 0) failedImageEventIds
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/PosterManagementPage.test.ts > PosterManagementPage 海報管理 > [AWU-POSTER-007] 已下架的圖片讀取失敗只影響該列
      AssertionError: expected '秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00http…' to contain '圖片無法載入'
      Expected: "圖片無法載入"
      Received: "秋季展覽主辦方：乙主辦 活動時間：2030/03/01 12:00https://example.com/b.png已下架 下架時間：2029/01/02 03:04操作者：平台管理員甲原因：圖片侵權 恢復顯示"
       Test Files  1 failed | 2 passed (3)
            Tests  1 failed | 93 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/utils/validators.ts --from 'new URL(url).port !== ''' --to 'new URL(url).port === 'never'' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: new URL(url).port !== '' -> new URL(url).port === 'never'
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-003] submit_WhenPosterUrlHasOtherPort_ShowsPortHintAndSendsNothing
      AssertionError: expected false to be true // Object.is equality
      - Expected
      + Received
      - true
      + false
       Test Files  1 failed | 2 passed (3)
            Tests  1 failed | 93 passed (94)
      結果：測試如預期失敗
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file web/src/pages/admin/EventCreatePage.vue --from 'error.status === 429' --to 'error.status === 428' -- docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts`
      ```text
      mutation: error.status === 429 -> error.status === 428
      $ docker compose exec -T web npx vitest run src/pages/admin/PosterManagementPage.test.ts src/pages/admin/EventCreatePage.test.ts src/api/posters.test.ts
       FAIL  src/pages/admin/EventCreatePage.test.ts > EventCreatePage 海報網址的格式提示（external-poster-images） > [AWU-POSTER-URL-005] submit_WhenRateLimited_AsksToRetryLaterAndKeepsForm
      AssertionError: expected 'API 請求失敗（狀態碼 429）' to contain '請求過於頻繁，請稍後再試'
      Expected: "請求過於頻繁，請稍後再試"
      Received: "API 請求失敗（狀態碼 429）"
       Test Files  1 failed | 2 passed (3)
            Tests  1 failed | 93 passed (94)
      結果：測試如預期失敗
      ```
    - 重構：N/A（GREEN 後只修 `thumbnailSource` 的回傳型別，把 `null` 併為 `undefined`：`vue-tsc -b` 與 build 原本回報 `src/pages/admin/PosterManagementPage.vue(215,16): error TS2322: Type 'string | null | undefined' is not assignable to type 'string | undefined'.`，修正後以下檢查全部重跑）。
    - RED 時已通過、由上列 mutation 證明能失敗者：AWU-POSTER-014 的兩個離開頁面案例。另有 RED 時即通過、屬既有行為或守護條件者：URL-003 的 `:443`、URL-004 的 400／409 說明顯示與內容保留、AWU-POSTER-015。
    - 全套（型別修正後）：`docker compose exec -T web npm run test` 摘要 `Test Files  72 passed (72)／Tests  1914 passed (1914)`；`npm run lint` 退出碼 0（無輸出問題）；`npx vue-tsc -b` 退出碼 0、無輸出；`npm run build` 退出碼 0（`✓ built in 2.49s`）。
    - 瀏覽器測試 `npm --prefix web run test:browser`（本機）：型別修正後第一次 `1 failed`／`40 passed (13.3s)`，失敗為 `AWU-POSTER-011` 的 `Error: locator.evaluate: AbortError: The user aborted a request.`（等待進場動畫 `finished` 處，narrowScreen.spec.ts:44，該段本次未修改）；之後 `npx playwright test -g AWU-POSTER-011 --repeat-each=15` 為 `15 passed (13.8s)`，全套重跑 `41 passed (11.1s)`。判定為偶發。`browser-tests/fixtures.ts` 改為由本站路徑 `/api/posters/` 回海報、移除外站網址的模擬回應（外站圖片請求會讓測試失敗），`narrowScreen.spec.ts` 未改。
- [x] 2.2 CSP 移除外站圖片（ESH-005、006、014）
  - 測試：先修改 `scripts/verify-edge-headers.sh` 的預期值與 ESH-014 檢查並執行取得 RED，再改 `deploy/nginx/security-headers.conf`。ESH-014 檢查另分別以保留 `https:` 與加入 `cdn.example.com` 的設定確認會失敗。ESH-006 新增 `web/browser-tests/contentSecurityPolicy.spec.ts`（做法見 design 決策 13）：走買家列表與詳情、海報管理（顯示中與已下架縮圖、下架操作）、核銷頁（以替身 `getUserMedia` 確認相機流程觸發），斷言文件回應帶有 CSP、頁面內容與圖片（`naturalWidth` 大於 0）已載入、沒有 `securitypolicyviolation` 事件；另以載入外站圖片的測試證明違規偵測有效。
  - 預期 RED：腳本回報 CSP 值不符且含 `https:`；瀏覽器測試中外站圖片在現行 CSP 下沒有違規事件。
  - 紀錄（RED／GREEN／還原驗證）：
    - RED（腳本先改、`security-headers.conf` 尚未改）：`bash scripts/verify-edge-headers.sh` 退出碼 1，FAIL 與結果行原文如下。
      ```text
      FAIL [ESH-001/005] http://127.0.0.1:5273/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-002/005] http://127.0.0.1:5273/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-004] http://127.0.0.1:5273/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003/005] http://127.0.0.1:5273/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:5273/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:5273/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-014] http://127.0.0.1:5273/ 的 img-src 不應含 https:
      FAIL [ESH-014] http://127.0.0.1:5273/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 不應含 https:
      FAIL [ESH-014] http://127.0.0.1:5273/api/ok 的 img-src 不應含 https:
      結果：PASS 18、FAIL 9
      ```
    - RED（瀏覽器測試，security-headers.conf 尚未修改；目標原因：現行 CSP 允許外站圖片，沒有違規事件且請求真的送出）：`npm --prefix web run test:browser -- contentSecurityPolicy`
      ```text
      
      > web@0.0.0 test:browser
      > playwright test contentSecurityPolicy
      
      
      Running 4 tests using 4 workers
      
        ok 2 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:141:1 › ESH-006 核銷頁在 CSP 下啟用相機 (1.8s)
        ok 1 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:95:1 › ESH-006 買家列表與詳情在 CSP 下顯示海報 (2.1s)
        ok 3 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 (2.5s)
        x  4 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 (6.6s)
      
      
        1) [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ──
      
          Error: expect(received).toContain(expected) // indexOf
      
          Expected value: "img-src https://external-images.example.test/a.png"
          Received array: []
      
          Call Log:
          - Timeout 5000ms exceeded while waiting on the predicate
      
            172 |   await expect
            173 |     .poll(() => page.evaluate(() => window.cspViolations))
          > 174 |     .toContain('img-src https://external-images.example.test/a.png')
                |      ^
            175 | })
            176 |
              at C:\AIArea\ProjectC\web\browser-tests\contentSecurityPolicy.spec.ts:174:6
      
          Error: 沒有模擬的請求
      
          expect(received).toEqual(expected) // deep equality
      
          - Expected  - 1
          + Received  + 3
      
          - Array []
          + Array [
          +   "GET https://external-images.example.test/a.png",
          + ]
      
             at fixtures.ts:148
      
            146 |       })
            147 |       await use(page)
          > 148 |       expect(unexpectedRequests, '沒有模擬的請求').toEqual([])
                |                                             ^
            149 |     },
            150 |     { auto: true },
            151 |   ],
              at Object.base.extend.isolatedPage.auto (C:\AIArea\ProjectC\web\browser-tests\fixtures.ts:148:45)
      
          Error Context: node_modules\.tmp\browser-test-results\contentSecurityPolicy-ESH-006-外站圖片被-CSP-擋下且能偵測到違規-chromium\error-context.md
      
        1 failed
          [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ───
        3 passed (12.0s)
      ```
    - GREEN（瀏覽器測試）：`npm --prefix web run test:browser -- contentSecurityPolicy`
      ```text
      
      > web@0.0.0 test:browser
      > playwright test contentSecurityPolicy
      
      
      Running 4 tests using 4 workers
      
        ok 3 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 (601ms)
        ok 2 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 (1.4s)
        ok 4 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:141:1 › ESH-006 核銷頁在 CSP 下啟用相機 (2.2s)
        ok 1 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:95:1 › ESH-006 買家列表與詳情在 CSP 下顯示海報 (2.4s)
      
        4 passed (7.6s)
      ```
    - GREEN（腳本，退出碼 0）：`bash scripts/verify-edge-headers.sh`
      ```text
      PASS [ESH-014] http://127.0.0.1:8416/ 沒有任何指令允許外站來源
      PASS [ESH-014] http://127.0.0.1:8416/assets/RedemptionScannerPage-DuDr3aDd.js 沒有任何指令允許外站來源
      PASS [ESH-014] http://127.0.0.1:8416/api/ok 沒有任何指令允許外站來源
      結果：PASS 27、FAIL 0
      ```
    - 還原驗證（restore）（退出碼 0）：`bash scripts/verify-test-evidence.sh restore --path deploy/nginx/security-headers.conf -- npm --prefix web run test:browser -- contentSecurityPolicy`
      ```text
      $ git stash push -u -- deploy/nginx/security-headers.conf
      Saved working directory and index state WIP on feature/poster-rehosting: 8c894da 規格：poster-rehosting（海報存一份到本站，買家只從本站讀圖）
      $ git stash list
      stash@{0}: WIP on feature/poster-rehosting: 8c894da 規格：poster-rehosting（海報存一份到本站，買家只從本站讀圖）
      $ npm --prefix web run test:browser -- contentSecurityPolicy
      
      > web@0.0.0 test:browser
      > playwright test contentSecurityPolicy
      
      
      Running 4 tests using 4 workers
      
        ok 4 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:141:1 › ESH-006 核銷頁在 CSP 下啟用相機 (710ms)
        ok 2 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:95:1 › ESH-006 買家列表與詳情在 CSP 下顯示海報 (1.1s)
        ok 1 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 (1.5s)
        x  3 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 (5.5s)
      
      
        1) [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ──
      
          Error: expect(received).toContain(expected) // indexOf
      
          Expected value: "img-src https://external-images.example.test/a.png"
          Received array: []
      
          Call Log:
          - Timeout 5000ms exceeded while waiting on the predicate
      
            172 |   await expect
            173 |     .poll(() => page.evaluate(() => window.cspViolations))
          > 174 |     .toContain('img-src https://external-images.example.test/a.png')
                |      ^
            175 | })
            176 |
              at C:\AIArea\ProjectC\web\browser-tests\contentSecurityPolicy.spec.ts:174:6
      
          Error: 沒有模擬的請求
      
          expect(received).toEqual(expected) // deep equality
      
          - Expected  - 1
          + Received  + 3
      
          - Array []
          + Array [
          +   "GET https://external-images.example.test/a.png",
          + ]
      
             at fixtures.ts:148
      
            146 |       })
            147 |       await use(page)
          > 148 |       expect(unexpectedRequests, '沒有模擬的請求').toEqual([])
                |                                             ^
            149 |     },
            150 |     { auto: true },
            151 |   ],
              at Object.base.extend.isolatedPage.auto (C:\AIArea\ProjectC\web\browser-tests\fixtures.ts:148:45)
      
          Error Context: node_modules\.tmp\browser-test-results\contentSecurityPolicy-ESH-006-外站圖片被-CSP-擋下且能偵測到違規-chromium\error-context.md
      
        1 failed
          [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ───
        3 passed (10.8s)
      結果：測試如預期失敗
      $ git stash pop
      On branch feature/poster-rehosting
      Changes not staged for commit:
        (use "git add <file>..." to update what will be committed)
        (use "git restore <file>..." to discard changes in working directory)
      	modified:   deploy/nginx/security-headers.conf
      	modified:   openspec/changes/poster-rehosting/tasks.md
      	modified:   scripts/verify-edge-headers.sh
      	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventHandler.cs
      	modified:   src/ProjectC.Application/Events/CreateEvent/CreateEventRequestValidator.cs
      	modified:   src/ProjectC.Application/Events/GetEvents/GetEventsHandler.cs
      	modified:   src/ProjectC.Application/Posters/GetPosters/AdminPosterDto.cs
      	modified:   src/ProjectC.Application/Posters/GetPosters/GetPostersHandler.cs
      	modified:   src/ProjectC.Domain/Events/Event.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/ApplicationDbContext.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Configurations/EventConfiguration.cs
      	modified:   src/ProjectC.Infrastructure/Persistence/Migrations/ApplicationDbContextModelSnapshot.cs
      	modified:   src/ProjectC.WebApi/Controllers/AdminEventsController.cs
      	modified:   src/ProjectC.WebApi/Controllers/PostersController.cs
      	modified:   src/ProjectC.WebApi/Extensions/ApplicationHandlerServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/BackgroundServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/EagerOptionsValidationExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/PersistenceServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Extensions/RateLimitingServiceCollectionExtensions.cs
      	modified:   src/ProjectC.WebApi/Program.cs
      	modified:   tests/ProjectC.Application.Tests/Common/CommittedEventCacheInvalidationTests.cs
      	modified:   tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Events/GetEvents/GetEventsHandlerTests.cs
      	modified:   tests/ProjectC.Application.Tests/Posters/GetPostersHandlerTests.cs
      	modified:   tests/ProjectC.Domain.Tests/Events/EventTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Caching/QueryCacheTtlSafetyNetTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/EventPosterTakedownRepositoryTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/PosterTakedownHistoryMigrationTests.cs
      	modified:   tests/ProjectC.Infrastructure.Tests/Events/QueryCacheEventInvalidationOrderingTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Admin/PosterAdminEndpointTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Events/QueryCachingComponentTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Startup/BackgroundServiceRegistrationTests.cs
      	modified:   tests/ProjectC.WebApi.Tests/Startup/ServiceRegistrationSnapshot.baseline.txt
      	modified:   tests/ProjectC.WebApi.Tests/TestSupport/TestHostConfiguration.cs
      	modified:   web/browser-tests/fixtures.ts
      	modified:   web/src/api/posters.test.ts
      	modified:   web/src/api/posters.ts
      	modified:   web/src/pages/admin/EventCreatePage.test.ts
      	modified:   web/src/pages/admin/EventCreatePage.vue
      	modified:   web/src/pages/admin/PosterManagementPage.test.ts
      	modified:   web/src/pages/admin/PosterManagementPage.vue
      	modified:   web/src/types/api.generated.ts
      	modified:   web/src/types/apiResponses.ts
      	modified:   web/src/utils/validators.ts
      	modified:   web/vite.browser.config.ts
      
      Untracked files:
        (use "git add <file>..." to include in what will be committed)
      	src/ProjectC.Application/Common/CreateEventRateLimitingOptions.cs
      	src/ProjectC.Application/Common/Interfaces/IPosterImageDownloader.cs
      	src/ProjectC.Application/Common/PosterImageRateLimitingOptions.cs
      	src/ProjectC.Application/Common/PosterImageStorageOptions.cs
      	src/ProjectC.Application/Posters/BackfillPosterImage/
      	src/ProjectC.Application/Posters/GetPosterImage/
      	src/ProjectC.Application/Posters/PosterPublicUrl.cs
      	src/ProjectC.Domain/Events/IPosterImageRepository.cs
      	src/ProjectC.Domain/Events/PosterImage.cs
      	src/ProjectC.Domain/Events/PosterUrlRule.cs
      	src/ProjectC.Infrastructure/Persistence/Configurations/PosterImageConfiguration.cs
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261228165507_AddPosterImages.Designer.cs
      	src/ProjectC.Infrastructure/Persistence/Migrations/20261228165507_AddPosterImages.cs
      	src/ProjectC.Infrastructure/Persistence/Repositories/PosterImageRepository.cs
      	src/ProjectC.Infrastructure/Posters/
      	src/ProjectC.WebApi/BackgroundServices/PosterImageBackfillService.cs
      	src/ProjectC.WebApi/Common/PosterImageRateLimiting.cs
      	src/ProjectC.WebApi/Controllers/PosterImagesController.cs
      	src/ProjectC.WebApi/Extensions/PosterImageServiceCollectionExtensions.cs
      	tests/ProjectC.Application.Tests/Events/CreateEvent/CreateEventPosterHandlerTests.cs
      	tests/ProjectC.Application.Tests/TestSupport/FakePosterImageDownloader.cs
      	tests/ProjectC.Application.Tests/TestSupport/FakePosterImageRepository.cs
      	tests/ProjectC.Domain.Tests/Events/PosterImageTests.cs
      	tests/ProjectC.Domain.Tests/Events/PosterUrlRuleTests.cs
      	tests/ProjectC.Infrastructure.Tests/Events/PosterImageRepositoryTests.cs
      	tests/ProjectC.Infrastructure.Tests/Posters/
      	tests/ProjectC.WebApi.Tests/Admin/CreateEventPosterEndpointTests.cs
      	tests/ProjectC.WebApi.Tests/Admin/CreateEventPosterLimitTests.cs
      	tests/ProjectC.WebApi.Tests/Posters/
      	tests/ProjectC.WebApi.Tests/Startup/PosterImageOptionsStartupTests.cs
      	tests/ProjectC.WebApi.Tests/TestSupport/FakePosterImageDownloader.cs
      	tests/ProjectC.WebApi.Tests/TestSupport/StubPosterSource.cs
      	web/browser-tests/contentSecurityPolicy.spec.ts
      
      no changes added to commit (use "git add" and/or "git commit -a")
      Dropped refs/stash@{0} (32dc48da28eea4a2355d174c9e1e227938e5320f)
      ```
    - mutation：img-src 保留 https:（瀏覽器測試），--file deploy/nginx/security-headers.conf（退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "data: blob:;" --to "data: blob: https:;" -- npm --prefix web run test:browser -- contentSecurityPolicy`
      ```text
      mutation: data: blob:; -> data: blob: https:;
      $ npm --prefix web run test:browser -- contentSecurityPolicy
      
      > web@0.0.0 test:browser
      > playwright test contentSecurityPolicy
      
      
      Running 4 tests using 4 workers
      
        ok 4 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:141:1 › ESH-006 核銷頁在 CSP 下啟用相機 (754ms)
        ok 1 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:95:1 › ESH-006 買家列表與詳情在 CSP 下顯示海報 (1.2s)
        ok 3 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 (1.4s)
        x  2 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 (5.6s)
      
      
        1) [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ──
      
          Error: expect(received).toContain(expected) // indexOf
      
          Expected value: "img-src https://external-images.example.test/a.png"
          Received array: []
      
          Call Log:
          - Timeout 5000ms exceeded while waiting on the predicate
      
            172 |   await expect
            173 |     .poll(() => page.evaluate(() => window.cspViolations))
          > 174 |     .toContain('img-src https://external-images.example.test/a.png')
                |      ^
            175 | })
            176 |
              at C:\AIArea\ProjectC\web\browser-tests\contentSecurityPolicy.spec.ts:174:6
      
          Error: 沒有模擬的請求
      
          expect(received).toEqual(expected) // deep equality
      
          - Expected  - 1
          + Received  + 3
      
          - Array []
          + Array [
          +   "GET https://external-images.example.test/a.png",
          + ]
      
             at fixtures.ts:148
      
            146 |       })
            147 |       await use(page)
          > 148 |       expect(unexpectedRequests, '沒有模擬的請求').toEqual([])
                |                                             ^
            149 |     },
            150 |     { auto: true },
            151 |   ],
              at Object.base.extend.isolatedPage.auto (C:\AIArea\ProjectC\web\browser-tests\fixtures.ts:148:45)
      
          Error Context: node_modules\.tmp\browser-test-results\contentSecurityPolicy-ESH-006-外站圖片被-CSP-擋下且能偵測到違規-chromium\error-context.md
      
        1 failed
          [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 ───
        3 passed (10.9s)
      結果：測試如預期失敗
      ```
    - mutation：img-src 拿掉 blob:（下架縮圖應被擋），--file deploy/nginx/security-headers.conf（退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "data: blob:;" --to "data:;" -- npm --prefix web run test:browser -- contentSecurityPolicy`
      ```text
      mutation: data: blob:; -> data:;
      $ npm --prefix web run test:browser -- contentSecurityPolicy
      
      > web@0.0.0 test:browser
      > playwright test contentSecurityPolicy
      
      
      Running 4 tests using 4 workers
      
        ok 1 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:161:1 › ESH-006 外站圖片被 CSP 擋下且能偵測到違規 (535ms)
        ok 3 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:141:1 › ESH-006 核銷頁在 CSP 下啟用相機 (622ms)
        ok 4 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:95:1 › ESH-006 買家列表與詳情在 CSP 下顯示海報 (1.0s)
        x  2 [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 (5.5s)
      
      
        1) [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 
      
          Error: expect(locator).toHaveCount(expected) failed
      
          Locator:  locator('img.thumbnail')
          Expected: 2
          Received: 1
          Timeout:  5000ms
      
          Call log:
            - Expect "toHaveCount" locator('img.thumbnail') with timeout 5000ms
            - waiting for locator('img.thumbnail')
              3 × locator resolved to 0 elements
                - unexpected value "0"
              11 × locator resolved to 1 element
                 - unexpected value "1"
      
      
            81 | async function expectImagesLoaded(page: Page, selector: string, count: number): Promise<void> {
            82 |   const images = page.locator(selector)
          > 83 |   await expect(images).toHaveCount(count)
               |                        ^
            84 |   for (const image of await images.all()) {
            85 |     await image.scrollIntoViewIfNeeded()
            86 |     await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
              at expectImagesLoaded (C:\AIArea\ProjectC\web\browser-tests\contentSecurityPolicy.spec.ts:83:24)
              at C:\AIArea\ProjectC\web\browser-tests\contentSecurityPolicy.spec.ts:128:9
      
          Error Context: node_modules\.tmp\browser-test-results\contentSecurityPolicy-ESH-006-海報管理在-CSP-下顯示兩種縮圖並可下架-chromium\error-context.md
      
        1 failed
          [chromium] › browser-tests\contentSecurityPolicy.spec.ts:114:1 › ESH-006 海報管理在 CSP 下顯示兩種縮圖並可下架 ─
        3 passed (10.7s)
      結果：測試如預期失敗
      ```
    - mutation：img-src 改為 data: blob: https:;（腳本不是測試框架，證據腳本回報無法判定、退出碼 2；判定依據是腳本自己的「結果：PASS、FAIL」行），--file deploy/nginx/security-headers.conf：`bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "data: blob:;" --to "data: blob: https:;" -- bash scripts/verify-edge-headers.sh`
      ```text
      mutation: data: blob:; -> data: blob: https:;
      $ bash scripts/verify-edge-headers.sh
      FAIL [ESH-001/005] http://127.0.0.1:12894/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-002/005] http://127.0.0.1:12894/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-004] http://127.0.0.1:12894/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003/005] http://127.0.0.1:12894/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:12894/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:12894/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-014] http://127.0.0.1:12894/ 的 img-src 不應含 https:
      FAIL [ESH-014] http://127.0.0.1:12894/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 不應含 https:
      FAIL [ESH-014] http://127.0.0.1:12894/api/ok 的 img-src 不應含 https:
      結果：PASS 18、FAIL 9
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      ```
    - mutation：img-src 改為 data: blob: cdn.example.com;（腳本不是測試框架，證據腳本回報無法判定、退出碼 2；判定依據是腳本自己的「結果：PASS、FAIL」行），--file deploy/nginx/security-headers.conf：`bash scripts/verify-test-evidence.sh mutate --file deploy/nginx/security-headers.conf --from "data: blob:;" --to "data: blob: cdn.example.com;" -- bash scripts/verify-edge-headers.sh`
      ```text
      mutation: data: blob:; -> data: blob: cdn.example.com;
      $ bash scripts/verify-edge-headers.sh
      FAIL [ESH-001/005] http://127.0.0.1:12921/ 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-002/005] http://127.0.0.1:12921/assets/RedemptionScannerPage-DuDr3aDd.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-004] http://127.0.0.1:12921/assets/does-not-exist.js 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003/005] http://127.0.0.1:12921/api/ok 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:12921/api/client-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-003] http://127.0.0.1:12921/api/server-error 的 Content-Security-Policy 值不符：預期 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']，實際 [default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: cdn.example.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none']
      FAIL [ESH-014] http://127.0.0.1:12921/ 的 img-src 不應含 cdn.example.com
      FAIL [ESH-014] http://127.0.0.1:12921/assets/RedemptionScannerPage-DuDr3aDd.js 的 img-src 不應含 cdn.example.com
      FAIL [ESH-014] http://127.0.0.1:12921/api/ok 的 img-src 不應含 cdn.example.com
      結果：PASS 18、FAIL 9
      結果：沒有測試失敗摘要，視為環境或編譯錯誤
      ```
    - 瀏覽器測試全套（退出碼 0）：`npm --prefix web run test:browser`
      ```text
        45 passed (11.4s)
      ```
    - 還原後 `git stash list` 為空；`docker compose exec -T web npm run lint` 與 `docker compose exec -T web npx vue-tsc -b` 退出碼 0。`web/vite.browser.config.ts` 的 preview 由 `deploy/nginx/security-headers.conf` 讀取 CSP 字串（design.md 決策 13）。
- [x] 2.3 審查後補強：網址拒絕控制字元與無法轉換為網域名稱的主機（PIH-CREATE-005）、正式 DI 接線的位址防護測試（PIH-FETCH-005）、並行限制文件與部署手冊盤點查詢
  - 紀錄：
    - 修改：`PosterUrlRule.cs`（站內路徑與外站網址拒絕 `char.IsControl`；`IdnHost` 丟 `UriFormatException` 時回 false）。測試：`PosterUrlRuleTests`、新增 `PosterPublicUrlTests`、`PosterImageDownloaderTests`、`CreateEventPosterEndpointTests`。
    - RED 在正式程式碼修改前執行。下載器與 API 測試用假的傳輸層，不會讀 `IdnHost`，因此 RED 呈現為「下載成功／回 201」，不是正式環境的 500。`PosterUrlRule.cs` 是尚未追蹤的新檔，`restore` 移開整個檔案只會編譯失敗，還原驗證改用下列 mutation。
    - RED：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests"`
      ```text
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\nb.jpg") [24 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\n/example.com/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\r/example.com/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\t/example.com/a.jpg") [2 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/posters/a\tb.jpg") [7 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\tb.jpg") [2 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\rb.jpg") [2 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://­.com/x") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://‍.com/x.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://​/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed!  - Failed:    10, Passed:    19, Skipped:     0, Total:    29, Duration: 76 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - RED：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~PosterPublicUrlTests"`
      ```text
      Failed ProjectC.Application.Tests.Posters.PosterPublicUrlTests.Resolve_WhenStoredSitePathContainsControlCharacter_ReturnsNull(posterUrl: "/\n/evil.com/a.jpg") [39 ms]
      Error Message:
         Expected PosterPublicUrl.Resolve(@event) to be <null>, but found "/
      /evil.com/a.jpg".
      Failed ProjectC.Application.Tests.Posters.PosterPublicUrlTests.Resolve_WhenStoredSitePathContainsControlCharacter_ReturnsNull(posterUrl: "/\t/evil.com/a.jpg") [5 ms]
      Error Message:
         Expected PosterPublicUrl.Resolve(@event) to be <null>, but found "/	/evil.com/a.jpg".
      Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2, Duration: 58 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - RED：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~DownloadAsync_WhenRedirectTargetBreaksRules"`
      ```text
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://­.com/x") [22 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://​/a.jpg") [4 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://‍.com/x.jpg") [3 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed!  - Failed:     3, Passed:     5, Skipped:     0, Total:     8, Duration: 58 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - RED：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEvent_WithDisallowedPosterUrl"`
      ```text
      Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(posterUrl: "https://‍.com/x.jpg") [2 s]
      Error Message:
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
      Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(posterUrl: "/\t/evil.com/a.jpg") [2 s]
      Error Message:
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
      Failed!  - Failed:     2, Passed:     1, Skipped:     0, Total:     3, Duration: 11 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests"`
      ```text
      Passed!  - Failed:     0, Passed:    29, Skipped:     0, Total:    29, Duration: 52 ms - ProjectC.Domain.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~PosterPublicUrlTests"`
      ```text
      Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 27 ms - ProjectC.Application.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~PosterImageDownloaderTests"`
      ```text
      Passed!  - Failed:     0, Passed:    30, Skipped:     0, Total:    30, Duration: 343 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterEndpointTests"`
      ```text
      Passed!  - Failed:     0, Passed:    11, Skipped:     0, Total:    11, Duration: 33 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - mutation：移除站內路徑的控制字元檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "!HasControlCharacter(url) && url.StartsWith('/')" --to "url.StartsWith('/')" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests"`
      ```text
      mutation: !HasControlCharacter(url) && url.StartsWith('/') -> url.StartsWith('/')
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\n/example.com/a.jpg") [26 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\r/example.com/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/\t/example.com/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "/posters/a\tb.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.IsSitePath(url) to be False, but found True.
      Failed!  - Failed:     4, Passed:    25, Skipped:     0, Total:    29, Duration: 66 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除站內路徑的控制字元檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "!HasControlCharacter(url) && url.StartsWith('/')" --to "url.StartsWith('/')" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter "FullyQualifiedName~PosterPublicUrlTests"`
      ```text
      mutation: !HasControlCharacter(url) && url.StartsWith('/') -> url.StartsWith('/')
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Application.Tests --filter FullyQualifiedName~PosterPublicUrlTests
      Failed ProjectC.Application.Tests.Posters.PosterPublicUrlTests.Resolve_WhenStoredSitePathContainsControlCharacter_ReturnsNull(posterUrl: "/\n/evil.com/a.jpg") [35 ms]
      Error Message:
         Expected PosterPublicUrl.Resolve(@event) to be <null>, but found "/
      /evil.com/a.jpg".
      Failed ProjectC.Application.Tests.Posters.PosterPublicUrlTests.Resolve_WhenStoredSitePathContainsControlCharacter_ReturnsNull(posterUrl: "/\t/evil.com/a.jpg") [3 ms]
      Error Message:
         Expected PosterPublicUrl.Resolve(@event) to be <null>, but found "/	/evil.com/a.jpg".
      Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2, Duration: 54 ms - ProjectC.Application.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除站內路徑的控制字元檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "!HasControlCharacter(url) && url.StartsWith('/')" --to "url.StartsWith('/')" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterEndpointTests"`
      ```text
      mutation: !HasControlCharacter(url) && url.StartsWith('/') -> url.StartsWith('/')
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~CreateEventPosterEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(posterUrl: "/\t/evil.com/a.jpg") [2 s]
      Error Message:
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 31 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除外站網址的控制字元檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "HasControlCharacter(url) || !url.StartsWith" --to "!url.StartsWith" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests"`
      ```text
      mutation: HasControlCharacter(url) || !url.StartsWith -> !url.StartsWith
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\nb.jpg") [24 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\tb.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(url: "https://example.com/a\rb.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out _) to be False, but found True.
      Failed!  - Failed:     3, Passed:    26, Skipped:     0, Total:    29, Duration: 60 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除網域名稱檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "if (!HasDomainName(parsed))" --to "if (parsed is null)" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests"`
      ```text
      mutation: if (!HasDomainName(parsed)) -> if (parsed is null)
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://­.com/x") [24 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://‍.com/x.jpg") [11 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://​/a.jpg") [3 ms]
      Error Message:
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed!  - Failed:     3, Passed:    26, Skipped:     0, Total:    29, Duration: 59 ms - ProjectC.Domain.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除網域名稱檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "if (!HasDomainName(parsed))" --to "if (parsed is null)" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~PosterImageDownloaderTests"`
      ```text
      mutation: if (!HasDomainName(parsed)) -> if (parsed is null)
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PosterImageDownloaderTests
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://­.com/x") [23 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://​/a.jpg") [4 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://‍.com/x.jpg") [3 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed!  - Failed:     3, Passed:    28, Skipped:     0, Total:    31, Duration: 396 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - mutation：移除網域名稱檢查：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Domain/Events/PosterUrlRule.cs --from "if (!HasDomainName(parsed))" --to "if (parsed is null)" -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterEndpointTests"`
      ```text
      mutation: if (!HasDomainName(parsed)) -> if (parsed is null)
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~CreateEventPosterEndpointTests
      Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(posterUrl: "https://‍.com/x.jpg") [2 s]
      Error Message:
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
      Failed!  - Failed:     1, Passed:    10, Skipped:     0, Total:    11, Duration: 29 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - DI 接線測試 `AddPosterImageStorage_WhenTargetIsLoopback_DownloaderDoesNotConnect` 守的是既有正確行為，沒有 RED；以 mutation 證明可失敗。它直接呼叫下載器連本機監聽端（繞過只允許 443 的網址規則），不連外、不放寬正式規則。
    - GREEN：`docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~PosterImageDownloaderTests"`
      ```text
      Passed!  - Failed:     0, Passed:    31, Skipped:     0, Total:    31, Duration: 357 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      ```
    - mutation：正式 handler 換成沒有防護的 SocketsHttpHandler：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.WebApi/Extensions/PosterImageServiceCollectionExtensions.cs --from "PosterDownloadHandlerFactory.Create()," --to "new SocketsHttpHandler()," -- env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~AddPosterImageStorage_WhenTargetIsLoopback"`
      ```text
      mutation: PosterDownloadHandlerFactory.Create(), -> new SocketsHttpHandler(),
      $ env MSYS_NO_PATHCONV=1 docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~AddPosterImageStorage_WhenTargetIsLoopback
      Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.AddPosterImageStorage_WhenTargetIsLoopback_DownloaderDoesNotConnect [82 ms]
      Error Message:
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
      Failed!  - Failed:     1, Passed:     0, Skipped:     0, Total:     1, Duration: 90 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 文件（TDD：N/A）：`docs/api-conventions.md` 並行限制改為兩個圖片端點合計 8 個；部署手冊盤點查詢改以去除空白後比對，並加上更新帶空白值的 SQL。以 `dotnet ef migrations script` 產生的結構在一次性 `postgres:16-alpine` 容器執行文件中的 SQL（塞入四筆：前後為空格／定位字元、前後為 U+3000／U+00A0、無空白的外站網址，以及帶空白的站內路徑）：盤點 `pending` 3、`UPDATE 2`，更新後三筆外站網址皆無前後空白，站內路徑未動；容器已停止並移除。
- [x] 2.4 對抗式審查第 2 輪後補強：補存下載期間網址變更時不存下舊圖（PIH-BACKFILL-007）、部署手冊的 K8s 日誌指令
  - 紀錄：
    - 修改：`BackfillPosterImageHandler.cs`（鎖住活動後比對網址，不同時回 `PosterUrlChanged`）；測試 `Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage`（改成新網址、清空兩例）。
    - RED（正式程式碼修改前；失敗原因是舊網址的圖被存給新網址、清空時只記為 UnexpectedError）：`docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests"`
      ```text
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage(changedPosterUrl: null) [2 s]
        Error Message:
         Expected Property(failure, "FailureCategory")?.ToString()[0] to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "UnexpectedError"
        "PosterUrlChanged"
         ↑ (expected)
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage(changedPosterUrl: "https://example.com/new.png") [3 s]
        Error Message:
         Did not expect a value, but found {14720a9d-56d9-4166-b61f-9382ff391c38}.
      Failed!  - Failed:     2, Passed:     8, Skipped:     0, Total:    10, Duration: 30 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - GREEN：同一命令
      ```text
      Passed!  - Failed:     0, Passed:    10, Skipped:     0, Total:    10, Duration: 31 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
    - 還原驗證（mutation，退出碼 0）：`bash scripts/verify-test-evidence.sh mutate --file src/ProjectC.Application/Posters/BackfillPosterImage/BackfillPosterImageHandler.cs --from 'if (@event.PosterUrl != pending.PosterUrl)' --to 'if (false)' -- docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~PosterImageBackfillTests"`
      ```text
      mutation: if (@event.PosterUrl != pending.PosterUrl) -> if (false)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests --filter FullyQualifiedName~PosterImageBackfillTests
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage(changedPosterUrl: null) [2 s]
        Error Message:
         Expected Property(failure, "FailureCategory")?.ToString()[0] to be a match with the expectation, but it differs at index 0:
         ↓ (actual)
        "UnexpectedError"
        "PosterUrlChanged"
         ↑ (expected)
        Failed ProjectC.WebApi.Tests.Posters.PosterImageBackfillTests.Backfill_WhenPosterUrlChangesDuringDownload_DoesNotStoreOldImage(changedPosterUrl: "https://example.com/new.png") [2 s]
        Error Message:
         Did not expect a value, but found {ca4dba21-5a45-41a9-bf8d-4e69bbf6ac1b}.
      Failed!  - Failed:     2, Passed:     8, Skipped:     0, Total:    10, Duration: 28 s - ProjectC.WebApi.Tests.dll (net10.0)
      結果：測試如預期失敗
      ```
    - 重構：N/A。
    - 文件（TDD：N/A）：`kubectl logs` 用選擇器時預設每個 Pod 只輸出最後 10 行，補存日誌指令加上 `--tail=-1`；失敗分類補上 `PosterUrlChanged`。
    - 完成後六個後端專案全跑（`docker compose exec -T api dotnet test tests/ProjectC.<專案>.Tests` 逐一執行；前端未改動）：
      ```text
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 993 ms - ProjectC.Architecture.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   248, Skipped:     0, Total:   248, Duration: 140 ms - ProjectC.Domain.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   842, Skipped:     0, Total:   842, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   508, Skipped:     0, Total:   508, Duration: 1 m 28 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 9 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:  1113, Skipped:     0, Total:  1113, Duration: 5 m 2 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```
- [x] 2.5 對抗式審查第 3 輪後補強：拒絕轉換後仍含不合法字元的主機名稱（PIH-CREATE-005、PIH-FETCH 轉址規則）、拒絕 ISATAP 位址（PIH-FETCH-001）、部署手冊補 psql 變數設定
  - 紀錄：
    - 修改：`PosterUrlRule.cs`（檢查轉換後的主機名稱是否合法）、`PosterImageDownloader.cs`（`UriFormatException` 視為下載失敗，第二層防護）、`PublicAddressPolicy.cs`（ISATAP）。
    - 命令（RED、GREEN 相同，依序）：`docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter "FullyQualifiedName~PosterUrlRuleTests" --logger "console;verbosity=normal"`；`... tests/ProjectC.Infrastructure.Tests --filter "FullyQualifiedName~PosterImageDownloaderTests|FullyQualifiedName~PublicAddressConnectionTests" ...`；`... tests/ProjectC.WebApi.Tests --filter "FullyQualifiedName~CreateEventPosterEndpointTests" ...`
    - RED（正式程式碼修改前；失敗原因是規則接受含全形空白等字元的主機名稱、下載器沒有處理 `UriFormatException`、ISATAP 被視為公開位址）：
      ```text
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://example .com/a.png") [34 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://⑴.com/a.png") [5 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://example.com　/a.png") [3 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Test Run Failed.
      Total tests: 37
           Passed: 34
           Failed: 3
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://example.com　/a.png") [23 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:470::200:5efe:10.0.0.1") [31 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://example .com/a.png") [3 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:470::5efe:10.0.0.1") [4 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenRedirectTargetBreaksRules_IsUnavailableWithoutRequestingIt(location: "https://⑴.com/a.png") [4 ms]
         Expected download.Failure to be PosterImageDownloadFailure.Unavailable {value: 0}, but found <null>.
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "uri", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_4(), Target = <>c { } }, category: "UriFormatException") [< 1 ms]
         System.UriFormatException : bad host https://images.example.com/secret-path/poster.png?token=secret-query
      Total tests: 135
           Passed: 129
           Failed: 6
      Test Run Failed.
        Failed ProjectC.WebApi.Tests.Admin.CreateEventPosterEndpointTests.CreateEvent_WithDisallowedPosterUrl_ReturnsPosterUrlFieldError(posterUrl: "https://example.com　/a.jpg") [2 s]
         Expected response.StatusCode to be HttpStatusCode.BadRequest {value: 400}, but found HttpStatusCode.Created {value: 201}.
      Test Run Failed.
      Total tests: 12
           Passed: 11
           Failed: 1
      ```
    - GREEN：
      ```text
      Test Run Successful.
      Total tests: 37
           Passed: 37
      Test Run Successful.
      Total tests: 135
           Passed: 135
      Test Run Successful.
      Total tests: 12
           Passed: 12
      ```
    - 還原驗證（mutation，四個改動各自執行）：
      ```text
      $ bash scripts/verify-test-evidence.sh mutate '--file' 'src/ProjectC.Domain/Events/PosterUrlRule.cs' '--from' 'return Uri.CheckHostName(uri.IdnHost) != UriHostNameType.Unknown;' '--to' 'return uri.IdnHost.Length > 0;' -- docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests --filter FullyQualifiedName~PosterUrlRuleTests
      mutation: return Uri.CheckHostName(uri.IdnHost) != UriHostNameType.Unknown; -> return uri.IdnHost.Length > 0;
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://example .com/a.png") [29 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://⑴.com/a.png") [3 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
        Failed ProjectC.Domain.Tests.Events.PosterUrlRuleTests.TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(url: "https://example.com　/a.png") [2 ms]
         Expected PosterUrlRule.TryParseExternal(url, out var uri) to be False, but found True.
      Failed!  - Failed:     3, Passed:    34, Skipped:     0, Total:    37, Duration: 66 ms - ProjectC.Domain.Tests.dll (net10.0)
      exit=0
      $ bash scripts/verify-test-evidence.sh mutate '--file' 'src/ProjectC.Infrastructure/Posters/PosterImageDownloader.cs' '--from' 'catch (UriFormatException)' '--to' 'catch (TimeZoneNotFoundException)' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PosterImageDownloaderTests
      mutation: catch (UriFormatException) -> catch (TimeZoneNotFoundException)
        Failed ProjectC.Infrastructure.Tests.Posters.PosterImageDownloaderTests.DownloadAsync_WhenItFails_LogsCategoryWithoutPosterPathOrQuery(caseName: "uri", respond: Func`1 { Method = System.Threading.Tasks.Task`1[System.Net.Http.HttpResponseMessage] <get_Failures>b__22_4(), Target = <>c { } }, category: "UriFormatException") [< 1 ms]
         System.UriFormatException : bad host https://images.example.com/secret-path/poster.png?token=secret-query
      Failed!  - Failed:     1, Passed:    34, Skipped:     0, Total:    35, Duration: 357 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      exit=0
      $ bash scripts/verify-test-evidence.sh mutate '--file' 'src/ProjectC.Infrastructure/Posters/PublicAddressPolicy.cs' '--from' '&& !IsIsatap(address)' '--to' '' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PublicAddressConnectionTests
      mutation: && !IsIsatap(address) ->
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:470::200:5efe:10.0.0.1") [27 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsReserved_ReturnsFalse(address: "2001:470::5efe:10.0.0.1") [3 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be False, but found True.
      Failed!  - Failed:     2, Passed:    98, Skipped:     0, Total:   100, Duration: 95 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      exit=0
      $ bash scripts/verify-test-evidence.sh mutate '--file' 'src/ProjectC.Infrastructure/Posters/PublicAddressPolicy.cs' '--from' 'bytes[8] is 0x00 or 0x02 && ' '--to' '' -- docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests --filter FullyQualifiedName~PublicAddressConnectionTests
      mutation: bytes[8] is 0x00 or 0x02 &&  ->
        Failed ProjectC.Infrastructure.Tests.Posters.PublicAddressConnectionTests.IsPublic_WhenAddressIsGlobalUnicast_ReturnsTrue(address: "2001:470::100:5efe:a00:1") [25 ms]
         Expected PublicAddressPolicy.IsPublic(IPAddress.Parse(address)) to be True, but found False.
      Failed!  - Failed:     1, Passed:    99, Skipped:     0, Total:   100, Duration: 90 ms - ProjectC.Infrastructure.Tests.dll (net10.0)
      exit=0
      ```
    - 補充驗證（一次性程式，未納入測試）：以真正的 `HttpClient` 對 U+0021～U+2FFFF 的每個字元，各放在主機名稱的四種位置；規則接受的網址逐一送出（連線一律在本機中止）：
      ```text
      accepted=554959 unexpected=0
      ```
    - 重構：N/A。
    - 文件（TDD：N/A）：部署手冊使用 `:'event_id'`、`:'poster_url'` 的步驟補上 `\set`。
    - 完成後六個後端專案全跑（Seeder 與其他專案由不帶路徑的 `dotnet test` 一併執行，因此部分專案有兩次結果；前端未改動）：
      ```text
      $ docker compose exec -T api dotnet test tests/ProjectC.Architecture.Tests/
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 728 ms - ProjectC.Architecture.Tests.dll (net10.0)
      $ docker compose exec -T api dotnet test tests/ProjectC.Domain.Tests/
      Passed!  - Failed:     0, Passed:   256, Skipped:     0, Total:   256, Duration: 150 ms - ProjectC.Domain.Tests.dll (net10.0)
      $ docker compose exec -T api dotnet test tests/ProjectC.Application.Tests/
      Passed!  - Failed:     0, Passed:   842, Skipped:     0, Total:   842, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      $ docker compose exec -T api dotnet test tests/ProjectC.Infrastructure.Tests/
      Passed!  - Failed:     0, Passed:   515, Skipped:     0, Total:   515, Duration: 1 m 26 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      $ docker compose exec -T api dotnet test
      Passed!  - Failed:     0, Passed:   256, Skipped:     0, Total:   256, Duration: 189 ms - ProjectC.Domain.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   842, Skipped:     0, Total:   842, Duration: 2 s - ProjectC.Application.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 1 s - ProjectC.Architecture.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 13 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   515, Skipped:     0, Total:   515, Duration: 1 m 34 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:  1114, Skipped:     0, Total:  1114, Duration: 5 m 4 s - ProjectC.WebApi.Tests.dll (net10.0)
      $ docker compose exec -T api dotnet test tests/ProjectC.WebApi.Tests/
      Passed!  - Failed:     0, Passed:  1114, Skipped:     0, Total:  1114, Duration: 5 m 8 s - ProjectC.WebApi.Tests.dll (net10.0)
      ```

## 3. 收尾

- [x] 3.1 文件：`docs/api-conventions.md`（匿名端點、`poster-image` 與 `create-event` 限流、並行限制、海報下載失敗只有 `detail`）、部署手冊（升版順序、升版前盤點外站海報並以「待補存筆數 × 2 MB」比對可用磁碟空間、對外連線、容量估算與磁碟監看、張數上限的調整、補存確認與失敗處理、清除海報釋放空間的步驟（先匯出原網址，同一交易內清空 `PosterImageId` 與 `PosterUrl` 再刪除圖片，註明只清 `PosterImageId` 會在重啟後重新下載，以及刪除後空間供重用、歸還磁碟需 `VACUUM FULL`；磁碟使用率的監看門檻，須在寫滿前處理；已寫滿時要先擴充磁碟才能執行 `UPDATE`／`DELETE`）、限流由各副本各自計數、直接修改 `PosterUrl` 時須一併清空 `PosterImageId`、代理後共用來源 IP 時的 `poster-image` 額度、回滾）、`docs/todo/2026-12-24-buyer-ux-followup-todo.md`（CSP 決定更新、Safari 項目不再適用、網址提示一項的現況）；執行 `bash scripts/check-doc-paths.sh`。TDD：N/A，純文件。
  - 紀錄：
    - 紀錄：TDD N/A（純文件）。修改 `docs/api-conventions.md`、`docs/todo/2026-11-02-deployment-prerequisites.md`（新增「海報存到本站的升版、回滾與維運」一節）、`docs/todo/2026-12-24-buyer-ux-followup-todo.md`。部署手冊的 SQL 以 `dotnet ef migrations script` 產生的結構在一次性 `postgres:16-alpine` 容器（本機既有映像，不連開發用 db）執行過：清除步驟執行後 `PosterImageId`、`PosterUrl` 皆為 null、`PosterImages` 為 0 筆；活動不存在時 `\gset` 報 `no rows returned for \gset` 而停止。`bash scripts/check-doc-paths.sh` 輸出：`OK: 所有 docs 路徑引用都存在`。
- [x] 3.2 hardener 最終檢查與全套測試：依 `.claude/skills/hardener/SKILL.md` 檢查本次的 Handler、Repository、下載器與背景服務；發現缺口先補 RED 測試。之後後端六個測試專案全跑。真實瀏覽器以經過 nginx 的環境驗證（ESH-006 的補充確認）：買家列表與詳情、海報管理的顯示中／已下架縮圖、建立活動失敗訊息，console 沒有 CSP 違規，圖片請求都是本站網址。
  - 紀錄（hardener 結論、各專案摘要行、瀏覽器驗證結果）：
    - 全套測試摘要行原文（六個後端專案為 2.3 審查後補強完成後重跑的結果，2.4、2.5 完成後的重跑結果見各該項；前端未改動，沿用補強前的結果；前端檢查皆退出碼 0）：`docker compose exec -T api dotnet test tests/ProjectC.<專案>.Tests（逐一執行）；其餘命令見區塊內`
      ```text
      Passed!  - Failed:     0, Passed:    15, Skipped:     0, Total:    15, Duration: 804 ms - ProjectC.Architecture.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   248, Skipped:     0, Total:   248, Duration: 135 ms - ProjectC.Domain.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   842, Skipped:     0, Total:   842, Duration: 1 s - ProjectC.Application.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:   508, Skipped:     0, Total:   508, Duration: 1 m 28 s - ProjectC.Infrastructure.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:    38, Skipped:     0, Total:    38, Duration: 9 s - ProjectC.LoadTest.Seeder.Tests.dll (net10.0)
      Passed!  - Failed:     0, Passed:  1111, Skipped:     0, Total:  1111, Duration: 5 m 57 s - ProjectC.WebApi.Tests.dll (net10.0)
      --- docker compose exec -T web npm run test
       Test Files  72 passed (72)
            Tests  1914 passed (1914)
      --- npm run lint / npx vue-tsc -b：退出碼 0
      --- npm run build
      ✓ built in 2.39s
      --- npm --prefix web run test:browser
        45 passed (13.5s)
      --- dotnet ef migrations has-pending-model-changes
      No changes have been made to the model since the last migration.
      --- bash scripts/verify-edge-headers.sh
      結果：PASS 27、FAIL 0
      ```
    - 2.4 修改 `BackfillPosterImageHandler` 後重新對照 hardener 清單：活動不存在、已存、網址已變更三個分支都在鎖列之後判斷，`CancellationToken` 照常傳遞，日誌不含網址，沒有缺口。
    - hardener 檢查結論：CreateEvent、GetPosterImage、GetAdminPosterImage、BackfillPosterImage 四個 Handler、PosterImageRepository、PosterImageDownloader、PosterImageBackfillService 未發現需補的防禦分支（查無資料回 null／空集合或 NotFound、CancellationToken 有往下傳、下載名額在 finally 釋放、背景服務自行攔截例外、日誌不含海報網址），沒有因此修改程式碼。
    - 真實瀏覽器驗證（2026-12-29，正式版前端 build 經 nginx 與工作樹的 `security-headers.conf`，第二個 API 程序連拋棄式 PostgreSQL／Redis；Playwright Chromium 跑全部頁面，買家列表另以使用者的 Chrome 複核）：
      ```text
      買家列表：img /api/posters/…21 naturalWidth=400 naturalHeight=600；已下架、未存、沒有海報三個活動沒有 img
      買家詳情：已存海報活動 naturalWidth=400；其餘三個活動沒有 img、沒有圖片請求
      /platform/posters：顯示中 /api/posters/…21 naturalWidth=400；已下架 blob: naturalWidth=400；未存顯示「圖片沒有存到本站，買家看不到」
      /admin/events/new 送出 https://localhost/x.png：POST 400，頁面顯示「無法下載海報，請確認網址可公開開啟，或稍後再試。」，停在原頁且表單內容保留
      站外請求 0；console 沒有 CSP 違規（唯一錯誤為上述預期的 400）
      啟動時補存：1 pending, 0 succeeded, 1 failed（https://localhost/c.png 被位址規則擋下）
      ```
    - 沒有驗證從真實外部圖床下載成功（避免對外連線）；下載成功的路徑由 Infrastructure／WebApi 測試涵蓋。
