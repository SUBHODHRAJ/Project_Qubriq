using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/route-planning")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class RoutePlanningController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public RoutePlanningController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? CurrentUserId()
    {
        var value = User.FindFirstValue("sub")
                    ?? User.FindFirstValue(ClaimTypes.NameIdentifier);

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> IsActiveUser()
    {
        var userId = CurrentUserId();
        return userId.HasValue &&
               await _db.Users.AnyAsync(x => x.Id == userId.Value && x.IsActive);
    }

    private async Task<bool> HasPermission(string permissionCode)
    {
        var userId = CurrentUserId();
        if (!userId.HasValue)
            return false;

        return await (
            from userRole in _db.UserRoles
            join rolePermission in _db.RolePermissions
                on userRole.RoleId equals rolePermission.RoleId
            join permission in _db.Permissions
                on rolePermission.PermissionId equals permission.Id
            where userRole.UserId == userId.Value
                  && rolePermission.IsAllowed
                  && permission.Code == permissionCode
            select userRole.UserId
        ).AnyAsync();
    }

    private async Task<bool> CanManage()
    {
        return await IsActiveUser() &&
               await HasPermission("fleet.assignments.manage");
    }

    private IQueryable<RoutePlan> PlansQuery()
    {
        return _db.RoutePlans
            .Include(x => x.Shipment)
            .Include(x => x.Assignment)
                .ThenInclude(x => x!.Vehicle)
            .Include(x => x.Assignment)
                .ThenInclude(x => x!.Driver);
    }

    private async Task<object> ToResponse(RoutePlan plan)
    {
        var bill = await _db.EWayBills
            .Where(x => x.ShipmentId == plan.ShipmentId && x.Status == "Active")
            .OrderByDescending(x => x.ValidUntilUtc)
            .FirstOrDefaultAsync();

        var now = DateTime.UtcNow;
        var warnings = new List<string>();

        if (bill == null)
        {
            warnings.Add("No active E-Way Bill record is linked to this shipment.");
        }
        else
        {
            if (plan.PlannedDistanceKm > bill.DistanceKm)
                warnings.Add("Planned route distance exceeds the distance recorded on the E-Way Bill. Review the documents.");

            if (bill.ValidUntilUtc < plan.EstimatedArrivalUtc)
                warnings.Add("Estimated arrival is after the recorded E-Way Bill validity date.");

            if (bill.ValidUntilUtc < now)
                warnings.Add("The recorded E-Way Bill has expired.");
        }

        if (plan.Shipment.ExpectedDeliveryUtc.HasValue &&
            plan.EstimatedArrivalUtc > plan.Shipment.ExpectedDeliveryUtc.Value)
        {
            warnings.Add("Estimated arrival exceeds the shipment's expected delivery deadline.");
        }

        return new
        {
            plan.Id,
            plan.ShipmentId,
            plan.AssignmentId,
            trackingNumber = plan.Shipment.TrackingNumber,
            origin = plan.Shipment.Origin,
            destination = plan.Shipment.Destination,
            shipmentStatus = plan.Shipment.Status,
            pickupDateUtc = plan.Shipment.PickupDateUtc,
            expectedDeliveryUtc = plan.Shipment.ExpectedDeliveryUtc,
            driverName = plan.Assignment?.Driver?.FullName,
            vehicleNumber = plan.Assignment?.Vehicle?.RegistrationNumber,
            plan.PlannedDistanceKm,
            plan.EstimatedDurationMinutes,
            plan.PlannedDepartureUtc,
            plan.EstimatedArrivalUtc,
            plan.RouteSource,
            plan.Status,
            plan.Notes,
            plan.CreatedAtUtc,
            plan.UpdatedAtUtc,
            eWayBill = bill == null ? null : new
            {
                bill.Id,
                bill.BillNumber,
                bill.DistanceKm,
                bill.ValidUntilUtc,
                bill.Status
            },
            complianceWarnings = warnings
        };
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        if (!await IsActiveUser())
            return Unauthorized(new { message = "Active user account required." });

        if (!await HasPermission("shipments.read_all"))
            return Forbid();

        var plans = await PlansQuery()
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        var result = new List<object>();
        foreach (var plan in plans)
            result.Add(await ToResponse(plan));

        return Ok(result);
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        if (!await IsActiveUser())
            return Unauthorized(new { message = "Active user account required." });

        if (!await HasPermission("shipments.read_all"))
            return Forbid();

        var plan = await PlansQuery().FirstOrDefaultAsync(x => x.Id == id);
        if (plan == null)
            return NotFound(new { message = "Route plan not found." });

        return Ok(await ToResponse(plan));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] RoutePlanRequest request)
    {
        if (!await CanManage())
            return Forbid();

        if (request.PlannedDistanceKm <= 0 ||
            request.EstimatedDurationMinutes <= 0 ||
            request.PlannedDepartureUtc == default ||
            request.Notes?.Length > 1000)
        {
            return BadRequest(new { message = "Enter a valid route distance, duration, departure date and notes." });
        }

        var shipment = await _db.Shipments
            .FirstOrDefaultAsync(x => x.Id == request.ShipmentId);

        if (shipment == null)
            return NotFound(new { message = "Shipment not found." });

        if (shipment.Status is "Delivered" or "Cancelled")
            return BadRequest(new { message = "A route cannot be planned for a delivered or cancelled shipment." });

        ShipmentAssignment? assignment = null;

        if (request.AssignmentId.HasValue)
        {
            assignment = await _db.ShipmentAssignments
                .Include(x => x.Vehicle)
                .Include(x => x.Driver)
                .FirstOrDefaultAsync(x =>
                    x.Id == request.AssignmentId.Value &&
                    x.ShipmentId == request.ShipmentId &&
                    x.Status == "Active" &&
                    x.ReleasedAtUtc == null);

            if (assignment == null)
                return BadRequest(new { message = "The selected active assignment does not belong to this shipment." });
        }

        var departure = DateTime.SpecifyKind(request.PlannedDepartureUtc, DateTimeKind.Utc);
        if (shipment.PickupDateUtc.HasValue && departure.Date < shipment.PickupDateUtc.Value.Date)
        {
            return BadRequest(new
            {
                message = $"Planned departure ({departure:yyyy-MM-dd}) cannot be earlier than the shipment pickup date ({shipment.PickupDateUtc.Value:yyyy-MM-dd})."
            });
        }

        var arrival = departure.AddMinutes(request.EstimatedDurationMinutes);

        var plan = new RoutePlan
        {
            ShipmentId = request.ShipmentId,
            AssignmentId = request.AssignmentId,
            PlannedDistanceKm = request.PlannedDistanceKm,
            EstimatedDurationMinutes = request.EstimatedDurationMinutes,
            PlannedDepartureUtc = departure,
            EstimatedArrivalUtc = arrival,
            RouteSource = "ManualEstimate",
            Status = "Planned",
            Notes = request.Notes?.Trim(),
            CreatedByUserId = CurrentUserId(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.RoutePlans.Add(plan);
        await _db.SaveChangesAsync();

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "ROUTE_PLAN_CREATED",
            EntityType = "RoutePlan",
            EntityId = plan.Id.ToString(),
            Details = $"Route plan created for shipment {shipment.TrackingNumber}.",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        var saved = await PlansQuery().FirstAsync(x => x.Id == plan.Id);
        return CreatedAtAction(nameof(GetById), new { id = plan.Id }, await ToResponse(saved));
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(long id, [FromBody] RoutePlanRequest request)
    {
        if (!await CanManage())
            return Forbid();

        var plan = await _db.RoutePlans
            .FirstOrDefaultAsync(x => x.Id == id);

        if (plan == null)
            return NotFound(new { message = "Route plan not found." });

        if (plan.Status is "Dispatched" or "Completed" or "Cancelled")
            return BadRequest(new { message = "Dispatched, completed or cancelled route plans cannot be edited." });

        if (request.ShipmentId != plan.ShipmentId ||
            request.PlannedDistanceKm <= 0 ||
            request.EstimatedDurationMinutes <= 0 ||
            request.PlannedDepartureUtc == default ||
            request.Notes?.Length > 1000)
        {
            return BadRequest(new { message = "Invalid route details. The shipment cannot be changed after creation." });
        }

        if (request.AssignmentId.HasValue)
        {
            var validAssignment = await _db.ShipmentAssignments.AnyAsync(x =>
                x.Id == request.AssignmentId.Value &&
                x.ShipmentId == plan.ShipmentId &&
                x.Status == "Active" &&
                x.ReleasedAtUtc == null);

            if (!validAssignment)
                return BadRequest(new { message = "The selected active assignment does not belong to this shipment." });
        }

        var shipment = await _db.Shipments
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == plan.ShipmentId);

        var departure = DateTime.SpecifyKind(request.PlannedDepartureUtc, DateTimeKind.Utc);
        if (shipment?.PickupDateUtc.HasValue == true && departure.Date < shipment.PickupDateUtc.Value.Date)
        {
            return BadRequest(new
            {
                message = $"Planned departure ({departure:yyyy-MM-dd}) cannot be earlier than the shipment pickup date ({shipment.PickupDateUtc.Value:yyyy-MM-dd})."
            });
        }

        plan.AssignmentId = request.AssignmentId;
        plan.PlannedDistanceKm = request.PlannedDistanceKm;
        plan.EstimatedDurationMinutes = request.EstimatedDurationMinutes;
        plan.PlannedDepartureUtc = departure;
        plan.EstimatedArrivalUtc = departure.AddMinutes(request.EstimatedDurationMinutes);
        plan.Notes = request.Notes?.Trim();
        plan.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "ROUTE_PLAN_UPDATED",
            EntityType = "RoutePlan",
            EntityId = plan.Id.ToString(),
            Details = "Route plan details updated.",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        var saved = await PlansQuery().FirstAsync(x => x.Id == id);
        return Ok(await ToResponse(saved));
    }

    [HttpPost("{id:long}/status")]
    public async Task<IActionResult> UpdateStatus(long id, [FromBody] RoutePlanStatusRequest request)
    {
        if (!await CanManage())
            return Forbid();

        var plan = await _db.RoutePlans.FirstOrDefaultAsync(x => x.Id == id);
        if (plan == null)
            return NotFound(new { message = "Route plan not found." });

        var next = request.Status?.Trim();

        var allowedTransition = (plan.Status, next) switch
        {
            ("Planned", "Dispatched") => true,
            ("Planned", "Cancelled") => true,
            ("Dispatched", "Completed") => true,
            ("Dispatched", "Cancelled") => true,
            _ => false
        };

        if (!allowedTransition)
            return BadRequest(new { message = $"Status transition from '{plan.Status}' to '{next}' is not allowed." });

        plan.Status = next!;
        plan.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "ROUTE_PLAN_STATUS_CHANGED",
            EntityType = "RoutePlan",
            EntityId = plan.Id.ToString(),
            Details = $"Route plan status changed to {next}.",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new { plan.Id, plan.Status, plan.UpdatedAtUtc });
    }
}

public class RoutePlanRequest
{
    public long ShipmentId { get; set; }
    public long? AssignmentId { get; set; }
    public decimal PlannedDistanceKm { get; set; }
    public int EstimatedDurationMinutes { get; set; }
    public DateTime PlannedDepartureUtc { get; set; }
    public string? Notes { get; set; }
}

public class RoutePlanStatusRequest
{
    public string? Status { get; set; }
}
