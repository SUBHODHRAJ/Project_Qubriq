import { apiRequest } from "./apiClient";

const BASE = "/api/predictive-intelligence";

export const predictiveService = {
    getPredictions: () => apiRequest(BASE),
    getShipmentPrediction: id => apiRequest(`${BASE}/${id}`)
};
