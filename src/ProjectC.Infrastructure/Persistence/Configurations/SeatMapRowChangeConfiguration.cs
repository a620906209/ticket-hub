using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Members;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class SeatMapRowChangeConfiguration : IEntityTypeConfiguration<SeatMapRowChange>
{
    public void Configure(EntityTypeBuilder<SeatMapRowChange> builder)
    {
        builder.ToTable("SeatMapRowChanges");

        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).ValueGeneratedNever();

        // 屬性只有 getter，EF 不會自動對應，需逐一宣告才能以建構子繫結。
        builder.Property(c => c.SeatMapId);
        builder.Property(c => c.SeatMapVersion);
        builder.Property(c => c.ZoneCode).IsRequired().HasMaxLength(50);
        builder.Property(c => c.PreviousRowLabel).HasMaxLength(10);
        builder.Property(c => c.NewRowLabel).IsRequired().HasMaxLength(10);
        builder.Property(c => c.SeatNumbers).IsRequired();
        builder.Property(c => c.ChangedByMemberId);
        builder.Property(c => c.ChangedAtUtc);

        builder.HasOne<SeatMap>()
            .WithMany()
            .HasForeignKey(c => c.SeatMapId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(c => c.ChangedByMemberId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
