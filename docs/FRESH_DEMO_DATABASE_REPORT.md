# Qubriq – Fresh Demo Database Report

## 1. Environment & Database Identification
- **Active ASP.NET Core Environment:** `Development` with `QUBRIQ_DB_MODE=Demo` (`http://127.0.0.1:5066/`)
- **Demo Database:** `qubriq_demo` on `localhost:3306` (verified via `/api/database/health` returning `"databaseName": "qubriq_demo"`)
- **Original Development Database:** `qubriq_dev` — **preserved intact** (never truncated or modified by demo reset)
- **User Secrets Configuration:** `ConnectionStrings:QubriqDatabase` (`qubriq_dev`) preserved untouched; `ConnectionStrings:QubriqDemoDatabase` (`qubriq_demo`) configured separately in `.NET User Secrets`.

## 2. Verified Backups
- **Original `qubriq_dev` Backup:** `S:\Qubriq_Support\Old_SQL_Scripts\_Backups\Database\qubriq_dev_backup_20261203_020631.sql` (`80,815` bytes)
- **Pre-Reset `qubriq_demo` Backup:** `S:\Qubriq_Support\Old_SQL_Scripts\qubriq_demo_pre_reset_20261203_103839.sql`

## 3. Migrations & RBAC Sync on `qubriq_demo`
- Applied all **12 EF Core migrations** (`__efmigrationshistory = 12`) via `dotnet ef database update`.
- Synced RBAC reference tables (`Roles = 4`, `Permissions = 41`, `RolePermissions = 75`) and default `AccountRegistrationPolicies = 1`.

## 4. Exact Seeded Record Counts (`qubriq_demo` via `Reset-Qubriq-Demo.ps1`)
| Table | Seeded Count |
| --- | ---: |
| `Users` / `UserRoles` | `4` / `4` |
| `Customers` | `5` |
| `Vehicles` | `6` |
| `Drivers` | `5` |
| `Shipments` | `10` |
| `ShipmentPackages` | `9` |
| `ShipmentAssignments` | `6` |
| `OptimizationRuns` / `PackagePlacements` | `5` / `24` |
| `LoadingPlanApprovals` | `4` |
| `EWayBills` | `3` |
| `RoutePlans` | `4` |
| `DeliveryProofs` | `1` |
| `NetworkDisruptions` | `3` |
| `SupportConversations` / `SupportMessages` | `3` / `2` |
| `Invoices` / `Payments` / `Expenses` | `5` / `2` / `3` |
| `AuditLogs` | `5` |

## 5. Four Demo Accounts Verified (`QUBRIQ_DEMO_PASSWORD`)
| Role | Email | Linked Record | Login Verified |
| --- | --- | --- | --- |
| `Admin` | `admin@gmail.com` | `Aarav Mehta (Admin)` | **PASS** |
| `OperationsDispatcher` | `operations@gmail.com` | `Priya Nair (Dispatcher)` | **PASS** |
| `BookingCustomer` | `customer@gmail.com` | `Apex Precision Logistics Pvt Ltd` | **PASS** |
| `ShipmentRecipient` | `recipient@gmail.com` | `Vikram Singh` (`DeliveryPersonnel`) | **PASS** |
