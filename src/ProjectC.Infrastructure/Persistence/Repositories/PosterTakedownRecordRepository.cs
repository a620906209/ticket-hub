using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Persistence.Repositories;

public sealed class PosterTakedownRecordRepository : IPosterTakedownRecordRepository
{
    private readonly ApplicationDbContext _dbContext;

    public PosterTakedownRecordRepository(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public void Add(PosterTakedownRecord record) => _dbContext.PosterTakedownRecords.Add(record);
}
