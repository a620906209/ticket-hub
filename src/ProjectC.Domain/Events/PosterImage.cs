namespace ProjectC.Domain.Events;

public enum PosterImageRejection
{
    UnsupportedFormat,
    TooLarge,
}

public sealed class PosterImage
{
    public const int MaxSizeInBytes = 2 * 1024 * 1024;

    public Guid Id { get; }
    public byte[] Content { get; }
    public string ContentType { get; }
    public DateTime CreatedAtUtc { get; }

    private PosterImage(Guid id, byte[] content, string contentType, DateTime createdAtUtc)
    {
        Id = id;
        Content = content;
        ContentType = contentType;
        CreatedAtUtc = createdAtUtc;
    }

    /// <summary>格式只看內容的檔頭，副檔名與來源宣告的類型都不可信。</summary>
    public static PosterImageRejection? TryCreate(Guid id, byte[] content, DateTime createdAtUtc, out PosterImage? image)
    {
        image = null;
        if (content.Length > MaxSizeInBytes)
            return PosterImageRejection.TooLarge;

        var contentType = DetectContentType(content);
        if (contentType is null)
            return PosterImageRejection.UnsupportedFormat;

        image = new PosterImage(id, content, contentType, createdAtUtc);
        return null;
    }

    private static string? DetectContentType(ReadOnlySpan<byte> content)
    {
        if (content.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]))
            return "image/jpeg";
        if (content.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
            return "image/png";
        if (content.Length >= 12 && content.StartsWith("RIFF"u8) && content[8..].StartsWith("WEBP"u8))
            return "image/webp";
        return null;
    }
}
