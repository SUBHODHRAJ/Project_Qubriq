using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Qubriq.API.Data;
using Microsoft.AspNetCore.Authorization;
using Qubriq.API.Authorization;
using Qubriq.API.Services;
using Qubriq.API.Services.LoadOptimization;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new UtcDateTimeJsonConverter());
        options.JsonSerializerOptions.Converters.Add(new NullableUtcDateTimeJsonConverter());
    });
builder.Services.AddOpenApi();

// ==========================================
// MYSQL DATABASE CONFIGURATION
// ==========================================

var connectionString = builder.Configuration
    .GetConnectionString("QubriqDatabase");

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "QubriqDatabase connection string is missing.");
}

if (builder.Environment.IsEnvironment("Demo") ||
    string.Equals(Environment.GetEnvironmentVariable("QUBRIQ_DB_MODE"), "Demo", StringComparison.OrdinalIgnoreCase))
{
    var demoConn = builder.Configuration.GetConnectionString("QubriqDemoDatabase");
    connectionString = !string.IsNullOrWhiteSpace(demoConn)
        ? demoConn
        : System.Text.RegularExpressions.Regex.Replace(
            connectionString,
            @"(?i)Database\s*=\s*qubriq_dev",
            "Database=qubriq_demo");
}

builder.Services.AddDbContext<QubriqDbContext>(options =>
    options.UseMySQL(connectionString));
// ==========================================
// APPLICATION SERVICES
// ==========================================

builder.Services.AddScoped<AuthService>();
    builder.Services.AddScoped<RegistrationPolicyService>();
builder.Services.AddScoped<ILoadOptimizationService, LoadOptimizationService>();
builder.Services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();

// ==========================================
// JWT AUTHENTICATION CONFIGURATION
// ==========================================

var jwtSigningKey = builder.Configuration["Jwt:SigningKey"];
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

if (string.IsNullOrWhiteSpace(jwtSigningKey) ||
    string.IsNullOrWhiteSpace(jwtIssuer) ||
    string.IsNullOrWhiteSpace(jwtAudience))
{
    throw new InvalidOperationException(
        "JWT configuration is incomplete. Check .NET User Secrets.");
}

byte[] signingKeyBytes;

try
{
    signingKeyBytes = Convert.FromBase64String(jwtSigningKey);
}
catch (FormatException)
{
    throw new InvalidOperationException(
        "JWT signing key must be valid Base64.");
}

if (signingKeyBytes.Length < 32)
{
    throw new InvalidOperationException(
        "JWT signing key must contain at least 32 bytes.");
}

var signingKey = new SymmetricSecurityKey(signingKeyBytes);

builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme =
            JwtBearerDefaults.AuthenticationScheme;

        options.DefaultChallengeScheme =
            JwtBearerDefaults.AuthenticationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.RequireHttpsMetadata = !builder.Environment.IsDevelopment();
        options.SaveToken = false;
        options.MapInboundClaims = false;

        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = signingKey,

                ValidateIssuer = true,
                ValidIssuer = jwtIssuer,

                ValidateAudience = true,
                ValidAudience = jwtAudience,

                ValidateLifetime = true,
                RequireExpirationTime = true,

                ClockSkew = TimeSpan.FromSeconds(30),

                ValidAlgorithms = new[]
                {
                    SecurityAlgorithms.HmacSha256
                }
            };
    });

// ==========================================
// AUTHORIZATION
// ==========================================

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("BookingsRead", policy =>
        policy.RequireAuthenticatedUser()
            .AddRequirements(new PermissionRequirement(
                "bookings.read_all",
                "bookings.read_own")));

    options.AddPolicy("BookingsReadAll", policy =>
        policy.RequireAuthenticatedUser()
            .AddRequirements(new PermissionRequirement(
                "bookings.read_all")));

    options.AddPolicy("BookingsCreate", policy =>
        policy.RequireAuthenticatedUser()
            .AddRequirements(new PermissionRequirement(
                "bookings.create")));
    options.AddPolicy("AdminCustomerProvision", policy =>
    {
        policy.RequireAuthenticatedUser();
        policy.RequireRole("Admin");

        // Both permissions are required.
        policy.AddRequirements(
            new PermissionRequirement("users.create"));

        policy.AddRequirements(
            new PermissionRequirement("users.assign_role"));
    });
});

// ==========================================
// CORS & FORWARDED HEADERS CONFIGURATION
// ==========================================

var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>()?
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .ToArray();

if (allowedOrigins is null || allowedOrigins.Length == 0)
{
    allowedOrigins = new[] { "http://127.0.0.1:5173", "http://localhost:5173" };
}

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("QubriqFrontend", policy =>
    {
        policy
            .WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// ==========================================
// BUILD APPLICATION
// ==========================================

var app = builder.Build();

await RbacSeedService.EnsurePermissionsAsync(app.Services);
var isFreshInit = string.Equals(Environment.GetEnvironmentVariable("QUBRIQ_FRESH_INIT"), "true", StringComparison.OrdinalIgnoreCase);
var isDemoMode = app.Environment.IsEnvironment("Demo") ||
    string.Equals(Environment.GetEnvironmentVariable("QUBRIQ_DB_MODE"), "Demo", StringComparison.OrdinalIgnoreCase);
if (isFreshInit)
{
    var adminEmail = app.Configuration["AdminBootstrap:Email"] ?? "admin@qubriq.local";
    var adminPassword = app.Configuration["AdminBootstrap:Password"]
        ?? Environment.GetEnvironmentVariable("QUBRIQ_DEMO_PASSWORD");
    await RbacSeedService.EnsureSingleAdminAsync(app.Services, adminEmail, adminPassword);
    await RbacSeedService.EnsureDefaultFleetMasterAsync(app.Services);
}
else if (isDemoMode)
{
    await DemoDataSeedService.SeedAsync(
        app.Services,
        Environment.GetEnvironmentVariable("QUBRIQ_DEMO_PASSWORD"));
}
else if (app.Environment.IsDevelopment())
{
    await RbacSeedService.EnsureDemoAccountsAsync(
        app.Services,
        Environment.GetEnvironmentVariable("QUBRIQ_DEMO_PASSWORD"));
}

if (app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Demo"))
{
    app.MapOpenApi();
}

app.UseForwardedHeaders();

app.UseCors("QubriqFrontend");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// ==========================================
// DATABASE HEALTH ENDPOINT
// ==========================================

app.MapGet("/api/database/health",
    async (QubriqDbContext dbContext) =>
    {
        try
        {
            await dbContext.Database.OpenConnectionAsync();
            var activeDbName = dbContext.Database.GetDbConnection().Database;
            await dbContext.Database.CloseConnectionAsync();

            return Results.Ok(new
            {
                database = "MySQL",
                status = "Connected",
                databaseName = string.IsNullOrWhiteSpace(activeDbName) ? "unknown" : activeDbName
            });
        }
        catch (Exception ex)
        {
            app.Logger.LogError(
                ex,
                "Database connectivity check failed.");

            return Results.Problem(
                title: "Database connection failed",
                detail: app.Environment.IsDevelopment()
                    ? ex.GetBaseException().Message
                    : null,
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    });

// ==========================================
// ROOT ENDPOINT
// ==========================================

app.MapGet("/", () => Results.Ok(new
{
    application = "Qubriq API",
    status = "Running",
    version = "0.1.0",
    stage = 2
}));

app.Run();

sealed class UtcDateTimeJsonConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetDateTime();
        return value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        var utc = value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
        writer.WriteStringValue(utc);
    }
}

sealed class NullableUtcDateTimeJsonConverter : JsonConverter<DateTime?>
{
    public override DateTime? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Null)
            return null;

        var value = reader.GetDateTime();
        return value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
    }

    public override void Write(Utf8JsonWriter writer, DateTime? value, JsonSerializerOptions options)
    {
        if (!value.HasValue)
        {
            writer.WriteNullValue();
            return;
        }

        var utc = value.Value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value.Value, DateTimeKind.Utc)
            : value.Value.ToUniversalTime();
        writer.WriteStringValue(utc);
    }
}


