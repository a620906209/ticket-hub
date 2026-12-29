using System.Net;
using System.Net.Sockets;

namespace ProjectC.Infrastructure.Posters;

public static class PosterDownloadHandlerFactory
{
    public static SocketsHttpHandler Create()
        => Create(new PublicAddressConnector(Dns.GetHostAddressesAsync, ConnectSocketAsync));

    public static SocketsHttpHandler Create(PublicAddressConnector connector)
    {
        return new SocketsHttpHandler
        {
            // 不跟隨轉址（由下載器逐段檢查）、不經代理（否則目的位址檢查失效）、
            // 不帶 cookie 與追蹤標頭、不解壓縮、丟棄回應時不讀掉剩餘內容。
            AllowAutoRedirect = false,
            UseProxy = false,
            UseCookies = false,
            ActivityHeadersPropagator = null,
            AutomaticDecompression = DecompressionMethods.None,
            MaxResponseDrainSize = 0,
            ConnectCallback = (context, cancellationToken) => connector.ConnectAsync(context.DnsEndPoint, cancellationToken),
        };
    }

    private static async ValueTask<Stream> ConnectSocketAsync(IPEndPoint endPoint, CancellationToken cancellationToken)
    {
        var socket = new Socket(endPoint.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(endPoint, cancellationToken);
            return new NetworkStream(socket, ownsSocket: true);
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }
}
