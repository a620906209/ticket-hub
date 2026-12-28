using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class SeatConfiguration : IEntityTypeConfiguration<Seat>
{
    public void Configure(EntityTypeBuilder<Seat> builder)
    {
        builder.ToTable("Seats");

        builder.HasKey(s => s.Id);
        // Id 由 Domain 產生。預設的 ValueGeneratedOnAdd 會讓 EF 把加進已追蹤座位圖的新座位當成既有資料送出更新。
        builder.Property(s => s.Id).ValueGeneratedNever();

        builder.Property(s => s.ZoneCode).IsRequired().HasMaxLength(50);
        builder.Property(s => s.SeatNumber).IsRequired().HasMaxLength(50);

        builder.Property(s => s.RowLabel).HasMaxLength(10);

        // 反映 SeatMap.AddSeat 既有的唯一性驗證：同一座位圖內，分區代碼＋座位編號組合唯一。
        builder.HasIndex(s => new { s.SeatMapId, s.ZoneCode, s.SeatNumber }).IsUnique();
    }
}
