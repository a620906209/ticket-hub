namespace ProjectC.Domain.Events;

/// <summary>一次海報下架或恢復的稽核紀錄。只新增，不修改也不刪除。</summary>
public sealed class PosterTakedownRecord
{
    public Guid Id { get; }
    public Guid EventId { get; }
    public PosterTakedownAction Action { get; }

    /// <summary>下架原因；恢復時為 null。可能含個資，不得寫入日誌或由 API 回傳。</summary>
    public string? Reason { get; }

    public Guid OperatorMemberId { get; }
    public DateTime OccurredAtUtc { get; }

    public PosterTakedownRecord(
        Guid id,
        Guid eventId,
        PosterTakedownAction action,
        string? reason,
        Guid operatorMemberId,
        DateTime occurredAtUtc)
    {
        Id = id;
        EventId = eventId;
        Action = action;
        Reason = reason;
        OperatorMemberId = operatorMemberId;
        OccurredAtUtc = occurredAtUtc;
    }
}
