# Qubriq – Button & Interaction Functionality Report

Every visible button, form submission, filter, tab, modal, confirmation dialog, and navigation action across the 4 role dashboards was audited and verified against its backend endpoint or client route.

## 1. Global & Navigation Actions

| Control | Page / Layout | Expected Action | Backend / Route | Validation & Feedback |
| --- | --- | --- | --- | --- |
| Sidebar links | `DashboardLayout.jsx` | Navigate to role-permitted module routes (`/app/*`) | React Router + `ProtectedRoute` | Active link highlighted; Admin-only links hidden for Dispatcher |
| Global search | `DashboardLayout.jsx` | Navigate to `/app/shipments?search=...` | `GET /api/dispatcher/shipments` | Filters shipments table by search query |
| Sign out | `DashboardLayout`, `CustomerPortalPage`, `RecipientPortalPage` | Clear JWT & user from `sessionStorage`, redirect `/login` | Client session clear | Redirects to `/login` |
| Toast dismiss (`×`) | `ToastContext.jsx` | Dismiss toast notification | Client state | Auto-dismisses after 4.2s or on click |

## 2. Role Dashboards & Module Actions

| Page | Key Buttons & Actions | API Endpoint(s) | Confirmation / Error Handling |
| --- | --- | --- | --- |
| `LoginPage` / `SignupPage` | Sign in, Create account, Back to home | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/registration-policy` | Disables submit while busy; shows inline `role="alert"` error on 401/400 |
| `CommandCenterPage` | Refresh, Review Bookings, Finance/3D Load Optimization, module links | `GET /api/dispatcher/dashboard`, `/api/analytics/overview`, `/api/predictive-intelligence`, `/api/compliance/eway-bills/summary`, `/api/load-optimization/approvals/pending`, `/api/route-planning` | Loading skeleton, `ErrorState` with Retry |
| `UsersPage` | Provision Dispatcher, Activate/Deactivate user, Users/Audit tabs, Role/Status/Search filters | `GET /api/admin/users`, `POST /api/admin/users/operations-dispatcher`, `PATCH /api/admin/users/{id}/status`, `GET /api/admin/users/audit-logs` | Self-deactivation blocked; inline form validation |
| `CustomersPage` | Add/Edit Customer, Activate/Deactivate, Search/Status filters | `GET/POST/PUT /api/customers`, `PATCH /api/customers/{id}/status` | **`ConfirmDialog`** replaces `window.confirm`; toast + inline alerts |
| `BookingsPage` | 6-section Create Booking form, Confirm/Reject booking, Search/Status filters | `GET/POST /api/bookings`, `PATCH /api/dispatcher/bookings/{id}/status` | **`ConfirmDialog`** replaces `window.confirm`; review summary & toast |
| `CargoManagementPage` | Select shipment, Add/Edit/Delete package | `GET/POST/PUT/DELETE /api/shipments/{id}/packages` | **`ConfirmDialog`** replaces `window.confirm`; locks edits after optimization |
| `FleetPage` | Add/Edit Vehicle, Change Vehicle/Driver Status, Assign, Release Assignment | `GET/POST/PUT/PATCH /api/fleet/*`, `POST /api/fleet/assignments/{id}/release` | **`ConfirmDialog`** replaces `window.confirm`; capacity/dimension conflict checks |
| `LoadOptimizationPage` | Select assigned shipment, Run 3D Optimization, Approve/Reject Loading Plan | `POST /api/load-optimization/shipments/{s}/vehicles/{v}/optimize`, `POST /api/load-optimization/approvals/{runId}` | Three.js 3D scene + LoadingPlanApprovalPanel |
| `CompliancePage` | Create/Edit/Cancel E-Way Bill, Search/Status filter (`Expiring Soon` fixed) | `GET/POST/PUT/DELETE /api/compliance/eway-bills` | **`ConfirmDialog`** replaces `window.confirm` |
| `RoutePlanningPage` | Create/Edit Route Plan, Dispatch/Complete/Cancel | `GET/POST/PUT /api/route-planning`, `POST /api/route-planning/{id}/status` | **`ConfirmDialog`** replaces `window.confirm` |
| `NetworkDisruptionsPage` | Report/Edit Disruption, Mark Resolved, Severity/Status/Search filters | `GET/POST/PUT /api/network-disruptions` | **`ConfirmDialog`** replaces `window.confirm` |
| `SupportConnectPage` | Create Conversation, Assign Staff, Save Draft Reply, Update Status | `GET/POST /api/support/conversations`, `PUT .../assign`, `POST .../messages`, `PUT .../status` | Draft-only notice; resolved conversations locked |
| `FinancePage` | Create/Edit/Issue/Cancel Invoice, Record/Void Payment, Create/Edit Expense | `GET/POST/PUT /api/finance/*` | **`ConfirmDialog`** replaces `window.confirm` for Cancel Invoice & Void Payment |
| `GeneralSettings` | Save Registration Policy, Approve Pending Account | `GET/PUT /api/admin/settings/registration`, `POST /api/admin/approvals/{id}/approve` | Busy state + status/error feedback |
| `CustomerPortalPage` | Track modal, Search/Status filter, All Bookings, Create New Booking | `GET /api/bookings` | Loading skeleton, `EmptyState`, `ErrorState` |
| `RecipientPortalPage` | Open shipment, Mark Picked Up / In Transit / Delivered, Inline POD Form, Confirm Receipt | `GET /api/recipient/shipments/*`, `PATCH .../status`, `POST/GET .../proof`, `POST .../confirm-receipt` | **`ConfirmDialog`** + inline Proof of Delivery form + toast |

> **Native Dialog Audit:** `0` instances of `window.confirm()`, `window.prompt()`, or `alert()` remain anywhere in `frontend/src/`.
