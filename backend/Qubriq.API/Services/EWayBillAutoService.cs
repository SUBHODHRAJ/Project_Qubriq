using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Services;

public static class EWayBillAutoService
{
    private static readonly (string Key, double Lat, double Lon)[] HubCoords =
    [
        ("chennai", 13.0827, 80.2707),
        ("bengaluru", 12.9716, 77.5946),
        ("bangalore", 12.9716, 77.5946),
        ("hyderabad", 17.3850, 78.4867),
        ("mumbai", 19.0760, 72.8777),
        ("pune", 18.5204, 73.8567),
        ("delhi", 28.6139, 77.2090),
        ("kolkata", 22.5726, 88.3639),
        ("kochi", 9.9312, 76.2673),
        ("coimbatore", 11.0168, 76.9558),
        ("ahmedabad", 23.0225, 72.5714),
        ("jaipur", 26.9124, 75.7873),
        ("nagpur", 21.1458, 79.0882),
        ("visakhapatnam", 17.6868, 83.2185)
    ];

    private static (double Lat, double Lon)? ResolveCoords(string? place)
    {
        if (string.IsNullOrWhiteSpace(place)) return null;
        var lower = place.ToLowerInvariant();
        foreach (var (key, lat, lon) in HubCoords)
        {
            if (lower.Contains(key)) return (lat, lon);
        }
        return null;
    }

    public static decimal EstimateRoadDistanceKm(string? origin, string? destination)
    {
        var a = ResolveCoords(origin);
        var b = ResolveCoords(destination);
        if (a == null || b == null) return 450m;
        if (string.Equals(origin?.Trim(), destination?.Trim(), StringComparison.OrdinalIgnoreCase))
            return 25m;

        static double ToRad(double deg) => deg * Math.PI / 180.0;
        var dLat = ToRad(b.Value.Lat - a.Value.Lat);
        var dLon = ToRad(b.Value.Lon - a.Value.Lon);
        var h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(ToRad(a.Value.Lat)) * Math.Cos(ToRad(b.Value.Lat)) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        var c = 2 * Math.Atan2(Math.Sqrt(h), Math.Sqrt(1 - h));
        var roadKm = Math.Max(25, Math.Round(6371.0 * c * 1.22));
        return (decimal)roadKm;
    }

    public static async Task<EWayBill?> EnsureForShipmentAsync(
        QubriqDbContext db,
        Shipment shipment,
        Vehicle? vehicle = null,
        Driver? driver = null)
    {
        if (shipment.Status is "Draft" or "Cancelled" or "Rejected")
            return null;

        var existing = await db.EWayBills
            .Where(x => x.ShipmentId == shipment.Id && x.Status != "Cancelled")
            .OrderByDescending(x => x.CreatedAtUtc)
            .FirstOrDefaultAsync();

        if (existing != null)
        {
            var changed = false;
            if (vehicle != null && !string.Equals(existing.VehicleNumber, vehicle.RegistrationNumber, StringComparison.OrdinalIgnoreCase))
            {
                existing.VehicleNumber = vehicle.RegistrationNumber;
                changed = true;
            }
            if (driver != null)
            {
                var expectedTransporter = $"Qubriq Logistics ({driver.FullName})";
                if (!string.Equals(existing.TransporterName, expectedTransporter, StringComparison.Ordinal))
                {
                    existing.TransporterName = expectedTransporter;
                    changed = true;
                }
            }
            if (changed)
            {
                existing.UpdatedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync();
            }
            return existing;
        }

        if (vehicle == null || driver == null)
        {
            var assignment = await db.ShipmentAssignments
                .AsNoTracking()
                .Include(a => a.Vehicle)
                .Include(a => a.Driver)
                .Where(a => a.ShipmentId == shipment.Id && a.ReleasedAtUtc == null &&
                    (a.Status == "Active" || a.Status == "PendingApproval"))
                .OrderByDescending(a => a.Status == "Active")
                .FirstOrDefaultAsync();

            vehicle ??= assignment?.Vehicle;
            driver ??= assignment?.Driver;
        }

        var docDate = shipment.PickupDateUtc ?? shipment.CreatedAtUtc;
        if (docDate == default) docDate = DateTime.UtcNow;

        var distanceKm = EstimateRoadDistanceKm(shipment.Origin, shipment.Destination);
        var validityDays = Math.Max(1, (int)Math.Ceiling(distanceKm / 200m));
        var computedExpiry = docDate.AddDays(validityDays);
        if (shipment.ExpectedDeliveryUtc.HasValue && shipment.ExpectedDeliveryUtc.Value.AddDays(1) > computedExpiry)
            computedExpiry = shipment.ExpectedDeliveryUtc.Value.AddDays(1);

        var billNumber = $"33{docDate:yyMMdd}{shipment.Id:D6}";
        if (await db.EWayBills.AnyAsync(x => x.BillNumber == billNumber))
            billNumber = $"33{DateTime.UtcNow:yyMMdd}{Random.Shared.Next(100000, 999999)}";

        var bill = new EWayBill
        {
            ShipmentId = shipment.Id,
            BillNumber = billNumber,
            DocumentNumber = $"INV-{shipment.TrackingNumber}",
            DocumentDateUtc = docDate,
            ValidUntilUtc = computedExpiry,
            DistanceKm = distanceKm,
            TransporterName = driver != null ? $"Qubriq Logistics ({driver.FullName})" : "Qubriq Logistics Fleet",
            TransporterId = "29AAACQ1234F1Z5",
            VehicleNumber = vehicle?.RegistrationNumber,
            Status = "Active",
            Notes = "Auto-generated on booking confirmation.",
            CreatedAtUtc = DateTime.UtcNow
        };

        db.EWayBills.Add(bill);
        await db.SaveChangesAsync();
        return bill;
    }
}
