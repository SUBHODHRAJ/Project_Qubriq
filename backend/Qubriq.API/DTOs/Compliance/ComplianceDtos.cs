using System.ComponentModel.DataAnnotations;

namespace Qubriq.DTOs.Compliance;

public record RegisterEWayBillRequest(
    int ShipmentId,
    [Required, RegularExpression(@"^\d{12}$", ErrorMessage = "E-Way Bill number must be 12 digits.")]
    string EWayBillNumber,
    DateTime GeneratedAtUtc,
    DateTime ValidUntilUtc,
    string? SupplierGstin,
    string? SupplierName,
    string? SupplierAddress,
    string? SupplierState,
    string? SupplierPincode,
    string? RecipientGstin,
    string? RecipientName,
    string? RecipientAddress,
    string? RecipientState,
    string? RecipientPincode,
    string? TransporterIdOrGstin,
    string? TransporterName,
    string TransportMode,
    string? VehicleNumber,
    string? TransportDocumentNumber,
    DateTime? TransportDocumentDateUtc,
    double ApproximateDistanceKm,
    string? HsnCode,
    string? GoodsDescription,
    decimal Quantity,
    string Unit,
    decimal TaxableValue,
    decimal CgstAmount,
    decimal SgstAmount,
    decimal IgstAmount,
    decimal TotalInvoiceValue
);

public record VerifyDecisionRequest(bool Approved, string? Reason);
public record CancelEWayBillRequest([Required] string Reason);

public record EWayBillDto(
    Guid Id,
    int ShipmentId,
    string EWayBillNumber,
    DateTime GeneratedAtUtc,
    DateTime ValidUntilUtc,
    string Status,
    bool IsGovernmentSynced,
    string? SupplierGstin,
    string? RecipientGstin,
    string? TransporterName,
    string? VehicleNumber,
    double ApproximateDistanceKm,
    decimal TotalInvoiceValue,
    DateTime CreatedAtUtc
);

public record ComplianceDashboardDto(
    int TotalShipmentsEvaluated,
    int CompliantShipments,
    int NonCompliantShipments,
    int PendingVerification,
    int ActiveEWayBills,
    int ExpiringSoonEWayBills,
    int ExpiredEWayBills,
    int MissingDocuments,
    Dictionary<string, int> StatusDistribution,
    Dictionary<string, int> ViolationsByCategory
);
