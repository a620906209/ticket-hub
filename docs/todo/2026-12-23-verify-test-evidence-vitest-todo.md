# 證據腳本不支援前端測試（2026-12-23）

已完成（2026-12-23）：以實際執行確認 Vitest 三種結果與 `dotnet test` 失敗判定。

## 問題

`scripts/verify-test-evidence.sh` 的 `restore` 與 `mutate` 搭配 Vitest 執行時，測試如預期失敗也會顯示「沒有測試失敗摘要，視為環境或編譯錯誤」並回傳 2（無法判定）。前端變更因此只能靠人工閱讀輸出，判斷證據是否成立。

`venue-seat-map-empty-text` 的還原驗證與 mutation 都遇到此情況，紀錄見該 change 的 `tasks.md`。

## 成因

`run_test_command` 只以 `dotnet test` 的 `Failed!` 摘要行判定測試失敗。Vitest 的摘要行格式不同（例如 `Tests  1 failed | 34 passed (35)`），所以比對不到。測試仍通過時以結束碼 0 判定，不受影響。

## 待辦

- [x] 先在既有的 `scripts/tests/verify-test-evidence.test.sh` 補上 Vitest 輸出的失敗測試，再修改腳本。
- [x] 讓腳本也認得 Vitest 的 `Tests` 摘要行中的失敗數；輸出可能帶有顏色控制碼，須一併處理。
- [x] 維持區分環境錯誤：測試檔載入或編譯失敗、沒有任何測試執行時，仍須回傳 2，不可只看 `Test Files` 行的失敗數。
- [x] 更新腳本開頭關於判定方式的說明。
- [x] 以實際執行確認 Vitest 的三種結果：測試失敗回傳 0、測試仍通過回傳 1、測試檔編譯失敗回傳 2；並確認 `dotnet test` 的判定不變。
