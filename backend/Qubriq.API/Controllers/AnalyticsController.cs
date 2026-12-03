using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/analytics")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class AnalyticsController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public AnalyticsController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? GetUserId()
    {
        var value = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> HasPermissionAsync(string code)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return false;

        var active = await _db.Users.AnyAsync(
            x => x.Id == userId.Value && x.IsActive);

        if (!active) return false;

        return await _db.UserRoles
            .Where(x => x.UserId == userId.Value)
            .Join(
                _db.RolePermissions,
                userRole => userRole.RoleId,
                rolePermission => rolePermission.RoleId,
                (_, rolePermission) => rolePermission)
            .AnyAsync(x => x.IsAllowed && x.Permission.Code == code);
    }

    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview()
    {
        if (!await HasPermissionAsync("shipments.read_all"))
            return Forbid();

        var now = DateTime.UtcNow;
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var trendStart = monthStart.AddMonths(-5);

        var shipmentRows = await _db.Shipments
            .AsNoTracking()
            .Select(x => new
            {
                x.Id,
                x.Status,
                x.CreatedAtUtc,
                x.ExpectedDeliveryUtc,
                CustomerName = x.Customer.CompanyName
            })
            .ToListAsync();

        var totalShipments = shipmentRows.Count;
        var delivered = shipmentRows.Count(x => x.Status == "Delivered");
        var active = shipmentRows.Count(x =>
            x.Status == "Assigned" ||
            x.Status == "PickedUp" ||
            x.Status == "InTransit");

        var cancelled = shipmentRows.Count(x => x.Status == "Cancelled");
        var rejected = shipmentRows.Count(x => x.Status == "Rejected");
        var overdue = shipmentRows.Count(x =>
            x.ExpectedDeliveryUtc.HasValue &&
            x.ExpectedDeliveryUtc.Value < now &&
            x.Status != "Delivered" &&
            x.Status != "Cancelled" &&
            x.Status != "Rejected");

        var statusBreakdown = shipmentRows
            .GroupBy(x => x.Status)
            .Select(g => new
            {
                status = g.Key,
                count = g.Count()
            })
            .OrderByDescending(x => x.count)
            .ToList();

        var monthlyShipments = shipmentRows
            .Where(x => x.CreatedAtUtc >= trendStart)
            .GroupBy(x => new
            {
                x.CreatedAtUtc.Year,
                x.CreatedAtUtc.Month
            })
            .ToDictionary(
                g => $"{g.Key.Year}-{g.Key.Month:D2}",
                g => g.Count());

        var shipmentTrend = Enumerable.Range(0, 6)
            .Select(offset => trendStart.AddMonths(offset))
            .Select(date => new
            {
                month = date.ToString("MMM yyyy"),
                count = monthlyShipments.TryGetValue(
                    $"{date.Year}-{date.Month:D2}", out var count) ? count : 0
            })
            .ToList();

        var customerActivity = shipmentRows
            .GroupBy(x => x.CustomerName)
            .Select(g => new
            {
                customer = g.Key,
                shipments = g.Count()
            })
            .OrderByDescending(x => x.shipments)
            .Take(8)
            .ToList();

        var totalCustomers = await _db.Customers.CountAsync();
        var activeCustomers = await _db.Customers.CountAsync(x => x.IsActive);

        var totalVehicles = await _db.Vehicles.CountAsync();
        var availableVehicles = await _db.Vehicles.CountAsync(x =>
            x.Status == "Available" &&
            !_db.ShipmentAssignments.Any(a =>
                a.VehicleId == x.Id && a.Status == "Active" && a.ReleasedAtUtc == null));

        var assignedVehicles = await _db.ShipmentAssignments
            .Where(x => x.Status == "Active" && x.ReleasedAtUtc == null)
            .Select(x => x.VehicleId)
            .Distinct()
            .CountAsync();

        var totalDrivers = await _db.Drivers.CountAsync();
        var availableDrivers = await _db.Drivers.CountAsync(x =>
            x.Status == "Available" &&
            !_db.ShipmentAssignments.Any(a =>
                a.DriverId == x.Id && a.Status == "Active" && a.ReleasedAtUtc == null));

        var activeAssignments = await _db.ShipmentAssignments
            .CountAsync(x => x.Status == "Active" && x.ReleasedAtUtc == null);

        var routePlans = await _db.RoutePlans
            .AsNoTracking()
            .Select(x => new
            {
                x.PlannedDistanceKm,
                x.EstimatedDurationMinutes,
                x.Status
            })
            .ToListAsync();

        var optimizationStats = await _db.OptimizationRuns
            .AsNoTracking()
            .Select(x => new
            {
                x.WeightUtilizationPercent,
                x.VolumeUtilizationPercent,
                x.IsFeasible
            })
            .ToListAsync();

        var ewayBillStats = await _db.EWayBills
            .AsNoTracking()
            .GroupBy(x => x.Status)
            .Select(g => new
            {
                status = g.Key,
                count = g.Count()
            })
            .ToListAsync();

        var disruptionStats = await _db.NetworkDisruptions
            .AsNoTracking()
            .GroupBy(x => x.Severity)
            .Select(g => new
            {
                severity = g.Key,
                count = g.Count()
            })
            .ToListAsync();

        var activeDisruptions = await _db.NetworkDisruptions.CountAsync(x =>
            x.Status == "Active");

        var deliveryProofs = await _db.DeliveryProofs.CountAsync();

        var totalWeightUtilization = optimizationStats
            .Select(x => x.WeightUtilizationPercent)
            .ToList();

        var totalVolumeUtilization = optimizationStats
            .Select(x => x.VolumeUtilizationPercent)
            .ToList();

        return Ok(new
        {
            generatedAtUtc = now,

            shipments = new
            {
                total = totalShipments,
                active,
                delivered,
                cancelled,
                rejected,
                overdue,
                deliveryRatePercent = totalShipments == 0
                    ? 0
                    : Math.Round(delivered * 100.0 / totalShipments, 2),
                statusBreakdown,
                monthlyTrend = shipmentTrend
            },

            customers = new
            {
                total = totalCustomers,
                active = activeCustomers,
                topCustomers = customerActivity
            },

            fleet = new
            {
                totalVehicles,
                availableVehicles,
                assignedVehicles,
                totalDrivers,
                availableDrivers,
                activeAssignments,
                vehicleUtilizationPercent = totalVehicles == 0
                    ? 0
                    : Math.Round(assignedVehicles * 100.0 / totalVehicles, 2)
            },

            routes = new
            {
                total = routePlans.Count,
                planned = routePlans.Count(x => x.Status == "Planned"),
                dispatched = routePlans.Count(x => x.Status == "Dispatched"),
                completed = routePlans.Count(x => x.Status == "Completed"),
                totalDistanceKm = routePlans.Sum(x => x.PlannedDistanceKm),
                averageDistanceKm = routePlans.Count == 0
                    ? 0
                    : Math.Round(routePlans.Average(x => x.PlannedDistanceKm), 2),
                averageDurationMinutes = routePlans.Count == 0
                    ? 0
                    : Math.Round(routePlans.Average(x => x.EstimatedDurationMinutes), 2)
            },

            optimization = new
            {
                totalRuns = optimizationStats.Count,
                feasibleRuns = optimizationStats.Count(x => x.IsFeasible),
                averageWeightUtilizationPercent = totalWeightUtilization.Count == 0
                    ? 0
                    : Math.Round(totalWeightUtilization.Average(), 2),
                averageVolumeUtilizationPercent = totalVolumeUtilization.Count == 0
                    ? 0
                    : Math.Round(totalVolumeUtilization.Average(), 2)
            },

            compliance = new
            {
                totalEWayBills = ewayBillStats.Sum(x => x.count),
                eWayBillStatuses = ewayBillStats,
                deliveryProofs
            },

            disruptions = new
            {
                active = activeDisruptions,
                severityBreakdown = disruptionStats
            }
        });
    }
}

