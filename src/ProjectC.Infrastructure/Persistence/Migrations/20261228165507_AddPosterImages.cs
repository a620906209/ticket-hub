using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectC.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPosterImages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "PosterImageId",
                table: "Events",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PosterImages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Content = table.Column<byte[]>(type: "bytea", nullable: false),
                    ContentType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PosterImages", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Events_PosterImageId",
                table: "Events",
                column: "PosterImageId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Events_PosterImages_PosterImageId",
                table: "Events",
                column: "PosterImageId",
                principalTable: "PosterImages",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Events_PosterImages_PosterImageId",
                table: "Events");

            migrationBuilder.DropTable(
                name: "PosterImages");

            migrationBuilder.DropIndex(
                name: "IX_Events_PosterImageId",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "PosterImageId",
                table: "Events");
        }
    }
}
