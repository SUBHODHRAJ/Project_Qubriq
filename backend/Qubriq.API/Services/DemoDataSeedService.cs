using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;
using Qubriq.API.Services.LoadOptimization;

namespace Qubriq.API.Services;

/// <summary>
/// Idempotent demo dataset seeder for local Development/Demo environments.
/// </summary>
public static class DemoDataSeedService
{
    public static async Task SeedAsync(
        IServiceProvider services,
        string? demoPassword)
    {
        if (string.IsNullOrWhiteSpace(demoPassword) || demoPassword.Length < 12)
            return;

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();
        var optimizer = scope.ServiceProvider.GetRequiredService<ILoadOptimizationService>();
        var hasher = new PasswordHasher<User>();
        var now = DateTime.UtcNow;

        var roles = await db.Roles.ToDictionaryAsync(r => r.Name, r => r);
        if (!roles.ContainsKey("Admin") ||
            !roles.ContainsKey("OperationsDispatcher") ||
            !roles.ContainsKey("BookingCustomer") ||
            !roles.ContainsKey("ShipmentRecipient"))
        {
            return;
        }

        async Task<User> EnsureUserAsync(
            string email,
            string fullName,
            string roleName,
            string? recipientType = null)
        {
            var user = await db.Users
                .Include(u => u.UserRoles)
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null)
            {
                user = new User
                {
                    FullName = fullName,
                    Email = email,
                    RecipientType = recipientType,
                    IsActive = true,
                    EmailVerified = true,
                    RequiresAdminApproval = false,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                };
                user.PasswordHash = hasher.HashPassword(user, demoPassword);
                db.Users.Add(user);
                await db.SaveChangesAsync();
            }
            else
            {
                user.FullName = fullName;
                user.RecipientType = recipientType;
                user.IsActive = true;
                user.EmailVerified = true;
                user.PasswordHash = hasher.HashPassword(user, demoPassword);
                user.UpdatedAtUtc = now;
                await db.SaveChangesAsync();
            }

            var role = roles[roleName];
            if (!user.UserRoles.Any(ur => ur.RoleId == role.Id))
            {
                db.UserRoles.Add(new UserRole
                {
                    UserId = user.Id,
                    RoleId = role.Id,
                    AssignedAtUtc = now
                });
                await db.SaveChangesAsync();
            }

            return user;
        }

        // A. Dedicated 4-Role Demo Users
        var adminUser = await EnsureUserAsync("admin@gmail.com", "Aarav Mehta (Admin)", "Admin");
        var opsUser = await EnsureUserAsync("operations@gmail.com", "Priya Nair (Dispatcher)", "OperationsDispatcher");
        var customerUser = await EnsureUserAsync("customer@gmail.com", "Rohan Verma (Customer)", "BookingCustomer");
        var recipientUser = await EnsureUserAsync("recipient@gmail.com", "Vikram Singh (Driver)", "ShipmentRecipient", "DeliveryPersonnel");

        // B. Customers (4 realistic organizations; customer@gmail.com linked to first)
        async Task<Customer> EnsureCustomerAsync(string company, string contact, string email, string phone, string address, long? userId = null)
        {
            var existing = await db.Customers.FirstOrDefaultAsync(c => c.CompanyName == company);
            if (existing != null)
            {
                if (userId.HasValue && existing.UserId != userId)
                {
                    existing.UserId = userId;
                    await db.SaveChangesAsync();
                }
                return existing;
            }
            var created = new Customer
            {
                UserId = userId,
                CompanyName = company,
                ContactName = contact,
                Email = email,
                Phone = phone,
                Address = address,
                IsActive = true,
                CreatedAtUtc = now
            };
            db.Customers.Add(created);
            await db.SaveChangesAsync();
            return created;
        }

        var custPrimary = await EnsureCustomerAsync(
            "Apex Precision Logistics Pvt Ltd",
            "Rohan Verma",
            "customer@gmail.com",
            "+91-9845011223",
            "Plot 42, Peenya Industrial Area, Bengaluru 560058",
            customerUser.Id);
        var custMed = await EnsureCustomerAsync(
            "NovaMed Healthcare Supplies",
            "Dr. Kavita Rao",
            "logistics@novamed-demo.local",
            "+91-9820144556",
            "Andheri East MIDC, Mumbai 400093");
        var custAuto = await EnsureCustomerAsync(
            "Vanguard Auto Components",
            "Suresh Iyer",
            "dispatch@vanguardauto-demo.local",
            "+91-9840099887",
            "Sriperumbudur Industrial Corridor, Chennai 602105");
        var custRetail = await EnsureCustomerAsync(
            "Meridian Cold & Retail Chain",
            "Ananya Deshmukh",
            "supply@meridian-demo.local",
            "+91-9811223344",
            "Okhla Phase III, New Delhi 110020");
        var custAgro = await EnsureCustomerAsync(
            "Deccan Agro & Cold Freight",
            "Rajeshwari Menon",
            "ops@deccanagro-demo.local",
            "+91-9844556677",
            "Whitefield Logistics Zone, Bengaluru 560066");

        // C. Vehicles (5 vehicles with varied capacities & dimensions)
        async Task<Vehicle> EnsureVehicleAsync(string reg, string type, decimal capKg, decimal l, decimal w, decimal h, string status = "Available")
        {
            var existing = await db.Vehicles.FirstOrDefaultAsync(v => v.RegistrationNumber == reg);
            if (existing != null) return existing;
            var v = new Vehicle
            {
                RegistrationNumber = reg,
                VehicleType = type,
                CapacityKg = capKg,
                CargoLengthCm = l,
                CargoWidthCm = w,
                CargoHeightCm = h,
                Status = status
            };
            db.Vehicles.Add(v);
            await db.SaveChangesAsync();
            return v;
        }

        var vSmall = await EnsureVehicleAsync("KA-01-DM-1001", "Small Delivery Van", 1200m, 240m, 150m, 140m);
        var vMedium = await EnsureVehicleAsync("KA-01-DM-2002", "Medium Commercial Carrier", 3500m, 360m, 190m, 180m);
        var vLarge = await EnsureVehicleAsync("TN-09-DM-3003", "Large Box Truck", 7500m, 520m, 220m, 220m);
        var vHeavy = await EnsureVehicleAsync("MH-12-DM-4004", "Heavy Freight Trailer", 12000m, 720m, 240m, 240m);
        var vBackup = await EnsureVehicleAsync("DL-01-DM-5005", "Backup Utility Truck", 4500m, 400m, 200m, 200m);
        var vMaint = await EnsureVehicleAsync("KL-07-DM-6006", "Refrigerated Van (Service)", 3000m, 340m, 180m, 180m, "Maintenance");

        // D. Drivers (5 drivers; recipient@gmail.com linked to Driver 1)
        async Task<Driver> EnsureDriverAsync(string name, string phone, string license, long? userId = null, string status = "Available")
        {
            var existing = await db.Drivers.FirstOrDefaultAsync(d => d.LicenseNumber == license);
            if (existing != null)
            {
                if (userId.HasValue && existing.UserId != userId)
                {
                    existing.UserId = userId;
                    await db.SaveChangesAsync();
                }
                return existing;
            }
            var d = new Driver
            {
                UserId = userId,
                FullName = name,
                Phone = phone,
                LicenseNumber = license,
                Status = status
            };
            db.Drivers.Add(d);
            await db.SaveChangesAsync();
            return d;
        }

        var drvPrimary = await EnsureDriverAsync("Vikram Singh", "+91-9900112233", "KA01-DEMO-101", recipientUser.Id);
        var drv2 = await EnsureDriverAsync("Karthik Subramanian", "+91-9900223344", "TN09-DEMO-202");
        var drv3 = await EnsureDriverAsync("Manoj Kulkarni", "+91-9900334455", "MH12-DEMO-303");
        var drv4 = await EnsureDriverAsync("Deepak Sharma", "+91-9900445566", "DL01-DEMO-404");
        var drv5 = await EnsureDriverAsync("Arjun Gowda", "+91-9900556677", "KA05-DEMO-505");

        // Only seed interconnected operational records if demo shipments are not yet seeded
        if (await db.Shipments.AnyAsync(s => s.TrackingNumber == "QBR-DEMO-1001"))
            return;

        // E. 10 Interconnected Shipments across all lifecycle states & risk profiles
        var shipments = new List<Shipment>
        {
            new() { TrackingNumber = "QBR-DEMO-1001", CustomerId = custPrimary.Id, Origin = "Bengaluru Hub", Destination = "Chennai Port", Status = "Draft", CreatedAtUtc = now.AddHours(-3), PickupDateUtc = now.AddDays(1), ExpectedDeliveryUtc = now.AddDays(3), CargoName = "CNC Control Modules", CargoCategory = "Electronics", PackageCount = 2, TotalWeightKg = 180m, LengthCm = 90m, WidthCm = 60m, HeightCm = 50m, IsFragile = true, SpecialHandlingRequirements = "Anti-static packaging, keep upright", Priority = "Normal", DeliveryTimeWindow = "9 AM - 1 PM" },
            new() { TrackingNumber = "QBR-DEMO-1002", CustomerId = custPrimary.Id, Origin = "Bengaluru Hub", Destination = "Hyderabad Depot", Status = "Confirmed", CreatedAtUtc = now.AddHours(-5), PickupDateUtc = now.AddHours(6), ExpectedDeliveryUtc = now.AddDays(2), CargoName = "Optical Laser Assemblies", CargoCategory = "Electronics", PackageCount = 4, TotalWeightKg = 320m, LengthCm = 100m, WidthCm = 70m, HeightCm = 60m, IsFragile = true, SpecialHandlingRequirements = "Shock-sensitive, top load only", Priority = "High", DeliveryTimeWindow = "10 AM - 2 PM" },
            new() { TrackingNumber = "QBR-DEMO-1003", CustomerId = custMed.Id, Origin = "Mumbai MIDC", Destination = "Pune Medical Hub", Status = "Confirmed", CreatedAtUtc = now.AddHours(-8), PickupDateUtc = now.AddHours(2), ExpectedDeliveryUtc = now.AddHours(18), CargoName = "Diagnostic Reagents", CargoCategory = "Healthcare", PackageCount = 6, TotalWeightKg = 240m, LengthCm = 60m, WidthCm = 50m, HeightCm = 45m, IsFragile = true, SpecialHandlingRequirements = "Temperature controlled 2-8C", Priority = "Urgent", DeliveryTimeWindow = "8 AM - 12 PM" },
            new() { TrackingNumber = "QBR-DEMO-1004", CustomerId = custAuto.Id, Origin = "Chennai Plant", Destination = "Hosur Assembly", Status = "Assigned", CreatedAtUtc = now.AddDays(-1), PickupDateUtc = now.AddHours(-2), ExpectedDeliveryUtc = now.AddHours(14), CargoName = "Transmission Housings", CargoCategory = "Automotive", PackageCount = 5, TotalWeightKg = 650m, LengthCm = 110m, WidthCm = 80m, HeightCm = 65m, IsFragile = false, Priority = "High" },
            new() { TrackingNumber = "QBR-DEMO-1005", CustomerId = custPrimary.Id, Origin = "Bengaluru Hub", Destination = "Coimbatore Hub", Status = "Assigned", CreatedAtUtc = now.AddDays(-1), PickupDateUtc = now.AddHours(1), ExpectedDeliveryUtc = now.AddDays(1), CargoName = "Server Rack Units", CargoCategory = "IT Hardware", PackageCount = 4, TotalWeightKg = 480m, LengthCm = 100m, WidthCm = 75m, HeightCm = 80m, IsFragile = true, SpecialHandlingRequirements = "Do not stack above fragile units", Priority = "High" },
            new() { TrackingNumber = "QBR-DEMO-1006", CustomerId = custRetail.Id, Origin = "Delhi Okhla", Destination = "Jaipur Fulfillment", Status = "PickedUp", CreatedAtUtc = now.AddDays(-2), PickupDateUtc = now.AddHours(-8), ExpectedDeliveryUtc = now.AddHours(10), CargoName = "Retail Display Kiosks", CargoCategory = "Retail", PackageCount = 3, TotalWeightKg = 420m, LengthCm = 120m, WidthCm = 80m, HeightCm = 90m, IsFragile = true, Priority = "Normal" },
            new() { TrackingNumber = "QBR-DEMO-1007", CustomerId = custPrimary.Id, Origin = "Bengaluru Hub", Destination = "Kochi Terminal", Status = "InTransit", CreatedAtUtc = now.AddDays(-2), PickupDateUtc = now.AddDays(-1), ExpectedDeliveryUtc = now.AddHours(8), CargoName = "Industrial UPS Batteries", CargoCategory = "Power Systems", PackageCount = 6, TotalWeightKg = 900m, LengthCm = 90m, WidthCm = 60m, HeightCm = 55m, IsFragile = false, Priority = "Urgent" },
            new() { TrackingNumber = "QBR-DEMO-1008", CustomerId = custMed.Id, Origin = "Mumbai MIDC", Destination = "Ahmedabad Hub", Status = "InTransit", CreatedAtUtc = now.AddDays(-4), PickupDateUtc = now.AddDays(-3), ExpectedDeliveryUtc = now.AddHours(-12), CargoName = "Surgical Imaging Scanners", CargoCategory = "Healthcare", PackageCount = 2, TotalWeightKg = 540m, LengthCm = 130m, WidthCm = 90m, HeightCm = 100m, IsFragile = true, Priority = "Urgent" },
            new() { TrackingNumber = "QBR-DEMO-1009", CustomerId = custPrimary.Id, Origin = "Bengaluru Hub", Destination = "Mysuru Depot", Status = "Delivered", CreatedAtUtc = now.AddDays(-5), PickupDateUtc = now.AddDays(-4), ExpectedDeliveryUtc = now.AddDays(-3), CargoName = "Precision Calibration Kits", CargoCategory = "Instruments", PackageCount = 3, TotalWeightKg = 150m, LengthCm = 70m, WidthCm = 50m, HeightCm = 45m, IsFragile = true, Priority = "Normal" },
            new() { TrackingNumber = "QBR-DEMO-1010", CustomerId = custAuto.Id, Origin = "Chennai Plant", Destination = "Bengaluru Hub", Status = "Delivered", CreatedAtUtc = now.AddDays(-6), PickupDateUtc = now.AddDays(-5), ExpectedDeliveryUtc = now.AddDays(-4), CargoName = "EV Motor Stators", CargoCategory = "Automotive", PackageCount = 4, TotalWeightKg = 760m, LengthCm = 95m, WidthCm = 80m, HeightCm = 70m, IsFragile = false, Priority = "High" }
        };

        db.Shipments.AddRange(shipments);
        await db.SaveChangesAsync();

        var s2 = shipments[1]; // Confirmed
        var s4 = shipments[3]; // Assigned (awaiting loading approval)
        var s5 = shipments[4]; // Assigned (approved + active route)
        var s6 = shipments[5]; // PickedUp (dispatched)
        var s7 = shipments[6]; // InTransit (assigned to Vikram / recipient@gmail.com)
        var s8 = shipments[7]; // InTransit (overdue critical risk)
        var s9 = shipments[8]; // Delivered (recipient@gmail.com POD)
        var s10 = shipments[9]; // Delivered

        // F. Cargo Packages (varied sizes, weights, fragile & non-fragile)
        var packages = new List<ShipmentPackage>
        {
            new() { ShipmentId = s2.Id, Description = "Laser Emitter Crate", PackageCode = "PKG-1002-A", Category = "Electronics", Quantity = 2, LengthCm = 100m, WidthCm = 70m, HeightCm = 60m, WeightKg = 90m, IsFragile = true, SpecialHandlingRequirements = "Top load only", CreatedAtUtc = now },
            new() { ShipmentId = s2.Id, Description = "Calibration Bench", PackageCode = "PKG-1002-B", Category = "Electronics", Quantity = 2, LengthCm = 80m, WidthCm = 60m, HeightCm = 50m, WeightKg = 70m, IsFragile = false, CreatedAtUtc = now },
            new() { ShipmentId = s4.Id, Description = "Alloy Gearbox Housing", PackageCode = "PKG-1004-A", Category = "Automotive", Quantity = 3, LengthCm = 110m, WidthCm = 80m, HeightCm = 65m, WeightKg = 140m, IsFragile = false, CreatedAtUtc = now },
            new() { ShipmentId = s4.Id, Description = "Torque Sensor Pack", PackageCode = "PKG-1004-B", Category = "Electronics", Quantity = 2, LengthCm = 60m, WidthCm = 50m, HeightCm = 45m, WeightKg = 115m, IsFragile = true, SpecialHandlingRequirements = "Keep dry", CreatedAtUtc = now },
            new() { ShipmentId = s5.Id, Description = "42U Server Cabinet", PackageCode = "PKG-1005-A", Category = "IT Hardware", Quantity = 2, LengthCm = 100m, WidthCm = 75m, HeightCm = 80m, WeightKg = 150m, IsFragile = false, CreatedAtUtc = now },
            new() { ShipmentId = s5.Id, Description = "Blade Switch Modules", PackageCode = "PKG-1005-B", Category = "IT Hardware", Quantity = 2, LengthCm = 70m, WidthCm = 55m, HeightCm = 45m, WeightKg = 90m, IsFragile = true, SpecialHandlingRequirements = "Fragile electronics", CreatedAtUtc = now },
            new() { ShipmentId = s6.Id, Description = "Touchscreen Kiosk Frame", PackageCode = "PKG-1006-A", Category = "Retail", Quantity = 3, LengthCm = 120m, WidthCm = 80m, HeightCm = 90m, WeightKg = 140m, IsFragile = true, CreatedAtUtc = now },
            new() { ShipmentId = s7.Id, Description = "UPS Battery Bank", PackageCode = "PKG-1007-A", Category = "Power Systems", Quantity = 6, LengthCm = 90m, WidthCm = 60m, HeightCm = 55m, WeightKg = 150m, IsFragile = false, CreatedAtUtc = now },
            new() { ShipmentId = s9.Id, Description = "Precision Gauge Case", PackageCode = "PKG-1009-A", Category = "Instruments", Quantity = 3, LengthCm = 70m, WidthCm = 50m, HeightCm = 45m, WeightKg = 50m, IsFragile = true, CreatedAtUtc = now }
        };
        db.ShipmentPackages.AddRange(packages);
        await db.SaveChangesAsync();

        // Assignments (s4, s5, s6, s7 Active; s9, s10 Completed)
        var assign4 = new ShipmentAssignment { ShipmentId = s4.Id, DriverId = drv2.Id, VehicleId = vMedium.Id, AssignedAtUtc = now.AddHours(-10), Status = "Active" };
        var assign5 = new ShipmentAssignment { ShipmentId = s5.Id, DriverId = drv3.Id, VehicleId = vLarge.Id, AssignedAtUtc = now.AddHours(-9), Status = "Active" };
        var assign6 = new ShipmentAssignment { ShipmentId = s6.Id, DriverId = drv4.Id, VehicleId = vHeavy.Id, AssignedAtUtc = now.AddDays(-1), Status = "Active" };
        var assign7 = new ShipmentAssignment { ShipmentId = s7.Id, DriverId = drv5.Id, VehicleId = vBackup.Id, AssignedAtUtc = now.AddDays(-1), Status = "Active" };
        var assign9 = new ShipmentAssignment { ShipmentId = s9.Id, DriverId = drvPrimary.Id, VehicleId = vSmall.Id, AssignedAtUtc = now.AddDays(-5), ReleasedAtUtc = now.AddDays(-3), Status = "Completed" };
        var assign10 = new ShipmentAssignment { ShipmentId = s10.Id, DriverId = drv5.Id, VehicleId = vMedium.Id, AssignedAtUtc = now.AddDays(-6), ReleasedAtUtc = now.AddDays(-4), Status = "Completed" };
        db.ShipmentAssignments.AddRange(assign4, assign5, assign6, assign7, assign9, assign10);
        await db.SaveChangesAsync();

        // G. Real OptimizationRuns + LoadingPlanApprovals (Pending, Approved, Rejected)
        async Task<OptimizationRun> RunRealOptimizationAsync(Shipment sh, Vehicle veh, List<ShipmentPackage> shPkgs)
        {
            var req = new DTOs.LoadOptimization.LoadOptimizationRequest
            {
                VehicleLengthCm = veh.CargoLengthCm ?? 400m,
                VehicleWidthCm = veh.CargoWidthCm ?? 200m,
                VehicleHeightCm = veh.CargoHeightCm ?? 200m,
                MaxPayloadKg = veh.CapacityKg,
                Packages = shPkgs.Select(p => new DTOs.LoadOptimization.PackageInputDto
                {
                    PackageId = p.Id.ToString(),
                    Description = p.Description,
                    Quantity = p.Quantity,
                    LengthCm = p.LengthCm,
                    WidthCm = p.WidthCm,
                    HeightCm = p.HeightCm,
                    WeightKg = p.WeightKg,
                    IsFragile = p.IsFragile
                }).ToList()
            };
            var res = optimizer.Optimize(req);
            var run = new OptimizationRun
            {
                ShipmentId = sh.Id,
                VehicleId = veh.Id,
                CreatedByUserId = opsUser.Id,
                Algorithm = "ExtremePoint3D-Heuristic",
                Status = res.Status,
                IsFeasible = res.IsFeasible,
                VehicleLengthCm = req.VehicleLengthCm,
                VehicleWidthCm = req.VehicleWidthCm,
                VehicleHeightCm = req.VehicleHeightCm,
                VehicleCapacityKg = req.MaxPayloadKg,
                TotalPackages = res.TotalPackages,
                PlacedPackages = res.PlacedPackages,
                UnplacedPackages = res.UnplacedPackages,
                TotalWeightKg = res.TotalCargoWeightKg,
                UsedWeightKg = res.PlacedCargoWeightKg,
                WeightUtilizationPercent = res.PayloadUtilizationPercent,
                VolumeUtilizationPercent = res.VolumeUtilizationPercent,
                Warnings = System.Text.Json.JsonSerializer.Serialize(res.Warnings),
                CreatedAtUtc = now.AddHours(-6)
            };
            foreach (var p in res.Placements)
            {
                run.Placements.Add(new PackagePlacement
                {
                    ShipmentPackageId = long.Parse(p.PackageId),
                    UnitNumber = p.UnitNumber,
                    PackageDescription = p.Description ?? "Package",
                    LengthCm = p.LengthCm,
                    WidthCm = p.WidthCm,
                    HeightCm = p.HeightCm,
                    WeightKg = p.WeightKg,
                    IsFragile = p.IsFragile,
                    PlacementStatus = "Placed",
                    X = p.X,
                    Y = p.Y,
                    Z = p.Z,
                    Orientation = p.Orientation
                });
            }
            db.OptimizationRuns.Add(run);
            await db.SaveChangesAsync();
            return run;
        }

        // Pending approval run (s4)
        await RunRealOptimizationAsync(s4, vMedium, packages.Where(p => p.ShipmentId == s4.Id).ToList());
        // Approved run (s5)
        var run5 = await RunRealOptimizationAsync(s5, vLarge, packages.Where(p => p.ShipmentId == s5.Id).ToList());
        db.LoadingPlanApprovals.Add(new LoadingPlanApproval { OptimizationRunId = run5.Id, ReviewedByUserId = opsUser.Id, Decision = "Approved", Comments = "Fragile switch modules top-loaded safely.", ReviewedAtUtc = now.AddHours(-5) });
        // Rejected + Approved runs (s6, s7)
        var run6 = await RunRealOptimizationAsync(s6, vHeavy, packages.Where(p => p.ShipmentId == s6.Id).ToList());
        db.LoadingPlanApprovals.Add(new LoadingPlanApproval { OptimizationRunId = run6.Id, ReviewedByUserId = opsUser.Id, Decision = "Approved", Comments = "Cleared for dispatch.", ReviewedAtUtc = now.AddHours(-14) });
        var run7Rejected = await RunRealOptimizationAsync(s7, vBackup, packages.Where(p => p.ShipmentId == s7.Id).ToList());
        db.LoadingPlanApprovals.Add(new LoadingPlanApproval { OptimizationRunId = run7Rejected.Id, ReviewedByUserId = opsUser.Id, Decision = "Rejected", Comments = "Re-check battery pallet strapping before dispatch.", ReviewedAtUtc = now.AddHours(-20) });
        var run7Approved = await RunRealOptimizationAsync(s7, vBackup, packages.Where(p => p.ShipmentId == s7.Id).ToList());
        db.LoadingPlanApprovals.Add(new LoadingPlanApproval { OptimizationRunId = run7Approved.Id, ReviewedByUserId = opsUser.Id, Decision = "Approved", Comments = "Strapping verified; cleared for transit.", ReviewedAtUtc = now.AddHours(-18) });
        await db.SaveChangesAsync();

        // H. E-Way Bills (Valid, Approaching Expiry, Cancelled)
        db.EWayBills.AddRange(
            new EWayBill { ShipmentId = s5.Id, BillNumber = "EWB-DEMO-5001", DocumentNumber = "INV-DM-501", DocumentDateUtc = now.AddDays(-1), ValidUntilUtc = now.AddDays(4), DistanceKm = 365m, TransporterName = "Qubriq Express Line", VehicleNumber = vLarge.RegistrationNumber, Status = "Active", CreatedAtUtc = now.AddDays(-1) },
            new EWayBill { ShipmentId = s7.Id, BillNumber = "EWB-DEMO-7001", DocumentNumber = "INV-DM-701", DocumentDateUtc = now.AddDays(-2), ValidUntilUtc = now.AddHours(12), DistanceKm = 540m, TransporterName = "Qubriq Express Line", VehicleNumber = vBackup.RegistrationNumber, Status = "Active", Notes = "Approaching 48h expiry threshold", CreatedAtUtc = now.AddDays(-2) },
            new EWayBill { ShipmentId = s4.Id, BillNumber = "EWB-DEMO-4001", DocumentNumber = "INV-DM-401", DocumentDateUtc = now.AddDays(-1), ValidUntilUtc = now.AddDays(2), DistanceKm = 90m, TransporterName = "Qubriq Regional", VehicleNumber = vMedium.RegistrationNumber, Status = "Cancelled", Notes = "Cancelled due to revised invoice", CreatedAtUtc = now.AddDays(-1) }
        );

        // I. Route Plans (Planned, Dispatched, Completed — departure >= pickup date)
        db.RoutePlans.AddRange(
            new RoutePlan { ShipmentId = s5.Id, AssignmentId = assign5.Id, PlannedDistanceKm = 365m, EstimatedDurationMinutes = 390, PlannedDepartureUtc = s5.PickupDateUtc!.Value.AddHours(1), EstimatedArrivalUtc = s5.PickupDateUtc!.Value.AddHours(7.5), RouteSource = "ManualEstimate", Status = "Planned", Notes = "NH44 corridor via Salem", CreatedByUserId = opsUser.Id, CreatedAtUtc = now.AddHours(-4) },
            new RoutePlan { ShipmentId = s6.Id, AssignmentId = assign6.Id, PlannedDistanceKm = 280m, EstimatedDurationMinutes = 320, PlannedDepartureUtc = s6.PickupDateUtc!.Value.AddHours(1), EstimatedArrivalUtc = s6.PickupDateUtc!.Value.AddHours(6.3), RouteSource = "ManualEstimate", Status = "Dispatched", Notes = "NH48 Delhi-Jaipur expressway", CreatedByUserId = opsUser.Id, CreatedAtUtc = now.AddDays(-1) },
            new RoutePlan { ShipmentId = s7.Id, AssignmentId = assign7.Id, PlannedDistanceKm = 540m, EstimatedDurationMinutes = 600, PlannedDepartureUtc = s7.PickupDateUtc!.Value.AddHours(2), EstimatedArrivalUtc = s7.PickupDateUtc!.Value.AddHours(12), RouteSource = "ManualEstimate", Status = "Dispatched", Notes = "NH544 via Coimbatore", CreatedByUserId = opsUser.Id, CreatedAtUtc = now.AddDays(-1) },
            new RoutePlan { ShipmentId = s9.Id, AssignmentId = assign9.Id, PlannedDistanceKm = 145m, EstimatedDurationMinutes = 180, PlannedDepartureUtc = s9.PickupDateUtc!.Value.AddHours(1), EstimatedArrivalUtc = s9.PickupDateUtc!.Value.AddHours(4), RouteSource = "ManualEstimate", Status = "Completed", Notes = "Completed on schedule", CreatedByUserId = opsUser.Id, CreatedAtUtc = now.AddDays(-5) }
        );

        // J. Tracking Audit Logs & K. Delivery Proofs
        db.AuditLogs.AddRange(
            new AuditLog { UserId = customerUser.Id, Action = "BOOKING_CREATED", EntityType = "Shipment", EntityId = s7.Id.ToString(), Details = "Booking QBR-DEMO-1007 created", CreatedAtUtc = now.AddDays(-2) },
            new AuditLog { UserId = opsUser.Id, Action = "SHIPMENT_DRIVER_ASSIGNED", EntityType = "Shipment", EntityId = s7.Id.ToString(), Details = $"DriverId={drv5.Id}; VehicleId={vBackup.Id}", CreatedAtUtc = now.AddDays(-1) },
            new AuditLog { UserId = recipientUser.Id, Action = "SHIPMENT_STATUS_CHANGED", EntityType = "Shipment", EntityId = s7.Id.ToString(), Details = "From=Assigned; To=PickedUp", CreatedAtUtc = now.AddHours(-16) },
            new AuditLog { UserId = recipientUser.Id, Action = "SHIPMENT_STATUS_CHANGED", EntityType = "Shipment", EntityId = s7.Id.ToString(), Details = "From=PickedUp; To=InTransit", CreatedAtUtc = now.AddHours(-12) },
            new AuditLog { UserId = recipientUser.Id, Action = "SHIPMENT_STATUS_CHANGED", EntityType = "Shipment", EntityId = s9.Id.ToString(), Details = "From=InTransit; To=Delivered", CreatedAtUtc = now.AddDays(-3) }
        );

        db.DeliveryProofs.Add(new DeliveryProof
        {
            ShipmentId = s9.Id,
            SubmittedByUserId = recipientUser.Id,
            ProofType = "Signature",
            FileReference = "DEMO-POD-1009",
            Remarks = "Synthetic demo POD: delivered intact at Mysuru Depot.",
            SubmittedAtUtc = now.AddDays(-3)
        });

        // M. Network Disruptions
        db.NetworkDisruptions.AddRange(
            new NetworkDisruption { Title = "Chennai Port Outer Ring Lane Restriction", DisruptionType = "RoadClosure", Location = "Chennai", Severity = "High", Description = "Nighttime girder erection restricting heavy trucks.", StartsAtUtc = now.AddHours(-6), EndsAtUtc = now.AddDays(2), Status = "Active", ReportedByUserId = opsUser.Id, CreatedAtUtc = now.AddHours(-6) },
            new NetworkDisruption { Title = "Monsoon Heavy Rain Advisory", DisruptionType = "Weather", Location = "Kochi", Severity = "Medium", Description = "Moderate speed advisory on coastal highway.", StartsAtUtc = now.AddHours(-12), EndsAtUtc = now.AddDays(1), Status = "Active", ReportedByUserId = opsUser.Id, CreatedAtUtc = now.AddHours(-12) },
            new NetworkDisruption { Title = "Pune Toll Plaza Maintenance", DisruptionType = "Traffic", Location = "Pune", Severity = "Low", Description = "Cleared after overnight maintenance.", StartsAtUtc = now.AddDays(-3), EndsAtUtc = now.AddDays(-2), Status = "Resolved", ResolvedAtUtc = now.AddDays(-2), ReportedByUserId = opsUser.Id, CreatedAtUtc = now.AddDays(-3) }
        );

        // N. Qubriq Connect Conversations & Draft Messages
        var convOpen = new SupportConversation { CustomerId = custPrimary.Id, ShipmentId = s7.Id, ContactName = "Rohan Verma", PhoneNumber = "+91-9845011223", Subject = "Transit update for QBR-DEMO-1007", Channel = "Internal", Status = "Open", CreatedAtUtc = now.AddHours(-4), UpdatedAtUtc = now.AddHours(-4), LastMessageAtUtc = now.AddHours(-4) };
        var convPending = new SupportConversation { CustomerId = custMed.Id, ShipmentId = s8.Id, AssignedToUserId = opsUser.Id, ContactName = "Dr. Kavita Rao", PhoneNumber = "+91-9820144556", Subject = "Urgent ETA check for surgical scanners", Channel = "Internal", Status = "Pending", CreatedAtUtc = now.AddHours(-6), UpdatedAtUtc = now.AddHours(-2), LastMessageAtUtc = now.AddHours(-2) };
        var convResolved = new SupportConversation { CustomerId = custPrimary.Id, ShipmentId = s9.Id, AssignedToUserId = opsUser.Id, ContactName = "Rohan Verma", PhoneNumber = "+91-9845011223", Subject = "POD confirmation for Mysuru delivery", Channel = "Internal", Status = "Resolved", CreatedAtUtc = now.AddDays(-3), UpdatedAtUtc = now.AddDays(-3), LastMessageAtUtc = now.AddDays(-3) };
        db.SupportConversations.AddRange(convOpen, convPending, convResolved);
        await db.SaveChangesAsync();

        db.SupportMessages.AddRange(
            new SupportMessage { ConversationId = convOpen.Id, CreatedByUserId = opsUser.Id, Direction = "Outgoing", MessageType = "Text", Content = "Draft: Shipment QBR-DEMO-1007 is in transit on NH544.", DeliveryStatus = "Draft", CreatedAtUtc = now.AddHours(-3) },
            new SupportMessage { ConversationId = convPending.Id, CreatedByUserId = opsUser.Id, Direction = "Outgoing", MessageType = "Text", Content = "Draft: Coordinating with Mumbai-Ahmedabad driver for revised ETA.", DeliveryStatus = "Draft", CreatedAtUtc = now.AddHours(-2) }
        );

        // O. Finance (Draft, Issued, PartiallyPaid, Paid, Overdue Invoices + Payments + Expenses)
        var invDraft = new Invoice { InvoiceNumber = "QUB-DEMO-0001", CustomerId = custPrimary.Id, ShipmentId = s2.Id, IssueDateUtc = now, DueDateUtc = now.AddDays(15), Subtotal = 12000m, TaxAmount = 2160m, TotalAmount = 14160m, Status = "Draft", Notes = "Draft freight quote", CreatedAtUtc = now.AddHours(-3) };
        var invIssued = new Invoice { InvoiceNumber = "QUB-DEMO-0002", CustomerId = custPrimary.Id, ShipmentId = s5.Id, IssueDateUtc = now.AddDays(-1), DueDateUtc = now.AddDays(14), Subtotal = 18500m, TaxAmount = 3330m, TotalAmount = 21830m, Status = "Issued", Notes = "Standard freight invoice", CreatedAtUtc = now.AddDays(-1) };
        var invPartial = new Invoice { InvoiceNumber = "QUB-DEMO-0003", CustomerId = custPrimary.Id, ShipmentId = s7.Id, IssueDateUtc = now.AddDays(-2), DueDateUtc = now.AddDays(12), Subtotal = 25000m, TaxAmount = 4500m, TotalAmount = 29500m, Status = "Issued", Notes = "Advance 50% received", CreatedAtUtc = now.AddDays(-2) };
        var invPaid = new Invoice { InvoiceNumber = "QUB-DEMO-0004", CustomerId = custPrimary.Id, ShipmentId = s9.Id, IssueDateUtc = now.AddDays(-5), DueDateUtc = now.AddDays(10), Subtotal = 9000m, TaxAmount = 1620m, TotalAmount = 10620m, Status = "Issued", Notes = "Settled upon delivery", CreatedAtUtc = now.AddDays(-5) };
        var invOverdue = new Invoice { InvoiceNumber = "QUB-DEMO-0005", CustomerId = custMed.Id, ShipmentId = s8.Id, IssueDateUtc = now.AddDays(-20), DueDateUtc = now.AddDays(-5), Subtotal = 30000m, TaxAmount = 5400m, TotalAmount = 35400m, Status = "Issued", Notes = "Overdue medical freight", CreatedAtUtc = now.AddDays(-20) };
        db.Invoices.AddRange(invDraft, invIssued, invPartial, invPaid, invOverdue);
        await db.SaveChangesAsync();

        db.Payments.AddRange(
            new Payment { InvoiceId = invPartial.Id, Amount = 15000m, PaymentDateUtc = now.AddDays(-1), PaymentMethod = "Bank Transfer", ReferenceNumber = "UTR-DEMO-3001", Status = "Recorded", CreatedByUserId = adminUser.Id, CreatedAtUtc = now.AddDays(-1) },
            new Payment { InvoiceId = invPaid.Id, Amount = 10620m, PaymentDateUtc = now.AddDays(-3), PaymentMethod = "UPI", ReferenceNumber = "UPI-DEMO-4001", Status = "Recorded", CreatedByUserId = adminUser.Id, CreatedAtUtc = now.AddDays(-3) }
        );

        db.Expenses.AddRange(
            new Expense { Category = "Fuel", Description = "Diesel refill - Bengaluru to Kochi corridor", Amount = 6400m, ExpenseDateUtc = now.AddDays(-1), Vendor = "IOCL Highway Station", ReferenceNumber = "FUEL-DEMO-101", ShipmentId = s7.Id, VehicleId = vBackup.Id, CreatedByUserId = adminUser.Id, CreatedAtUtc = now.AddDays(-1) },
            new Expense { Category = "Toll", Description = "NH48 & NH544 FASTag toll charges", Amount = 1850m, ExpenseDateUtc = now.AddDays(-1), Vendor = "NHAI FASTag", ReferenceNumber = "TOLL-DEMO-102", ShipmentId = s6.Id, VehicleId = vHeavy.Id, CreatedByUserId = adminUser.Id, CreatedAtUtc = now.AddDays(-1) },
            new Expense { Category = "Maintenance", Description = "Preventive brake inspection", Amount = 3200m, ExpenseDateUtc = now.AddDays(-2), Vendor = "Qubriq Fleet Workshop", ReferenceNumber = "MNT-DEMO-103", VehicleId = vSmall.Id, CreatedByUserId = adminUser.Id, CreatedAtUtc = now.AddDays(-2) }
        );

        await db.SaveChangesAsync();
    }
}
