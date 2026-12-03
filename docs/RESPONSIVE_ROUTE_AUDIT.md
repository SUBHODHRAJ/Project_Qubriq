# Qubriq – Responsive Route Audit

## Complete Route Inventory (`frontend/src/routes/AppRoutes.jsx`)

| Route | Role(s) | Page Component | Layout | Primary CSS |
| --- | --- | --- | --- | --- |
| `/` | Public | `LandingPage.jsx` | Standalone | `landing.css` |
| `/login` | Public | `LoginPage.jsx` | Standalone | `auth.css` |
| `/signup` | Public | `SignupPage.jsx` | Standalone | `auth.css` |
| `/unauthorized` | Public | `UnauthorizedPage.jsx` | Standalone | `auth.css` |
| `/404` | Public | `NotFoundPage.jsx` | Standalone | `auth.css` |
| `/customer` | `BookingCustomer` | `CustomerPortalPage.jsx` | `qb-portal-shell` | `design-system.css` |
| `/customer/bookings` | `BookingCustomer` | `BookingsPage.jsx` | `qb-portal-shell` | `bookings.css`, `design-system.css` |
| `/customer/bookings/new` | `BookingCustomer` | `BookingsPage.jsx` | `qb-portal-shell` | `bookings.css`, `design-system.css` |
| `/recipient` | `ShipmentRecipient` | `RecipientPortalPage.jsx` | `qb-portal-shell` | `design-system.css` |
| `/app/overview` | `Admin`, `OperationsDispatcher` | `CommandCenterPage.jsx` | `DashboardLayout` | `dashboard.css`, `design-system.css` |
| `/app/bookings` | `Admin`, `OperationsDispatcher` | `BookingsPage.jsx` | `DashboardLayout` | `bookings.css`, `dashboard.css` |
| `/app/shipments` | `Admin`, `OperationsDispatcher` | `ShipmentsPage.jsx` | `DashboardLayout` | `dispatcher.css`, `dashboard.css` |
| `/app/shipments/:id` | `Admin`, `OperationsDispatcher` | `ShipmentDetailsPage.jsx` | `DashboardLayout` | `dispatcher.css`, `dashboard.css` |
| `/app/deliveries` | `Admin`, `OperationsDispatcher` | `DeliveryOperationsPage.jsx` | `DashboardLayout` | `dispatcher.css`, `dashboard.css` |
| `/app/cargo` | `Admin`, `OperationsDispatcher` | `CargoManagementPage.jsx` | `DashboardLayout` | `cargo-management.css`, `dashboard.css` |
| `/app/fleet` | `Admin`, `OperationsDispatcher` | `FleetPage.jsx` | `DashboardLayout` | `fleet-planning.css`, `dashboard.css` |
| `/app/load-optimization` | `Admin`, `OperationsDispatcher` | `LoadOptimizationPage.jsx` | `DashboardLayout` | `load-optimization.css`, `dashboard.css` |
| `/app/compliance` | `Admin`, `OperationsDispatcher` | `CompliancePage.jsx` | `DashboardLayout` | `compliance.css`, `dashboard.css` |
| `/app/routes` | `Admin`, `OperationsDispatcher` | `RoutePlanningPage.jsx` | `DashboardLayout` | `route-planning.css`, `dashboard.css` |
| `/app/tracking` | `Admin`, `OperationsDispatcher` | `LiveTrackingPage.jsx` | `DashboardLayout` | `live-tracking.css`, `dashboard.css` |
| `/app/predictions` | `Admin`, `OperationsDispatcher` | `PredictiveIntelligencePage.jsx` | `DashboardLayout` | `predictive-intelligence.css`, `dashboard.css` |
| `/app/network` | `Admin`, `OperationsDispatcher` | `NetworkDisruptionsPage.jsx` | `DashboardLayout` | `network-disruptions.css`, `dashboard.css` |
| `/app/whatsapp` | `Admin`, `OperationsDispatcher` | `SupportConnectPage.jsx` | `DashboardLayout` | `support-connect.css`, `dashboard.css` |
| `/app/analytics` | `Admin`, `OperationsDispatcher` | `AnalyticsPage.jsx` | `DashboardLayout` | `analytics.css`, `dashboard.css` |
| `/app/customers` | `Admin` | `CustomersPage.jsx` | `DashboardLayout` | `customers.css`, `dashboard.css` |
| `/app/finance` | `Admin` | `FinancePage.jsx` | `DashboardLayout` | `settings-workspace.css`, `dashboard.css` |
| `/app/users` | `Admin` | `UsersPage.jsx` | `DashboardLayout` | `settings-workspace.css`, `dashboard.css` |
| `/app/settings` | `Admin` | `AdminSettingsPage.jsx` | `DashboardLayout` | `settings-workspace.css`, `dashboard.css` |
