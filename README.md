# QUBRIQ - Unified Logistics Operating System

## Technology Stack

- **Frontend:** React 19.3.1, JavaScript, Vite 8.3.8, React Router DOM 7.18.6, Three.js 0.187.0
- **Backend:** ASP.NET Core Web API (.NET 10), C#, Entity Framework Core 10.0.12
- **Database:** MySQL 8 (`qubriq_dev` / `qubriq_demo`)
- **Authentication & Authorization:** JWT Bearer (HMAC-SHA256) + Hybrid Role & Permission RBAC (`Admin`, `OperationsDispatcher`, `BookingCustomer`, `ShipmentRecipient`)

## Development URLs

- **Frontend:** `http://127.0.0.1:5173` (or `http://localhost:5173`)
- **Backend:** `http://127.0.0.1:5066`
- **Health:** `http://127.0.0.1:5066/api/health`
- **DB Health:** `http://127.0.0.1:5066/api/database/health`
- **OpenAPI:** `http://127.0.0.1:5066/openapi/v1.json`

## Start Backend & Frontend

```powershell
# Backend
cd S:\Project_Qubriq\backend\Qubriq.API
dotnet run --urls http://127.0.0.1:5066

# Frontend
cd S:\Project_Qubriq\frontend
npm run dev
```

## Run Automated Tests & Demo Reset

```powershell
$env:QUBRIQ_DEMO_PASSWORD = "<your-12+-char-demo-password>"
powershell -ExecutionPolicy Bypass -File tests/Run-Qubriq-Tests.ps1
powershell -ExecutionPolicy Bypass -File scripts/Reset-Qubriq-Demo.ps1 -ConfirmReset
```

## Documentation (`docs/`)

- `docs/AUDIT_REPORT.md` & `docs/UI_AUDIT_REPORT.md` – Repository & UI/UX audits
- `docs/PROJECT_ARCHITECTURE.md` – System architecture
- `docs/API_ENDPOINTS.md` – REST API reference
- `docs/DATABASE_MIGRATIONS.md` & `docs/DATABASE_RESET_REPORT.md` – EF Core migrations & backup/reset report
- `docs/ROLE_PERMISSION_MATRIX.md` – 4-role access matrix
- `docs/DEMO_GUIDE.md`, `docs/DEMO_ACCOUNTS.md`, `docs/DEMO_DATA_CATALOG.md` – Demo accounts, seeded data, and walkthrough
- `docs/BUG_FIX_REPORT.md` – Identified bugs and fixes
- `docs/UI_UX_ENHANCEMENT_REPORT.md` & `docs/BUTTON_FUNCTIONALITY_REPORT.md` – UI/UX redesign & button verification
- `docs/TEST_REPORT.md`, `docs/DEMO_TEST_REPORT.md`, `docs/RESPONSIVE_TEST_REPORT.md` – Automated & responsive verification
- `docs/KNOWN_LIMITATIONS.md` – Scope & limitations
- `docs/DEPLOYMENT_GUIDE.md` – Build & deployment steps
- `docs/VIDEO_DEMO_REPORT.md` – Video recording status & instructions
