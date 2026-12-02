using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Qubriq.Models.Compliance;

public class EWayBill
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public int ShipmentId { get; set; }

    [Required, MaxLength(12)]
    public string EWayBillNumber { get; set; } = string.Empty;

    public DateTime GeneratedAtUtc { get; set; }
    public DateTime ValidUntilUtc { get; set; }
    public EWayBillStatus Status { get; set; } = EWayBillStatus.PendingVerification;

    public bool IsGovernmentSynced { get; set; } = false;
    [MaxLength(100)]
    public string? ProviderReferenceId { get; set; }

    [MaxLength(15)] public string? SupplierGstin { get; set; }
    [MaxLength(200)] public string? SupplierName { get; set; }
    [MaxLength(500)] public string? SupplierAddress { get; set; }
    [MaxLength(100)] public string? SupplierState { get; set; }
    [MaxLength(10)] public string? SupplierPincode { get; set; }

    [MaxLength(15)] public string? RecipientGstin { get; set; }
    [MaxLength(200)] public string? RecipientName { get; set; }
    [MaxLength(500)] public string? RecipientAddress { get; set; }
    [MaxLength(100)] public string? RecipientState { get; set; }
    [MaxLength(10)] public string? RecipientPincode { get; set; }

    [MaxLength(50)] public string? TransporterIdOrGstin { get; set; }
    [MaxLength(200)] public string? TransporterName { get; set; }
    [MaxLength(30)] public string TransportMode { get; set; } = "Road";
    [MaxLength(25)] public string? VehicleNumber { get; set; }
    [MaxLength(50)] public string? TransportDocumentNumber { get; set; }
    public DateTime? TransportDocumentDateUtc { get; set; }
    public double ApproximateDistanceKm { get; set; }

    [MaxLength(20)] public string? HsnCode { get; set; }
    [MaxLength(300)] public string? GoodsDescription { get; set; }
    [Column(TypeName = "decimal(18,3)")] public decimal Quantity { get; set; }
    [MaxLength(20)] public string Unit { get; set; } = "PCS";
    [Column(TypeName = "decimal(18,2)")] public decimal TaxableValue { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal CgstAmount { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal SgstAmount { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal IgstAmount { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal TotalInvoiceValue { get; set; }

    [MaxLength(500)] public string? CancellationOrRejectionReason { get; set; }
    [Required, MaxLength(100)] public string CreatedByUserId { get; set; } = string.Empty;
    [MaxLength(100)] public string? VerifiedByUserId { get; set; }
    public DateTime? VerifiedAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;
}

public class ComplianceDocument
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public int ShipmentId { get; set; }
    public Guid? EWayBillId { get; set; }
    public ComplianceDocumentCategory Category { get; set; }

    [Required, MaxLength(255)] public string OriginalFileName { get; set; } = string.Empty;
    [Required, MaxLength(255)] public string StoredFileName { get; set; } = string.Empty;
    [Required, MaxLength(100)] public string ContentType { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }

    public DocumentVerificationStatus VerificationStatus { get; set; } = DocumentVerificationStatus.Pending;
    [MaxLength(500)] public string? RejectionReason { get; set; }
    [MaxLength(100)] public string? VerifiedByUserId { get; set; }
    public DateTime? VerifiedAtUtc { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public Guid? ReplacedByDocumentId { get; set; }

    [Required, MaxLength(100)] public string UploadedByUserId { get; set; } = string.Empty;
    public DateTime UploadedAtUtc { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;
}

public class ComplianceRule
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    [Required, MaxLength(50)] public string RuleCode { get; set; } = string.Empty;
    [Required, MaxLength(200)] public string Name { get; set; } = string.Empty;
    [MaxLength(500)] public string? Description { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal? ThresholdValueInr { get; set; }
    public bool RequiresEWayBill { get; set; } = true;
    public bool IsExemptionRule { get; set; } = false;
    [MaxLength(50)] public string? ApplicableStateCode { get; set; }
    public DateTime EffectiveFromUtc { get; set; } = DateTime.UtcNow;
    public DateTime? EffectiveToUtc { get; set; }
    public bool IsActive { get; set; } = true;
}

public class ComplianceEvaluation
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public int ShipmentId { get; set; }
    public ShipmentComplianceStatus OverallStatus { get; set; }
    public bool IsEWayBillRequired { get; set; }
    public bool IsExempted { get; set; }
    [MaxLength(500)] public string? ExemptionReason { get; set; }
    public string RuleResultsJson { get; set; } = "[]";
    public DateTime EvaluatedAtUtc { get; set; } = DateTime.UtcNow;
    [MaxLength(100)] public string? EvaluatedByUserId { get; set; }

    public List<ComplianceViolation> Violations { get; set; } = new();
}

public class ComplianceViolation
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ComplianceEvaluationId { get; set; }
    public int ShipmentId { get; set; }
    [Required, MaxLength(50)] public string ViolationCode { get; set; } = string.Empty;
    [Required, MaxLength(30)] public string Severity { get; set; } = "High";
    [Required, MaxLength(500)] public string Message { get; set; } = string.Empty;
    public bool IsResolved { get; set; } = false;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAtUtc { get; set; }
}

public class ComplianceAlert
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public int ShipmentId { get; set; }
    public Guid? ReferenceEntityId { get; set; }
    [Required, MaxLength(50)] public string AlertCategory { get; set; } = string.Empty;
    [Required, MaxLength(500)] public string Message { get; set; } = string.Empty;
    public bool IsAcknowledged { get; set; } = false;
    public bool IsResolved { get; set; } = false;
    [MaxLength(100)] public string? AcknowledgedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class ComplianceAuditLog
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    [Required, MaxLength(100)] public string UserId { get; set; } = string.Empty;
    [Required, MaxLength(100)] public string Action { get; set; } = string.Empty;
    [Required, MaxLength(50)] public string EntityType { get; set; } = string.Empty;
    [Required, MaxLength(100)] public string EntityId { get; set; } = string.Empty;
    public string? PreviousStateJson { get; set; }
    public string? NewStateJson { get; set; }
    [MaxLength(500)] public string? Reason { get; set; }
    [MaxLength(50)] public string Source { get; set; } = "Internal";
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}
