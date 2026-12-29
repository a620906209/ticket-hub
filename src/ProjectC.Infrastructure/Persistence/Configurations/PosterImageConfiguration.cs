using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Events;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class PosterImageConfiguration : IEntityTypeConfiguration<PosterImage>
{
    public void Configure(EntityTypeBuilder<PosterImage> builder)
    {
        builder.ToTable("PosterImages");

        builder.HasKey(p => p.Id);

        // getter-only 的建構子綁定屬性 EF 不會自動對映，必須明確 Property()。
        builder.Property(p => p.Content).IsRequired();
        builder.Property(p => p.ContentType).IsRequired().HasMaxLength(20);
        builder.Property(p => p.CreatedAtUtc).IsRequired();
    }
}
