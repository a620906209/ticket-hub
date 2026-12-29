using FluentAssertions;
using ProjectC.Application.Posters;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Tests.Posters;

public class PosterPublicUrlTests
{
    // 規則收緊前寫入資料庫的值仍可能含控制字元，不可交給買家端。
    [Theory]
    [InlineData("/\t/evil.com/a.jpg")]
    [InlineData("/\n/evil.com/a.jpg")]
    public void Resolve_WhenStoredSitePathContainsControlCharacter_ReturnsNull(string posterUrl)
    {
        var @event = new Event(Guid.NewGuid(), "Concert", DateTime.UtcNow.AddDays(1), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), posterUrl: posterUrl);

        PosterPublicUrl.Resolve(@event).Should().BeNull();
    }
}
