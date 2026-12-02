using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Services.PredictiveIntelligence;

public sealed class PredictionFactorDto
{
    public string Factor { get; set; } = string.Empty;
    public int ImpactMinutes { get; set; }
    public string Severity { get; set; } = "Info"; // Info, Warning, Critical
}

public class PredictiveIntelligenceService
{
    private readonly QubriqDbContext _db;
    private const string CurrentModelVersion = "baseline-lane-v1";

    public PredictiveIntelligenceService(QubriqDbContext db)
    {
        _db = db;
    }

    public async Task RecordTrackingEventAsync(
        Shipment shipment,
        string newStatus,
        string? location,
        string? description,
        string source,
        long? userId,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;

        if (newStatus == "PickedUp" && !shipment.ActualPickupAtUtc.HasValue)
            shipment.ActualPickupAtUtc = now;

        if (newStatus == "InTransit" && !shipment.ActualDispatchedAtUtc.HasValue)
            shipment.ActualDispatchedAtUtc = now;

        if (newStatus == "Delivered" && !shipment.ActualDeliveredAtUtc.HasValue)
            shipment.ActualDeliveredAtUtc = now;

        _db.ShipmentTrackingEvents.Add(new ShipmentTrackingEvent
        {
            ShipmentId = shipment.Id,
            Status = newStatus,
            Location = location ?? (newStatus == "Delivered" ? shipment.Destination : shipment.Origin),
            Description = description ?? $"Shipment transitioned to {newStatus}",
            Source = source,
            RecordedByUserId = userId,
            EventTimestampUtc = now
        });

        if (newStatus == "Delivered")
        {
            await RecordActualOutcomeAsync(shipment, now, ct);
        }
        else if (newStatus is "Assigned" or "PickedUp" or "InTransit")
        {
            await EvaluateAndSaveShipmentPredictionAsync(shipment, ct);
        }
    }

    public async Task<ShipmentPrediction> EvaluateAndSaveShipmentPredictionAsync(
        Shipment shipment,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var factors = new List<PredictionFactorDto>();

        // 1. Historical completed shipments on the exact same lane (real + background table)
        var realLaneHistory = await _db.Shipments
            .AsNoTracking()
            .Where(s =>
                s.Id != shipment.Id &&
                s.Status == "Delivered" &&
                s.Origin == shipment.Origin &&
                s.Destination == shipment.Destination &&
                s.ActualDispatchedAtUtc.HasValue &&
                s.ActualDeliveredAtUtc.HasValue)
            .OrderByDescending(s => s.ActualDeliveredAtUtc)
            .Take(100)
            .Select(s => new
            {
                DispatchAt = s.ActualDispatchedAtUtc!.Value,
                DeliveredAt = s.ActualDeliveredAtUtc!.Value,
                ExpectedAt = s.ExpectedDeliveryUtc
            })
            .ToListAsync(ct);

        var backgroundLaneHistory = await _db.HistoricalLaneRecords
            .AsNoTracking()
            .Where(h =>
                h.Origin == shipment.Origin &&
                h.Destination == shipment.Destination)
            .OrderByDescending(h => h.DeliveredAtUtc)
            .Take(100)
            .Select(h => new
            {
                DispatchAt = h.DispatchedAtUtc,
                DeliveredAt = h.DeliveredAtUtc,
                ExpectedAt = h.PromisedDeliveryUtc
            })
            .ToListAsync(ct);

        var laneHistory = realLaneHistory
            .Concat(backgroundLaneHistory)
            .Take(100)
            .ToList();

        double baselineTransitHours;
        double historicalLateRate = 0.15;
        decimal confidence;

        if (laneHistory.Count >= 5)
        {
            var durations = laneHistory
                .Select(x => Math.Max(0.5, (x.DeliveredAt - x.DispatchAt).TotalHours))
                .ToList();

            baselineTransitHours = durations.Average();

            var withPromised = laneHistory.Where(x => x.ExpectedAt.HasValue).ToList();
            if (withPromised.Count > 0)
            {
                historicalLateRate = (double)withPromised.Count(x => x.DeliveredAt > x.ExpectedAt!.Value) / withPromised.Count;
            }

            confidence = Math.Min(92m, 55m + laneHistory.Count * 0.75m);
            factors.Add(new PredictionFactorDto
            {
                Factor = $"Lane baseline ({shipment.Origin} to {shipment.Destination}): avg {baselineTransitHours:F1}h across {laneHistory.Count} trips",
                ImpactMinutes = 0,
                Severity = "Info"
            });
        }
        else
        {
            // Fallback when lane has < 5 historical trips
            if (shipment.ExpectedDeliveryUtc.HasValue && shipment.PickupDateUtc.HasValue &&
                shipment.ExpectedDeliveryUtc > shipment.PickupDateUtc)
            {
                baselineTransitHours = (shipment.ExpectedDeliveryUtc.Value - shipment.PickupDateUtc.Value).TotalHours;
            }
            else
            {
                baselineTransitHours = 12.0;
            }

            confidence = 45m;
            factors.Add(new PredictionFactorDto
            {
                Factor = "Limited lane history (<5 trips); using scheduled transit baseline",
                ImpactMinutes = 0,
                Severity = "Info"
            });
        }

        // 2. Dispatch delay calculation
        int dispatchDelayMinutes = 0;
        var referenceStart = shipment.ActualDispatchedAtUtc ?? shipment.ActualPickupAtUtc ?? now;

        if (shipment.PickupDateUtc.HasValue && referenceStart > shipment.PickupDateUtc.Value)
        {
            dispatchDelayMinutes = (int)Math.Round((referenceStart - shipment.PickupDateUtc.Value).TotalMinutes);
            if (dispatchDelayMinutes > 15)
            {
                factors.Add(new PredictionFactorDto
                {
                    Factor = $"Dispatch started {dispatchDelayMinutes} min after scheduled pickup",
                    ImpactMinutes = dispatchDelayMinutes,
                    Severity = dispatchDelayMinutes > 90 ? "Critical" : "Warning"
                });
            }
        }

        // 3. Stagnation / elapsed transit check
        int stagnationPenaltyMinutes = 0;
        var lastEventAt = await _db.ShipmentTrackingEvents
            .AsNoTracking()
            .Where(e => e.ShipmentId == shipment.Id)
            .OrderByDescending(e => e.EventTimestampUtc)
            .Select(e => (DateTime?)e.EventTimestampUtc)
            .FirstOrDefaultAsync(ct) ?? shipment.CreatedAtUtc;

        var hoursSinceLastUpdate = (now - lastEventAt).TotalHours;
        if (shipment.Status is "PickedUp" or "InTransit" && hoursSinceLastUpdate > 4.0)
        {
            stagnationPenaltyMinutes = (int)Math.Round((hoursSinceLastUpdate - 4.0) * 30.0);
            factors.Add(new PredictionFactorDto
            {
                Factor = $"No status update for {hoursSinceLastUpdate:F1}h (expected <= 4h)",
                ImpactMinutes = stagnationPenaltyMinutes,
                Severity = hoursSinceLastUpdate > 8.0 ? "Critical" : "Warning"
            });
        }

        // 4. Cargo / priority adjustments
        int handlingMinutes = 0;
        if (shipment.IsFragile == true)
        {
            handlingMinutes += 25;
            factors.Add(new PredictionFactorDto
            {
                Factor = "Fragile cargo handling buffer (+25m)",
                ImpactMinutes = 25,
                Severity = "Info"
            });
        }

        // 5. Compute Predicted ETA
        var projectedHours = baselineTransitHours;
        if (shipment.ActualDispatchedAtUtc.HasValue)
        {
            var elapsedHours = (now - shipment.ActualDispatchedAtUtc.Value).TotalHours;
            if (elapsedHours > baselineTransitHours * 0.85)
            {
                projectedHours = elapsedHours + Math.Max(1.0, baselineTransitHours * 0.25);
                factors.Add(new PredictionFactorDto
                {
                    Factor = $"Elapsed transit ({elapsedHours:F1}h) nearing/exceeding lane average",
                    ImpactMinutes = (int)Math.Round((projectedHours - baselineTransitHours) * 60),
                    Severity = "Warning"
                });
            }
        }

        var predictedEtaUtc = referenceStart
            .AddHours(projectedHours)
            .AddMinutes(stagnationPenaltyMinutes + handlingMinutes);

        if (predictedEtaUtc < now.AddMinutes(15))
            predictedEtaUtc = now.AddMinutes(15);

        int predictedDelayMinutes = 0;
        if (shipment.ExpectedDeliveryUtc.HasValue)
        {
            predictedDelayMinutes = (int)Math.Round((predictedEtaUtc - shipment.ExpectedDeliveryUtc.Value).TotalMinutes);
        }

        // 6. Compute Delay Probability (0 - 100%)
        double score = (historicalLateRate * 35.0)
            + Math.Min(35.0, Math.Max(0, predictedDelayMinutes) * 0.25)
            + Math.Min(20.0, Math.Max(0, dispatchDelayMinutes) * 0.15)
            + (stagnationPenaltyMinutes > 0 ? 15.0 : 0.0);

        if (string.Equals(shipment.Priority, "High", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(shipment.Priority, "Urgent", StringComparison.OrdinalIgnoreCase))
        {
            score += 5.0;
        }

        var probability = Math.Round((decimal)Math.Clamp(score, 2.0, 99.0), 2);
        var riskLevel = probability >= 61m ? "High" : probability >= 31m ? "Medium" : "Low";

        var prediction = new ShipmentPrediction
        {
            ShipmentId = shipment.Id,
            PromisedDeliveryUtc = shipment.ExpectedDeliveryUtc,
            PredictedEtaUtc = predictedEtaUtc,
            PredictedDelayMinutes = predictedDelayMinutes,
            DelayProbability = probability,
            RiskLevel = riskLevel,
            ConfidenceScore = Math.Round(confidence, 2),
            FactorsJson = JsonSerializer.Serialize(factors),
            ModelVersion = CurrentModelVersion,
            CreatedAtUtc = now
        };

        _db.ShipmentPredictions.Add(prediction);

        // 7. Generate Alert if High Risk or Stagnant (avoid duplicate unacknowledged alerts within 6h)
        if (riskLevel == "High" || stagnationPenaltyMinutes >= 60)
        {
            var recentAlertExists = await _db.PredictionAlerts.AnyAsync(a =>
                a.ShipmentId == shipment.Id &&
                !a.IsAcknowledged &&
                a.CreatedAtUtc >= now.AddHours(-6), ct);

            if (!recentAlertExists)
            {
                var alertType = stagnationPenaltyMinutes >= 60 ? "StagnantShipment" : "DelayRisk";
                _db.PredictionAlerts.Add(new PredictionAlert
                {
                    ShipmentId = shipment.Id,
                    ShipmentPrediction = prediction,
                    AlertType = alertType,
                    Severity = riskLevel == "High" ? "High" : "Medium",
                    Title = alertType == "StagnantShipment"
                        ? $"Stagnant Transit: {shipment.TrackingNumber}"
                        : $"High Delay Risk ({probability:F0}%): {shipment.TrackingNumber}",
                    Message = predictedDelayMinutes > 0
                        ? $"Shipment {shipment.TrackingNumber} ({shipment.Origin} -> {shipment.Destination}) is projected to arrive {predictedDelayMinutes} min late."
                        : $"Shipment {shipment.TrackingNumber} shows elevated delay risk ({probability:F0}%).",
                    RecommendedAction = alertType == "StagnantShipment"
                        ? "Contact assigned driver for immediate location check."
                        : "Review route progress and notify customer of revised ETA.",
                    CreatedAtUtc = now
                });
            }
        }

        return prediction;
    }

    private async Task RecordActualOutcomeAsync(
        Shipment shipment,
        DateTime actualDeliveredAtUtc,
        CancellationToken ct)
    {
        var latestPrediction = await _db.ShipmentPredictions
            .Where(p => p.ShipmentId == shipment.Id)
            .OrderByDescending(p => p.CreatedAtUtc)
            .FirstOrDefaultAsync(ct);

        if (latestPrediction == null) return;

        var alreadyRecorded = await _db.PredictionActuals
            .AnyAsync(a => a.ShipmentPredictionId == latestPrediction.Id, ct);

        if (alreadyRecorded) return;

        var errorMinutes = (int)Math.Round((actualDeliveredAtUtc - latestPrediction.PredictedEtaUtc).TotalMinutes);
        var wasLate = shipment.ExpectedDeliveryUtc.HasValue &&
                      actualDeliveredAtUtc > shipment.ExpectedDeliveryUtc.Value;

        _db.PredictionActuals.Add(new PredictionActual
        {
            ShipmentId = shipment.Id,
            ShipmentPredictionId = latestPrediction.Id,
            ActualDeliveredAtUtc = actualDeliveredAtUtc,
            EtaErrorMinutes = errorMinutes,
            AbsoluteErrorMinutes = Math.Abs(errorMinutes),
            WasActuallyLate = wasLate,
            RecordedAtUtc = actualDeliveredAtUtc
        });
    }
}