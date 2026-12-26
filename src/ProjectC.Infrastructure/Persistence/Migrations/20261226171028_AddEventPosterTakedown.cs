using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectC.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddEventPosterTakedown : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PosterTakedownReason",
                table: "Events",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PosterTakenDownAtUtc",
                table: "Events",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "PosterTakenDownByMemberId",
                table: "Events",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Events_PosterTakenDownByMemberId",
                table: "Events",
                column: "PosterTakenDownByMemberId");

            migrationBuilder.AddForeignKey(
                name: "FK_Events_Members_PosterTakenDownByMemberId",
                table: "Events",
                column: "PosterTakenDownByMemberId",
                principalTable: "Members",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Events_Members_PosterTakenDownByMemberId",
                table: "Events");

            migrationBuilder.DropIndex(
                name: "IX_Events_PosterTakenDownByMemberId",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "PosterTakedownReason",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "PosterTakenDownAtUtc",
                table: "Events");

            migrationBuilder.DropColumn(
                name: "PosterTakenDownByMemberId",
                table: "Events");
        }
    }
}
