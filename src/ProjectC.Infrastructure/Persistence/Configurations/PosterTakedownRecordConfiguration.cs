using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class PosterTakedownRecordConfiguration : IEntityTypeConfiguration<PosterTakedownRecord>
{
    public void Configure(EntityTypeBuilder<PosterTakedownRecord> builder)
    {
        builder.ToTable("PosterTakedownRecords", table => table.HasCheckConstraint(
            "CK_PosterTakedownRecords_Reason",
            "(\"Action\" = 'TakenDown' AND \"Reason\" IS NOT NULL) OR (\"Action\" = 'Restored' AND \"Reason\" IS NULL)"));

        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).ValueGeneratedNever();

        // 屬性只有 getter，EF 不會自動對應，需逐一宣告才能以建構子繫結。
        builder.Property(r => r.EventId);
        // 以字串儲存，直接查資料庫時可讀；check constraint 與補登 SQL 也以字面值比對。
        builder.Property(r => r.Action).IsRequired().HasConversion<string>().HasMaxLength(20);
        builder.Property(r => r.Reason).HasMaxLength(500);
        builder.Property(r => r.OperatorMemberId);
        builder.Property(r => r.OccurredAtUtc);

        builder.HasOne<Event>()
            .WithMany()
            .HasForeignKey(r => r.EventId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(r => r.OperatorMemberId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
