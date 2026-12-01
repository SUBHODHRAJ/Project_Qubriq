using System;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.EntityFrameworkCore.Metadata;

#nullable disable

namespace Qubriq.API.Migrations
{
    /// <inheritdoc />
    public partial class AddPredictiveIntelligenceFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<long>(
                name: "RecipientId",
                table: "WhatsAppConversations",
                type: "bigint",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AlterColumn<long>(
                name: "CustomerId",
                table: "WhatsAppConversations",
                type: "bigint",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ActualDeliveredAtUtc",
                table: "Shipments",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ActualDispatchedAtUtc",
                table: "Shipments",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ActualPickupAtUtc",
                table: "Shipments",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ShipmentPredictions",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("MySQL:ValueGenerationStrategy", MySQLValueGenerationStrategy.IdentityColumn),
                    ShipmentId = table.Column<long>(type: "bigint", nullable: false),
                    PromisedDeliveryUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    PredictedEtaUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    PredictedDelayMinutes = table.Column<int>(type: "int", nullable: false),
                    DelayProbability = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    RiskLevel = table.Column<string>(type: "varchar(20)", maxLength: 20, nullable: false),
                    ConfidenceScore = table.Column<decimal>(type: "decimal(5,2)", precision: 5, scale: 2, nullable: false),
                    FactorsJson = table.Column<string>(type: "longtext", nullable: true),
                    ModelVersion = table.Column<string>(type: "varchar(60)", maxLength: 60, nullable: false),
                    IsSyntheticSeed = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShipmentPredictions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ShipmentPredictions_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ShipmentTrackingEvents",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("MySQL:ValueGenerationStrategy", MySQLValueGenerationStrategy.IdentityColumn),
                    ShipmentId = table.Column<long>(type: "bigint", nullable: false),
                    Status = table.Column<string>(type: "varchar(40)", maxLength: 40, nullable: false),
                    Location = table.Column<string>(type: "varchar(250)", maxLength: 250, nullable: true),
                    Latitude = table.Column<decimal>(type: "decimal(10,7)", precision: 10, scale: 7, nullable: true),
                    Longitude = table.Column<decimal>(type: "decimal(10,7)", precision: 10, scale: 7, nullable: true),
                    Description = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    Source = table.Column<string>(type: "varchar(40)", maxLength: 40, nullable: false),
                    RecordedByUserId = table.Column<long>(type: "bigint", nullable: true),
                    EventTimestampUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShipmentTrackingEvents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ShipmentTrackingEvents_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ShipmentTrackingEvents_Users_RecordedByUserId",
                        column: x => x.RecordedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "PredictionActuals",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("MySQL:ValueGenerationStrategy", MySQLValueGenerationStrategy.IdentityColumn),
                    ShipmentId = table.Column<long>(type: "bigint", nullable: false),
                    ShipmentPredictionId = table.Column<long>(type: "bigint", nullable: false),
                    ActualDeliveredAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    EtaErrorMinutes = table.Column<int>(type: "int", nullable: false),
                    AbsoluteErrorMinutes = table.Column<int>(type: "int", nullable: false),
                    WasActuallyLate = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    RecordedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PredictionActuals", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PredictionActuals_ShipmentPredictions_ShipmentPredictionId",
                        column: x => x.ShipmentPredictionId,
                        principalTable: "ShipmentPredictions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PredictionActuals_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "PredictionAlerts",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("MySQL:ValueGenerationStrategy", MySQLValueGenerationStrategy.IdentityColumn),
                    ShipmentId = table.Column<long>(type: "bigint", nullable: false),
                    ShipmentPredictionId = table.Column<long>(type: "bigint", nullable: true),
                    AlertType = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    Severity = table.Column<string>(type: "varchar(20)", maxLength: 20, nullable: false),
                    Title = table.Column<string>(type: "varchar(200)", maxLength: 200, nullable: false),
                    Message = table.Column<string>(type: "varchar(1000)", maxLength: 1000, nullable: false),
                    RecommendedAction = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    IsAcknowledged = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    AcknowledgedByUserId = table.Column<long>(type: "bigint", nullable: true),
                    AcknowledgedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PredictionAlerts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PredictionAlerts_ShipmentPredictions_ShipmentPredictionId",
                        column: x => x.ShipmentPredictionId,
                        principalTable: "ShipmentPredictions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_PredictionAlerts_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PredictionAlerts_Users_AcknowledgedByUserId",
                        column: x => x.AcknowledgedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateIndex(
                name: "IX_PredictionActuals_ShipmentId",
                table: "PredictionActuals",
                column: "ShipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_PredictionActuals_ShipmentPredictionId",
                table: "PredictionActuals",
                column: "ShipmentPredictionId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PredictionAlerts_AcknowledgedByUserId",
                table: "PredictionAlerts",
                column: "AcknowledgedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PredictionAlerts_CreatedAtUtc",
                table: "PredictionAlerts",
                column: "CreatedAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_PredictionAlerts_IsAcknowledged_Severity",
                table: "PredictionAlerts",
                columns: new[] { "IsAcknowledged", "Severity" });

            migrationBuilder.CreateIndex(
                name: "IX_PredictionAlerts_ShipmentId",
                table: "PredictionAlerts",
                column: "ShipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_PredictionAlerts_ShipmentPredictionId",
                table: "PredictionAlerts",
                column: "ShipmentPredictionId");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentPredictions_CreatedAtUtc",
                table: "ShipmentPredictions",
                column: "CreatedAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentPredictions_RiskLevel",
                table: "ShipmentPredictions",
                column: "RiskLevel");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentPredictions_ShipmentId",
                table: "ShipmentPredictions",
                column: "ShipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentTrackingEvents_EventTimestampUtc",
                table: "ShipmentTrackingEvents",
                column: "EventTimestampUtc");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentTrackingEvents_RecordedByUserId",
                table: "ShipmentTrackingEvents",
                column: "RecordedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentTrackingEvents_ShipmentId",
                table: "ShipmentTrackingEvents",
                column: "ShipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentTrackingEvents_ShipmentId_EventTimestampUtc",
                table: "ShipmentTrackingEvents",
                columns: new[] { "ShipmentId", "EventTimestampUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PredictionActuals");

            migrationBuilder.DropTable(
                name: "PredictionAlerts");

            migrationBuilder.DropTable(
                name: "ShipmentTrackingEvents");

            migrationBuilder.DropTable(
                name: "ShipmentPredictions");

            migrationBuilder.DropColumn(
                name: "ActualDeliveredAtUtc",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "ActualDispatchedAtUtc",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "ActualPickupAtUtc",
                table: "Shipments");

            migrationBuilder.AlterColumn<int>(
                name: "RecipientId",
                table: "WhatsAppConversations",
                type: "int",
                nullable: true,
                oldClrType: typeof(long),
                oldType: "bigint",
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "CustomerId",
                table: "WhatsAppConversations",
                type: "int",
                nullable: true,
                oldClrType: typeof(long),
                oldType: "bigint",
                oldNullable: true);
        }
    }
}
