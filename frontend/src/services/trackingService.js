import { routeService } from "./routeService";
import { readConsolidatedAssignments } from "../utils/corridorMatcher";

const ROUTE_PLANS_STORAGE_KEY = "qubriq_approved_route_plans";
const TRACKING_STATE_STORAGE_KEY = "qubriq_live_tracking_state";

function readStorage(key, fallback) {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage limits
    }
}

function interpolateCoord(start, end, ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    return {
        lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(5)),
        lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(5))
    };
}

function buildInitialTrackingState(plan) {
    const route = plan.route;
    const originCoord = route.coords?.[0] || { lat: 19.076, lng: 72.8777 };
    const bookings = plan.consolidatedBookings?.length
        ? plan.consolidatedBookings
        : [
              {
                  bookingId: plan.trackingNumber,
                  destination: route.orderedHubs?.[route.orderedHubs.length - 1] || "",
                  weightKg: plan.loadedWeightKg || 0,
                  priority: "Normal"
              }
          ];

    const bookingStatuses = {};
    bookings.forEach((b) => {
        bookingStatuses[b.bookingId] = {
            bookingId: b.bookingId,
            destination: b.destination,
            weightKg: b.weightKg,
            status: "In Transit",
            deliveredAtUtc: null
        };
    });

    return {
        routeId: plan.routeId,
        assignmentKey: plan.assignmentKey,
        registrationNumber: plan.registrationNumber,
        trackingNumber: plan.trackingNumber,
        currentLegIndex: 0,
        legProgressPercent: 12,
        speedKmh: 58,
        corridorStatus: "On Schedule",
        delayMinutes: 0,
        currentCoord: originCoord,
        bookingStatuses,
        events: [
            {
                id: `EVT-${Date.now()}-1`,
                type: "Dispatched",
                hub: route.orderedHubs?.[0] || "Origin Hub",
                message: `Vehicle ${plan.registrationNumber} dispatched on ${route.label} (${plan.routeId}).`,
                timestampUtc: plan.approvedAtUtc || new Date().toISOString()
            },
            {
                id: `EVT-${Date.now()}-2`,
                type: "InTransit",
                hub: `${route.legs?.[0]?.fromHub || "Origin"} → ${route.legs?.[0]?.toHub || "Stop 1"}`,
                message: `En route on Leg #1 with ${bookings.length} consolidated consignment${bookings.length === 1 ? "" : "s"}.`,
                timestampUtc: new Date().toISOString()
            }
        ]
    };
}

export const trackingService = {
    async getActiveTrips() {
        const workspace = await routeService.getPlanningWorkspace().catch(() => ({
            assignments: []
        }));
        const approvedMap = readStorage(ROUTE_PLANS_STORAGE_KEY, {});
        const stateMap = readStorage(TRACKING_STATE_STORAGE_KEY, {});
        const consolidatedMap = readConsolidatedAssignments();

        const plans = Object.values(approvedMap);
        let stateDirty = false;

        const trips = plans.map((plan) => {
            const matchedAssignment = workspace.assignments.find(
                (a) => a.assignmentKey === plan.assignmentKey
            );
            const driverName =
                matchedAssignment?.driverName ||
                Object.values(consolidatedMap).find(
                    (c) => c.registrationNumber === plan.registrationNumber
                )?.driverName ||
                "Assigned Driver";

            let live = stateMap[plan.routeId];
            if (!live) {
                live = buildInitialTrackingState(plan);
                stateMap[plan.routeId] = live;
                stateDirty = true;
            }

            return {
                plan,
                driverName,
                live
            };
        });

        if (stateDirty) {
            writeStorage(TRACKING_STATE_STORAGE_KEY, stateMap);
        }

        return trips;
    },

    advanceTelemetryStep(routeId, plan) {
        const stateMap = readStorage(TRACKING_STATE_STORAGE_KEY, {});
        const live = stateMap[routeId] || buildInitialTrackingState(plan);
        const legs = plan.route?.legs || [];
        const coords = plan.route?.coords || [];

        if (!legs.length || live.corridorStatus === "Completed") {
            return live;
        }

        let nextLegIdx = live.currentLegIndex;
        let nextProgress = live.legProgressPercent + 30;
        const events = [...live.events];
        const bookingStatuses = { ...live.bookingStatuses };
        let corridorStatus = live.delayMinutes > 0 ? "Delayed" : "On Schedule";
        let speedKmh = Math.floor(52 + Math.random() * 14);

        if (nextProgress >= 100) {
            const completedLeg = legs[nextLegIdx];
            const arrivedHub = completedLeg.toHub;

            events.unshift({
                id: `EVT-${Date.now()}-ARR`,
                type: "ArrivedAtHub",
                hub: arrivedHub,
                message: `Arrived at ${arrivedHub} Hub (Leg #${completedLeg.sequence} completed · ${completedLeg.distanceKm} km).`,
                timestampUtc: new Date().toISOString()
            });

            // Deliver any bookings destined for this hub
            Object.values(bookingStatuses).forEach((b) => {
                if (
                    b.status !== "Delivered" &&
                    (b.destination || "").trim().toLowerCase() ===
                        arrivedHub.trim().toLowerCase()
                ) {
                    bookingStatuses[b.bookingId] = {
                        ...b,
                        status: "Delivered",
                        deliveredAtUtc: new Date().toISOString()
                    };
                    events.unshift({
                        id: `EVT-${Date.now()}-POD-${b.bookingId}`,
                        type: "Delivered",
                        hub: arrivedHub,
                        message: `Consignment ${b.bookingId} (${b.weightKg} kg) unloaded & delivered at ${arrivedHub}.`,
                        timestampUtc: new Date().toISOString()
                    });
                }
            });

            if (nextLegIdx + 1 < legs.length) {
                nextLegIdx += 1;
                nextProgress = 10;
                const upcomingLeg = legs[nextLegIdx];
                events.unshift({
                    id: `EVT-${Date.now()}-DEP`,
                    type: "InTransit",
                    hub: `${upcomingLeg.fromHub} → ${upcomingLeg.toHub}`,
                    message: `Departed ${arrivedHub} toward ${upcomingLeg.toHub} (Leg #${upcomingLeg.sequence}).`,
                    timestampUtc: new Date().toISOString()
                });
            } else {
                nextProgress = 100;
                corridorStatus = "Completed";
                speedKmh = 0;
                Object.values(bookingStatuses).forEach((b) => {
                    if (b.status !== "Delivered") {
                        bookingStatuses[b.bookingId] = {
                            ...b,
                            status: "Delivered",
                            deliveredAtUtc: new Date().toISOString()
                        };
                    }
                });
                events.unshift({
                    id: `EVT-${Date.now()}-FIN`,
                    type: "Completed",
                    hub: arrivedHub,
                    message: `All legs completed. Trip ${routeId} closed at ${arrivedHub}.`,
                    timestampUtc: new Date().toISOString()
                });
            }
        } else {
            const activeLeg = legs[nextLegIdx];
            events.unshift({
                id: `EVT-${Date.now()}-GPS`,
                type: "Telemetry",
                hub: `${activeLeg.fromHub} → ${activeLeg.toHub}`,
                message: `GPS ping: ${nextProgress}% along ${activeLeg.fromHub} → ${activeLeg.toHub} at ${speedKmh} km/h.`,
                timestampUtc: new Date().toISOString()
            });
        }

        const startCoord = coords[nextLegIdx] || coords[0] || { lat: 19.076, lng: 72.8777 };
        const endCoord =
            coords[Math.min(nextLegIdx + 1, coords.length - 1)] || startCoord;
        const currentCoord = interpolateCoord(
            startCoord,
            endCoord,
            nextProgress / 100
        );

        const updated = {
            ...live,
            currentLegIndex: nextLegIdx,
            legProgressPercent: nextProgress,
            speedKmh,
            corridorStatus,
            currentCoord,
            bookingStatuses,
            events: events.slice(0, 30)
        };

        stateMap[routeId] = updated;
        writeStorage(TRACKING_STATE_STORAGE_KEY, stateMap);
        return updated;
    },

    reportTrafficDelay(routeId, plan, extraMinutes = 45) {
        const stateMap = readStorage(TRACKING_STATE_STORAGE_KEY, {});
        const live = stateMap[routeId] || buildInitialTrackingState(plan);
        const legs = plan.route?.legs || [];
        const activeLeg = legs[live.currentLegIndex] || legs[0];

        const updated = {
            ...live,
            corridorStatus: "Delayed",
            delayMinutes: (live.delayMinutes || 0) + extraMinutes,
            speedKmh: 24,
            events: [
                {
                    id: `EVT-${Date.now()}-DLY`,
                    type: "Delayed",
                    hub: activeLeg ? `${activeLeg.fromHub} → ${activeLeg.toHub}` : "Corridor",
                    message: `Corridor congestion alert (+${extraMinutes} mins variance). Alternate bypass reroute recommended.`,
                    timestampUtc: new Date().toISOString()
                },
                ...live.events
            ].slice(0, 30)
        };

        stateMap[routeId] = updated;
        writeStorage(TRACKING_STATE_STORAGE_KEY, stateMap);
        return updated;
    },

    resetTripSimulation(routeId, plan) {
        const stateMap = readStorage(TRACKING_STATE_STORAGE_KEY, {});
        const fresh = buildInitialTrackingState(plan);
        stateMap[routeId] = fresh;
        writeStorage(TRACKING_STATE_STORAGE_KEY, stateMap);
        return fresh;
    }
};