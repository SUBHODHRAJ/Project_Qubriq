import { apiRequest } from "./apiClient";

const BASE = "/api/compliance/eway-bills";

export const complianceService = {
    getBills: () => apiRequest(BASE),
    getSummary: () => apiRequest(`${BASE}/summary`),
    getBill: (id) => apiRequest(`${BASE}/${id}`),

    createBill: (data) => apiRequest(BASE, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    updateBill: (id, data) => apiRequest(`${BASE}/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
    }),

    cancelBill: (id) => apiRequest(`${BASE}/${id}/cancel`, {
        method: "POST"
    })
};
