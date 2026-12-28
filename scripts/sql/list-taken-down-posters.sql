-- 回滾到不認得海報下架的版本前，列出回滾後會重新顯示的海報。由 scripts/list-taken-down-posters.sh 與資料庫測試共用，
-- 因此只能是標準 SQL，不得含 psql 中介指令。不輸出下架原因（可能含個資）。
-- 名稱與網址由主辦方填寫：C0、C1 控制字元、U+2028／2029 與雙向控制字元換成空白，避免偽造或蓋掉清單列。
-- 最後一列是完成標記與筆數；兩個敘述在同一快照內執行。
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

SELECT e."Id",
       regexp_replace(e."Title", '[\u0001-\u001F\u007F-\u009F\u061C\u200E\u200F\u2028-\u202E\u2066-\u2069]', ' ', 'g') AS "Title",
       to_char(e."PosterTakenDownAtUtc" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "TakenDownAtUtc",
       regexp_replace(e."PosterUrl", '[\u0001-\u001F\u007F-\u009F\u061C\u200E\u200F\u2028-\u202E\u2066-\u2069]', ' ', 'g') AS "PosterUrl"
FROM "Events" AS e
WHERE e."PosterTakenDownAtUtc" IS NOT NULL
  AND e."PosterUrl" IS NOT NULL AND e."PosterUrl" <> ''
ORDER BY e."PosterTakenDownAtUtc", e."Id";

SELECT '#END', count(*)
FROM "Events" AS c
WHERE c."PosterTakenDownAtUtc" IS NOT NULL
  AND c."PosterUrl" IS NOT NULL AND c."PosterUrl" <> '';

COMMIT;
