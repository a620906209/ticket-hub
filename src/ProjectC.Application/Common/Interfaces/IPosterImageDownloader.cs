namespace ProjectC.Application.Common.Interfaces;

public enum PosterImageDownloadFailure
{
    Unavailable,
    TooLarge,
}

public sealed record PosterImageDownload(byte[]? Content, PosterImageDownloadFailure? Failure);

/// <summary>把網址變成位元組；目的地限制、轉址與逾時由實作負責。</summary>
public interface IPosterImageDownloader
{
    Task<PosterImageDownload> DownloadAsync(Uri url, int maxSizeInBytes, CancellationToken cancellationToken);
}
