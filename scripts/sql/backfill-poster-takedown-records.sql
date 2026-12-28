-- 補登「目前下架中，但沒有相同下架時間之下架紀錄」的海報（舊版運作期間的下架不寫紀錄）。
-- 以時間比對，才能處理舊版期間先恢復再下架的情況；可重複執行。不修改 Events。
INSERT INTO "PosterTakedownRecords" ("Id", "EventId", "Action", "Reason", "OperatorMemberId", "OccurredAtUtc")
SELECT gen_random_uuid(), e."Id", 'TakenDown', e."PosterTakedownReason", e."PosterTakenDownByMemberId", e."PosterTakenDownAtUtc"
FROM "Events" AS e
WHERE e."PosterTakenDownAtUtc" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "PosterTakedownRecords" AS r
      WHERE r."EventId" = e."Id" AND r."Action" = 'TakenDown' AND r."OccurredAtUtc" = e."PosterTakenDownAtUtc");
