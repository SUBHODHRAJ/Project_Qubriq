# Qubriq – Responsive Layout Report

## 1. Breakpoints Verified
- **Desktop:** `1920 × 1080`
- **Tablet:** `768 × 1024`
- **Mobile:** `390 × 844`

## 2. Responsive Behavior by Role
- **Admin & OperationsDispatcher:**
  - `1920 × 1080`: Collapsible `248px` sidebar (`72px` collapsed), full topbar with contextual breadcrumb, multi-column KPI grids, and 3-column Qubriq Connect workspace (`>= 1200px`).
  - `768 × 1024`: Responsive grids, `overflow-x: auto` tables (`/app/deliveries` `scrollWidth = 768`, `/app/shipments` `scrollWidth = 753`), and 2-column Qubriq Connect with full-width inspector.
  - `390 × 844`: Slide-out mobile navigation drawer (`Open navigation menu` / `Close navigation`), single-column stacked filters, and `0` horizontal page overflow (`scrollWidth <= 390`).
- **BookingCustomer (`/customer`, `/customer/bookings`, `/customer/bookings/new`):**
  - `0` horizontal page overflow across `1920×1080`, `768×1024`, and `390×844`; Create Booking drawer fits cleanly with sticky header, scrollable 6-section body, and fixed footer.
- **ShipmentRecipient (`/recipient`):**
  - `0` horizontal page overflow across `1920×1080`, `768×1024`, and `390×844`; sticky `ACTIONS` column keeps `Open` accessible on `390×844` mobile.
