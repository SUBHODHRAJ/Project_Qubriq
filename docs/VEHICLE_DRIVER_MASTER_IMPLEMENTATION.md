# Qubriq – Vehicle Master & Driver Master Implementation

## 1. Schema & Entity Enhancements (`20261203074229_AddVehicleAndDriverMasterFields`)
- **`Vehicle` (`Models/Vehicle.cs`):** Added `Manufacturer` (`varchar(80)`), `Model` (`varchar(80)`), `ManufacturingYear` (`int?`), `IsActive` (`bool`, default `true`), `CreatedAtUtc`, and `UpdatedAtUtc`, alongside `RegistrationNumber` (unique), `VehicleType`, `CapacityKg`, `CargoLengthCm`, `CargoWidthCm`, `CargoHeightCm`, and `Status`. Computed `cargoVolumeM3` is returned dynamically.
- **`Driver` (`Models/Driver.cs`):** Added `LicenseExpiryDateUtc` (`datetime(6)?`), `AssignedVehicleId` (`bigint?` FK → `Vehicles.Id` with `DeleteBehavior.SetNull`), `IsActive` (`bool`, default `true`), `CreatedAtUtc`, and `UpdatedAtUtc`, alongside `FullName`, `Phone`, `LicenseNumber` (unique), and `Status`.

## 2. Default Master Catalog (`RbacSeedService.EnsureDefaultFleetMasterAsync`)
- **6 Default Vehicles (Active & Available):**
  - `TN-01-DM-1001` — Mini Truck (`Tata Motors Ace Gold`, `2024`, `1200 kg`, `6.24 m³`)
  - `TN-01-DM-1002` — Light Commercial Vehicle (`Mahindra Bolero Pik-Up`, `2024`, `2500 kg`, `10.08 m³`)
  - `TN-01-DM-1003` — Medium Truck (`Ashok Leyland Ecomet 1015`, `2023`, `5000 kg`, `17.64 m³`)
  - `TN-01-DM-1004` — Heavy Truck (`BharatBenz 2823R`, `2023`, `12000 kg`, `34.22 m³`)
  - `TN-01-DM-1005` — Pickup Truck (`Isuzu D-Max S-Cab`, `2025`, `1000 kg`, `3.96 m³`)
  - `TN-01-DM-1006` — Container Truck (`Eicher Pro 3019`, `2024`, `9000 kg`, `29.35 m³`)
- **3 Default Drivers (Active & Available, No Fake Assignments):**
  - `Ramu` (`+91-9000000101`, `TN01-DEMO-2026-001`, Expiry `2028-12-31`)
  - `Somu` (`+91-9000000102`, `TN01-DEMO-2026-002`, Expiry `2029-06-30`)
  - `Thamu` (`+91-9000000103`, `TN01-DEMO-2026-003`, Expiry `2028-09-30`)

## 3. API Endpoints & Authoritative Validation (`FleetController.cs`)
- `GET/POST/PUT /api/fleet/vehicles`, `PATCH /api/fleet/vehicles/{id}/status`, `PATCH /api/fleet/vehicles/{id}/active`
- `GET/POST/PUT /api/fleet/drivers`, `PATCH /api/fleet/drivers/{id}/status`, `PATCH /api/fleet/drivers/{id}/active`
- `GET/POST /api/fleet/assignments`, `POST /api/fleet/assignments/{id}/release`
- **Assignment Eligibility Guards (`Serializable` Transaction):**
  - Rejects inactive vehicles/drivers (`409 Conflict`).
  - Rejects vehicles under `Maintenance` or non-`Available` (`409 Conflict`).
  - Rejects drivers with expired driving licences (`LicenseExpiryDateUtc < today`, `409 Conflict`).
  - Rejects insufficient payload (`CapacityKg`), incompatible 3D box rotation (`FitsInsideVehicle`), or exceeded cargo volume (`m³`) (`409 Conflict`).
  - Rejects concurrent/duplicate active assignments (`Status == "Active" && ReleasedAtUtc == null`) (`409 Conflict`).

## 4. Frontend Integration (`FleetPage.jsx`, `fleetService.js`)
- Searchable `SearchableSelect` dropdowns for eligible vehicles and drivers on Shipment Assignment, automatically displaying **Selected Vehicle Specifications** and **Selected Driver Details**.
- Full Admin/Dispatcher Add/Edit/Status management for Vehicles (Manufacturer, Model, Year, Capacity, Dimensions) and Drivers (Licence Expiry Date, Optional Default Vehicle).

## 5. Build & Live Verification
- **Backend Build (`dotnet build --no-restore`):** `0 Warning(s), 0 Error(s)`.
- **Frontend Build (`npm run build`):** `✓ built in 1.71s`, `0` errors.
- **EF Core Migration (`qubriq_demo`):** Applied `20261203074229_AddVehicleAndDriverMasterFields`.
- **Live API Check:** Confirmed `6` vehicles (`TN-01-DM-1001`..`1006`) and `3` drivers (`Ramu`, `Somu`, `Thamu`) active and `Available`.
