using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectC.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPosterTakedownRecords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PosterTakedownRecords",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    EventId = table.Column<Guid>(type: "uuid", nullable: false),
                    Action = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    OperatorMemberId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PosterTakedownRecords", x => x.Id);
                    table.CheckConstraint("CK_PosterTakedownRecords_Reason", "(\"Action\" = 'TakenDown' AND \"Reason\" IS NOT NULL) OR (\"Action\" = 'Restored' AND \"Reason\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_PosterTakedownRecords_Events_EventId",
                        column: x => x.EventId,
                        principalTable: "Events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PosterTakedownRecords_Members_OperatorMemberId",
                        column: x => x.OperatorMemberId,
                        principalTable: "Members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PosterTakedownRecords_EventId",
                table: "PosterTakedownRecords",
                column: "EventId");

            migrationBuilder.CreateIndex(
                name: "IX_PosterTakedownRecords_OperatorMemberId",
                table: "PosterTakedownRecords",
                column: "OperatorMemberId");

            // 為仍下架中的海報補一筆紀錄。使用原生 SQL 的理由：資料搬移必須與 migration 同一交易，EF Core 沒有對應的 API；
            // 語句沒有外部輸入。缺少操作者或原因時違反 NOT NULL／check constraint，整支 migration 回復。
            migrationBuilder.Sql("""
                INSERT INTO "PosterTakedownRecords" ("Id", "EventId", "Action", "Reason", "OperatorMemberId", "OccurredAtUtc")
                SELECT gen_random_uuid(), "Id", 'TakenDown', "PosterTakedownReason", "PosterTakenDownByMemberId", "PosterTakenDownAtUtc"
                FROM "Events"
                WHERE "PosterTakenDownAtUtc" IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PosterTakedownRecords");
        }
    }
}
