namespace ProjectC.WebApi.Common;

public static class PosterImageRateLimiting
{
    public const string PolicyName = "poster-image";

    // 8 個 × 2 MB 讓記憶體與資料庫連線池都留有餘裕（poster-rehosting design.md 決策 10）。
    public const int ConcurrentRequestLimit = 8;

    public const int QueuedRequestLimit = 200;
}

/// <summary>標記需受圖片並行上限控制的端點。</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class PosterImageConcurrencyAttribute : Attribute;
