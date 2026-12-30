using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class OrganizerConfiguration : IEntityTypeConfiguration<Organizer>
{
    public void Configure(EntityTypeBuilder<Organizer> builder)
    {
        builder.ToTable("Organizers");

        builder.HasKey(o => o.Id);

        builder.Property(o => o.Name).IsRequired().HasMaxLength(100);
        builder.Property(o => o.Status).IsRequired();
        builder.Property(o => o.CreatedByMemberId).IsRequired();
        builder.Property(o => o.CreatedAtUtc).IsRequired();
        builder.Property(o => o.ReviewedByMemberId);
        builder.Property(o => o.ReviewedAtUtc);

        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(o => o.CreatedByMemberId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(o => o.ReviewedByMemberId)
            .OnDelete(DeleteBehavior.Restrict);

        // 審核與停權是先讀後寫，靠 xmin 讓後寫入者衝突，避免覆蓋先完成的結果（organizer-review-concurrency design.md 決策 1）。
        builder.Property<uint>("xmin").HasColumnName("xmin").IsRowVersion();
    }
}
