namespace ProjectC.Domain.Events;

/// <summary>海報網址規則。建立活動的驗證、下載的轉址、公開網址與補存共用同一份判斷。</summary>
public static class PosterUrlRule
{
    private const string HttpsPrefix = "https://";

    // 第二個字元是 \ 時瀏覽器會當成 //，等同指向外站。
    public static bool IsSitePath(string url) =>
        !HasControlCharacter(url) && url.StartsWith('/') && (url.Length == 1 || url[1] is not ('/' or '\\'));

    public static bool TryParseExternal(string url, out Uri? uri)
    {
        uri = null;
        if (HasControlCharacter(url) || !url.StartsWith(HttpsPrefix, StringComparison.OrdinalIgnoreCase))
            return false;

        // Uri 會把 https:///a.jpg 的路徑當成主機名稱、也會吃掉空的帳號部分，因此另外檢查原字串的 authority。
        var rest = url.AsSpan(HttpsPrefix.Length);
        var authorityLength = rest.IndexOfAny("/\\?#");
        var authority = authorityLength < 0 ? rest : rest[..authorityLength];
        if (authority.IsEmpty || authority.Contains('@'))
            return false;

        if (!Uri.TryCreate(url, UriKind.Absolute, out var parsed) || parsed.Host.Length == 0 || parsed.Port != 443)
            return false;

        if (!HasDomainName(parsed))
            return false;

        uri = parsed;
        return true;
    }

    public static bool IsAllowed(string url) => IsSitePath(url) || TryParseExternal(url, out _);

    // 瀏覽器解析網址時會移除定位與換行字元，「/<TAB>/example.com」會變成 //example.com 而指向外站。
    private static bool HasControlCharacter(string url) => url.Any(char.IsControl);

    // 含零寬字元、全形空白等的主機名稱能通過 Uri.TryCreate，但轉換失敗，或轉換後含空白等不合法字元，
    // HttpClient 送出請求時才丟 UriFormatException，會讓建立活動回 500；因此檢查轉換後的結果。
    private static bool HasDomainName(Uri uri)
    {
        try
        {
            return Uri.CheckHostName(uri.IdnHost) != UriHostNameType.Unknown;
        }
        catch (UriFormatException)
        {
            return false;
        }
    }
}
