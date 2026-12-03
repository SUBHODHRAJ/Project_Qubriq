# Qubriq – Workflow Verification Report

## 1. End-to-End Four-Role Shipment Lifecycle (Browser-Verified)
- **Tracked Shipment:** `QBR-20261203-5104D1F2` (`ShipmentId = 14`, `qubriq_demo`)
- **Scene 1–2 (Admin):** Verified `/app/overview`, `/app/customers`, `/app/users`, `/app/settings`.
- **Scene 3 (BookingCustomer):** Created `QBR-20261203-5104D1F2` (`Bengaluru Hub` → `Hyderabad ICD`, `Precision Industrial Optics`, `2` pkg, `100 kg`, `80×60×50 cm`, Fragile, High, Pickup `2026-12-06`, Expected Delivery `2026-12-08`, `Confirmed`).
- **Scene 4 (OperationsDispatcher):**
  - `/app/cargo`: Verified auto-created `PKG-001` (`Qty: 2`, `100.00 kg`, `Fragile`).
  - `/app/fleet`: Assigned `KA-01-DM-1001` and driver `Vikram Singh`.
  - `/app/load-optimization`: Run `#9` placed `2 / 2` packages with Three.js `<canvas>` and was approved.
  - `/app/compliance`: Created E-Way Bill `EWB-908812` (`570 km`, `Active`).
  - `/app/routes`: Created Route Plan `#8` (`2026-12-06`, `570 km`, `540 min`) and marked `Dispatched`.
  - `/app/whatsapp`: Created Conversation `#7` via `SearchableSelect` (`Apex Precision Logistics Pvt Ltd` + `QBR-20261203-5104D1F2`), saved initial draft + follow-up draft (`2` messages), assigned `Priya Nair (Dispatcher)`, and transitioned `Open` → `Pending` → `Resolved` (persisted across reload).
- **Scene 5 (ShipmentRecipient):** Advanced `Assigned` → `PickedUp` → `InTransit` → `Delivered`, submitted POD (`Signature`, `POD-FINAL-2026`), and verified persistence after reload.
- **Scene 6 (Admin Final Review):** Verified `/app/shipments/14`, `/app/analytics`, `/app/finance` (Draft Invoice `QUB-20261203055701-EE946E` for `₹17,700.00` → Issued → Paid via `NEFT-FINAL-2026`), and `/app/users` (`Audit Logs`).

## 2. MySQL Date & Persistence Verification (`qubriq_demo`)
- `Shipments.Id = 14`: `PickupDateUtc = 2026-12-06 12:00:00`, `ExpectedDeliveryUtc = 2026-12-08 12:00:00` → Browser renders `06/12/2026` & `08/12/2026` (and `17:30:00` IST in timestamp views) across page refreshes.
