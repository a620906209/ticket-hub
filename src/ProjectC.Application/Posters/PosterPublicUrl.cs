using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters;

/// <summary>買家可直接顯示的本站海報網址。<c>/api/posters/{id}</c> 是路由知識，因此不放在 Domain。</summary>
public static class PosterPublicUrl
{
    /// <summary>不套用下架狀態，是否隱藏由呼叫端決定。外站網址尚未存到本站、或舊值不符規則時回傳 null。</summary>
    public static string? Resolve(Event @event)
    {
        if (@event.PosterImageId is { } imageId)
        {
            return $"/api/posters/{imageId}";
        }

        return @event.PosterUrl is { } posterUrl && PosterUrlRule.IsSitePath(posterUrl) ? posterUrl : null;
    }
}
