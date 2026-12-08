using System.Data;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.DTOs.Auth;
using Qubriq.API.Models;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/auth/bootstrap")]
public class AdminBootstrapController : ControllerBase
{
    private readonly QubriqDbContext _db;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    public AdminBootstrapController(
        QubriqDbContext db,
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        _db = db;
        _configuration = configuration;
        _environment = environment;
    }

    [AllowAnonymous]
    [HttpPost("admin")]
    public async Task<IActionResult> CreateFirstAdmin(
        [FromBody] BootstrapAdminRequest request)
    {
        // Never expose bootstrap outside Development.
        if (!_environment.IsDevelopment())
        {
            return NotFound();
        }

        var configuredSecret = _configuration["Bootstrap:Secret"];
        var suppliedSecret = Request.Headers["X-Qubriq-Bootstrap-Key"].ToString();

        if (string.IsNullOrWhiteSpace(configuredSecret) ||
            string.IsNullOrWhiteSpace(suppliedSecret))
        {
            return Unauthorized(new
            {
                message = "Invalid bootstrap credentials."
            });
        }

        var expectedBytes = Encoding.UTF8.GetBytes(configuredSecret);
        var suppliedBytes = Encoding.UTF8.GetBytes(suppliedSecret);

        if (expectedBytes.Length != suppliedBytes.Length ||
            !CryptographicOperations.FixedTimeEquals(
                expectedBytes,
                suppliedBytes))
        {
            return Unauthorized(new
            {
                message = "Invalid bootstrap credentials."
            });
        }

        var fullName = request.FullName.Trim();
        var email = request.Email.Trim().ToLowerInvariant();

        if (string.IsNullOrWhiteSpace(fullName) ||
            string.IsNullOrWhiteSpace(email))
        {
            return BadRequest(new
            {
                message = "Full name and email are required."
            });
        }

        await using var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            // Bootstrap is permitted only for a completely empty user table.
            var existingUser = await _db.Users.AnyAsync();

            if (existingUser)
            {
                await transaction.RollbackAsync();

                return Conflict(new
                {
                    message = "Bootstrap is disabled because a user account already exists."
                });
            }

            var adminRole = await _db.Roles
                .FirstOrDefaultAsync(x => x.Name == "Admin");

            if (adminRole == null)
            {
                await transaction.RollbackAsync();

                return StatusCode(500, new
                {
                    message = "Admin role is missing. Verify RBAC seed data."
                });
            }

            var user = new User
            {
                FullName = fullName,
                Email = email,
                EmailVerified = true,
                PasswordHash = null,
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            };

            var passwordHasher = new PasswordHasher<User>();

            user.PasswordHash = passwordHasher.HashPassword(
                user,
                request.Password);

            _db.Users.Add(user);

            await _db.SaveChangesAsync();

            var userRole = new UserRole
            {
                UserId = user.Id,
                RoleId = adminRole.Id,
                AssignedAtUtc = DateTime.UtcNow
            };

            _db.UserRoles.Add(userRole);

            await _db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Created(
                "/api/auth/login",
                new
                {
                    message = "Initial Admin account created successfully.",
                    userId = user.Id,
                    fullName = user.FullName,
                    email = user.Email,
                    role = "Admin",
                    nextStep = "Sign in using POST /api/auth/login."
                });
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();

            return Conflict(new
            {
                message = "Account creation conflicted with existing database data."
            });
        }
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("demo/reset-packages")]
    public async Task<IActionResult> ResetDemoPackages()
    {
        var isDemoMode = _environment.IsEnvironment("Demo") ||
            string.Equals(Environment.GetEnvironmentVariable("QUBRIQ_DB_MODE"), "Demo", StringComparison.OrdinalIgnoreCase);
        if (!isDemoMode)
            return Forbid();

        await _db.PackagePlacements.ExecuteDeleteAsync();
        await _db.LoadingPlanApprovals.ExecuteDeleteAsync();
        await _db.OptimizationRuns.ExecuteDeleteAsync();
        await _db.ShipmentPackages.ExecuteDeleteAsync();
        await _db.DeliveryProofs.ExecuteDeleteAsync();
        await _db.ShipmentRecipients.ExecuteDeleteAsync();
        await _db.RoutePlans.ExecuteDeleteAsync();
        await _db.EWayBills.ExecuteDeleteAsync();
        await _db.ShipmentAssignments.ExecuteDeleteAsync();
        await _db.Shipments.ExecuteDeleteAsync();
        await _db.NetworkDisruptions.ExecuteDeleteAsync();

        await _db.Vehicles.ExecuteUpdateAsync(s => s.SetProperty(v => v.Status, "Available"));
        await _db.Drivers.ExecuteUpdateAsync(s => s.SetProperty(d => d.Status, "Available"));

        return Ok(new { message = "All demo shipments, packages, assignments, and disruptions have been cleared." });
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("demo/reset-all")]
    public async Task<IActionResult> ResetDemoAll()
    {
        var isDemoMode = _environment.IsEnvironment("Demo") ||
            string.Equals(Environment.GetEnvironmentVariable("QUBRIQ_DB_MODE"), "Demo", StringComparison.OrdinalIgnoreCase);
        if (!isDemoMode)
            return Forbid();

        var adminId = await _db.Users
            .Where(u => u.Email == "admin@qubriq.local")
            .Select(u => u.Id)
            .FirstOrDefaultAsync();

        await _db.PackagePlacements.ExecuteDeleteAsync();
        await _db.LoadingPlanApprovals.ExecuteDeleteAsync();
        await _db.OptimizationRuns.ExecuteDeleteAsync();
        await _db.ShipmentPackages.ExecuteDeleteAsync();
        await _db.DeliveryProofs.ExecuteDeleteAsync();
        await _db.ShipmentRecipients.ExecuteDeleteAsync();
        await _db.RoutePlans.ExecuteDeleteAsync();
        await _db.EWayBills.ExecuteDeleteAsync();
        await _db.ShipmentAssignments.ExecuteDeleteAsync();
        await _db.SupportMessages.ExecuteDeleteAsync();
        await _db.SupportConversations.ExecuteDeleteAsync();
        await _db.Payments.ExecuteDeleteAsync();
        await _db.Invoices.ExecuteDeleteAsync();
        await _db.Expenses.ExecuteDeleteAsync();
        await _db.Shipments.ExecuteDeleteAsync();
        await _db.NetworkDisruptions.ExecuteDeleteAsync();

        await _db.Drivers.ExecuteDeleteAsync();
        await _db.Vehicles.ExecuteDeleteAsync();
        await _db.Customers.ExecuteDeleteAsync();
        await _db.AuditLogs.ExecuteDeleteAsync();
        await _db.ExternalLogins.Where(x => x.UserId != adminId).ExecuteDeleteAsync();
        await _db.UserRoles.Where(x => x.UserId != adminId).ExecuteDeleteAsync();
        await _db.Users.Where(x => x.Id != adminId).ExecuteDeleteAsync();

        return Ok(new { message = "All customers, non-admin logins, shipments, packages, and fleet details have been removed." });
    }
}
