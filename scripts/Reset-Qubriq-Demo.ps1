# ============================================================
# QUBRIQ - SAFE DEMO DATABASE RESET & SEED SCRIPT
# Operates ONLY on qubriq_demo. Refuses qubriq_dev or unknown DB.
# Windows PowerShell 5.1 compatible.
# ============================================================

param(
    [switch]$ConfirmReset,
    [string]$TargetDatabase = "qubriq_demo"
)

$ErrorActionPreference = "Stop"

if ($TargetDatabase -ne "qubriq_demo") {
    Write-Error "SAFETY BLOCK: TargetDatabase must be 'qubriq_demo'. Refusing to operate on '$TargetDatabase'."
    exit 1
}

if (-not $ConfirmReset) {
    $answer = Read-Host "Type RESET_QUBRIQ_DEMO to confirm clearing and reseeding '$TargetDatabase'"
    if ($answer -ne "RESET_QUBRIQ_DEMO") {
        Write-Host "Cancelled. No database changes made." -ForegroundColor Yellow
        exit 1
    }
}

$DemoPassword = $env:QUBRIQ_DEMO_PASSWORD
if ([string]::IsNullOrWhiteSpace($DemoPassword) -or $DemoPassword.Length -lt 12) {
    Write-Error "Set QUBRIQ_DEMO_PASSWORD (minimum 12 characters) before running Reset-Qubriq-Demo.ps1."
    exit 1
}

$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend\Qubriq.API"
$MysqlExe = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"
$MysqldumpExe = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"

$secretsRaw = dotnet user-secrets list --project $Backend
$connLine = ($secretsRaw | Where-Object { $_ -match '^ConnectionStrings:QubriqDatabase\s*=' }) | Select-Object -First 1
if (-not $connLine) {
    Write-Error "ConnectionStrings:QubriqDatabase not found in user-secrets."
    exit 1
}

$connStr = ($connLine -split '=', 2)[1].Trim()
$parts = @{}
foreach ($kv in ($connStr -split ';')) {
    if ($kv -match '^\s*([^=]+)=(.*)$') { $parts[$matches[1].Trim().ToLower()] = $matches[2].Trim() }
}
$server = if ($parts['server']) { $parts['server'] } else { '127.0.0.1' }
$port = if ($parts['port']) { $parts['port'] } else { '3306' }
$uid = if ($parts['user id']) { $parts['user id'] } elseif ($parts['uid']) { $parts['uid'] } else { $parts['user'] }
$dbPassword = if ($parts['password']) { $parts['password'] } else { $parts['pwd'] }

$env:MYSQL_PWD = $dbPassword
try {
    $dbCheck = & $MysqlExe -h $server -P $port -u $uid -N -B -e "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME='qubriq_demo';" 2>&1
    if ($LASTEXITCODE -ne 0 -or $dbCheck -ne "qubriq_demo") {
        Write-Error "Database 'qubriq_demo' is missing or inaccessible to '$uid'. Grant access or create qubriq_demo first. Details: $dbCheck"
        exit 1
    }

    # Ensure EF Core migrations are applied to qubriq_demo
    $demoConnStr = $connStr -replace '(?i)Database\s*=\s*qubriq_dev', 'Database=qubriq_demo'
    $env:ConnectionStrings__QubriqDatabase = $demoConnStr
    Push-Location $Backend
    try {
        dotnet ef database update --no-build | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Error "dotnet ef database update failed on qubriq_demo."
            exit 1
        }
    } finally {
        Pop-Location
        $env:ConnectionStrings__QubriqDatabase = $null
    }

    # Ensure RBAC reference tables (Roles, Permissions, RolePermissions) exist in qubriq_demo
    $rbacCount = [int](& $MysqlExe -h $server -P $port -u $uid -N -B -e "SELECT COUNT(*) FROM qubriq_demo.Roles;")
    if ($rbacCount -eq 0) {
        $rbacSync = @"
INSERT IGNORE INTO qubriq_demo.Roles (Id, Name, Description)
SELECT Id, Name, Description FROM qubriq_dev.Roles;
INSERT IGNORE INTO qubriq_demo.Permissions (Id, Code, Module, Action, Description)
SELECT Id, Code, Module, Action, Description FROM qubriq_dev.Permissions;
INSERT IGNORE INTO qubriq_demo.RolePermissions (RoleId, PermissionId, IsAllowed, AssignedAtUtc)
SELECT RoleId, PermissionId, IsAllowed, AssignedAtUtc FROM qubriq_dev.RolePermissions;
"@
        & $MysqlExe -h $server -P $port -u $uid -e $rbacSync
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Failed to copy RBAC reference data into qubriq_demo."
            exit 1
        }
        Write-Host "[OK] Synced RBAC reference tables (Roles, Permissions, RolePermissions) to qubriq_demo" -ForegroundColor Cyan
    }

    # Pre-reset safety backup of qubriq_demo
    $backupDir = "S:\Qubriq_Support\Old_SQL_Scripts"
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
    $ts = Get-Date -Format "yyyyMMdd_HHmmss"
    $preBackup = Join-Path $backupDir "qubriq_demo_pre_reset_$ts.sql"
    & $MysqldumpExe -h $server -P $port -u $uid --no-tablespaces --single-transaction qubriq_demo | Out-File -FilePath $preBackup -Encoding utf8
    Write-Host "[OK] Pre-reset backup saved: $preBackup" -ForegroundColor Cyan

    # Dependency-safe reset of application tables ONLY (preserves __EFMigrationsHistory, Roles, Permissions, RolePermissions, AccountRegistrationPolicies)
    $resetSql = @"
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE SupportMessages;
TRUNCATE TABLE SupportConversations;
TRUNCATE TABLE Payments;
TRUNCATE TABLE Expenses;
TRUNCATE TABLE Invoices;
TRUNCATE TABLE DeliveryProofs;
TRUNCATE TABLE ShipmentRecipients;
TRUNCATE TABLE PackagePlacements;
TRUNCATE TABLE LoadingPlanApprovals;
TRUNCATE TABLE OptimizationRuns;
TRUNCATE TABLE RoutePlans;
TRUNCATE TABLE EWayBills;
TRUNCATE TABLE NetworkDisruptions;
TRUNCATE TABLE ShipmentAssignments;
TRUNCATE TABLE ShipmentPackages;
TRUNCATE TABLE Shipments;
TRUNCATE TABLE Drivers;
TRUNCATE TABLE Vehicles;
TRUNCATE TABLE Customers;
TRUNCATE TABLE AuditLogs;
TRUNCATE TABLE ExternalLogins;
TRUNCATE TABLE UserRoles;
TRUNCATE TABLE Users;
SET FOREIGN_KEY_CHECKS = 1;
"@
    & $MysqlExe -h $server -P $port -u $uid qubriq_demo -e $resetSql
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to clear demo tables in qubriq_demo."
        exit 1
    }
}
finally {
    $env:MYSQL_PWD = $null
}

# Trigger DemoDataSeedService via temporary Demo API boot on port 5099
$env:ASPNETCORE_ENVIRONMENT = "Demo"
$env:QUBRIQ_DB_MODE = "Demo"
$proc = Start-Process -FilePath "dotnet" -ArgumentList "run --no-build --urls http://127.0.0.1:5099" -WorkingDirectory $Backend -PassThru -WindowStyle Hidden
try {
    $ready = $false
    $deadline = (Get-Date).AddSeconds(35)
    while ((Get-Date) -lt $deadline) {
        try {
            $h = Invoke-RestMethod -Uri "http://127.0.0.1:5099/api/health" -TimeoutSec 3
            if ($h.status -eq "Healthy") { $ready = $true; break }
        } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ready) {
        Write-Error "Demo API failed to start for seeding."
        exit 1
    }

    foreach ($email in @("admin@gmail.com", "operations@gmail.com", "customer@gmail.com", "recipient@gmail.com")) {
        $login = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:5099/api/auth/login" -ContentType "application/json" -Body (@{ Email = $email; Password = $DemoPassword } | ConvertTo-Json)
        Write-Host "[OK] Verified login: $email ($($login.user.roles -join ','))" -ForegroundColor Green
    }

    $env:MYSQL_PWD = $dbPassword
    try {
        Write-Host "`n--- Exact Seeded Record Counts (qubriq_demo) ---" -ForegroundColor Cyan
        $tables = & $MysqlExe -h $server -P $port -u $uid -N -B -e "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA='qubriq_demo' ORDER BY TABLE_NAME;"
        if ($LASTEXITCODE -ne 0) { throw "Failed to query qubriq_demo table list." }
        foreach ($t in $tables) {
            $cnt = & $MysqlExe -h $server -P $port -u $uid -N -B -e "SELECT COUNT(*) FROM qubriq_demo.``$t``;"
            Write-Host ("{0,-32} {1}" -f $t, $cnt)
        }
    } finally { $env:MYSQL_PWD = $null }
}
finally {
    if ($proc -and (-not $proc.HasExited)) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "qubriq_demo reset and seeded successfully." -ForegroundColor Cyan
