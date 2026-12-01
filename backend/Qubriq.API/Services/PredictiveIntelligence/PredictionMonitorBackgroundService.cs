using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;

namespace Qubriq.API.Services.PredictiveIntelligence;

public class PredictionMonitorBackgroundService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<PredictionMonitorBackgroundService> _logger;

    public PredictionMonitorBackgroundService(
        IServiceScopeFactory scopeFactory,
        ILogger<PredictionMonitorBackgroundService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Short initial delay so startup migrations/seeding finish first
        await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<QubriqDbContext>();
                var predictive = scope.ServiceProvider.GetRequiredService<PredictiveIntelligenceService>();

                var activeShipments = await db.Shipments
                    .Where(s => s.Status == "Assigned" || s.Status == "PickedUp" || s.Status == "InTransit")
                    .ToListAsync(stoppingToken);

                foreach (var shipment in activeShipments)
                {
                    await predictive.EvaluateAndSaveShipmentPredictionAsync(shipment, stoppingToken);
                }

                if (activeShipments.Count > 0)
                {
                    await db.SaveChangesAsync(stoppingToken);
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogError(ex, "Error during periodic predictive intelligence evaluation.");
            }

            await Task.Delay(TimeSpan.FromMinutes(15), stoppingToken);
        }
    }
}