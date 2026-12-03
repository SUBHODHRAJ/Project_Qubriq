import { apiRequest } from "./apiClient";

const BASE = "/api/operations/shipments";

export const liveTrackingService = {
    getShipments: () => apiRequest(BASE),
    getShipmentTracking: (shipmentId) =>
        apiRequest(`${BASE}/${shipmentId}/tracking`)
};
