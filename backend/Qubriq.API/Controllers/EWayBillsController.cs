using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;
using Qubriq.API.Services;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/compliance/eway-bills")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class EWayBillsController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public EWayBillsController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? CurrentUserId()
    {
        var value = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> IsActiveUser()
    {
        var id = CurrentUserId();

        return id.HasValue &&
            await _db.Users.AnyAsync(x => x.Id == id.Value && x.IsActive);
    }

    private static string EffectiveStatus(EWayBill bill)
    {
        if (bill.Status == "Cancelled") return "Cancelled";
        if (bill.Status == "Completed") return "Completed";
        if (bill.Status == "Draft") return "Draft";

        return bill.ValidUntilUtc < DateTime.UtcNow
            ? "Expired"
            : "Active";
    }

    private async Task EnsureMissingBillsForConfirmedShipmentsAsync()
    {
        var shipmentIdsWithBills = await _db.EWayBills
            .Where(b => b.Status != "Cancelled")
            .Select(b => b.ShipmentId)
            .Distinct()
            .ToListAsync();

        var missing = await _db.Shipments
            .Where(s => !shipmentIdsWithBills.Contains(s.Id) &&
                        s.Status != "Draft" &&
                        s.Status != "Cancelled" &&
                        s.Status != "Rejected")
            .ToListAsync();

        foreach (var shipment in missing)
            await EWayBillAutoService.EnsureForShipmentAsync(_db, shipment);
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        if (!await IsActiveUser()) return Forbid();

        await EnsureMissingBillsForConfirmedShipmentsAsync();

        var bills = await _db.EWayBills
            .AsNoTracking()
            .Include(x => x.Shipment)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        return Ok(bills.Select(x => new
        {
            x.Id,
            x.ShipmentId,
            trackingNumber = x.Shipment.TrackingNumber,
            origin = x.Shipment.Origin,
            destination = x.Shipment.Destination,
            x.BillNumber,
            x.DocumentNumber,
            x.DocumentDateUtc,
            x.ValidUntilUtc,
            x.DistanceKm,
            x.TransporterName,
            x.TransporterId,
            x.VehicleNumber,
            status = EffectiveStatus(x),
            x.Notes,
            x.CreatedAtUtc,
            x.UpdatedAtUtc
        }));
    }

    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary()
    {
        if (!await IsActiveUser()) return Forbid();

        await EnsureMissingBillsForConfirmedShipmentsAsync();

        var bills = await _db.EWayBills
            .AsNoTracking()
            .ToListAsync();

        var now = DateTime.UtcNow;

        return Ok(new
        {
            total = bills.Count,
            active = bills.Count(x =>
                x.Status == "Active" && x.ValidUntilUtc >= now),
            expiringSoon = bills.Count(x =>
                x.Status == "Active" &&
                x.ValidUntilUtc >= now &&
                x.ValidUntilUtc <= now.AddDays(2)),
            expired = bills.Count(x =>
                x.Status == "Active" && x.ValidUntilUtc < now),
            completed = bills.Count(x => x.Status == "Completed"),
            cancelled = bills.Count(x => x.Status == "Cancelled"),
            draft = bills.Count(x => x.Status == "Draft")
        });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        if (!await IsActiveUser()) return Forbid();

        var bill = await _db.EWayBills
            .AsNoTracking()
            .Include(x => x.Shipment)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (bill == null)
            return NotFound(new { message = "E-Way Bill not found." });

        return Ok(new
        {
            bill.Id,
            bill.ShipmentId,
            trackingNumber = bill.Shipment.TrackingNumber,
            bill.BillNumber,
            bill.DocumentNumber,
            bill.DocumentDateUtc,
            bill.ValidUntilUtc,
            bill.DistanceKm,
            bill.TransporterName,
            bill.TransporterId,
            bill.VehicleNumber,
            status = EffectiveStatus(bill),
            bill.Notes,
            bill.CreatedAtUtc,
            bill.UpdatedAtUtc
        });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] EWayBillRequest request)
    {
        if (!await IsActiveUser()) return Forbid();

        var validation = Validate(request);
        if (validation != null)
            return BadRequest(new { message = validation });

        var shipmentExists = await _db.Shipments
            .AnyAsync(x => x.Id == request.ShipmentId);

        if (!shipmentExists)
            return BadRequest(new { message = "Selected shipment does not exist." });

        var billNumber = request.BillNumber.Trim();

        if (await _db.EWayBills.AnyAsync(x => x.BillNumber == billNumber))
            return Conflict(new { message = "An E-Way Bill with this number already exists." });

        var bill = new EWayBill
        {
            ShipmentId = request.ShipmentId,
            BillNumber = billNumber,
            DocumentNumber = request.DocumentNumber?.Trim(),
            DocumentDateUtc = DateTime.SpecifyKind(
                request.DocumentDateUtc, DateTimeKind.Utc),
            ValidUntilUtc = DateTime.SpecifyKind(
                request.ValidUntilUtc, DateTimeKind.Utc),
            DistanceKm = request.DistanceKm,
            TransporterName = request.TransporterName?.Trim(),
            TransporterId = request.TransporterId?.Trim(),
            VehicleNumber = request.VehicleNumber?.Trim().ToUpperInvariant(),
            Status = "Active",
            Notes = request.Notes?.Trim(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.EWayBills.Add(bill);

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "EWAY_BILL_CREATED",
            EntityType = "EWayBill",
            EntityId = bill.BillNumber,
            Details = $"ShipmentId={bill.ShipmentId}; DistanceKm={bill.DistanceKm}; ValidUntilUtc={bill.ValidUntilUtc:O}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById),
            new { id = bill.Id },
            new
            {
                bill.Id,
                bill.BillNumber,
                bill.ShipmentId,
                status = EffectiveStatus(bill),
                message = "E-Way Bill created successfully."
            });
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(
        long id,
        [FromBody] EWayBillRequest request)
    {
        if (!await IsActiveUser()) return Forbid();

        var validation = Validate(request);
        if (validation != null)
            return BadRequest(new { message = validation });

        var bill = await _db.EWayBills
            .FirstOrDefaultAsync(x => x.Id == id);

        if (bill == null)
            return NotFound(new { message = "E-Way Bill not found." });

        if (bill.Status == "Cancelled")
            return Conflict(new { message = "Cancelled bills cannot be edited." });

        var billNumber = request.BillNumber.Trim();

        if (await _db.EWayBills.AnyAsync(x =>
            x.Id != id && x.BillNumber == billNumber))
            return Conflict(new { message = "An E-Way Bill with this number already exists." });

        if (!await _db.Shipments.AnyAsync(x => x.Id == request.ShipmentId))
            return BadRequest(new { message = "Selected shipment does not exist." });

        bill.ShipmentId = request.ShipmentId;
        bill.BillNumber = billNumber;
        bill.DocumentNumber = request.DocumentNumber?.Trim();
        bill.DocumentDateUtc = DateTime.SpecifyKind(
            request.DocumentDateUtc, DateTimeKind.Utc);
        bill.ValidUntilUtc = DateTime.SpecifyKind(
            request.ValidUntilUtc, DateTimeKind.Utc);
        bill.DistanceKm = request.DistanceKm;
        bill.TransporterName = request.TransporterName?.Trim();
        bill.TransporterId = request.TransporterId?.Trim();
        bill.VehicleNumber = request.VehicleNumber?.Trim().ToUpperInvariant();
        bill.Notes = request.Notes?.Trim();
        bill.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "EWAY_BILL_UPDATED",
            EntityType = "EWayBill",
            EntityId = bill.BillNumber,
            Details = $"ShipmentId={bill.ShipmentId}; UpdatedAtUtc={bill.UpdatedAtUtc:O}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            bill.Id,
            bill.BillNumber,
            status = EffectiveStatus(bill),
            message = "E-Way Bill updated successfully."
        });
    }

    [HttpPost("{id:long}/cancel")]
    public async Task<IActionResult> Cancel(long id)
    {
        if (!await IsActiveUser()) return Forbid();

        var bill = await _db.EWayBills
            .FirstOrDefaultAsync(x => x.Id == id);

        if (bill == null)
            return NotFound(new { message = "E-Way Bill not found." });

        if (bill.Status == "Cancelled")
            return Conflict(new { message = "E-Way Bill is already cancelled." });

        bill.Status = "Cancelled";
        bill.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "EWAY_BILL_CANCELLED",
            EntityType = "EWayBill",
            EntityId = bill.BillNumber,
            Details = $"ShipmentId={bill.ShipmentId}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            bill.Id,
            bill.BillNumber,
            status = bill.Status,
            message = "E-Way Bill cancelled."
        });
    }

    private static string? Validate(EWayBillRequest request)
    {
        if (request.ShipmentId <= 0)
            return "A valid shipment is required.";

        if (string.IsNullOrWhiteSpace(request.BillNumber) ||
            request.BillNumber.Trim().Length > 30)
            return "E-Way Bill number is required and must not exceed 30 characters.";

        if (request.DocumentNumber?.Length > 100)
            return "Document number cannot exceed 100 characters.";

        if (request.DistanceKm <= 0 || request.DistanceKm > 100000)
            return "Distance must be greater than zero and within the supported range.";

        if (request.ValidUntilUtc <= request.DocumentDateUtc)
            return "Validity date must be later than the document date.";

        if (request.DocumentDateUtc > DateTime.UtcNow.AddDays(1))
            return "Document date cannot be in the future.";

        if (request.TransporterName?.Length > 200 ||
            request.TransporterId?.Length > 50 ||
            request.VehicleNumber?.Length > 30 ||
            request.Notes?.Length > 1000)
            return "One or more fields exceed the allowed length.";

        return null;
    }
}

public sealed class EWayBillRequest
{
    public long ShipmentId { get; set; }
    public string BillNumber { get; set; } = "";
    public string? DocumentNumber { get; set; }
    public DateTime DocumentDateUtc { get; set; }
    public DateTime ValidUntilUtc { get; set; }
    public decimal DistanceKm { get; set; }
    public string? TransporterName { get; set; }
    public string? TransporterId { get; set; }
    public string? VehicleNumber { get; set; }
    public string? Notes { get; set; }
}
