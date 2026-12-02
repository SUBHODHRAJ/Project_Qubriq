namespace Qubriq.Models.Compliance;

public enum EWayBillStatus
{
    NotRegistered = 0,
    PendingVerification = 1,
    Active = 2,
    ExpiringSoon = 3,
    Expired = 4,
    Cancelled = 5,
    Rejected = 6,
    Suspended = 7,
    Exempted = 8
}

public enum ShipmentComplianceStatus
{
    PendingVerification = 0,
    Compliant = 1,
    NonCompliant = 2,
    RequiresAttention = 3,
    Exempted = 4
}

public enum ComplianceDocumentCategory
{
    TaxInvoice = 1,
    EWayBill = 2,
    DeliveryChallan = 3,
    LorryReceipt = 4,
    TransportReceipt = 5,
    PackingList = 6,
    GstSupporting = 7,
    Other = 8
}

public enum DocumentVerificationStatus
{
    Pending = 0,
    Verified = 1,
    Rejected = 2
}
