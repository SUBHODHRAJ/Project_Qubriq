# Qubriq – API Endpoints Reference

Base URL (Development): `http://127.0.0.1:5066`  
OpenAPI Spec (Development): `GET /openapi/v1.json`

## Public & Health
- `GET /` – API status
- `GET /api/health` – Application health
- `GET /api/database/health` – MySQL connectivity check
- `POST /api/auth/login` – Authenticate and issue JWT
- `GET /api/auth/registration-policy` – Public signup policy
- `POST /api/auth/register` – Public customer/recipient registration
- `POST /api/auth/bootstrap/admin` – Development-only bootstrap (requires secret header)

## Admin-Only
- `GET /api/admin/users` – List/search/filter users
- `PATCH /api/admin/users/{id}/status` – Activate/deactivate user
- `GET /api/admin/users/audit-logs` – Recent audit logs
- `POST /api/admin/users/operations-dispatcher` – Provision dispatcher
- `GET /api/admin/approvals/pending` & `POST /api/admin/approvals/{id}/approve` – Account approvals
- `GET/PUT /api/admin/settings/registration` – Registration policy settings
- `GET/POST/PUT /api/customers` & `/api/customers/{id}/status` – Customer management
- `GET /api/finance/summary`, `GET /api/finance/customers`
- `GET/POST/PUT /api/finance/invoices`, `POST /api/finance/invoices/{id}/issue`, `POST /api/finance/invoices/{id}/cancel`
- `POST /api/finance/invoices/{id}/payments`, `POST /api/finance/payments/{id}/void`
- `GET/POST/PUT /api/finance/expenses`, `GET /api/finance/expenses/{id}`

## Admin & OperationsDispatcher
- `GET /api/dispatcher/dashboard`, `GET /api/dispatcher/shipments`, `PATCH /api/dispatcher/bookings/{id}/status`, `PATCH /api/dispatcher/shipments/{id}/status`
- `GET /api/operations/shipments`, `GET /api/operations/shipments/{id}`, `GET /api/operations/shipments/{id}/tracking`
- `GET /api/operations/deliveries`
- `GET/POST/PUT/DELETE /api/shipments/{shipmentId}/packages`
- `GET/POST/PUT/PATCH /api/fleet/vehicles`, `/api/fleet/drivers`, `/api/fleet/assignments`, `POST /api/fleet/assignments/{id}/release`
- `POST /api/load-optimization/optimize`, `GET /api/load-optimization/assigned-shipments`, `POST /api/load-optimization/shipments/{shipmentId}/vehicles/{vehicleId}/optimize`, `GET /api/load-optimization/shipments/{shipmentId}/runs`
- `GET /api/load-optimization/approvals/pending`, `GET/POST /api/load-optimization/approvals/{runId}`
- `GET/POST/PUT/DELETE /api/compliance/eway-bills`, `GET /api/compliance/eway-bills/summary`
- `GET/POST/PUT /api/route-planning`, `POST /api/route-planning/{id}/status`
- `GET /api/predictive-intelligence`, `GET /api/predictive-intelligence/{shipmentId}`
- `GET/POST/PUT /api/network-disruptions`
- `GET/POST /api/support/conversations`, `PUT /api/support/conversations/{id}/assign`, `POST /api/support/conversations/{id}/messages`, `PUT /api/support/conversations/{id}/status`
- `GET /api/analytics/overview`

## Bookings (Role & Ownership Scoped)
- `GET /api/bookings` – All bookings for internal roles; own bookings only for `BookingCustomer`
- `POST /api/bookings` – Create booking (customer resolved from JWT for `BookingCustomer`)
- `GET /api/bookings/customers` – Active customers list (`bookings.read_all`)

## ShipmentRecipient
- `GET /api/recipient/shipments` – Assigned/incoming shipments only
- `GET /api/recipient/shipments/{id}` – Shipment details (scoped)
- `GET /api/recipient/shipments/{id}/tracking` – Tracking timeline (scoped)
- `PATCH /api/recipient/shipments/{id}/status` – `Assigned` -> `PickedUp` -> `InTransit` -> `Delivered` (`DeliveryPersonnel`)
- `POST /api/recipient/shipments/{id}/proof` & `GET /api/recipient/shipments/{id}/proofs` – Proof of delivery (`DeliveryPersonnel`)
- `POST /api/recipient/shipments/{id}/confirm-receipt` – Confirm receipt (`FinalRecipient`)

## Fleet Master Additions (`FleetController`)
- `PATCH /api/fleet/vehicles/{id}/active` — Toggle vehicle `IsActive` (blocks deactivation if active assignment exists)
- `PUT /api/fleet/drivers/{id}` — Update driver name, phone, licence number, licence expiry date, optional default vehicle, and `IsActive`
- `PATCH /api/fleet/drivers/{id}/active` — Toggle driver `IsActive` (blocks deactivation if active assignment exists)
