import { apiRequest } from "./apiClient";

const BASE = "/api/route-planning";

export const routePlanningService = {
    getAll: () => apiRequest(BASE),

    getPlans: () => apiRequest(BASE),

    getPlan: (id) => apiRequest(`${BASE}/${id}`),

    createPlan: (data) => apiRequest(BASE, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    updatePlan: (id, data) => apiRequest(`${BASE}/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
    }),

    updateStatus: (id, status) => apiRequest(`${BASE}/${id}/status`, {
        method: "POST",
        body: JSON.stringify({ status })
    }),

    getShipments: () => apiRequest("/api/operations/shipments"),

    getAssignments: () => apiRequest("/api/fleet/assignments")
};
