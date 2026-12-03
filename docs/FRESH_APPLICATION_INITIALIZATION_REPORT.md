# Qubriq – Fresh Application Initialization Report

## 1. Backup & Database Verification
- **Active Database:** `qubriq_demo` (verified via `/api/database/health`)
- **Preserved Development Database:** `qubriq_dev` (untouched)
- **Pre-Reset Backup:** `S:\Project_Qubriq\backups\qubriq_demo_backup_20261203_122550.sql` (`175,484` bytes)

## 2. Database Reset Summary
Cleared all `23` transactional and user tables in `qubriq_demo` (`supportmessages`, `supportconversations`, `payments`, `invoices`, `expenses`, `deliveryproofs`, `routeplans`, `ewaybills`, `loadingplanapprovals`, `packageplacements`, `optimizationruns`, `shipmentassignments`, `shipmentpackages`, `shipmentrecipients`, `networkdisruptions`, `shipments`, `drivers`, `vehicles`, `customers`, `auditlogs`, `externallogins`, `userroles`, `users`).
- Verified `0` rows across all business tables (`Customers=0`, `Shipments=0`, `Vehicles=0`, `Drivers=0`, `Invoices=0`, `AuditLogs=0`).
- Preserved schema & system tables: `__efmigrationshistory` (`12`), `roles` (`4`: `Admin`, `OperationsDispatcher`, `BookingCustomer`, `ShipmentRecipient`), `permissions` (`41`), `rolepermissions` (`75`), and `accountregistrationpolicies` (`1`).

## 3. Initial Administrator & Startup
- **Initial Admin Email:** `admin@qubriq.local` (`Admin` role only, hashed with ASP.NET Core `PasswordHasher<User>` via `RbacSeedService.EnsureSingleAdminAsync` when `QUBRIQ_FRESH_INIT=true`).
- **Password Configuration:** Configured via `.NET User Secrets` (`AdminBootstrap:Password`) or `$env:QUBRIQ_DEMO_PASSWORD` (not stored in source code or logs).
- **Backend (`http://127.0.0.1:5066/`):** Running (`Health=Healthy`, `Database=qubriq_demo`).
- **Frontend (`http://127.0.0.1:5173/`):** Running (`HTTP 200`).

## 4. Verification Results
- **Authentication & Security:** `admin@qubriq.local` login succeeded (`Admin` role); invalid password rejected (`HTTP 401`); unauthenticated dashboard request rejected (`HTTP 401`).
- **Note on Cumulative Suite:** `tests/Run-Qubriq-Tests.ps1` was not re-executed after the final wipe so `qubriq_demo` remains completely clean with zero test-generated business records.

## 5. Default Vehicle & Driver Master Data (`qubriq_demo`)
Seeded idempotently via `RbacSeedService.EnsureDefaultFleetMasterAsync` during `QUBRIQ_FRESH_INIT=true` startup (zero fake shipment assignments):
- **Vehicles (`6`, all `Available`):**
  - `TN-01-DM-1001` (`Mini Truck`, `1200 kg`, `260×160×150 cm`)
  - `TN-01-DM-1002` (`Light Commercial Vehicle`, `2500 kg`, `320×180×175 cm`)
  - `TN-01-DM-1003` (`Medium Truck`, `5000 kg`, `420×210×200 cm`)
  - `TN-01-DM-1004` (`Heavy Truck`, `12000 kg`, `620×240×230 cm`)
  - `TN-01-DM-1005` (`Pickup Truck`, `1000 kg`, `220×150×120 cm`)
  - `TN-01-DM-1006` (`Container Truck`, `9000 kg`, `580×230×220 cm`)
- **Drivers (`3`, all `Available`):**
  - `Ramu` (`+91-9000000101`, `TN01-DEMO-2026-001`)
  - `Somu` (`+91-9000000102`, `TN01-DEMO-2026-002`)
  - `Thamu` (`+91-9000000103`, `TN01-DEMO-2026-003`)
