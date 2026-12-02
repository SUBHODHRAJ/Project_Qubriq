using System;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.EntityFrameworkCore.Metadata;

#nullable disable

namespace Qubriq.API.Migrations
{
    /// <inheritdoc />
    public partial class SeparateHistoricalLaneRecords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "HistoricalLaneRecords",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("MySQL:ValueGenerationStrategy", MySQLValueGenerationStrategy.IdentityColumn),
                    Origin = table.Column<string>(type: "varchar(250)", maxLength: 250, nullable: false),
                    Destination = table.Column<string>(type: "varchar(250)", maxLength: 250, nullable: false),
                    DispatchedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    DeliveredAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    PromisedDeliveryUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    CargoWeightKg = table.Column<decimal>(type: "decimal(12,2)", precision: 12, scale: 2, nullable: true),
                    IsFragile = table.Column<bool>(type: "tinyint(1)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_HistoricalLaneRecords", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateIndex(
                name: "IX_HistoricalLaneRecords_DeliveredAtUtc",
                table: "HistoricalLaneRecords",
                column: "DeliveredAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_HistoricalLaneRecords_Origin_Destination",
                table: "HistoricalLaneRecords",
                columns: new[] { "Origin", "Destination" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "HistoricalLaneRecords");
        }
    }
}
