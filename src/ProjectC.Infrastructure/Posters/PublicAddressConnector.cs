using System.Net;
using System.Net.Sockets;

namespace ProjectC.Infrastructure.Posters;

/// <summary>解析一次主機名稱、只對公開位址連線；檢查過的位址就是實際連線的位址，沒有重新解析的空窗。</summary>
public sealed class PublicAddressConnector
{
    private readonly Func<string, CancellationToken, Task<IPAddress[]>> _resolveAsync;
    private readonly Func<IPEndPoint, CancellationToken, ValueTask<Stream>> _connectAsync;

    public PublicAddressConnector(
        Func<string, CancellationToken, Task<IPAddress[]>> resolveAsync,
        Func<IPEndPoint, CancellationToken, ValueTask<Stream>> connectAsync)
    {
        _resolveAsync = resolveAsync;
        _connectAsync = connectAsync;
    }

    public async ValueTask<Stream> ConnectAsync(DnsEndPoint endPoint, CancellationToken cancellationToken)
    {
        var addresses = await _resolveAsync(endPoint.Host, cancellationToken);
        var publicAddresses = addresses.Where(PublicAddressPolicy.IsPublic).ToList();
        if (publicAddresses.Count == 0)
            throw new IOException("The host has no address that is allowed to be connected.");

        for (var index = 0; ; index++)
        {
            try
            {
                return await _connectAsync(new IPEndPoint(publicAddresses[index], endPoint.Port), cancellationToken);
            }
            catch (SocketException) when (index < publicAddresses.Count - 1)
            {
                // 同一主機名稱的其他公開位址可能連得上，換下一個；最後一個的例外照常往外拋。
            }
        }
    }
}
