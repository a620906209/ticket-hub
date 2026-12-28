namespace ProjectC.Domain.Events;

/// <summary>海報下架歷史紀錄。只新增：紀錄與活動狀態的變更在同一交易提交。</summary>
public interface IPosterTakedownRecordRepository
{
    void Add(PosterTakedownRecord record);
}
