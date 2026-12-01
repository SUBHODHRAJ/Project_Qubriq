namespace Qubriq.API.Models;

public class SupportConversation
{
    public long Id { get; set; }
    public long? CustomerId { get; set; }
    public long? ShipmentId { get; set; }
    public long? AssignedToUserId { get; set; }

    public string ContactName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;

    // Internal, WhatsApp
    public string Channel { get; set; } = "Internal";

    // Open, Pending, Resolved
    public string Status { get; set; } = "Open";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? LastMessageAtUtc { get; set; }

    public Customer? Customer { get; set; }
    public Shipment? Shipment { get; set; }
    public User? AssignedToUser { get; set; }

    public ICollection<SupportMessage> Messages { get; set; }
        = new List<SupportMessage>();
}
