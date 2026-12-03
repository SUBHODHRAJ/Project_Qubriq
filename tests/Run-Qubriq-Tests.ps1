# ============================================================
# QUBRIQ - CUMULATIVE AUTOMATED TEST RUNNER
# Covers Groups A-H: Build, Startup, Auth, RBAC, Modules,
# Data Integrity, and Complete 4-Role Shipment Lifecycle.
# Windows PowerShell 5.1 compatible.
# ============================================================

param(
    [string]$ApiUrl = "http://127.0.0.1:5066",
    [string]$FrontendUrl = "http://127.0.0.1:5173",
    [string]$ExpectedDatabase = "qubriq_demo",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Frontend = Join-Path $Root "frontend"
$Backend = Join-Path $Root "backend\Qubriq.API"
$Logs = Join-Path $PSScriptRoot "logs"
New-Item -ItemType Directory -Path $Logs -Force | Out-Null

$DemoPassword = $env:QUBRIQ_DEMO_PASSWORD
if ([string]::IsNullOrWhiteSpace($DemoPassword)) {
    throw "Set QUBRIQ_DEMO_PASSWORD environment variable before running tests."
}

$Results = @()
$ApiProcess = $null
$StartedLocalApi = $false

function Add-Result {
    param(
        [string]$Group,
        [string]$Name,
        [bool]$Passed,
        [string]$Details
    )
    $Status = if ($Passed) { "PASS" } else { "FAIL" }
    $Color = if ($Passed) { "Green" } else { "Red" }
    Write-Host "[$Status] [$Group] $Name : $Details" -ForegroundColor $Color
    $script:Results += [PSCustomObject]@{
        Group   = $Group
        Test    = $Name
        Result  = $Status
        Details = $Details
    }
}

function Invoke-Api {
    param(
        [string]$Method = "GET",
        [string]$Path,
        [string]$Token = "",
        [object]$Body = $null
    )
    $headers = @{}
    if (-not [string]::IsNullOrWhiteSpace($Token)) {
        $headers["Authorization"] = "Bearer $Token"
    }
    $params = @{
        Uri         = "$ApiUrl$Path"
        Method      = $Method
        Headers     = $headers
        TimeoutSec  = 15
    }
    if ($null -ne $Body) {
        $params["ContentType"] = "application/json"
        $params["Body"] = ($Body | ConvertTo-Json -Depth 10)
    }
    $res = Invoke-RestMethod @params
    return ,$res
}

function Get-HttpStatusCode {
    param([scriptblock]$Action)
    try {
        & $Action | Out-Null
        return 200
    }
    catch {
        if ($_.Exception.Response) {
            return [int]$_.Exception.Response.StatusCode
        }
        return -1
    }
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "       QUBRIQ CUMULATIVE TEST SUITE" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

try {
    # ------------------------------------------------------------
    # GROUP A: BUILD & MIGRATION VERIFICATION
    # ------------------------------------------------------------
    if (-not $SkipBuild) {
        Push-Location $Frontend
        try {
            $prevEap = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            $out = npm run build 2>&1
            $code = $LASTEXITCODE
            $ErrorActionPreference = $prevEap
            $out | Out-File "$Logs\frontend_build.log"
            Add-Result "A-Build" "Frontend production build" ($code -eq 0 -and (Test-Path "$Frontend\dist\index.html")) "Exit code: $code"
        } finally { Pop-Location }

        Push-Location $Backend
        try {
            $prevEap = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            $out = dotnet build --no-restore 2>&1
            $code = $LASTEXITCODE
            $ErrorActionPreference = $prevEap
            $out | Out-File "$Logs\backend_build.log"
            Add-Result "A-Build" "Backend build" ($code -eq 0) "Exit code: $code"
        } finally { Pop-Location }
    } else {
        Add-Result "A-Build" "Build check" $true "Skipped via -SkipBuild (already built)."
    }

    Push-Location $Backend
    try {
        $migs = dotnet ef migrations list --no-build 2>&1
        $migOk = ($LASTEXITCODE -eq 0) -and (-not ($migs -match "\(Pending\)"))
        Add-Result "A-Build" "EF Core migrations consistency" $migOk "No pending migrations."
    } finally { Pop-Location }

    # ------------------------------------------------------------
    # GROUP B: APPLICATION STARTUP & HEALTH
    # ------------------------------------------------------------
    $ApiReady = $false
    try {
        $h = Invoke-Api -Path "/api/health"
        if ($h.status -eq "Healthy") { $ApiReady = $true }
    } catch {}

    if (-not $ApiReady) {
        $env:ASPNETCORE_ENVIRONMENT = "Development"
        $ApiProcess = Start-Process -FilePath "dotnet" -ArgumentList "run --no-build --urls `"$ApiUrl`"" -WorkingDirectory $Backend -PassThru -WindowStyle Hidden -RedirectStandardOutput "$Logs\api_stdout.log" -RedirectStandardError "$Logs\api_stderr.log"
        $StartedLocalApi = $true
        $deadline = (Get-Date).AddSeconds(35)
        while ((Get-Date) -lt $deadline) {
            try {
                $h = Invoke-Api -Path "/api/health"
                if ($h.status -eq "Healthy") { $ApiReady = $true; break }
            } catch { Start-Sleep -Seconds 1 }
        }
    }

    Add-Result "B-Startup" "Backend API reachable" $ApiReady "URL: $ApiUrl"

    $rootRes = Invoke-Api -Path "/"
    Add-Result "B-Startup" "API root endpoint" ($rootRes.application -eq "Qubriq API" -and $rootRes.status -eq "Running") "Stage $($rootRes.stage)"

    $healthRes = Invoke-Api -Path "/api/health"
    Add-Result "B-Startup" "API health endpoint" ($healthRes.status -eq "Healthy") "Healthy"

    $dbHealth = Invoke-Api -Path "/api/database/health"
    Add-Result "B-Startup" "MySQL database connectivity" ($dbHealth.status -eq "Connected" -and $dbHealth.databaseName -eq $ExpectedDatabase) "Database: $($dbHealth.databaseName)"

    $openApi = Invoke-Api -Path "/openapi/v1.json"
    Add-Result "B-Startup" "OpenAPI specification" ($null -ne $openApi.openapi) "OpenAPI $($openApi.openapi)"

    $feStatus = Get-HttpStatusCode { Invoke-WebRequest -Uri $FrontendUrl -UseBasicParsing -TimeoutSec 5 }
    Add-Result "B-Startup" "Frontend dev server reachable" ($feStatus -eq 200) "HTTP $feStatus at $FrontendUrl"

    # ------------------------------------------------------------
    # GROUP C: AUTHENTICATION
    # ------------------------------------------------------------
    $adminEmail = if ($ExpectedDatabase -eq "qubriq_demo") { "admin@gmail.com" } else { "demo.admin@qubriq.local" }
    $dispEmail = if ($ExpectedDatabase -eq "qubriq_demo") { "operations@gmail.com" } else { "demo.dispatcher@qubriq.local" }
    $custEmail = if ($ExpectedDatabase -eq "qubriq_demo") { "customer@gmail.com" } else { "demo.customer@qubriq.local" }
    $driverEmail = if ($ExpectedDatabase -eq "qubriq_demo") { "recipient@gmail.com" } else { "demo.driver@qubriq.local" }

    $adminLogin = Invoke-Api -Method POST -Path "/api/auth/login" -Body @{ Email = $adminEmail; Password = $DemoPassword }
    $adminToken = $adminLogin.accessToken
    Add-Result "C-Auth" "Admin login" (-not [string]::IsNullOrWhiteSpace($adminToken)) "Role: $($adminLogin.user.roles -join ',')"

    $dispLogin = Invoke-Api -Method POST -Path "/api/auth/login" -Body @{ Email = $dispEmail; Password = $DemoPassword }
    $dispToken = $dispLogin.accessToken
    Add-Result "C-Auth" "OperationsDispatcher login" (-not [string]::IsNullOrWhiteSpace($dispToken)) "Role: $($dispLogin.user.roles -join ',')"

    $custLogin = Invoke-Api -Method POST -Path "/api/auth/login" -Body @{ Email = $custEmail; Password = $DemoPassword }
    $custToken = $custLogin.accessToken
    Add-Result "C-Auth" "BookingCustomer login" (-not [string]::IsNullOrWhiteSpace($custToken)) "Role: $($custLogin.user.roles -join ',')"

    $driverLogin = Invoke-Api -Method POST -Path "/api/auth/login" -Body @{ Email = $driverEmail; Password = $DemoPassword }
    $driverToken = $driverLogin.accessToken
    Add-Result "C-Auth" "ShipmentRecipient login" (-not [string]::IsNullOrWhiteSpace($driverToken)) "Role: $($driverLogin.user.roles -join ',') ($($driverLogin.user.recipientType))"

    $badLoginStatus = Get-HttpStatusCode { Invoke-Api -Method POST -Path "/api/auth/login" -Body @{ Email = $adminEmail; Password = "WrongPassword123!" } }
    Add-Result "C-Auth" "Invalid password rejected" ($badLoginStatus -eq 401) "HTTP $badLoginStatus"

    $noTokenStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/dispatcher/dashboard" }
    Add-Result "C-Auth" "Missing JWT rejected" ($noTokenStatus -eq 401) "HTTP $noTokenStatus"

    $badTokenStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/dispatcher/dashboard" -Token "invalid.jwt.token" }
    Add-Result "C-Auth" "Invalid JWT rejected" ($badTokenStatus -eq 401) "HTTP $badTokenStatus"

    # ------------------------------------------------------------
    # GROUP D: AUTHORIZATION & OWNERSHIP
    # ------------------------------------------------------------
    $custAdminStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/admin/users" -Token $custToken }
    Add-Result "D-RBAC" "Customer blocked from Admin Users" ($custAdminStatus -eq 403) "HTTP $custAdminStatus"

    $dispFinanceStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/finance/summary" -Token $dispToken }
    Add-Result "D-RBAC" "Dispatcher blocked from Finance" ($dispFinanceStatus -eq 403) "HTTP $dispFinanceStatus"

    $dispSettingsStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/admin/settings/registration" -Token $dispToken }
    Add-Result "D-RBAC" "Dispatcher blocked from Admin Settings" ($dispSettingsStatus -eq 403) "HTTP $dispSettingsStatus"

    $driverDispatchStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/dispatcher/shipments" -Token $driverToken }
    Add-Result "D-RBAC" "Recipient blocked from Dispatcher shipments" ($driverDispatchStatus -eq 403) "HTTP $driverDispatchStatus"

    $custForeignStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/operations/shipments" -Token $custToken }
    Add-Result "D-RBAC" "Customer blocked from internal operations" ($custForeignStatus -eq 403) "HTTP $custForeignStatus"

    # ------------------------------------------------------------
    # GROUP H & E & F: COMPLETE 4-ROLE WORKFLOW + MODULE APIs + INTEGRITY
    # ------------------------------------------------------------
    # Step 1: Admin verifies dashboard, users, fleet, finance, settings
    $adminDash = Invoke-Api -Path "/api/dispatcher/dashboard" -Token $adminToken
    $adminUsers = Invoke-Api -Path "/api/admin/users" -Token $adminToken
    $regPolicy = Invoke-Api -Path "/api/admin/settings/registration" -Token $adminToken
    Add-Result "H-Workflow" "Step 1 - Admin dashboard, users & settings" ($null -ne $adminDash.bookings -and $adminUsers.Count -ge 4 -and $null -ne $regPolicy) "Users: $($adminUsers.Count)"

    # Step 2: BookingCustomer creates booking
    $pickupUtc = (Get-Date).ToUniversalTime().AddHours(2).ToString("o")
    $expectedUtc = (Get-Date).ToUniversalTime().AddHours(48).ToString("o")
    $newBooking = Invoke-Api -Method POST -Path "/api/bookings" -Token $custToken -Body @{
        Origin = "Bengaluru Hub"
        Destination = "Chennai Port"
        CargoName = "Precision Medical Sensors"
        CargoCategory = "Electronics"
        PackageCount = 2
        TotalWeightKg = 120
        LengthCm = 80
        WidthCm = 60
        HeightCm = 50
        IsFragile = $true
        SpecialHandlingRequirements = "Keep upright, shock sensitive"
        Priority = "High"
        PickupDateUtc = $pickupUtc
        ExpectedDeliveryUtc = $expectedUtc
        DeliveryTimeWindow = "9 AM - 12 PM"
        Status = "Confirmed"
    }
    $shipmentId = [long]$newBooking.id
    $trackingNumber = $newBooking.trackingNumber
    Add-Result "H-Workflow" "Step 2 - BookingCustomer creates booking" ($shipmentId -gt 0 -and -not [string]::IsNullOrWhiteSpace($trackingNumber)) "ShipmentId=$shipmentId, Tracking=$trackingNumber"

    $custBookings = Invoke-Api -Path "/api/bookings" -Token $custToken
    Add-Result "D-RBAC" "BookingCustomer sees own booking" ($custBookings.id -contains $shipmentId) "Own bookings count: $($custBookings.Count)"

    # Verify Recipient cannot view unassigned shipment yet
    $unassignedRecipientStatus = Get-HttpStatusCode { Invoke-Api -Path "/api/recipient/shipments/$shipmentId" -Token $driverToken }
    Add-Result "D-RBAC" "Recipient blocked from unassigned shipment" ($unassignedRecipientStatus -eq 404) "HTTP $unassignedRecipientStatus"

    # Step 3: OperationsDispatcher verifies auto-created cargo package (Defect 1), adds another package, assigns fleet, optimizes, approves, E-Way Bill, route, dispatch
    $autoPkgs = Invoke-Api -Path "/api/shipments/$shipmentId/packages" -Token $dispToken
    Add-Result "E-Modules" "Booking auto-creates initial cargo package" ($autoPkgs.Count -ge 1 -and $autoPkgs[0].packageCode -eq "PKG-001" -and $autoPkgs[0].quantity -eq 2) "Auto packages: $($autoPkgs.Count)"

    $pkg = Invoke-Api -Method POST -Path "/api/shipments/$shipmentId/packages" -Token $dispToken -Body @{
        Description = "Sensor Crate B"
        PackageCode = "PKG-A2"
        Category = "Electronics"
        Quantity = 1
        LengthCm = 60
        WidthCm = 50
        HeightCm = 40
        WeightKg = 40
        IsFragile = $true
        SpecialHandlingRequirements = "Top load only"
    }
    Add-Result "E-Modules" "Cargo package added" ($pkg.id -gt 0) "PackageId=$($pkg.id)"

    $vehicles = Invoke-Api -Path "/api/fleet/vehicles" -Token $dispToken
    $drivers = Invoke-Api -Path "/api/fleet/drivers" -Token $dispToken
    $availVehicle = $vehicles | Where-Object { $_.status -eq "Available" } | Select-Object -First 1
    $availDriver = $drivers | Where-Object { $_.userId -eq $driverLogin.user.id -and $_.status -eq "Available" } | Select-Object -First 1
    if ($null -eq $availDriver) { $availDriver = $drivers | Where-Object { $_.status -eq "Available" -and $null -ne $_.userId } | Select-Object -First 1 }

    $assignment = Invoke-Api -Method POST -Path "/api/fleet/assignments" -Token $dispToken -Body @{
        ShipmentId = $shipmentId
        DriverId   = $availDriver.id
        VehicleId  = $availVehicle.id
    }
    Add-Result "E-Modules" "Fleet vehicle & driver assigned" ($assignment.status -eq "Assigned") "AssignmentId=$($assignment.id), Vehicle=$($availVehicle.registrationNumber)"

    # Data integrity: duplicate assignment blocked
    $dupAssignStatus = Get-HttpStatusCode {
        Invoke-Api -Method POST -Path "/api/fleet/assignments" -Token $dispToken -Body @{
            ShipmentId = $shipmentId; DriverId = $availDriver.id; VehicleId = $availVehicle.id
        }
    }
    Add-Result "F-Integrity" "Duplicate assignment rejected" ($dupAssignStatus -eq 409) "HTTP $dupAssignStatus"

    # 3D Optimization
    $optRun = Invoke-Api -Method POST -Path "/api/load-optimization/shipments/$shipmentId/vehicles/$($availVehicle.id)/optimize" -Token $dispToken
    $runId = [long]$optRun.optimizationRunId
    Add-Result "E-Modules" "3D Cargo Optimization run" ($runId -gt 0 -and $optRun.result.isFeasible -eq $true) "RunId=$runId, Placed=$($optRun.result.placedPackages)/$($optRun.result.totalPackages)"

    # Loading Plan Approval
    $approval = Invoke-Api -Method POST -Path "/api/load-optimization/approvals/$runId" -Token $dispToken -Body @{
        Decision = "Approved"
        Comments = "Verified fragile placement and axle distribution."
    }
    Add-Result "E-Modules" "Loading plan approved" ($approval.decision -eq "Approved") "RunId=$runId"

    # E-Way Bill
    $ewbNum = "EWB-" + (Get-Random -Minimum 100000 -Maximum 999999)
    $ewb = Invoke-Api -Method POST -Path "/api/compliance/eway-bills" -Token $dispToken -Body @{
        ShipmentId = $shipmentId
        BillNumber = $ewbNum
        DocumentNumber = "INV-DOC-101"
        DocumentDateUtc = (Get-Date).ToUniversalTime().ToString("o")
        ValidUntilUtc = (Get-Date).ToUniversalTime().AddDays(3).ToString("o")
        DistanceKm = 350
        TransporterName = "Qubriq Express"
        VehicleNumber = $availVehicle.registrationNumber
    }
    Add-Result "E-Modules" "E-Way Bill created" ($ewb.id -gt 0) "BillNumber=$ewbNum"

    # Route Plan + Schedule Validation (Defect 10) + E-Way Bill Association (Defect 2) + Dispatch
    $pastDepStatus = Get-HttpStatusCode {
        Invoke-Api -Method POST -Path "/api/route-planning" -Token $dispToken -Body @{
            ShipmentId = $shipmentId
            AssignmentId = $assignment.id
            PlannedDistanceKm = 345
            EstimatedDurationMinutes = 360
            PlannedDepartureUtc = (Get-Date).ToUniversalTime().AddDays(-2).ToString("o")
            Notes = "Invalid pre-pickup schedule"
        }
    }
    Add-Result "F-Integrity" "Pre-pickup route departure rejected" ($pastDepStatus -eq 400) "HTTP $pastDepStatus"

    $routePlan = Invoke-Api -Method POST -Path "/api/route-planning" -Token $dispToken -Body @{
        ShipmentId = $shipmentId
        AssignmentId = $assignment.id
        PlannedDistanceKm = 345
        EstimatedDurationMinutes = 360
        PlannedDepartureUtc = $pickupUtc
        Notes = "NH48 corridor"
    }
    $routeId = [long]$routePlan.id
    $hasLinkedEwb = ($null -ne $routePlan.eWayBill -and $routePlan.eWayBill.billNumber -eq $ewbNum)
    $dispatched = Invoke-Api -Method POST -Path "/api/route-planning/$routeId/status" -Token $dispToken -Body @{ Status = "Dispatched" }
    Add-Result "E-Modules" "Route plan linked E-Way Bill & dispatched" ($dispatched.status -eq "Dispatched" -and $hasLinkedEwb) "RoutePlanId=$routeId, EWayBill=$ewbNum"

    # Predictive Intelligence, Network Disruptions, Qubriq Connect, Tracking
    $pred = Invoke-Api -Path "/api/predictive-intelligence" -Token $dispToken
    Add-Result "E-Modules" "Predictive Intelligence" ($pred.assessmentType -eq "RuleBased" -and $pred.items.Count -ge 1) "Items: $($pred.items.Count)"

    $disruption = Invoke-Api -Method POST -Path "/api/network-disruptions" -Token $dispToken -Body @{
        Title = "NH48 Toll Maintenance"
        DisruptionType = "Traffic"
        Location = "Chennai"
        Severity = "Medium"
        Description = "Minor lane restriction near Chennai bypass"
        StartsAtUtc = (Get-Date).ToUniversalTime().ToString("o")
    }
    Add-Result "E-Modules" "Network Disruption Intelligence" ($disruption.id -gt 0) "DisruptionId=$($disruption.id)"

    $conv = Invoke-Api -Method POST -Path "/api/support/conversations" -Token $dispToken -Body @{
        ShipmentId = $shipmentId
        ContactName = "Qubriq Demo Customer"
        PhoneNumber = "+91-9800000001"
        Subject = "Fragile handling confirmation for $trackingNumber"
        Channel = "Internal"
    }
    $draftMsg = Invoke-Api -Method POST -Path "/api/support/conversations/$($conv.id)/messages" -Token $dispToken -Body @{
        Content = "Confirmed: shipment $trackingNumber has been dispatched with approved loading plan."
    }
    Add-Result "E-Modules" "Qubriq Connect conversation & draft" ($conv.id -gt 0 -and $draftMsg.deliveryStatus -eq "Draft") "ConversationId=$($conv.id)"

    $opsTrack = Invoke-Api -Path "/api/operations/shipments/$shipmentId/tracking" -Token $dispToken
    Add-Result "E-Modules" "Shipment tracking timeline" ($opsTrack.shipment.trackingNumber -eq $trackingNumber) "Events: $($opsTrack.history.Count)"

    # Step 4: ShipmentRecipient updates status Assigned -> PickedUp -> InTransit -> Delivered & submits proof
    $badTransStatus = Get-HttpStatusCode { Invoke-Api -Method PATCH -Path "/api/recipient/shipments/$shipmentId/status" -Token $driverToken -Body @{ Status = "Delivered" } }
    Add-Result "F-Integrity" "Invalid status transition rejected" ($badTransStatus -eq 400) "HTTP $badTransStatus (Assigned -> Delivered blocked)"

    $s1 = Invoke-Api -Method PATCH -Path "/api/recipient/shipments/$shipmentId/status" -Token $driverToken -Body @{ Status = "PickedUp" }
    $s2 = Invoke-Api -Method PATCH -Path "/api/recipient/shipments/$shipmentId/status" -Token $driverToken -Body @{ Status = "InTransit" }
    $s3 = Invoke-Api -Method PATCH -Path "/api/recipient/shipments/$shipmentId/status" -Token $driverToken -Body @{ Status = "Delivered" }
    $proof = Invoke-Api -Method POST -Path "/api/recipient/shipments/$shipmentId/proof" -Token $driverToken -Body @{
        ProofType = "Signature"
        FileReference = "POD-$trackingNumber"
        Remarks = "Delivered intact at Chennai Port dock."
    }
    $proofsList = Invoke-Api -Path "/api/recipient/shipments/$shipmentId/proofs" -Token $driverToken
    Add-Result "H-Workflow" "Step 4 - Recipient delivery & proof persistence" ($s3.status -eq "Delivered" -and $proof.id -gt 0 -and $proofsList.Count -ge 1) "ProofId=$($proof.id)"

    # Step 5: Admin verifies analytics, finance, and audit logs
    $analytics = Invoke-Api -Path "/api/analytics/overview" -Token $adminToken
    Add-Result "E-Modules" "Analytics overview" ($analytics.shipments.delivered -ge 1) "Delivered=$($analytics.shipments.delivered)"

    $custs = Invoke-Api -Path "/api/finance/customers" -Token $adminToken
    $demoCust = $custs | Where-Object { $_.email -eq $custEmail } | Select-Object -First 1
    $inv = Invoke-Api -Method POST -Path "/api/finance/invoices" -Token $adminToken -Body @{
        CustomerId = $demoCust.id
        ShipmentId = $shipmentId
        DueDateUtc = (Get-Date).ToUniversalTime().AddDays(14).ToString("o")
        Subtotal = 1000
        TaxAmount = 180
        Notes = "Freight invoice for $trackingNumber"
    }
    Invoke-Api -Method POST -Path "/api/finance/invoices/$($inv.id)/issue" -Token $adminToken | Out-Null

    $overpayStatus = Get-HttpStatusCode {
        Invoke-Api -Method POST -Path "/api/finance/invoices/$($inv.id)/payments" -Token $adminToken -Body @{
            Amount = 5000; PaymentMethod = "Bank Transfer"; ReferenceNumber = "OVERPAY-TEST"
        }
    }
    Add-Result "F-Integrity" "Finance payment overrun rejected" ($overpayStatus -eq 400) "HTTP $overpayStatus"

    $pay = Invoke-Api -Method POST -Path "/api/finance/invoices/$($inv.id)/payments" -Token $adminToken -Body @{
        Amount = 1180; PaymentMethod = "Bank Transfer"; ReferenceNumber = "UTR-DEMO-01"
    }
    Add-Result "E-Modules" "Finance invoice & payment lifecycle" ($pay.outstandingAmount -eq 0) "InvoiceId=$($inv.id), Outstanding=0"

    $audits = Invoke-Api -Path "/api/admin/users/audit-logs?limit=20" -Token $adminToken
    $hasRouteAudit = $audits | Where-Object { $_.action -eq "ROUTE_PLAN_CREATED" -and $_.entityId -eq "$routeId" }
    Add-Result "F-Integrity" "Audit log persistence & non-zero IDs" ($audits.Count -ge 1 -and $null -ne $hasRouteAudit) "Audit count=$($audits.Count)"
}
finally {
    if ($StartedLocalApi -and $ApiProcess -and (-not $ApiProcess.HasExited)) {
        Stop-Process -Id $ApiProcess.Id -Force -ErrorAction SilentlyContinue
    }
}

$Total = $Results.Count
$Passed = ($Results | Where-Object { $_.Result -eq "PASS" }).Count
$Failed = ($Results | Where-Object { $_.Result -eq "FAIL" }).Count

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "SUMMARY: $Passed / $Total PASSED ($Failed FAILED)" -ForegroundColor $(if ($Failed -eq 0) { "Green" } else { "Red" })
Write-Host "========================================" -ForegroundColor Cyan

$Results | Export-Csv -Path "$Logs\test_results.csv" -NoTypeInformation
if ($Failed -gt 0) { exit 1 }
