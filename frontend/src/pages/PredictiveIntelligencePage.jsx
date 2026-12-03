import { useCallback, useEffect, useMemo, useState } from "react";
import { predictiveService } from "../services/predictiveService";
import "../styles/dashboard.css";
import "../styles/predictive-intelligence.css";

const formatDate = value => {
    if (!value) return "Not set";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Not set"
        : date.toLocaleString();
};

const riskClass = value =>
    String(value || "low").toLowerCase();

function PredictiveIntelligencePage() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [riskFilter, setRiskFilter] = useState("All");
    const [selected, setSelected] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const result = await predictiveService.getPredictions();
            setData(result);
        } catch (err) {
            setError(err.message || "Unable to load predictive intelligence.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const summary = data?.summary || {};
    const items = data?.items || [];

    const filteredItems = useMemo(() => {
        const term = search.trim().toLowerCase();

        return items.filter(item => {
            const matchesSearch = !term || [
                item.trackingNumber,
                item.origin,
                item.destination,
                item.status,
                item.cargoName
            ].some(value =>
                String(value || "").toLowerCase().includes(term)
            );

            const matchesRisk =
                riskFilter === "All" || item.riskLevel === riskFilter;

            return matchesSearch && matchesRisk;
        });
    }, [items, search, riskFilter]);

    return (
        <section className="module-page predictive-page">
            <header className="predictive-header">
                <div>
                    <span className="predictive-eyebrow">
                        INTELLIGENCE / DELIVERY RISK
                    </span>
                    <h1>Predictive Intelligence</h1>
                    <p>
                        Identify delivery risks using shipment schedules,
                        route estimates and fleet assignment records.
                    </p>
                </div>

                <button
                    type="button"
                    className="button-secondary"
                    onClick={load}
                    disabled={loading}
                >
                    ↻ Refresh assessment
                </button>
            </header>

            <div className="predictive-notice">
                <strong>Assessment method: Rule-based operational analysis</strong>
                <p>
                    Risk levels are calculated from actual shipment, assignment
                    and route records. This version does not use a trained
                    machine-learning model or external traffic data.
                </p>
                {data?.generatedAtUtc && (
                    <small>
                        Last assessment: {formatDate(data.generatedAtUtc)}
                    </small>
                )}
            </div>

            {error && (
                <div className="dispatcher-error" role="alert">{error}</div>
            )}

            <div className="predictive-metrics">
                <article>
                    <span>Total shipments</span>
                    <strong>{summary.total ?? 0}</strong>
                    <small>Assessed records</small>
                </article>
                <article className="critical">
                    <span>Critical risk</span>
                    <strong>{summary.critical ?? 0}</strong>
                    <small>Immediate review</small>
                </article>
                <article className="high">
                    <span>High risk</span>
                    <strong>{summary.high ?? 0}</strong>
                    <small>Requires attention</small>
                </article>
                <article className="medium">
                    <span>Medium risk</span>
                    <strong>{summary.medium ?? 0}</strong>
                    <small>Monitor closely</small>
                </article>
                <article>
                    <span>Overdue</span>
                    <strong>{summary.overdue ?? 0}</strong>
                    <small>Past expected delivery</small>
                </article>
                <article>
                    <span>Unassigned</span>
                    <strong>{summary.unassigned ?? 0}</strong>
                    <small>Operational shipments</small>
                </article>
            </div>

            <section className="predictive-panel">
                <div className="predictive-panel-heading">
                    <div>
                        <h2>Shipment Risk Assessment</h2>
                        <p>
                            {filteredItems.length} of {items.length} shipments displayed
                        </p>
                    </div>

                    <div className="predictive-filters">
                        <input
                            type="search"
                            placeholder="Search tracking number or route..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                        <select
                            value={riskFilter}
                            onChange={e => setRiskFilter(e.target.value)}
                            aria-label="Filter by risk level"
                        >
                            <option value="All">All risk levels</option>
                            <option value="Critical">Critical</option>
                            <option value="High">High</option>
                            <option value="Medium">Medium</option>
                            <option value="Low">Low</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="predictive-empty">
                        Calculating shipment risk...
                    </div>
                ) : (
                    <div className="predictive-table-wrap">
                        <table className="predictive-table">
                            <thead>
                                <tr>
                                    <th>Shipment</th>
                                    <th>Delivery schedule</th>
                                    <th>Fleet</th>
                                    <th>Route plan</th>
                                    <th>Risk score</th>
                                    <th>Risk level</th>
                                    <th>Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredItems.map(item => (
                                    <tr key={item.shipmentId}>
                                        <td>
                                            <strong>{item.trackingNumber}</strong>
                                            <small>
                                                {item.origin} → {item.destination}
                                            </small>
                                            <small>Status: {item.status}</small>
                                        </td>
                                        <td>{formatDate(item.expectedDeliveryUtc)}</td>
                                        <td>
                                            <span className={
                                                item.hasActiveAssignment
                                                    ? "predictive-good"
                                                    : "predictive-warning"
                                            }>
                                                {item.hasActiveAssignment
                                                    ? "Assigned"
                                                    : "Not assigned"}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={
                                                item.hasRoutePlan
                                                    ? "predictive-good"
                                                    : "predictive-warning"
                                            }>
                                                {item.hasRoutePlan
                                                    ? item.routeStatus || "Recorded"
                                                    : "No route plan"}
                                            </span>
                                            {item.routeEstimatedArrivalUtc && (
                                                <small>
                                                    ETA: {formatDate(item.routeEstimatedArrivalUtc)}
                                                </small>
                                            )}
                                        </td>
                                        <td>
                                            <strong>{item.riskScore}/100</strong>
                                            <div className="predictive-score-track">
                                                <span
                                                    className={riskClass(item.riskLevel)}
                                                    style={{ width: `${item.riskScore}%` }}
                                                />
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`predictive-risk ${riskClass(item.riskLevel)}`}>
                                                {item.riskLevel}
                                            </span>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className="predictive-detail-button"
                                                onClick={() => setSelected(item)}
                                            >
                                                View analysis
                                            </button>
                                        </td>
                                    </tr>
                                ))}

                                {!filteredItems.length && (
                                    <tr>
                                        <td colSpan="7" className="predictive-empty">
                                            No shipments match the selected filters.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {selected && (
                <div className="predictive-modal-backdrop"
                    onClick={() => setSelected(null)}
                    role="presentation"
                >
                    <section
                        className="predictive-detail-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="predictive-detail-title"
                        onClick={event => event.stopPropagation()}
                    >
                        <div className="predictive-detail-heading">
                            <div>
                                <span className="predictive-eyebrow">
                                    SHIPMENT RISK REPORT
                                </span>
                                <h2 id="predictive-detail-title">
                                    {selected.trackingNumber}
                                </h2>
                                <p>
                                    {selected.origin} → {selected.destination}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelected(null)}
                                aria-label="Close analysis"
                            >
                                ×
                            </button>
                        </div>

                        <div className="predictive-detail-score">
                            <strong>{selected.riskScore}/100</strong>
                            <span className={`predictive-risk ${riskClass(selected.riskLevel)}`}>
                                {selected.riskLevel} risk
                            </span>
                        </div>

                        <h3>Risk factors</h3>
                        <ul className="predictive-reason-list">
                            {(selected.riskReasons || []).map((reason, index) => (
                                <li key={index}>{reason}</li>
                            ))}
                        </ul>

                        <h3>Recommended actions</h3>
                        <ul className="predictive-recommendation-list">
                            {(selected.recommendations || []).map((action, index) => (
                                <li key={index}>{action}</li>
                            ))}
                        </ul>

                        <div className="predictive-detail-meta">
                            <span>Shipment status: {selected.status}</span>
                            <span>
                                Expected delivery: {formatDate(selected.expectedDeliveryUtc)}
                            </span>
                            <span>
                                Active fleet assignment: {selected.hasActiveAssignment ? "Yes" : "No"}
                            </span>
                            <span>
                                Route plan recorded: {selected.hasRoutePlan ? "Yes" : "No"}
                            </span>
                        </div>
                    </section>
                </div>
            )}

            <footer className="predictive-footer">
                <strong>Decision-support notice</strong>
                <p>
                    These indicators are operational rules, not guaranteed
                    predictions. Review shipment records and contact the
                    responsible dispatcher before changing delivery commitments.
                </p>
            </footer>
        </section>
    );
}

export default PredictiveIntelligencePage;
