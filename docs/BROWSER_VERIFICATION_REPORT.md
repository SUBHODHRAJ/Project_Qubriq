# Qubriq – Browser Verification Report

## 1. Environment & Health
- **Frontend:** `http://127.0.0.1:5173/` (Vite dev server, HTTP `200`)
- **Backend:** `http://127.0.0.1:5066/` (`Development` + `QUBRIQ_DB_MODE=Demo` → `qubriq_demo`)
- **Console Errors:** `0` across all verified pages and roles
- **Failed Network Requests (`>= 400` / `404`):** `0`

## 2. Four-Role & Public Route Verification (`1920×1080`)
- **Public:** `/` (Landing), `/login`, `/signup`, `/nonexistent-page` → `/404` styled error page.
- **Admin (`admin@gmail.com`):** `/app/overview`, `/app/bookings`, `/app/shipments`, `/app/shipments/14`, `/app/deliveries`, `/app/cargo`, `/app/fleet`, `/app/load-optimization` (Three.js `<canvas>`), `/app/compliance`, `/app/routes`, `/app/tracking`, `/app/predictions`, `/app/network`, `/app/whatsapp`, `/app/customers`, `/app/analytics`, `/app/finance` (`SearchableSelect` + `Invoice Preview`), `/app/users` (Users + Audit Logs), `/app/settings`.
- **BookingCustomer (`customer@gmail.com`):** `/customer`, `/customer/bookings`, `/customer/bookings/new` (sticky header, scrollable 6-section body, fixed footer, `Portal Home`, `Sign out`).
- **OperationsDispatcher (`operations@gmail.com`):** Verified 14 operational routes and confirmed Admin-only routes are hidden from sidebar navigation.
- **ShipmentRecipient (`recipient@gmail.com`):** `/recipient` status transitions, Proof of Delivery submission, and reload persistence.

## 3. Responsive Verification (`768×1024` Tablet & `390×844` Mobile)
| Role | Routes Checked | `768×1024` | `390×844` |
| --- | --- | --- | --- |
| **Admin** | `/app/overview`, `/app/finance`, `/app/whatsapp` | PASS (`scrollWidth <= 768`) | PASS (`scrollWidth <= 390`, mobile drawer works) |
| **OperationsDispatcher** | `/app/cargo`, `/app/routes`, `/app/deliveries`, `/app/shipments` | PASS (`scrollWidth <= 768`) | PASS (`scrollWidth <= 390`, `.dispatcher-table-wrap` scrolls cleanly) |
| **BookingCustomer** | `/customer`, `/customer/bookings`, `/customer/bookings/new` | PASS (`scrollWidth <= 768`) | PASS (`scrollWidth <= 390`) |
| **ShipmentRecipient** | `/recipient` | PASS (`scrollWidth <= 768`) | PASS (`scrollWidth <= 390`, table scrolls in `overflow-x: auto`) |
