# Qubriq – UI/UX Redesign Report

## 1. Design System & Tokens (`frontend/src/styles/design-system.css`, `dashboard.css`)
- **Enterprise Control Tower Palette:** Standardized `--qb-navy: #111827`, `--qb-bg: #F5F7FA`, `--qb-surface: #FFFFFF`, `--qb-blue: #2563EB`, `--qb-text: #172033`, `--qb-text-secondary: #64748B`, `--qb-border: #E2E8F0`, `--qb-success: #16A34A`, `--qb-warning: #D97706`, `--qb-danger: #DC2626`.
- **Shared UI Components (`frontend/src/components/ui/index.jsx`):** Added `OutlineButton`, `Breadcrumbs`, and `icon` support on `KpiCard`, alongside existing `Button`, `PrimaryButton`, `SecondaryButton`, `DangerButton`, `IconButton`, `SearchableSelect`, `StatusBadge`, `FormField`, `Modal`, `ConfirmDialog`, `Pagination`, `EmptyState`, `LoadingSkeleton`, `ErrorState`, and `Tabs`.

## 2. Global Shell & Role Navigation (`frontend/src/layouts/DashboardLayout.jsx`)
- **Grouped Sidebar Navigation:** Organized into `Control Tower`, `Operations`, `Intelligence & Connect`, and `Administration` (`Admin`-only).
- **Collapsible Sidebar:** Added desktop collapse/expand toggle (`PanelLeftClose` / `PanelLeftOpen`, `248px` ↔ `72px`) and bottom sidebar user profile + sign-out card.
- **Consistent Topbar:** Added contextual `Qubriq / <Section>` breadcrumb, global shipment search, `Control Tower` status pill, separated user name + role badge, and sign-out action.

## 3. Portal & Module Refinements
- **Qubriq Connect (`SupportConnectPage.jsx`, `support-connect.css`):** Upgraded desktop workspace to a **3-column layout** (`Inbox` | `Message Thread & Composer` | `Conversation Inspector`) with `SearchableSelect` Customer & Shipment selectors, Initial Draft Message, and real Staff Assignment dropdown (`GET /api/support/conversations/staff`).
- **Recipient Portal (`RecipientPortalPage.jsx`, `design-system.css`):** Added mobile sticky `ACTIONS` column inside `.qb-portal-main .qb-table` so `Open` remains 1-tap accessible at `390×844` without page-level horizontal overflow.
- **Operations Deliveries (`dispatcher.css`):** Added `.dispatcher-table-wrap` (`overflow-x: auto`) and responsive `.delivery-filter-row` sizing to eliminate horizontal page overflow on `/app/deliveries`.
