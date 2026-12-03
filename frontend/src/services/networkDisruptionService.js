import { apiRequest } from "./apiClient";

const BASE = "/api/network-disruptions";

export const networkDisruptionService = {
    getAll: (filters = {}) => {
        const query = new URLSearchParams();

        Object.entries(filters).forEach(([key, value]) => {
            if (value && value !== "All") query.set(key, value);
        });

        const suffix = query.toString();
        return apiRequest(suffix ? `${BASE}?${suffix}` : BASE);
    },

    getById: (id) => apiRequest(`${BASE}/${id}`),

    create: (data) => apiRequest(BASE, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    update: (id, data) => apiRequest(`${BASE}/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
    }),

    resolve: (id) => apiRequest(`${BASE}/${id}/resolve`, {
        method: "POST"
    })
};
