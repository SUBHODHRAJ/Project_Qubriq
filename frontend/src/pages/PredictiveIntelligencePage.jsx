import { useEffect, useState } from "react";
import { predictiveService } from "../services/predictiveService";
import "../styles/predictions.css";

function formatUtc(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? "—"
        : d.toLocaleString([], {
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
}

function formatDelay(minutes) {
    if (minutes === null || minutes === undefined) return "—";
    if (minutes <= 0) return "On Time";
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hrs > 0 ? `+${hrs}h ${mins}m` : `+${mins}m`;
}

function riskBadgeClass(level) {
    const normalized = (level || "").toLowerCase();
    if (normalized === "high") return "pi-badge pi-badge-high";
    if (normalized === "medium") return "pi-badge pi-badge-medium";
    if (normalized === "low") return "pi-badge pi-badge-low";
    return "pi-badge pi-badge-neutral";
}

export default function PredictiveIntelligencePage() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [evaluating, setEvaluating] = useState(false);
    const [error, setError] = useState("");
    const [riskFilter, setRiskFilter] = useState("All");

    const [selectedShipmentId, setSelectedShipmentId] = useState(null);
    const [details, setDetails] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);

    async function loadDashboard() {
        try {
            setError("");
            setLoading(true);
            const res = await predictiveService.getDashboard();
            setData(res);
        } catch (err) {
            setError(err.message || "Failed to load predictive intelligence data.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadDashboard();
    }, []);

    async function handleEvaluateAll() {
        try {
            setEvaluating(true);
            setError("");
            await predictiveService.evaluateAll();
            await loadDashboard();
        } catch (err) {
            setError(err.message || "Failed to evaluate active shipments.");
        } finally {
            setEvaluating(false);
        }
    }

    async function handleAcknowledgeAlert(alertId) {
        try {
            await predictiveService.acknowledgeAlert(alertId);
            await loadDashboard();
        } catch (err) {
            setError(err.message || "Failed to acknowledge alert.");
        }
    }

    async function openShipmentDetails(shipmentId) {
        setSelectedShipmentId(shipmentId);
        setDetails(null);
        setDetailsLoading(true);
        try {
            const res = await predictiveService.getShipmentDetails(shipmentId);
            setDetails(res);
        } catch (err) {
            setError(err.message || "Failed to load shipment prediction history.");
        } finally {
            setDetailsLoading(false);
        }
    }

    async function handleRecalculateSingle(shipmentId) {
        try {
            setDetailsLoading(true);
            await predictiveService.predictShipment(shipmentId);
            const [updatedDetails] = await Promise.all([
                predictiveService.getShipmentDetails(shipmentId),
                loadDashboard()
            ]);
            setDetails(updatedDetails);
        } catch (err) {
            setError(err.message || "Failed to recalculate shipment ETA.");
        } finally {
            setDetailsLoading(false);
        }
    }

    const kpis = data?.kpis || {};
    const forecast = data?.forecast7Days || [];
    const routeRisks = data?.routeRisks || [];
    const alerts = data?.alerts || [];
    const shipments = data?.shipments || [];

    const maxForecast = Math.max(1, ...forecast.map(f => f.expectedShipments));

    const filteredShipments = shipments.filter(s => {
        if (riskFilter === "All") return true;
        return (s.prediction?.riskLevel || "Unscored") === riskFilter;
    });

    return (
        <div className="pi-page">
            <div className="pi-header">
                <div>
                    <h1>Predictive Intelligence</h1>
                    <p>Proactive ETA forecasting, shipment delay risk scoring, demand outlook, and lane disruption analytics.</p>
                </div>
                <div className="pi-actions">
                    <button
                        type="button"
                        className="pi-btn"
                        onClick={loadDashboard}
                        disabled={loading || evaluating}
                    >
                        Refresh
                    </button>
                    <button
                        type="button"
                        className="pi-btn pi-btn-primary"
                        onClick={handleEvaluateAll}
                        disabled={loading || evaluating}
                    >
                        {evaluating ? "Evaluating..." : "Run Predictions Now"}
                    </button>
                </div>
            </div>

            {error && <div className="pi-error">{error}</div>}

            {loading && !data ? (
                <div className="pi-card">Loading predictive intelligence models and shipment metrics...</div>
            ) : (
                <>
                    {/* KPI Strip */}
                    <div className="pi-kpi-grid">
                        <div className="pi-kpi-card">
                            <span className="pi-kpi-label">Active Shipments</span>
                            <span className="pi-kpi-value">{kpis.totalActiveShipments ?? 0}</span>
                            <span className="pi-kpi-sub">Monitored in pipeline</span>
                        </div>
                        <div className="pi-kpi-card pi-kpi-danger">
                            <span className="pi-kpi-label">High-Risk Shipments</span>
                            <span className="pi-kpi-value">{kpis.highRiskCount ?? 0}</span>
                            <span className="pi-kpi-sub">{kpis.mediumRiskCount ?? 0} medium risk</span>
                        </div>
                        <div className="pi-kpi-card pi-kpi-warn">
                            <span className="pi-kpi-label">Predicted Late</span>
                            <span className="pi-kpi-value">{kpis.predictedLateCount ?? 0}</span>
                            <span className="pi-kpi-sub">Avg delay: {kpis.avgPredictedDelayMinutes ?? 0} min</span>
                        </div>
                        <div className="pi-kpi-card">
                            <span className="pi-kpi-label">Next 7-Day Demand</span>
                            <span className="pi-kpi-value">{kpis.next7DaysExpectedShipments ?? 0}</span>
                            <span className="pi-kpi-sub">Projected bookings</span>
                        </div>
                        <div className="pi-kpi-card">
                            <span className="pi-kpi-label">Active Alerts</span>
                            <span className="pi-kpi-value">{kpis.activeAlertsCount ?? 0}</span>
                            <span className="pi-kpi-sub">
                                {kpis.evaluatedActualsCount > 0
                                    ? `MAE: ${kpis.meanAbsoluteErrorMinutes} min`
                                    : "Awaiting completed runs"}
                            </span>
                        </div>
                    </div>

                    {/* Alerts + 7-Day Demand Forecast */}
                    <div className="pi-grid-2">
                        <div className="pi-card">
                            <div className="pi-card-header">
                                <h2>Actionable Risk & Anomaly Alerts</h2>
                                <span className="pi-badge pi-badge-neutral">{alerts.length} open</span>
                            </div>

                            {alerts.length === 0 ? (
                                <p style={{ color: "#64748b", fontSize: "0.88rem", margin: 0 }}>
                                    No unacknowledged predictive alerts. All monitored shipments are within expected parameters.
                                </p>
                            ) : (
                                <div className="pi-alert-list">
                                    {alerts.map(alert => (
                                        <div
                                            key={alert.id}
                                            className={`pi-alert-item ${(alert.severity || "").toLowerCase()}`}
                                        >
                                            <div>
                                                <div className="pi-alert-title">{alert.title}</div>
                                                <div className="pi-alert-msg">{alert.message}</div>
                                                {alert.recommendedAction && (
                                                    <div className="pi-alert-action">
                                                        Recommended: {alert.recommendedAction}
                                                    </div>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                className="pi-btn pi-btn-sm"
                                                onClick={() => handleAcknowledgeAlert(alert.id)}
                                            >
                                                Acknowledge
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="pi-card">
                            <div className="pi-card-header">
                                <h2>7-Day Shipment Demand Forecast</h2>
                                <span className="pi-badge pi-badge-neutral">28-day rolling baseline</span>
                            </div>

                            <div className="pi-forecast-bars">
                                {forecast.map(item => {
                                    const heightPct = Math.max(12, Math.round((item.expectedShipments / maxForecast) * 100));
                                    return (
                                        <div key={item.date} className="pi-bar-col" title={`${item.date}: ${item.expectedShipments} shipments`}>
                                            <span className="pi-bar-count">{item.expectedShipments}</span>
                                            <div className="pi-bar-fill" style={{ height: `${heightPct}%` }} />
                                            <span className="pi-bar-day">{item.day}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Shipment ETA & Delay Risk Table */}
                    <div className="pi-card">
                        <div className="pi-card-header">
                            <h2>Shipment ETA & Delay Risk Predictions</h2>
                            <div className="pi-filter-tabs">
                                {["All", "High", "Medium", "Low"].map(level => (
                                    <button
                                        key={level}
                                        type="button"
                                        className={`pi-tab ${riskFilter === level ? "active" : ""}`}
                                        onClick={() => setRiskFilter(level)}
                                    >
                                        {level}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="pi-table-wrap">
                            <table className="pi-table">
                                <thead>
                                    <tr>
                                        <th>Tracking #</th>
                                        <th>Lane</th>
                                        <th>Status</th>
                                        <th>Promised ETA</th>
                                        <th>Predicted ETA</th>
                                        <th>Variance</th>
                                        <th>Delay Prob.</th>
                                        <th>Risk</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredShipments.length === 0 ? (
                                        <tr>
                                            <td colSpan="9" style={{ textAlign: "center", color: "#64748b", padding: "1.5rem" }}>
                                                No active shipments match this filter.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredShipments.map(s => {
                                            const p = s.prediction;
                                            return (
                                                <tr key={s.id}>
                                                    <td><strong>{s.trackingNumber}</strong></td>
                                                    <td>{s.origin} → {s.destination}</td>
                                                    <td>{s.status}</td>
                                                    <td>{formatUtc(s.expectedDeliveryUtc)}</td>
                                                    <td>{p ? formatUtc(p.predictedEtaUtc) : "Not evaluated"}</td>
                                                    <td>{p ? formatDelay(p.predictedDelayMinutes) : "—"}</td>
                                                    <td>{p ? `${Number(p.delayProbability).toFixed(0)}%` : "—"}</td>
                                                    <td>
                                                        <span className={riskBadgeClass(p?.riskLevel)}>
                                                            {p?.riskLevel || "Pending"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="pi-btn pi-btn-sm"
                                                            onClick={() => openShipmentDetails(s.id)}
                                                        >
                                                            Inspect
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Historical Route Risk Analysis */}
                    <div className="pi-card">
                        <div className="pi-card-header">
                            <h2>Historical Route Risk Analysis</h2>
                            <span className="pi-badge pi-badge-neutral">Corridor SLA reliability</span>
                        </div>

                        <div className="pi-table-wrap">
                            <table className="pi-table">
                                <thead>
                                    <tr>
                                        <th>Corridor</th>
                                        <th>Avg Transit Time</th>
                                        <th>On-Time Reliability</th>
                                        <th>Historical Late Rate</th>
                                        <th>Lane Risk</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {routeRisks.length === 0 ? (
                                        <tr>
                                            <td colSpan="5" style={{ textAlign: "center", color: "#64748b" }}>
                                                No corridor analytics available yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        routeRisks.map(r => (
                                            <tr key={r.lane}>
                                                <td><strong>{r.lane}</strong></td>
                                                <td>{r.avgTransitHours} hrs</td>
                                                <td>{Math.max(0, 100 - Number(r.lateRatePercent || 0))}%</td>
                                                <td>{r.lateRatePercent}%</td>
                                                <td>
                                                    <span className={riskBadgeClass(r.riskLevel)}>{r.riskLevel}</span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {/* Shipment Prediction & Tracking Drawer */}
            {selectedShipmentId && (
                <div className="pi-drawer-backdrop" onClick={() => setSelectedShipmentId(null)}>
                    <div className="pi-drawer" onClick={e => e.stopPropagation()}>
                        <div className="pi-card-header">
                            <h2>
                                {details?.shipment?.trackingNumber || `Shipment #${selectedShipmentId}`}
                            </h2>
                            <div className="pi-actions">
                                <button
                                    type="button"
                                    className="pi-btn pi-btn-sm pi-btn-primary"
                                    onClick={() => handleRecalculateSingle(selectedShipmentId)}
                                    disabled={detailsLoading}
                                >
                                    Recalculate
                                </button>
                                <button
                                    type="button"
                                    className="pi-btn pi-btn-sm"
                                    onClick={() => setSelectedShipmentId(null)}
                                >
                                    Close
                                </button>
                            </div>
                        </div>

                        {detailsLoading && !details ? (
                            <p>Loading prediction breakdown...</p>
                        ) : details ? (
                            <>
                                <div>
                                    <strong>Route:</strong> {details.shipment.origin} → {details.shipment.destination}<br />
                                    <strong>Status:</strong> {details.shipment.status} · <strong>Priority:</strong> {details.shipment.priority || "Standard"}<br />
                                    <strong>Promised Delivery:</strong> {formatUtc(details.shipment.expectedDeliveryUtc)}<br />
                                    <strong>Latest Predicted ETA:</strong>{" "}
                                    {details.predictions[0] ? formatUtc(details.predictions[0].predictedEtaUtc) : "None"}
                                </div>

                                <div>
                                    <h3 style={{ fontSize: "0.95rem", marginBottom: "0.5rem" }}>Contributing Risk Factors</h3>
                                    {details.predictions[0]?.factors?.length ? (
                                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                                            {details.predictions[0].factors.map((f, idx) => (
                                                <div key={idx} className="pi-factor-item">
                                                    <span>{f.factor}</span>
                                                    {f.impactMinutes > 0 && (
                                                        <strong>+{f.impactMinutes}m</strong>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p style={{ color: "#64748b", fontSize: "0.85rem" }}>No risk factors recorded.</p>
                                    )}
                                </div>

                                <div>
                                    <h3 style={{ fontSize: "0.95rem", marginBottom: "0.5rem" }}>Tracking Event History</h3>
                                    {details.trackingEvents?.length ? (
                                        <div className="pi-timeline">
                                            {details.trackingEvents.map(ev => (
                                                <div key={ev.id} className="pi-timeline-node">
                                                    <strong>{ev.status}</strong> ({ev.location || "N/A"}) — {formatUtc(ev.eventTimestampUtc)}
                                                    <div style={{ color: "#64748b" }}>{ev.description}</div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p style={{ color: "#64748b", fontSize: "0.85rem" }}>No tracking events recorded yet.</p>
                                    )}
                                </div>
                            </>
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    );
}