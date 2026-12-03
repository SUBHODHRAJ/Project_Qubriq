import { apiRequest } from "./apiClient";

const BASE = "/api/analytics";

export const analyticsService = {
    getOverview: () => apiRequest(`${BASE}/overview`)
};
