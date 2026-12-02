import { loadOptimizationService } from "./loadOptimizationService";
import { predictiveService } from "./predictiveService";

const SAVED_RUNS_STORAGE_KEY = "qubriq_saved_load_runs";
const ROUTE_PLANS_STORAGE_KEY = "qubriq_approved_route_plans";

const HUB_COORDS = {
    mumbai: { name: "Mumbai", lat: 19.076, lng: 72.8777 },
    pune: { name: "Pune", lat: 18.5204, lng: 73.8567 },
    hyderabad: { name: "Hyderabad", lat: 17.385, lng: 78.4867 },
    bengaluru: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    banglore: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    bangalore: { name: "Bengaluru", lat: 12.9716, lng: 77.5946 },
    chennai: { name: "Chennai", lat: 13.0827, lng: 80.2707 },
    coimbatore: { name: "Coimbatore", lat: 11.0168, lng: 76.9558 },
    kochi: { name: "Kochi", lat: 9.9312, lng: 76.2673 },
    madurai: { name: "Madurai", lat: 9.9252, lng: 78.1198 },
    trichy: { name: "Trichy", lat: 10.7905, lng: 78.7047 },
    salem: { name: "Salem", lat: 11.6643, lng: 78.146 }
};

function normalizeHubKey(name) {
    return (name || "").trim().toLowerCase();
}

function getHubCoord(name) {
    const key = normalizeHubKey(name);
    if (HUB_COORDS[key]) return HUB_COORDS[key];
    return { name: (name || "Hub").trim(), lat: 14.5, lng: 78.0 };
}

function haversineKm(a, b) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h =
        sinLat * sinLat +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
    const straightKm = 2 * R * Math.asin(Math.sqrt(h));
    return Math.max(45, Math.round(straightKm * 1.24));
}

function readJsonStorage(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJsonStorage(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage limits
    }
}

function orderIntermediateStops(originName, stopNames, finalDestName) {
    const origin = getHubCoord(originName);
    const finalDest = getHubCoord(finalDestName);
    const uniqueOthers = Array.from(
        new Set(
            stopNames
                .map((s) => (s || "").trim())
                .filter(
                    (s) =>
                        s &&
                        normalizeHubKey(s) !== normalizeHubKey(originName) &&
                        normalizeHubKey(s) !== normalizeHubKey(finalDestName)
                )
        )
    );

    uniqueOthers.sort(
        (a, b) =>
            haversineKm(origin, getHubCoord(a)) -
            haversineKm(origin, getHubCoord(b))
    );

    return [origin.name, ...uniqueOthers, finalDest.name];
}

function computeEWayBillValidityHours(distanceKm) {
    // Standard Indian GST E-Way Bill rule: 1 day (24h) per 200 km or part thereof
    const slabs = Math.max(1, Math.ceil(distanceKm / 200));
    return slabs * 24;
}

async function fetchMapboxGeometry(orderedCoords) {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    if (!token || orderedCoords.length < 2) return null;

    try {
        const coordsParam = orderedCoords
            .map((c) => `${c.lng},${c.lat}`)
            .join(";");
        const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coordsParam}?geometries=geojson&overview=full&alternatives=true&access_token=${token}`;
        const res = await fetch(url);
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

export const routeService = {
    async getPlanningWorkspace() {
        const [assignmentsRaw, predictiveDash] = await Promise.all([
            loadOptimizationService.getAssignedShipments().catch(() => []),
            predictiveService.getDashboard().catch(() => null)
        ]);

        const assignments = Array.isArray(assignmentsRaw) ? assignmentsRaw : [];
        const localRunsMap = readJsonStorage(SAVED_RUNS_STORAGE_KEY, {});
        const approvedPlansMap = readJsonStorage(ROUTE_PLANS_STORAGE_KEY, {});
        const routeRisks = predictiveDash?.routeRisks || [];

        const enriched = await Promise.all(
            assignments.map(async (a) => {
                const key = `${a.shipmentId}:${a.vehicleId}`;
                const localRuns = Array.isArray(localRunsMap[String(a.shipmentId)])
                    ? localRunsMap[String(a.shipmentId)]
                    : [];

                let backendRuns = [];
                if (localRuns.length === 0) {
                    const apiRuns = await loadOptimizationService
                        .getShipmentRuns(a.shipmentId)
                        .catch(() => []);
                    backendRuns = Array.isArray(apiRuns) ? apiRuns : [];
                }

                const latestLoadRun = localRuns[0] || backendRuns[0] || null;
                const savedRoutePlan = approvedPlansMap[key] || null;

                return {
                    ...a,
                    assignmentKey: key,
                    hasCompletedLoadOptimization: Boolean(latestLoadRun),
                    latestLoadRun,
                    savedRoutePlan
                };
            })
        );

        return {
            assignments: enriched,
            routeRisks
        };
    },

    async generateRouteOptions(assignment, routeRisks = [], options = {}) {
        const { avoidCongestedSegments = false } = options;
        const loadRun = assignment.latestLoadRun;
        if (!loadRun) {
            throw new Error(
                "Complete and save a 3D Load Optimization run for this vehicle before planning routes."
            );
        }

        const rawStops = Array.isArray(loadRun.stops) && loadRun.stops.length > 0
            ? loadRun.stops
            : [assignment.destination];

        const orderedHubs = orderIntermediateStops(
            assignment.origin,
            rawStops,
            assignment.destination
        );
        const orderedCoords = orderedHubs.map(getHubCoord);

        const riskLookup = {};
        routeRisks.forEach((r) => {
            riskLookup[(r.lane || "").toLowerCase()] = r;
        });

        const mapboxData = await fetchMapboxGeometry(orderedCoords);

        const buildCandidate = (variant) => {
            const isAlt = variant === "alternate";
            const distanceMultiplier = isAlt ? 1.11 : 1.0;
            const speedKmh = isAlt ? 54 : 58;

            const legs = [];
            let cumulativeMinutes = 0;
            let totalDistanceKm = 0;
            const startTime = Date.now();

            for (let i = 0; i < orderedHubs.length - 1; i++) {
                const fromHub = orderedHubs[i];
                const toHub = orderedHubs[i + 1];
                const distKm = Math.round(
                    haversineKm(getHubCoord(fromHub), getHubCoord(toHub)) *
                        distanceMultiplier
                );
                const durationMinutes = Math.round((distKm / speedKmh) * 60);

                const laneKey = `${fromHub} → ${toHub}`.toLowerCase();
                const laneRisk = riskLookup[laneKey];
                const baseLateRate = laneRisk ? Number(laneRisk.lateRatePercent || 22) : 20;
                const effectiveRiskRate = isAlt
                    ? Math.max(8, Math.round(baseLateRate * 0.65))
                    : baseLateRate;

                cumulativeMinutes += durationMinutes;
                totalDistanceKm += distKm;

                const matchingBookings = (loadRun.bookings || []).filter(
                    (b) =>
                        normalizeHubKey(b.destination) === normalizeHubKey(toHub)
                );

                legs.push({
                    sequence: i + 1,
                    fromHub,
                    toHub,
                    distanceKm: distKm,
                    durationMinutes,
                    etaUtc: new Date(
                        startTime + cumulativeMinutes * 60000
                    ).toISOString(),
                    riskPercent: effectiveRiskRate,
                    riskLevel:
                        effectiveRiskRate >= 35
                            ? "High"
                            : effectiveRiskRate >= 22
                            ? "Medium"
                            : "Low",
                    dropOffBookings:
                        matchingBookings.length > 0
                            ? matchingBookings.map((b) => b.bookingId)
                            : i === orderedHubs.length - 2
                            ? [assignment.trackingNumber]
                            : []
                });
            }

            const ewayValidHours = computeEWayBillValidityHours(totalDistanceKm);
            const transitHours = Number((cumulativeMinutes / 60).toFixed(1));
            const ewayCompliant = transitHours <= ewayValidHours;

            const promisedMs = assignment.expectedDeliveryUtc
                ? new Date(assignment.expectedDeliveryUtc).getTime()
                : null;
            const finalEtaMs = startTime + cumulativeMinutes * 60000;
            const slaCompliant = promisedMs ? finalEtaMs <= promisedMs : true;

            const warnings = [];
            if (!slaCompliant) {
                warnings.push(
                    "Projected arrival exceeds promised delivery window; consider high-priority corridor dispatch."
                );
            }
            if (!ewayCompliant) {
                warnings.push(
                    `Transit duration (${transitHours}h) approaches E-Way Bill slab limit (${ewayValidHours}h).`
                );
            }
            if (!isAlt && legs.some((l) => l.riskLevel === "High")) {
                warnings.push(
                    "Primary highway corridor carries elevated historical delay risk; compare Alternate Bypass route."
                );
            }

            const mbRoute =
                mapboxData?.routes?.[isAlt && mapboxData.routes[1] ? 1 : 0] ||
                null;

            return {
                id: isAlt ? "ALT-CORRIDOR" : "PRIMARY-NH",
                label: isAlt
                    ? "Alternate Low-Risk Corridor (Bypass)"
                    : "Primary Express Highway Corridor",
                tag: isAlt ? "Lowest Disruption Risk" : "Fastest Direct Path",
                recommended: avoidCongestedSegments ? isAlt : !isAlt,
                orderedHubs,
                coords: orderedCoords,
                geometry: mbRoute?.geometry || null,
                totalDistanceKm: mbRoute?.distance
                    ? Math.round(mbRoute.distance / 1000)
                    : totalDistanceKm,
                totalDurationMinutes: mbRoute?.duration
                    ? Math.round(mbRoute.duration / 60)
                    : cumulativeMinutes,
                estimatedFuelCostInr: Math.round(totalDistanceKm * 18.5),
                ewayValidHours,
                ewayCompliant,
                slaCompliant,
                isFeasible: ewayCompliant && slaCompliant,
                warnings,
                legs
            };
        };

        return [buildCandidate("primary"), buildCandidate("alternate")];
    },

    approveRoutePlan(assignment, selectedRoute, status = "Approved") {
        const map = readJsonStorage(ROUTE_PLANS_STORAGE_KEY, {});
        const record = {
            routeId: `RT-${Date.now().toString().slice(-6)}`,
            assignmentKey: assignment.assignmentKey,
            shipmentId: assignment.shipmentId,
            vehicleId: assignment.vehicleId,
            registrationNumber: assignment.registrationNumber,
            trackingNumber: assignment.trackingNumber,
            status,
            approvedAtUtc: new Date().toISOString(),
            loadRunId: assignment.latestLoadRun?.id || null,
            loadedWeightKg: assignment.latestLoadRun?.totalWeightKg || 0,
            consolidatedBookings: assignment.latestLoadRun?.bookings || [],
            route: selectedRoute
        };
        map[assignment.assignmentKey] = record;
        writeJsonStorage(ROUTE_PLANS_STORAGE_KEY, map);
        return record;
    }
};