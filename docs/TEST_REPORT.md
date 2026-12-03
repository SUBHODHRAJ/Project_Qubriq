# Qubriq – Automated & Manual Test Report

**Test Runner:** `tests/Run-Qubriq-Tests.ps1`  
**Results CSV:** `tests/logs/test_results.csv`  
**Execution Summary:** **44 / 44 PASSED (0 FAILED)**  
**Environment Tested:** `ASPNETCORE_ENVIRONMENT=Development`, `QUBRIQ_DB_MODE=Demo` (`qubriq_demo`) at `http://127.0.0.1:5066` and `http://127.0.0.1:5173`

## Test Count Discrepancy Reconciliation (43 vs 44)
- When `Run-Qubriq-Tests.ps1` is run with `-SkipBuild`, Group A records **1** combined `Build check` result (`43` total tests).
- When `Run-Qubriq-Tests.ps1` is run in **full mode** (without `-SkipBuild`), Group A executes **2** separate build tests (`Frontend production build` + `Backend build`), producing the exact canonical total of **44 / 44 PASSED**.

## Verified Builds & Automated Results

| Group | Tests Executed | Result | Highlights |
| --- | --- | --- | --- |
| A-Build & Migrations | Frontend production build, Backend build (`0` warnings/`0` errors), EF Core migrations (`12` applied, `0` pending) | **PASS (3/3)** | Full build verified |
| B-Startup & Health | API reachable, Root (Stage 2), Health, MySQL (`qubriq_demo`), OpenAPI 3.1.1, Frontend `:5173` HTTP 200 | **PASS (6/6)** | Connected to `qubriq_demo` |
| C-Authentication | 4-role JWT logins (`admin@gmail.com`, `operations@gmail.com`, `customer@gmail.com`, `recipient@gmail.com`), invalid password (`401`), missing JWT (`401`), invalid JWT (`401`) | **PASS (7/7)** | All 4 accounts verified |
| D-RBAC & Ownership | Cross-role blocks (`403`), customer own-bookings scope, recipient unassigned block (`404`) | **PASS (6/6)** | Strict server-side isolation |
| E-Modules | Booking auto-creates `PKG-001`, Cargo add, Fleet assign (`KA-01-DM-1001`), 3D Optimization (`3/3`), Loading Approval, E-Way Bill (`EWB-834227`), Route Plan + E-Way Bill link + Dispatch, Predictive, Network Disruptions, Qubriq Connect, Tracking, Analytics, Finance | **PASS (14/14)** | Real MySQL persistence verified |
| F-Integrity | Duplicate assignment (`409`), Pre-pickup route departure rejected (`400`), Invalid status transition (`400`), Finance payment overrun (`400`), Audit log non-zero IDs | **PASS (5/5)** | All constraints enforced |
| H-Workflow | End-to-end 4-role lifecycle (`QBR-20261203-93F232E4`) from BookingCustomer → OperationsDispatcher → ShipmentRecipient → Admin | **PASS (3/3)** | Completed end-to-end |

## Browser UI Verification Status
- Full interactive browser verification completed in Google Chrome across Desktop (`1920×1080`), Tablet (`768×1024`), and Mobile (`390×844`) for all four roles with `0` console errors and `0` unexpected `>= 400` / `404` network responses. See `docs/BROWSER_VERIFICATION_REPORT.md`.
