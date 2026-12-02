using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.DTOs.Compliance;
using Qubriq.Models.Compliance;
using Qubriq.Services.Compliance;

namespace Qubriq.Controllers;

[ApiController]
[Route("api/compliance")]
[Authorize]
public class ComplianceController : ControllerBase
{
    private readonly QubriqDbContext _db;
    private readonly IEWayBillService _ewbService;
    private readonly IComplianceEvaluationService _evalService;
    private readonly IComplianceDocumentService _docService;
    private readonly IEWayBillProviderService _providerService;

    public ComplianceController(
        QubriqDbContext db,
        IEWayBillService ewbService,
        IComplianceEvaluationService evalService,
        IComplianceDocumentService docService,
        IEWayBillProviderService providerService)
    {
        _db = db;
        _ewbService = ewbService;
        _evalService = evalService;
        _docService = docService;
        _providerService = providerService;
    }

    private string CurrentUserId => User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.Identity?.Name ?? "unknown";



    [HttpGet("available-shipments")]
    public async Task<IActionResult> GetAvailableShipments()
    {
        var list = await _db.Shipments
            .OrderByDescending(s => s.Id)
            .Select(s => new
            {
                id = (int)s.Id,
                trackingNumber = s.TrackingNumber,
                origin = s.Origin,
                destination = s.Destination,
                status = s.Status
            })
            .ToListAsync();

        return Ok(list);
    }
    [HttpPost("sync-shipments")]
    public async Task<IActionResult> SyncAllShipments()
    {
        var shipmentIds = await _db.Shipments.Select(s => (int)s.Id).ToListAsync();
        foreach (var id in shipmentIds)
        {
            await _evalService.EvaluateShipmentAsync(id, CurrentUserId);
        }
        return Ok(new { syncedCount = shipmentIds.Count });
    }
    [HttpGet("dashboard")]
    public async Task<ActionResult<ComplianceDashboardDto>> GetDashboard()
    {
        var latestEvals = await _db.Set<ComplianceEvaluation>()
            .GroupBy(e => e.ShipmentId)
            .Select(g => g.OrderByDescending(x => x.EvaluatedAtUtc).First())
            .ToListAsync();

        var ewbs = await _db.Set<EWayBill>().Where(e => !e.IsDeleted).ToListAsync();
        var openViolations = await _db.Set<ComplianceViolation>().Where(v => !v.IsResolved).ToListAsync();

        var statusDist = latestEvals
            .GroupBy(e => e.OverallStatus.ToString())
            .ToDictionary(g => g.Key, g => g.Count());

        var violDist = openViolations
            .GroupBy(v => v.ViolationCode)
            .ToDictionary(g => g.Key, g => g.Count());

        return Ok(new ComplianceDashboardDto(
            TotalShipmentsEvaluated: latestEvals.Count,
            CompliantShipments: latestEvals.Count(e => e.OverallStatus == ShipmentComplianceStatus.Compliant),
            NonCompliantShipments: latestEvals.Count(e => e.OverallStatus == ShipmentComplianceStatus.NonCompliant),
            PendingVerification: latestEvals.Count(e => e.OverallStatus == ShipmentComplianceStatus.PendingVerification),
            ActiveEWayBills: ewbs.Count(e => e.Status == EWayBillStatus.Active),
            ExpiringSoonEWayBills: ewbs.Count(e => e.Status == EWayBillStatus.ExpiringSoon),
            ExpiredEWayBills: ewbs.Count(e => e.Status == EWayBillStatus.Expired),
            MissingDocuments: openViolations.Count(v => v.ViolationCode.StartsWith("DOC_") && v.ViolationCode.EndsWith("MISSING")),
            StatusDistribution: statusDist,
            ViolationsByCategory: violDist
        ));
    }

    [HttpGet("shipments")]
    public async Task<IActionResult> GetShipments([FromQuery] string? status, [FromQuery] string? search, [FromQuery] int page = 1, [FromQuery] int pageSize = 25)
    {
        var evalQuery = _db.Set<ComplianceEvaluation>().AsQueryable();
        var latestIds = await evalQuery
            .GroupBy(e => e.ShipmentId)
            .Select(g => g.OrderByDescending(x => x.EvaluatedAtUtc).Select(x => x.Id).First())
            .ToListAsync();

        var query = _db.Set<ComplianceEvaluation>().Where(e => latestIds.Contains(e.Id));

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<ShipmentComplianceStatus>(status, true, out var parsedStatus))
            query = query.Where(e => e.OverallStatus == parsedStatus);

        var total = await query.CountAsync();
        var items = await query
            .OrderByDescending(e => e.EvaluatedAtUtc)
            .Skip((Math.Max(page, 1) - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        var shipmentIds = items.Select(i => i.ShipmentId).ToList();
        var shipmentLookup = await _db.Shipments
            .Where(s => shipmentIds.Contains((int)s.Id))
            .ToDictionaryAsync(s => (int)s.Id);
        var ewbs = await _db.Set<EWayBill>()
            .Where(e => shipmentIds.Contains(e.ShipmentId) && !e.IsDeleted)
            .OrderByDescending(e => e.CreatedAtUtc)
            .ToListAsync();

        var result = items.Select(e =>
        {
            var ewb = ewbs.FirstOrDefault(x => x.ShipmentId == e.ShipmentId);
            shipmentLookup.TryGetValue(e.ShipmentId, out var shp);
            return new
            {
                shipmentId = e.ShipmentId,
                trackingNumber = shp?.TrackingNumber ?? $"SHP-{e.ShipmentId}",
                origin = shp?.Origin ?? ewb?.SupplierState ?? "Origin Hub",
                destination = shp?.Destination ?? ewb?.RecipientState ?? "Destination Hub",
                eWayBillNumber = ewb?.EWayBillNumber,
                eWayBillStatus = ewb?.Status.ToString() ?? EWayBillStatus.NotRegistered.ToString(),
                validUntilUtc = ewb?.ValidUntilUtc,
                vehicleNumber = ewb?.VehicleNumber,
                complianceStatus = e.OverallStatus.ToString(),
                lastVerifiedUtc = e.EvaluatedAtUtc
            };
        });

        if (!string.IsNullOrWhiteSpace(search))
            result = result.Where(r => r.trackingNumber.Contains(search, StringComparison.OrdinalIgnoreCase) || (r.eWayBillNumber?.Contains(search) ?? false));

        return Ok(new { total, page, pageSize, items = result });
    }

    [HttpGet("shipments/{shipmentId:int}")]
    public async Task<IActionResult> GetShipmentDetails(int shipmentId)
    {
        var ewbs = await _ewbService.GetByShipmentAsync(shipmentId);
        var docs = await _db.Set<ComplianceDocument>()
            .Where(d => d.ShipmentId == shipmentId && !d.IsDeleted && d.ReplacedByDocumentId == null)
            .OrderByDescending(d => d.UploadedAtUtc)
            .ToListAsync();
        var latestEval = await _db.Set<ComplianceEvaluation>()
            .Include(e => e.Violations)
            .Where(e => e.ShipmentId == shipmentId)
            .OrderByDescending(e => e.EvaluatedAtUtc)
            .FirstOrDefaultAsync();

        return Ok(new
        {
            shipmentId,
            providerConfigured = _providerService.IsConfigured,
            eWayBills = ewbs,
            documents = docs.Select(d => new { d.Id, category = d.Category.ToString(), d.OriginalFileName, status = d.VerificationStatus.ToString(), d.RejectionReason, d.UploadedAtUtc }),
            evaluation = latestEval
        });
    }

    [HttpPost("shipments/{shipmentId:int}/evaluate")]
    public async Task<IActionResult> EvaluateShipment(int shipmentId)
    {
        var eval = await _evalService.EvaluateShipmentAsync(shipmentId, CurrentUserId);
        return Ok(eval);
    }

    [HttpPost("eway-bills")]
    public async Task<IActionResult> RegisterEWayBill([FromBody] RegisterEWayBillRequest req)
    {
        try
        {
            var created = await _ewbService.RegisterManualAsync(req, CurrentUserId);
            await _evalService.EvaluateShipmentAsync(req.ShipmentId, CurrentUserId);
            return Ok(created);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("eway-bills/{id:guid}/verify")]
    [Authorize(Roles = "Admin,ComplianceOfficer,OperationsDispatcher")]
    public async Task<IActionResult> VerifyEWayBill(Guid id, [FromBody] VerifyDecisionRequest req)
    {
        try
        {
            var updated = await _ewbService.VerifyAsync(id, req, CurrentUserId);
            await _evalService.EvaluateShipmentAsync(updated.ShipmentId, CurrentUserId);
            return Ok(updated);
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("eway-bills/{id:guid}/cancel")]
    [Authorize(Roles = "Admin,ComplianceOfficer")]
    public async Task<IActionResult> CancelEWayBill(Guid id, [FromBody] CancelEWayBillRequest req)
    {
        try
        {
            var updated = await _ewbService.CancelAsync(id, req, CurrentUserId);
            await _evalService.EvaluateShipmentAsync(updated.ShipmentId, CurrentUserId);
            return Ok(updated);
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("documents")]
    [RequestSizeLimit(10_485_760)]
    public async Task<IActionResult> UploadDocument([FromForm] int shipmentId, [FromForm] Guid? ewayBillId, [FromForm] ComplianceDocumentCategory category, IFormFile file)
    {
        if (file == null) return BadRequest(new { message = "File is required." });
        try
        {
            await using var stream = file.OpenReadStream();
            var doc = await _docService.UploadAsync(shipmentId, ewayBillId, category, stream, file.FileName, file.ContentType, file.Length, CurrentUserId);
            await _evalService.EvaluateShipmentAsync(shipmentId, CurrentUserId);
            return Ok(new { doc.Id, doc.ShipmentId, category = doc.Category.ToString(), doc.OriginalFileName, status = doc.VerificationStatus.ToString() });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("documents/{id:guid}/verify")]
    [Authorize(Roles = "Admin,ComplianceOfficer,OperationsDispatcher")]
    public async Task<IActionResult> VerifyDocument(Guid id, [FromBody] VerifyDecisionRequest req)
    {
        try
        {
            var doc = await _docService.VerifyAsync(id, req, CurrentUserId);
            await _evalService.EvaluateShipmentAsync(doc.ShipmentId, CurrentUserId);
            return Ok(new { doc.Id, status = doc.VerificationStatus.ToString(), doc.RejectionReason });
        }
        catch (Exception ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("documents/{id:guid}/download")]
    public async Task<IActionResult> DownloadDocument(Guid id)
    {
        try
        {
            var (stream, contentType, fileName) = await _docService.OpenDownloadAsync(id);
            return File(stream, contentType, fileName);
        }
        catch (Exception ex)
        {
            return NotFound(new { message = ex.Message });
        }
    }

    [HttpGet("alerts")]
    public async Task<IActionResult> GetAlerts()
    {
        var alerts = await _db.Set<ComplianceAlert>()
            .Where(a => !a.IsResolved && !a.IsAcknowledged)
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(100)
            .ToListAsync();
        return Ok(alerts);
    }

    [HttpPatch("alerts/{id:guid}/acknowledge")]
    public async Task<IActionResult> AcknowledgeAlert(Guid id)
    {
        var alert = await _db.Set<ComplianceAlert>().FirstOrDefaultAsync(a => a.Id == id);
        if (alert == null) return NotFound();
        alert.IsAcknowledged = true;
        alert.AcknowledgedByUserId = CurrentUserId;
        await _db.SaveChangesAsync();
        return Ok(alert);
    }

    [HttpGet("audit-logs")]
    [Authorize(Roles = "Admin,ComplianceOfficer")]
    public async Task<IActionResult> GetAuditLogs([FromQuery] int take = 100)
    {
        var logs = await _db.Set<ComplianceAuditLog>()
            .OrderByDescending(l => l.TimestampUtc)
            .Take(Math.Min(take, 500))
            .ToListAsync();
        return Ok(logs);
    }

    [HttpGet("reports/export")]
    [Authorize(Roles = "Admin,ComplianceOfficer")]
    public async Task<IActionResult> ExportCsv()
    {
        var rows = await _db.Set<EWayBill>()
            .Where(e => !e.IsDeleted)
            .OrderByDescending(e => e.CreatedAtUtc)
            .ToListAsync();

        var sb = new StringBuilder();
        sb.AppendLine("ShipmentId,EWayBillNumber,Status,SupplierGstin,RecipientGstin,VehicleNumber,DistanceKm,TotalInvoiceValue,ValidUntilUtc");
        foreach (var r in rows)
        {
            sb.AppendLine($"{r.ShipmentId},{r.EWayBillNumber},{r.Status},{r.SupplierGstin},{r.RecipientGstin},{r.VehicleNumber},{r.ApproximateDistanceKm},{r.TotalInvoiceValue},{r.ValidUntilUtc:O}");
        }
        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv", $"qubriq-compliance-{DateTime.UtcNow:yyyyMMdd}.csv");
    }
}


