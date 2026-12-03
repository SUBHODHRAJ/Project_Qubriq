import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { dispatcherService } from "../services/dispatcherService";
import { analyticsService } from "../services/analyticsService";
import { predictiveService } from "../services/predictiveService";
import { complianceService } from "../services/complianceService";
import { loadOptimizationService } from "../services/loadOptimizationService";
import { routePlanningService } from "../services/routePlanningService";
import {
    Button,
    EmptyState,
    ErrorState,
    KpiCard,
    LoadingSkeleton,
    PageHeader,
    StatusBadge
} from "../components/ui";
import "../styles/dashboard.css";
import "../styles/dispatcher.css";

function CommandCenterPage() {
    const { hasRole } = useAuth();
    const isAdmin = hasRole("Admin");

    const [dashboard, setDashboard] = useState(null);
    const [analytics, setAnalytics] = useState(null);
    const [predictions, setPredictions] = useState(null);
    const [compliance, setCompliance] = useState(null);
    const [pendingApprovals, setPendingApprovals] = useState([]);
    const [routes, setRoutes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        const results = await Promise.allSettled([
            dispatcherService.getDashboard(),
            analyticsService.getOverview(),
            predictiveService.getPredictions(),
            complianceService.getSummary(),
            loadOptimizationService.getPendingApprovals(),
            routePlanningService.getAll()
        ]);

        if (results[0].status === "fulfilled") {
            setDashboard(results[0].value);
        } else {
            setError(results[0].reason?.message || "Dashboard could not be loaded.");
        }

        if (results[1].status === "fulfilled") setAnalytics(results[1].value);
        if (results[2].status === "fulfilled") setPredictions(results[2].value);
        if (results[3].status === "fulfilled") setCompliance(results[3].value);
        if (results[4].status === "fulfilled") {
            setPendingApprovals(Array.isArray(results[4].value) ? results[4].value : []);
        }
        if (results[5].status === "fulfilled") {
            setRoutes(Array.isArray(results[5].value) ? results[5].value : []);
        }

        setLoading(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const statusBreakdown = analytics?.shipments?.statusBreakdown || [];
    const maxStatusCount = Math.max(1, ...statusBreakdown.map((s) => s.count || 0));
    const predSummary = predictions?.summary || {};
    const complianceAlerts = (compliance?.expiringSoon ?? 0) + (compliance?.expired ?? 0);
    const recentRoutes = routes.slice(0, 5);

    return (
        <section className="module-page dispatcher-page">
            <PageHeader
                breadcrumbs={[{ label: "Qubriq" }, { label: isAdmin ? "Admin Command Center" : "Operations Command Center" }]}
                title={isAdmin ? "Executive Operations Command Center" : "Operations & Dispatch Command Center"}
                subtitle="Real-time operational overview backed by MySQL shipment, fleet, compliance, and risk records."
                actions={
                    <>
                        <Button variant="secondary" onClick={load} disabled={loading}>
                            ↻ Refresh
                        </Button>
                        <Link to="/app/bookings" className="qb-btn qb-btn-secondary">
                            Review Bookings
                        </Link>
                        {isAdmin ? (
                            <Link to="/app/finance" className="qb-btn qb-btn-primary">
                                Finance & Billing
                            </Link>
                        ) : (
                            <Link to="/app/load-optimization" className="qb-btn qb-btn-primary">
                                3D Load Optimization
                            </Link>
                        )}
                    </>
                }
            />

            {loading && <LoadingSkeleton rows={5} />}
            {!loading && error && <ErrorState message={error} onRetry={load} />}

            {!loading && !error && (
                <>
                    <div className="qb-kpi-grid">
                        <KpiCard
                            label="Total Shipments"
                            value={analytics?.shipments?.total ?? dashboard?.bookings?.total ?? 0}
                            note={`${dashboard?.bookings?.confirmed ?? 0} confirmed`}
                        />
                        <KpiCard
                            label="Active Shipments"
                            value={dashboard?.shipments?.active ?? 0}
                            note="Assigned, PickedUp, InTransit"
                        />
                        <KpiCard
                            label="Delivered"
                            value={dashboard?.shipments?.delivered ?? 0}
                            note={`${analytics?.shipments?.deliveryRatePercent ?? 0}% completion rate`}
                        />
                        <KpiCard
                            label="Pending Bookings"
                            value={dashboard?.bookings?.pending ?? 0}
                            note="Draft / awaiting confirmation"
                        />
                        <KpiCard
                            label="Available Fleet"
                            value={`${dashboard?.fleet?.availableVehicles ?? 0} / ${analytics?.fleet?.totalVehicles ?? 0}`}
                            note={`${dashboard?.fleet?.availableDrivers ?? 0} drivers available`}
                        />
                        <KpiCard
                            label="Pending Approvals"
                            value={pendingApprovals.length}
                            note="Loading plans awaiting review"
                        />
                        <KpiCard
                            label="Compliance Alerts"
                            value={complianceAlerts}
                            note={`${compliance?.expiringSoon ?? 0} expiring, ${compliance?.expired ?? 0} expired`}
                        />
                        <KpiCard
                            label={isAdmin ? "Customers" : "High/Critical Risk"}
                            value={
                                isAdmin
                                    ? (analytics?.customers?.active ?? 0)
                                    : ((predSummary.critical ?? 0) + (predSummary.high ?? 0))
                            }
                            note={
                                isAdmin
                                    ? `${analytics?.customers?.total ?? 0} total organizations`
                                    : `${predSummary.overdue ?? 0} overdue shipments`
                            }
                        />
                    </div>

                    <div className="dispatcher-section-grid" style={{ marginBottom: 18 }}>
                        <article className="qb-card">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                <h2 className="qb-card-title" style={{ margin: 0 }}>Shipment Status Distribution</h2>
                                <Link to="/app/analytics" style={{ fontSize: 12, color: "#2563eb", textDecoration: "none" }}>
                                    Full analytics →
                                </Link>
                            </div>
                            {statusBreakdown.length === 0 ? (
                                <EmptyState title="No shipments recorded" description="Create a booking to populate status analytics." />
                            ) : (
                                <div style={{ display: "grid", gap: 10 }}>
                                    {statusBreakdown.map((item) => {
                                        const pct = Math.round(((item.count || 0) / maxStatusCount) * 100);
                                        return (
                                            <div key={item.status}>
                                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                                                    <StatusBadge status={item.status} />
                                                    <strong>{item.count}</strong>
                                                </div>
                                                <div style={{ height: 7, background: "#e2e8f0", borderRadius: 999, overflow: "hidden" }}>
                                                    <div style={{ width: `${pct}%`, height: "100%", background: "#2563eb" }} />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </article>

                        <article className="qb-card">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                <h2 className="qb-card-title" style={{ margin: 0 }}>Risk & Compliance Summary</h2>
                                <Link to="/app/predictions" style={{ fontSize: 12, color: "#2563eb", textDecoration: "none" }}>
                                    Inspect risks →
                                </Link>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                                <div style={{ padding: 10, background: "#fef3f2", borderRadius: 6, border: "1px solid #fecdca" }}>
                                    <div style={{ fontSize: 11, color: "#b42318", fontWeight: 700 }}>CRITICAL RISK</div>
                                    <strong style={{ fontSize: 20, color: "#b42318" }}>{predSummary.critical ?? 0}</strong>
                                </div>
                                <div style={{ padding: 10, background: "#fffaeb", borderRadius: 6, border: "1px solid #fedf89" }}>
                                    <div style={{ fontSize: 11, color: "#b54708", fontWeight: 700 }}>HIGH / OVERDUE</div>
                                    <strong style={{ fontSize: 20, color: "#b54708" }}>{(predSummary.high ?? 0) + (predSummary.overdue ?? 0)}</strong>
                                </div>
                                <div style={{ padding: 10, background: "#eff6ff", borderRadius: 6, border: "1px solid #bfdbfe" }}>
                                    <div style={{ fontSize: 11, color: "#1d4ed8", fontWeight: 700 }}>UNASSIGNED OPS</div>
                                    <strong style={{ fontSize: 20, color: "#1d4ed8" }}>{predSummary.unassigned ?? 0}</strong>
                                </div>
                                <div style={{ padding: 10, background: "#ecfdf3", borderRadius: 6, border: "1px solid #abefc6" }}>
                                    <div style={{ fontSize: 11, color: "#067647", fontWeight: 700 }}>ACTIVE E-WAY BILLS</div>
                                    <strong style={{ fontSize: 20, color: "#067647" }}>{compliance?.active ?? 0}</strong>
                                </div>
                            </div>
                        </article>
                    </div>

                    <div className="dispatcher-section-grid">
                        <article className="qb-card">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                <h2 className="qb-card-title" style={{ margin: 0 }}>Pending Loading Approvals</h2>
                                <Link to="/app/load-optimization" style={{ fontSize: 12, color: "#2563eb", textDecoration: "none" }}>
                                    Review plans →
                                </Link>
                            </div>
                            {pendingApprovals.length === 0 ? (
                                <EmptyState title="No pending loading approvals" description="All generated 3D loading plans have been reviewed." />
                            ) : (
                                <div style={{ display: "grid", gap: 8 }}>
                                    {pendingApprovals.slice(0, 5).map((run) => (
                                        <div key={run.runId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                                            <div>
                                                <strong style={{ fontSize: 13 }}>{run.trackingNumber}</strong>
                                                <div style={{ fontSize: 12, color: "#64748b" }}>
                                                    {run.vehicleRegistration} · {run.placedPackages}/{run.totalPackages} placed ({Number(run.volumeUtilizationPercent || 0).toFixed(1)}% vol)
                                                </div>
                                            </div>
                                            <StatusBadge status={run.approvalStatus || "Pending"} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </article>

                        <article className="qb-card">
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                <h2 className="qb-card-title" style={{ margin: 0 }}>Recent Route Plans & Dispatches</h2>
                                <Link to="/app/routes" style={{ fontSize: 12, color: "#2563eb", textDecoration: "none" }}>
                                    Open routes →
                                </Link>
                            </div>
                            {recentRoutes.length === 0 ? (
                                <EmptyState title="No route plans yet" description="Create a route plan for an assigned shipment." />
                            ) : (
                                <div style={{ display: "grid", gap: 8 }}>
                                    {recentRoutes.map((route) => (
                                        <div key={route.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                                            <div>
                                                <strong style={{ fontSize: 13 }}>{route.trackingNumber}</strong>
                                                <div style={{ fontSize: 12, color: "#64748b" }}>
                                                    {route.origin} → {route.destination} ({route.plannedDistanceKm} km)
                                                </div>
                                            </div>
                                            <StatusBadge status={route.status} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </article>
                    </div>

                    <p className="dispatcher-updated" style={{ marginTop: 14 }}>
                        Last refreshed: {dashboard?.generatedAtUtc ? new Date(dashboard.generatedAtUtc).toLocaleString() : "—"}
                    </p>
                </>
            )}
        </section>
    );
}

export default CommandCenterPage;
