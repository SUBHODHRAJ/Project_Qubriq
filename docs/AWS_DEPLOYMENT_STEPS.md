# Qubriq — AWS Deployment Steps & Preparation (Phase 3)

**Date:** 2026-12-08  
**Target Region:** `ap-south-1`

---

## 1. Phase 3 — Deployment Preparation Summary

### 1.1 Frontend Preparation (`frontend/`)
- Updated [apiClient.js](file:///S:/Project_Qubriq/frontend/src/services/apiClient.js) with `API_BASE_URL` (`import.meta.env.VITE_API_URL`) and `resolveApiUrl(url)`:
  - Defaults to `""` so relative `/api/...` calls work identically in local Vite dev proxy and behind CloudFront same-origin `/api/*` routing.
  - Safely avoids double `/api` if `VITE_API_URL` is ever set with a `/api` suffix.
- Added [`.env.example`](file:///S:/Project_Qubriq/frontend/.env.example) and [`.env.production`](file:///S:/Project_Qubriq/frontend/.env.production) (`VITE_API_URL=` empty for CloudFront same-origin routing).
- Verified production build (`npm run build` in `frontend/`):
  - **Passed** (`1.40s`, 2,290 modules).
  - Generated `dist/index.html`, `dist/assets/index-*.css`, `dist/assets/index-*.js`, and `dist/images/`.
- Verified client-side routing: single `BrowserRouter` in `src/main.jsx` with role-gated routes in `src/routes/AppRoutes.jsx`.

### 1.2 Backend Preparation (`backend/Qubriq.API/`)
- Updated [Program.cs](file:///S:/Project_Qubriq/backend/Qubriq.API/Program.cs):
  - Added `Microsoft.AspNetCore.HttpOverrides` and configured `ForwardedHeadersOptions` (`XForwardedFor | XForwardedProto`), calling `app.UseForwardedHeaders()` before `UseCors` and `UseAuthentication` so CloudFront/Nginx HTTPS headers are honored.
  - Made CORS origins configurable via `Cors:AllowedOrigins` (`IConfiguration`), falling back to `http://127.0.0.1:5173` and `http://localhost:5173` when unset.
- Verified OpenAPI/Swagger exposure: `app.MapOpenApi()` is mapped **only** in `Development` or `Demo` environments (disabled in `Production`).
- Verified `.NET 10` Release build (`dotnet build -c Release --no-restore`): **0 Warning(s), 0 Error(s)**.

### 1.3 Safe Database Migration Plan
- **Canonical Schema:** 13 existing EF Core migrations in `backend/Qubriq.API/Migrations/` (`20261123172349_InitialDatabaseSchema` through `20261203074229_AddVehicleAndDriverMasterFields`), verified with `dotnet-ef` `10.0.12`.
- **Pre-Migration Safety Rules:**
  1. Never drop, reset, or overwrite the local `qubriq_demo` database or the target RDS database.
  2. Before applying any migration or data import on RDS, take an RDS manual snapshot (or `mysqldump` backup).
  3. Generate an idempotent SQL script (`dotnet ef migrations script --idempotent`) or run `dotnet ef database update` against the new empty RDS schema (`qubriq_demo` / `qubriq_prod`).
  4. If seeding demo data from `backups/qubriq_demo_backup_20261208_084713.sql`, inspect for any `DEFINER` clauses before importing into RDS MySQL 8.0.

---

## 2. Prerequisites Before Phase 4 (AWS Infrastructure)

- `aws` CLI was **not found** in the local Windows PATH during Phase 3 check.
- Before Phase 4 resource creation can execute from this workstation:
  1. Install **AWS CLI v2** (`winget install Amazon.AWSCLI` or MSI installer).
  2. Configure a **restricted IAM deployment profile** (never root), e.g., `aws configure sso --profile qubriq-deploy` or a least-privilege IAM user profile.
  3. Confirm the AWS profile name and approve each Phase 4 resource before creation.

---

## 3. Next Step

**Phase 3 is complete.** Awaiting your approval to proceed to **Phase 4 — AWS Infrastructure** (starting with proposing the exact `ap-south-1` resources, configurations, Free Plan eligibility, and estimated costs for your approval before creating anything).
