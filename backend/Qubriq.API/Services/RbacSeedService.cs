using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Services;

/// <summary>
/// Idempotently ensures required RBAC permissions exist and are mapped to core roles.
/// </summary>
public static class RbacSeedService
{
    public static async Task EnsurePermissionsAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();

        var requiredPermissions = new (string Code, string Module, string Action, string Description)[]
        {
            ("network.disruptions.read", "Network", "Read", "View network disruption incidents and affected shipments"),
            ("network.disruptions.manage", "Network", "Manage", "Create, update and resolve network disruption incidents")
        };

        var targetRoles = await db.Roles
            .Where(r => r.Name == "Admin" || r.Name == "OperationsDispatcher")
            .ToListAsync();

        if (targetRoles.Count == 0)
            return;

        foreach (var (code, module, action, description) in requiredPermissions)
        {
            var permission = await db.Permissions.FirstOrDefaultAsync(p => p.Code == code);
            if (permission == null)
            {
                permission = new Permission
                {
                    Code = code,
                    Module = module,
                    Action = action,
                    Description = description
                };
                db.Permissions.Add(permission);
                await db.SaveChangesAsync();
            }

            foreach (var role in targetRoles)
            {
                var exists = await db.RolePermissions.AnyAsync(rp =>
                    rp.RoleId == role.Id && rp.PermissionId == permission.Id);

                if (!exists)
                {
                    db.RolePermissions.Add(new RolePermission
                    {
                        RoleId = role.Id,
                        PermissionId = permission.Id,
                        IsAllowed = true,
                        AssignedAtUtc = DateTime.UtcNow
                    });
                }
            }
        }

        await db.SaveChangesAsync();
    }

    /// <summary>
    /// Idempotently creates dedicated demo accounts in Development when QUBRIQ_DEMO_PASSWORD is set.
    /// </summary>
    public static async Task EnsureDemoAccountsAsync(IServiceProvider services, string? demoPassword)
    {
        if (string.IsNullOrWhiteSpace(demoPassword) || demoPassword.Length < 12)
            return;

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();
        var hasher = new PasswordHasher<User>();

        var roles = await db.Roles.ToDictionaryAsync(r => r.Name, r => r);
        if (!roles.ContainsKey("Admin") ||
            !roles.ContainsKey("OperationsDispatcher") ||
            !roles.ContainsKey("BookingCustomer") ||
            !roles.ContainsKey("ShipmentRecipient"))
        {
            return;
        }

        async Task<User> EnsureUserAsync(string email, string fullName, string roleName, string? recipientType = null)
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
                    CreatedAtUtc = DateTime.UtcNow,
                    UpdatedAtUtc = DateTime.UtcNow
                };
                user.PasswordHash = hasher.HashPassword(user, demoPassword);
                db.Users.Add(user);
                await db.SaveChangesAsync();
            }
            else
            {
                user.IsActive = true;
                user.PasswordHash = hasher.HashPassword(user, demoPassword);
                user.UpdatedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync();
            }

            var role = roles[roleName];
            if (!user.UserRoles.Any(ur => ur.RoleId == role.Id))
            {
                db.UserRoles.Add(new UserRole
                {
                    UserId = user.Id,
                    RoleId = role.Id,
                    AssignedAtUtc = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
            }

            return user;
        }

        await EnsureUserAsync("demo.admin@qubriq.local", "Qubriq Demo Admin", "Admin");
        await EnsureUserAsync("demo.dispatcher@qubriq.local", "Qubriq Demo Dispatcher", "OperationsDispatcher");
        var customerUser = await EnsureUserAsync("demo.customer@qubriq.local", "Qubriq Demo Customer", "BookingCustomer");
        var driverUser = await EnsureUserAsync("demo.driver@qubriq.local", "Qubriq Demo Driver", "ShipmentRecipient", "DeliveryPersonnel");

        if (!await db.Customers.AnyAsync(c => c.UserId == customerUser.Id))
        {
            db.Customers.Add(new Customer
            {
                UserId = customerUser.Id,
                CompanyName = "Qubriq Demo Logistics Ltd",
                ContactName = "Qubriq Demo Customer",
                Email = "demo.customer@qubriq.local",
                Phone = "+91-9800000001",
                Address = "Bengaluru Logistics Park, KA",
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        if (!await db.Drivers.AnyAsync(d => d.UserId == driverUser.Id))
        {
            db.Drivers.Add(new Driver
            {
                UserId = driverUser.Id,
                FullName = "Qubriq Demo Driver",
                Phone = "+91-9800000002",
                LicenseNumber = "KA01-DEMO-2026",
                Status = "Available"
            });
            await db.SaveChangesAsync();
        }

        if (!await db.Vehicles.AnyAsync(v => v.RegistrationNumber == "KA-01-QB-4010"))
        {
            db.Vehicles.Add(new Vehicle
            {
                RegistrationNumber = "KA-01-QB-4010",
                VehicleType = "Heavy Box Truck",
                CapacityKg = 5000m,
                CargoLengthCm = 420m,
                CargoWidthCm = 210m,
                CargoHeightCm = 210m,
                Status = "Available"
            });
            await db.SaveChangesAsync();
        }

        // Fresh showcase accounts (clean customer & driver portals without deleting existing data)
        await EnsureUserAsync("fresh.admin@qubriq.local", "Qubriq Fresh Admin", "Admin");
        await EnsureUserAsync("fresh.dispatcher@qubriq.local", "Qubriq Fresh Dispatcher", "OperationsDispatcher");
        var freshCustomerUser = await EnsureUserAsync("fresh.customer@qubriq.local", "Qubriq Fresh Customer", "BookingCustomer");
        var freshDriverUser = await EnsureUserAsync("fresh.driver@qubriq.local", "Qubriq Fresh Driver", "ShipmentRecipient", "DeliveryPersonnel");

        if (!await db.Customers.AnyAsync(c => c.UserId == freshCustomerUser.Id))
        {
            db.Customers.Add(new Customer
            {
                UserId = freshCustomerUser.Id,
                CompanyName = "Qubriq Fresh Logistics",
                ContactName = "Qubriq Fresh Customer",
                Email = "fresh.customer@qubriq.local",
                Phone = "+91-9800000011",
                Address = "Electronic City, Bengaluru, KA",
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }

        if (!await db.Drivers.AnyAsync(d => d.UserId == freshDriverUser.Id))
        {
            db.Drivers.Add(new Driver
            {
                UserId = freshDriverUser.Id,
                FullName = "Qubriq Fresh Driver",
                Phone = "+91-9800000012",
                LicenseNumber = "KA01-FRESH-2026",
                Status = "Available"
            });
            await db.SaveChangesAsync();
        }

        if (!await db.Vehicles.AnyAsync(v => v.RegistrationNumber == "KA-01-FR-2026"))
        {
            db.Vehicles.Add(new Vehicle
            {
                RegistrationNumber = "KA-01-FR-2026",
                VehicleType = "Container Truck",
                CapacityKg = 6000m,
                CargoLengthCm = 450m,
                CargoWidthCm = 220m,
                CargoHeightCm = 220m,
                Status = "Available"
            });
            await db.SaveChangesAsync();
        }
    }

    public static async Task EnsureSingleAdminAsync(
        IServiceProvider services,
        string email,
        string? password)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            return;

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();
        var hasher = new PasswordHasher<User>();

        var normalized = email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.Email == normalized))
            return;

        var adminRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "Admin");
        if (adminRole == null)
            return;

        var admin = new User
        {
            FullName = "System Administrator",
            Email = normalized,
            IsActive = true,
            EmailVerified = true,
            CreatedAtUtc = DateTime.UtcNow
        };
        admin.PasswordHash = hasher.HashPassword(admin, password);

        db.Users.Add(admin);
        await db.SaveChangesAsync();

        db.UserRoles.Add(new UserRole
        {
            UserId = admin.Id,
            RoleId = adminRole.Id,
            AssignedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync();
    }

    public static async Task EnsureDefaultFleetMasterAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();

        var now = DateTime.UtcNow;
        var defaultVehicles = new[]
        {
            new Vehicle { RegistrationNumber = "TN-01-DM-1001", VehicleType = "Mini Truck", Manufacturer = "Tata Motors", Model = "Ace Gold", ManufacturingYear = 2024, CapacityKg = 1200m, CargoLengthCm = 260m, CargoWidthCm = 160m, CargoHeightCm = 150m, Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Vehicle { RegistrationNumber = "TN-01-DM-1002", VehicleType = "Light Commercial Vehicle", Manufacturer = "Mahindra", Model = "Bolero Pik-Up", ManufacturingYear = 2024, CapacityKg = 2500m, CargoLengthCm = 320m, CargoWidthCm = 180m, CargoHeightCm = 175m, Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Vehicle { RegistrationNumber = "TN-01-DM-1003", VehicleType = "Medium Truck", Manufacturer = "Ashok Leyland", Model = "Ecomet 1015", ManufacturingYear = 2023, CapacityKg = 5000m, CargoLengthCm = 420m, CargoWidthCm = 210m, CargoHeightCm = 200m, Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Vehicle { RegistrationNumber = "TN-01-DM-1004", VehicleType = "Heavy Truck", Manufacturer = "BharatBenz", Model = "2823R", ManufacturingYear = 2023, CapacityKg = 12000m, CargoLengthCm = 620m, CargoWidthCm = 240m, CargoHeightCm = 230m, Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Vehicle { RegistrationNumber = "TN-01-DM-1005", VehicleType = "Pickup Truck", Manufacturer = "Isuzu", Model = "D-Max S-Cab", ManufacturingYear = 2025, CapacityKg = 1000m, CargoLengthCm = 220m, CargoWidthCm = 150m, CargoHeightCm = 120m, Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Vehicle { RegistrationNumber = "TN-01-DM-1006", VehicleType = "Container Truck", Manufacturer = "Eicher", Model = "Pro 3019", ManufacturingYear = 2024, CapacityKg = 9000m, CargoLengthCm = 580m, CargoWidthCm = 230m, CargoHeightCm = 220m, Status = "Available", IsActive = true, CreatedAtUtc = now }
        };

        foreach (var v in defaultVehicles)
        {
            var existing = await db.Vehicles.FirstOrDefaultAsync(x => x.RegistrationNumber == v.RegistrationNumber);
            if (existing == null)
            {
                db.Vehicles.Add(v);
            }
            else if (string.IsNullOrWhiteSpace(existing.Manufacturer))
            {
                existing.Manufacturer = v.Manufacturer;
                existing.Model = v.Model;
                existing.ManufacturingYear = v.ManufacturingYear;
                if (existing.CreatedAtUtc == default) existing.CreatedAtUtc = now;
            }
        }

        var defaultDrivers = new[]
        {
            new Driver { FullName = "Ramu", Phone = "+91-9000000101", LicenseNumber = "TN01-DEMO-2026-001", LicenseExpiryDateUtc = new DateTime(2028, 12, 31, 0, 0, 0, DateTimeKind.Utc), Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Driver { FullName = "Somu", Phone = "+91-9000000102", LicenseNumber = "TN01-DEMO-2026-002", LicenseExpiryDateUtc = new DateTime(2029, 6, 30, 0, 0, 0, DateTimeKind.Utc), Status = "Available", IsActive = true, CreatedAtUtc = now },
            new Driver { FullName = "Thamu", Phone = "+91-9000000103", LicenseNumber = "TN01-DEMO-2026-003", LicenseExpiryDateUtc = new DateTime(2028, 9, 30, 0, 0, 0, DateTimeKind.Utc), Status = "Available", IsActive = true, CreatedAtUtc = now }
        };

        foreach (var d in defaultDrivers)
        {
            var existing = await db.Drivers.FirstOrDefaultAsync(x => x.LicenseNumber == d.LicenseNumber);
            if (existing == null)
            {
                db.Drivers.Add(d);
            }
            else if (!existing.LicenseExpiryDateUtc.HasValue)
            {
                existing.LicenseExpiryDateUtc = d.LicenseExpiryDateUtc;
                if (existing.CreatedAtUtc == default) existing.CreatedAtUtc = now;
            }
        }

        await db.SaveChangesAsync();
    }
}
