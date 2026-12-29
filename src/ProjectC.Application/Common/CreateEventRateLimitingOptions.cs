using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

// 建立活動會觸發對外下載並寫入圖片，以主辦方限制頻率（poster-rehosting design.md 決策 14）。
public sealed class CreateEventRateLimitingOptions
{
    public const string SectionName = "CreateEventRateLimiting";

    [Range(1, int.MaxValue)]
    public int PermitLimit { get; set; } = 10;

    [Range(1, int.MaxValue)]
    public int WindowSeconds { get; set; } = 60;
}
