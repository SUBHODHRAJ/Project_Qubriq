namespace Qubriq.API.Models;

public class Expense
{
    public long Id { get; set; }

    public string Category { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public decimal Amount { get; set; }

    public DateTime ExpenseDateUtc { get; set; } = DateTime.UtcNow;

    public string? Vendor { get; set; }
    public string? ReferenceNumber { get; set; }
    public string? Notes { get; set; }

    public long? ShipmentId { get; set; }
    public long? VehicleId { get; set; }
    public long? CreatedByUserId { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }

    public Shipment? Shipment { get; set; }
    public Vehicle? Vehicle { get; set; }
}
