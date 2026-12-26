using FluentValidation;
using ProjectC.Application.Common.Validation;

namespace ProjectC.Application.Venues.CreateVenue;

public sealed class CreateVenueRequestValidator : AbstractValidator<CreateVenueRequest>
{
    public CreateVenueRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200).MustNotContainNullCharacter();
    }
}
