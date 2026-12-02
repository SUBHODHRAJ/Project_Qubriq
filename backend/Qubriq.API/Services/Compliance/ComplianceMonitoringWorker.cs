using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.Models.Compliance;

namespace Qubriq.Services.Compliance;

public class ComplianceMonitoringWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ComplianceMonitoringWorker> _logger;

    public ComplianceMonitoringWorker(IServiceScopeFactory scopeFactory, ILogger<ComplianceMonitoringWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunMonitoringCycleAsync(stoppingToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error during ComplianceMonitoringWorker cycle.");
            }

            await Task.Delay(TimeSpan.FromMinutes(15), stoppingToken);
        }
    }

    public async Task RunMonitoringCycleAsync(CancellationToken ct = default)
    {
        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();
        var evaluator = scope.ServiceProvider.GetRequiredService<IComplianceEvaluationService>();
        var nowUtc = DateTime.UtcNow;

        var candidates = await db.Set<EWayBill>()
            .Where(e => !e.IsDeleted && (e.Status == EWayBillStatus.Active || e.Status == EWayBillStatus.ExpiringSoon))
            .ToListAsync(ct);

        var impactedShipments = new HashSet<int>();

        foreach (var ewb in candidates)
        {
            var remainingHours = (ewb.ValidUntilUtc - nowUtc).TotalHours;

            if (remainingHours <= 0 && ewb.Status != EWayBillStatus.Expired)
            {
                ewb.Status = EWayBillStatus.Expired;
                ewb.UpdatedAtUtc = nowUtc;
                await EnsureAlertAsync(db, ewb.ShipmentId, ewb.Id, "EXPIRED", $"E-Way Bill {ewb.EWayBillNumber} has expired.", ct);
                impactedShipments.Add(ewb.ShipmentId);
            }
            else if (remainingHours > 0 && remainingHours <= 24)
            {
                ewb.Status = EWayBillStatus.ExpiringSoon;
                ewb.UpdatedAtUtc = nowUtc;
                await EnsureAlertAsync(db, ewb.ShipmentId, ewb.Id, "EXPIRING_24H", $"E-Way Bill {ewb.EWayBillNumber} expires in under 24 hours ({ewb.ValidUntilUtc:u}).", ct);
                impactedShipments.Add(ewb.ShipmentId);
            }
            else if (remainingHours > 24 && remainingHours <= 48)
            {
                ewb.Status = EWayBillStatus.ExpiringSoon;
                ewb.UpdatedAtUtc = nowUtc;
                await EnsureAlertAsync(db, ewb.ShipmentId, ewb.Id, "EXPIRING_48H", $"E-Way Bill {ewb.EWayBillNumber} expires in under 48 hours ({ewb.ValidUntilUtc:u}).", ct);
            }
        }

        await db.SaveChangesAsync(ct);

        foreach (var shipmentId in impactedShipments)
        {
            await evaluator.EvaluateShipmentAsync(shipmentId, "system-monitor");
        }
    }

    private static async Task EnsureAlertAsync(QubriqDbContext db, int shipmentId, Guid refId, string category, string message, CancellationToken ct)
    {
        var alreadyOpen = await db.Set<ComplianceAlert>().AnyAsync(a =>
            a.ShipmentId == shipmentId &&
            a.ReferenceEntityId == refId &&
            a.AlertCategory == category &&
            !a.IsResolved, ct);

        if (!alreadyOpen)
        {
            db.Set<ComplianceAlert>().Add(new ComplianceAlert
            {
                ShipmentId = shipmentId,
                ReferenceEntityId = refId,
                AlertCategory = category,
                Message = message,
                CreatedAtUtc = DateTime.UtcNow
            });
        }
    }
}
