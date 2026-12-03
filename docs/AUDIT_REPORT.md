# Qubriq – Repository Audit Report

**Audit Date:** 2026-12-03  
**Repository:** `S:\Project_Qubriq`  
**Branch:** `subhodhraj` (clean working tree)

---

## 1. Existing Architecture

- **Frontend:** React 19.3.1, Vite 8.3.8, JavaScript (ESM), React Router DOM 7.18.6, Three.js 0.187.0 (`frontend/src/`).
  - API proxy in `vite.config.js` forwards `/api/*` to `http://127.0.0.1:5066`.
  - Auth state managed in `AuthContext.jsx` using `sessionStorage` (`qubriq_access_token`, `qubriq_user`, `qubriq_expires_at`) and `apiClient.js`.
  - Role-based routing in `AppRoutes.jsx`, `ProtectedRoute.jsx`, and `roleHome.js`.
- **Backend:** ASP.NET Core Web API (.NET 10), C#, Entity Framework Core 10.0.12 (`backend/Qubriq.API/`).
  - JWT Bearer authentication (`JwtBearerDefaults.AuthenticationScheme`) with HMAC-SHA256 signing key from .NET User Secrets.
  - Hybrid RBAC: Role checks (`[Authorize(Roles = "...")]`) + database-backed permission checks (`PermissionAuthorizationHandler` and controller `Allowed` / `HasPermission` helpers).
  - OpenAPI enabled in Development (`/openapi/v1.json`).
- **Database:** MySQL 8 (`qubriq_dev`), 12 EF Core migrations applied (`InitialDatabaseSchema` through `AddFinanceManagement`).

---

## 2. Module Classification

| Module | Classification | Notes |
| --- | --- | --- |
| Authentication & Registration | Implemented, requires verification | Login, signup, JWT, registration policies, account approvals exist; needs end-to-end verification across all 4 roles. |
| Admin / Dispatcher Dashboard | Implemented, requires verification | `DispatcherController.GetDashboard` + `CommandCenterPage`; vehicle/driver availability queries ignore `ReleasedAtUtc == null`. |
| User & Role Management / Audit Logs | Partially implemented | `AdminUsersController` only creates `OperationsDispatcher`; missing user listing, search/filter, status toggle, role view, and audit log viewer UI/API. |
| Customer Management | Implemented, requires verification | `CustomersController` + `AdminCustomersController` + `CustomersPage`. |
| Booking & Shipment Management | Implemented, requires verification | `BookingsController` + `ShipmentOperationsController` + `BookingsPage` + `ShipmentsPage` + `ShipmentDetailsPage`. |
| Cargo Management | Implemented, requires verification | `ShipmentPackagesController` + `CargoManagementPage`; locks edits after optimization. |
| Fleet & Capacity Planning | Implemented, has bugs | `FleetController` + `FleetPage`; active assignment checks omit `ReleasedAtUtc == null`. |
| 3D Cargo Optimization | Implemented, requires verification | `LoadOptimizationController` + `LoadOptimizationService` + `LoadScene3D.jsx`. |
| Loading Plan Approval | Implemented, requires verification | `LoadingPlanApprovalsController` + `LoadingPlanApprovalPanel.jsx`. |
| Compliance & E-Way Bill | Implemented, has bugs | `EWayBillsController` + `CompliancePage`; `CompliancePage` has a tautological status filter expression. |
| Route Planning & Dispatch | Implemented, has bugs | `RoutePlanningController` + `RoutePlanningPage`; audit log records `plan.Id = 0` before `SaveChangesAsync()`. |
| Live Tracking | Implemented, misleading copy | `ShipmentOperationsController` + `RecipientShipmentsController` + `LiveTrackingPage`; `AppRoutes.jsx` still claims "real time". |
| Predictive Intelligence | Implemented, has bugs | `PredictiveIntelligenceController` + `PredictiveIntelligencePage`; `CS8602` warning, `DriverId` assigned to `driverName`, `Rejected` not excluded from overdue, completed routes included; `AppRoutes.jsx` claims "AI-powered". |
| Network Disruption Intelligence | Implemented, requires permission check | `NetworkDisruptionsController` + `NetworkDisruptionsPage`; uses `network.disruptions.read` / `network.disruptions.manage` permissions which are not in EF migrations. |
| Qubriq Connect | Implemented, requires verification | `SupportConversationsController` + `SupportConnectPage` + `supportService.js`; `AppRoutes.jsx` / `DashboardLayout.jsx` label it "WhatsApp Agent". |
| Analytics | Implemented, not directly routed | `AnalyticsController` + `AnalyticsPage`; currently only embedded as a tab inside Admin-only `AdminSettingsPage` (`/app/settings`), blocking `OperationsDispatcher` and lacking direct sidebar navigation. |
| Finance | Implemented, has bugs & not directly routed | `FinanceController` + `FinancePage`; uses reflection-based invoice filtering, lacks transaction/concurrency guard on `RecordPayment`, `CreatedAtAction` on `CreateExpense` points to list endpoint without `id` parameter, and is buried in `/app/settings`. |
| General Settings | Implemented, requires verification | `AdminRegistrationSettingsController` + `GeneralSettings.jsx`. |
| Customer & Recipient Portals | Partially polished | `CustomerPortalPage` lacks direct tracking/support links; `RecipientPortalPage` uses `window.prompt` for Proof of Delivery and lacks delivery history view. |
| Automated Test Suite | Outdated / Broken | `tests/Run-Qubriq-Tests.ps1` still expects Stage 1 root response and calls protected endpoints without JWT. |

---

## 3. Identified Bugs & Warnings

1. **Compiler Warning (`CS8602`):** `PredictiveIntelligenceController.cs:253` dereferences nullable `x.Status` without null guard.
2. **Predictive Intelligence Logic:**
   - `driverName = activeAssignment?.DriverId` returns numeric ID instead of `Driver.FullName` (and `Driver` is not `.Include`d).
   - `summary.overdue` excludes `Delivered` and `Cancelled` but fails to exclude `Rejected`.
   - `routePlans` query uses `x.Status != "Cancelled"` instead of filtering to active `Planned` / `Dispatched` routes.
3. **Route Planning Audit Bug:** `RoutePlanningController.cs:224-236` adds `AuditLog` with `EntityId = plan.Id.ToString()` before `SaveChangesAsync()`, recording `0`.
4. **Recipient Proof Audit Bug:** `RecipientShipmentsController.cs:278-288` adds `AuditLog` with `ProofId={proof.Id}` before `SaveChangesAsync()`, recording `0`.
5. **Fleet / Dispatcher / Analytics / Delivery Assignment Filtering:** `FleetController.cs`, `DispatcherController.cs`, `DeliveryOperationsController.cs`, and `AnalyticsController.cs` check `Status == "Active"` without `ReleasedAtUtc == null`.
6. **CompliancePage Status Filter Bug:** `CompliancePage.jsx:128` has `(statusFilter === statusFilter && status === statusFilter)` tautology.
7. **Finance Controller Issues:**
   - `GetInvoices` uses fragile `GetType().GetProperty(...)` reflection on anonymous objects.
   - `RecordPayment` lacks `Serializable` transaction to prevent concurrent overpayment.
   - `CreateExpense` uses `CreatedAtAction(nameof(GetExpenses), new { id = expense.Id }, ...)` while `GetExpenses` has no `id` route/query parameter.
8. **Misleading Descriptions:** `AppRoutes.jsx` and `DashboardLayout.jsx` describe Tracking as "real time", Predictive Intelligence as "AI-powered", and Qubriq Connect as "WhatsApp Agent".
9. **Encoding Mojibake:** `BookingsPage.jsx`, `FleetPage.jsx`, and `LoadOptimizationPage.jsx` contain corrupted UTF-8 characters (`â€”`, `â†`, `âœ`).
10. **CORS Origin:** `Program.cs` only allows `http://127.0.0.1:5173`; should also allow `http://localhost:5173`.

---

## 4. Security & RBAC Concerns

- Verify `network.disruptions.read` and `network.disruptions.manage` permissions exist in MySQL `Permissions` and `RolePermissions` for `Admin` and `OperationsDispatcher`.
- Ensure all 4 roles (`Admin`, `OperationsDispatcher`, `BookingCustomer`, `ShipmentRecipient`) have strictly enforced server-side role + ownership checks and cannot escalate roles.
- Ensure `AdminUsersController` supports safe user listing, status management, and audit log viewing for `Admin` only.

---

## 5. UI/UX Issues

- `AnalyticsPage` and `FinancePage` are hidden inside `/app/settings` tabs rather than having dedicated sidebar links and routes (`/app/analytics`, `/app/finance`).
- `DashboardLayout.jsx` has a disabled `Select organization` button and an unconnected `Global search` input, plus no mobile drawer toggle for ~390px viewports.
- `RecipientPortalPage.jsx` uses native `window.prompt()` for Proof of Delivery submission instead of an accessible form/modal.
- `CustomerPortalPage.jsx` lacks quick links to shipment tracking/status details.
- Backup `.bak` / `.backup_*` files clutter `Controllers/`, `pages/`, `layouts/`, `routes/`, `services/`, and `styles/` (left untouched per non-destructive rules unless cleanup is requested, or excluded from builds).

---

## 6. Implementation Plan

1. **Database & Permissions Check:** Verify MySQL `Roles`, `Permissions`, `RolePermissions`, and demo accounts; safely seed any missing permission codes (`network.disruptions.*`, etc.) idempotently.
2. **Backend Bug Fixes & Completions:** Fix `PredictiveIntelligenceController`, `RoutePlanningController`, `RecipientShipmentsController`, `FleetController`, `DispatcherController`, `DeliveryOperationsController`, `AnalyticsController`, `FinanceController`, `Program.cs` CORS, and add user/audit listing endpoints in `AdminUsersController`.
3. **Frontend Fixes & UI/UX Enhancements:** Fix `CompliancePage` filter, fix mojibake, update misleading descriptions, expose `/app/analytics` and `/app/finance` routes & sidebar links, add User Management / Audit view for Admin, wire global search & mobile responsive sidebar in `DashboardLayout.jsx`, replace `window.prompt` in `RecipientPortalPage.jsx`, and enhance `CustomerPortalPage.jsx` & responsive styles.
4. **End-to-End 4-Role Verification & Automated Tests:** Verify full lifecycle (`Admin` -> `BookingCustomer` -> `OperationsDispatcher` -> `ShipmentRecipient` -> `Admin`), update `tests/Run-Qubriq-Tests.ps1`, and run all tests.
5. **Documentation & Video Demo:** Create/update all required `.md` reports and record `S:\Project_Qubriq\demo\Qubriq_Full_Demo.mp4` (or `.webm`) via browser automation.
