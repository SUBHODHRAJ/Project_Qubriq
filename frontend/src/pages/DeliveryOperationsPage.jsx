import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Navigation, Package, RefreshCw, Truck } from "lucide-react";
import { deliveryOperationsService } from "../services/deliveryOperationsService";
import { dispatcherService } from "../services/dispatcherService";
import {
    Button,
    EmptyState,
    ErrorState,
    KpiCard,
    LoadingSkeleton,
    PageHeader,
    StatusBadge,
    Tabs,
    useToast
} from "../components/ui";
import "../styles/dashboard.css";
import "../styles/dispatcher.css";

function nextStatus(status) {
    if (status === "Assigned") return "PickedUp";
    if (status === "PickedUp") return "InTransit";
    if (status === "InTransit") return "Delivered";
    return null;
}

function DeliveryOperationsPage() {
    const toast = useToast();
    const [data, setData] = useState({
        totalActiveAssignments: 0,
        assigned: 0,
        pickedUp: 0,
        inTransit: 0,
        deliveries: []
    });
    const [unassigned, setUnassigned] = useState([]);
    const [viewTab, setViewTab] = useState("active");
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState("");

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const [delRes, confirmedRes] = await Promise.all([
                deliveryOperationsService.getDeliveries({ search, status }),
                dispatcherService.getShipments(search, "Confirmed")
            ]);

            setData({
                totalActiveAssignments: delRes.totalActiveAssignments ?? 0,
                assigned: delRes.assigned ?? 0,
                pickedUp: delRes.pickedUp ?? 0,
                inTransit: delRes.inTransit ?? 0,
                deliveries: delRes.deliveries ?? []
            });

            const activeIds = new Set((delRes.deliveries ?? []).map(d => d.shipmentId));
            const unassignedList = (Array.isArray(confirmedRes) ? confirmedRes : [])
                .filter(s => s.status === "Confirmed" && !activeIds.has(s.id));
            setUnassigned(unassignedList);
        } catch (err) {
            setError(err.message || "Unable to load shipments and delivery operations.");
        } finally {
            setLoading(false);
        }
    }, [search, status]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadAll();
        }, 250);
        return () => clearTimeout(timer);
    }, [loadAll]);

    async function advanceShipment(item) {
        const target = nextStatus(item.shipmentStatus);
        if (!target) return;
        setBusyId(item.shipmentId);
        try {
            await dispatcherService.updateShipmentStatus(item.shipmentId, target);
            toast.success(`${item.trackingNumber} updated to ${target}.`);
            await loadAll();
        } catch (err) {
            toast.error(err.message || "Unable to update shipment status.");
        } finally {
            setBusyId(null);
        }
    }

    const consolidatedLoads = useMemo(() => {
        const map = new Map();
        for (const item of data.deliveries) {
            const key = `${item.vehicleId}-${item.driverId}`;
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    vehicleRegistration: item.vehicleRegistration,
                    vehicleType: item.vehicleType,
                    vehicleCapacityKg: Number(item.vehicleCapacityKg || 0),
                    driverName: item.driverName,
                    driverPhone: item.driverPhone,
                    items: [],
                    totalWeightKg: 0,
                    totalPackages: 0
                });
            }
            const group = map.get(key);
            group.items.push(item);
            group.totalWeightKg += Number(item.totalWeightKg || 0);
            group.totalPackages += Number(item.packageCount || 0);
        }
        return Array.from(map.values());
    }, [data.deliveries]);

    return (
        <section className="module-page dispatcher-page">
            <PageHeader
                breadcrumbs={[
                    { label: "Qubriq", to: "/app/overview" },
                    { label: "Shipments & Deliveries" }
                ]}
                title="Shipments & Delivery Operations"
                subtitle="Monitor active transit packages, consolidated vehicle loads, and unassigned confirmed shipments in one place."
                actions={
                    <Button variant="primary" onClick={loadAll} disabled={loading}>
                        <RefreshCw size={14} aria-hidden="true" />
                        {loading ? "Refreshing..." : "Refresh"}
                    </Button>
                }
            />

            {error && <ErrorState message={error} onRetry={loadAll} />}

            <div className="qb-kpi-grid">
                <KpiCard
                    label="Active Packages"
                    value={data.totalActiveAssignments}
                    note={`${consolidatedLoads.length} active vehicle load(s)`}
                    icon={<Truck size={18} />}
                />
                <KpiCard
                    label="Unassigned Shipments"
                    value={unassigned.length}
                    note="Confirmed / awaiting approval"
                    icon={<Clock size={18} />}
                />
                <KpiCard
                    label="Picked Up"
                    value={data.pickedUp}
                    note="Loaded at origin hub"
                    icon={<Package size={18} />}
                />
                <KpiCard
                    label="In Transit"
                    value={data.inTransit}
                    note="Moving along active corridors"
                    icon={<Navigation size={18} />}
                />
            </div>

            <div className="dashboard-card dispatcher-panel">
                <Tabs
                    tabs={[
                        { id: "active", label: `Active Packages (${data.deliveries.length})` },
                        { id: "unassigned", label: `Unassigned Shipments (${unassigned.length})` },
                        { id: "consolidated", label: `Consolidated Vehicle Loads (${consolidatedLoads.length})` }
                    ]}
                    activeId={viewTab}
                    onChange={setViewTab}
                />

                <div className="delivery-filter-row">
                    <input
                        type="search"
                        placeholder="Search tracking, customer, cargo, driver, vehicle or hub..."
                        value={search}
                        onChange={event => setSearch(event.target.value)}
                    />

                    {viewTab === "active" && (
                        <select
                            value={status}
                            onChange={event => setStatus(event.target.value)}
                        >
                            <option value="">All active statuses</option>
                            <option value="Assigned">Assigned</option>
                            <option value="PickedUp">Picked up</option>
                            <option value="InTransit">In transit</option>
                        </select>
                    )}
                </div>

                {loading && <LoadingSkeleton rows={4} />}

                {!loading && viewTab === "active" && data.deliveries.length === 0 && (
                    <EmptyState
                        title="No active delivery packages found"
                        description="Approve auto-assigned bookings in Fleet & Planning or adjust your search filter."
                    />
                )}

                {!loading && viewTab === "active" && data.deliveries.length > 0 && (
                    <div className="dispatcher-table-wrap">
                        <table className="qb-table dispatcher-table">
                            <thead>
                                <tr>
                                    <th>Tracking &amp; Cargo</th>
                                    <th>Customer</th>
                                    <th>Hub Route</th>
                                    <th>Packages &amp; Weight</th>
                                    <th>Driver</th>
                                    <th>Vehicle</th>
                                    <th>Status</th>
                                    <th>Expected delivery</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.deliveries.map(item => {
                                    const next = nextStatus(item.shipmentStatus);
                                    return (
                                        <tr key={item.id}>
                                            <td>
                                                <strong>{item.trackingNumber}</strong>
                                                {item.cargoName && (
                                                    <small className="delivery-subtext">{item.cargoName}</small>
                                                )}
                                            </td>
                                            <td>{item.customerName || "—"}</td>
                                            <td>{item.origin} → {item.destination}</td>
                                            <td>
                                                <strong>{item.packageCount} pkg</strong>
                                                <small className="delivery-subtext">
                                                    {Number(item.totalWeightKg || 0).toLocaleString()} kg
                                                    {item.packageGroupsCount > 0 ? ` · ${item.packageGroupsCount} group(s)` : ""}
                                                </small>
                                            </td>
                                            <td>
                                                {item.driverName}
                                                {item.driverPhone && (
                                                    <small className="delivery-subtext">{item.driverPhone}</small>
                                                )}
                                            </td>
                                            <td>
                                                {item.vehicleRegistration}
                                                <small className="delivery-subtext">{item.vehicleType}</small>
                                            </td>
                                            <td><StatusBadge status={item.shipmentStatus} /></td>
                                            <td>
                                                {item.expectedDeliveryUtc
                                                    ? new Date(item.expectedDeliveryUtc).toLocaleDateString()
                                                    : "—"}
                                            </td>
                                            <td>
                                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                                    {next && (
                                                        <Button
                                                            variant="primary"
                                                            disabled={busyId === item.shipmentId}
                                                            onClick={() => advanceShipment(item)}
                                                        >
                                                            {busyId === item.shipmentId ? "Updating..." : `Mark ${next}`}
                                                        </Button>
                                                    )}
                                                    <Link className="qb-btn qb-btn-secondary" to={`/app/shipments/${item.shipmentId}`}>
                                                        View
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {!loading && viewTab === "unassigned" && unassigned.length === 0 && (
                    <EmptyState
                        title="No unassigned shipments"
                        description="All confirmed shipments have active vehicle assignments."
                    />
                )}

                {!loading && viewTab === "unassigned" && unassigned.length > 0 && (
                    <div className="dispatcher-table-wrap">
                        <table className="qb-table dispatcher-table">
                            <thead>
                                <tr>
                                    <th>Tracking &amp; Cargo</th>
                                    <th>Customer</th>
                                    <th>Hub Route</th>
                                    <th>Packages &amp; Weight</th>
                                    <th>Status</th>
                                    <th>Expected delivery</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {unassigned.map(item => (
                                    <tr key={item.id}>
                                        <td>
                                            <strong>{item.trackingNumber}</strong>
                                            {item.cargoName && (
                                                <small className="delivery-subtext">{item.cargoName}</small>
                                            )}
                                        </td>
                                        <td>{item.customerName || "—"}</td>
                                        <td>{item.origin} → {item.destination}</td>
                                        <td>
                                            <strong>{item.packageCount ?? 0} pkg</strong>
                                            <small className="delivery-subtext">
                                                {Number(item.totalWeightKg || 0).toLocaleString()} kg
                                            </small>
                                        </td>
                                        <td><StatusBadge status={item.status} /></td>
                                        <td>
                                            {item.expectedDeliveryUtc
                                                ? new Date(item.expectedDeliveryUtc).toLocaleDateString()
                                                : "—"}
                                        </td>
                                        <td>
                                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                                <Link className="qb-btn qb-btn-primary" to="/app/fleet">
                                                    Approve in Fleet
                                                </Link>
                                                <Link className="qb-btn qb-btn-secondary" to={`/app/shipments/${item.id}`}>
                                                    View
                                                </Link>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {!loading && viewTab === "consolidated" && consolidatedLoads.length === 0 && (
                    <EmptyState
                        title="No active vehicle loads"
                        description="Approved vehicle assignments will appear here grouped by truck and driver."
                    />
                )}

                {!loading && viewTab === "consolidated" && consolidatedLoads.length > 0 && (
                    <div style={{ display: "grid", gap: 16 }}>
                        {consolidatedLoads.map(load => {
                            const pct = load.vehicleCapacityKg > 0
                                ? Math.min(100, Math.round((load.totalWeightKg / load.vehicleCapacityKg) * 100))
                                : 0;
                            return (
                                <article
                                    key={load.key}
                                    style={{
                                        border: "1px solid #e2e8f0",
                                        borderRadius: 10,
                                        padding: 16,
                                        background: "#f8fafc",
                                        display: "grid",
                                        gap: 12
                                    }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
                                        <div>
                                            <strong style={{ fontSize: 14, color: "#172033" }}>
                                                {load.vehicleRegistration} · {load.vehicleType}
                                            </strong>
                                            <div className="qb-kpi-note" style={{ marginTop: 2 }}>
                                                Driver: <strong>{load.driverName}</strong> {load.driverPhone ? `(${load.driverPhone})` : ""} · {load.items.length} shipment(s) · {load.totalPackages} total pkg
                                            </div>
                                        </div>
                                        <div style={{ textAlign: "right", minWidth: 180 }}>
                                            <div className="qb-kpi-label" style={{ color: "#1d4ed8" }}>
                                                {load.totalWeightKg.toLocaleString()} / {load.vehicleCapacityKg.toLocaleString()} kg ({pct}%)
                                            </div>
                                            <div style={{ height: 6, background: "#e2e8f0", borderRadius: 99, marginTop: 4, overflow: "hidden" }}>
                                                <div style={{ width: `${pct}%`, height: "100%", background: "#2563eb" }} />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="dispatcher-table-wrap" style={{ background: "#ffffff", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                                        <table className="qb-table dispatcher-table">
                                            <thead>
                                                <tr>
                                                    <th>Tracking</th>
                                                    <th>Customer</th>
                                                    <th>Cargo</th>
                                                    <th>Route</th>
                                                    <th>Packages &amp; Weight</th>
                                                    <th>Status</th>
                                                    <th>Details</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {load.items.map(item => (
                                                    <tr key={item.id}>
                                                        <td><strong>{item.trackingNumber}</strong></td>
                                                        <td>{item.customerName || "—"}</td>
                                                        <td>{item.cargoName || "—"}</td>
                                                        <td>{item.origin} → {item.destination}</td>
                                                        <td>{item.packageCount} pkg · {Number(item.totalWeightKg || 0).toLocaleString()} kg</td>
                                                        <td><StatusBadge status={item.shipmentStatus} /></td>
                                                        <td>
                                                            <Link className="qb-btn qb-btn-secondary" to={`/app/shipments/${item.shipmentId}`}>
                                                                View
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
}

export default DeliveryOperationsPage;
