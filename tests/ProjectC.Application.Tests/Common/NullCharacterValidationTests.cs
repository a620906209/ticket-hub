using FluentAssertions;
using FluentValidation.Results;
using ProjectC.Application.Authentication.Login;
using ProjectC.Application.Events.CreateEvent;
using ProjectC.Application.Members.Register;
using ProjectC.Application.Members.UpdateMyProfile;
using ProjectC.Application.Organizers.ApplyForOrganizer;
using ProjectC.Application.Tests.TestSupport;
using ProjectC.Application.Tickets.CreateTicketType;
using ProjectC.Application.Venues.CreateSeatMap;
using ProjectC.Application.Venues.CreateVenue;

namespace ProjectC.Application.Tests.Common;

// PostgreSQL 的 text 無法存放空字元，未在 Validator 擋下時呼叫端的輸入錯誤會變成 500
// （backend-text-and-cache-robustness AER-NUL-001～003、006）。
public class NullCharacterValidationTests
{
    public static TheoryData<string, string> FieldsAndPositions()
    {
        var data = new TheoryData<string, string>();
        string[] fields =
        [
            "Register.Email", "Register.DisplayName", "Login.Email", "UpdateMyProfile.DisplayName",
            "ApplyForOrganizer.Name", "CreateVenue.Name", "CreateSeatMap.ZoneCode", "CreateSeatMap.SeatNumber",
            "CreateSeatMap.RowLabel", "CreateEvent.Title", "CreateEvent.Description", "CreateEvent.PosterUrl",
            "CreateTicketType.ZoneCode",
        ];
        foreach (var field in fields)
        {
            data.Add(field, "start");
            data.Add(field, "middle");
            data.Add(field, "end");
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(FieldsAndPositions))]
    public void Validate_WhenTextFieldContainsNullCharacter_ReturnsErrorOnlyForThatField(string field, string position)
    {
        var (result, expectedPropertyName) = ValidateWithNullCharacter(field, position);

        result.Errors.Select(error => error.PropertyName).Distinct().Should().Equal(expectedPropertyName);
    }

    [Fact]
    public void Validate_WhenDescriptionContainsNewLineAndTab_IsValid()
    {
        var result = new CreateEventRequestValidator().Validate(ValidEvent() with { Description = "第一行\r\n\t第二行" });

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public void Validate_WhenOptionalTextFieldsAreNull_IsValid()
    {
        var eventResult = new CreateEventRequestValidator().Validate(ValidEvent() with { Description = null, PosterUrl = null });
        var seatMapResult = new CreateSeatMapRequestValidator().Validate(new CreateSeatMapRequest([new SeatRequest("A", "1", null)]));

        eventResult.IsValid.Should().BeTrue();
        seatMapResult.IsValid.Should().BeTrue();
    }

    // AER-NUL-003：驗證碼是一次性的，欄位驗證失敗不得消耗掉。
    [Fact]
    public async Task Login_WhenEmailContainsNullCharacter_DoesNotCallCaptchaService()
    {
        var captchaService = new FakeCaptchaService();
        var handler = new LoginHandler(
            new FakeApplicationDbContext(), new FakePasswordHasher(), new FakeTokenService(), new FakeDateTimeProvider(),
            new ProjectC.Application.Common.AuthOptions(), new LoginRequestValidator(), captchaService);

        var result = await handler.HandleAsync(
            new LoginRequest("user\0@example.com", "Password123", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer),
            CancellationToken.None);

        captchaService.VerifyCallCount.Should().Be(0);
        result.IsSuccess.Should().BeFalse();
    }

    private static CreateEventRequest ValidEvent()
        => new("Concert", DateTime.UtcNow.AddDays(30), Guid.NewGuid(), Guid.NewGuid());

    private static (ValidationResult Result, string PropertyName) ValidateWithNullCharacter(string field, string position)
    {
        string Inject(string value) => position switch
        {
            "start" => "\0" + value,
            "middle" => value.Insert(value.Length / 2, "\0"),
            _ => value + "\0",
        };

        var register = new RegisterMemberRequest(
            "user@example.com", "Password123", "Alice", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer);
        SeatRequest validSeat = new("A", "1");

        (ValidationResult, string) Seat(SeatRequest seat, string propertyName)
            => (new CreateSeatMapRequestValidator().Validate(new CreateSeatMapRequest([validSeat, seat])), $"Seats[1].{propertyName}");

        return field switch
        {
            "Register.Email" => (new RegisterMemberRequestValidator().Validate(register with { Email = Inject("user@example.com") }), "Email"),
            "Register.DisplayName" => (new RegisterMemberRequestValidator().Validate(register with { DisplayName = Inject("Alice") }), "DisplayName"),
            "Login.Email" => (new LoginRequestValidator().Validate(new LoginRequest(
                Inject("user@example.com"), "Password123", FakeCaptchaService.ValidToken, FakeCaptchaService.ValidAnswer)), "Email"),
            "UpdateMyProfile.DisplayName" => (new UpdateMyProfileRequestValidator().Validate(new UpdateMyProfileRequest(Inject("Alice"))), "DisplayName"),
            "ApplyForOrganizer.Name" => (new ApplyForOrganizerRequestValidator().Validate(new ApplyForOrganizerRequest(Inject("主辦方"))), "Name"),
            "CreateVenue.Name" => (new CreateVenueRequestValidator().Validate(new CreateVenueRequest(Inject("Arena"))), "Name"),
            "CreateSeatMap.ZoneCode" => Seat(new SeatRequest(Inject("AB"), "2"), "ZoneCode"),
            "CreateSeatMap.SeatNumber" => Seat(new SeatRequest("A", Inject("12")), "SeatNumber"),
            "CreateSeatMap.RowLabel" => Seat(new SeatRequest("A", "2", Inject("R1")), "RowLabel"),
            "CreateEvent.Title" => (new CreateEventRequestValidator().Validate(ValidEvent() with { Title = Inject("Concert") }), "Title"),
            "CreateEvent.Description" => (new CreateEventRequestValidator().Validate(ValidEvent() with { Description = Inject("說明文字") }), "Description"),
            "CreateEvent.PosterUrl" => (new CreateEventRequestValidator().Validate(
                ValidEvent() with { PosterUrl = Inject("https://example.com/a.png") }), "PosterUrl"),
            "CreateTicketType.ZoneCode" => (new CreateTicketTypeRequestValidator().Validate(
                new CreateTicketTypeRequest(Inject("AB"), 500m, false, 10)), "ZoneCode"),
            _ => throw new ArgumentOutOfRangeException(nameof(field), field, null),
        };
    }
}
