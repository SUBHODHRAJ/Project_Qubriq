using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Services.PredictiveIntelligence;

public class PredictiveSeedService
{
    private readonly QubriqDbContext _db;
    private readonly PredictiveIntelligenceService _predictive;

    public PredictiveSeedService(
        QubriqDbContext db,
        PredictiveIntelligenceService predictive)
    {
        _db = db;
        _predictive = predictive;
    }

    public async Task SeedIfNeededAsync(CancellationToken ct = default)
    {
        // 1. Seed RBAC permissions
        var requiredPermissions = new[]
        {
            ("predictions.view", "Predictions", "View", "View predictive ETA, delay risk, and alerts"),
            ("predictions.run", "Predictions", "Run", "Trigger manual predictive evaluation"),
            ("alerts.acknowledge", "Predictions", "Acknowledge", "Acknowledge predictive intelligence alerts")
        };

        foreach (var (code, module, action, desc) in requiredPermissions)
        {
            if (!await _db.Permissions.AnyAsync(p => p.Code == code, ct))
            {
                _db.Permissions.Add(new Permission
                {
                    Code = code,
                    Module = module,
                    Action = action,
                    Description = desc
                });
            }
        }
        await _db.SaveChangesAsync(ct);

        var targetRoles = await _db.Roles
            .Where(r => r.Name == "Admin" || r.Name == "OperationsDispatcher")
            .Select(r => r.Id)
            .ToListAsync(ct);

        var permIds = await _db.Permissions
            .Where(p => p.Module == "Predictions")
            .Select(p => p.Id)
            .ToListAsync(ct);

        foreach (var roleId in targetRoles)
        {
            foreach (var permId in permIds)
            {
                if (!await _db.RolePermissions.AnyAsync(rp => rp.RoleId == roleId && rp.PermissionId == permId, ct))
                {
                    _db.RolePermissions.Add(new RolePermission
                    {
                        RoleId = roleId,
                        PermissionId = permId,
                        IsAllowed = true
                    });
                }
            }
        }
        await _db.SaveChangesAsync(ct);

        // 2. Clean up any previously seeded QBR-HIST-* rows from Shipments
        var oldSeededShipments = await _db.Shipments
            .Where(s => s.TrackingNumber.StartsWith("QBR-HIST-"))
            .ToListAsync(ct);

        if (oldSeededShipments.Count > 0)
        {
            _db.Shipments.RemoveRange(oldSeededShipments);
            await _db.SaveChangesAsync(ct);
        }

        var dummyCustomer = await _db.Customers
            .FirstOrDefaultAsync(c => c.Email == "ops@deccanfreight.example.com", ct);

        if (dummyCustomer != null && !await _db.Shipments.AnyAsync(s => s.CustomerId == dummyCustomer.Id, ct))
        {
            _db.Customers.Remove(dummyCustomer);
            await _db.SaveChangesAsync(ct);
        }

        // 3. Seed background HistoricalLaneRecords (never touches Shipments or Bookings)
        if (await _db.HistoricalLaneRecords.AnyAsync(ct))
            return;

        var lanes = new[]
        {
            ("Chennai", "Bengaluru", 7.5, 0.28),
            ("Chennai", "Coimbatore", 9.5, 0.22),
            ("Chennai", "Madurai", 8.5, 0.18),
            ("Coimbatore", "Kochi", 4.5, 0.35),
            ("Bengaluru", "Hyderabad", 10.5, 0.25),
            ("Trichy", "Chennai", 6.5, 0.15)
        };

        var rng = new Random(42);
        var now = DateTime.UtcNow;
        var records = new List<HistoricalLaneRecord>();

        for (int i = 1; i <= 300; i++)
        {
            var (origin, dest, baseHours, lateProb) = lanes[i % lanes.Length];
            var daysAgo = rng.Next(2, 90);
            var scheduledPickup = now.AddDays(-daysAgo).AddHours(-rng.Next(1, 12));
            var dispatchDelayMins = rng.NextDouble() < 0.30 ? rng.Next(25, 140) : rng.Next(-10, 15);
            var actualDispatch = scheduledPickup.AddMinutes(dispatchDelayMins);
            var promisedDelivery = scheduledPickup.AddHours(baseHours + 1.5);

            var isDelayedRun = rng.NextDouble() < lateProb;
            var transitHours = baseHours + (isDelayedRun ? rng.NextDouble() * 3.5 + 1.0 : (rng.NextDouble() - 0.4) * 1.2);
            var actualDelivered = actualDispatch.AddHours(Math.Max(1.5, transitHours));

            records.Add(new HistoricalLaneRecord
            {
                Origin = origin,
                Destination = dest,
                DispatchedAtUtc = actualDispatch,
                DeliveredAtUtc = actualDelivered,
                PromisedDeliveryUtc = promisedDelivery,
                CargoWeightKg = rng.Next(250, 3200),
                IsFragile = i % 5 == 0
            });
        }

        _db.HistoricalLaneRecords.AddRange(records);
        await _db.SaveChangesAsync(ct);
    }
}