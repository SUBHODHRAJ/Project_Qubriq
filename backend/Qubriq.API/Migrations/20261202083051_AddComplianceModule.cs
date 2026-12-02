using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Qubriq.API.Migrations
{
    /// <inheritdoc />
    public partial class AddComplianceModule : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ComplianceAlerts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    ShipmentId = table.Column<int>(type: "int", nullable: false),
                    ReferenceEntityId = table.Column<Guid>(type: "char(36)", nullable: true),
                    AlertCategory = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    Message = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: false),
                    IsAcknowledged = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    IsResolved = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    AcknowledgedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceAlerts", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ComplianceAuditLogs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    UserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    Action = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    EntityType = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    EntityId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    PreviousStateJson = table.Column<string>(type: "longtext", nullable: true),
                    NewStateJson = table.Column<string>(type: "longtext", nullable: true),
                    Reason = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    Source = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    TimestampUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceAuditLogs", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ComplianceDocuments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    ShipmentId = table.Column<int>(type: "int", nullable: false),
                    EWayBillId = table.Column<Guid>(type: "char(36)", nullable: true),
                    Category = table.Column<int>(type: "int", nullable: false),
                    OriginalFileName = table.Column<string>(type: "varchar(255)", maxLength: 255, nullable: false),
                    StoredFileName = table.Column<string>(type: "varchar(255)", maxLength: 255, nullable: false),
                    ContentType = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    FileSizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    VerificationStatus = table.Column<int>(type: "int", nullable: false),
                    RejectionReason = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    VerifiedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    VerifiedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    ExpiresAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    ReplacedByDocumentId = table.Column<Guid>(type: "char(36)", nullable: true),
                    UploadedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    UploadedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    IsDeleted = table.Column<bool>(type: "tinyint(1)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceDocuments", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ComplianceEvaluations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    ShipmentId = table.Column<int>(type: "int", nullable: false),
                    OverallStatus = table.Column<int>(type: "int", nullable: false),
                    IsEWayBillRequired = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    IsExempted = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    ExemptionReason = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    RuleResultsJson = table.Column<string>(type: "longtext", nullable: false),
                    EvaluatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    EvaluatedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceEvaluations", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ComplianceRules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    RuleCode = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    Name = table.Column<string>(type: "varchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    ThresholdValueInr = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                    RequiresEWayBill = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    IsExemptionRule = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    ApplicableStateCode = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: true),
                    EffectiveFromUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    EffectiveToUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    IsActive = table.Column<bool>(type: "tinyint(1)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceRules", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "EWayBills",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    ShipmentId = table.Column<int>(type: "int", nullable: false),
                    EWayBillNumber = table.Column<string>(type: "varchar(12)", maxLength: 12, nullable: false),
                    GeneratedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    ValidUntilUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    IsGovernmentSynced = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    ProviderReferenceId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    SupplierGstin = table.Column<string>(type: "varchar(15)", maxLength: 15, nullable: true),
                    SupplierName = table.Column<string>(type: "varchar(200)", maxLength: 200, nullable: true),
                    SupplierAddress = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    SupplierState = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    SupplierPincode = table.Column<string>(type: "varchar(10)", maxLength: 10, nullable: true),
                    RecipientGstin = table.Column<string>(type: "varchar(15)", maxLength: 15, nullable: true),
                    RecipientName = table.Column<string>(type: "varchar(200)", maxLength: 200, nullable: true),
                    RecipientAddress = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    RecipientState = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    RecipientPincode = table.Column<string>(type: "varchar(10)", maxLength: 10, nullable: true),
                    TransporterIdOrGstin = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: true),
                    TransporterName = table.Column<string>(type: "varchar(200)", maxLength: 200, nullable: true),
                    TransportMode = table.Column<string>(type: "varchar(30)", maxLength: 30, nullable: false),
                    VehicleNumber = table.Column<string>(type: "varchar(25)", maxLength: 25, nullable: true),
                    TransportDocumentNumber = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: true),
                    TransportDocumentDateUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    ApproximateDistanceKm = table.Column<double>(type: "double", nullable: false),
                    HsnCode = table.Column<string>(type: "varchar(20)", maxLength: 20, nullable: true),
                    GoodsDescription = table.Column<string>(type: "varchar(300)", maxLength: 300, nullable: true),
                    Quantity = table.Column<decimal>(type: "decimal(18,3)", nullable: false),
                    Unit = table.Column<string>(type: "varchar(20)", maxLength: 20, nullable: false),
                    TaxableValue = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CgstAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    SgstAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    IgstAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    TotalInvoiceValue = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                    CancellationOrRejectionReason = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: true),
                    CreatedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false),
                    VerifiedByUserId = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: true),
                    VerifiedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    IsDeleted = table.Column<bool>(type: "tinyint(1)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EWayBills", x => x.Id);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "ComplianceViolations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false),
                    ComplianceEvaluationId = table.Column<Guid>(type: "char(36)", nullable: false),
                    ShipmentId = table.Column<int>(type: "int", nullable: false),
                    ViolationCode = table.Column<string>(type: "varchar(50)", maxLength: 50, nullable: false),
                    Severity = table.Column<string>(type: "varchar(30)", maxLength: 30, nullable: false),
                    Message = table.Column<string>(type: "varchar(500)", maxLength: 500, nullable: false),
                    IsResolved = table.Column<bool>(type: "tinyint(1)", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    ResolvedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ComplianceViolations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ComplianceViolations_ComplianceEvaluations_ComplianceEvaluat~",
                        column: x => x.ComplianceEvaluationId,
                        principalTable: "ComplianceEvaluations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                })
                .Annotation("MySQL:Charset", "utf8mb4");

            migrationBuilder.CreateIndex(
                name: "IX_ComplianceViolations_ComplianceEvaluationId",
                table: "ComplianceViolations",
                column: "ComplianceEvaluationId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ComplianceAlerts");

            migrationBuilder.DropTable(
                name: "ComplianceAuditLogs");

            migrationBuilder.DropTable(
                name: "ComplianceDocuments");

            migrationBuilder.DropTable(
                name: "ComplianceRules");

            migrationBuilder.DropTable(
                name: "ComplianceViolations");

            migrationBuilder.DropTable(
                name: "EWayBills");

            migrationBuilder.DropTable(
                name: "ComplianceEvaluations");
        }
    }
}
