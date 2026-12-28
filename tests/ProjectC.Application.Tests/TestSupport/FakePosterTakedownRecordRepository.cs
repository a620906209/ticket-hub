using ProjectC.Domain.Events;

namespace ProjectC.Application.Tests.TestSupport;

public sealed class FakePosterTakedownRecordRepository : IPosterTakedownRecordRepository
{
    public List<PosterTakedownRecord> AddedRecords { get; } = [];

    public Action? OnAdded { get; set; }

    public void Add(PosterTakedownRecord record)
    {
        AddedRecords.Add(record);
        OnAdded?.Invoke();
    }
}
