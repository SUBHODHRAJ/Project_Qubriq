using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/predictive-intelligence")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class PredictiveIntelligenceController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public PredictiveIntelligenceController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? UserId()
    {
        var value = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> Allowed(string permission)
    {
        var id = UserId();
        if (!id.HasValue) return false;

        if (!await _db.Users.AnyAsync(x =>
            x.Id == id.Value && x.IsActive))
            return false;

        return await _db.UserRoles
            .Where(x => x.UserId == id.Value)
            .Join(
                _db.RolePermissions,
                ur => ur.RoleId,
                rp => rp.RoleId,
                (_, rp) => rp
            )
            .AnyAsync(x =>
                x.IsAllowed &&
                x.Permission.Code == permission
            );
    }

    [HttpGet]
    public async Task<IActionResult> GetPredictions()
    {
        if (!await Allowed("shipments.read_all"))
            return Forbid();

        var now = DateTime.UtcNow;
        var dueSoon = now.AddHours(24);

        var shipments = await _db.Shipments
            .AsNoTracking()
            .Include(x => x.Assignments)
                .ThenInclude(a => a.Driver)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        var shipmentIds = shipments.Select(x => x.Id).ToList();

        var routePlans = await _db.RoutePlans
            .AsNoTracking()
            .Where(x =>
                shipmentIds.Contains(x.ShipmentId) &&
                (x.Status == "Planned" || x.Status == "Dispatched"))
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        var latestRoutes = routePlans
            .GroupBy(x => x.ShipmentId)
            .ToDictionary(
                x => x.Key,
                x => x.OrderByDescending(p => p.CreatedAtUtc).First()
            );

        var items = shipments.Select(shipment =>
        {
            var status = shipment.Status ?? "Unknown";

            var isTerminal = status.Equals(
                "Delivered",
                StringComparison.OrdinalIgnoreCase
            ) || status.Equals(
                "Cancelled",
                StringComparison.OrdinalIgnoreCase
            ) || status.Equals(
                "Rejected",
                StringComparison.OrdinalIgnoreCase
            );

            var activeAssignment = shipment.Assignments
                .Where(x =>
                    x.ReleasedAtUtc == null &&
                    x.Status.Equals(
                        "Active",
                        StringComparison.OrdinalIgnoreCase
                    ))
                .OrderByDescending(x => x.AssignedAtUtc)
                .FirstOrDefault();

            latestRoutes.TryGetValue(
                shipment.Id,
                out var route
            );

            var reasons = new List<string>();
            var recommendations = new List<string>();
            var score = 0;

            if (!isTerminal && shipment.ExpectedDeliveryUtc.HasValue)
            {
                var expected = shipment.ExpectedDeliveryUtc.Value;

                if (expected < now)
                {
                    score += 60;
                    reasons.Add(
                        $"Expected delivery passed by {Math.Round((now - expected).TotalHours, 1)} hour(s)."
                    );
                    recommendations.Add(
                        "Contact the assigned operations team and update the delivery commitment."
                    );
                }
                else if (expected <= dueSoon)
                {
                    score += 25;
                    reasons.Add(
                        "Expected delivery is within the next 24 hours."
                    );
                    recommendations.Add(
                        "Confirm driver progress and prepare for delivery completion."
                    );
                }
            }

            var operationalStatus =
                status.Equals("Confirmed", StringComparison.OrdinalIgnoreCase) ||
                status.Equals("Assigned", StringComparison.OrdinalIgnoreCase) ||
                status.Equals("PickedUp", StringComparison.OrdinalIgnoreCase) ||
                status.Equals("InTransit", StringComparison.OrdinalIgnoreCase);

            if (!isTerminal && operationalStatus && activeAssignment == null)
            {
                score += 30;
                reasons.Add(
                    "No active vehicle and driver assignment is recorded."
                );
                recommendations.Add(
                    "Assign an available vehicle and driver."
                );
            }

            if (!isTerminal && operationalStatus && route == null)
            {
                score += 15;
                reasons.Add(
                    "No active route plan is recorded."
                );
                recommendations.Add(
                    "Create a route plan with an estimated distance and arrival time."
                );
            }

            if (!isTerminal &&
                route != null &&
                shipment.ExpectedDeliveryUtc.HasValue &&
                route.EstimatedArrivalUtc > shipment.ExpectedDeliveryUtc.Value)
            {
                score += 40;
                reasons.Add(
                    "Planned route arrival is later than the shipment's expected delivery time."
                );
                recommendations.Add(
                    "Review the route estimate and delivery commitment."
                );
            }

            score = Math.Min(score, 100);

            var riskLevel = score >= 60
                ? "Critical"
                : score >= 40
                    ? "High"
                    : score >= 20
                        ? "Medium"
                        : "Low";

            if (isTerminal)
            {
                score = 0;
                riskLevel = "Low";
                reasons.Clear();
                recommendations.Clear();
                reasons.Add("Shipment is in a terminal status.");
            }
            else if (reasons.Count == 0)
            {
                reasons.Add(
                    "No configured delivery, assignment or route risk condition was detected."
                );
                recommendations.Add(
                    "Continue monitoring shipment progress."
                );
            }

            return new
            {
                shipmentId = shipment.Id,
                shipment.TrackingNumber,
                shipment.Origin,
                shipment.Destination,
                shipment.Status,
                shipment.CreatedAtUtc,
                shipment.ExpectedDeliveryUtc,
                shipment.Priority,
                shipment.CargoName,
                riskScore = score,
                riskLevel,
                riskReasons = reasons,
                recommendations,
                hasActiveAssignment = activeAssignment != null,
                driverName = activeAssignment?.Driver?.FullName,
                driverId = activeAssignment?.DriverId,
                vehicleId = activeAssignment?.VehicleId,
                hasRoutePlan = route != null,
                routeEstimatedArrivalUtc = route?.EstimatedArrivalUtc,
                routeStatus = route?.Status,
                assessmentType = "RuleBased",
                assessedAtUtc = now
            };
        })
        .OrderByDescending(x => x.riskScore)
        .ThenBy(x => x.ExpectedDeliveryUtc)
        .ToList();

        var summary = new
        {
            total = items.Count,
            critical = items.Count(x => x.riskLevel == "Critical"),
            high = items.Count(x => x.riskLevel == "High"),
            medium = items.Count(x => x.riskLevel == "Medium"),
            low = items.Count(x => x.riskLevel == "Low"),
            overdue = items.Count(x =>
                x.ExpectedDeliveryUtc.HasValue &&
                x.ExpectedDeliveryUtc.Value < now &&
                !string.Equals(x.Status, "Delivered", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(x.Status, "Cancelled", StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(x.Status, "Rejected", StringComparison.OrdinalIgnoreCase)),
            unassigned = items.Count(x =>
                !x.hasActiveAssignment &&
                (x.Status == "Confirmed" ||
                 x.Status == "Assigned" ||
                 x.Status == "PickedUp" ||
                 x.Status == "InTransit"))
        };

        return Ok(new
        {
            summary,
            assessmentType = "RuleBased",
            generatedAtUtc = now,
            note = "Risk indicators are calculated from recorded shipment, assignment and route data. They are not machine-learning predictions or guaranteed delivery outcomes.",
            items
        });
    }

    [HttpGet("{shipmentId:long}")]
    public async Task<IActionResult> GetShipmentPrediction(long shipmentId)
    {
        if (!await Allowed("shipments.read_all"))
            return Forbid();

        var result = await GetPredictions();

        if (result is not OkObjectResult ok)
            return result;

        if (ok.Value == null)
            return NotFound();

        var property = ok.Value.GetType().GetProperty("items");
        var items = property?.GetValue(ok.Value) as IEnumerable<object>;

        var item = items?.FirstOrDefault(x =>
        {
            var idProperty = x.GetType().GetProperty("shipmentId");
            return idProperty?.GetValue(x) is long id &&
                   id == shipmentId;
        });

        return item == null
            ? NotFound(new { message = "Shipment prediction not found." })
            : Ok(item);
    }
}
