using FluentAssertions;
using ProjectC.Application.Common;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Domain.Events;
using ProjectC.Domain.Venues;

namespace ProjectC.Application.Tests.Events.CreateEvent;

// poster-rehosting PIH-CREATE、PIH-LIMIT-002。
public class CreateEventPosterHandlerTests
{
    private const string ExternalUrl = "https://example.com/a.png";

    private readonly FakeVenueRepository _venueRepository = new();
    private readonly FakeSeatMapRepository _seatMapRepository = new();
    private readonly FakeEventRepository _eventRepository = new();
    private readonly FakeEventSeatRepository _eventSeatRepository = new();
    private readonly FakeUnitOfWork _unitOfWork = new();
    private readonly FakePosterImageDownloader _downloader = new();
    private readonly FakePosterImageRepository _imageRepository = new();
    private readonly PosterImageStorageOptions _options = new();
    private readonly CreateEventHandler _handler;
    private readonly Guid _organizerId = Guid.NewGuid();
    private readonly Guid _venueId;
    private readonly Guid _seatMapId;

    public CreateEventPosterHandlerTests()
    {
        _handler = new CreateEventHandler(
            _venueRepository, _seatMapRepository, _eventRepository, _eventSeatRepository, _unitOfWork,
            new CreateEventRequestValidator(), new FakeDateTimeProvider(), new FakeQueryCache(),
            _downloader, _imageRepository, _options);

        var venue = new Venue(Guid.NewGuid(), "Test Venue");
        _venueRepository.Data.Add(venue);
        var seatMap = new SeatMap(Guid.NewGuid(), venue.Id);
        seatMap.AddSeat("A", "1");
        _seatMapRepository.Data.Add(seatMap);
        _venueId = venue.Id;
        _seatMapId = seatMap.Id;
    }

    private Task<Result<Guid>> CreateAsync(string? posterUrl, Guid? venueId = null, Guid? seatMapId = null, CancellationToken cancellationToken = default)
        => _handler.HandleAsync(
            Guid.NewGuid(),
            _organizerId,
            new CreateEventRequest("Concert", DateTime.UtcNow.Date.AddDays(30), venueId ?? _venueId, seatMapId ?? _seatMapId, PosterUrl: posterUrl),
            cancellationToken);

    private void AssertNothingCreated()
    {
        _eventRepository.Data.Should().BeEmpty();
        _imageRepository.Added.Should().BeEmpty();
    }

    [Theory]
    [InlineData("http://example.com/a.jpg")]
    [InlineData("//example.com/a.jpg")]
    [InlineData("/\\example.com/a.jpg")]
    [InlineData("https:///a.jpg")]
    [InlineData("https://user@example.com/a.jpg")]
    [InlineData("https://example.com:8443/a.jpg")]
    [InlineData("javascript:alert(1)")]
    public async Task HandleAsync_WithDisallowedPosterUrl_ReturnsPosterUrlFieldErrorWithoutDownloading(string posterUrl)
    {
        var result = await CreateAsync(posterUrl);

        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.FieldErrors.Should().ContainKey("PosterUrl");
        _downloader.Calls.Should().BeEmpty();
        AssertNothingCreated();
    }

    [Fact]
    public async Task HandleAsync_WithPosterUrlOver500Characters_ReturnsPosterUrlFieldError()
    {
        var result = await CreateAsync("https://example.com/" + new string('a', 481));

        result.Error!.FieldErrors.Should().ContainKey("PosterUrl");
        _downloader.Calls.Should().BeEmpty();
        AssertNothingCreated();
    }

    [Fact]
    public async Task HandleAsync_With500CharacterPosterUrlSurroundedBySpaces_Succeeds()
    {
        var url = "https://example.com/" + new string('a', 480);

        var result = await CreateAsync($"  {url}  ");

        result.IsSuccess.Should().BeTrue();
        _eventRepository.Data.Single().PosterUrl.Should().Be(url);
    }

    [Fact]
    public async Task HandleAsync_WithExternalPoster_StoresImageAndTrimmedUrlWithDownloadBeforeTransaction()
    {
        var transactionsAtDownload = -1;
        _downloader.OnDownload = () => transactionsAtDownload = _unitOfWork.BeginTransactionCallCount;
        using var cancellation = new CancellationTokenSource();

        var result = await CreateAsync($"  {ExternalUrl}  ", cancellationToken: cancellation.Token);

        result.IsSuccess.Should().BeTrue();
        var call = _downloader.Calls.Should().ContainSingle().Subject;
        call.Url.Should().Be(new Uri(ExternalUrl));
        call.MaxSizeInBytes.Should().Be(PosterImage.MaxSizeInBytes);
        call.Token.Should().Be(cancellation.Token);
        transactionsAtDownload.Should().Be(0);
        var image = _imageRepository.Added.Should().ContainSingle().Subject;
        image.Content.Should().Equal(FakePosterImageDownloader.Png);
        var created = _eventRepository.Data.Single();
        created.PosterUrl.Should().Be(ExternalUrl);
        created.PosterImageId.Should().Be(image.Id);
    }

    public static TheoryData<string, string> Failures => new()
    {
        { "unavailable", "無法下載海報，請確認網址可公開開啟，或稍後再試。" },
        { "downloadTooLarge", "海報檔案不可超過 2 MB。" },
        { "contentTooLarge", "海報檔案不可超過 2 MB。" },
        { "gif", "海報必須是 JPEG、PNG 或 WebP 圖片。" },
        { "empty", "海報必須是 JPEG、PNG 或 WebP 圖片。" },
    };

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task HandleAsync_WhenPosterCannotBeStored_ReturnsDetailOnlyValidationError(string failure, string message)
    {
        var tooLarge = new byte[PosterImage.MaxSizeInBytes + 1];
        FakePosterImageDownloader.Png.CopyTo(tooLarge, 0);
        _downloader.Result = failure switch
        {
            "unavailable" => new(null, Application.Common.Interfaces.PosterImageDownloadFailure.Unavailable),
            "downloadTooLarge" => new(null, Application.Common.Interfaces.PosterImageDownloadFailure.TooLarge),
            "contentTooLarge" => new(tooLarge, null),
            "gif" => new("GIF89a-content"u8.ToArray(), null),
            _ => new([], null),
        };

        var result = await CreateAsync(ExternalUrl);

        result.Error!.Type.Should().Be(ErrorType.Validation);
        result.Error.Message.Should().Be(message);
        result.Error.FieldErrors.Should().BeNull();
        AssertNothingCreated();
    }

    [Theory]
    [InlineData("/posters/a.jpg", "/posters/a.jpg")]
    [InlineData("   ", null)]
    [InlineData(null, null)]
    public async Task HandleAsync_WithSitePathOrNoPoster_DoesNotDownloadOrCheckCap(string? posterUrl, string? expected)
    {
        _imageRepository.OrganizerImageCount = _options.MaxImagesPerOrganizer;

        var result = await CreateAsync(posterUrl);

        result.IsSuccess.Should().BeTrue();
        _eventRepository.Data.Single().PosterUrl.Should().Be(expected);
        _downloader.Calls.Should().BeEmpty();
        _imageRepository.Added.Should().BeEmpty();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task HandleAsync_WhenVenueOrSeatMapMissing_DoesNotDownload(bool isVenueMissing)
    {
        _imageRepository.OrganizerImageCount = _options.MaxImagesPerOrganizer;

        var result = isVenueMissing
            ? await CreateAsync(ExternalUrl, venueId: Guid.NewGuid())
            : await CreateAsync(ExternalUrl, seatMapId: Guid.NewGuid());

        result.Error!.Type.Should().Be(ErrorType.NotFound);
        _downloader.Calls.Should().BeEmpty();
        AssertNothingCreated();
    }

    [Fact]
    public async Task HandleAsync_WhenOrganizerReachedImageCap_ReturnsConflictBeforeDownloading()
    {
        _options.MaxImagesPerOrganizer = 3;
        _imageRepository.OrganizerImageCount = 3;

        var result = await CreateAsync(ExternalUrl);

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        result.Error.Message.Should().Be("存到本站的海報已達上限，請不填海報建立活動，或聯絡平台管理員。");
        _imageRepository.CountCalls.Should().ContainSingle().Which.OrganizerId.Should().Be(_organizerId);
        _downloader.Calls.Should().BeEmpty();
        AssertNothingCreated();
    }

    [Fact]
    public async Task HandleAsync_WhenOrganizerIsOneBelowImageCap_Downloads()
    {
        _options.MaxImagesPerOrganizer = 3;
        _imageRepository.OrganizerImageCount = 2;

        var result = await CreateAsync(ExternalUrl);

        result.IsSuccess.Should().BeTrue();
        _imageRepository.Added.Should().ContainSingle();
    }

    [Fact]
    public async Task HandleAsync_WhenCanceledDuringDownload_CreatesNothing()
    {
        using var cancellation = new CancellationTokenSource();
        _downloader.OnDownload = cancellation.Cancel;

        var act = () => CreateAsync(ExternalUrl, cancellationToken: cancellation.Token);

        await act.Should().ThrowAsync<OperationCanceledException>();
        _unitOfWork.BeginTransactionCallCount.Should().Be(0);
        AssertNothingCreated();
    }

    [Fact]
    public async Task HandleAsync_WhenSeatMapVersionChanged_DoesNotAddImage()
    {
        _seatMapRepository.VersionForShareOverride = 99;

        var result = await CreateAsync(ExternalUrl);

        result.Error!.Type.Should().Be(ErrorType.Conflict);
        AssertNothingCreated();
    }
}
