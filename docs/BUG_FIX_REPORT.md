# Qubriq – Bug Fix Report

## 1. Predictive Intelligence Nullable Warning & Logic Bugs
- **Root Cause:** `PredictiveIntelligenceController.cs` did not `.Include(x => x.Assignments).ThenInclude(a => a.Driver)`, assigned `activeAssignment?.DriverId` (long) to `driverName`, failed to exclude `Rejected` from `overdue`, dereferenced nullable `x.Status` (triggering `CS8602`), and included `Completed` routes instead of only `Planned`/`Dispatched`.
- **Files:** `backend/Qubriq.API/Controllers/PredictiveIntelligenceController.cs`
- **Fix:** Added `.ThenInclude(a => a.Driver)`, returned `activeAssignment?.Driver?.FullName` as `driverName`, filtered `RoutePlans` to `Planned` or `Dispatched`, used `string.Equals(...)` null-safe checks, and excluded `Rejected` from `overdue`.
- **Verification & Result:** `dotnet build` reports `0 Warning(s), 0 Error(s)`; `GET /api/predictive-intelligence` passes in `Run-Qubriq-Tests.ps1`.

## 2. Route Planning Audit Log Recorded `EntityId = "0"`
- **Root Cause:** `RoutePlanningController.Create` added `AuditLog` with `EntityId = plan.Id.ToString()` before calling `SaveChangesAsync()`.
- **Files:** `backend/Qubriq.API/Controllers/RoutePlanningController.cs`
- **Fix:** Called `await _db.SaveChangesAsync();` after `_db.RoutePlans.Add(plan);` before creating the `AuditLog`.
- **Verification & Result:** Verified in `Run-Qubriq-Tests.ps1` (`Audit log persistence & non-zero IDs` passed).

## 3. Recipient Proof Audit Log Recorded `ProofId=0` & Assignment Completion
- **Root Cause:** `RecipientShipmentsController.SubmitProof` logged `ProofId={proof.Id}` before `SaveChangesAsync()`. Additionally, `UpdateStatus` did not complete `ShipmentAssignment` (`Status = "Completed"`, `ReleasedAtUtc`) on `Delivered`, leaving vehicles/drivers locked as `Assigned`.
- **Files:** `backend/Qubriq.API/Controllers/RecipientShipmentsController.cs`
- **Fix:** Saved `DeliveryProof` before logging `AuditLog`, used `canonicalStatus` in status-change audit logs, completed active `ShipmentAssignment` on `Delivered`, updated `Scoped(user)` so `DeliveryPersonnel` retain access to `Delivered` shipments for proof submission, and added `GET {id}/proofs`.
- **Verification & Result:** Verified end-to-end in `Run-Qubriq-Tests.ps1` (`Step 4 - Recipient delivery & proof persistence` passed).

## 4. Active Assignment Filtering Omitted `ReleasedAtUtc == null`
- **Root Cause:** `FleetController`, `DispatcherController`, `DeliveryOperationsController`, and `AnalyticsController` checked `Status == "Active"` without checking `ReleasedAtUtc == null`.
- **Files:** `FleetController.cs`, `DispatcherController.cs`, `DeliveryOperationsController.cs`, `AnalyticsController.cs`
- **Fix:** Added `ReleasedAtUtc == null` to all active assignment queries.
- **Verification & Result:** Verified via fleet assignment, release, and analytics tests.

## 5. CompliancePage Status Filter Tautology
- **Root Cause:** `CompliancePage.jsx` line 128 had `(statusFilter === statusFilter && status === statusFilter)`.
- **Files:** `frontend/src/pages/CompliancePage.jsx`
- **Fix:** Replaced with `(statusFilter !== "Expiring Soon" && status === statusFilter)`.
- **Verification & Result:** Verified in Vite build and UI logic.

## 6. Finance Controller Reflection Filtering, Concurrency, & `CreatedAtAction`
- **Root Cause:** `FinanceController.GetInvoices` used `GetType().GetProperty(...)` on anonymous objects; `RecordPayment` lacked a `Serializable` transaction for concurrent overpayment protection; `CreateExpense` used `CreatedAtAction(nameof(GetExpenses), ...)` without a single-expense GET endpoint.
- **Files:** `backend/Qubriq.API/Controllers/FinanceController.cs`
- **Fix:** Introduced strongly-typed `InvoiceItemDto` / `PaymentItemDto` records, wrapped `RecordPayment` in `IsolationLevel.Serializable`, and added `GET /api/finance/expenses/{id:long}` (`GetExpense`) for `CreatedAtAction`.
- **Verification & Result:** Verified overpayment rejection (`HTTP 400`) and full invoice/payment lifecycle in `Run-Qubriq-Tests.ps1`.

## 7. Network Disruption Permissions Missing from Migrations
- **Root Cause:** `NetworkDisruptionsController` requires `network.disruptions.read` and `network.disruptions.manage`, which were not seeded in EF migrations.
- **Files:** `backend/Qubriq.API/Services/RbacSeedService.cs`, `backend/Qubriq.API/Program.cs`
- **Fix:** Added idempotent `RbacSeedService.EnsurePermissionsAsync` on startup to ensure both permissions exist and are mapped to `Admin` and `OperationsDispatcher`.
- **Verification & Result:** `POST /api/network-disruptions` passed in `Run-Qubriq-Tests.ps1`.

## 8. Misleading Module Copy, UTF-8 Mojibake, & CORS Origin
- **Root Cause:** `AppRoutes.jsx` and `DashboardLayout.jsx` described tracking as "real time", predictive intelligence as "AI-powered", and Qubriq Connect as "WhatsApp Agent"; `BookingsPage.jsx`, `FleetPage.jsx`, and `LoadOptimizationPage.jsx` had double-encoded UTF-8 characters; `Program.cs` CORS only allowed `127.0.0.1:5173`.
- **Files:** `AppRoutes.jsx`, `DashboardLayout.jsx`, `BookingsPage.jsx`, `FleetPage.jsx`, `LoadOptimizationPage.jsx`, `Program.cs`
- **Fix:** Updated copy to accurately reflect recorded events, rule-based risk analysis, and internal support drafts; fixed all mojibake to clean UTF-8; added `http://localhost:5173` to CORS.

## 9. Recorded Video Defects (Defects 1–10)
- **Defect 1 (Cargo & Package Consistency):** `BookingsController.CreateBooking` now automatically creates an initial `PKG-001` `ShipmentPackage` record whenever full dimensions (`LengthCm`, `WidthCm`, `HeightCm`) and positive weight/count are supplied; `CargoManagementPage.jsx` displays a clear banner when booking cargo lacks dimensions (`verified via Run-Qubriq-Tests.ps1`: `Auto packages: 1`, `3D Optimization Placed=3/3`).
- **Defect 2 (Route & E-Way Bill Association):** `CompliancePage.jsx` now includes `Confirmed`, `Assigned`, `PickedUp`, and `InTransit` shipments; `RoutePlanningController` links and returns active E-Way Bills (`verified via Run-Qubriq-Tests.ps1`).
- **Defect 3 (Delivery Proof History):** `ShipmentOperationsController.GetShipment` now includes `deliveryProofs` and `ShipmentDetailsPage.jsx` renders Proof of Delivery History alongside `RecipientPortalPage.jsx` (`verified via Run-Qubriq-Tests.ps1`: `ProofId=5`).
- **Defect 4 & 9 (Finance Customer Search & Preview):** `FinancePage.jsx` now uses `SearchableSelect` (`CompanyName + Email`) and an inline **Invoice Preview** box.
- **Defect 5 & 6 (Icons, Units, & Topbar):** Installed `lucide-react`; replaced raw symbols in `DashboardLayout.jsx`, `FleetPage.jsx`, and `SupportConnectPage.jsx`; fixed topbar user/role/sign-out spacing and responsive mobile drawer; verified `0` mojibake across `frontend/src/`.
- **Defect 7 (Booking Drawer):** `BookingsPage.jsx` uses `.booking-form-overlay` / `.booking-form-panel` with sticky header, scrollable body, fixed footer, `Escape` key handler, and 6 structured sections for both Customer and internal roles.
- **Defect 8 (Qubriq Connect Empty State):** `SupportConnectPage.jsx` displays a Lucide `MessageSquare` icon, instructions, and `+ Start New Conversation` button when no thread is selected.
- **Defect 10 (Date & Route Scheduling Consistency):** `RoutePlanningController.Create`/`Update` reject `PlannedDepartureUtc` earlier than `shipment.PickupDateUtc.Date` (`HTTP 400`), warn if `EstimatedArrivalUtc > ExpectedDeliveryUtc`, and `RoutePlanningPage.jsx` auto-populates departure from `PickupDateUtc` and validates client-side (`verified via Run-Qubriq-Tests.ps1`: `Pre-pickup route departure rejected: HTTP 400`).
