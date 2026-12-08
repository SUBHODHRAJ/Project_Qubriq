using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;
using Qubriq.API.Services;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/fleet")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class FleetController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public FleetController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? UserId()
    {
        var value = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> Allowed(string permission)
    {
        var id = UserId();
        if (!id.HasValue) return false;

        if (!await _db.Users.AnyAsync(x => x.Id == id.Value && x.IsActive))
            return false;

        return await _db.UserRoles
            .Where(x => x.UserId == id.Value)
            .Join(_db.RolePermissions,
                ur => ur.RoleId,
                rp => rp.RoleId,
                (_, rp) => rp)
            .AnyAsync(x => x.IsAllowed && x.Permission.Code == permission);
    }

    // PLANNING COMPATIBILITY

    private static bool FitsInsideVehicle(
        decimal length,
        decimal width,
        decimal height,
        decimal vehicleLength,
        decimal vehicleWidth,
        decimal vehicleHeight)
    {
        // A package may be rotated into any of its six axis-aligned orientations.
        return
            (length <= vehicleLength && width <= vehicleWidth && height <= vehicleHeight) ||
            (length <= vehicleLength && height <= vehicleWidth && width <= vehicleHeight) ||
            (width <= vehicleLength && length <= vehicleWidth && height <= vehicleHeight) ||
            (width <= vehicleLength && height <= vehicleWidth && length <= vehicleHeight) ||
            (height <= vehicleLength && length <= vehicleWidth && width <= vehicleHeight) ||
            (height <= vehicleLength && width <= vehicleWidth && length <= vehicleHeight);
    }

    // VEHICLES

    [HttpGet("vehicles")]
    public async Task<IActionResult> GetVehicles()
    {
        if (!await Allowed("fleet.vehicles.manage")) return Forbid();

        var items = await _db.Vehicles
            .AsNoTracking()
            .OrderBy(x => x.RegistrationNumber)
            .Select(x => new
            {
                x.Id,
                x.RegistrationNumber,
                x.VehicleType,
                x.Manufacturer,
                x.Model,
                x.ManufacturingYear,
                x.CapacityKg,
                x.CargoLengthCm,
                x.CargoWidthCm,
                x.CargoHeightCm,
                cargoVolumeM3 = x.CargoLengthCm.HasValue && x.CargoWidthCm.HasValue && x.CargoHeightCm.HasValue
                    ? Math.Round((x.CargoLengthCm.Value * x.CargoWidthCm.Value * x.CargoHeightCm.Value) / 1000000m, 2)
                    : (decimal?)null,
                x.IsActive,
                x.CreatedAtUtc,
                x.UpdatedAtUtc,
                Status = _db.ShipmentAssignments.Any(a => a.VehicleId == x.Id && a.Status == "Active" && a.ReleasedAtUtc == null) ? "Assigned" : x.Status
            }).ToListAsync();

        return Ok(items);
    }

    [HttpPost("vehicles")]
    public async Task<IActionResult> CreateVehicle(VehicleRequest request)
    {
        if (!await Allowed("fleet.vehicles.manage")) return Forbid();

        if (string.IsNullOrWhiteSpace(request.RegistrationNumber) ||
            string.IsNullOrWhiteSpace(request.VehicleType) ||
            request.RegistrationNumber.Trim().Length > 30 ||
            request.VehicleType.Trim().Length > 80 ||
            request.CapacityKg <= 0 ||
            !request.CargoLengthCm.HasValue ||
            !request.CargoWidthCm.HasValue ||
            !request.CargoHeightCm.HasValue ||
            request.CargoLengthCm.Value <= 0 ||
            request.CargoWidthCm.Value <= 0 ||
            request.CargoHeightCm.Value <= 0)
            return BadRequest(new { message = "Enter valid vehicle details, positive payload capacity and positive cargo dimensions in centimetres." });

        var registration = request.RegistrationNumber.Trim().ToUpperInvariant();

        if (await _db.Vehicles.AnyAsync(x => x.RegistrationNumber == registration))
            return Conflict(new { message = "Registration number already exists." });

        var vehicle = new Vehicle
        {
            RegistrationNumber = registration,
            VehicleType = request.VehicleType.Trim(),
            Manufacturer = request.Manufacturer?.Trim(),
            Model = request.Model?.Trim(),
            ManufacturingYear = request.ManufacturingYear,
            CapacityKg = request.CapacityKg,
            CargoLengthCm = request.CargoLengthCm,
            CargoWidthCm = request.CargoWidthCm,
            CargoHeightCm = request.CargoHeightCm,
            IsActive = request.IsActive ?? true,
            CreatedAtUtc = DateTime.UtcNow,
            Status = "Available"
        };

        _db.Vehicles.Add(vehicle);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetVehicles), new { },
            new { vehicle.Id, vehicle.RegistrationNumber, vehicle.Status });
    }

    [HttpPut("vehicles/{id:long}")]
    public async Task<IActionResult> UpdateVehicle(long id, VehicleRequest request)
    {
        if (!await Allowed("fleet.vehicles.manage")) return Forbid();

        if (string.IsNullOrWhiteSpace(request.RegistrationNumber) ||
            string.IsNullOrWhiteSpace(request.VehicleType) ||
            request.RegistrationNumber.Trim().Length > 30 ||
            request.VehicleType.Trim().Length > 80 ||
            request.CapacityKg <= 0 ||
            !request.CargoLengthCm.HasValue ||
            !request.CargoWidthCm.HasValue ||
            !request.CargoHeightCm.HasValue ||
            request.CargoLengthCm.Value <= 0 ||
            request.CargoWidthCm.Value <= 0 ||
            request.CargoHeightCm.Value <= 0)
        {
            return BadRequest(new { message = "Enter valid vehicle details, positive payload capacity and positive cargo dimensions in centimetres." });
        }

        var vehicle = await _db.Vehicles.FirstOrDefaultAsync(x => x.Id == id);
        if (vehicle == null) return NotFound();

        var registration = request.RegistrationNumber.Trim().ToUpperInvariant();

        if (await _db.Vehicles.AnyAsync(x =>
            x.Id != id && x.RegistrationNumber == registration))
        {
            return Conflict(new { message = "Registration number already exists." });
        }

        vehicle.RegistrationNumber = registration;
        vehicle.VehicleType = request.VehicleType.Trim();
        vehicle.Manufacturer = request.Manufacturer?.Trim();
        vehicle.Model = request.Model?.Trim();
        vehicle.ManufacturingYear = request.ManufacturingYear;
        vehicle.CapacityKg = request.CapacityKg;
        vehicle.CargoLengthCm = request.CargoLengthCm.Value;
        vehicle.CargoWidthCm = request.CargoWidthCm.Value;
        vehicle.CargoHeightCm = request.CargoHeightCm.Value;
        if (request.IsActive.HasValue) vehicle.IsActive = request.IsActive.Value;
        vehicle.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            vehicle.Id,
            vehicle.RegistrationNumber,
            vehicle.VehicleType,
            vehicle.Manufacturer,
            vehicle.Model,
            vehicle.ManufacturingYear,
            vehicle.CapacityKg,
            vehicle.CargoLengthCm,
            vehicle.CargoWidthCm,
            vehicle.CargoHeightCm,
            vehicle.IsActive,
            vehicle.Status
        });
    }

    [HttpPatch("vehicles/{id:long}/status")]
    public async Task<IActionResult> UpdateVehicleStatus(long id, StatusRequest request)
    {
        if (!await Allowed("fleet.vehicles.manage")) return Forbid();

        if (request.Status is not ("Available" or "Maintenance" or "Inactive"))
            return BadRequest(new { message = "Status must be Available, Maintenance or Inactive." });

        var vehicle = await _db.Vehicles.FirstOrDefaultAsync(x => x.Id == id);
        if (vehicle == null) return NotFound();

        var active = await _db.ShipmentAssignments.AnyAsync(
            x => x.VehicleId == id && x.Status == "Active" && x.ReleasedAtUtc == null);

        if (active && request.Status != "Available")
            return Conflict(new { message = "Release the active assignment before changing vehicle status." });

        vehicle.Status = request.Status;
        if (request.Status == "Inactive") vehicle.IsActive = false;
        else if (request.Status == "Available") vehicle.IsActive = true;
        vehicle.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { vehicle.Id, vehicle.Status, vehicle.IsActive });
    }

    [HttpPatch("vehicles/{id:long}/active")]
    public async Task<IActionResult> UpdateVehicleActive(long id, ActiveToggleRequest request)
    {
        if (!await Allowed("fleet.vehicles.manage")) return Forbid();

        var vehicle = await _db.Vehicles.FirstOrDefaultAsync(x => x.Id == id);
        if (vehicle == null) return NotFound();

        if (!request.IsActive)
        {
            var active = await _db.ShipmentAssignments.AnyAsync(
                x => x.VehicleId == id && x.Status == "Active" && x.ReleasedAtUtc == null);
            if (active)
                return Conflict(new { message = "Release the active assignment before deactivating this vehicle." });
            vehicle.Status = "Inactive";
        }
        else if (vehicle.Status == "Inactive")
        {
            vehicle.Status = "Available";
        }

        vehicle.IsActive = request.IsActive;
        vehicle.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { vehicle.Id, vehicle.IsActive, vehicle.Status });
    }

    // DRIVERS

    [HttpGet("drivers")]
    public async Task<IActionResult> GetDrivers()
    {
        if (!await Allowed("fleet.drivers.manage")) return Forbid();

        var items = await _db.Drivers
            .AsNoTracking()
            .Include(x => x.AssignedVehicle)
            .OrderBy(x => x.FullName)
            .Select(x => new
            {
                x.Id,
                x.FullName,
                x.Phone,
                x.LicenseNumber,
                x.LicenseExpiryDateUtc,
                x.AssignedVehicleId,
                assignedVehicleNumber = x.AssignedVehicle != null ? x.AssignedVehicle.RegistrationNumber : null,
                x.IsActive,
                x.CreatedAtUtc,
                x.UpdatedAtUtc,
                Status = _db.ShipmentAssignments.Any(a => a.DriverId == x.Id && a.Status == "Active" && a.ReleasedAtUtc == null) ? "Assigned" : x.Status,
                x.UserId
            }).ToListAsync();

        return Ok(items);
    }

    [HttpPost("drivers")]
    public async Task<IActionResult> CreateDriver(DriverRequest request)
    {
        if (!await Allowed("fleet.drivers.manage")) return Forbid();

        if (string.IsNullOrWhiteSpace(request.FullName) ||
            string.IsNullOrWhiteSpace(request.LicenseNumber) ||
            request.FullName.Trim().Length > 150 ||
            request.LicenseNumber.Trim().Length > 60 ||
            (request.Phone?.Length ?? 0) > 30)
            return BadRequest(new { message = "Enter valid driver name, license number and phone." });

        var license = request.LicenseNumber.Trim().ToUpperInvariant();

        if (await _db.Drivers.AnyAsync(x => x.LicenseNumber == license))
            return Conflict(new { message = "License number already exists." });

        if (request.AssignedVehicleId.HasValue &&
            !await _db.Vehicles.AnyAsync(x => x.Id == request.AssignedVehicleId.Value))
            return BadRequest(new { message = "Selected default vehicle not found." });

        var driver = new Driver
        {
            FullName = request.FullName.Trim(),
            Phone = request.Phone?.Trim(),
            LicenseNumber = license,
            LicenseExpiryDateUtc = request.LicenseExpiryDateUtc.HasValue
                ? DateTime.SpecifyKind(request.LicenseExpiryDateUtc.Value, DateTimeKind.Utc)
                : null,
            AssignedVehicleId = request.AssignedVehicleId,
            IsActive = request.IsActive ?? true,
            CreatedAtUtc = DateTime.UtcNow,
            Status = "Available"
        };

        _db.Drivers.Add(driver);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetDrivers), new { },
            new { driver.Id, driver.FullName, driver.Status });
    }

    [HttpPut("drivers/{id:long}")]
    public async Task<IActionResult> UpdateDriver(long id, DriverRequest request)
    {
        if (!await Allowed("fleet.drivers.manage")) return Forbid();

        if (string.IsNullOrWhiteSpace(request.FullName) ||
            string.IsNullOrWhiteSpace(request.LicenseNumber) ||
            request.FullName.Trim().Length > 150 ||
            request.LicenseNumber.Trim().Length > 60 ||
            (request.Phone?.Length ?? 0) > 30)
            return BadRequest(new { message = "Enter valid driver name, license number and phone." });

        var driver = await _db.Drivers.FirstOrDefaultAsync(x => x.Id == id);
        if (driver == null) return NotFound();

        var license = request.LicenseNumber.Trim().ToUpperInvariant();
        if (await _db.Drivers.AnyAsync(x => x.Id != id && x.LicenseNumber == license))
            return Conflict(new { message = "License number already exists." });

        if (request.AssignedVehicleId.HasValue &&
            !await _db.Vehicles.AnyAsync(x => x.Id == request.AssignedVehicleId.Value))
            return BadRequest(new { message = "Selected default vehicle not found." });

        driver.FullName = request.FullName.Trim();
        driver.Phone = request.Phone?.Trim();
        driver.LicenseNumber = license;
        driver.LicenseExpiryDateUtc = request.LicenseExpiryDateUtc.HasValue
            ? DateTime.SpecifyKind(request.LicenseExpiryDateUtc.Value, DateTimeKind.Utc)
            : null;
        driver.AssignedVehicleId = request.AssignedVehicleId;
        if (request.IsActive.HasValue) driver.IsActive = request.IsActive.Value;
        driver.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new
        {
            driver.Id,
            driver.FullName,
            driver.Phone,
            driver.LicenseNumber,
            driver.LicenseExpiryDateUtc,
            driver.AssignedVehicleId,
            driver.IsActive,
            driver.Status
        });
    }

    [HttpPatch("drivers/{id:long}/active")]
    public async Task<IActionResult> UpdateDriverActive(long id, ActiveToggleRequest request)
    {
        if (!await Allowed("fleet.drivers.manage")) return Forbid();

        var driver = await _db.Drivers.FirstOrDefaultAsync(x => x.Id == id);
        if (driver == null) return NotFound();

        if (!request.IsActive)
        {
            var active = await _db.ShipmentAssignments.AnyAsync(
                x => x.DriverId == id && x.Status == "Active" && x.ReleasedAtUtc == null);
            if (active)
                return Conflict(new { message = "Release the active assignment before deactivating this driver." });
            driver.Status = "Inactive";
        }
        else if (driver.Status == "Inactive")
        {
            driver.Status = "Available";
        }

        driver.IsActive = request.IsActive;
        driver.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { driver.Id, driver.IsActive, driver.Status });
    }

    [HttpPatch("drivers/{id:long}/status")]
    public async Task<IActionResult> UpdateDriverStatus(long id, StatusRequest request)
    {
        if (!await Allowed("fleet.drivers.manage")) return Forbid();

        if (request.Status is not ("Available" or "OnLeave" or "Inactive"))
            return BadRequest(new { message = "Status must be Available, OnLeave or Inactive." });

        var driver = await _db.Drivers.FirstOrDefaultAsync(x => x.Id == id);
        if (driver == null) return NotFound();

        var active = await _db.ShipmentAssignments.AnyAsync(
            x => x.DriverId == id && x.Status == "Active" && x.ReleasedAtUtc == null);

        if (active && request.Status != "Available")
            return Conflict(new { message = "Release the active assignment before changing driver status." });

        driver.Status = request.Status;
        if (request.Status == "Inactive") driver.IsActive = false;
        else if (request.Status == "Available") driver.IsActive = true;
        driver.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { driver.Id, driver.Status, driver.IsActive });
    }

    // ASSIGNMENTS

    [HttpGet("assignments")]
    public async Task<IActionResult> GetAssignments()
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        var items = await _db.ShipmentAssignments
            .AsNoTracking()
            .Include(x => x.Shipment)
                .ThenInclude(x => x.Packages)
            .Include(x => x.Shipment)
                .ThenInclude(x => x.Customer)
            .Include(x => x.Driver)
            .Include(x => x.Vehicle)
            .OrderByDescending(x => x.AssignedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.ShipmentId,
                x.DriverId,
                x.VehicleId,
                trackingNumber = x.Shipment.TrackingNumber,
                customerName = x.Shipment.Customer != null ? x.Shipment.Customer.CompanyName : null,
                cargoName = x.Shipment.CargoName,
                origin = x.Shipment.Origin,
                destination = x.Shipment.Destination,
                pickupDateUtc = x.Shipment.PickupDateUtc,
                expectedDeliveryUtc = x.Shipment.ExpectedDeliveryUtc,
                weightKg = x.Shipment.TotalWeightKg ?? x.Shipment.Packages.Sum(p => p.WeightKg * p.Quantity),
                volumeM3 = x.Shipment.Packages.Any()
                    ? x.Shipment.Packages.Sum(p => (p.LengthCm * p.WidthCm * p.HeightCm * p.Quantity) / 1000000m)
                    : (x.Shipment.LengthCm.HasValue && x.Shipment.WidthCm.HasValue && x.Shipment.HeightCm.HasValue
                        ? (x.Shipment.LengthCm.Value * x.Shipment.WidthCm.Value * x.Shipment.HeightCm.Value * (x.Shipment.PackageCount ?? 1)) / 1000000m
                        : 0m),
                driver = x.Driver.FullName,
                vehicle = x.Vehicle.RegistrationNumber,
                vehicleCapacityKg = x.Vehicle.CapacityKg,
                x.AssignedAtUtc,
                x.ReleasedAtUtc,
                x.Status
            }).ToListAsync();

        return Ok(items);
    }

    [HttpPost("assignments/{id:long}/release")]
    public async Task<IActionResult> ReleaseAssignment(long id)
    {
        if (!await Allowed("fleet.assignments.manage"))
            return Forbid();

        await using var tx = await _db.Database.BeginTransactionAsync(
            IsolationLevel.Serializable);

        var assignment = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (assignment == null)
            return NotFound(new { message = "Assignment not found." });

        if (assignment.Status != "Active" ||
            assignment.ReleasedAtUtc != null)
            return Conflict(new { message = "Assignment is already closed." });

        if (assignment.Shipment.Status != "Assigned")
            return Conflict(new
            {
                message = "Only shipments that have not been picked up can be manually released."
            });

        var releasedAt = DateTime.UtcNow;

        assignment.Status = "Released";
        assignment.ReleasedAtUtc = releasedAt;
        assignment.Shipment.Status = "Confirmed";

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = UserId(),
            Action = "SHIPMENT_ASSIGNMENT_RELEASED",
            EntityType = "Shipment",
            EntityId = assignment.ShipmentId.ToString(),
            Details = $"AssignmentId={assignment.Id}; DriverId={assignment.DriverId}; VehicleId={assignment.VehicleId}",
            CreatedAtUtc = releasedAt
        });

        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(new
        {
            assignment.Id,
            assignment.ShipmentId,
            assignment.DriverId,
            assignment.VehicleId,
            assignment.Status,
            assignment.ReleasedAtUtc,
            shipmentStatus = assignment.Shipment.Status,
            message = "Assignment released successfully."
        });
    }
    [HttpPost("assignments")]
    public async Task<IActionResult> Assign(AssignmentRequest request)
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        if (request.ShipmentId <= 0 || request.DriverId <= 0 || request.VehicleId <= 0)
            return BadRequest(new { message = "Select a shipment, driver and vehicle." });

        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var shipment = await _db.Shipments
            .Include(x => x.Packages)
            .FirstOrDefaultAsync(x => x.Id == request.ShipmentId);

        if (shipment == null) return NotFound(new { message = "Shipment not found." });

        if (shipment.Status != "Confirmed")
            return Conflict(new { message = "Only Confirmed bookings can be assigned." });

        var driver = await _db.Drivers.FirstOrDefaultAsync(x => x.Id == request.DriverId);
        var vehicle = await _db.Vehicles.FirstOrDefaultAsync(x => x.Id == request.VehicleId);

        if (driver == null || vehicle == null)
            return BadRequest(new { message = "Driver or vehicle not found." });

        if (!driver.IsActive || !vehicle.IsActive)
            return Conflict(new { message = "Inactive drivers or vehicles cannot be assigned." });

        if (driver.LicenseExpiryDateUtc.HasValue && driver.LicenseExpiryDateUtc.Value.Date < DateTime.UtcNow.Date)
            return Conflict(new { message = $"Driver {driver.FullName}'s driving licence has expired. Renew licence before assignment." });

        if (driver.Status != "Available" || vehicle.Status != "Available")
            return Conflict(new { message = "Driver and vehicle must both be Available." });

        if (!vehicle.CargoLengthCm.HasValue ||
            !vehicle.CargoWidthCm.HasValue ||
            !vehicle.CargoHeightCm.HasValue ||
            vehicle.CargoLengthCm.Value <= 0 ||
            vehicle.CargoWidthCm.Value <= 0 ||
            vehicle.CargoHeightCm.Value <= 0)
        {
            return Conflict(new
            {
                message = "Vehicle cargo-compartment dimensions are not configured. Update the vehicle before assigning shipments."
            });
        }

        var vehicleLength = vehicle.CargoLengthCm.Value;
        var vehicleWidth = vehicle.CargoWidthCm.Value;
        var vehicleHeight = vehicle.CargoHeightCm.Value;

        if (shipment.Packages.Count > 0)
        {
            foreach (var package in shipment.Packages)
            {
                if (package.Quantity <= 0 ||
                    package.LengthCm <= 0 ||
                    package.WidthCm <= 0 ||
                    package.HeightCm <= 0 ||
                    package.WeightKg < 0)
                {
                    return Conflict(new
                    {
                        message = $"Package '{package.Description}' has invalid quantity, dimensions or weight. Correct the package details before assignment."
                    });
                }

                if (!FitsInsideVehicle(
                    package.LengthCm,
                    package.WidthCm,
                    package.HeightCm,
                    vehicleLength,
                    vehicleWidth,
                    vehicleHeight))
                {
                    return Conflict(new
                    {
                        message = $"Package '{package.Description}' cannot fit inside vehicle {vehicle.RegistrationNumber}, even after rotation."
                    });
                }
            }
        }
        else
        {
            if (!shipment.LengthCm.HasValue ||
                !shipment.WidthCm.HasValue ||
                !shipment.HeightCm.HasValue ||
                shipment.LengthCm.Value <= 0 ||
                shipment.WidthCm.Value <= 0 ||
                shipment.HeightCm.Value <= 0)
            {
                return Conflict(new
                {
                    message = "Shipment dimensions are missing. Add valid cargo length, width and height before assignment."
                });
            }

            if (!FitsInsideVehicle(
                shipment.LengthCm.Value,
                shipment.WidthCm.Value,
                shipment.HeightCm.Value,
                vehicleLength,
                vehicleWidth,
                vehicleHeight))
            {
                return Conflict(new
                {
                    message = "Shipment dimensions exceed the selected vehicle's cargo compartment, even after rotation."
                });
            }
        }

        var packageWeight = shipment.Packages.Count > 0
            ? shipment.Packages.Sum(x => x.WeightKg * x.Quantity)
            : (decimal?)null;

        var requiredWeight = shipment.TotalWeightKg ?? packageWeight;

        if (!requiredWeight.HasValue || requiredWeight.Value <= 0)
        {
            return Conflict(new
            {
                message = "Shipment weight is missing. Add a valid total cargo weight before assignment."
            });
        }

        if (requiredWeight.Value > vehicle.CapacityKg)
        {
            return Conflict(new
            {
                message = $"Shipment weight ({requiredWeight.Value} kg) exceeds vehicle payload capacity ({vehicle.CapacityKg} kg)."
            });
        }

        var vehicleVolumeM3 = (vehicleLength * vehicleWidth * vehicleHeight) / 1000000m;
        var requiredVolumeM3 = shipment.Packages.Count > 0
            ? shipment.Packages.Sum(x => (x.LengthCm * x.WidthCm * x.HeightCm * x.Quantity) / 1000000m)
            : (shipment.LengthCm.HasValue && shipment.WidthCm.HasValue && shipment.HeightCm.HasValue
                ? (shipment.LengthCm.Value * shipment.WidthCm.Value * shipment.HeightCm.Value * Math.Max(1, shipment.PackageCount ?? 1)) / 1000000m
                : 0m);

        if (requiredVolumeM3 > vehicleVolumeM3)
        {
            return Conflict(new
            {
                message = $"Cargo volume ({requiredVolumeM3:F2} m³) exceeds vehicle cargo volume ({vehicleVolumeM3:F2} m³)."
            });
        }

        var shipmentAssigned = await _db.ShipmentAssignments.AnyAsync(
            x => x.ShipmentId == request.ShipmentId && x.Status == "Active" && x.ReleasedAtUtc == null);

        if (shipmentAssigned)
            return Conflict(new { message = "This shipment already has an active assignment." });

        var activeVehicleAssignments = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
                .ThenInclude(x => x.Packages)
            .Where(x => x.VehicleId == request.VehicleId && x.Status == "Active" && x.ReleasedAtUtc == null)
            .ToListAsync();

        var activeDriverAssignments = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
            .Where(x => x.DriverId == request.DriverId && x.Status == "Active" && x.ReleasedAtUtc == null)
            .ToListAsync();

        static bool SameRouteAndDeliveryDate(Shipment a, Shipment b) =>
            string.Equals(a.Origin?.Trim(), b.Origin?.Trim(), StringComparison.OrdinalIgnoreCase) &&
            string.Equals(a.Destination?.Trim(), b.Destination?.Trim(), StringComparison.OrdinalIgnoreCase) &&
            a.ExpectedDeliveryUtc.HasValue &&
            b.ExpectedDeliveryUtc.HasValue &&
            Math.Abs((a.ExpectedDeliveryUtc.Value.Date - b.ExpectedDeliveryUtc.Value.Date).TotalDays) <= 1;

        if (activeVehicleAssignments.Count > 0)
        {
            if (activeVehicleAssignments.Any(a => !SameRouteAndDeliveryDate(a.Shipment, shipment)))
            {
                return Conflict(new
                {
                    message = "Vehicle is already assigned to a different route or delivery date. Consolidation requires matching route and expected delivery date."
                });
            }

            if (activeVehicleAssignments.Any(a => a.DriverId != driver.Id))
            {
                return Conflict(new
                {
                    message = "Consolidated bookings on the same vehicle must use the vehicle's currently assigned driver."
                });
            }
        }

        if (activeDriverAssignments.Count > 0 &&
            activeDriverAssignments.Any(a => a.VehicleId != vehicle.Id || !SameRouteAndDeliveryDate(a.Shipment, shipment)))
        {
            return Conflict(new
            {
                message = "Driver is already assigned to another vehicle, route, or delivery date."
            });
        }

        var usedWeightKg = activeVehicleAssignments.Sum(a =>
            a.Shipment.TotalWeightKg ?? a.Shipment.Packages.Sum(p => p.WeightKg * p.Quantity));

        if (usedWeightKg + requiredWeight.Value > vehicle.CapacityKg)
        {
            return Conflict(new
            {
                message = $"Combined cargo weight ({usedWeightKg + requiredWeight.Value:F2} kg) exceeds vehicle payload capacity ({vehicle.CapacityKg:F2} kg)."
            });
        }

        var usedVolumeM3 = activeVehicleAssignments.Sum(a =>
            a.Shipment.Packages.Count > 0
                ? a.Shipment.Packages.Sum(p => (p.LengthCm * p.WidthCm * p.HeightCm * p.Quantity) / 1000000m)
                : (a.Shipment.LengthCm.HasValue && a.Shipment.WidthCm.HasValue && a.Shipment.HeightCm.HasValue
                    ? (a.Shipment.LengthCm.Value * a.Shipment.WidthCm.Value * a.Shipment.HeightCm.Value * Math.Max(1, a.Shipment.PackageCount ?? 1)) / 1000000m
                    : 0m));

        if (usedVolumeM3 + requiredVolumeM3 > vehicleVolumeM3)
        {
            return Conflict(new
            {
                message = $"Combined cargo volume ({usedVolumeM3 + requiredVolumeM3:F2} m³) exceeds vehicle cargo volume ({vehicleVolumeM3:F2} m³)."
            });
        }

        var assignment = new ShipmentAssignment
        {
            ShipmentId = shipment.Id,
            DriverId = driver.Id,
            VehicleId = vehicle.Id,
            AssignedAtUtc = DateTime.UtcNow,
            Status = "Active"
        };

        _db.ShipmentAssignments.Add(assignment);
        shipment.Status = "Assigned";

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = UserId(),
            Action = "SHIPMENT_DRIVER_ASSIGNED",
            EntityType = "Shipment",
            EntityId = shipment.Id.ToString(),
            Details = $"DriverId={driver.Id}; VehicleId={vehicle.Id}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(new
        {
            assignment.Id,
            assignment.ShipmentId,
            assignment.DriverId,
            assignment.VehicleId,
            shipment.Status
        });
    }

    [HttpPost("assignments/auto-consolidate")]
    public async Task<IActionResult> AutoConsolidate()
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable);

        var confirmed = await _db.Shipments
            .Include(x => x.Packages)
            .Where(x => x.Status == "Confirmed")
            .OrderBy(x => x.ExpectedDeliveryUtc)
            .ThenBy(x => x.Origin)
            .ThenBy(x => x.Destination)
            .ToListAsync();

        if (confirmed.Count == 0)
            return Ok(new { assignedCount = 0, consolidatedGroups = 0, message = "No confirmed bookings available to consolidate." });

        var activeAssignments = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
                .ThenInclude(x => x.Packages)
            .Include(x => x.Vehicle)
            .Include(x => x.Driver)
            .Where(x => x.Status == "Active" && x.ReleasedAtUtc == null)
            .ToListAsync();

        var vehicles = await _db.Vehicles
            .Where(x => x.IsActive && x.Status == "Available" &&
                        x.CargoLengthCm.HasValue && x.CargoWidthCm.HasValue && x.CargoHeightCm.HasValue)
            .OrderBy(x => x.CapacityKg)
            .ToListAsync();

        var today = DateTime.UtcNow.Date;
        var drivers = await _db.Drivers
            .Where(x => x.IsActive && x.Status == "Available" &&
                        (!x.LicenseExpiryDateUtc.HasValue || x.LicenseExpiryDateUtc.Value.Date >= today))
            .OrderBy(x => x.Id)
            .ToListAsync();

        var busyVehicleIds = activeAssignments.Select(a => a.VehicleId).ToHashSet();
        var busyDriverIds = activeAssignments.Select(a => a.DriverId).ToHashSet();

        static decimal ShipmentWeight(Shipment s) =>
            s.TotalWeightKg ?? s.Packages.Sum(p => p.WeightKg * p.Quantity);

        static decimal ShipmentVolume(Shipment s) =>
            s.Packages.Count > 0
                ? s.Packages.Sum(p => (p.LengthCm * p.WidthCm * p.HeightCm * p.Quantity) / 1000000m)
                : (s.LengthCm.HasValue && s.WidthCm.HasValue && s.HeightCm.HasValue
                    ? (s.LengthCm.Value * s.WidthCm.Value * s.HeightCm.Value * Math.Max(1, s.PackageCount ?? 1)) / 1000000m
                    : 0m);

        static bool FitsShipment(Shipment s, Vehicle v)
        {
            var vl = v.CargoLengthCm!.Value;
            var vw = v.CargoWidthCm!.Value;
            var vh = v.CargoHeightCm!.Value;
            if (s.Packages.Count > 0)
            {
                return s.Packages.All(p =>
                    p.Quantity > 0 && p.LengthCm > 0 && p.WidthCm > 0 && p.HeightCm > 0 &&
                    FitsInsideVehicle(p.LengthCm, p.WidthCm, p.HeightCm, vl, vw, vh));
            }
            return s.LengthCm.HasValue && s.WidthCm.HasValue && s.HeightCm.HasValue &&
                   s.LengthCm.Value > 0 && s.WidthCm.Value > 0 && s.HeightCm.Value > 0 &&
                   FitsInsideVehicle(s.LengthCm.Value, s.WidthCm.Value, s.HeightCm.Value, vl, vw, vh);
        }

        static bool SameHubAndNearbyDate(Shipment a, Shipment b) =>
            string.Equals(a.Origin?.Trim(), b.Origin?.Trim(), StringComparison.OrdinalIgnoreCase) &&
            string.Equals(a.Destination?.Trim(), b.Destination?.Trim(), StringComparison.OrdinalIgnoreCase) &&
            a.ExpectedDeliveryUtc.HasValue &&
            b.ExpectedDeliveryUtc.HasValue &&
            Math.Abs((a.ExpectedDeliveryUtc.Value.Date - b.ExpectedDeliveryUtc.Value.Date).TotalDays) <= 1;

        var created = new List<object>();
        var usedVehiclePool = new HashSet<long>();

        foreach (var shipment in confirmed)
        {
            var reqWeight = ShipmentWeight(shipment);
            var reqVolume = ShipmentVolume(shipment);
            if (reqWeight <= 0) continue;

            // 1. Try existing active cluster on same hub route & within +-1 day
            ShipmentAssignment? matchedCluster = null;
            foreach (var group in activeAssignments.GroupBy(a => a.VehicleId))
            {
                var sample = group.First();
                if (!sample.Vehicle.IsActive || sample.Vehicle.Status != "Available" ||
                    !sample.Driver.IsActive || sample.Driver.Status != "Available")
                    continue;

                if (!group.All(a => SameHubAndNearbyDate(a.Shipment, shipment)))
                    continue;

                var vLen = sample.Vehicle.CargoLengthCm ?? 0m;
                var vWid = sample.Vehicle.CargoWidthCm ?? 0m;
                var vHgt = sample.Vehicle.CargoHeightCm ?? 0m;
                if (vLen <= 0 || vWid <= 0 || vHgt <= 0 || !FitsShipment(shipment, sample.Vehicle))
                    continue;

                var usedW = group.Sum(a => ShipmentWeight(a.Shipment));
                var usedV = group.Sum(a => ShipmentVolume(a.Shipment));
                var vVol = (vLen * vWid * vHgt) / 1000000m;

                if (usedW + reqWeight <= sample.Vehicle.CapacityKg && usedV + reqVolume <= vVol)
                {
                    matchedCluster = sample;
                    break;
                }
            }

            long targetVehicleId;
            long targetDriverId;

            if (matchedCluster != null)
            {
                targetVehicleId = matchedCluster.VehicleId;
                targetDriverId = matchedCluster.DriverId;
            }
            else
            {
                var freeVehicle = vehicles.FirstOrDefault(v =>
                    !busyVehicleIds.Contains(v.Id) &&
                    v.CapacityKg >= reqWeight &&
                    ((v.CargoLengthCm!.Value * v.CargoWidthCm!.Value * v.CargoHeightCm!.Value) / 1000000m) >= reqVolume &&
                    FitsShipment(shipment, v));

                var freeDriver = drivers.FirstOrDefault(d => !busyDriverIds.Contains(d.Id));
                if (freeVehicle == null || freeDriver == null)
                    continue;

                targetVehicleId = freeVehicle.Id;
                targetDriverId = freeDriver.Id;
                busyVehicleIds.Add(targetVehicleId);
                busyDriverIds.Add(targetDriverId);
            }

            var newAssignment = new ShipmentAssignment
            {
                ShipmentId = shipment.Id,
                VehicleId = targetVehicleId,
                DriverId = targetDriverId,
                AssignedAtUtc = DateTime.UtcNow,
                Status = "Active",
                Shipment = shipment,
                Vehicle = vehicles.FirstOrDefault(v => v.Id == targetVehicleId) ?? activeAssignments.First(a => a.VehicleId == targetVehicleId).Vehicle,
                Driver = drivers.FirstOrDefault(d => d.Id == targetDriverId) ?? activeAssignments.First(a => a.DriverId == targetDriverId).Driver
            };

            _db.ShipmentAssignments.Add(newAssignment);
            shipment.Status = "Assigned";
            activeAssignments.Add(newAssignment);
            usedVehiclePool.Add(targetVehicleId);

            _db.AuditLogs.Add(new AuditLog
            {
                UserId = UserId(),
                Action = "SHIPMENT_AUTO_CONSOLIDATED",
                EntityType = "Shipment",
                EntityId = shipment.Id.ToString(),
                Details = $"Auto-assigned VehicleId={targetVehicleId}; DriverId={targetDriverId}; Route={shipment.Origin}->{shipment.Destination}",
                CreatedAtUtc = DateTime.UtcNow
            });

            created.Add(new
            {
                shipmentId = shipment.Id,
                trackingNumber = shipment.TrackingNumber,
                vehicleId = targetVehicleId,
                driverId = targetDriverId
            });
        }

        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(new
        {
            assignedCount = created.Count,
            consolidatedGroups = usedVehiclePool.Count,
            assignments = created,
            message = created.Count > 0
                ? $"Auto-assigned {created.Count} shipment(s) across {usedVehiclePool.Count} consolidated vehicle route(s)."
                : "No eligible confirmed bookings matched available capacity."
        });
    }

    [HttpPost("assignments/auto-assign-pending")]
    public async Task<IActionResult> AutoAssignPending()
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        var confirmed = await _db.Shipments
            .Include(x => x.Packages)
            .Where(x => x.Status == "Confirmed")
            .OrderBy(x => x.PickupDateUtc ?? x.ExpectedDeliveryUtc ?? x.CreatedAtUtc)
            .ToListAsync();

        var createdCount = 0;
        foreach (var shipment in confirmed)
        {
            var assigned = await CargoAutoAssignmentService.AutoAssignAsync(_db, shipment, "PendingApproval");
            if (assigned != null) createdCount++;
        }

        return Ok(new
        {
            assignedCount = createdCount,
            message = createdCount > 0
                ? $"Auto-assigned {createdCount} booking(s) for dispatcher approval."
                : "No unassigned confirmed bookings found or no capacity available."
        });
    }

    [HttpPost("assignments/{id:long}/approve")]
    public async Task<IActionResult> ApproveAssignment(long id)
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        var assignment = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
            .Include(x => x.Vehicle)
            .Include(x => x.Driver)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (assignment == null)
            return NotFound(new { message = "Assignment not found." });

        if (assignment.Status != "PendingApproval" || assignment.ReleasedAtUtc != null)
            return Conflict(new { message = "Only pending assignments can be approved." });

        assignment.Status = "Active";
        assignment.Shipment.Status = "Assigned";
        assignment.Vehicle.Status = "Assigned";
        assignment.Driver.Status = "Assigned";

        await _db.SaveChangesAsync();
        await EWayBillAutoService.EnsureForShipmentAsync(_db, assignment.Shipment, assignment.Vehicle, assignment.Driver);

        return Ok(new
        {
            assignment.Id,
            assignment.Status,
            message = $"Approved cargo assignment for {assignment.Shipment.TrackingNumber} on {assignment.Vehicle.RegistrationNumber}."
        });
    }

    [HttpPost("assignments/{id:long}/reject")]
    public async Task<IActionResult> RejectAssignment(long id)
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        var assignment = await _db.ShipmentAssignments
            .Include(x => x.Shipment)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (assignment == null)
            return NotFound(new { message = "Assignment not found." });

        if (assignment.Status != "PendingApproval" || assignment.ReleasedAtUtc != null)
            return Conflict(new { message = "Only pending assignments can be rejected." });

        assignment.Status = "Rejected";
        assignment.ReleasedAtUtc = DateTime.UtcNow;
        if (assignment.Shipment.Status == "Assigned")
            assignment.Shipment.Status = "Confirmed";

        await _db.SaveChangesAsync();

        return Ok(new { message = $"Rejected pending assignment for {assignment.Shipment.TrackingNumber}." });
    }

    [HttpPost("assignments/merge")]
    public async Task<IActionResult> MergeCargoAssignment([FromBody] MergeAssignmentRequest request)
    {
        if (!await Allowed("fleet.assignments.manage")) return Forbid();

        var source = await _db.ShipmentAssignments
            .Include(x => x.Shipment).ThenInclude(s => s.Packages)
            .Include(x => x.Vehicle)
            .Include(x => x.Driver)
            .FirstOrDefaultAsync(x => x.Id == request.SourceAssignmentId && x.ReleasedAtUtc == null &&
                (x.Status == "PendingApproval" || x.Status == "Active"));

        if (source == null)
            return NotFound(new { message = "Source assignment not found or already closed." });

        var targetVehicle = await _db.Vehicles
            .FirstOrDefaultAsync(x => x.Id == request.TargetVehicleId && x.IsActive &&
                x.Status != "Maintenance" && x.Status != "Inactive");

        if (targetVehicle == null)
            return BadRequest(new { message = "Target vehicle is not active or available." });

        var existingOnTarget = await _db.ShipmentAssignments
            .Include(x => x.Shipment).ThenInclude(s => s.Packages)
            .Include(x => x.Driver)
            .Where(x => x.VehicleId == targetVehicle.Id && x.Id != source.Id &&
                x.ReleasedAtUtc == null && (x.Status == "Active" || x.Status == "PendingApproval"))
            .ToListAsync();

        var reqWeight = CargoAutoAssignmentService.ShipmentWeight(source.Shipment);
        var usedWeight = existingOnTarget.Sum(x => CargoAutoAssignmentService.ShipmentWeight(x.Shipment));
        if (usedWeight + reqWeight > targetVehicle.CapacityKg)
            return BadRequest(new { message = $"Target vehicle {targetVehicle.RegistrationNumber} lacks payload capacity ({targetVehicle.CapacityKg - usedWeight:0.#} kg remaining)." });

        if (!CargoAutoAssignmentService.FitsShipment(source.Shipment, targetVehicle))
            return BadRequest(new { message = $"Cargo dimensions do not fit inside {targetVehicle.RegistrationNumber}." });

        long? targetDriverId = existingOnTarget.FirstOrDefault()?.DriverId;
        if (!targetDriverId.HasValue)
        {
            var today = DateTime.UtcNow.Date;
            var availableDriver = await _db.Drivers
                .Where(d => d.IsActive && d.Status == "Available" &&
                    (!d.LicenseExpiryDateUtc.HasValue || d.LicenseExpiryDateUtc.Value.Date >= today))
                .OrderByDescending(d => d.AssignedVehicleId == targetVehicle.Id)
                .ThenBy(d => d.Id)
                .FirstOrDefaultAsync();
            if (availableDriver == null)
                return BadRequest(new { message = "No available driver with a valid licence for the target vehicle." });
            targetDriverId = availableDriver.Id;
        }

        var oldVehicleId = source.VehicleId;
        var oldDriverId = source.DriverId;

        source.VehicleId = targetVehicle.Id;
        source.DriverId = targetDriverId.Value;

        if (request.ApproveAfterMerge || source.Status == "Active")
        {
            source.Status = "Active";
            source.Shipment.Status = "Assigned";
            targetVehicle.Status = "Assigned";
            var targetDriver = await _db.Drivers.FirstOrDefaultAsync(d => d.Id == targetDriverId.Value);
            if (targetDriver != null) targetDriver.Status = "Assigned";
        }

        await _db.SaveChangesAsync();

        // Free old vehicle/driver if no active assignments remain on them
        if (oldVehicleId != targetVehicle.Id &&
            !await _db.ShipmentAssignments.AnyAsync(a => a.VehicleId == oldVehicleId && a.Status == "Active" && a.ReleasedAtUtc == null))
        {
            var oldVehicle = await _db.Vehicles.FirstOrDefaultAsync(v => v.Id == oldVehicleId);
            if (oldVehicle != null && oldVehicle.Status == "Assigned") oldVehicle.Status = "Available";
        }

        if (oldDriverId != targetDriverId.Value &&
            !await _db.ShipmentAssignments.AnyAsync(a => a.DriverId == oldDriverId && a.Status == "Active" && a.ReleasedAtUtc == null))
        {
            var oldDriver = await _db.Drivers.FirstOrDefaultAsync(d => d.Id == oldDriverId);
            if (oldDriver != null && oldDriver.Status == "Assigned") oldDriver.Status = "Available";
        }

        await _db.SaveChangesAsync();

        var mergedDriver = await _db.Drivers.FirstOrDefaultAsync(d => d.Id == targetDriverId.Value);
        await EWayBillAutoService.EnsureForShipmentAsync(_db, source.Shipment, targetVehicle, mergedDriver);

        return Ok(new
        {
            source.Id,
            source.Status,
            vehicleId = targetVehicle.Id,
            message = $"Merged {source.Shipment.TrackingNumber} onto {targetVehicle.RegistrationNumber}."
        });
    }
}

public sealed class VehicleRequest
{
    public string RegistrationNumber { get; set; } = "";
    public string VehicleType { get; set; } = "";
    public string? Manufacturer { get; set; }
    public string? Model { get; set; }
    public int? ManufacturingYear { get; set; }
    public decimal CapacityKg { get; set; }
    public decimal? CargoLengthCm { get; set; }
    public decimal? CargoWidthCm { get; set; }
    public decimal? CargoHeightCm { get; set; }
    public bool? IsActive { get; set; }
}

public sealed class DriverRequest
{
    public string FullName { get; set; } = "";
    public string? Phone { get; set; }
    public string LicenseNumber { get; set; } = "";
    public DateTime? LicenseExpiryDateUtc { get; set; }
    public long? AssignedVehicleId { get; set; }
    public bool? IsActive { get; set; }
}

public sealed class ActiveToggleRequest
{
    public bool IsActive { get; set; }
}

public sealed class AssignmentRequest
{
    public long ShipmentId { get; set; }
    public long DriverId { get; set; }
    public long VehicleId { get; set; }
}

public sealed class StatusRequest
{
    public string Status { get; set; } = "";
}

public sealed class MergeAssignmentRequest
{
    public long SourceAssignmentId { get; set; }
    public long TargetVehicleId { get; set; }
    public bool ApproveAfterMerge { get; set; } = true;
}

