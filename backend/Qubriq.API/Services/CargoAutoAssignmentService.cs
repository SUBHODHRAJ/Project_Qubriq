using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Services;

public static class CargoAutoAssignmentService
{
    public static bool FitsInsideVehicle(
        decimal length,
        decimal width,
        decimal height,
        decimal vehicleLength,
        decimal vehicleWidth,
        decimal vehicleHeight)
    {
        return
            (length <= vehicleLength && width <= vehicleWidth && height <= vehicleHeight) ||
            (length <= vehicleLength && height <= vehicleWidth && width <= vehicleHeight) ||
            (width <= vehicleLength && length <= vehicleWidth && height <= vehicleHeight) ||
            (width <= vehicleLength && height <= vehicleWidth && length <= vehicleHeight) ||
            (height <= vehicleLength && length <= vehicleWidth && width <= vehicleHeight) ||
            (height <= vehicleLength && width <= vehicleWidth && length <= vehicleHeight);
    }

    public static decimal ShipmentWeight(Shipment s) =>
        s.TotalWeightKg ?? s.Packages.Sum(p => p.WeightKg * p.Quantity);

    public static decimal ShipmentVolumeM3(Shipment s) =>
        s.Packages.Count > 0
            ? s.Packages.Sum(p => (p.LengthCm * p.WidthCm * p.HeightCm * p.Quantity) / 1000000m)
            : (s.LengthCm.HasValue && s.WidthCm.HasValue && s.HeightCm.HasValue
                ? (s.LengthCm.Value * s.WidthCm.Value * s.HeightCm.Value * Math.Max(1, s.PackageCount ?? 1)) / 1000000m
                : 0m);

    public static bool FitsShipment(Shipment s, Vehicle v)
    {
        if (!v.CargoLengthCm.HasValue || !v.CargoWidthCm.HasValue || !v.CargoHeightCm.HasValue)
            return false;

        var vl = v.CargoLengthCm.Value;
        var vw = v.CargoWidthCm.Value;
        var vh = v.CargoHeightCm.Value;

        if (s.Packages.Count > 0)
        {
            return s.Packages.All(p =>
                p.Quantity > 0 && p.LengthCm > 0 && p.WidthCm > 0 && p.HeightCm > 0 &&
                FitsInsideVehicle(p.LengthCm, p.WidthCm, p.HeightCm, vl, vw, vh));
        }

        if (s.LengthCm.HasValue && s.WidthCm.HasValue && s.HeightCm.HasValue &&
            s.LengthCm.Value > 0 && s.WidthCm.Value > 0 && s.HeightCm.Value > 0)
        {
            return FitsInsideVehicle(s.LengthCm.Value, s.WidthCm.Value, s.HeightCm.Value, vl, vw, vh);
        }

        return true;
    }

    public static bool SameHubAndNearbyDate(Shipment a, Shipment b)
    {
        var sameOrigin = string.Equals(a.Origin?.Trim(), b.Origin?.Trim(), StringComparison.OrdinalIgnoreCase);
        var sameDest = string.Equals(a.Destination?.Trim(), b.Destination?.Trim(), StringComparison.OrdinalIgnoreCase);
        if (!sameOrigin || !sameDest) return false;

        var dateA = (a.PickupDateUtc ?? a.ExpectedDeliveryUtc)?.Date;
        var dateB = (b.PickupDateUtc ?? b.ExpectedDeliveryUtc)?.Date;
        if (!dateA.HasValue || !dateB.HasValue) return true;

        return Math.Abs((dateA.Value - dateB.Value).TotalDays) <= 1;
    }

    public static async Task<ShipmentAssignment?> AutoAssignAsync(
        QubriqDbContext db,
        Shipment shipment,
        string initialStatus = "PendingApproval")
    {
        var hasExisting = await db.ShipmentAssignments.AnyAsync(a =>
            a.ShipmentId == shipment.Id &&
            a.ReleasedAtUtc == null &&
            (a.Status == "Active" || a.Status == "PendingApproval"));
        if (hasExisting) return null;

        await db.Entry(shipment).Collection(s => s.Packages).LoadAsync();

        var reqWeight = ShipmentWeight(shipment);
        if (reqWeight <= 0) reqWeight = 1m;
        var reqVolume = ShipmentVolumeM3(shipment);

        var openAssignments = await db.ShipmentAssignments
            .Include(x => x.Shipment).ThenInclude(s => s.Packages)
            .Include(x => x.Vehicle)
            .Include(x => x.Driver)
            .Where(x => x.ReleasedAtUtc == null && (x.Status == "Active" || x.Status == "PendingApproval"))
            .ToListAsync();

        var today = DateTime.UtcNow.Date;

        // 1. Prefer consolidating onto an existing compatible route & nearby-date vehicle
        long? chosenVehicleId = null;
        long? chosenDriverId = null;

        foreach (var group in openAssignments.GroupBy(a => a.VehicleId))
        {
            var sample = group.First();
            var v = sample.Vehicle;
            var d = sample.Driver;

            if (!v.IsActive || v.Status == "Maintenance" || v.Status == "Inactive") continue;
            if (!d.IsActive || d.Status == "OnLeave" || d.Status == "Inactive") continue;
            if (d.LicenseExpiryDateUtc.HasValue && d.LicenseExpiryDateUtc.Value.Date < today) continue;
            if (!group.All(a => SameHubAndNearbyDate(a.Shipment, shipment))) continue;
            if (!FitsShipment(shipment, v)) continue;

            var usedWeight = group.Sum(a => ShipmentWeight(a.Shipment));
            var usedVolume = group.Sum(a => ShipmentVolumeM3(a.Shipment));
            var maxVol = v.CargoLengthCm.HasValue && v.CargoWidthCm.HasValue && v.CargoHeightCm.HasValue
                ? (v.CargoLengthCm.Value * v.CargoWidthCm.Value * v.CargoHeightCm.Value) / 1000000m
                : decimal.MaxValue;

            if (usedWeight + reqWeight <= v.CapacityKg && usedVolume + reqVolume <= maxVol)
            {
                chosenVehicleId = v.Id;
                chosenDriverId = d.Id;
                break;
            }
        }

        // 2. Otherwise select an available vehicle & available driver
        if (!chosenVehicleId.HasValue)
        {
            var busyVehicleIds = openAssignments.Select(a => a.VehicleId).ToHashSet();
            var busyDriverIds = openAssignments.Select(a => a.DriverId).ToHashSet();

            var candidateVehicles = await db.Vehicles
                .Where(x => x.IsActive && x.Status == "Available" && !busyVehicleIds.Contains(x.Id) &&
                            x.CargoLengthCm.HasValue && x.CargoWidthCm.HasValue && x.CargoHeightCm.HasValue)
                .OrderBy(x => x.CapacityKg)
                .ToListAsync();

            var availableDrivers = await db.Drivers
                .Where(x => x.IsActive && x.Status == "Available" && !busyDriverIds.Contains(x.Id) &&
                            (!x.LicenseExpiryDateUtc.HasValue || x.LicenseExpiryDateUtc.Value.Date >= today))
                .OrderBy(x => x.Id)
                .ToListAsync();

            if (availableDrivers.Count > 0)
            {
                foreach (var v in candidateVehicles)
                {
                    if (v.CapacityKg < reqWeight) continue;
                    var maxVol = (v.CargoLengthCm!.Value * v.CargoWidthCm!.Value * v.CargoHeightCm!.Value) / 1000000m;
                    if (reqVolume > maxVol) continue;
                    if (!FitsShipment(shipment, v)) continue;

                    var preferredDriver = availableDrivers.FirstOrDefault(d => d.AssignedVehicleId == v.Id)
                        ?? availableDrivers[0];

                    chosenVehicleId = v.Id;
                    chosenDriverId = preferredDriver.Id;
                    break;
                }
            }
        }

        if (!chosenVehicleId.HasValue || !chosenDriverId.HasValue)
            return null;

        var assignment = new ShipmentAssignment
        {
            ShipmentId = shipment.Id,
            VehicleId = chosenVehicleId.Value,
            DriverId = chosenDriverId.Value,
            AssignedAtUtc = DateTime.UtcNow,
            Status = initialStatus
        };

        db.ShipmentAssignments.Add(assignment);

        if (initialStatus == "Active")
        {
            shipment.Status = "Assigned";
            var vehicle = await db.Vehicles.FirstOrDefaultAsync(x => x.Id == chosenVehicleId.Value);
            var driver = await db.Drivers.FirstOrDefaultAsync(x => x.Id == chosenDriverId.Value);
            if (vehicle != null) vehicle.Status = "Assigned";
            if (driver != null) driver.Status = "Assigned";
        }

        await db.SaveChangesAsync();
        return assignment;
    }
}
