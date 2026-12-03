# Qubriq – Demo Accounts Reference

> **LOCAL DEVELOPMENT / DEMO ONLY:** Never use these accounts or demo passwords in production. Never hardcode demo passwords in frontend JavaScript or commit them to source control.

## 1. Dedicated Demo Accounts (`DemoDataSeedService.cs`)

| Role | Email / Username | Subtype / Linked Record |
| :--- | :--- | :--- |
| **Admin** | `admin@gmail.com` | Full platform access (`Aarav Mehta (Admin)`) |
| **OperationsDispatcher** | `operations@gmail.com` | Operations & dispatch (`Priya Nair (Dispatcher)`) |
| **BookingCustomer** | `customer@gmail.com` | Linked to `Apex Precision Logistics Pvt Ltd` (`Rohan Verma (Customer)`) |
| **ShipmentRecipient** | `recipient@gmail.com` | `DeliveryPersonnel` linked to driver `Vikram Singh` |

## 2. Password Configuration

Supply the shared demo password via the `QUBRIQ_DEMO_PASSWORD` environment variable (minimum 12 characters) before starting the backend in `Demo` or `Development` mode:

```powershell
$env:QUBRIQ_DEMO_PASSWORD = "<your-12+-char-demo-password>"
```

- Passwords are hashed with ASP.NET Core `PasswordHasher<User>` (never stored in plaintext or printed to logs).
- Seeding is idempotent and runs only in `Development` / `Demo` environments.
