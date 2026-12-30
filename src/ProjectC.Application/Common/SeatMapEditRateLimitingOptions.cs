using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

// 分區單位是平台管理員而非 Organizer，與建立座位圖分開設定（seat-map-edit-rate-limiting design.md 決策 3）。
// 有安全的預設值，缺漏時套用；設定為 0 或負數時 MUST 被 DataAnnotations 擋下。
public sealed class SeatMapEditRateLimitingOptions
{
    public const string SectionName = "SeatMapEditRateLimiting";

    [Range(1, int.MaxValue)]
    public int PermitLimit { get; set; } = 10;

    [Range(1, int.MaxValue)]
    public int WindowSeconds { get; set; } = 60;
}
