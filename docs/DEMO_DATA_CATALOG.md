# Qubriq – Demo Data Catalog (`DemoDataSeedService.cs`)

## Seeded Record Categories & Expected Counts

| Category | Count | Key Demo Records & Relationships |
| --- | --- | --- |
| **Users** | 4 | `admin@gmail.com`, `operations@gmail.com`, `customer@gmail.com`, `recipient@gmail.com` |
| **Customers** | 4 | `Apex Precision Logistics Pvt Ltd` (linked to `customer@gmail.com`), `NovaMed Healthcare Supplies`, `Vanguard Auto Components`, `Meridian Cold & Retail Chain` |
| **Vehicles** | 5 | `KA-01-DM-1001` (Small 1200kg), `KA-01-DM-2002` (Medium 3500kg), `TN-09-DM-3003` (Large 7500kg), `MH-12-DM-4004` (Heavy 12000kg), `DL-01-DM-5005` (Backup 4500kg) |
| **Drivers** | 5 | `Vikram Singh` (linked to `recipient@gmail.com`), `Karthik Subramanian`, `Manoj Kulkarni`, `Deepak Sharma`, `Arjun Gowda` |
| **Shipments** | 10 | `QBR-DEMO-1001` (Draft) through `QBR-DEMO-1010` (Delivered), covering Draft, Confirmed, Assigned, PickedUp, InTransit, Delivered, Overdue/Critical Risk, and Fragile cargo |
| **Cargo Packages** | 9 groups | Fragile & non-fragile multi-quantity packages across `QBR-DEMO-1002`, `1004`, `1005`, `1006`, `1007`, `1009` |
| **Optimization Runs & Approvals** | 5 runs / 4 approvals | Computed via real `ILoadOptimizationService`; includes Pending (`1004`), Approved (`1005`, `1006`, `1007`), and Rejected (`1007` prior run) |
| **E-Way Bills** | 3 | `EWB-DEMO-5001` (Active), `EWB-DEMO-7001` (Expiring Soon - 12h), `EWB-DEMO-4001` (Cancelled) |
| **Route Plans** | 4 | Planned (`1005`), Dispatched (`1006`, `1007`), Completed (`1009`) |
| **Tracking Audit Logs** | 5+ | Booking, Assignment, PickedUp, InTransit, Delivered milestones |
| **Delivery Proofs** | 1 | `DEMO-POD-1009` (Signature) on `QBR-DEMO-1009` |
| **Network Disruptions** | 3 | Chennai RoadClosure (High/Active), Kochi Weather (Medium/Active), Pune Traffic (Low/Resolved) |
| **Qubriq Connect** | 3 convs / 2 drafts | Open (`1007`), Pending (`1008`), Resolved (`1009`) with internal Draft messages |
| **Finance** | 5 invoices / 2 payments / 3 expenses | Draft (`QUB-DEMO-0001`), Issued (`0002`), PartiallyPaid (`0003`), Paid (`0004`), Overdue (`0005`) + Fuel/Toll/Maintenance expenses |

## Reset & Reseed Command
```powershell
$env:QUBRIQ_DEMO_PASSWORD = "<your-12+-char-demo-password>"
powershell -ExecutionPolicy Bypass -File S:\Project_Qubriq\scripts\Reset-Qubriq-Demo.ps1 -ConfirmReset
```
