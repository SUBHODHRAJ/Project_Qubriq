namespace Qubriq.API.Models;

public class Driver
{
    public long Id { get; set; }

    public long? UserId { get; set; }

    public string FullName { get; set; } = string.Empty;

    public string? Phone { get; set; }

    public string LicenseNumber { get; set; } = string.Empty;

    public DateTime? LicenseExpiryDateUtc { get; set; }

    public long? AssignedVehicleId { get; set; }

    public string Status { get; set; } = "Available";

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAtUtc { get; set; }

    public User? User { get; set; }

    public Vehicle? AssignedVehicle { get; set; }

    public ICollection<ShipmentAssignment> Assignments { get; set; }
        = new List<ShipmentAssignment>();
}