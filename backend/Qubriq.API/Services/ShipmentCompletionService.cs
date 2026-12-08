using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;

namespace Qubriq.API.Services;

public static class ShipmentCompletionService
{
    public static async Task CompleteShipmentTransitAsync(
        QubriqDbContext db,
        long shipmentId,
        bool recipientConfirmed = false)
    {
        var now = DateTime.UtcNow;

        var assignments = await db.ShipmentAssignments
            .Where(a => a.ShipmentId == shipmentId &&
                        a.ReleasedAtUtc == null &&
                        (a.Status == "Active" || a.Status == "PendingApproval"))
            .ToListAsync();

        var vehicleIds = new HashSet<long>();
        var driverIds = new HashSet<long>();

        foreach (var assignment in assignments)
        {
            assignment.Status = "Completed";
            assignment.ReleasedAtUtc = now;
            vehicleIds.Add(assignment.VehicleId);
            driverIds.Add(assignment.DriverId);
        }

        // Also check recently completed assignments for this shipment so ConfirmReceipt
        // still frees vehicle/driver if Delivered already closed the assignment row.
        if (vehicleIds.Count == 0 || driverIds.Count == 0)
        {
            var latestAssignment = await db.ShipmentAssignments
                .AsNoTracking()
                .Where(a => a.ShipmentId == shipmentId)
                .OrderByDescending(a => a.AssignedAtUtc)
                .FirstOrDefaultAsync();
            if (latestAssignment != null)
            {
                vehicleIds.Add(latestAssignment.VehicleId);
                driverIds.Add(latestAssignment.DriverId);
            }
        }

        await db.SaveChangesAsync();

        foreach (var vid in vehicleIds)
        {
            var hasOtherActive = await db.ShipmentAssignments.AnyAsync(a =>
                a.VehicleId == vid && a.Status == "Active" && a.ReleasedAtUtc == null);
            if (!hasOtherActive)
            {
                var vehicle = await db.Vehicles.FirstOrDefaultAsync(v => v.Id == vid);
                if (vehicle != null && vehicle.Status == "Assigned")
                    vehicle.Status = "Available";
            }
        }

        foreach (var did in driverIds)
        {
            var hasOtherActive = await db.ShipmentAssignments.AnyAsync(a =>
                a.DriverId == did && a.Status == "Active" && a.ReleasedAtUtc == null);
            if (!hasOtherActive)
            {
                var driver = await db.Drivers.FirstOrDefaultAsync(d => d.Id == did);
                if (driver != null && driver.Status == "Assigned")
                    driver.Status = "Available";
            }
        }

        var routePlans = await db.RoutePlans
            .Where(r => r.ShipmentId == shipmentId && (r.Status == "Planned" || r.Status == "Dispatched"))
            .ToListAsync();
        foreach (var plan in routePlans)
        {
            plan.Status = "Completed";
            plan.UpdatedAtUtc = now;
        }

        var bills = await db.EWayBills
            .Where(b => b.ShipmentId == shipmentId && b.Status == "Active")
            .ToListAsync();
        foreach (var bill in bills)
        {
            bill.Status = "Completed";
            bill.Notes = recipientConfirmed
                ? "Transit completed & confirmed by final recipient."
                : "Transit completed on delivery.";
            bill.UpdatedAtUtc = now;
        }

        await db.SaveChangesAsync();
    }
}
