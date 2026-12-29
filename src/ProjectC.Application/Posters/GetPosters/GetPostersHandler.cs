using FluentValidation;
using Microsoft.EntityFrameworkCore;
using ProjectC.Application.Common;
using ProjectC.Application.Common.Interfaces;
using ProjectC.Application.Common.Paging;
using ProjectC.Application.Common.Validation;
using ProjectC.Domain.Events;

namespace ProjectC.Application.Posters.GetPosters;

public sealed class GetPostersHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IApplicationDbContext _dbContext;
    private readonly IValidator<PageRequest> _validator;

    public GetPostersHandler(
        IEventRepository eventRepository,
        IApplicationDbContext dbContext,
        IValidator<PageRequest> validator)
    {
        _eventRepository = eventRepository;
        _dbContext = dbContext;
        _validator = validator;
    }

    public async Task<Result<PagedResultDto<AdminPosterDto>>> HandleAsync(PageRequest pageRequest, CancellationToken cancellationToken)
    {
        var validation = await _validator.ValidateAsync(pageRequest, cancellationToken);
        if (!validation.IsValid)
        {
            return Result<PagedResultDto<AdminPosterDto>>.Failure(validation.ToValidationError());
        }

        var skip = (pageRequest.Page - 1) * pageRequest.PageSize;
        var eventPage = await _eventRepository.GetPageWithPosterAsync(skip, pageRequest.PageSize, cancellationToken);
        var organizerNames = await GetOrganizerNamesAsync(eventPage.Items, cancellationToken);
        var operatorNames = await GetOperatorNamesAsync(eventPage.Items, cancellationToken);

        var items = eventPage.Items
            .Select(e => new AdminPosterDto(
                e.Id,
                e.Title,
                e.StartAtUtc,
                organizerNames.GetValueOrDefault(e.OrganizerId, string.Empty),
                e.PosterUrl!,
                PosterPublicUrl.Resolve(e),
                e.IsPosterTakenDown,
                e.PosterTakenDownAtUtc,
                e.PosterTakenDownByMemberId is { } operatorId ? operatorNames.GetValueOrDefault(operatorId) : null,
                e.PosterTakedownReason))
            .ToList();

        return Result<PagedResultDto<AdminPosterDto>>.Success(
            new PagedResultDto<AdminPosterDto>(items, pageRequest.Page, pageRequest.PageSize, eventPage.TotalCount));
    }

    private async Task<Dictionary<Guid, string>> GetOrganizerNamesAsync(IReadOnlyList<Event> events, CancellationToken cancellationToken)
    {
        var organizerIds = events.Select(e => e.OrganizerId).Distinct().ToList();
        if (organizerIds.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await _dbContext.Organizers
            .Where(o => organizerIds.Contains(o.Id))
            .ToDictionaryAsync(o => o.Id, o => o.Name, cancellationToken);
    }

    private async Task<Dictionary<Guid, string>> GetOperatorNamesAsync(IReadOnlyList<Event> events, CancellationToken cancellationToken)
    {
        var memberIds = events
            .Where(e => e.PosterTakenDownByMemberId is not null)
            .Select(e => e.PosterTakenDownByMemberId!.Value)
            .Distinct()
            .ToList();
        if (memberIds.Count == 0)
        {
            return new Dictionary<Guid, string>();
        }

        return await _dbContext.Members
            .Where(m => memberIds.Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => m.DisplayName, cancellationToken);
    }
}
