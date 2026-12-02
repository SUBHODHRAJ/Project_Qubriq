import * as apiModule from './apiClient';

const API_BASE = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:5066';

function getToken() {
  for (const key of ['token', 'qubriq_token', 'accessToken', 'jwt']) {
    const val = localStorage.getItem(key) || sessionStorage.getItem(key);
    if (val) return val;
  }
  return '';
}

async function request(path, options = {}) {
  const cleanPath = path.startsWith('/api') ? path : `/api${path}`;
  const client = apiModule.default || apiModule.apiClient || apiModule.api || apiModule.httpClient;

  // If apiClient is a custom fetch helper function (e.g., export async function apiRequest(path, opts))
  const fnExport = Object.values(apiModule).find((v) => typeof v === 'function');
  if (fnExport && !client?.get) {
    return await fnExport(cleanPath, options);
  }

  // Fallback direct authenticated fetch to ASP.NET Core backend
  const isForm = options.body instanceof FormData;
  const token = getToken();
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${cleanPath}`, { ...options, headers });
  if (!response.ok) {
    let msg = `Request failed (${response.status})`;
    try {
      const errJson = await response.json();
      msg = errJson.message || errJson.title || msg;
    } catch {}
    throw new Error(msg);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

const complianceService = {
  getDashboard: () => request('/api/compliance/dashboard'),
  getShipments: ({ status, search } = {}) => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (search) qs.set('search', search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/compliance/shipments${suffix}`);
  },
  getAvailableShipments: () => request('/api/compliance/available-shipments'),
  syncShipments: () => request('/api/compliance/sync-shipments', { method: 'POST' }),
  getShipmentDetails: (shipmentId) => request(`/api/compliance/shipments/${shipmentId}`),
  evaluateShipment: (shipmentId) => request(`/api/compliance/shipments/${shipmentId}/evaluate`, { method: 'POST' }),
  registerEWayBill: (payload) =>
    request('/api/compliance/eway-bills', { method: 'POST', body: JSON.stringify(payload) }),
  verifyEWayBill: (id, payload) =>
    request(`/api/compliance/eway-bills/${id}/verify`, { method: 'POST', body: JSON.stringify(payload) }),
  cancelEWayBill: (id, reason) =>
    request(`/api/compliance/eway-bills/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  uploadDocument: (formData) =>
    request('/api/compliance/documents', { method: 'POST', body: formData }),
  verifyDocument: (id, payload) =>
    request(`/api/compliance/documents/${id}/verify`, { method: 'POST', body: JSON.stringify(payload) }),
  getAlerts: () => request('/api/compliance/alerts'),
  acknowledgeAlert: (id) => request(`/api/compliance/alerts/${id}/acknowledge`, { method: 'PATCH' }),
  getAuditLogs: () => request('/api/compliance/audit-logs'),
};

export default complianceService;

