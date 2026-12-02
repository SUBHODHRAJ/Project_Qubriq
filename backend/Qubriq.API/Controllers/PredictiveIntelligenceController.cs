using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Services.PredictiveIntelligence;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/predictive-intelligence")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class PredictiveIntelligenceController : ControllerBase
{
    private readonly QubriqDbContext _db;
    private readonly PredictiveIntelligenceService _predictive;

    public PredictiveIntelligenceController(
        QubriqDbContext db,
        PredictiveIntelligenceService predictive)
    {
        _db = db;
        _predictive = predictive;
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

        if (!await _db.Users.AnyAsync(x => x.Id == id.Value && x.IsActive))
            return false;

        return await _db.UserRoles
            .Where(x => x.UserId == id.Value)
            .Join(_db.RolePermissions, ur => ur.RoleId, rp => rp.RoleId, (_, rp) => rp)
            .AnyAsync(x => x.IsAllowed && x.Permission.Code == permission);
    }

    private static List<PredictionFactorDto> ParseFactors(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new();
        try
        {
            return JsonSerializer.Deserialize<List<PredictionFactorDto>>(json) ?? new();
        }
        catch
        {
            return new();
        }
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        if (!await Allowed("predictions.view"))
            return Forbid();

        var activeShipments = await _db.Shipments
            .AsNoTracking()
            .Where(s => s.Status != "Delivered" && s.Status != "Cancelled" && s.Status != "Rejected")
            .Select(s => new
            {
                s.Id,
                s.TrackingNumber,
                s.Origin,
                s.Destination,
                s.Status,
                s.Priority,
                s.ExpectedDeliveryUtc,
                LatestPrediction = s.Predictions
                    .OrderByDescending(p => p.CreatedAtUtc)
                    .FirstOrDefault()
            })
            .ToListAsync();

        var evaluated = activeShipments.Where(x => x.LatestPrediction != null).ToList();

        var highRisk = evaluated.Count(x => x.LatestPrediction!.RiskLevel == "High");
        var mediumRisk = evaluated.Count(x => x.LatestPrediction!.RiskLevel == "Medium");
        var lowRisk = evaluated.Count(x => x.LatestPrediction!.RiskLevel == "Low");

        var predictedLate = evaluated.Count(x => x.LatestPrediction!.PredictedDelayMinutes > 0);
        var avgDelayMinutes = evaluated.Count > 0
            ? Math.Round(evaluated.Average(x => Math.Max(0, x.LatestPrediction!.PredictedDelayMinutes)), 1)
            : 0;

        var activeAlertsCount = await _db.PredictionAlerts
            .CountAsync(a => !a.IsAcknowledged);

        // 7-day demand forecast based on trailing 28-day day-of-week shipment averages
        // (combines real bookings + background HistoricalLaneRecords so forecasts work cleanly)
        var since28Days = DateTime.UtcNow.Date.AddDays(-28);

        var realRecentDates = await _db.Shipments
            .AsNoTracking()
            .Where(s => s.CreatedAtUtc >= since28Days)
            .Select(s => s.CreatedAtUtc)
            .ToListAsync();

        var backgroundRecentDates = await _db.HistoricalLaneRecords
            .AsNoTracking()
            .Where(h => h.DispatchedAtUtc >= since28Days)
            .Select(h => h.DispatchedAtUtc)
            .ToListAsync();

        var recentShipments = realRecentDates
            .Concat(backgroundRecentDates)
            .ToList();

        var dayOfWeekAvg = Enum.GetValues<DayOfWeek>()
            .ToDictionary(
                dow => dow,
                dow =>
                {
                    var count = recentShipments.Count(d => d.DayOfWeek == dow);
                    return Math.Max(1, (int)Math.Round(count / 4.0));
                });

        var forecast7Days = Enumerable.Range(1, 7)
            .Select(offset =>
            {
                var date = DateTime.UtcNow.Date.AddDays(offset);
                return new
                {
                    date = date.ToString("yyyy-MM-dd"),
                    day = date.ToString("ddd"),
                    expectedShipments = dayOfWeekAvg[date.DayOfWeek]
                };
            })
            .ToList();

        // Top risky lanes from delivered history (real + background HistoricalLaneRecords)
        var realDelivered = await _db.Shipments
            .AsNoTracking()
            .Where(s =>
                s.Status == "Delivered" &&
                s.ActualDispatchedAtUtc.HasValue &&
                s.ActualDeliveredAtUtc.HasValue)
            .Select(s => new
            {
                s.Origin,
                s.Destination,
                DispatchAt = s.ActualDispatchedAtUtc!.Value,
                DeliveredAt = s.ActualDeliveredAtUtc!.Value,
                ExpectedAt = s.ExpectedDeliveryUtc
            })
            .ToListAsync();

        var backgroundDelivered = await _db.HistoricalLaneRecords
            .AsNoTracking()
            .Select(h => new
            {
                h.Origin,
                h.Destination,
                DispatchAt = h.DispatchedAtUtc,
                DeliveredAt = h.DeliveredAtUtc,
                ExpectedAt = h.PromisedDeliveryUtc
            })
            .ToListAsync();

        var deliveredHistory = realDelivered
            .Concat(backgroundDelivered)
            .ToList();

        var routeRisks = deliveredHistory
            .GroupBy(x => new { x.Origin, x.Destination })
            .Select(g =>
            {
                var total = g.Count();
                var avgHours = Math.Round(g.Average(x => (x.DeliveredAt - x.DispatchAt).TotalHours), 1);
                var lateCount = g.Count(x => x.ExpectedAt.HasValue && x.DeliveredAt > x.ExpectedAt.Value);
                var lateRate = total > 0 ? Math.Round((double)lateCount / total * 100, 1) : 0;
                return new
                {
                    lane = $"{g.Key.Origin} -> {g.Key.Destination}",
                    g.Key.Origin,
                    g.Key.Destination,
                    tripCount = total,
                    avgTransitHours = avgHours,
                    lateRatePercent = lateRate,
                    riskLevel = lateRate >= 35 ? "High" : lateRate >= 20 ? "Medium" : "Low"
                };
            })
            .OrderByDescending(x => x.lateRatePercent)
            .Take(6)
            .ToList();

        var alerts = await _db.PredictionAlerts
            .AsNoTracking()
            .Where(a => !a.IsAcknowledged)
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(10)
            .Select(a => new
            {
                a.Id,
                a.ShipmentId,
                trackingNumber = a.Shipment.TrackingNumber,
                a.AlertType,
                a.Severity,
                a.Title,
                a.Message,
                a.RecommendedAction,
                a.CreatedAtUtc
            })
            .ToListAsync();

        var shipmentsList = activeShipments
            .OrderByDescending(x => x.LatestPrediction?.DelayProbability ?? -1m)
            .Select(x => new
            {
                x.Id,
                x.TrackingNumber,
                x.Origin,
                x.Destination,
                x.Status,
                x.Priority,
                x.ExpectedDeliveryUtc,
                prediction = x.LatestPrediction == null ? null : new
                {
                    x.LatestPrediction.Id,
                    x.LatestPrediction.PredictedEtaUtc,
                    x.LatestPrediction.PredictedDelayMinutes,
                    x.LatestPrediction.DelayProbability,
                    x.LatestPrediction.RiskLevel,
                    x.LatestPrediction.ConfidenceScore,
                    factors = ParseFactors(x.LatestPrediction.FactorsJson),
                    x.LatestPrediction.CreatedAtUtc
                }
            })
            .ToList();

        // Model accuracy summary from PredictionActuals
        var actuals = await _db.PredictionActuals
            .AsNoTracking()
            .OrderByDescending(a => a.RecordedAtUtc)
            .Take(200)
            .ToListAsync();

        var meanAbsoluteErrorMinutes = actuals.Count > 0
            ? Math.Round(actuals.Average(a => a.AbsoluteErrorMinutes), 1)
            : 0;

        return Ok(new
        {
            kpis = new
            {
                totalActiveShipments = activeShipments.Count,
                highRiskCount = highRisk,
                mediumRiskCount = mediumRisk,
                lowRiskCount = lowRisk,
                predictedLateCount = predictedLate,
                avgPredictedDelayMinutes = avgDelayMinutes,
                next7DaysExpectedShipments = forecast7Days.Sum(x => x.expectedShipments),
                activeAlertsCount,
                evaluatedActualsCount = actuals.Count,
                meanAbsoluteErrorMinutes
            },
            forecast7Days,
            routeRisks,
            alerts,
            shipments = shipmentsList
        });
    }

    [HttpGet("shipments/{id:long}")]
    public async Task<IActionResult> GetShipmentPredictionDetails(long id)
    {
        if (!await Allowed("predictions.view"))
            return Forbid();

        var shipment = await _db.Shipments
            .AsNoTracking()
            .Where(s => s.Id == id)
            .Select(s => new
            {
                s.Id,
                s.TrackingNumber,
                s.Origin,
                s.Destination,
                s.Status,
                s.Priority,
                s.CreatedAtUtc,
                s.PickupDateUtc,
                s.ActualPickupAtUtc,
                s.ActualDispatchedAtUtc,
                s.ExpectedDeliveryUtc,
                s.ActualDeliveredAtUtc
            })
            .FirstOrDefaultAsync();

        if (shipment == null)
            return NotFound(new { message = "Shipment not found." });

        var predictions = await _db.ShipmentPredictions
            .AsNoTracking()
            .Where(p => p.ShipmentId == id)
            .OrderByDescending(p => p.CreatedAtUtc)
            .Take(15)
            .ToListAsync();

        var trackingEvents = await _db.ShipmentTrackingEvents
            .AsNoTracking()
            .Where(e => e.ShipmentId == id)
            .OrderBy(e => e.EventTimestampUtc)
            .Select(e => new
            {
                e.Id,
                e.Status,
                e.Location,
                e.Description,
                e.Source,
                e.EventTimestampUtc
            })
            .ToListAsync();

        return Ok(new
        {
            shipment,
            predictions = predictions.Select(p => new
            {
                p.Id,
                p.PromisedDeliveryUtc,
                p.PredictedEtaUtc,
                p.PredictedDelayMinutes,
                p.DelayProbability,
                p.RiskLevel,
                p.ConfidenceScore,
                factors = ParseFactors(p.FactorsJson),
                p.ModelVersion,
                p.CreatedAtUtc
            }),
            trackingEvents
        });
    }

    [HttpPost("shipments/{id:long}/predict")]
    public async Task<IActionResult> RunPrediction(long id)
    {
        if (!await Allowed("predictions.run"))
            return Forbid();

        var shipment = await _db.Shipments.FirstOrDefaultAsync(s => s.Id == id);
        if (shipment == null)
            return NotFound(new { message = "Shipment not found." });

        var prediction = await _predictive.EvaluateAndSaveShipmentPredictionAsync(shipment);
        await _db.SaveChangesAsync();

        return Ok(new
        {
            prediction.Id,
            prediction.ShipmentId,
            prediction.PredictedEtaUtc,
            prediction.PredictedDelayMinutes,
            prediction.DelayProbability,
            prediction.RiskLevel,
            prediction.ConfidenceScore,
            factors = ParseFactors(prediction.FactorsJson),
            prediction.CreatedAtUtc
        });
    }

    [HttpPost("evaluate-all")]
    public async Task<IActionResult> EvaluateAllActive()
    {
        if (!await Allowed("predictions.run"))
            return Forbid();

        var activeShipments = await _db.Shipments
            .Where(s => s.Status != "Delivered" && s.Status != "Cancelled" && s.Status != "Rejected")
            .ToListAsync();

        foreach (var shipment in activeShipments)
        {
            await _predictive.EvaluateAndSaveShipmentPredictionAsync(shipment);
        }

        await _db.SaveChangesAsync();

        return Ok(new { evaluatedCount = activeShipments.Count });
    }

    [HttpPost("alerts/{id:long}/acknowledge")]
    public async Task<IActionResult> AcknowledgeAlert(long id)
    {
        if (!await Allowed("alerts.acknowledge"))
            return Forbid();

        var alert = await _db.PredictionAlerts.FirstOrDefaultAsync(a => a.Id == id);
        if (alert == null)
            return NotFound(new { message = "Alert not found." });

        alert.IsAcknowledged = true;
        alert.AcknowledgedByUserId = UserId();
        alert.AcknowledgedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new { alert.Id, alert.IsAcknowledged, alert.AcknowledgedAtUtc });
    }
}