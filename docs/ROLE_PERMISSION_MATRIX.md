# Qubriq – Role & Permission Matrix

| Capability / Module | Admin | OperationsDispatcher | BookingCustomer | ShipmentRecipient |
| --- | --- | --- | --- | --- |
| User, Role & Audit Management (`/app/users`) | Full | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| General Settings (`/app/settings`) | Full | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| Customer Management (`/app/customers`) | Full | Read via bookings | Denied (`403`) | Denied (`403`) |
| Finance (`/app/finance`) | Full | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| Analytics (`/app/analytics`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Dispatcher Dashboard (`/app/overview`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Bookings (`/api/bookings`) | All bookings | All bookings | Own bookings only | Denied (`403`) |
| Cargo Packages (`/api/shipments/{id}/packages`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Fleet & Assignments (`/app/fleet`) | Full | Full | Denied (`403`) | Denied (`403`) |
| 3D Load Optimization & Approvals | Full | Full | Denied (`403`) | Denied (`403`) |
| Compliance & E-Way Bills (`/app/compliance`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Route Planning & Dispatch (`/app/routes`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Predictive & Network Intelligence | Full | Full | Denied (`403`) | Denied (`403`) |
| Qubriq Connect (`/app/whatsapp`) | Full | Full | Denied (`403`) | Denied (`403`) |
| Recipient Portal (`/recipient`) | Denied (`403`) | Denied (`403`) | Denied (`403`) | Assigned/incoming only |
