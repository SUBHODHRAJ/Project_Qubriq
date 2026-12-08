# Qubriq — AWS Deployment Audit (Phase 1)

**Date:** 2026-12-08  
**Project Directory:** `S:\Project_Qubriq`  
**Target AWS Region:** Asia Pacific (Mumbai) — `ap-south-1`  
**Git Branch:** `subhodhraj` (tracking `origin/subhodhraj`)

---

## 1. Git Status & Working Tree Observations

- Current branch: `subhodhraj` (`origin/subhodhraj`).
- Uncommitted modifications exist in the working tree:
  - Modified backend controllers: `AdminBootstrapController.cs`, `BookingsController.cs`, `DeliveryOperationsController.cs`, `FleetController.cs`, `LoadOptimizationController.cs`
  - Untracked backend service: `backend/Qubriq.API/Services/CargoAutoAssignmentService.cs`
  - Modified frontend files: `RouteSimulator.jsx`, `DashboardLayout.jsx`, `BookingsPage.jsx`, `CommandCenterPage.jsx`, `DeliveryOperationsPage.jsx`, `FleetPage.jsx`, `LoadOptimizationPage.jsx`, `AppRoutes.jsx`, `fleetService.js`, `route-simulator.css`
  - Untracked frontend files: `IntelliSimulationPage.jsx`, `intelli-simulation.css`, `src/constants/`, `src/utils/`
  - Untracked database backup: `backups/qubriq_demo_backup_20261208_084713.sql` (183,822 bytes; alongside `qubriq_demo_backup_20261203_122550.sql`).
- `.gitignore` excludes `node_modules/`, `dist/`, `bin/`, `obj/`, `.env`, `.env.*`, `appsettings.Development.json`, `secrets.json`, and `qubriq_dev_backup_*.sql`, **but does not explicitly ignore `backups/`**. Care must be taken never to stage or commit SQL backups or secrets.

---

## 2. Existing Architecture

### 2.1 Frontend (`frontend/`)
- **Framework & Build:** React `19.3.1`, React DOM `19.3.1`, React Router DOM `^7.18.6`, Vite `8.3.8` (`@vitejs/plugin-react` `6.3.0`), `lucide-react` `^1.86.0`.
- **3D Visualization:** `three` (`0.187.0`) used for 3D cargo/load optimization and simulation views.
- **Styling:** Custom CSS architecture (`src/index.css`, `src/styles/design-system.css`, and 20 module-specific stylesheets in `src/styles/`). *Note: Tailwind CSS is not installed in `frontend/package.json`.*
- **Fonts:** Loads `Inter` and `JetBrains Mono` from Google Fonts (`fonts.googleapis.com`) in `src/index.css`.
- **Routing:** Single `BrowserRouter` in `src/main.jsx` with client-side routes in `src/routes/AppRoutes.jsx` and `ProtectedRoute.jsx`.
- **Role-Based Navigation (`src/routes/roleHome.js` & `src/routes/AppRoutes.jsx`):**
  - `Admin` -> `/app/overview` (full access including `/app/customers`, `/app/finance`, `/app/users`, `/app/settings`)
  - `OperationsDispatcher` -> `/app/overview` (operations, bookings, shipments, deliveries, fleet, load optimization, cargo, compliance, routes, tracking, simulation, analytics, Qubriq Connect)
  - `BookingCustomer` -> `/customer`, `/customer/bookings`, `/customer/bookings/new`
  - `ShipmentRecipient` -> `/recipient`
- **API Communication (`src/services/apiClient.js` & `src/services/*.js`):**
  - JWT access token stored in `sessionStorage` (`qubriq_access_token`) and sent via `Authorization: Bearer <token>`.
  - **All frontend service modules use relative `/api/...` paths** (e.g., `/api/auth/login`, `/api/bookings`, `/api/fleet`).
  - `vite.config.js` proxies `/api` to `http://127.0.0.1:5066` in local dev. `apiClient.js` does **not** currently prepend `import.meta.env.VITE_API_URL`.

### 2.2 Backend (`backend/Qubriq.API/`)
- **Framework:** C# ASP.NET Core Web API targeting `.NET 10` (`net10.0`).
- **Key NuGet Packages:**
  - `Microsoft.AspNetCore.Authentication.JwtBearer` `10.0.15`
  - `Microsoft.AspNetCore.OpenApi` `10.0.15`
  - `Microsoft.EntityFrameworkCore.Design` & `Tools` `10.0.12`
  - `MySql.EntityFrameworkCore` `10.0.12` + `MySql.Data` `26.10.0`
  - `Google.Apis.Auth` `1.78.0` (referenced in `.csproj`; `ExternalLogin` model exists for Google provider, though no active Google OAuth flow was observed in `Program.cs`).
- **Startup & Hosting (`Program.cs` & `launchSettings.json`):**
  - Local dev listens on `http://localhost:5066` (`ASPNETCORE_ENVIRONMENT=Development`).
  - OpenAPI (`app.MapOpenApi()`) is mapped **only** in `Development` or `Demo` environments (automatically disabled in `Production`).
  - CORS policy `QubriqFrontend` currently allows only `http://127.0.0.1:5173` and `http://localhost:5173`.
  - Root health/status endpoint at `GET /` and DB connectivity check at `GET /api/database/health`.
- **Authentication & Authorization:**
  - Stateless JWT Bearer authentication (`HmacSha256`, Base64 signing key >= 32 bytes, `Issuer`, `Audience`, `ClockSkew = 30s`).
  - `options.RequireHttpsMetadata = !builder.Environment.IsDevelopment();`
  - Hybrid RBAC: Role-based (`Admin`, `OperationsDispatcher`, `BookingCustomer`, `ShipmentRecipient`) + fine-grained `PermissionAuthorizationHandler` (`BookingsRead`, `BookingsReadAll`, `BookingsCreate`, `AdminCustomerProvision`, plus controller-level permission checks).
  - Startup seeding in `Program.cs`:
    - `RbacSeedService.EnsurePermissionsAsync` always runs on startup.
    - `QUBRIQ_FRESH_INIT=true` seeds single admin + default fleet master.
    - `Demo` environment or `QUBRIQ_DB_MODE=Demo` runs `DemoDataSeedService.SeedAsync`.
- **API Controllers (25 controllers):**
  - Auth & Registration: `AuthController` (`api/auth`), `RegistrationController` (`api/auth`), `AdminBootstrapController` (`api/auth/bootstrap`)
  - Admin: `AdminUsersController` (`api/admin/users`), `AdminAccountApprovalsController` (`api/admin/users`), `AdminRegistrationSettingsController` (`api/admin/settings/registration`), `AdminCustomersController` (`api/admin/customers`), `AdminRecipientsController` (`api/admin/recipients`), `AdminShipmentAssignmentsController` (`api/admin/shipment-assignments`), `CustomersController` (`api/customers`), `FinanceController` (`api/finance`)
  - Operations & Core Logistics: `BookingsController` (`api/bookings`), `DispatcherController` (`api/dispatcher`), `ShipmentOperationsController` (`api/operations/shipments`), `DeliveryOperationsController` (`api/operations/deliveries`), `FleetController` (`api/fleet`), `ShipmentPackagesController` (`api/shipments/{shipmentId:long}/packages`), `LoadOptimizationController` (`api/load-optimization`), `LoadingPlanApprovalsController` (`api/load-optimization/approvals`), `EWayBillsController` (`api/compliance/eway-bills`), `RoutePlanningController` (`api/route-planning`), `NetworkDisruptionsController` (`api/network-disruptions`), `PredictiveIntelligenceController` (`api/predictive-intelligence`), `AnalyticsController` (`api/analytics`), `SupportConversationsController` (`api/support/conversations`)
  - Recipient Portal: `RecipientShipmentsController` (`api/recipient/shipments`)
  - Health: `HealthController` (`api/[controller]`)
- **File Upload Requirements:**
  - **None currently.** No `IFormFile`, multipart upload, or local `wwwroot` file storage is used. `DeliveryProof` stores `ProofType`, `FileReference` (string), and `Remarks` directly in MySQL. The backend is stateless.
- **External Dependencies:**
  - No outbound third-party API calls (WhatsApp channel in `SupportConversationsController` saves drafts locally rather than calling an external WhatsApp API).

### 2.3 Database (`QubriqDbContext` & Migrations)
- **Database Engine:** MySQL 8 via `MySql.EntityFrameworkCore` (`10.0.12`).
- **DbContext:** `QubriqDbContext` with 28 `DbSet<>` entities (`Users`, `AccountRegistrationPolicies`, `Roles`, `UserRoles`, `Permissions`, `RolePermissions`, `ExternalLogins`, `Customers`, `Shipments`, `Vehicles`, `Drivers`, `ShipmentAssignments`, `ShipmentRecipients`, `DeliveryProofs`, `AuditLogs`, `ShipmentPackages`, `OptimizationRuns`, `PackagePlacements`, `LoadingPlanApprovals`, `EWayBills`, `RoutePlans`, `NetworkDisruptions`, `SupportConversations`, `SupportMessages`, `Invoices`, `Payments`, `Expenses`).
- **Existing EF Core Migrations (13 migrations):**
  1. `20261123172349_InitialDatabaseSchema`
  2. `20261123182313_AddBookingDetails`
  3. `20261124054938_AddHybridRbacAndRecipientAccess`
  4. `20261124173536_AddLoadOptimizationPersistence`
  5. `20261126034251_AddAccountRegistrationPolicies`
  6. `20261126034613_AddUserApprovalTracking`
  7. `20261127043643_AddEWayBillManagement`
  8. `20261127051537_AddRoutePlanning`
  9. `20261127053429_AddNetworkDisruptions`
  10. `20261127054628_AddQubriqConnect`
  11. `20261127055720_ConfigureQubriqConnect`
  12. `20261127061409_AddFinanceManagement`
  13. `20261203074229_AddVehicleAndDriverMasterFields`

---

## 3. Local Build & Test Verification

- **Frontend Build (`npm run build` in `frontend/`):**
  - Node `v22.17.1`, npm `11.21.2`.
  - **Passed** in `1.69s` (2,289 modules transformed).
  - Outputs: `dist/index.html` (`0.86 kB`), `dist/assets/index-*.css` (`119.21 kB`), `dist/assets/index-*.js` (`1,125.86 kB`, gzip `290.52 kB`). Vite emits a chunk-size warning (>500 kB) due to bundled `three`.
- **Backend Build (`dotnet build -c Release --no-restore`):**
  - .NET SDK `10.0.401`.
  - **Passed** with `0 Warning(s)` and `0 Error(s)` (`Qubriq.API.dll`).
  - *(Note: `Debug` build is currently locked because `Qubriq.API` is actively running locally on port `5066`.)*
- **Local Runtime Health:**
  - `GET http://127.0.0.1:5066/` -> `{"application":"Qubriq API","status":"Running","version":"0.1.0","stage":2}`
  - `GET http://127.0.0.1:5066/api/database/health` -> `{"database":"MySQL","status":"Connected","databaseName":"qubriq_demo"}`
- **Test Scripts:**
  - `tests/Run-Qubriq-Tests.ps1` **does not currently exist** in `S:\Project_Qubriq`. It will need to be created/initialized in Phase 7 (or earlier if desired) for automated end-to-end verification.

---

## 4. Required Environment Variables (Production)

`appsettings.json` contains only `Logging` and `AllowedHosts` (no secrets). In production, the backend requires:

| Variable | Purpose | Source in AWS |
|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | `Production` (or `Demo` if demo seeding is intended) | EC2 systemd / env config |
| `ASPNETCORE_URLS` | `http://127.0.0.1:5066` (behind reverse proxy) | EC2 systemd / env config |
| `ConnectionStrings__QubriqDatabase` | MySQL 8 connection string to RDS | SSM Parameter Store (SecureString) / Secrets Manager |
| `Jwt__SigningKey` | Base64-encoded key (>= 32 bytes) | SSM Parameter Store (SecureString) / Secrets Manager |
| `Jwt__Issuer` | JWT issuer identifier | Env / SSM Parameter Store |
| `Jwt__Audience` | JWT audience identifier | Env / SSM Parameter Store |
| `Cors__AllowedOrigins__0` | Production frontend origin (needs config support in `Program.cs`) | Env / SSM Parameter Store |
| `QUBRIQ_FRESH_INIT` / `QUBRIQ_DEMO_PASSWORD` | Optional controlled initial seeding | Runtime env (only during initial bootstrap) |

Frontend (if using CloudFront `/api/*` routing, no API URL env var is strictly required; if cross-origin, `VITE_API_URL` support should be added to `apiClient.js`).

---

## 5. Database Migration Requirements

- Target RDS MySQL 8.0 instance must have a dedicated database (e.g., `qubriq_demo` or `qubriq_prod`) created.
- Schema can be applied safely via `dotnet ef database update` (or generated idempotent SQL script via `dotnet ef migrations script --idempotent`) using the 13 existing migrations.
- Existing local demo data can be imported from `backups/qubriq_demo_backup_20261208_084713.sql` (after verifying no local-only definer/privileges issues) or seeded cleanly via `QUBRIQ_FRESH_INIT` / `DemoDataSeedService`.
- **Never** drop or overwrite the local database; always take an RDS snapshot/mysqldump before any schema change.

---

## 6. Identified Deployment Risks

1. **Relative `/api/...` Calls in Frontend:** `apiClient.js` fetches `/api/...` directly without a base URL. Unless CloudFront routes `/api/*` to the backend origin, deploying frontend on S3/CloudFront and backend on a separate EC2 domain will fail with 404s.
2. **Hardcoded CORS Origins:** `Program.cs` only allows `http://127.0.0.1:5173` and `http://localhost:5173`. Production CORS must be configurable via `IConfiguration`/environment variables.
3. **Missing Forwarded Headers Middleware:** Behind CloudFront + Nginx/ALB, ASP.NET Core needs `app.UseForwardedHeaders(...)` so `Request.Scheme`, `RemoteIpAddress`, and HTTPS metadata handling work accurately.
4. **SPA Client-Side Routing on S3/CloudFront:** Direct navigation or refresh on `/app/overview`, `/login`, `/customer`, etc. on S3 returns HTTP 403/404 unless CloudFront custom error responses map 403 and 404 to `/index.html` with HTTP 200 (scoped carefully so `/api/*` errors are not masked, or handled via separate CloudFront behaviors/origins).
5. **Uncommitted Local Changes & Unignored `backups/`:** Working tree has uncommitted feature work (`IntelliSimulationPage`, `CargoAutoAssignmentService`, etc.). We must preserve all existing functionality and avoid committing backups or secrets.
6. **Missing `tests/Run-Qubriq-Tests.ps1`:** Needs to be created/populated for Phase 7 automated testing.

---

## 7. Recommended Lowest-Cost AWS Architecture (`ap-south-1`)

| Layer | Recommended Service | Configuration | Free Plan Eligibility & Est. Cost |
|---|---|---|---|
| **Frontend Hosting** | **Amazon S3** (private bucket) + **Amazon CloudFront** (OAC) | Static Vite `dist/` in S3; CloudFront serves `/*` from S3 and `/api/*` from backend origin over HTTPS | **Free Tier eligible** (S3: 5 GB; CloudFront: 1 TB/mo data transfer out, 10M HTTP/HTTPS requests/mo) — **~\$0/mo** for demo |
| **Backend Compute** | **Amazon EC2** (`t3.micro` or `t4g.micro`, Amazon Linux 2023) | .NET 10 ASP.NET Core Runtime + Nginx reverse proxy (port 80/443 -> `127.0.0.1:5066`), systemd service | **Free Tier eligible** (750 hrs/mo for 12 months on eligible micro instance) — **~\$0/mo** (or ~\$8–10/mo post-Free Tier) |
| **Database** | **Amazon RDS for MySQL 8.0** (`db.t3.micro` / `db.t4g.micro`, Single-AZ) | 20 GB gp2/gp3, private subnet / SG allowing TCP 3306 **only** from EC2 SG | **Free Tier eligible** (750 hrs/mo + 20 GB storage + 20 GB backup for 12 months) — **~\$0/mo** (or ~\$13–15/mo post-Free Tier) |
| **Secrets & Config** | **AWS Systems Manager Parameter Store** (Standard) | Encrypted `SecureString` parameters for DB connection string & JWT signing key, read via EC2 IAM role | **Free** for Standard parameters (**\$0/mo**) |
| **Security** | **IAM Role (least privilege) + Security Groups + CloudFront TLS** | No root creds; no public 3306; HTTPS via CloudFront default `*.cloudfront.net` cert | **\$0/mo** |
| **Monitoring** | **Amazon CloudWatch** | Basic EC2/RDS metrics + 1–2 alarms + log group (<= 5 GB ingestion) | **Free Tier eligible** (**\$0/mo** within Free Tier limits) |

**Total Estimated Monthly Cost (Demo within AWS Free Tier):** **~\$0.00 / month** (excluding any optional custom domain/Route 53 hosted zone or Secrets Manager if chosen over SSM Parameter Store).

---

## 8. Next Step

**Phase 1 is complete.** Awaiting your approval to proceed to **Phase 2 — AWS Architecture** (`docs/AWS_DEPLOYMENT_ARCHITECTURE.md`).
