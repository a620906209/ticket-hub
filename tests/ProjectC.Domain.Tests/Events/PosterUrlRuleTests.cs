using FluentAssertions;
using ProjectC.Domain.Events;

namespace ProjectC.Domain.Tests.Events;

// poster-image-hosting PIH-CREATE-005、006 的網址規則。
public class PosterUrlRuleTests
{
    [Theory]
    [InlineData("http://example.com/a.jpg")]
    [InlineData("//example.com/a.jpg")]
    [InlineData("/\\example.com/a.jpg")]
    [InlineData("https:///a.jpg")]
    [InlineData("https://\\example.com/a.jpg")]
    [InlineData("https://user@example.com/a.jpg")]
    [InlineData("https://@example.com/a.jpg")]
    [InlineData("https://example.com:8443/a.jpg")]
    [InlineData("https:example.com/a.jpg")]
    [InlineData("https://")]
    [InlineData("javascript:alert(1)")]
    [InlineData("posters/a.jpg")]
    public void IsAllowed_WhenUrlBreaksRules_ReturnsFalse(string url)
    {
        PosterUrlRule.IsAllowed(url).Should().BeFalse();
    }

    [Theory]
    [InlineData("https://\u200D.com/x.jpg")]
    [InlineData("https://\u200B/a.jpg")]
    [InlineData("https://\u00AD.com/x")]
    [InlineData("https://example.com\u3000/a.png")]
    [InlineData("https://example\u00A0.com/a.png")]
    [InlineData("https://\u2474.com/a.png")]
    public void TryParseExternal_WhenHostCannotBeConvertedToDomainName_ReturnsFalse(string url)
    {
        PosterUrlRule.TryParseExternal(url, out var uri).Should().BeFalse();
        uri.Should().BeNull();
        PosterUrlRule.IsAllowed(url).Should().BeFalse();
    }

    // 主機名稱檢查不可誤擋實際能連線的寫法。
    [Theory]
    [InlineData("https://a_b.example.com/a.png")]
    [InlineData("https://例え.jp/a.png")]
    [InlineData("https://1.1.1.1/a.png")]
    [InlineData("https://[2606:4700::1111]/a.png")]
    [InlineData("https://example.com./a.png")]
    public void TryParseExternal_WhenHostIsUsable_ReturnsTrue(string url)
    {
        PosterUrlRule.TryParseExternal(url, out _).Should().BeTrue();
    }

    // 瀏覽器解析網址時會先移除定位與換行字元，「/<TAB>/example.com」會變成外站網址。
    [Theory]
    [InlineData("/\t/example.com/a.jpg")]
    [InlineData("/\n/example.com/a.jpg")]
    [InlineData("/\r/example.com/a.jpg")]
    [InlineData("/posters/a\tb.jpg")]
    [InlineData("https://example.com/a\tb.jpg")]
    [InlineData("https://example.com/a\nb.jpg")]
    [InlineData("https://example.com/a\rb.jpg")]
    [InlineData("https://exam\tple.com/a.jpg")]
    public void IsAllowed_WhenUrlContainsControlCharacter_ReturnsFalse(string url)
    {
        PosterUrlRule.IsSitePath(url).Should().BeFalse();
        PosterUrlRule.TryParseExternal(url, out _).Should().BeFalse();
        PosterUrlRule.IsAllowed(url).Should().BeFalse();
    }

    [Theory]
    [InlineData("https://example.com/a.jpg")]
    [InlineData("https://example.com:443/a.jpg")]
    [InlineData("HTTPS://example.com/a.jpg")]
    [InlineData("https://example.com/a.jpg?token=x@y")]
    public void TryParseExternal_WhenUrlIsConformingHttps_ReturnsParsedUri(string url)
    {
        PosterUrlRule.TryParseExternal(url, out var uri).Should().BeTrue();

        uri!.Host.Should().Be("example.com");
        uri.Port.Should().Be(443);
        PosterUrlRule.IsSitePath(url).Should().BeFalse();
        PosterUrlRule.IsAllowed(url).Should().BeTrue();
    }

    [Theory]
    [InlineData("/posters/a.jpg")]
    [InlineData("/")]
    public void IsSitePath_WhenPathStartsWithSingleSlash_ReturnsTrueAndIsNotExternal(string url)
    {
        PosterUrlRule.IsSitePath(url).Should().BeTrue();
        PosterUrlRule.TryParseExternal(url, out var uri).Should().BeFalse();
        uri.Should().BeNull();
        PosterUrlRule.IsAllowed(url).Should().BeTrue();
    }
}
