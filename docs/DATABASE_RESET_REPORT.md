# Qubriq – Database Backup & Demo Reset Report

## 1. Original Development Database & Verified Backup
- **Original Database:** `qubriq_dev` on `localhost:3306` (MySQL 8)
- **Backup File:** `S:\Project_Qubriq\_Backups\Database\qubriq_dev_backup_20261203_020631.sql`
- **Backup Size:** `80,815` bytes (`mysqldump` exit code `0`, verified non-empty)
- **Original Data Status:** `qubriq_dev` was **preserved intact** and was **not** truncated or dropped.

### `qubriq_dev` Table Inventory (at backup time)
`__efmigrationshistory` (12), `accountregistrationpolicies` (1), `auditlogs` (53), `customers` (10), `deliveryproofs` (1), `drivers` (5), `ewaybills` (3), `expenses` (0), `externallogins` (0), `invoices` (1), `loadingplanapprovals` (6), `networkdisruptions` (2), `optimizationruns` (6), `packageplacements` (93), `payments` (1), `permissions` (41), `rolepermissions` (75), `roles` (4), `routeplans` (3), `shipmentassignments` (6), `shipmentpackages` (7), `shipmentrecipients` (0), `shipments` (9), `supportconversations` (2), `supportmessages` (2), `userroles` (22), `users` (22), `vehicles` (6).

## 2. Dedicated Demo Database (`qubriq_demo`) Status
- **Preferred Demo Database:** `qubriq_demo`
- **Reset Script Created:** `scripts/Reset-Qubriq-Demo.ps1` (explicitly targets `qubriq_demo`, refuses to run on `qubriq_dev` or unknown DB, requires `-ConfirmReset` or `RESET_QUBRIQ_DEMO` confirmation, truncates only application tables in FK-safe order while preserving `__EFMigrationsHistory`, `Roles`, `Permissions`, `RolePermissions`, and `AccountRegistrationPolicies`, and triggers `DemoDataSeedService.SeedAsync`).
- **Environment Blocker Observed:** When attempting to create `qubriq_demo` using the configured `qubriq_app` MySQL user, MySQL returned:
  `ERROR 1044 (42000): Access denied for user 'qubriq_app'@'localhost' to database 'qubriq_demo'`
- **Safe Action Taken:** Per project policy ("If the project configuration cannot safely support a separate demo database, stop and request confirmation before clearing `qubriq_dev`"), `qubriq_dev` was **not** cleared. To enable `qubriq_demo`, run the following once as a MySQL privileged user (e.g., `root`), then run `scripts/Reset-Qubriq-Demo.ps1`:
  ```sql
  CREATE DATABASE IF NOT EXISTS qubriq_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  GRANT ALL PRIVILEGES ON qubriq_demo.* TO 'qubriq_app'@'localhost';
  FLUSH PRIVILEGES;
  ```
  Then apply migrations and seed:
  ```powershell
  # Set QUBRIQ_DEMO_PASSWORD and ConnectionStrings__QubriqDatabase for qubriq_demo, then:
  dotnet ef database update --project S:\Project_Qubriq\backend\Qubriq.API
  powershell -ExecutionPolicy Bypass -File S:\Project_Qubriq\scripts\Reset-Qubriq-Demo.ps1 -ConfirmReset
  ```
