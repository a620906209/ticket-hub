using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

public sealed class PosterImageRateLimitingOptions
{
    public const string SectionName = "PosterImageRateLimiting";

    // 一頁活動列表就會讀 20 張圖，額度因此與 public-read 分開且較寬。
    [Range(1, int.MaxValue)]
    public int PermitLimit { get; set; } = 600;

    [Range(1, int.MaxValue)]
    public int WindowSeconds { get; set; } = 60;
}
