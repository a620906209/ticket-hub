using System.Net;
using System.Net.Sockets;

namespace ProjectC.Infrastructure.Posters;

/// <summary>下載海報時可連線的位址：只有公開的網際網路單播位址（防 SSRF）。</summary>
public static class PublicAddressPolicy
{
    private static readonly IPNetwork[] BlockedIPv4Networks = Parse(
        "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
        "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16", "198.18.0.0/15",
        "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4");

    // IPv6 採允許清單：2000::/3 以外（含 ::1、fc00::/7、fe80::/10、64:ff9b::/96 等）一律拒絕。
    private static readonly IPNetwork GlobalUnicastIPv6 = IPNetwork.Parse("2000::/3");

    private static readonly IPNetwork[] BlockedIPv6Networks = Parse(
        "2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20");

    public static bool IsPublic(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();

        if (address.AddressFamily == AddressFamily.InterNetwork)
            return !BlockedIPv4Networks.Any(network => network.Contains(address));

        return GlobalUnicastIPv6.Contains(address)
            && !BlockedIPv6Networks.Any(network => network.Contains(address))
            && !IsIsatap(address);
    }

    // ISATAP 位址（RFC 5214）的介面識別碼為 0000:5efe 或 0200:5efe 加上內嵌的 IPv4，可出現在任何前綴下。
    private static bool IsIsatap(IPAddress address)
    {
        var bytes = address.GetAddressBytes();
        return bytes[8] is 0x00 or 0x02 && bytes[9] == 0x00 && bytes[10] == 0x5E && bytes[11] == 0xFE;
    }

    private static IPNetwork[] Parse(params string[] networks) => networks.Select(IPNetwork.Parse).ToArray();
}
