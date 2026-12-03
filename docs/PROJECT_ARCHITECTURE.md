# Qubriq – Project Architecture

## Overview
Qubriq is a full-stack Unified Logistics Operating System using a decoupled SPA frontend, a RESTful ASP.NET Core Web API backend, and a MySQL 8 relational database.

## Frontend (`frontend/`)
- **Framework:** React 19.3.1 + Vite 8.3.8 (JavaScript ESM) + React Router DOM 7.18.6.
- **3D Visualization:** Three.js 0.187.0 (`components/loadOptimization/LoadScene3D.jsx`).
- **Dev Proxy:** `vite.config.js` proxies `/api/*` to `http://127.0.0.1:5066`.
- **Auth & API:** `AuthContext.jsx` stores JWT & user metadata in `sessionStorage`; `apiClient.js` attaches `Authorization: Bearer <token>`.
- **Routing & Layouts:** `AppRoutes.jsx` + `ProtectedRoute.jsx` enforce role guards for `Admin`, `OperationsDispatcher`, `BookingCustomer`, and `ShipmentRecipient` (`DashboardLayout.jsx` for internal roles, dedicated portals for Customer/Recipient).

## Backend (`backend/Qubriq.API/`)
- **Runtime:** ASP.NET Core Web API (.NET 10, C#).
- **ORM:** Entity Framework Core 10.0.12 with `MySql.EntityFrameworkCore`.
- **Authentication:** JWT Bearer (`JwtBearerDefaults.AuthenticationScheme`, HMAC-SHA256). Signing keys and connection strings are loaded from `.NET User Secrets` / configuration.
- **Authorization:** Hybrid RBAC combining `[Authorize(Roles = "...")]` with database-backed `RolePermissions` (`PermissionAuthorizationHandler`, `PermissionRequirement`, and controller-level permission/ownership checks).
- **Services:** `AuthService`, `RegistrationPolicyService`, `LoadOptimizationService` (3D extreme-point heuristic), and `RbacSeedService` (idempotent permission seeding).

## Database (`qubriq_dev` on MySQL 8)
- Relational schema managed via EF Core migrations (`Migrations/`).
- Covers Users, Roles, Permissions, Customers, Shipments, ShipmentPackages, Vehicles, Drivers, ShipmentAssignments, OptimizationRuns, PackagePlacements, LoadingPlanApprovals, EWayBills, RoutePlans, NetworkDisruptions, SupportConversations, SupportMessages, DeliveryProofs, ShipmentRecipients, Invoices, Payments, Expenses, AccountRegistrationPolicies, and AuditLogs.
