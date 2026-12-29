using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectC.Domain.Events;
using ProjectC.Domain.Members;
using ProjectC.Domain.Organizers;
using ProjectC.Domain.Venues;

namespace ProjectC.Infrastructure.Persistence.Configurations;

public class EventConfiguration : IEntityTypeConfiguration<Event>
{
    public void Configure(EntityTypeBuilder<Event> builder)
    {
        builder.ToTable("Events");

        builder.HasKey(e => e.Id);

        builder.Property(e => e.Title).IsRequired().HasMaxLength(200);
        builder.Property(e => e.StartAtUtc).IsRequired();
        builder.Property(e => e.VenueId).IsRequired();
        builder.Property(e => e.SeatMapId).IsRequired();
        builder.Property(e => e.OrganizerId).IsRequired();
        builder.Property(e => e.Description).HasMaxLength(2000);
        builder.Property(e => e.PosterUrl).HasMaxLength(500);
        builder.Property(e => e.MaxTicketsPerOrder);
        builder.Property(e => e.CreatedByMemberId);
        builder.Property(e => e.CreatedAtUtc);
        // getter-only 的建構子綁定屬性 EF 不會自動對映，必須明確 Property()；預設 false 讓既有活動回填為不需實名。
        builder.Property(e => e.IsRealNameRequired).IsRequired().HasDefaultValue(false);
        // 同上須明確對映；不設預設值：null 本身有語意（不設開賣下界／停售時間沿用 StartAtUtc），既有活動不回填。
        builder.Property(e => e.SalesStartAtUtc);
        builder.Property(e => e.SalesEndAtUtc);
        // 三個下架欄位以 PosterTakenDownAtUtc 是否為 null 表示狀態，既有活動皆為未下架，不需回填。
        builder.Property(e => e.PosterTakenDownAtUtc);
        builder.Property(e => e.PosterTakenDownByMemberId);
        builder.Property(e => e.PosterTakedownReason).HasMaxLength(500);
        builder.Ignore(e => e.IsPosterTakenDown);

        // Event 只用純量欄位參照 Venue／SeatMap，沒有 navigation，一樣用 HasOne<T>().WithMany() 建立 FK 約束。
        builder.HasOne<Venue>()
            .WithMany()
            .HasForeignKey(e => e.VenueId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<SeatMap>()
            .WithMany()
            .HasForeignKey(e => e.SeatMapId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Organizer>()
            .WithMany()
            .HasForeignKey(e => e.OrganizerId)
            .OnDelete(DeleteBehavior.Restrict);

        // CreatedByMemberId 是稽核用的建立者參照，nullable（本次功能上線前的舊活動沒有這筆紀錄）；
        // Restrict 是刻意的——稽核紀錄不該因為刪除會員而憑空消失（見 design.md 決策 4，本專案會員
        // 目前也只能停用、沒有刪除功能，這個約束是防未來萬一新增刪除功能時的保護）。
        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(e => e.CreatedByMemberId)
            .OnDelete(DeleteBehavior.Restrict);

        // 一張圖片只屬於一個活動；唯一索引允許多個 null（沒有存到本站的活動）。
        builder.HasIndex(e => e.PosterImageId).IsUnique();
        builder.HasOne<PosterImage>()
            .WithMany()
            .HasForeignKey(e => e.PosterImageId)
            .OnDelete(DeleteBehavior.Restrict);

        // 下架紀錄同屬稽核資料，理由同上。
        builder.HasOne<Member>()
            .WithMany()
            .HasForeignKey(e => e.PosterTakenDownByMemberId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
