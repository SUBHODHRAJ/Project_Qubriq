namespace Qubriq.API.Models;

public class RoutePlan
{
    public long Id { get; set; }
    public long ShipmentId { get; set; }
    public long? AssignmentId { get; set; }

    public decimal PlannedDistanceKm { get; set; }
    public int EstimatedDurationMinutes { get; set; }

    public DateTime PlannedDepartureUtc { get; set; }
    public DateTime EstimatedArrivalUtc { get; set; }

    public string RouteSource { get; set; } = "ManualEstimate";
    public string Status { get; set; } = "Planned";
    public string? Notes { get; set; }

    public long? CreatedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }

    public Shipment Shipment { get; set; } = null!;
    public ShipmentAssignment? Assignment { get; set; }
}
