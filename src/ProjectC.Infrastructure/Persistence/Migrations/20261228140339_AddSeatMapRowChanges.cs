using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectC.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSeatMapRowChanges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SeatMapRowChanges",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SeatMapId = table.Column<Guid>(type: "uuid", nullable: false),
                    SeatMapVersion = table.Column<int>(type: "integer", nullable: false),
                    ZoneCode = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    PreviousRowLabel = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: true),
                    NewRowLabel = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    SeatNumbers = table.Column<string[]>(type: "text[]", nullable: false),
                    ChangedByMemberId = table.Column<Guid>(type: "uuid", nullable: false),
                    ChangedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SeatMapRowChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SeatMapRowChanges_Members_ChangedByMemberId",
                        column: x => x.ChangedByMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SeatMapRowChanges_SeatMaps_SeatMapId",
                        column: x => x.SeatMapId,
                        principalTable: "SeatMaps",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SeatMapRowChanges_ChangedByMemberId",
                table: "SeatMapRowChanges",
                column: "ChangedByMemberId");

            migrationBuilder.CreateIndex(
                name: "IX_SeatMapRowChanges_SeatMapId",
                table: "SeatMapRowChanges",
                column: "SeatMapId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SeatMapRowChanges");
        }
    }
}
