import { apiRequest } from "./apiClient";

const BASE = "/api/finance";

export const financeService = {
    getSummary: () => apiRequest(`${BASE}/summary`),

    getCustomers: () => apiRequest(`${BASE}/customers`),

    getInvoices: (status = "", search = "") => {
        const params = new URLSearchParams();
        if (status) params.set("status", status);
        if (search) params.set("search", search);

        return apiRequest(`${BASE}/invoices?${params.toString()}`);
    },

    getInvoice: id => apiRequest(`${BASE}/invoices/${id}`),

    createInvoice: data => apiRequest(`${BASE}/invoices`, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    updateInvoice: (id, data) => apiRequest(`${BASE}/invoices/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
    }),

    issueInvoice: id => apiRequest(`${BASE}/invoices/${id}/issue`, {
        method: "POST"
    }),

    cancelInvoice: id => apiRequest(`${BASE}/invoices/${id}/cancel`, {
        method: "POST"
    }),

    recordPayment: (id, data) => apiRequest(`${BASE}/invoices/${id}/payments`, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    voidPayment: id => apiRequest(`${BASE}/payments/${id}/void`, {
        method: "POST"
    }),

    getExpenses: category => {
        const params = new URLSearchParams();
        if (category) params.set("category", category);

        return apiRequest(`${BASE}/expenses?${params.toString()}`);
    },

    createExpense: data => apiRequest(`${BASE}/expenses`, {
        method: "POST",
        body: JSON.stringify(data)
    }),

    updateExpense: (id, data) => apiRequest(`${BASE}/expenses/${id}`, {
        method: "PUT",
        body: JSON.stringify(data)
    })
};
