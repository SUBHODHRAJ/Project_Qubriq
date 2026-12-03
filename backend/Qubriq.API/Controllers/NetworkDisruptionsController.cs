using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/network-disruptions")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class NetworkDisruptionsController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public NetworkDisruptionsController(QubriqDbContext db)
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

        if (!id.HasValue)
            return false;

        if (!await _db.Users.AnyAsync(x =>
            x.Id == id.Value && x.IsActive))
            return false;

        return await _db.UserRoles
            .Where(x => x.UserId == id.Value)
            .Join(
                _db.RolePermissions,
                ur => ur.RoleId,
                rp => rp.RoleId,
                (_, rp) => rp
            )
            .AnyAsync(x =>
                x.IsAllowed &&
                x.Permission.Code == permission
            );
    }

    private static string EffectiveStatus(NetworkDisruption item, DateTime now)
    {
        if (item.Status == "Resolved")
            return "Resolved";

        if (item.EndsAtUtc.HasValue && item.EndsAtUtc.Value <= now)
            return "Expired";

        if (item.StartsAtUtc > now)
            return "Scheduled";

        return "Active";
    }

    private static bool ValidType(string value)
    {
        return new[]
        {
            "RoadClosure",
            "Accident",
            "Weather",
            "Strike",
            "Traffic",
            "VehicleRestriction",
            "Other"
        }.Contains(value, StringComparer.OrdinalIgnoreCase);
    }

    private static bool ValidSeverity(string value)
    {
        return new[]
        {
            "Low",
            "Medium",
            "High",
            "Critical"
        }.Contains(value, StringComparer.OrdinalIgnoreCase);
    }

    private static bool ValidStatus(string value)
    {
        return new[]
        {
            "Active",
            "Resolved"
        }.Contains(value, StringComparer.OrdinalIgnoreCase);
    }

    private static bool MatchesLocation(string? value, string location)
    {
        return !string.IsNullOrWhiteSpace(value) &&
            value.Contains(location, StringComparison.OrdinalIgnoreCase);
    }

    private async Task<object> BuildResponse(NetworkDisruption item)
    {
        var now = DateTime.UtcNow;
        var status = EffectiveStatus(item, now);

        var shipments = await _db.Shipments
            .AsNoTracking()
            .Where(x =>
                x.Status != "Delivered" &&
                x.Status != "Cancelled" &&
                x.Status != "Rejected")
            .Select(x => new
            {
                x.Id,
                x.TrackingNumber,
                x.Origin,
                x.Destination,
                x.Status,
                x.ExpectedDeliveryUtc
            })
            .ToListAsync();

        var affected = shipments
            .Where(x =>
                MatchesLocation(x.Origin, item.Location) ||
                MatchesLocation(x.Destination, item.Location))
            .ToList();

        return new
        {
            item.Id,
            item.Title,
            item.DisruptionType,
            item.Location,
            item.Severity,
            item.Description,
            item.StartsAtUtc,
            item.EndsAtUtc,
            status,
            item.ReportedByUserId,
            item.CreatedAtUtc,
            item.UpdatedAtUtc,
            item.ResolvedAtUtc,
            affectedShipmentCount = affected.Count,
            affectedShipments = affected
        };
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? status,
        [FromQuery] string? severity,
        [FromQuery] string? search)
    {
        if (!await Allowed("network.disruptions.read"))
            return Forbid();

        var items = await _db.NetworkDisruptions
            .AsNoTracking()
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        var now = DateTime.UtcNow;

        var result = items
            .Where(x =>
                string.IsNullOrWhiteSpace(status) ||
                EffectiveStatus(x, now).Equals(
                    status,
                    StringComparison.OrdinalIgnoreCase))
            .Where(x =>
                string.IsNullOrWhiteSpace(severity) ||
                x.Severity.Equals(
                    severity,
                    StringComparison.OrdinalIgnoreCase))
            .Where(x =>
                string.IsNullOrWhiteSpace(search) ||
                x.Title.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                x.Location.Contains(search, StringComparison.OrdinalIgnoreCase) ||
                x.Description.Contains(search, StringComparison.OrdinalIgnoreCase))
            .ToList();

        var responses = new List<object>();

        foreach (var item in result)
            responses.Add(await BuildResponse(item));

        return Ok(new
        {
            total = responses.Count,
            active = items.Count(x => EffectiveStatus(x, now) == "Active"),
            scheduled = items.Count(x => EffectiveStatus(x, now) == "Scheduled"),
            resolved = items.Count(x => EffectiveStatus(x, now) == "Resolved"),
            expired = items.Count(x => EffectiveStatus(x, now) == "Expired"),
            items = responses
        });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        if (!await Allowed("network.disruptions.read"))
            return Forbid();

        var item = await _db.NetworkDisruptions
            .AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id);

        if (item == null)
            return NotFound(new { message = "Disruption not found." });

        return Ok(await BuildResponse(item));
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] NetworkDisruptionRequest request)
    {
        if (!await Allowed("network.disruptions.manage"))
            return Forbid();

        var validation = Validate(request);

        if (validation != null)
            return BadRequest(new { message = validation });

        var item = new NetworkDisruption
        {
            Title = request.Title.Trim(),
            DisruptionType = request.DisruptionType,
            Location = request.Location.Trim(),
            Severity = request.Severity,
            Description = request.Description.Trim(),
            StartsAtUtc = request.StartsAtUtc,
            EndsAtUtc = request.EndsAtUtc,
            Status = "Active",
            ReportedByUserId = UserId(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.NetworkDisruptions.Add(item);
        await _db.SaveChangesAsync();

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = UserId(),
            Action = "NETWORK_DISRUPTION_CREATED",
            EntityType = "NetworkDisruption",
            EntityId = item.Id.ToString(),
            Details = $"Title={item.Title}; Location={item.Location}; Severity={item.Severity}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetById),
            new { id = item.Id },
            await BuildResponse(item)
        );
    }

    [HttpPut("{id:long}")]
    public async Task<IActionResult> Update(
        long id,
        [FromBody] NetworkDisruptionRequest request)
    {
        if (!await Allowed("network.disruptions.manage"))
            return Forbid();

        var validation = Validate(request);

        if (validation != null)
            return BadRequest(new { message = validation });

        var item = await _db.NetworkDisruptions
            .FirstOrDefaultAsync(x => x.Id == id);

        if (item == null)
            return NotFound(new { message = "Disruption not found." });

        if (item.Status == "Resolved")
            return Conflict(new { message = "Resolved disruptions cannot be edited." });

        item.Title = request.Title.Trim();
        item.DisruptionType = request.DisruptionType;
        item.Location = request.Location.Trim();
        item.Severity = request.Severity;
        item.Description = request.Description.Trim();
        item.StartsAtUtc = request.StartsAtUtc;
        item.EndsAtUtc = request.EndsAtUtc;
        item.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = UserId(),
            Action = "NETWORK_DISRUPTION_UPDATED",
            EntityType = "NetworkDisruption",
            EntityId = item.Id.ToString(),
            Details = $"Title={item.Title}; Location={item.Location}; Severity={item.Severity}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(await BuildResponse(item));
    }

    [HttpPost("{id:long}/resolve")]
    public async Task<IActionResult> Resolve(long id)
    {
        if (!await Allowed("network.disruptions.manage"))
            return Forbid();

        var item = await _db.NetworkDisruptions
            .FirstOrDefaultAsync(x => x.Id == id);

        if (item == null)
            return NotFound(new { message = "Disruption not found." });

        if (item.Status == "Resolved")
            return Conflict(new { message = "Disruption is already resolved." });

        item.Status = "Resolved";
        item.ResolvedAtUtc = DateTime.UtcNow;
        item.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = UserId(),
            Action = "NETWORK_DISRUPTION_RESOLVED",
            EntityType = "NetworkDisruption",
            EntityId = item.Id.ToString(),
            Details = $"Resolved disruption: {item.Title}",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(await BuildResponse(item));
    }

    private static string? Validate(NetworkDisruptionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title) ||
            request.Title.Trim().Length > 200)
            return "Title is required and must not exceed 200 characters.";

        if (!ValidType(request.DisruptionType))
            return "Invalid disruption type.";

        if (string.IsNullOrWhiteSpace(request.Location) ||
            request.Location.Trim().Length > 250)
            return "Location is required and must not exceed 250 characters.";

        if (!ValidSeverity(request.Severity))
            return "Severity must be Low, Medium, High or Critical.";

        if (string.IsNullOrWhiteSpace(request.Description) ||
            request.Description.Trim().Length > 2000)
            return "Description is required and must not exceed 2000 characters.";

        if (request.EndsAtUtc.HasValue &&
            request.EndsAtUtc.Value <= request.StartsAtUtc)
            return "End time must be later than start time.";

        return null;
    }
}

public sealed class NetworkDisruptionRequest
{
    public string Title { get; set; } = "";
    public string DisruptionType { get; set; } = "Other";
    public string Location { get; set; } = "";
    public string Severity { get; set; } = "Medium";
    public string Description { get; set; } = "";
    public DateTime StartsAtUtc { get; set; }
    public DateTime? EndsAtUtc { get; set; }
}

