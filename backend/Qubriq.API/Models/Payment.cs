namespace Qubriq.API.Models;

public class Payment
{
    public long Id { get; set; }
    public long InvoiceId { get; set; }

    public decimal Amount { get; set; }
    public DateTime PaymentDateUtc { get; set; } = DateTime.UtcNow;

    public string PaymentMethod { get; set; } = string.Empty;
    public string? ReferenceNumber { get; set; }

    // Recorded or Voided
    public string Status { get; set; } = "Recorded";

    public long? CreatedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public Invoice Invoice { get; set; } = null!;
}
