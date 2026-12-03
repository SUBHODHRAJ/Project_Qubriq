# Qubriq – Responsive Fix Report

| Defect ID | Route(s) | File Changed | Fix Implemented |
| --- | --- | --- | --- |
| **BUG-01** | `/customer/bookings/new`, `/app/bookings/new` | `frontend/src/styles/bookings.css` | Narrowed `.booking-form-panel` from `min(850px, 100%)` to `min(640px, 100%)` on desktop, `min(680px, 100%)` on tablet (`<= 1023px`), and `100%` on mobile (`<= 767px`). |
| **BUG-02** | `/recipient`, `/customer` | `frontend/src/styles/design-system.css` | Expanded `.qb-portal-main` from `max-width: 1180px` to `max-width: 1440px` (`padding: 24px 28px 40px`) and added sticky right-edge `ACTIONS` column on mobile (`<= 768px`). |
| **BUG-03** | `/app/overview`, `/app/analytics` | `frontend/src/styles/dashboard.css` | Standardized `.dashboard-content` to `max-width: 1440px`. |
| **BUG-04** | `/app/deliveries` | `frontend/src/styles/dispatcher.css` | Added `.dispatcher-table-wrap` (`overflow-x: auto`) and responsive `.delivery-filter-row` sizing. |
