# Qubriq – Database & EF Core Migrations

## Database Engine
- **Engine:** MySQL 8 (`qubriq_dev`)
- **ORM:** Entity Framework Core 10.0.12 (`MySql.EntityFrameworkCore`)
- **DbContext:** `backend/Qubriq.API/Data/QubriqDbContext.cs`

## Applied Migrations (12 Total)
1. `20261123172349_InitialDatabaseSchema` – Core Users, Customers, Shipments, Vehicles, Drivers, ShipmentAssignments.
2. `20261123182313_AddBookingDetails` – Extended cargo, dimensions, priority, pickup/delivery windows on `Shipments`.
3. `20261124054938_AddHybridRbacAndRecipientAccess` – Roles, Permissions, RolePermissions, UserRoles, DeliveryProofs, ShipmentRecipients, AuditLogs.
4. `20261124173536_AddLoadOptimizationPersistence` – ShipmentPackages, OptimizationRuns, PackagePlacements, LoadingPlanApprovals.
5. `20261126034251_AddAccountRegistrationPolicies` – AccountRegistrationPolicies + seeded default policy row.
6. `20261126034613_AddUserApprovalTracking` – Approval metadata on `Users`.
7. `20261127043643_AddEWayBillManagement` – EWayBills table and indexes.
8. `20261127051537_AddRoutePlanning` – RoutePlans table with Shipment/Assignment relations.
9. `20261127053429_AddNetworkDisruptions` – NetworkDisruptions table and indexes.
10. `20261127054628_AddQubriqConnect` – SupportConversations and SupportMessages.
11. `20261127055720_ConfigureQubriqConnect` – Foreign keys and indexes for Qubriq Connect.
12. `20261127061409_AddFinanceManagement` – Invoices, Payments, Expenses with decimal(18,2) precision.

## Verification Commands
```powershell
cd S:\Project_Qubriq\backend\Qubriq.API
dotnet ef migrations list
```
All 12 migrations are applied with zero pending migrations.
