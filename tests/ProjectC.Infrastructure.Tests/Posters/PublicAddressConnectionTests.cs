using System.Net;
using System.Net.Sockets;
using FluentAssertions;
using ProjectC.Infrastructure.Posters;

namespace ProjectC.Infrastructure.Tests.Posters;

// poster-image-hosting PIH-FETCH-001、002。
public class PublicAddressConnectionTests
{
    [Theory]
    // PIH-FETCH-001 列出的位址
    [InlineData("127.0.0.1")]
    [InlineData("10.0.0.1")]
    [InlineData("172.16.0.1")]
    [InlineData("192.168.0.1")]
    [InlineData("169.254.169.254")]
    [InlineData("100.64.0.1")]
    [InlineData("0.0.0.0")]
    [InlineData("198.18.0.1")]
    [InlineData("224.0.0.1")]
    [InlineData("255.255.255.255")]
    [InlineData("::1")]
    [InlineData("::")]
    [InlineData("fe80::1")]
    [InlineData("fc00::1")]
    [InlineData("ff02::1")]
    [InlineData("::ffff:10.0.0.1")]
    [InlineData("64:ff9b::a00:1")]
    [InlineData("2002:a00:1::")]
    [InlineData("2001:db8::1")]
    // ISATAP：介面識別碼內嵌 IPv4
    [InlineData("2001:470::5efe:10.0.0.1")]
    [InlineData("2001:470::200:5efe:10.0.0.1")]
    // 各排除區段的首尾
    [InlineData("0.255.255.255")]
    [InlineData("10.0.0.0")]
    [InlineData("10.255.255.255")]
    [InlineData("100.64.0.0")]
    [InlineData("100.127.255.255")]
    [InlineData("127.0.0.0")]
    [InlineData("127.255.255.255")]
    [InlineData("169.254.0.0")]
    [InlineData("169.254.255.255")]
    [InlineData("172.16.0.0")]
    [InlineData("172.31.255.255")]
    [InlineData("192.0.0.0")]
    [InlineData("192.0.0.255")]
    [InlineData("192.0.2.0")]
    [InlineData("192.0.2.255")]
    [InlineData("192.88.99.0")]
    [InlineData("192.88.99.255")]
    [InlineData("192.168.0.0")]
    [InlineData("192.168.255.255")]
    [InlineData("198.18.0.0")]
    [InlineData("198.19.255.255")]
    [InlineData("198.51.100.0")]
    [InlineData("198.51.100.255")]
    [InlineData("203.0.113.0")]
    [InlineData("203.0.113.255")]
    [InlineData("224.0.0.0")]
    [InlineData("239.255.255.255")]
    [InlineData("240.0.0.0")]
    [InlineData("1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("4000::")]
    [InlineData("2001::")]
    [InlineData("2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("2001:db8::")]
    [InlineData("2001:db8:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("2002::")]
    [InlineData("2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("3fff::")]
    [InlineData("3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff")]
    public void IsPublic_WhenAddressIsReserved_ReturnsFalse(string address)
    {
        PublicAddressPolicy.IsPublic(IPAddress.Parse(address)).Should().BeFalse();
    }

    [Theory]
    [InlineData("1.0.0.0")]
    [InlineData("8.8.8.8")]
    [InlineData("2001:470::100:5efe:a00:1")]
    [InlineData("93.184.216.34")]
    [InlineData("9.255.255.255")]
    [InlineData("11.0.0.0")]
    [InlineData("100.63.255.255")]
    [InlineData("100.128.0.0")]
    [InlineData("126.255.255.255")]
    [InlineData("128.0.0.0")]
    [InlineData("169.253.255.255")]
    [InlineData("169.255.0.0")]
    [InlineData("172.15.255.255")]
    [InlineData("172.32.0.0")]
    [InlineData("191.255.255.255")]
    [InlineData("192.0.1.0")]
    [InlineData("192.0.3.0")]
    [InlineData("192.88.98.255")]
    [InlineData("192.88.100.0")]
    [InlineData("192.167.255.255")]
    [InlineData("192.169.0.0")]
    [InlineData("198.17.255.255")]
    [InlineData("198.20.0.0")]
    [InlineData("198.51.99.255")]
    [InlineData("198.51.101.0")]
    [InlineData("203.0.112.255")]
    [InlineData("203.0.114.0")]
    [InlineData("223.255.255.255")]
    [InlineData("::ffff:8.8.8.8")]
    [InlineData("2000::")]
    [InlineData("2001:200::")]
    [InlineData("2001:db7:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("2001:db9::")]
    [InlineData("2003::")]
    [InlineData("2606:4700:4700::1111")]
    [InlineData("3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff")]
    [InlineData("3fff:1000::")]
    public void IsPublic_WhenAddressIsGlobalUnicast_ReturnsTrue(string address)
    {
        PublicAddressPolicy.IsPublic(IPAddress.Parse(address)).Should().BeTrue();
    }

    [Fact]
    public async Task ConnectAsync_WhenNameResolvesToPrivateAndPublic_ResolvesOnceAndConnectsOnlyToPublic()
    {
        var resolvedHosts = new List<string>();
        var attempts = new List<IPEndPoint>();
        var stream = new MemoryStream();
        var connector = CreateConnector(resolvedHosts, ["10.0.0.1", "93.184.216.34"], endPoint =>
        {
            attempts.Add(endPoint);
            return stream;
        });

        var connected = await connector.ConnectAsync(new DnsEndPoint("images.example.com", 443), CancellationToken.None);

        connected.Should().BeSameAs(stream);
        resolvedHosts.Should().Equal("images.example.com");
        attempts.Should().Equal(new IPEndPoint(IPAddress.Parse("93.184.216.34"), 443));
    }

    [Fact]
    public async Task ConnectAsync_WhenNoResolvedAddressIsPublic_ThrowsWithoutConnecting()
    {
        var attempts = new List<IPEndPoint>();
        var connector = CreateConnector([], ["10.0.0.1", "::1"], endPoint =>
        {
            attempts.Add(endPoint);
            return new MemoryStream();
        });

        var act = async () => await connector.ConnectAsync(new DnsEndPoint("internal.example.com", 443), CancellationToken.None);

        await act.Should().ThrowAsync<IOException>();
        attempts.Should().BeEmpty();
    }

    [Fact]
    public async Task ConnectAsync_WhenFirstPublicAddressFails_TriesNextPublicAddress()
    {
        var attempts = new List<string>();
        var stream = new MemoryStream();
        var connector = CreateConnector([], ["93.184.216.34", "8.8.8.8"], endPoint =>
        {
            attempts.Add(endPoint.Address.ToString());
            return attempts.Count == 1 ? throw new SocketException((int)SocketError.ConnectionRefused) : stream;
        });

        var connected = await connector.ConnectAsync(new DnsEndPoint("images.example.com", 443), CancellationToken.None);

        connected.Should().BeSameAs(stream);
        attempts.Should().Equal("93.184.216.34", "8.8.8.8");
    }

    // 以正式的 handler 打本機監聽埠：位址規則必須真的接在連線路徑上。
    [Fact]
    public async Task ProductionHandler_WhenTargetIsLoopback_NeverOpensConnection()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        using var client = new HttpClient(PosterDownloadHandlerFactory.Create());
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));

        var act = async () => await client.GetAsync($"http://127.0.0.1:{port}/poster.png", timeout.Token);

        var exception = await act.Should().ThrowAsync<Exception>();
        listener.Pending().Should().BeFalse("被拒絕的位址不得建立連線");
        exception.Which.Should().BeOfType<HttpRequestException>();
    }

    private static PublicAddressConnector CreateConnector(
        List<string> resolvedHosts, string[] addresses, Func<IPEndPoint, Stream> connect)
        => new(
            (host, _) =>
            {
                resolvedHosts.Add(host);
                return Task.FromResult(addresses.Select(IPAddress.Parse).ToArray());
            },
            (endPoint, _) => ValueTask.FromResult(connect(endPoint)));
}
