namespace Qubriq.API.Models;

public class Invoice
{
    public long Id { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public long CustomerId { get; set; }
    public long? ShipmentId { get; set; }

    public DateTime IssueDateUtc { get; set; } = DateTime.UtcNow;
    public DateTime DueDateUtc { get; set; }

    public decimal Subtotal { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal TotalAmount { get; set; }

    public string Status { get; set; } = "Draft";
    public string? Notes { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }

    public Customer Customer { get; set; } = null!;
    public Shipment? Shipment { get; set; }

    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
}
