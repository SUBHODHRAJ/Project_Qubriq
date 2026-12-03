import { useEffect, useState } from "react";
import { analyticsService } from "../services/analyticsService";
import "../styles/dashboard.css";
import "../styles/analytics.css";

const number = value => Number(value || 0).toLocaleString();

const percent = value =>
    `${Number(value || 0).toFixed(1)}%`;

function Metric({ label, value, note }) {
    return (
        <article className="dashboard-card analytics-metric">
            <span>{label}</span>
            <strong>{value}</strong>
            {note && <small>{note}</small>}
        </article>
    );
}

function BarList({ title, items, nameKey, valueKey, emptyText = "No records available." }) {
    const maximum = Math.max(1, ...items.map(item => Number(item[valueKey] || 0)));

    return (
        <article className="dashboard-card analytics-panel">
            <h2>{title}</h2>
            {items.length === 0 && <p className="analytics-empty">{emptyText}</p>}

            {items.map((item, index) => {
                const value = Number(item[valueKey] || 0);
                const width = Math.max(0, value / maximum * 100);

                return (
                    <div className="analytics-bar-item" key={`${item[nameKey]}-${index}`}>
                        <div className="analytics-bar-label">
                            <span>{item[nameKey] || "Unknown"}</span>
                            <strong>{number(value)}</strong>
                        </div>
                        <div className="analytics-bar-track">
                            <div className="analytics-bar-fill" style={{ width: `${width}%` }} />
                        </div>
                    </div>
                );
            })}
        </article>
    );
}

function AnalyticsPage() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    async function load() {
        setLoading(true);
        setError("");

        try {
            const result = await analyticsService.getOverview();
            setData(result);
        } catch (err) {
            setError(err.message || "Unable to load analytics.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, []);

    if (loading) {
        return (
            <section className="module-page analytics-page">
                <h1>Analytics</h1>
                <div className="dashboard-card analytics-message">Loading operational analytics...</div>
            </section>
        );
    }

    if (error) {
        return (
            <section className="module-page analytics-page">
                <div className="page-heading-row">
                    <div>
                        <h1>Analytics</h1>
                        <p>Operational performance and business intelligence.</p>
                    </div>
                    <button className="button-primary" onClick={load}>Retry</button>
                </div>
                <div className="analytics-error" role="alert">{error}</div>
            </section>
        );
    }

    if (!data) return null;

    const s = data.shipments || {};
    const c = data.customers || {};
    const f = data.fleet || {};
    const r = data.routes || {};
    const o = data.optimization || {};
    const compliance = data.compliance || {};
    const disruptions = data.disruptions || {};

    const trendMaximum = Math.max(1, ...(s.monthlyTrend || []).map(x => x.count || 0));

    return (
        <section className="module-page analytics-page">
            <div className="page-heading-row">
                <div>
                    <span className="analytics-eyebrow">BUSINESS INTELLIGENCE</span>
                    <h1>Analytics</h1>
                    <p>Operational performance and logistics network insights.</p>
                </div>
                <button className="button-secondary" onClick={load}>↻ Refresh data</button>
            </div>

            <div className="analytics-updated">
                Data generated: {data.generatedAtUtc
                    ? new Date(data.generatedAtUtc).toLocaleString()
                    : "—"}
            </div>

            <div className="analytics-section-heading">
                <h2>Shipment performance</h2>
                <span>Based on recorded shipment data</span>
            </div>

            <div className="analytics-metric-grid">
                <Metric label="Total shipments" value={number(s.total)} />
                <Metric label="Active shipments" value={number(s.active)} />
                <Metric label="Delivered shipments" value={number(s.delivered)} />
                <Metric label="Overdue shipments" value={number(s.overdue)} />
                <Metric label="Delivery rate" value={percent(s.deliveryRatePercent)} />
                <Metric label="Cancelled" value={number(s.cancelled)} />
            </div>

            <div className="analytics-grid-two">
                <article className="dashboard-card analytics-panel">
                    <h2>Six-month shipment trend</h2>
                    <div className="analytics-trend">
                        {(s.monthlyTrend || []).map(item => (
                            <div className="analytics-trend-column" key={item.month}>
                                <strong>{number(item.count)}</strong>
                                <div className="analytics-trend-track">
                                    <div
                                        className="analytics-trend-fill"
                                        style={{ height: `${Math.max(3, item.count / trendMaximum * 100)}%` }}
                                    />
                                </div>
                                <span>{item.month}</span>
                            </div>
                        ))}
                    </div>
                </article>

                <BarList
                    title="Shipment status breakdown"
                    items={s.statusBreakdown || []}
                    nameKey="status"
                    valueKey="count"
                />
            </div>

            <div className="analytics-section-heading">
                <h2>Customer and fleet performance</h2>
                <span>Current recorded resources</span>
            </div>

            <div className="analytics-metric-grid">
                <Metric label="Total customers" value={number(c.total)} />
                <Metric label="Active customers" value={number(c.active)} />
                <Metric label="Total vehicles" value={number(f.totalVehicles)} />
                <Metric label="Available vehicles" value={number(f.availableVehicles)} />
                <Metric label="Available drivers" value={number(f.availableDrivers)} />
                <Metric label="Active assignments" value={number(f.activeAssignments)} />
                <Metric label="Vehicle utilization" value={percent(f.vehicleUtilizationPercent)} />
            </div>

            <div className="analytics-grid-two">
                <BarList
                    title="Top customers by shipment volume"
                    items={c.topCustomers || []}
                    nameKey="customer"
                    valueKey="shipments"
                />

                <article className="dashboard-card analytics-panel">
                    <h2>Fleet availability</h2>
                    <div className="analytics-fleet-row">
                        <span>Available vehicles</span>
                        <strong>{number(f.availableVehicles)} / {number(f.totalVehicles)}</strong>
                    </div>
                    <div className="analytics-progress">
                        <div style={{
                            width: `${f.totalVehicles ? f.availableVehicles / f.totalVehicles * 100 : 0}%`
                        }} />
                    </div>
                    <div className="analytics-fleet-row">
                        <span>Available drivers</span>
                        <strong>{number(f.availableDrivers)} / {number(f.totalDrivers)}</strong>
                    </div>
                    <div className="analytics-progress">
                        <div style={{
                            width: `${f.totalDrivers ? f.availableDrivers / f.totalDrivers * 100 : 0}%`
                        }} />
                    </div>
                    <p className="analytics-footnote">
                        Vehicle utilization is based on distinct vehicles with active assignments.
                    </p>
                </article>
            </div>

            <div className="analytics-section-heading">
                <h2>Transportation and loading</h2>
                <span>Saved route plans and optimization runs</span>
            </div>

            <div className="analytics-metric-grid">
                <Metric label="Route plans" value={number(r.total)} />
                <Metric label="Planned routes" value={number(r.planned)} />
                <Metric label="Dispatched routes" value={number(r.dispatched)} />
                <Metric label="Completed routes" value={number(r.completed)} />
                <Metric label="Planned distance" value={`${number(r.totalDistanceKm)} km`} />
                <Metric label="Average route distance" value={`${number(r.averageDistanceKm)} km`} />
                <Metric label="Optimization runs" value={number(o.totalRuns)} />
                <Metric label="Feasible runs" value={number(o.feasibleRuns)} />
                <Metric label="Avg. weight utilization" value={percent(o.averageWeightUtilizationPercent)} />
                <Metric label="Avg. volume utilization" value={percent(o.averageVolumeUtilizationPercent)} />
            </div>

            <div className="analytics-section-heading">
                <h2>Compliance and network intelligence</h2>
                <span>Recorded documents and reported disruptions</span>
            </div>

            <div className="analytics-grid-two">
                <article className="dashboard-card analytics-panel">
                    <h2>Compliance overview</h2>
                    <div className="analytics-summary-row">
                        <span>Total E-Way Bills</span>
                        <strong>{number(compliance.totalEWayBills)}</strong>
                    </div>
                    {(compliance.eWayBillStatuses || []).map(item => (
                        <div className="analytics-summary-row" key={item.status}>
                            <span>{item.status}</span>
                            <strong>{number(item.count)}</strong>
                        </div>
                    ))}
                    <div className="analytics-summary-row">
                        <span>Delivery proofs recorded</span>
                        <strong>{number(compliance.deliveryProofs)}</strong>
                    </div>
                </article>

                <article className="dashboard-card analytics-panel">
                    <h2>Network disruptions</h2>
                    <div className="analytics-summary-row">
                        <span>Currently active</span>
                        <strong>{number(disruptions.active)}</strong>
                    </div>
                    {(disruptions.severityBreakdown || []).map(item => (
                        <div className="analytics-summary-row" key={item.severity}>
                            <span>{item.severity} severity</span>
                            <strong>{number(item.count)}</strong>
                        </div>
                    ))}
                </article>
            </div>

            <div className="analytics-disclaimer">
                <strong>Data interpretation</strong>
                <p>
                    Analytics uses saved records from Qubriq's database. Route distances and
                    durations are planned estimates, not live GPS measurements. Loading
                    utilization reflects recorded optimization runs and is not a guarantee
                    of actual vehicle loading.
                </p>
            </div>
        </section>
    );
}

export default AnalyticsPage;
