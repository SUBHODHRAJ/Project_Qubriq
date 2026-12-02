using Microsoft.Extensions.Options;

namespace Qubriq.Services.Compliance;

public class EWayBillProviderOptions
{
    public bool Enabled { get; set; } = false;
    public string? BaseUrl { get; set; }
    public string? ClientId { get; set; }
    public string? ClientSecret { get; set; }
    public string? Gstin { get; set; }
}

public record ProviderOperationResult(bool Success, bool IsConfigured, string Message, string? ProviderReferenceId = null, DateTime? AuthoritativeValidUntilUtc = null);

public interface IEWayBillProviderService
{
    bool IsConfigured { get; }
    Task<ProviderOperationResult> GenerateAsync(int shipmentId, CancellationToken ct = default);
    Task<ProviderOperationResult> SyncStatusAsync(string ewayBillNumber, CancellationToken ct = default);
    Task<ProviderOperationResult> CancelAsync(string ewayBillNumber, string reason, CancellationToken ct = default);
}

public class NicEWayBillProviderService : IEWayBillProviderService
{
    private readonly EWayBillProviderOptions _options;

    public NicEWayBillProviderService(IOptions<EWayBillProviderOptions> options)
    {
        _options = options.Value;
    }

    public bool IsConfigured =>
        _options.Enabled &&
        !string.IsNullOrWhiteSpace(_options.BaseUrl) &&
        !string.IsNullOrWhiteSpace(_options.ClientId) &&
        !string.IsNullOrWhiteSpace(_options.ClientSecret);

    public Task<ProviderOperationResult> GenerateAsync(int shipmentId, CancellationToken ct = default)
    {
        if (!IsConfigured)
            return Task.FromResult(new ProviderOperationResult(false, false, "NIC/GSTN E-Way Bill API credentials are not configured. Use manual registration and document verification."));

        return Task.FromResult(new ProviderOperationResult(false, true, "NIC GSP endpoint call awaiting active GSP certificate."));
    }

    public Task<ProviderOperationResult> SyncStatusAsync(string ewayBillNumber, CancellationToken ct = default)
    {
        if (!IsConfigured)
            return Task.FromResult(new ProviderOperationResult(false, false, "Government API integration is disabled; relying on verified internal records."));

        return Task.FromResult(new ProviderOperationResult(false, true, "NIC GSP status sync awaiting active GSP credentials."));
    }

    public Task<ProviderOperationResult> CancelAsync(string ewayBillNumber, string reason, CancellationToken ct = default)
    {
        if (!IsConfigured)
            return Task.FromResult(new ProviderOperationResult(false, false, "Government API integration is disabled; cancellation recorded internally only."));

        return Task.FromResult(new ProviderOperationResult(false, true, "NIC GSP cancellation awaiting active GSP credentials."));
    }
}
