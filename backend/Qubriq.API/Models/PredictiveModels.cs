namespace Qubriq.API.Models;

public class ShipmentTrackingEvent
{
    public long Id { get; set; }

    public long ShipmentId { get; set; }

    public string Status { get; set; } = string.Empty;

    public string? Location { get; set; }

    public decimal? Latitude { get; set; }

    public decimal? Longitude { get; set; }

    public string? Description { get; set; }

    public string Source { get; set; } = "System"; // System, Dispatcher, Driver, Recipient, Seed

    public long? RecordedByUserId { get; set; }

    public DateTime EventTimestampUtc { get; set; } = DateTime.UtcNow;

    public Shipment Shipment { get; set; } = null!;

    public User? RecordedByUser { get; set; }
}

public class ShipmentPrediction
{
    public long Id { get; set; }

    public long ShipmentId { get; set; }

    public DateTime? PromisedDeliveryUtc { get; set; }

    public DateTime PredictedEtaUtc { get; set; }

    public int PredictedDelayMinutes { get; set; }

    public decimal DelayProbability { get; set; } // 0.00 to 100.00

    public string RiskLevel { get; set; } = "Low"; // Low, Medium, High

    public decimal ConfidenceScore { get; set; } // 0.00 to 100.00

    public string? FactorsJson { get; set; } // Structured JSON array of contributing factors

    public string ModelVersion { get; set; } = "baseline-rules-v1";

    public bool IsSyntheticSeed { get; set; } = false;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public Shipment Shipment { get; set; } = null!;

    public ICollection<PredictionAlert> Alerts { get; set; }
        = new List<PredictionAlert>();

    public PredictionActual? Actual { get; set; }
}

public class PredictionAlert
{
    public long Id { get; set; }

    public long ShipmentId { get; set; }

    public long? ShipmentPredictionId { get; set; }

    public string AlertType { get; set; } = "DelayRisk"; // DelayRisk, StagnantShipment, RouteDelay

    public string Severity { get; set; } = "Medium"; // Low, Medium, High

    public string Title { get; set; } = string.Empty;

    public string Message { get; set; } = string.Empty;

    public string? RecommendedAction { get; set; }

    public bool IsAcknowledged { get; set; } = false;

    public long? AcknowledgedByUserId { get; set; }

    public DateTime? AcknowledgedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public Shipment Shipment { get; set; } = null!;

    public ShipmentPrediction? ShipmentPrediction { get; set; }

    public User? AcknowledgedByUser { get; set; }
}

public class PredictionActual
{
    public long Id { get; set; }

    public long ShipmentId { get; set; }

    public long ShipmentPredictionId { get; set; }

    public DateTime ActualDeliveredAtUtc { get; set; }

    public int EtaErrorMinutes { get; set; } // Actual - Predicted (signed)

    public int AbsoluteErrorMinutes { get; set; } // |Actual - Predicted|

    public bool WasActuallyLate { get; set; }

    public DateTime RecordedAtUtc { get; set; } = DateTime.UtcNow;

    public Shipment Shipment { get; set; } = null!;

    public ShipmentPrediction ShipmentPrediction { get; set; } = null!;
}
public class HistoricalLaneRecord
{
    public long Id { get; set; }

    public string Origin { get; set; } = string.Empty;

    public string Destination { get; set; } = string.Empty;

    public DateTime DispatchedAtUtc { get; set; }

    public DateTime DeliveredAtUtc { get; set; }

    public DateTime? PromisedDeliveryUtc { get; set; }

    public decimal? CargoWeightKg { get; set; }

    public bool IsFragile { get; set; }
}