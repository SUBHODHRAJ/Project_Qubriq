# Qubriq – Complete UI Bug Audit

## 1. Visual & Layout Defects Identified (Pre-Fix Inspection)

| ID | Area / Route | Component & CSS | Root Cause | Planned Fix |
| --- | --- | --- | --- | --- |
| **BUG-01** | `/customer/bookings/new`, `/app/bookings/new` | `BookingsPage.jsx`, `bookings.css` (`.booking-form-drawer`) | `.booking-form-drawer` uses `width: min(850px, 100%)`, occupying excessive screen width on `1280px`–`1440px` viewports. | Narrow to `min(640px, 100%)` on desktop, `min(680px, 100%)` on tablet, and `100%` on mobile (`<= 767px`). |
| **BUG-02** | `/recipient`, `/customer` | `RecipientPortalPage.jsx`, `CustomerPortalPage.jsx`, `design-system.css` (`.qb-portal-main`) | `.qb-portal-main` constrained to `max-width: 1180px`, leaving ~38% empty margin on `1920×1080` displays. | Align `.qb-portal-main` to `max-width: 1440px` with balanced responsive padding. |
| **BUG-03** | `/app/overview`, `/app/analytics` | `dashboard.css` (`.dashboard-content`) | `.dashboard-content` set to `max-width: 1600px`, creating overly wide gaps on `1920px` screens. | Standardize `.dashboard-content` to `max-width: 1440px` with `clamp()`/token spacing. |
| **BUG-04** | Repeated login screens in demo video | `AuthContext.jsx` | Verified `AuthContext.jsx` persists JWT & user in `sessionStorage` across refreshes; repeated logins in demo recordings were intentional role switches (`Admin` → `Customer` → `Dispatcher` → `Recipient` → `Admin`). | Preserve `AuthContext.jsx` session behavior; document clearly. |
