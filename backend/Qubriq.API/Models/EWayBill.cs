namespace Qubriq.API.Models;

public class EWayBill
{
    public long Id { get; set; }

    public long ShipmentId { get; set; }

    public string BillNumber { get; set; } = string.Empty;

    public string? DocumentNumber { get; set; }

    public DateTime DocumentDateUtc { get; set; }

    public DateTime ValidUntilUtc { get; set; }

    public decimal DistanceKm { get; set; }

    public string? TransporterName { get; set; }

    public string? TransporterId { get; set; }

    public string? VehicleNumber { get; set; }

    public string Status { get; set; } = "Active";

    public string? Notes { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAtUtc { get; set; }

    public Shipment Shipment { get; set; } = null!;
}
