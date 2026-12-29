using System.ComponentModel.DataAnnotations;

namespace ProjectC.Application.Common;

// 海報圖片存在資料庫，每個主辦方設張數上限，避免單一主辦方把磁碟寫滿（poster-rehosting design.md 決策 14）。
public sealed class PosterImageStorageOptions
{
    public const string SectionName = "PosterImageStorage";

    [Range(1, int.MaxValue)]
    public int MaxImagesPerOrganizer { get; set; } = 100;
}
