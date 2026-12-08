import { apiRequest } from "./apiClient";

export const adminUsersService = {
    getUsers: ({ role = "All", isActive = "", search = "" } = {}) => {
        const params = new URLSearchParams();
        if (role && role !== "All") params.set("role", role);
        if (isActive !== "") params.set("isActive", isActive);
        if (search.trim()) params.set("search", search.trim());
        const qs = params.toString();
        return apiRequest(`/api/admin/users${qs ? `?${qs}` : ""}`);
    },

    updateUserStatus: (id, isActive) =>
        apiRequest(`/api/admin/users/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ isActive })
        }),

    createDispatcher: (payload) =>
        apiRequest("/api/admin/users/operations-dispatcher", {
            method: "POST",
            body: JSON.stringify(payload)
        }),

    createRecipient: (payload) =>
        apiRequest("/api/admin/recipients", {
            method: "POST",
            body: JSON.stringify(payload)
        }),

    getDrivers: () => apiRequest("/api/fleet/drivers"),

    getAuditLogs: (limit = 50) =>
        apiRequest(`/api/admin/users/audit-logs?limit=${limit}`)
};
