import { useCallback, useEffect, useMemo, useState } from "react";
import { Play, Pause, RotateCcw, RefreshCw, Zap } from "lucide-react";
import { LOGISTICS_HUBS } from "../constants/hubs";
import { predictiveService } from "../services/predictiveService";
import { networkDisruptionService } from "../services/networkDisruptionService";
import {
    HUB_GRAPH_NODES,
    HUB_CORRIDORS,
    EDGE_STATE_CONFIG,
    HUB_STATE_CONFIG,
    resolveHubCode,
    findBestHubRoute,
    buildDisruptionStatesFromIncidents,
    evaluateShipmentSimulation
} from "../utils/hubGraphSimulation";
import "../styles/dashboard.css";
import "../styles/intelli-simulation.css";

const EDGE_CYCLE = ["open", "congested", "weather", "closed"];
const HUB_CYCLE = ["open", "congested", "closed"];

const DISRUPTION_OPTIONS = [
    { key: "closed", label: "Road Closed (Blocked)" },
    { key: "congested", label: "Roadworks (+45%)" },
    { key: "weather", label: "Severe Weather (+75%)" },
    { key: "open", label: "Operational (Open)" }
];

const EMPTY_INCIDENT_FORM = {
    title: "",
    disruptionType: "RoadClosure",
    location: "",
    severity: "High",
    description: ""
};

function badgeClass(value) {
    return String(value || "normal").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function formatHours(hours) {
    if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
    const whole = Math.floor(hours);
    const mins = Math.round((hours - whole) * 60);
    return mins > 0 ? `${whole}h ${mins}m` : `${whole}h`;
}

function IntelliSimulationPage() {
    const [predictionData, setPredictionData] = useState(null);
    const [incidents, setIncidents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Step 1: Target shipment or custom route
    const [selectedShipmentId, setSelectedShipmentId] = useState("");
    const [customOrigin, setCustomOrigin] = useState("MAA-HUB");
    const [customDest, setCustomDest] = useState("CCU-HUB");

    // Step 2: Clear What-If disruption selection
    const [whatIfEdgeId, setWhatIfEdgeId] = useState("");
    const [whatIfEdgeState, setWhatIfEdgeState] = useState("closed");
    const [syncLiveIncidents, setSyncLiveIncidents] = useState(false);

    // Step 3: Applied simulation overrides (empty until Simulate or graph click)
    const [simulationActive, setSimulationActive] = useState(false);
    const [manualEdgeStates, setManualEdgeStates] = useState({});
    const [manualHubStates, setManualHubStates] = useState({});

    // Transit playback animation
    const [isPlaying, setIsPlaying] = useState(true);
    const [progress, setProgress] = useState(0);
    const [speed, setSpeed] = useState(1);

    // Incident reporting form
    const [showIncidentForm, setShowIncidentForm] = useState(false);
    const [incidentForm, setIncidentForm] = useState(EMPTY_INCIDENT_FORM);
    const [savingIncident, setSavingIncident] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [predRes, incRes] = await Promise.all([
                predictiveService.getPredictions(),
                networkDisruptionService.getAll()
            ]);
            setPredictionData(predRes);
            const incList = Array.isArray(incRes) ? incRes : incRes?.items || [];
            setIncidents(incList);

            const items = predRes?.items || [];
            setSelectedShipmentId(prev => {
                if (prev === "custom") return "custom";
                if (prev && items.some(x => String(x.shipmentId) === String(prev))) return prev;
                const firstMapped = items.find(x => resolveHubCode(x.origin) && resolveHubCode(x.destination));
                return firstMapped ? String(firstMapped.shipmentId) : "custom";
            });
        } catch (err) {
            setError(err?.message || "Unable to load simulation data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const shipments = predictionData?.items || [];

    const liveDisruptionState = useMemo(
        () => buildDisruptionStatesFromIncidents(incidents),
        [incidents]
    );

    // Effective overrides only apply when simulationActive or syncLiveIncidents is enabled
    const effectiveEdgeStates = useMemo(() => {
        const base = syncLiveIncidents ? liveDisruptionState.edgeStates : {};
        return simulationActive ? { ...base, ...manualEdgeStates } : base;
    }, [syncLiveIncidents, liveDisruptionState.edgeStates, simulationActive, manualEdgeStates]);

    const effectiveHubStates = useMemo(() => {
        const base = syncLiveIncidents ? liveDisruptionState.hubStates : {};
        return simulationActive ? { ...base, ...manualHubStates } : base;
    }, [syncLiveIncidents, liveDisruptionState.hubStates, simulationActive, manualHubStates]);

    const activeShipment = useMemo(
        () => shipments.find(x => String(x.shipmentId) === String(selectedShipmentId)) || null,
        [shipments, selectedShipmentId]
    );

    const originCode = useMemo(() => {
        if (selectedShipmentId !== "custom" && activeShipment) {
            return resolveHubCode(activeShipment.origin) || customOrigin;
        }
        return customOrigin;
    }, [selectedShipmentId, activeShipment, customOrigin]);

    const destCode = useMemo(() => {
        if (selectedShipmentId !== "custom" && activeShipment) {
            return resolveHubCode(activeShipment.destination) || customDest;
        }
        return customDest;
    }, [selectedShipmentId, activeShipment, customDest]);

    // Step 1: Original route of the selected shipment (no disruptions)
    const originalRoute = useMemo(
        () => findBestHubRoute(originCode, destCode, {}, {}),
        [originCode, destCode]
    );

    // Pre-select the first corridor on the shipment's original route when shipment changes
    useEffect(() => {
        if (originalRoute.legs.length > 0) {
            setWhatIfEdgeId(originalRoute.legs[0].edgeId);
        } else if (HUB_CORRIDORS.length > 0) {
            setWhatIfEdgeId(HUB_CORRIDORS[0].id);
        }
        setSimulationActive(false);
        setManualEdgeStates({});
        setManualHubStates({});
    }, [selectedShipmentId, originCode, destCode, originalRoute.legs]);

    // Step 3: Simulated route (equals originalRoute until simulated or live incidents synced)
    const simulatedRoute = useMemo(
        () => findBestHubRoute(originCode, destCode, effectiveEdgeStates, effectiveHubStates),
        [originCode, destCode, effectiveEdgeStates, effectiveHubStates]
    );

    const evaluatedShipments = useMemo(() => {
        return shipments.map(s => ({
            ...s,
            sim: evaluateShipmentSimulation(s, effectiveEdgeStates, effectiveHubStates)
        }));
    }, [shipments, effectiveEdgeStates, effectiveHubStates]);

    const scenarioStats = useMemo(() => {
        const closedEdges = Object.values(effectiveEdgeStates).filter(v => v === "closed").length;
        const closedHubs = Object.values(effectiveHubStates).filter(v => v === "closed").length;
        const rerouted = evaluatedShipments.filter(s => s.sim.transitStatus === "Rerouted").length;
        const blocked = evaluatedShipments.filter(s => s.sim.transitStatus === "Blocked").length;
        const highRisk = evaluatedShipments.filter(s =>
            s.sim.simulatedRiskLevel === "High" || s.sim.simulatedRiskLevel === "Critical"
        ).length;
        return {
            closedCount: closedEdges + closedHubs,
            rerouted,
            blocked,
            highRisk,
            activeIncidents: liveDisruptionState.activeCount
        };
    }, [effectiveEdgeStates, effectiveHubStates, evaluatedShipments, liveDisruptionState.activeCount]);

    // Playback loop along active displayed path
    useEffect(() => {
        if (!isPlaying || !simulatedRoute.feasible || simulatedRoute.legs.length === 0) return undefined;
        const id = setInterval(() => {
            setProgress(prev => {
                const next = prev + 0.008 * speed;
                return next >= 1 ? 0 : next;
            });
        }, 50);
        return () => clearInterval(id);
    }, [isPlaying, speed, simulatedRoute.feasible, simulatedRoute.legs.length]);

    useEffect(() => {
        setProgress(0);
    }, [originCode, destCode, simulatedRoute.path.join("->")]);

    const vehiclePosition = useMemo(() => {
        if (!simulatedRoute.feasible || simulatedRoute.legs.length === 0) return null;
        const totalLegs = simulatedRoute.legs.length;
        const scaled = progress * totalLegs;
        const legIdx = Math.min(totalLegs - 1, Math.floor(scaled));
        const legT = scaled - legIdx;
        const leg = simulatedRoute.legs[legIdx];
        const a = HUB_GRAPH_NODES[leg.from];
        const b = HUB_GRAPH_NODES[leg.to];
        return {
            x: a.x + (b.x - a.x) * legT,
            y: a.y + (b.y - a.y) * legT,
            leg
        };
    }, [simulatedRoute, progress]);

    function runWhatIfSimulation() {
        if (!whatIfEdgeId) return;
        setSimulationActive(true);
        setManualEdgeStates(prev => ({ ...prev, [whatIfEdgeId]: whatIfEdgeState }));
        setIsPlaying(true);
        setProgress(0);
    }

    function cycleEdgeState(edgeId) {
        setSimulationActive(true);
        setWhatIfEdgeId(edgeId);
        setManualEdgeStates(prev => {
            const current = prev[edgeId] ?? effectiveEdgeStates[edgeId] ?? "open";
            const next = EDGE_CYCLE[(EDGE_CYCLE.indexOf(current) + 1) % EDGE_CYCLE.length];
            setWhatIfEdgeState(next);
            return { ...prev, [edgeId]: next };
        });
    }

    function cycleHubState(code) {
        setSimulationActive(true);
        setManualHubStates(prev => {
            const current = prev[code] ?? effectiveHubStates[code] ?? "open";
            const next = HUB_CYCLE[(HUB_CYCLE.indexOf(current) + 1) % HUB_CYCLE.length];
            return { ...prev, [code]: next };
        });
    }

    function resetToOriginalRoute() {
        setSimulationActive(false);
        setSyncLiveIncidents(false);
        setManualEdgeStates({});
        setManualHubStates({});
        setProgress(0);
    }

    async function handleCreateIncident(e) {
        e.preventDefault();
        if (!incidentForm.title.trim() || !incidentForm.location.trim()) return;
        setSavingIncident(true);
        try {
            await networkDisruptionService.create({
                ...incidentForm,
                startsAtUtc: new Date().toISOString()
            });
            toast.success("Network incident saved.");
            setIncidentForm(EMPTY_INCIDENT_FORM);
            setShowIncidentForm(false);
            setSyncLiveIncidents(true);
            await loadAll();
        } catch (err) {
            toast.error(err?.message || "Unable to create network incident.");
        } finally {
            setSavingIncident(false);
        }
    }

    async function handleResolveIncident(id) {
        try {
            await networkDisruptionService.resolve(id);
            toast.success("Incident marked resolved.");
            await loadAll();
        } catch (err) {
            toast.error(err?.message || "Unable to resolve incident.");
        }
    }

    const originalSet = useMemo(() => {
        const set = new Set();
        for (const leg of originalRoute.legs) set.add(leg.edgeId);
        return set;
    }, [originalRoute.legs]);

    const simulatedSet = useMemo(() => {
        const set = new Set();
        for (const leg of simulatedRoute.legs) set.add(leg.edgeId);
        return set;
    }, [simulatedRoute.legs]);

    const isDisruptedMode = simulationActive || syncLiveIncidents;
    const isRerouted =
        isDisruptedMode &&
        simulatedRoute.feasible &&
        originalRoute.feasible &&
        originalRoute.path.join("->") !== simulatedRoute.path.join("->");

    const delayDelta =
        simulatedRoute.feasible && originalRoute.feasible
            ? Number((simulatedRoute.totalHours - originalRoute.totalHours).toFixed(1))
            : null;

    const kmDelta =
        simulatedRoute.feasible && originalRoute.feasible
            ? simulatedRoute.totalDistanceKm - originalRoute.totalDistanceKm
            : null;

    const originalRouteCorridors = HUB_CORRIDORS.filter(c => originalSet.has(c.id));
    const otherCorridors = HUB_CORRIDORS.filter(c => !originalSet.has(c.id));

    return (
        <section className="module-page intelli-sim-page">
            <header className="intelli-sim-header">
                <div>
                    <span className="intelli-sim-eyebrow">INTELLIGENCE / WHAT-IF TRANSIT SIMULATION</span>
                    <h1>Intelli Simulation</h1>
                    <p>
                        Select a shipment to inspect its <strong>Original Route</strong>, choose a <strong>What-If Disruption</strong> on a
                        corridor or hub, and click <strong>Simulate Reroute</strong> to visualize how transit adapts.
                    </p>
                </div>
                <div className="intelli-sim-actions">
                    <button type="button" className="sim-btn" onClick={resetToOriginalRoute}>
                        <RotateCcw size={14} /> Reset to Original
                    </button>
                    <button type="button" className="sim-btn primary" onClick={loadAll} disabled={loading}>
                        <RefreshCw size={14} /> {loading ? "Syncing..." : "Refresh Data"}
                    </button>
                </div>
            </header>

            {error && <div className="dispatcher-error" role="alert">{error}</div>}

            <div className="sim-kpi-grid">
                <article className="sim-kpi-card">
                    <span>Total Shipments</span>
                    <strong>{shipments.length}</strong>
                    <small>Active predictive feed</small>
                </article>
                <article className="sim-kpi-card warn">
                    <span>Rerouted Cargo</span>
                    <strong>{scenarioStats.rerouted}</strong>
                    <small>Shifted to alternate hubs</small>
                </article>
                <article className="sim-kpi-card danger">
                    <span>Blocked Transit</span>
                    <strong>{scenarioStats.blocked}</strong>
                    <small>No open corridor path</small>
                </article>
                <article className="sim-kpi-card danger">
                    <span>High / Critical Risk</span>
                    <strong>{scenarioStats.highRisk}</strong>
                    <small>Combined predictive + disruption</small>
                </article>
                <article className="sim-kpi-card ok">
                    <span>Active Disruptions</span>
                    <strong>{scenarioStats.closedCount}</strong>
                    <small>{scenarioStats.activeIncidents} live DB incidents</small>
                </article>
            </div>

            <div className="sim-workspace">
                <div className="sim-panel">
                    {/* STEP 1 */}
                    <div className="sim-step-card">
                        <div className="sim-step-head">
                            <span className="sim-step-num">1</span>
                            <h3>Select Shipment &amp; Original Route</h3>
                        </div>

                        <label className="sim-field">
                            Shipment
                            <select
                                value={selectedShipmentId}
                                onChange={e => setSelectedShipmentId(e.target.value)}
                            >
                                {shipments.map(s => (
                                    <option key={s.shipmentId} value={String(s.shipmentId)}>
                                        {s.trackingNumber} · {s.cargoName || "Cargo"} ({resolveHubCode(s.origin) || s.origin} → {resolveHubCode(s.destination) || s.destination})
                                    </option>
                                ))}
                                <option value="custom">Custom Hub-to-Hub Route</option>
                            </select>
                        </label>

                        {selectedShipmentId === "custom" && (
                            <div className="sim-row-2">
                                <label className="sim-field">
                                    Origin Hub
                                    <select value={customOrigin} onChange={e => setCustomOrigin(e.target.value)}>
                                        {LOGISTICS_HUBS.map(h => (
                                            <option key={h.code} value={h.code}>{h.code} · {h.name}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="sim-field">
                                    Destination Hub
                                    <select value={customDest} onChange={e => setCustomDest(e.target.value)}>
                                        {LOGISTICS_HUBS.filter(h => h.code !== customOrigin).map(h => (
                                            <option key={h.code} value={h.code}>{h.code} · {h.name}</option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                        )}

                        <div className="sim-route-box">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                <strong>Original Route</strong>
                                {originalRoute.feasible && (
                                    <small style={{ color: "#475569", fontWeight: 600 }}>
                                        {originalRoute.totalDistanceKm} km · {formatHours(originalRoute.totalHours)}
                                    </small>
                                )}
                            </div>
                            <div className="sim-route-chain">
                                {originalRoute.feasible ? originalRoute.path.map((code, idx) => (
                                    <span key={`${code}-${idx}`} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                                        <span className="sim-hop active">{code}</span>
                                        {idx < originalRoute.path.length - 1 && "→"}
                                    </span>
                                )) : <span>Unavailable</span>}
                            </div>
                        </div>
                    </div>

                    {/* STEP 2 */}
                    <div className="sim-step-card">
                        <div className="sim-step-head">
                            <span className="sim-step-num">2</span>
                            <h3>Choose What-If Disruption</h3>
                        </div>

                        <label className="sim-field">
                            Corridor / Route to Disrupt
                            <select value={whatIfEdgeId} onChange={e => setWhatIfEdgeId(e.target.value)}>
                                {originalRouteCorridors.length > 0 && (
                                    <optgroup label="On Shipment's Original Route">
                                        {originalRouteCorridors.map(edge => (
                                            <option key={edge.id} value={edge.id}>
                                                {edge.from} ↔ {edge.to} ({edge.highway} · {edge.distanceKm} km)
                                            </option>
                                        ))}
                                    </optgroup>
                                )}
                                <optgroup label="Other Network Corridors">
                                    {otherCorridors.map(edge => (
                                        <option key={edge.id} value={edge.id}>
                                            {edge.from} ↔ {edge.to} ({edge.highway} · {edge.distanceKm} km)
                                        </option>
                                    ))}
                                </optgroup>
                            </select>
                        </label>

                        <div className="sim-field">
                            <span>Disruption Condition</span>
                            <div className="sim-disruption-pills">
                                {DISRUPTION_OPTIONS.map(opt => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        className={`sim-pill-btn ${opt.key} ${whatIfEdgeState === opt.key ? "selected" : ""}`}
                                        onClick={() => setWhatIfEdgeState(opt.key)}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className="sim-toggle-row">
                            <span>Also include live DB incidents ({liveDisruptionState.activeCount})</span>
                            <input
                                type="checkbox"
                                checked={syncLiveIncidents}
                                onChange={e => setSyncLiveIncidents(e.target.checked)}
                            />
                        </label>

                        <button type="button" className="sim-btn emerald" onClick={runWhatIfSimulation}>
                            <Zap size={15} /> Simulate Route
                        </button>
                    </div>

                    {/* STEP 3 */}
                    <div className="sim-step-card">
                        <div className="sim-step-head" style={{ justifyContent: "space-between", width: "100%" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span className="sim-step-num">3</span>
                                <h3>Simulated Transit Path</h3>
                            </div>
                            <span className={`sim-badge ${!simulatedRoute.feasible ? "blocked" : isRerouted ? "rerouted" : "normal"}`}>
                                {!simulatedRoute.feasible ? "Blocked" : isRerouted ? "Rerouted" : isDisruptedMode ? "Delayed / Open" : "Original"}
                            </span>
                        </div>

                        <div className="sim-route-box">
                            <div className="sim-route-chain">
                                {simulatedRoute.feasible ? simulatedRoute.path.map((code, idx) => (
                                    <span key={`${code}-${idx}`} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                                        <span className={`sim-hop ${isRerouted ? "rerouted" : "active"}`}>{code}</span>
                                        {idx < simulatedRoute.path.length - 1 && "→"}
                                    </span>
                                )) : (
                                    <span style={{ color: "#dc2626", fontWeight: 600 }}>{simulatedRoute.reason}</span>
                                )}
                            </div>
                            {simulatedRoute.feasible && (
                                <small style={{ color: delayDelta > 0 ? "#b45309" : "#047857", fontWeight: 600 }}>
                                    {simulatedRoute.totalDistanceKm} km ({kmDelta >= 0 ? `+${kmDelta}` : kmDelta} km) ·{" "}
                                    {formatHours(simulatedRoute.totalHours)}
                                    {delayDelta !== null && delayDelta !== 0 ? ` (${delayDelta > 0 ? "+" : ""}${formatHours(delayDelta)} delay)` : " (No delay)"}
                                </small>
                            )}

                            <div className="sim-playback-bar">
                                <button
                                    type="button"
                                    className="sim-btn primary"
                                    onClick={() => setIsPlaying(p => !p)}
                                    disabled={!simulatedRoute.feasible || simulatedRoute.legs.length === 0}
                                >
                                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                                    {isPlaying ? "Pause" : "Play"}
                                </button>
                                {[1, 2, 4].map(mult => (
                                    <button
                                        key={mult}
                                        type="button"
                                        className={`sim-btn ${speed === mult ? "primary" : ""}`}
                                        onClick={() => setSpeed(mult)}
                                    >
                                        {mult}x
                                    </button>
                                ))}
                                <span style={{ marginLeft: "auto", fontSize: 12, color: "#475569", fontWeight: 600 }}>
                                    {vehiclePosition ? `${vehiclePosition.leg.from} → ${vehiclePosition.leg.to}` : `${Math.round(progress * 100)}%`}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="sim-graph-card">
                    <div className="sim-panel-title">
                        <h2>Interactive Hub-Based Transit Network Graph</h2>
                        <span style={{ fontSize: 12, color: "#64748b" }}>
                            Click any corridor or hub directly on the graph to test disruptions
                        </span>
                    </div>

                    <div className="sim-graph-legend">
                        <span className="sim-legend-dot"><i style={{ background: "#2563eb" }} /> Original Route</span>
                        <span className="sim-legend-dot"><i style={{ background: "#059669" }} /> Simulated Reroute</span>
                        <span className="sim-legend-dot"><i style={{ background: "#f59e0b" }} /> Roadworks</span>
                        <span className="sim-legend-dot"><i style={{ background: "#ea580c" }} /> Severe Weather</span>
                        <span className="sim-legend-dot"><i style={{ background: "#dc2626" }} /> Closed / Blocked</span>
                    </div>

                    <div className="sim-svg-wrap">
                        <svg viewBox="0 0 800 620" role="img" aria-label="India Logistics Hub Network Graph">
                            <defs>
                                <pattern id="sim-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" strokeWidth="0.6" />
                                </pattern>
                            </defs>
                            <rect width="800" height="620" fill="url(#sim-grid)" />

                            {HUB_CORRIDORS.map(edge => {
                                const a = HUB_GRAPH_NODES[edge.from];
                                const b = HUB_GRAPH_NODES[edge.to];
                                const stateKey = effectiveEdgeStates[edge.id] || "open";
                                const isOnSimulated = simulatedSet.has(edge.id);
                                const isOnOriginal = originalSet.has(edge.id);

                                let stroke = "#cbd5e1";
                                let strokeWidth = 2.5;
                                let dashArray = undefined;

                                if (stateKey === "closed") {
                                    stroke = "#dc2626";
                                    strokeWidth = 4;
                                    dashArray = "6 5";
                                } else if (stateKey === "weather") {
                                    stroke = "#ea580c";
                                    strokeWidth = 4;
                                } else if (stateKey === "congested") {
                                    stroke = "#f59e0b";
                                    strokeWidth = 4;
                                }

                                if (isOnSimulated) {
                                    if (stateKey === "open") {
                                        stroke = isRerouted ? "#059669" : "#2563eb";
                                    }
                                    strokeWidth = 5.5;
                                } else if (isOnOriginal && isRerouted && stateKey !== "closed") {
                                    stroke = "#60a5fa";
                                    strokeWidth = 3;
                                    dashArray = "5 4";
                                }

                                const midX = (a.x + b.x) / 2;
                                const midY = (a.y + b.y) / 2;

                                return (
                                    <g key={edge.id} className="sim-edge-hit" onClick={() => cycleEdgeState(edge.id)}>
                                        <title>{`${edge.from} ↔ ${edge.to} (${edge.highway}, ${edge.distanceKm} km): ${EDGE_STATE_CONFIG[stateKey]?.label}. Click to toggle.`}</title>
                                        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={16} />
                                        <line
                                            x1={a.x}
                                            y1={a.y}
                                            x2={b.x}
                                            y2={b.y}
                                            stroke={stroke}
                                            strokeWidth={strokeWidth}
                                            strokeDasharray={dashArray}
                                            strokeLinecap="round"
                                        />
                                        {stateKey !== "open" && (
                                            <g transform={`translate(${midX}, ${midY})`}>
                                                <circle r="11" fill="#ffffff" stroke={stroke} strokeWidth="2.2" />
                                                <text
                                                    textAnchor="middle"
                                                    dy="3.5"
                                                    fontSize="10.5"
                                                    fontWeight="700"
                                                    fill={stroke}
                                                >
                                                    {stateKey === "closed" ? "✕" : "!"}
                                                </text>
                                            </g>
                                        )}
                                    </g>
                                );
                            })}

                            {vehiclePosition && (
                                <g transform={`translate(${vehiclePosition.x}, ${vehiclePosition.y})`}>
                                    <circle r="15" fill={isRerouted ? "#059669" : "#2563eb"} opacity="0.22">
                                        <animate attributeName="r" values="10;19;10" dur="1.5s" repeatCount="indefinite" />
                                    </circle>
                                    <circle r="8" fill={isRerouted ? "#047857" : "#1d4ed8"} stroke="#ffffff" strokeWidth="2.5" />
                                </g>
                            )}

                            {Object.values(HUB_GRAPH_NODES).map(node => {
                                const hubState = effectiveHubStates[node.code] || "open";
                                const isOrigin = node.code === originCode;
                                const isDest = node.code === destCode;
                                const isOnPath = simulatedRoute.path.includes(node.code);

                                let fill = "#ffffff";
                                let stroke = "#475569";
                                if (hubState === "closed") {
                                    fill = "#fef2f2";
                                    stroke = "#dc2626";
                                } else if (hubState === "congested") {
                                    fill = "#fffbeb";
                                    stroke = "#d97706";
                                } else if (isOrigin || isDest) {
                                    fill = isRerouted ? "#059669" : "#2563eb";
                                    stroke = isRerouted ? "#065f46" : "#1e40af";
                                } else if (isOnPath) {
                                    fill = isRerouted ? "#d1fae5" : "#dbeafe";
                                    stroke = isRerouted ? "#059669" : "#2563eb";
                                }

                                return (
                                    <g
                                        key={node.code}
                                        className="sim-node-group"
                                        transform={`translate(${node.x}, ${node.y})`}
                                        onClick={() => cycleHubState(node.code)}
                                    >
                                        <title>{`${node.name} (${node.code}) — ${HUB_STATE_CONFIG[hubState]?.label}. Click to toggle.`}</title>
                                        <circle r={isOrigin || isDest ? 13 : 10} fill={fill} stroke={stroke} strokeWidth={2.5} />
                                        <text y={22} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                                            {node.short}
                                        </text>
                                        <text y={33} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#64748b">
                                            {node.code}
                                        </text>
                                    </g>
                                );
                            })}
                        </svg>
                    </div>
                </div>
            </div>
        </section>
    );
}

export default IntelliSimulationPage;
