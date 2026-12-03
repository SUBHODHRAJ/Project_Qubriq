namespace Qubriq.API.Models;

public class NetworkDisruption
{
    public long Id { get; set; }

    public string Title { get; set; } = string.Empty;
    public string DisruptionType { get; set; } = "Other";
    public string Location { get; set; } = string.Empty;
    public string Severity { get; set; } = "Medium";
    public string Description { get; set; } = string.Empty;

    public DateTime StartsAtUtc { get; set; }
    public DateTime? EndsAtUtc { get; set; }

    public string Status { get; set; } = "Active";

    public long? ReportedByUserId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }
    public DateTime? ResolvedAtUtc { get; set; }
}
