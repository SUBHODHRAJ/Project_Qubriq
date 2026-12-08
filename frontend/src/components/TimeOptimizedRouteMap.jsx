import { useEffect, useMemo, useState } from "react";
import { Clock, Pause, Play, RotateCcw, Route as RouteIcon } from "lucide-react";
import { HUB_CORRIDORS, HUB_GRAPH_NODES } from "../utils/hubGraphSimulation";

function formatHours(hours) {
    if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
    const whole = Math.floor(hours);
    const mins = Math.round((hours - whole) * 60);
    return mins > 0 ? `${whole}h ${mins}m` : `${whole}h`;
}

// Simplified geographic India silhouette aligned with HUB_GRAPH_NODES (800x620)
const INDIA_OUTLINE_PATH =
    "M 275 35 L 340 25 L 385 60 L 445 95 L 520 135 L 615 155 L 705 165 L 735 205 L 685 245 L 635 280 L 585 335 L 530 395 L 490 465 L 465 525 L 395 575 L 325 600 L 265 595 L 240 545 L 205 470 L 165 390 L 145 315 L 105 260 L 125 210 L 175 180 L 220 120 L 250 70 Z";

function TimeOptimizedRouteMap({ fastest, alternate, timeSavedHours, trackingNumber }) {
    const [playing, setPlaying] = useState(true);
    const [progress, setProgress] = useState(0);
    const [speed, setSpeed] = useState(1);

    const legs = fastest?.legs || [];
    const path = fastest?.path || [];
    const altLegs = alternate?.legs || [];

    useEffect(() => {
        setProgress(0);
        setPlaying(true);
    }, [path.join("->")]);

    useEffect(() => {
        if (!playing || legs.length === 0) return undefined;
        const timer = setInterval(() => {
            setProgress(prev => {
                const next = prev + 0.007 * speed;
                return next >= 1 ? 0 : next;
            });
        }, 50);
        return () => clearInterval(timer);
    }, [playing, speed, legs.length]);

    const fastestEdgeSet = useMemo(() => new Set(legs.map(l => l.edgeId)), [legs]);
    const alternateEdgeSet = useMemo(() => new Set(altLegs.map(l => l.edgeId)), [altLegs]);

    const vehiclePos = useMemo(() => {
        if (!legs.length) return null;
        const scaled = progress * legs.length;
        const idx = Math.min(legs.length - 1, Math.floor(scaled));
        const t = scaled - idx;
        const leg = legs[idx];
        const a = HUB_GRAPH_NODES[leg.from];
        const b = HUB_GRAPH_NODES[leg.to];
        return {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            leg
        };
    }, [legs, progress]);

    const originCode = path[0];
    const destCode = path[path.length - 1];
    const remainingHours = fastest?.totalHours
        ? Math.max(0, Number((fastest.totalHours * (1 - progress)).toFixed(1)))
        : 0;

    return (
        <div
            style={{
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                background: "#ffffff",
                padding: 16,
                display: "grid",
                gap: 14
            }}
        >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 15, color: "#0f172a", display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <RouteIcon size={16} color="#2563eb" />
                        Time-Optimized Hub Corridor Map {trackingNumber ? `· ${trackingNumber}` : ""}
                    </strong>
                    {timeSavedHours > 0 && (
                        <span
                            style={{
                                background: "#ecfdf5",
                                color: "#047857",
                                fontSize: 12,
                                fontWeight: 700,
                                padding: "3px 10px",
                                borderRadius: 999
                            }}
                        >
                            Fastest Route · Saves {formatHours(timeSavedHours)} vs Alternate
                        </span>
                    )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={() => setPlaying(p => !p)}
                        disabled={!legs.length}
                        style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                    >
                        {playing ? <Pause size={14} /> : <Play size={14} />}
                        {playing ? "Pause" : "Play"}
                    </button>
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={() => { setProgress(0); setPlaying(true); }}
                        disabled={!legs.length}
                        style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                    >
                        <RotateCcw size={14} /> Reset
                    </button>
                    {[1, 2, 4].map(mult => (
                        <button
                            key={mult}
                            type="button"
                            className={speed === mult ? "button-primary" : "button-secondary"}
                            onClick={() => setSpeed(mult)}
                            style={{ padding: "6px 10px", fontSize: 12 }}
                        >
                            {mult}x
                        </button>
                    ))}
                </div>
            </div>

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: "#475569", alignItems: "center" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <i style={{ width: 14, height: 4, background: "#2563eb", borderRadius: 4, display: "inline-block" }} />
                    Time-Optimized Route ({formatHours(fastest?.totalHours)} · {fastest?.totalDistanceKm || 0} km)
                </span>
                {alternate && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <i style={{ width: 14, height: 3, background: "#94a3b8", borderRadius: 4, display: "inline-block" }} />
                        Alternate Route ({formatHours(alternate.totalHours)} · {alternate.totalDistanceKm} km)
                    </span>
                )}
                <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600, color: "#1e293b" }}>
                    <Clock size={13} color="#2563eb" />
                    {vehiclePos ? `Leg: ${vehiclePos.leg.from} → ${vehiclePos.leg.to} (${vehiclePos.leg.highway})` : "Ready"}
                    {" · "}Remaining ETA: {formatHours(remainingHours)}
                </span>
            </div>

            <div
                style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    background: "linear-gradient(180deg, #f1f7fe 0%, #e7f0fb 100%)",
                    overflow: "hidden"
                }}
            >
                <svg viewBox="0 0 800 620" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Time-Optimized Hub Route Map">
                    <defs>
                        <pattern id="route-map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dbe7f5" strokeWidth="0.7" />
                        </pattern>
                    </defs>
                    <rect width="800" height="620" fill="url(#route-map-grid)" />

                    {/* India geographic landmass backdrop */}
                    <path
                        d={INDIA_OUTLINE_PATH}
                        fill="#ffffff"
                        fillOpacity="0.82"
                        stroke="#cbd5e1"
                        strokeWidth="2"
                        strokeLinejoin="round"
                    />

                    {/* Background corridors */}
                    {HUB_CORRIDORS.map(edge => {
                        const a = HUB_GRAPH_NODES[edge.from];
                        const b = HUB_GRAPH_NODES[edge.to];
                        const isFastest = fastestEdgeSet.has(edge.id);
                        const isAlt = alternateEdgeSet.has(edge.id);

                        if (isFastest) return null;

                        return (
                            <line
                                key={edge.id}
                                x1={a.x}
                                y1={a.y}
                                x2={b.x}
                                y2={b.y}
                                stroke={isAlt ? "#64748b" : "#e2e8f0"}
                                strokeWidth={isAlt ? 3 : 1.8}
                                strokeDasharray={isAlt ? "6 5" : undefined}
                                strokeLinecap="round"
                            />
                        );
                    })}

                    {/* Fastest time-optimized route legs with highway + time badges */}
                    {legs.map(leg => {
                        const a = HUB_GRAPH_NODES[leg.from];
                        const b = HUB_GRAPH_NODES[leg.to];
                        const midX = (a.x + b.x) / 2;
                        const midY = (a.y + b.y) / 2;

                        return (
                            <g key={leg.edgeId}>
                                <line
                                    x1={a.x}
                                    y1={a.y}
                                    x2={b.x}
                                    y2={b.y}
                                    stroke="#2563eb"
                                    strokeWidth="5.5"
                                    strokeLinecap="round"
                                />
                                <g transform={`translate(${midX}, ${midY})`}>
                                    <rect
                                        x="-36"
                                        y="-11"
                                        width="72"
                                        height="22"
                                        rx="11"
                                        fill="#1e40af"
                                        stroke="#ffffff"
                                        strokeWidth="1.5"
                                    />
                                    <text
                                        textAnchor="middle"
                                        dy="3.5"
                                        fontSize="10"
                                        fontWeight="700"
                                        fill="#ffffff"
                                    >
                                        {leg.highway} · {leg.baseHours}h
                                    </text>
                                </g>
                            </g>
                        );
                    })}

                    {/* Animated transit vehicle */}
                    {vehiclePos && (
                        <g transform={`translate(${vehiclePos.x}, ${vehiclePos.y})`}>
                            <circle r="15" fill="#2563eb" opacity="0.22">
                                <animate attributeName="r" values="10;19;10" dur="1.5s" repeatCount="indefinite" />
                            </circle>
                            <circle r="8.5" fill="#1d4ed8" stroke="#ffffff" strokeWidth="2.5" />
                        </g>
                    )}

                    {/* Hub nodes */}
                    {Object.values(HUB_GRAPH_NODES).map(node => {
                        const isOrigin = node.code === originCode;
                        const isDest = node.code === destCode;
                        const isStop = path.includes(node.code);

                        let fill = "#ffffff";
                        let stroke = "#94a3b8";
                        let r = 7;

                        if (isOrigin) {
                            fill = "#2563eb";
                            stroke = "#1e3a8a";
                            r = 12;
                        } else if (isDest) {
                            fill = "#dc2626";
                            stroke = "#991b1b";
                            r = 12;
                        } else if (isStop) {
                            fill = "#dbeafe";
                            stroke = "#2563eb";
                            r = 9.5;
                        }

                        return (
                            <g key={node.code} transform={`translate(${node.x}, ${node.y})`}>
                                <circle r={r} fill={fill} stroke={stroke} strokeWidth={2.2} />
                                {(isStop || isOrigin || isDest) && (
                                    <>
                                        <text y={21} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                                            {node.short}
                                        </text>
                                        <text y={32} textAnchor="middle" fontSize="9" fontWeight="600" fill="#475569">
                                            {node.code}
                                        </text>
                                    </>
                                )}
                            </g>
                        );
                    })}
                </svg>
            </div>

            {legs.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                    {legs.map((leg, i) => (
                        <div
                            key={leg.edgeId}
                            style={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: "8px 12px",
                                background: "#f8fafc",
                                fontSize: 12.5
                            }}
                        >
                            <div style={{ fontWeight: 700, color: "#0f172a" }}>
                                Leg {i + 1}: {leg.from} → {leg.to}
                            </div>
                            <div style={{ color: "#475569", marginTop: 2 }}>
                                {leg.highway} · {leg.distanceKm} km · <strong>{formatHours(leg.baseHours)}</strong>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default TimeOptimizedRouteMap;
