namespace Qubriq.API.Models;

public class SupportMessage
{
    public long Id { get; set; }
    public long ConversationId { get; set; }
    public long? CreatedByUserId { get; set; }

    // Incoming, Outgoing
    public string Direction { get; set; } = "Outgoing";

    // Text, Image, Document, System
    public string MessageType { get; set; } = "Text";

    public string Content { get; set; } = string.Empty;

    // Draft, Received, Queued, Sent, Delivered, Read, Failed
    public string DeliveryStatus { get; set; } = "Draft";

    public string? ExternalMessageId { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? SentAtUtc { get; set; }

    public SupportConversation Conversation { get; set; } = null!;
    public User? CreatedByUser { get; set; }
}
