using FluentAssertions;
using ProjectC.Domain.Events;

namespace ProjectC.Domain.Tests.Events;

// poster-image-hosting PIH-CREATE-002、003。
public class PosterImageTests
{
    private static readonly DateTime CreatedAtUtc = new(2027, 1, 2, 3, 4, 5, DateTimeKind.Utc);

    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    private static readonly byte[] WebP = [0x52, 0x49, 0x46, 0x46, 0x01, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

    public static TheoryData<string, byte[], string> SupportedContents => new()
    {
        { "jpeg", Jpeg, "image/jpeg" },
        { "png", Png, "image/png" },
        { "webp", WebP, "image/webp" },
    };

    public static TheoryData<string, byte[]> UnsupportedContents => new()
    {
        { "gif", "GIF89a......"u8.ToArray() },
        { "svg", "<svg xmlns='http://www.w3.org/2000/svg'/>"u8.ToArray() },
        { "html", "<!DOCTYPE html><html></html>"u8.ToArray() },
        { "empty", [] },
        { "incomplete jpeg", Jpeg[..2] },
        { "incomplete png", Png[..7] },
        { "incomplete webp", WebP[..11] },
        { "riff but not webp", "RIFF....WAVE"u8.ToArray() },
    };

    [Theory]
    [MemberData(nameof(SupportedContents))]
    public void TryCreate_WhenContentHasSupportedSignature_CreatesImageWithDetectedType(string caseName, byte[] content, string contentType)
    {
        var id = Guid.NewGuid();

        var rejection = PosterImage.TryCreate(id, content, CreatedAtUtc, out var image);

        rejection.Should().BeNull(caseName);
        image!.Id.Should().Be(id);
        image.Content.Should().Equal(content);
        image.ContentType.Should().Be(contentType, caseName);
        image.CreatedAtUtc.Should().Be(CreatedAtUtc);
    }

    [Theory]
    [MemberData(nameof(UnsupportedContents))]
    public void TryCreate_WhenContentIsNotSupportedImage_RejectsAsUnsupportedFormat(string caseName, byte[] content)
    {
        var rejection = PosterImage.TryCreate(Guid.NewGuid(), content, CreatedAtUtc, out var image);

        rejection.Should().Be(PosterImageRejection.UnsupportedFormat, caseName);
        image.Should().BeNull(caseName);
    }

    [Fact]
    public void TryCreate_WhenContentIsExactlyAtSizeLimit_CreatesImage()
    {
        var rejection = PosterImage.TryCreate(Guid.NewGuid(), PngOfSize(2_097_152), CreatedAtUtc, out var image);

        rejection.Should().BeNull();
        image!.Content.Should().HaveCount(2_097_152);
    }

    [Fact]
    public void TryCreate_WhenContentExceedsSizeLimitByOneByte_RejectsAsTooLarge()
    {
        var rejection = PosterImage.TryCreate(Guid.NewGuid(), PngOfSize(2_097_153), CreatedAtUtc, out var image);

        rejection.Should().Be(PosterImageRejection.TooLarge);
        image.Should().BeNull();
    }

    private static byte[] PngOfSize(int size)
    {
        var content = new byte[size];
        Png.CopyTo(content, 0);
        return content;
    }
}
