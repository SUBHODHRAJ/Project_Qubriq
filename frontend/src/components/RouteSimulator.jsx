import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw, Navigation } from "lucide-react";
import { LOGISTICS_HUBS } from "../constants/hubs";
import "../styles/route-simulator.css";

const HUB_COORDS = {
    chennai: [13.0827, 80.2707],
    bengaluru: [12.9716, 77.5946],
    bangalore: [12.9716, 77.5946],
    hyderabad: [17.385, 78.4867],
    mumbai: [19.076, 72.8777],
    pune: [18.5204, 73.8567],
    delhi: [28.6139, 77.209],
    kolkata: [22.5726, 88.3639],
    kochi: [9.9312, 76.2673],
    coimbatore: [11.0168, 76.9558],
    ahmedabad: [23.0225, 72.5714],
    surat: [21.1702, 72.8311],
    jaipur: [26.9124, 75.7873],
    nagpur: [21.1458, 79.0882],
    visakhapatnam: [17.6868, 83.2185],
    madurai: [9.9252, 78.1198],
    hosur: [12.7409, 77.8253]
};

function findCoords(place) {
    const text = String(place || "").toLowerCase();
    for (const [key, coords] of Object.entries(HUB_COORDS)) {
        if (text.includes(key)) return coords;
    }
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
        hash = (hash * 31 + text.charCodeAt(i)) % 10000;
    }
    return [10 + (hash % 18), 72 + ((hash >> 4) % 16)];
}

export function estimateRouteMetrics(origin, destination) {
    if (!origin?.trim() || !destination?.trim()) {
        return { distanceKm: 350, durationMinutes: 390 };
    }
    if (origin.trim().toLowerCase() === destination.trim().toLowerCase()) {
        return { distanceKm: 25, durationMinutes: 45 };
    }
    const [lat1, lon1] = findCoords(origin);
    const [lat2, lon2] = findCoords(destination);
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const roadKm = Math.max(25, Math.round(6371 * c * 1.22));
    const durationMinutes = Math.max(35, Math.round((roadKm / 55) * 60));
    return { distanceKm: roadKm, durationMinutes };
}

function pointOnQuadratic(t, p0, p1, p2) {
    const mt = 1 - t;
    return {
        x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
        y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
    };
}

export default function RouteSimulator({
    origin = "",
    destination = "",
    distanceKm,
    durationMinutes,
    onApplyEstimate,
    allowCustomPlaces = false
}) {
    const [customStart, setCustomStart] = useState(origin);
    const [customEnd, setCustomEnd] = useState(destination);
    const [progress, setProgress] = useState(0);
    const [running, setRunning] = useState(true);
    const [speedMultiplier, setSpeedMultiplier] = useState(2);

    useEffect(() => {
        setCustomStart(origin);
    }, [origin]);

    useEffect(() => {
        setCustomEnd(destination);
    }, [destination]);

    const startLabel = (allowCustomPlaces ? customStart : origin) || "Start Hub";
    const endLabel = (allowCustomPlaces ? customEnd : destination) || "Destination Hub";

    const estimate = useMemo(
        () => estimateRouteMetrics(startLabel, endLabel),
        [startLabel, endLabel]
    );

    const activeDistance = Number(distanceKm) > 0 ? Number(distanceKm) : estimate.distanceKm;
    const activeDuration = Number(durationMinutes) > 0 ? Number(durationMinutes) : estimate.durationMinutes;

    useEffect(() => {
        setProgress(0);
    }, [startLabel, endLabel]);

    useEffect(() => {
        if (!running) return undefined;
        const timer = window.setInterval(() => {
            setProgress(prev => (prev >= 1 ? 0 : Math.min(1, prev + 0.006 * speedMultiplier)));
        }, 60);
        return () => window.clearInterval(timer);
    }, [running, speedMultiplier]);

    const p0 = { x: 64, y: 120 };
    const p1 = { x: 320, y: 36 };
    const p2 = { x: 576, y: 120 };
    const truckPos = pointOnQuadratic(progress, p0, p1, p2);
    const coveredKm = (activeDistance * progress).toFixed(1);
    const remainingMin = Math.max(0, Math.round(activeDuration * (1 - progress)));
    const currentSpeed = running ? Math.round(52 + Math.sin(progress * Math.PI * 3) * 8) : 0;

    const stageLabel =
        progress < 0.15 ? `Departing ${startLabel}` :
        progress < 0.5 ? "En-route Highway Corridor" :
        progress < 0.85 ? "Approaching Transit Hub" :
        progress < 1 ? `Arriving at ${endLabel}` :
        `Arrived at ${endLabel}`;

    return (
        <div className="route-sim-card">
            <div className="route-sim-header">
                <div>
                    <span className="route-sim-badge">
                        <Navigation size={13} aria-hidden="true" /> LIVE CORRIDOR SIMULATION
                    </span>
                    <h3>{startLabel} → {endLabel}</h3>
                </div>
                <div className="route-sim-controls">
                    <button type="button" className="button-secondary" onClick={() => setRunning(r => !r)}>
                        {running ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Simulate</>}
                    </button>
                    <button type="button" className="button-secondary" onClick={() => { setProgress(0); setRunning(true); }} aria-label="Reset simulation">
                        <RotateCcw size={14} /> Reset
                    </button>
                    <select
                        aria-label="Simulation speed"
                        value={speedMultiplier}
                        onChange={e => setSpeedMultiplier(Number(e.target.value))}
                    >
                        <option value={1}>1x Speed</option>
                        <option value={2}>2x Speed</option>
                        <option value={5}>5x Speed</option>
                    </select>
                    {onApplyEstimate && (
                        <button
                            type="button"
                            className="button-primary"
                            onClick={() => onApplyEstimate(estimate)}
                        >
                            Use {estimate.distanceKm} km / {estimate.durationMinutes} min
                        </button>
                    )}
                </div>
            </div>

            {allowCustomPlaces && (
                <div className="route-sim-places">
                    <label>
                        Start Hub
                        <select value={customStart} onChange={e => setCustomStart(e.target.value)}>
                            <option value="">Select start hub</option>
                            {LOGISTICS_HUBS.map(h => (
                                <option key={h.code} value={h.name}>{h.name} ({h.code})</option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Destination Hub
                        <select value={customEnd} onChange={e => setCustomEnd(e.target.value)}>
                            <option value="">Select destination hub</option>
                            {LOGISTICS_HUBS.filter(h => h.name !== customStart).map(h => (
                                <option key={h.code} value={h.name}>{h.name} ({h.code})</option>
                            ))}
                        </select>
                    </label>
                </div>
            )}

            <div className="route-sim-map-wrap">
                <svg viewBox="0 0 640 165" className="route-sim-svg" role="img" aria-label={`Simulated route from ${startLabel} to ${endLabel}`}>
                    <path d="M 64 120 Q 320 36 576 120" fill="none" stroke="#dbeafe" strokeWidth="8" strokeLinecap="round" />
                    <path d="M 64 120 Q 320 36 576 120" fill="none" stroke="#2563eb" strokeWidth="3" strokeDasharray="6 6" />
                    <circle cx="64" cy="120" r="8" fill="#16a34a" stroke="#ffffff" strokeWidth="2.5" />
                    <circle cx="320" cy="78" r="5" fill="#64748b" />
                    <circle cx="576" cy="120" r="8" fill="#dc2626" stroke="#ffffff" strokeWidth="2.5" />
                    <text x="64" y="148" textAnchor="middle" className="route-sim-label">{startLabel.slice(0, 24)}</text>
                    <text x="320" y="64" textAnchor="middle" className="route-sim-sub">Transit Checkpost</text>
                    <text x="576" y="148" textAnchor="middle" className="route-sim-label">{endLabel.slice(0, 24)}</text>
                    <g transform={`translate(${truckPos.x}, ${truckPos.y})`}>
                        <circle r="11" fill="#1d4ed8" stroke="#ffffff" strokeWidth="2.5" />
                        <circle r="3.5" fill="#ffffff" />
                    </g>
                </svg>
            </div>

            <div className="route-sim-telemetry">
                <div><span>Stage</span><strong>{stageLabel}</strong></div>
                <div><span>Progress</span><strong>{Math.round(progress * 100)}%</strong></div>
                <div><span>Covered / Total</span><strong>{coveredKm} / {activeDistance} km</strong></div>
                <div><span>Speed / ETA</span><strong>{currentSpeed} km/h · {remainingMin} min left</strong></div>
            </div>
        </div>
    );
}
