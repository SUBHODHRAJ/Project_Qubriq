import { apiRequest } from "./apiClient";

const BASE = "/api/support/conversations";

export const supportService = {
    getAll: (status = "All", search = "") =>
        apiRequest(`${BASE}?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`),

    getById: (id) => apiRequest(`${BASE}/${id}`),

    getStaff: () => apiRequest(`${BASE}/staff`),

    create: (data) => apiRequest(BASE, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    assign: (id, assignedToUserId) => apiRequest(`${BASE}/${id}/assign`, {
        method: "PUT",
        body: JSON.stringify({ assignedToUserId })
    }),

    addDraft: (id, content) => apiRequest(`${BASE}/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ content })
    }),

    updateStatus: (id, status) => apiRequest(`${BASE}/${id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status })
    })
};
