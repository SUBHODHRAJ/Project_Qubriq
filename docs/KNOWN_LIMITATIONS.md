# Qubriq – Known Limitations

1. **Tracking Data Source:** Shipment tracking displays recorded operational status changes and audit events stored in MySQL. Live GPS coordinates, telematics hardware feeds, and real-time map telemetry are not integrated.
2. **Predictive Intelligence:** Delivery risk scores and overdue/unassigned warnings are computed using deterministic, rule-based operational analysis on shipment, assignment, and route records—not a trained machine-learning model.
3. **Route Planning:** Distance and duration values are manual estimates (`RouteSource = "ManualEstimate"`). External mapping/routing APIs and live traffic feeds are not integrated.
4. **Network Disruption Intelligence:** Affected shipment matching compares disruption location strings against shipment origin/destination fields. Live weather, traffic, and geographic route-intersection feeds are not integrated.
5. **Qubriq Connect:** Supports internal support conversations, assignments, and saved message drafts (`DeliveryStatus = "Draft"`). External WhatsApp Business API delivery is not integrated.
6. **Chunk Size Warning:** Vite production build succeeds cleanly (`0` errors) but emits a bundle-size advisory for the Three.js-containing main chunk (`>500 kB`).
