import { apiRequest } from "./apiClient";

const BASE_URL = "/api/bookings";
const SPECS_STORAGE_KEY = "qubriq_booking_specs";

function readSpecsCache() {
    try {
        const raw = window.localStorage.getItem(SPECS_STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function writeSpecsCache(trackingNumber, booking) {
    if (!trackingNumber) return;
    try {
        const cache = readSpecsCache();
        cache[trackingNumber] = {
            lengthCm: booking.lengthCm || null,
            widthCm: booking.widthCm || null,
            heightCm: booking.heightCm || null,
            packageCount: booking.packageCount || null,
            totalWeightKg: booking.totalWeightKg || null,
            isFragile: Boolean(booking.isFragile)
        };
        window.localStorage.setItem(SPECS_STORAGE_KEY, JSON.stringify(cache));
    } catch {
        // Ignore storage quota errors
    }
}

export const bookingService = {
    getAll(search = "", status = "") {
        const params = new URLSearchParams();

        if (search.trim()) {
            params.set("search", search.trim());
        }

        if (status && status !== "All") {
            params.set("status", status);
        }

        const query = params.toString();

        return apiRequest(`${BASE_URL}${query ? `?${query}` : ""}`);
    },

    getCustomers() {
        return apiRequest(`${BASE_URL}/customers`);
    },

    getCachedSpecs() {
        return readSpecsCache();
    },

    async create(booking) {
        const result = await apiRequest(BASE_URL, {
            method: "POST",
            body: JSON.stringify(booking)
        });
        if (result?.trackingNumber) {
            writeSpecsCache(result.trackingNumber, booking);
        }
        return result;
    }
};