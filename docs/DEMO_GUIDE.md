# Qubriq – Complete Demo & Showcase Guide

## 1. Fresh Showcase Accounts (All 4 Roles)

These accounts are created idempotently in `Development` mode when `QUBRIQ_DEMO_PASSWORD` (12+ characters) is set at backend startup. All 4 accounts use the password you supply in `QUBRIQ_DEMO_PASSWORD`:

| Step | Role | Email / Username | Linked Entity / Scope |
| :--- | :--- | :--- | :--- |
| 1 & 5 | **Admin** | `fresh.admin@qubriq.local` | Full platform, Users & Audit, Customers, Analytics, Finance, Settings |
| 2 | **BookingCustomer** | `fresh.customer@qubriq.local` | `Qubriq Fresh Logistics` (clean customer portal, own bookings only) |
| 3 | **OperationsDispatcher** | `fresh.dispatcher@qubriq.local` | Internal operations, Cargo, Fleet (`KA-01-FR-2026`), 3D Optimization, Compliance, Routes, Tracking, Predictive, Disruptions, Connect, Analytics |
| 4 | **ShipmentRecipient** | `fresh.driver@qubriq.local` | `DeliveryPersonnel` linked to `Qubriq Fresh Driver` (clean recipient portal, assigned shipments only) |

> **Security Note:** Never commit plain-text passwords into documentation or source control. Supply your chosen 12+ character password via `$env:QUBRIQ_DEMO_PASSWORD` when starting the backend.

---

## 2. Startup Commands

1. **Backend (`http://127.0.0.1:5066`):**
   ```powershell
   cd S:\Project_Qubriq\backend\Qubriq.API
   $env:ASPNETCORE_ENVIRONMENT = "Development"
   $env:QUBRIQ_DEMO_PASSWORD = "<your-chosen-12+-char-password>"
   dotnet run --urls http://127.0.0.1:5066
   ```

2. **Frontend (`http://127.0.0.1:5173`):**
   ```powershell
   cd S:\Project_Qubriq\frontend
   npm run dev
   ```

3. **Open:** `http://127.0.0.1:5173/` (1920 × 1080 recommended for demo recording).

---

## 3. End-to-End Showcase Flow (All Modules)

### Scene 1 — Landing & Authentication
1. Open `http://127.0.0.1:5173/`. Showcase the Qubriq branding and overview on the Landing Page.
2. Click **Sign in** to open `/login`.

### Scene 2 — Admin Initial Setup & Governance (`fresh.admin@qubriq.local`)
1. Sign in as `fresh.admin@qubriq.local`.
2. **Overview (`/app/overview`):** Show KPI cards and live operational summary.
3. **Users & Audit (`/app/users`):** Filter users by role (`Admin`, `OperationsDispatcher`, `BookingCustomer`, `ShipmentRecipient`), inspect the **Audit Logs** tab.
4. **Customers (`/app/customers`):** Verify `Qubriq Fresh Logistics` is active.
5. **Settings (`/app/settings`):** Open **General Settings** tab and review registration policies & pending approvals.
6. Click **Sign out**.

### Scene 3 — BookingCustomer Creates Shipment (`fresh.customer@qubriq.local`)
1. Sign in as `fresh.customer@qubriq.local`.
2. **Customer Portal (`/customer`):** Show the clean customer dashboard (0 bookings initially for this fresh account).
3. Click **Create Booking** (`/customer/bookings/new`) and enter:
   - **Origin:** `Bengaluru Hub`
   - **Destination:** `Chennai Port`
   - **Cargo Name:** `Precision Medical Sensors`
   - **Category:** `Electronics`
   - **Package Count:** `2` | **Total Weight:** `120` kg
   - **Dimensions (L × W × H):** `80 × 60 × 50` cm
   - **Fragile:** Checked | **Special Handling:** `Keep upright, shock sensitive`
   - **Priority:** `High` | **Pickup Date:** Tomorrow | **Expected Delivery:** +2 days
   - **Status:** `Confirmed`
4. Submit and verify the new tracking number (`QBR-...`) appears in **My Bookings**.
5. Click **Sign out**.

### Scene 4 — Operations & Dispatcher Execution (`fresh.dispatcher@qubriq.local`)
1. Sign in as `fresh.dispatcher@qubriq.local`.
2. **Bookings (`/app/bookings`):** Confirm the new `QBR-...` booking is visible.
3. **Cargo Management (`/app/cargo`):** Select the shipment and add a package (`Sensor Crate A`, Qty `2`, `80 × 60 × 50` cm, `60` kg, Fragile).
4. **Fleet & Planning (`/app/fleet`):** Assign vehicle **`KA-01-FR-2026`** (`Container Truck`, `450 × 220 × 220` cm, `6000` kg) and driver **`Qubriq Fresh Driver`** to the shipment.
5. **3D Load Optimization (`/app/load-optimization`):**
   - Select the assigned shipment and click **Run 3D Optimization**.
   - Inspect the interactive Three.js 3D cargo placement, utilization metrics, and fragile-handling warnings.
   - Click **Approve Loading Plan** with remarks.
6. **Compliance (`/app/compliance`):** Create an **E-Way Bill** for the shipment (`Distance: 350 km`, `Valid Until: +3 days`).
7. **Route & Transportation (`/app/routes`):** Create a **Route Plan** (`345 km`, `360 min`, `ManualEstimate`) and click **Dispatch**.
8. **Shipment Tracking (`/app/tracking`):** Select the shipment and show the recorded operational timeline.
9. **Predictive Intelligence (`/app/predictions`):** Show the rule-based risk score and explanation.
10. **Network Intelligence (`/app/network`):** Create or inspect an incident (e.g., `Chennai` lane restriction) and view affected shipment candidates.
11. **Qubriq Connect (`/app/whatsapp`):** Create a support conversation linked to the shipment and save an internal draft reply.
12. Click **Sign out**.

### Scene 5 — ShipmentRecipient Delivery & Proof (`fresh.driver@qubriq.local`)
1. Sign in as `fresh.driver@qubriq.local`.
2. **Recipient Portal (`/recipient`):** Show only the assigned `QBR-...` shipment.
3. Click **View details** and advance status step-by-step:
   - **Mark picked up** (`PickedUp`)
   - **Start transit** (`InTransit`)
   - **Mark delivered** (`Delivered`)
4. Click **Submit proof of delivery**, select `Signature`, enter a reference (e.g., `POD-001`) and remarks, and click **Save proof**.
5. Click **View tracking history** to show all recorded status events and the saved proof.
6. Click **Sign out**.

### Scene 6 — Admin Final Analytics, Finance & Audit (`fresh.admin@qubriq.local`)
1. Sign in as `fresh.admin@qubriq.local`.
2. **Analytics (`/app/analytics`):** Verify updated Delivered shipment count, fleet utilization, optimization stats, and compliance metrics.
3. **Finance (`/app/finance`):** Create an invoice for `Qubriq Fresh Logistics` linked to the delivered shipment, **Issue** it, and **Record Payment** (`100%` paid, `0.00` outstanding).
4. **Users & Audit (`/app/users` → Audit Logs):** Show the complete persisted audit trail across all roles.
