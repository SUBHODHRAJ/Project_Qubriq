const HUB_COORDS = {
    mumbai: { name: "Mumbai", lat: 19.076, lng: 72.8777 },
    pune: { name: "Pune", lat: 18.5204, lng: 73.8567 },
    hyderabad: { name: "Hyderabad", lat: 17.385, lng: 78.4867 },
    bengaluru: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    banglore: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    bangalore: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    chennai: { name: "Chennai", lat: 13.0827, lng: 80.2707 },
    salem: { name: "Salem", lat: 11.6643, lng: 78.146 },
    trichy: { name: "Trichy", lat: 10.7905, lng: 78.7047 },
    madurai: { name: "Madurai", lat: 9.9252, lng: 78.1198 },
    coimbatore: { name: "Coimbatore", lat: 11.0168, lng: 76.9558 },
    kochi: { name: "Kochi", lat: 9.9312, lng: 76.2673 }
};

export const CONSOLIDATED_ASSIGNMENTS_KEY = "qubriq_consolidated_assignments";

export function normalizeHub(name) {
    const key = (name || "").trim().toLowerCase();
    return HUB_COORDS[key]?.name || (name || "").trim();
}

export function getHubCoord(name) {
    const key = (name || "").trim().toLowerCase();
    return HUB_COORDS[key] || { name: normalizeHub(name), lat: 14.5, lng: 78.0 };
}

export function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h =
        sinLat * sinLat +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
    return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.24);
}

export function evaluateCorridorMatch(trunkOrigin, trunkDest, bookingOrigin, bookingDest) {
    const tOrig = normalizeHub(trunkOrigin);
    const tDest = normalizeHub(trunkDest);
    const bOrig = normalizeHub(bookingOrigin);
    const bDest = normalizeHub(bookingDest);

    if (!tOrig || !tDest || !bDest) {
        return { matched: false, matchType: null, detourKm: Infinity };
    }

    if (
        tOrig.toLowerCase() === bOrig.toLowerCase() &&
        tDest.toLowerCase() === bDest.toLowerCase()
    ) {
        return { matched: true, matchType: "Exact Destination", detourKm: 0 };
    }

    const cTOrig = getHubCoord(tOrig);
    const cTDest = getHubCoord(tDest);
    const cBOrig = bOrig ? getHubCoord(bOrig) : cTOrig;
    const cBDest = getHubCoord(bDest);

    const directKm = Math.max(50, haversineKm(cTOrig, cTDest));
    const viaWaypointsKm =
        haversineKm(cTOrig, cBOrig) +
        haversineKm(cBOrig, cBDest) +
        haversineKm(cBDest, cTDest);

    const detourKm = Math.max(0, viaWaypointsKm - directKm);
    const maxAllowedDetour = Math.max(120, Math.round(directKm * 0.25));

    const forwardProgress =
        haversineKm(cTOrig, cBOrig) <= haversineKm(cTOrig, cBDest) &&
        haversineKm(cTOrig, cBDest) <= directKm + maxAllowedDetour;

    if (forwardProgress && detourKm <= maxAllowedDetour) {
        return {
            matched: true,
            matchType:
                tDest.toLowerCase() === bDest.toLowerCase()
                    ? "Exact Destination"
                    : "En-Route Corridor",
            detourKm
        };
    }

    return { matched: false, matchType: null, detourKm };
}

export function getOrderedCorridorStops(trunkOrigin, stopList, trunkDest) {
    const cOrig = getHubCoord(trunkOrigin);
    const finalName = normalizeHub(trunkDest);
    const originName = normalizeHub(trunkOrigin);

    const unique = Array.from(
        new Set(
            stopList
                .map((s) => normalizeHub(s))
                .filter(
                    (s) =>
                        s &&
                        s.toLowerCase() !== originName.toLowerCase() &&
                        s.toLowerCase() !== finalName.toLowerCase()
                )
        )
    );

    unique.sort(
        (a, b) =>
            haversineKm(cOrig, getHubCoord(a)) -
            haversineKm(cOrig, getHubCoord(b))
    );

    return [...unique, finalName].filter(Boolean);
}

export function readConsolidatedAssignments() {
    try {
        const raw = window.localStorage.getItem(CONSOLIDATED_ASSIGNMENTS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

export function saveConsolidatedAssignment(bookingId, meta) {
    if (!bookingId) return readConsolidatedAssignments();
    try {
        const map = readConsolidatedAssignments();
        map[bookingId] = {
            ...meta,
            bookingId,
            consolidatedAtUtc: new Date().toISOString()
        };
        window.localStorage.setItem(CONSOLIDATED_ASSIGNMENTS_KEY, JSON.stringify(map));
        return map;
    } catch {
        return readConsolidatedAssignments();
    }
}

export function removeConsolidatedAssignment(bookingId) {
    if (!bookingId) return;
    try {
        const map = readConsolidatedAssignments();
        delete map[bookingId];
        window.localStorage.setItem(CONSOLIDATED_ASSIGNMENTS_KEY, JSON.stringify(map));
    } catch {
        // Ignore storage errors
    }
}