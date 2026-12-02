using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.DTOs.Compliance;
using Qubriq.Models.Compliance;

namespace Qubriq.Services.Compliance;

public interface IComplianceAuditService
{
    Task LogAsync(string userId, string action, string entityType, string entityId, object? prevState, object? newState, string? reason = null, string source = "Internal");
}

public class ComplianceAuditService : IComplianceAuditService
{
    private readonly QubriqDbContext _db;
    public ComplianceAuditService(QubriqDbContext db) => _db = db;

    public async Task LogAsync(string userId, string action, string entityType, string entityId, object? prevState, object? newState, string? reason = null, string source = "Internal")
    {
        _db.Set<ComplianceAuditLog>().Add(new ComplianceAuditLog
        {
            UserId = string.IsNullOrWhiteSpace(userId) ? "system" : userId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            PreviousStateJson = prevState == null ? null : JsonSerializer.Serialize(prevState),
            NewStateJson = newState == null ? null : JsonSerializer.Serialize(newState),
            Reason = reason,
            Source = source,
            TimestampUtc = DateTime.UtcNow
        });
        await _db.SaveChangesAsync();
    }
}

public interface IEWayBillService
{
    Task<EWayBillDto> RegisterManualAsync(RegisterEWayBillRequest req, string userId);
    Task<EWayBillDto> VerifyAsync(Guid id, VerifyDecisionRequest req, string userId);
    Task<EWayBillDto> CancelAsync(Guid id, CancelEWayBillRequest req, string userId);
    Task<List<EWayBillDto>> GetByShipmentAsync(int shipmentId);
}

public class EWayBillService : IEWayBillService
{
    private readonly QubriqDbContext _db;
    private readonly IComplianceAuditService _audit;
    private readonly IEWayBillProviderService _provider;

    public EWayBillService(QubriqDbContext db, IComplianceAuditService audit, IEWayBillProviderService provider)
    {
        _db = db;
        _audit = audit;
        _provider = provider;
    }

    public async Task<EWayBillDto> RegisterManualAsync(RegisterEWayBillRequest req, string userId)
    {
        if (!Regex.IsMatch(req.EWayBillNumber ?? "", @"^\d{12}$"))
            throw new InvalidOperationException("E-Way Bill number must be exactly 12 digits.");

        if (req.ValidUntilUtc <= req.GeneratedAtUtc)
            throw new InvalidOperationException("ValidUntilUtc must be later than GeneratedAtUtc.");

        var exists = await _db.Set<EWayBill>().AnyAsync(x =>
            !x.IsDeleted &&
            x.EWayBillNumber == req.EWayBillNumber &&
            x.Status != EWayBillStatus.Cancelled &&
            x.Status != EWayBillStatus.Rejected);

        if (exists)
            throw new InvalidOperationException($"E-Way Bill {req.EWayBillNumber} is already registered.");

        var entity = new EWayBill
        {
            ShipmentId = req.ShipmentId,
            EWayBillNumber = req.EWayBillNumber,
            GeneratedAtUtc = DateTime.SpecifyKind(req.GeneratedAtUtc, DateTimeKind.Utc),
            ValidUntilUtc = DateTime.SpecifyKind(req.ValidUntilUtc, DateTimeKind.Utc),
            Status = EWayBillStatus.PendingVerification,
            IsGovernmentSynced = false,
            SupplierGstin = req.SupplierGstin,
            SupplierName = req.SupplierName,
            SupplierAddress = req.SupplierAddress,
            SupplierState = req.SupplierState,
            SupplierPincode = req.SupplierPincode,
            RecipientGstin = req.RecipientGstin,
            RecipientName = req.RecipientName,
            RecipientAddress = req.RecipientAddress,
            RecipientState = req.RecipientState,
            RecipientPincode = req.RecipientPincode,
            TransporterIdOrGstin = req.TransporterIdOrGstin,
            TransporterName = req.TransporterName,
            TransportMode = string.IsNullOrWhiteSpace(req.TransportMode) ? "Road" : req.TransportMode,
            VehicleNumber = req.VehicleNumber?.Trim().ToUpperInvariant(),
            TransportDocumentNumber = req.TransportDocumentNumber,
            TransportDocumentDateUtc = req.TransportDocumentDateUtc,
            ApproximateDistanceKm = req.ApproximateDistanceKm,
            HsnCode = req.HsnCode,
            GoodsDescription = req.GoodsDescription,
            Quantity = req.Quantity,
            Unit = req.Unit,
            TaxableValue = req.TaxableValue,
            CgstAmount = req.CgstAmount,
            SgstAmount = req.SgstAmount,
            IgstAmount = req.IgstAmount,
            TotalInvoiceValue = req.TotalInvoiceValue,
            CreatedByUserId = userId,
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        _db.Set<EWayBill>().Add(entity);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, "EWayBill.ManualRegistered", "EWayBill", entity.Id.ToString(), null, entity, "Manual E-Way Bill submitted for verification");
        return Map(entity);
    }

    public async Task<EWayBillDto> VerifyAsync(Guid id, VerifyDecisionRequest req, string userId)
    {
        var entity = await _db.Set<EWayBill>().FirstOrDefaultAsync(x => x.Id == id && !x.IsDeleted)
            ?? throw new KeyNotFoundException("E-Way Bill not found.");

        if (entity.Status != EWayBillStatus.PendingVerification)
            throw new InvalidOperationException($"Cannot verify E-Way Bill in status {entity.Status}.");

        var prevStatus = entity.Status;
        if (req.Approved)
        {
            var now = DateTime.UtcNow;
            if (entity.ValidUntilUtc <= now)
                entity.Status = EWayBillStatus.Expired;
            else if ((entity.ValidUntilUtc - now).TotalHours <= 48)
                entity.Status = EWayBillStatus.ExpiringSoon;
            else
                entity.Status = EWayBillStatus.Active;

            entity.VerifiedByUserId = userId;
            entity.VerifiedAtUtc = now;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new InvalidOperationException("Rejection reason is required.");
            entity.Status = EWayBillStatus.Rejected;
            entity.CancellationOrRejectionReason = req.Reason;
        }

        entity.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, req.Approved ? "EWayBill.Verified" : "EWayBill.Rejected", "EWayBill", entity.Id.ToString(), new { Status = prevStatus }, new { Status = entity.Status }, req.Reason);
        return Map(entity);
    }

    public async Task<EWayBillDto> CancelAsync(Guid id, CancelEWayBillRequest req, string userId)
    {
        var entity = await _db.Set<EWayBill>().FirstOrDefaultAsync(x => x.Id == id && !x.IsDeleted)
            ?? throw new KeyNotFoundException("E-Way Bill not found.");

        var prevStatus = entity.Status;
        if (entity.IsGovernmentSynced && _provider.IsConfigured)
        {
            var govResult = await _provider.CancelAsync(entity.EWayBillNumber, req.Reason);
            if (!govResult.Success)
                throw new InvalidOperationException($"Government cancellation failed: {govResult.Message}");
        }

        entity.Status = EWayBillStatus.Cancelled;
        entity.CancellationOrRejectionReason = req.Reason;
        entity.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, "EWayBill.Cancelled", "EWayBill", entity.Id.ToString(), new { Status = prevStatus }, new { Status = entity.Status }, req.Reason);
        return Map(entity);
    }

    public async Task<List<EWayBillDto>> GetByShipmentAsync(int shipmentId)
    {
        var list = await _db.Set<EWayBill>()
            .Where(x => x.ShipmentId == shipmentId && !x.IsDeleted)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();
        return list.Select(Map).ToList();
    }

    public static EWayBillDto Map(EWayBill e) => new(
        e.Id, e.ShipmentId, e.EWayBillNumber, e.GeneratedAtUtc, e.ValidUntilUtc,
        e.Status.ToString(), e.IsGovernmentSynced, e.SupplierGstin, e.RecipientGstin,
        e.TransporterName, e.VehicleNumber, e.ApproximateDistanceKm, e.TotalInvoiceValue, e.CreatedAtUtc
    );
}

public interface IComplianceEvaluationService
{
    Task<ComplianceEvaluation> EvaluateShipmentAsync(int shipmentId, string userId = "system");
}

public class ComplianceEvaluationService : IComplianceEvaluationService
{
    private readonly QubriqDbContext _db;
    private readonly IComplianceAuditService _audit;

    public ComplianceEvaluationService(QubriqDbContext db, IComplianceAuditService audit)
    {
        _db = db;
        _audit = audit;
    }

    public async Task<ComplianceEvaluation> EvaluateShipmentAsync(int shipmentId, string userId = "system")
    {
        var now = DateTime.UtcNow;
        var activeRules = await _db.Set<ComplianceRule>()
            .Where(r => r.IsActive && r.EffectiveFromUtc <= now && (r.EffectiveToUtc == null || r.EffectiveToUtc >= now))
            .ToListAsync();

        var ewayBills = await _db.Set<EWayBill>()
            .Where(e => e.ShipmentId == shipmentId && !e.IsDeleted)
            .OrderByDescending(e => e.CreatedAtUtc)
            .ToListAsync();

        var docs = await _db.Set<ComplianceDocument>()
            .Where(d => d.ShipmentId == shipmentId && !d.IsDeleted && d.ReplacedByDocumentId == null)
            .ToListAsync();

        var violations = new List<ComplianceViolation>();
        var ruleChecks = new List<object>();

        // Configurable rule evaluation (defaults to standard GST threshold if no custom rule rows seeded yet)
        var thresholdRule = activeRules.FirstOrDefault(r => r.ThresholdValueInr.HasValue && !r.IsExemptionRule);
        decimal threshold = thresholdRule?.ThresholdValueInr ?? 50000m;

        var latestEwb = ewayBills.FirstOrDefault(e => e.Status != EWayBillStatus.Cancelled && e.Status != EWayBillStatus.Rejected);
        decimal consignmentValue = latestEwb?.TotalInvoiceValue ?? 0m;
        bool isExempted = activeRules.Any(r => r.IsExemptionRule && r.RequiresEWayBill == false);
        bool requiresEwb = !isExempted && (consignmentValue >= threshold || latestEwb != null);

        if (isExempted)
        {
            var eval = new ComplianceEvaluation
            {
                ShipmentId = shipmentId,
                OverallStatus = ShipmentComplianceStatus.Exempted,
                IsEWayBillRequired = false,
                IsExempted = true,
                ExemptionReason = "Matched active compliance exemption rule.",
                EvaluatedAtUtc = now,
                EvaluatedByUserId = userId
            };
            _db.Set<ComplianceEvaluation>().Add(eval);
            await _db.SaveChangesAsync();
            return eval;
        }

        // Check 1: E-Way Bill presence & status
        if (requiresEwb && latestEwb == null)
        {
            violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "EWB_MISSING", Severity = "Critical", Message = "Mandatory E-Way Bill is not registered for this shipment." });
        }
        else if (latestEwb != null)
        {
            if (latestEwb.Status == EWayBillStatus.Expired || latestEwb.ValidUntilUtc <= now)
                violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "EWB_EXPIRED", Severity = "Critical", Message = $"E-Way Bill {latestEwb.EWayBillNumber} expired at {latestEwb.ValidUntilUtc:u}." });

            if (string.IsNullOrWhiteSpace(latestEwb.VehicleNumber) && latestEwb.TransportMode == "Road")
                violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "VEHICLE_MISSING", Severity = "High", Message = "Part-B Vehicle Number is missing on Road E-Way Bill." });

            if (string.IsNullOrWhiteSpace(latestEwb.TransporterIdOrGstin) && string.IsNullOrWhiteSpace(latestEwb.TransporterName))
                violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "TRANSPORTER_MISSING", Severity = "Medium", Message = "Transporter details are missing." });
        }

        // Check 2: Mandatory Tax Invoice document
        var invoiceDoc = docs.FirstOrDefault(d => d.Category == ComplianceDocumentCategory.TaxInvoice);
        if (invoiceDoc == null)
            violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "DOC_INVOICE_MISSING", Severity = "High", Message = "Tax Invoice document has not been uploaded." });
        else if (invoiceDoc.VerificationStatus == DocumentVerificationStatus.Rejected)
            violations.Add(new ComplianceViolation { ShipmentId = shipmentId, ViolationCode = "DOC_INVOICE_REJECTED", Severity = "High", Message = $"Tax Invoice rejected: {invoiceDoc.RejectionReason}" });

        ruleChecks.Add(new { Rule = "ThresholdCheck", Threshold = threshold, ConsignmentValue = consignmentValue, RequiresEWayBill = requiresEwb });
        ruleChecks.Add(new { Rule = "DocumentChecklist", HasInvoice = invoiceDoc != null, TotalDocs = docs.Count });

        ShipmentComplianceStatus overall;
        if (violations.Any(v => v.Severity == "Critical" || v.Severity == "High"))
            overall = ShipmentComplianceStatus.NonCompliant;
        else if (latestEwb?.Status == EWayBillStatus.PendingVerification || docs.Any(d => d.VerificationStatus == DocumentVerificationStatus.Pending))
            overall = ShipmentComplianceStatus.PendingVerification;
        else if (violations.Any() || latestEwb?.Status == EWayBillStatus.ExpiringSoon)
            overall = ShipmentComplianceStatus.RequiresAttention;
        else
            overall = ShipmentComplianceStatus.Compliant;

        var evaluation = new ComplianceEvaluation
        {
            ShipmentId = shipmentId,
            OverallStatus = overall,
            IsEWayBillRequired = requiresEwb,
            IsExempted = false,
            RuleResultsJson = JsonSerializer.Serialize(ruleChecks),
            EvaluatedAtUtc = now,
            EvaluatedByUserId = userId,
            Violations = violations
        };

        _db.Set<ComplianceEvaluation>().Add(evaluation);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, "Shipment.ComplianceEvaluated", "Shipment", shipmentId.ToString(), null, new { overall, ViolationCount = violations.Count });
        return evaluation;
    }
}

public interface IComplianceDocumentService
{
    Task<ComplianceDocument> UploadAsync(int shipmentId, Guid? ewayBillId, ComplianceDocumentCategory category, Stream stream, string originalFileName, string contentType, long length, string userId);
    Task<ComplianceDocument> VerifyAsync(Guid docId, VerifyDecisionRequest req, string userId);
    Task<(Stream Stream, string ContentType, string FileName)> OpenDownloadAsync(Guid docId);
}

public class ComplianceDocumentService : IComplianceDocumentService
{
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase) { ".pdf", ".png", ".jpg", ".jpeg", ".webp" };
    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase) { "application/pdf", "image/png", "image/jpeg", "image/webp" };
    private const long MaxFileBytes = 10 * 1024 * 1024; // 10 MB

    private readonly QubriqDbContext _db;
    private readonly IComplianceAuditService _audit;
    private readonly string _storageRoot;

    public ComplianceDocumentService(QubriqDbContext db, IComplianceAuditService audit, IWebHostEnvironment env)
    {
        _db = db;
        _audit = audit;
        _storageRoot = Path.Combine(env.ContentRootPath, "SecureStorage", "ComplianceDocs");
        Directory.CreateDirectory(_storageRoot);
    }

    public async Task<ComplianceDocument> UploadAsync(int shipmentId, Guid? ewayBillId, ComplianceDocumentCategory category, Stream stream, string originalFileName, string contentType, long length, string userId)
    {
        if (length <= 0 || length > MaxFileBytes)
            throw new InvalidOperationException("File must be between 1 byte and 10 MB.");

        var safeOriginalName = Path.GetFileName(originalFileName);
        var ext = Path.GetExtension(safeOriginalName);
        if (!AllowedExtensions.Contains(ext) || !AllowedMimeTypes.Contains(contentType))
            throw new InvalidOperationException("Unsupported file format. Only PDF, PNG, JPG, and WEBP are allowed.");

        var storedName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = Path.Combine(_storageRoot, storedName);

        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write))
        {
            await stream.CopyToAsync(fs);
        }

        // Mark prior active document of same category as replaced
        var existing = await _db.Set<ComplianceDocument>()
            .Where(d => d.ShipmentId == shipmentId && d.Category == category && !d.IsDeleted && d.ReplacedByDocumentId == null)
            .ToListAsync();

        var doc = new ComplianceDocument
        {
            ShipmentId = shipmentId,
            EWayBillId = ewayBillId,
            Category = category,
            OriginalFileName = safeOriginalName,
            StoredFileName = storedName,
            ContentType = contentType,
            FileSizeBytes = length,
            VerificationStatus = DocumentVerificationStatus.Pending,
            UploadedByUserId = userId,
            UploadedAtUtc = DateTime.UtcNow
        };

        foreach (var old in existing) old.ReplacedByDocumentId = doc.Id;

        _db.Set<ComplianceDocument>().Add(doc);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, "Document.Uploaded", "ComplianceDocument", doc.Id.ToString(), null, new { doc.Category, doc.OriginalFileName });
        return doc;
    }

    public async Task<ComplianceDocument> VerifyAsync(Guid docId, VerifyDecisionRequest req, string userId)
    {
        var doc = await _db.Set<ComplianceDocument>().FirstOrDefaultAsync(d => d.Id == docId && !d.IsDeleted)
            ?? throw new KeyNotFoundException("Document not found.");

        if (req.Approved)
        {
            doc.VerificationStatus = DocumentVerificationStatus.Verified;
            doc.VerifiedByUserId = userId;
            doc.VerifiedAtUtc = DateTime.UtcNow;
            doc.RejectionReason = null;
        }
        else
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new InvalidOperationException("Rejection reason is required.");
            doc.VerificationStatus = DocumentVerificationStatus.Rejected;
            doc.RejectionReason = req.Reason;
        }

        await _db.SaveChangesAsync();
        await _audit.LogAsync(userId, req.Approved ? "Document.Verified" : "Document.Rejected", "ComplianceDocument", doc.Id.ToString(), null, new { doc.VerificationStatus }, req.Reason);
        return doc;
    }

    public async Task<(Stream Stream, string ContentType, string FileName)> OpenDownloadAsync(Guid docId)
    {
        var doc = await _db.Set<ComplianceDocument>().FirstOrDefaultAsync(d => d.Id == docId && !d.IsDeleted)
            ?? throw new KeyNotFoundException("Document not found.");

        var safeStored = Path.GetFileName(doc.StoredFileName);
        var fullPath = Path.Combine(_storageRoot, safeStored);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Stored document binary not found.");

        return (new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read), doc.ContentType, doc.OriginalFileName);
    }
}

