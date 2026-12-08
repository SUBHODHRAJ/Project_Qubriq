import { LOGISTICS_HUBS } from "../constants/hubs.js";

// Normalized 800x620 India logistics corridor coordinates for SVG visualization
export const HUB_GRAPH_NODES = {
    "DEL-ICD": { code: "DEL-ICD", name: "Delhi NCR ICD", short: "Delhi", region: "North", x: 325, y: 85, aliases: ["delhi", "ncr", "del"] },
    "JAI-HUB": { code: "JAI-HUB", name: "Jaipur Freight Hub", short: "Jaipur", region: "North", x: 255, y: 155, aliases: ["jaipur", "jai"] },
    "AMD-ICD": { code: "AMD-ICD", name: "Ahmedabad ICD", short: "Ahmedabad", region: "West", x: 155, y: 245, aliases: ["ahmedabad", "amd", "gujarat"] },
    "BOM-JNPT": { code: "BOM-JNPT", name: "Mumbai Nhava Sheva", short: "Mumbai", region: "West", x: 175, y: 345, aliases: ["mumbai", "nhava", "jnpt", "bom"] },
    "PNQ-HUB": { code: "PNQ-HUB", name: "Pune Chakan Hub", short: "Pune", region: "West", x: 235, y: 382, aliases: ["pune", "chakan", "pnq"] },
    "NAG-HUB": { code: "NAG-HUB", name: "Nagpur MIHAN Hub", short: "Nagpur", region: "Central", x: 405, y: 275, aliases: ["nagpur", "mihan", "nag"] },
    "CCU-HUB": { code: "CCU-HUB", name: "Kolkata Dock Hub", short: "Kolkata", region: "East", x: 655, y: 220, aliases: ["kolkata", "ccu", "dock"] },
    "VTZ-HUB": { code: "VTZ-HUB", name: "Visakhapatnam Port", short: "Vizag", region: "East", x: 545, y: 350, aliases: ["visakhapatnam", "vizag", "vtz"] },
    "HYD-ICD": { code: "HYD-ICD", name: "Hyderabad ICD", short: "Hyderabad", region: "South", x: 395, y: 392, aliases: ["hyderabad", "hyd"] },
    "BLR-ICD": { code: "BLR-ICD", name: "Bengaluru Whitefield ICD", short: "Bengaluru", region: "South", x: 350, y: 495, aliases: ["bengaluru", "bangalore", "whitefield", "blr"] },
    "MAA-HUB": { code: "MAA-HUB", name: "Chennai Port Hub", short: "Chennai", region: "South", x: 465, y: 498, aliases: ["chennai", "maa", "port"] },
    "CJB-HUB": { code: "CJB-HUB", name: "Coimbatore Logistics Park", short: "Coimbatore", region: "South", x: 325, y: 552, aliases: ["coimbatore", "cjb"] },
    "COK-HUB": { code: "COK-HUB", name: "Kochi Port Terminal", short: "Kochi", region: "South", x: 258, y: 578, aliases: ["kochi", "cochin", "cok"] }
};

export const HUB_CORRIDORS = [
    { id: "DEL-JAI", from: "DEL-ICD", to: "JAI-HUB", distanceKm: 280, baseHours: 5.0, highway: "NH-48" },
    { id: "DEL-NAG", from: "DEL-ICD", to: "NAG-HUB", distanceKm: 1080, baseHours: 19.0, highway: "NH-44" },
    { id: "DEL-CCU", from: "DEL-ICD", to: "CCU-HUB", distanceKm: 1500, baseHours: 26.0, highway: "NH-19" },
    { id: "JAI-AMD", from: "JAI-HUB", to: "AMD-ICD", distanceKm: 660, baseHours: 12.0, highway: "NH-48" },
    { id: "JAI-NAG", from: "JAI-HUB", to: "NAG-HUB", distanceKm: 870, baseHours: 15.5, highway: "NH-52" },
    { id: "AMD-BOM", from: "AMD-ICD", to: "BOM-JNPT", distanceKm: 530, baseHours: 9.5, highway: "NH-48" },
    { id: "BOM-PNQ", from: "BOM-JNPT", to: "PNQ-HUB", distanceKm: 150, baseHours: 3.0, highway: "Expy" },
    { id: "BOM-NAG", from: "BOM-JNPT", to: "NAG-HUB", distanceKm: 820, baseHours: 14.5, highway: "Samruddhi" },
    { id: "PNQ-HYD", from: "PNQ-HUB", to: "HYD-ICD", distanceKm: 560, baseHours: 10.0, highway: "NH-65" },
    { id: "PNQ-BLR", from: "PNQ-HUB", to: "BLR-ICD", distanceKm: 840, baseHours: 15.0, highway: "NH-48" },
    { id: "NAG-CCU", from: "NAG-HUB", to: "CCU-HUB", distanceKm: 1120, baseHours: 20.0, highway: "NH-53" },
    { id: "NAG-VTZ", from: "NAG-HUB", to: "VTZ-HUB", distanceKm: 760, baseHours: 13.5, highway: "NH-30" },
    { id: "NAG-HYD", from: "NAG-HUB", to: "HYD-ICD", distanceKm: 500, baseHours: 9.0, highway: "NH-44" },
    { id: "CCU-VTZ", from: "CCU-HUB", to: "VTZ-HUB", distanceKm: 880, baseHours: 15.5, highway: "NH-16" },
    { id: "VTZ-HYD", from: "VTZ-HUB", to: "HYD-ICD", distanceKm: 620, baseHours: 11.0, highway: "NH-65" },
    { id: "VTZ-MAA", from: "VTZ-HUB", to: "MAA-HUB", distanceKm: 790, baseHours: 14.0, highway: "NH-16" },
    { id: "HYD-MAA", from: "HYD-ICD", to: "MAA-HUB", distanceKm: 630, baseHours: 11.2, highway: "NH-16" },
    { id: "HYD-BLR", from: "HYD-ICD", to: "BLR-ICD", distanceKm: 570, baseHours: 10.0, highway: "NH-44" },
    { id: "BLR-MAA", from: "BLR-ICD", to: "MAA-HUB", distanceKm: 350, baseHours: 6.5, highway: "NH-48" },
    { id: "BLR-CJB", from: "BLR-ICD", to: "CJB-HUB", distanceKm: 365, baseHours: 7.0, highway: "NH-44" },
    { id: "MAA-CJB", from: "MAA-HUB", to: "CJB-HUB", distanceKm: 500, baseHours: 9.0, highway: "NH-48" },
    { id: "CJB-COK", from: "CJB-HUB", to: "COK-HUB", distanceKm: 190, baseHours: 4.0, highway: "NH-544" }
];

export const EDGE_STATE_CONFIG = {
    open: { label: "Operational", multiplier: 1, blocked: false, color: "#94a3b8" },
    congested: { label: "Roadworks / Congested (+45%)", multiplier: 1.45, blocked: false, color: "#f59e0b" },
    weather: { label: "Severe Weather (+75%)", multiplier: 1.75, blocked: false, color: "#ea580c" },
    closed: { label: "Closed / Blocked", multiplier: Infinity, blocked: true, color: "#dc2626" }
};

export const HUB_STATE_CONFIG = {
    open: { label: "Operational", dwellHours: 0, blocked: false },
    congested: { label: "Hub Bottleneck (+3h dwell)", dwellHours: 3.0, blocked: false },
    closed: { label: "Hub Closed", dwellHours: Infinity, blocked: true }
};

export function resolveHubCode(text) {
    const raw = String(text || "").trim().toLowerCase();
    if (!raw) return null;

    for (const hub of LOGISTICS_HUBS) {
        if (hub.code.toLowerCase() === raw || hub.name.toLowerCase() === raw) {
            return hub.code;
        }
    }

    for (const node of Object.values(HUB_GRAPH_NODES)) {
        if (node.aliases.some(alias => raw.includes(alias))) {
            return node.code;
        }
    }
    return null;
}

/**
 * Shortest weighted path using Dijkstra's algorithm on HUB_CORRIDORS.
 * edgeStates: Record<edgeId, "open" | "congested" | "weather" | "closed">
 * hubStates: Record<hubCode, "open" | "congested" | "closed">
 */
export function findBestHubRoute(fromCode, toCode, edgeStates = {}, hubStates = {}) {
    if (!fromCode || !toCode || !HUB_GRAPH_NODES[fromCode] || !HUB_GRAPH_NODES[toCode]) {
        return { feasible: false, path: [], legs: [], totalDistanceKm: 0, totalHours: 0, reason: "Select valid origin and destination hubs." };
    }

    if (fromCode === toCode) {
        return { feasible: true, path: [fromCode], legs: [], totalDistanceKm: 0, totalHours: 0 };
    }

    if ((hubStates[fromCode] || "open") === "closed" || (hubStates[toCode] || "open") === "closed") {
        return {
            feasible: false,
            path: [],
            legs: [],
            totalDistanceKm: 0,
            totalHours: 0,
            reason: (hubStates[fromCode] === "closed" ? `${fromCode} origin hub is closed.` : `${toCode} destination hub is closed.`)
        };
    }

    const adj = {};
    for (const code of Object.keys(HUB_GRAPH_NODES)) adj[code] = [];
    for (const edge of HUB_CORRIDORS) {
        const stateKey = edgeStates[edge.id] || "open";
        const cfg = EDGE_STATE_CONFIG[stateKey] || EDGE_STATE_CONFIG.open;
        if (cfg.blocked) continue;
        adj[edge.from].push({ to: edge.to, edge, multiplier: cfg.multiplier, stateKey });
        adj[edge.to].push({ to: edge.from, edge, multiplier: cfg.multiplier, stateKey });
    }

    const dist = {};
    const prev = {};
    const unvisited = new Set(Object.keys(HUB_GRAPH_NODES));

    for (const code of unvisited) dist[code] = Infinity;
    dist[fromCode] = 0;

    while (unvisited.size > 0) {
        let current = null;
        let best = Infinity;
        for (const code of unvisited) {
            if (dist[code] < best) {
                best = dist[code];
                current = code;
            }
        }
        if (current === null || best === Infinity) break;
        if (current === toCode) break;
        unvisited.delete(current);

        for (const neighbor of adj[current]) {
            if (!unvisited.has(neighbor.to)) continue;
            const targetHubState = hubStates[neighbor.to] || "open";
            const hubCfg = HUB_STATE_CONFIG[targetHubState] || HUB_STATE_CONFIG.open;
            if (hubCfg.blocked) continue;

            const dwell = neighbor.to === toCode ? 0 : hubCfg.dwellHours;
            const legHours = neighbor.edge.baseHours * neighbor.multiplier + dwell;
            const alt = dist[current] + legHours;
            if (alt < dist[neighbor.to]) {
                dist[neighbor.to] = alt;
                prev[neighbor.to] = {
                    from: current,
                    edge: neighbor.edge,
                    multiplier: neighbor.multiplier,
                    stateKey: neighbor.stateKey,
                    legHours: Number((neighbor.edge.baseHours * neighbor.multiplier).toFixed(1)),
                    dwellHours: dwell
                };
            }
        }
    }

    if (dist[toCode] === Infinity) {
        return {
            feasible: false,
            path: [],
            legs: [],
            totalDistanceKm: 0,
            totalHours: 0,
            reason: `All corridors between ${fromCode} and ${toCode} are blocked.`
        };
    }

    const path = [];
    const legs = [];
    let cursor = toCode;
    while (cursor) {
        path.unshift(cursor);
        const step = prev[cursor];
        if (!step) break;
        legs.unshift({
            edgeId: step.edge.id,
            from: step.from,
            to: cursor,
            highway: step.edge.highway,
            distanceKm: step.edge.distanceKm,
            baseHours: step.edge.baseHours,
            simulatedHours: step.legHours,
            dwellHours: step.dwellHours,
            stateKey: step.stateKey
        });
        cursor = step.from;
    }

    const totalDistanceKm = legs.reduce((s, l) => s + l.distanceKm, 0);
    const totalHours = Number(dist[toCode].toFixed(1));

    return { feasible: true, path, legs, totalDistanceKm, totalHours };
}

/**
 * Map live NetworkDisruptions records onto hubStates and edgeStates.
 */
export function buildDisruptionStatesFromIncidents(incidents = []) {
    const edgeStates = {};
    const hubStates = {};

    const activeIncidents = incidents.filter(inc =>
        ["active", "scheduled"].includes(String(inc.status || "").toLowerCase())
    );

    for (const inc of activeIncidents) {
        const text = `${inc.title || ""} ${inc.location || ""} ${inc.description || ""}`.toLowerCase();
        const type = String(inc.disruptionType || "").toLowerCase();
        const sev = String(inc.severity || "").toLowerCase();

        const isClosed = type === "roadclosure" || sev === "critical" || text.includes("closed") || text.includes("blocked");
        const isWeather = type === "weather";

        // Check if incident explicitly mentions 2 hubs (corridor) or 1 hub
        const matchedHubs = Object.values(HUB_GRAPH_NODES)
            .filter(node => node.aliases.some(a => text.includes(a)))
            .map(node => node.code);

        if (matchedHubs.length >= 2) {
            const setA = new Set(matchedHubs);
            for (const edge of HUB_CORRIDORS) {
                if (setA.has(edge.from) && setA.has(edge.to)) {
                    edgeStates[edge.id] = isClosed ? "closed" : isWeather ? "weather" : "congested";
                }
            }
        } else if (matchedHubs.length === 1) {
            const code = matchedHubs[0];
            hubStates[code] = isClosed ? "closed" : "congested";
        }
    }

    return { edgeStates, hubStates, activeCount: activeIncidents.length };
}

export function evaluateShipmentSimulation(shipment, edgeStates, hubStates) {
    const originCode = resolveHubCode(shipment.origin);
    const destCode = resolveHubCode(shipment.destination);

    if (!originCode || !destCode) {
        return {
            originCode,
            destCode,
            baseline: null,
            simulated: null,
            transitStatus: "Unmapped",
            delayHours: 0,
            extraKm: 0,
            simulatedRiskScore: shipment.riskScore ?? 0,
            simulatedRiskLevel: shipment.riskLevel || "Low"
        };
    }

    const baseline = findBestHubRoute(originCode, destCode, {}, {});
    const simulated = findBestHubRoute(originCode, destCode, edgeStates, hubStates);

    if (!simulated.feasible) {
        return {
            originCode,
            destCode,
            baseline,
            simulated,
            transitStatus: "Blocked",
            delayHours: null,
            extraKm: null,
            simulatedRiskScore: 100,
            simulatedRiskLevel: "Critical"
        };
    }

    const samePath = baseline.path.join("->") === simulated.path.join("->");
    const delayHours = Number((simulated.totalHours - baseline.totalHours).toFixed(1));
    const extraKm = simulated.totalDistanceKm - baseline.totalDistanceKm;

    let transitStatus = "On Baseline";
    if (!samePath) transitStatus = "Rerouted";
    else if (delayHours > 0.2) transitStatus = "Delayed";

    const addedRisk = !samePath ? 25 : delayHours >= 4 ? 30 : delayHours > 0 ? 15 : 0;
    const simulatedRiskScore = Math.min(100, (shipment.riskScore || 0) + addedRisk);
    const simulatedRiskLevel =
        simulatedRiskScore >= 60 ? "Critical" :
            simulatedRiskScore >= 40 ? "High" :
                simulatedRiskScore >= 20 ? "Medium" : "Low";

    return {
        originCode,
        destCode,
        baseline,
        simulated,
        transitStatus,
        delayHours,
        extraKm,
        simulatedRiskScore,
        simulatedRiskLevel
    };
}

export function findTimeOptimizedAndAlternateRoute(fromCode, toCode) {
    const fastest = findBestHubRoute(fromCode, toCode, {}, {});
    if (!fastest.feasible || fastest.legs.length === 0) {
        return { fastest, alternate: null, timeSavedHours: 0 };
    }

    let bestAlternate = null;
    for (const leg of fastest.legs) {
        const candidate = findBestHubRoute(fromCode, toCode, { [leg.edgeId]: "closed" }, {});
        if (candidate.feasible && candidate.path.join("->") !== fastest.path.join("->")) {
            if (!bestAlternate || candidate.totalHours < bestAlternate.totalHours) {
                bestAlternate = candidate;
            }
        }
    }

    const timeSavedHours = bestAlternate
        ? Number((bestAlternate.totalHours - fastest.totalHours).toFixed(1))
        : 0;

    return { fastest, alternate: bestAlternate, timeSavedHours };
}
