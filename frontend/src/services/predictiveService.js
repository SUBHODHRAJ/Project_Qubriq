import { apiRequest } from "./apiClient";

const BASE_URL = "/api/predictive-intelligence";

export const predictiveService = {
    getDashboard() {
        return apiRequest(`${BASE_URL}/dashboard`);
    },

    getShipmentDetails(shipmentId) {
        return apiRequest(`${BASE_URL}/shipments/${shipmentId}`);
    },

    predictShipment(shipmentId) {
        return apiRequest(`${BASE_URL}/shipments/${shipmentId}/predict`, {
            method: "POST"
        });
    },

    evaluateAll() {
        return apiRequest(`${BASE_URL}/evaluate-all`, {
            method: "POST"
        });
    },

    acknowledgeAlert(alertId) {
        return apiRequest(`${BASE_URL}/alerts/${alertId}/acknowledge`, {
            method: "POST"
        });
    }
};
