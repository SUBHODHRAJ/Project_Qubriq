import { useCallback, useEffect, useMemo, useState } from "react";
import { routePlanningService } from "../services/routePlanningService";
import { ConfirmDialog, useToast } from "../components/ui";
import { estimateRouteMetrics } from "../components/RouteSimulator";
import TimeOptimizedRouteMap from "../components/TimeOptimizedRouteMap";
import { resolveHubCode, findTimeOptimizedAndAlternateRoute } from "../utils/hubGraphSimulation";
import "../styles/dashboard.css";
import "../styles/route-planning.css";

const EMPTY_FORM = {
    shipmentId: "",
    assignmentId: "",
    plannedDistanceKm: "",
    estimatedDurationMinutes: "",
    plannedDepartureUtc: "",
    notes: ""
};

const STATUS_OPTIONS = [
    "All",
    "Planned",
    "Dispatched",
    "Completed",
    "Cancelled"
];

const statusClass = value =>
    String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

const formatDate = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const toLocalInput = value => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 16);
};

const formatDuration = value => {
    const minutes = Number(value || 0);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    return remaining ? `${hours}h ${remaining}m` : `${hours}h`;
};

function RoutePlanningPage() {
    const [plans, setPlans] = useState([]);
    const [shipments, setShipments] = useState([]);
    const [assignments, setAssignments] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const [tab, setTab] = useState("records");
    const [search, setSearch] = useState("");
    const [statusTarget, setStatusTarget] = useState(null);
    const [statusBusy, setStatusBusy] = useState(false);
    const toast = useToast();
    const [statusFilter, setStatusFilter] = useState("All");
    const [selectedTransitId, setSelectedTransitId] = useState("");
    const [form, setForm] = useState(EMPTY_FORM);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        const results = await Promise.allSettled([
            routePlanningService.getPlans(),
            routePlanningService.getShipments(),
            routePlanningService.getAssignments()
        ]);

        if (results[0].status === "fulfilled") {
            setPlans(results[0].value || []);
        } else {
            setError(results[0].reason?.message || "Unable to load route plans.");
        }

        if (results[1].status === "fulfilled") {
            setShipments(results[1].value || []);
        } else {
            setShipments([]);
        }

        if (results[2].status === "fulfilled") {
            setAssignments(results[2].value || []);
        } else {
            setAssignments([]);
        }

        setLoading(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const activeAssignments = useMemo(
        () => assignments.filter(item =>
            String(item.status || "").toLowerCase() === "active" &&
            !item.releasedAtUtc
        ),
        [assignments]
    );

    const availableShipments = useMemo(
        () => shipments.filter(item =>
            !["Delivered", "Cancelled"].includes(item.status)
        ),
        [shipments]
    );

    useEffect(() => {
        if (!selectedTransitId && availableShipments.length > 0) {
            setSelectedTransitId(String(availableShipments[0].id));
        }
    }, [availableShipments, selectedTransitId]);

    const selectedTransit = useMemo(
        () => availableShipments.find(item => String(item.id) === String(selectedTransitId)) || null,
        [availableShipments, selectedTransitId]
    );

    const selectedTransitAssignment = useMemo(
        () => selectedTransit
            ? activeAssignments.find(a => String(a.shipmentId) === String(selectedTransit.id)) || null
            : null,
        [activeAssignments, selectedTransit]
    );

    const selectedTransitRoute = useMemo(() => {
        if (!selectedTransit) return null;
        const fromCode = resolveHubCode(selectedTransit.origin);
        const toCode = resolveHubCode(selectedTransit.destination);
        const opt = fromCode && toCode ? findTimeOptimizedAndAlternateRoute(fromCode, toCode) : null;
        const fastest = opt?.fastest;
        const est = estimateRouteMetrics(selectedTransit.origin, selectedTransit.destination);
        const distanceKm = fastest?.feasible && fastest.totalDistanceKm > 0
            ? fastest.totalDistanceKm
            : est.distanceKm;
        const durationMinutes = fastest?.feasible && fastest.totalHours > 0
            ? Math.round(fastest.totalHours * 60)
            : est.durationMinutes;
        return {
            fromCode,
            toCode,
            fastest,
            alternate: opt?.alternate || null,
            timeSavedHours: opt?.timeSavedHours || 0,
            hubPath: fastest?.feasible ? fastest.path : [],
            distanceKm,
            durationMinutes
        };
    }, [selectedTransit]);

    const filteredPlans = useMemo(() => {
        const term = search.trim().toLowerCase();

        return plans.filter(plan => {
            const matchesSearch = !term || [
                plan.trackingNumber,
                plan.origin,
                plan.destination,
                plan.vehicleNumber,
                plan.driverName
            ].some(value =>
                String(value || "").toLowerCase().includes(term)
            );

            const matchesStatus =
                statusFilter === "All" || plan.status === statusFilter;

            return matchesSearch && matchesStatus;
        });
    }, [plans, search, statusFilter]);

    const metrics = useMemo(() => ({
        total: plans.length,
        planned: plans.filter(x => x.status === "Planned").length,
        dispatched: plans.filter(x => x.status === "Dispatched").length,
        completed: plans.filter(x => x.status === "Completed").length,
        warnings: plans.filter(x =>
            (x.complianceWarnings || []).length > 0
        ).length
    }), [plans]);

    function updateField(name, value) {
        setForm(current => ({ ...current, [name]: value }));
    }

    function startCreate() {
        setError("");
        setMessage("");
        setForm({
            ...EMPTY_FORM,
            plannedDepartureUtc: toLocalInput(new Date().toISOString())
        });
        setTab("form");
    }

    function resetForm() {
        setForm(EMPTY_FORM);
        setTab("records");
    }

    async function submitForm(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        const departure = new Date(form.plannedDepartureUtc);
        const distance = Number(form.plannedDistanceKm);
        const duration = Number(form.estimatedDurationMinutes);

        if (!form.shipmentId || !Number.isFinite(distance) ||
            distance <= 0 || !Number.isInteger(duration) || duration <= 0 ||
            Number.isNaN(departure.getTime())) {
            setError("Enter a shipment, valid distance, duration and departure time.");
            return;
        }

        const selectedShipment = availableShipments.find(
            x => String(x.id) === String(form.shipmentId)
        );
        if (selectedShipment?.pickupDateUtc) {
            const pickupDay = new Date(selectedShipment.pickupDateUtc).toISOString().slice(0, 10);
            const depDay = departure.toISOString().slice(0, 10);
            if (depDay < pickupDay) {
                setError(`Planned departure (${depDay}) cannot be earlier than the shipment pickup date (${pickupDay}).`);
                return;
            }
        }

        const payload = {
            shipmentId: Number(form.shipmentId),
            assignmentId: form.assignmentId
                ? Number(form.assignmentId)
                : null,
            plannedDistanceKm: distance,
            estimatedDurationMinutes: duration,
            plannedDepartureUtc: departure.toISOString(),
            notes: form.notes.trim() || null
        };

        setSaving(true);

        try {
            await routePlanningService.createPlan(payload);
            setMessage("Route plan created successfully.");
            setForm(EMPTY_FORM);
            setTab("records");
            await load();
        } catch (err) {
            setError(err.message || "Unable to create route plan.");
        } finally {
            setSaving(false);
        }
    }

    function changeStatus(plan, nextStatus) {
        setStatusTarget({ plan, nextStatus });
    }

    async function confirmChangeStatus() {
        if (!statusTarget) return;
        const { plan, nextStatus } = statusTarget;

        setStatusBusy(true);
        setError("");
        setMessage("");

        try {
            await routePlanningService.updateStatus(plan.id, nextStatus);
            const msg = `Route plan ${plan.id} updated to ${nextStatus}.`;
            setMessage(msg);
            toast.success(msg);
            setStatusTarget(null);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to update route status.";
            setError(msg);
            toast.error(msg);
        } finally {
            setStatusBusy(false);
        }
    }

    return (
        <section className="module-page route-page">
            <header className="route-header">
                <div>
                    <span className="route-eyebrow">OPERATIONS / TRANSPORTATION</span>
                    <h1>Route & Transportation Planning</h1>
                    <p>
                        Plan shipment journeys, associate fleet assignments,
                        estimate delivery times and review E-Way Bill warnings.
                    </p>
                </div>

                <div className="route-header-actions">
                    <button
                        type="button"
                        className="button-secondary"
                        onClick={load}
                        disabled={loading}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </header>

            {error && <div className="dispatcher-error" role="alert">{error}</div>}
            {message && <div className="dispatcher-success" role="status">{message}</div>}

            <div className="route-metric-grid">
                <article className="route-metric-card">
                    <span>Total route plans</span>
                    <strong>{metrics.total}</strong>
                    <small>All saved plans</small>
                </article>
                <article className="route-metric-card">
                    <span>Planned</span>
                    <strong>{metrics.planned}</strong>
                    <small>Awaiting dispatch</small>
                </article>
                <article className="route-metric-card">
                    <span>Dispatched</span>
                    <strong>{metrics.dispatched}</strong>
                    <small>Currently in progress</small>
                </article>
                <article className="route-metric-card">
                    <span>Completed</span>
                    <strong>{metrics.completed}</strong>
                    <small>Completed route plans</small>
                </article>
                <article className="route-metric-card warning">
                    <span>Compliance warnings</span>
                    <strong>{metrics.warnings}</strong>
                    <small>Plans requiring review</small>
                </article>
            </div>

            <nav className="route-tabs" aria-label="Route planning sections">
                <button
                    type="button"
                    className={tab === "records" ? "active" : ""}
                    onClick={() => setTab("records")}
                >
                    Route Register <span>{plans.length}</span>
                </button>
                <button
                    type="button"
                    className={tab === "form" ? "active" : ""}
                    onClick={startCreate}
                >
                    Create Route Plan
                </button>
            </nav>

            {tab === "form" && (
                <section className="route-panel">
                    <div className="route-panel-heading">
                        <div>
                            <h2>Create Transportation Plan</h2>
                            <p>
                                Enter operational estimates and optionally
                                attach an active vehicle and driver assignment.
                            </p>
                        </div>
                        <button
                            type="button"
                            className="fleet-text-button"
                            onClick={resetForm}
                        >
                            Cancel
                        </button>
                    </div>

                    <form className="route-form" onSubmit={submitForm}>
                        <div className="route-form-grid">
                            <label className="route-field-wide">
                                Shipment *
                                <select
                                    required
                                    value={form.shipmentId}
                                    onChange={e => {
                                        const sid = e.target.value;
                                        const sh = availableShipments.find(x => String(x.id) === String(sid));
                                        updateField("shipmentId", sid);
                                        updateField("assignmentId", "");
                                        if (sh?.pickupDateUtc) {
                                            updateField("plannedDepartureUtc", toLocalInput(sh.pickupDateUtc));
                                        }
                                        if (sh?.origin && sh?.destination) {
                                            const est = estimateRouteMetrics(sh.origin, sh.destination);
                                            updateField("plannedDistanceKm", String(est.distanceKm));
                                            updateField("estimatedDurationMinutes", String(est.durationMinutes));
                                        }
                                    }}
                                >
                                    <option value="">Select shipment</option>
                                    {availableShipments.map(item => (
                                        <option key={item.id} value={item.id}>
                                            {item.trackingNumber} — {item.origin} → {item.destination} ({item.status})
                                        </option>
                                    ))}
                                </select>
                                {(() => {
                                    const sh = availableShipments.find(x => String(x.id) === String(form.shipmentId));
                                    if (!sh) return <small>Delivered and cancelled shipments are excluded.</small>;
                                    return (
                                        <small>
                                            Scheduled pickup: <strong>{formatDate(sh.pickupDateUtc)}</strong> · Expected delivery: <strong>{formatDate(sh.expectedDeliveryUtc)}</strong>
                                        </small>
                                    );
                                })()}
                            </label>

                            <label className="route-field-wide">
                                Active vehicle / driver assignment
                                <select
                                    value={form.assignmentId}
                                    onChange={e => updateField("assignmentId", e.target.value)}
                                >
                                    <option value="">No assignment attached</option>
                                    {activeAssignments
                                        .filter(item =>
                                            !form.shipmentId ||
                                            String(item.shipmentId) === String(form.shipmentId)
                                        )
                                        .map(item => (
                                            <option key={item.id} value={item.id}>
                                                {item.trackingNumber || `Shipment #${item.shipmentId}`}
                                                {" — "}
                                                {(typeof item.driver === "string" ? item.driver : item.driver?.fullName) || item.driverName || `Driver #${item.driverId ?? "?"}`}
                                                {" / "}
                                                {(typeof item.vehicle === "string" ? item.vehicle : item.vehicle?.registrationNumber) || item.vehicleNumber || `Vehicle #${item.vehicleId ?? "?"}`}
                                            </option>
                                        ))}
                                </select>
                                <small>
                                    Only active assignments belonging to the selected shipment are shown.
                                </small>
                            </label>

                            <label>
                                Planned distance (km) *
                                <input
                                    type="number"
                                    min="0.01"
                                    max="100000"
                                    step="0.01"
                                    required
                                    value={form.plannedDistanceKm}
                                    placeholder="e.g. 350"
                                    onChange={e => updateField("plannedDistanceKm", e.target.value)}
                                />
                            </label>

                            <label>
                                Estimated duration (minutes) *
                                <input
                                    type="number"
                                    min="1"
                                    max="100000"
                                    step="1"
                                    required
                                    value={form.estimatedDurationMinutes}
                                    placeholder="e.g. 480"
                                    onChange={e => updateField("estimatedDurationMinutes", e.target.value)}
                                />
                            </label>

                            <label>
                                Planned departure *
                                <input
                                    type="datetime-local"
                                    required
                                    value={form.plannedDepartureUtc}
                                    onChange={e => updateField("plannedDepartureUtc", e.target.value)}
                                />
                            </label>

                            <label className="route-field-wide">
                                Operational notes
                                <textarea
                                    rows="3"
                                    maxLength="1000"
                                    value={form.notes}
                                    placeholder="Add route instructions or operational notes..."
                                    onChange={e => updateField("notes", e.target.value)}
                                />
                            </label>
                        </div>

                        <div className="route-source-notice">
                            <strong>Route estimate source: Corridor Simulator + Operational Override</strong>
                            <p>
                                Distance and duration auto-estimate from the selected origin and destination hubs,
                                and can be adjusted manually before saving.
                            </p>
                        </div>

                        {(() => {
                            const sh = availableShipments.find(x => String(x.id) === String(form.shipmentId));
                            return (
                                <RouteSimulator
                                    origin={sh?.origin || ""}
                                    destination={sh?.destination || ""}
                                    distanceKm={form.plannedDistanceKm}
                                    durationMinutes={form.estimatedDurationMinutes}
                                    allowCustomPlaces={!sh}
                                    onApplyEstimate={est => {
                                        updateField("plannedDistanceKm", String(est.distanceKm));
                                        updateField("estimatedDurationMinutes", String(est.durationMinutes));
                                    }}
                                />
                            );
                        })()}

                        <div className="route-form-footer">
                            <p>
                                Estimated arrival is calculated from departure time
                                and estimated duration.
                            </p>
                            <div>
                                <button
                                    type="button"
                                    className="button-secondary"
                                    onClick={resetForm}
                                >
                                    Discard
                                </button>
                                <button
                                    type="submit"
                                    className="button-primary"
                                    disabled={saving}
                                >
                                    {saving ? "Saving..." : "Save Route Plan"}
                                </button>
                            </div>
                        </div>
                    </form>
                </section>
            )}

            {tab === "records" && (
                <>
                <section className="route-panel" style={{ marginBottom: 18 }}>
                    <div className="route-panel-heading route-list-heading">
                        <div>
                            <h2>Active Transit Packages — Route &amp; Distance</h2>
                            <p>Select any active transit package to view its hub-to-hub route, total distance, and estimated transit time.</p>
                        </div>
                        {selectedTransit && selectedTransitRoute && (
                            <button
                                type="button"
                                className="button-secondary"
                                onClick={() => {
                                    setForm({
                                        shipmentId: String(selectedTransit.id),
                                        assignmentId: selectedTransitAssignment ? String(selectedTransitAssignment.id) : "",
                                        plannedDistanceKm: String(selectedTransitRoute.distanceKm),
                                        estimatedDurationMinutes: String(selectedTransitRoute.durationMinutes),
                                        plannedDepartureUtc: toLocalInput(selectedTransit.pickupDateUtc || new Date().toISOString()),
                                        notes: selectedTransitRoute.hubPath.length ? `Hub route: ${selectedTransitRoute.hubPath.join(" → ")}` : ""
                                    });
                                    setTab("form");
                                }}
                            >
                                Save to Route Register
                            </button>
                        )}
                    </div>

                    <div className="route-form-grid" style={{ marginBottom: 14 }}>
                        <label className="route-field-wide">
                            Select Active Transit Package ({availableShipments.length})
                            <select
                                value={selectedTransitId}
                                onChange={e => setSelectedTransitId(e.target.value)}
                                disabled={!availableShipments.length}
                            >
                                {!availableShipments.length && <option value="">No active transit packages</option>}
                                {availableShipments.map(item => (
                                    <option key={item.id} value={item.id}>
                                        {item.trackingNumber} · {item.cargoName || "Cargo"} · {item.origin} → {item.destination} ({item.status})
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>

                    {selectedTransit && selectedTransitRoute && (
                        <div style={{ display: "grid", gap: 14 }}>
                            <div className="route-metric-grid" style={{ marginBottom: 0 }}>
                                <article className="route-metric-card">
                                    <span>Hub Route</span>
                                    <strong style={{ fontSize: 15, lineHeight: 1.35 }}>
                                        {selectedTransitRoute.hubPath.length
                                            ? selectedTransitRoute.hubPath.join(" → ")
                                            : `${selectedTransit.origin} → ${selectedTransit.destination}`}
                                    </strong>
                                    <small>{selectedTransit.origin} → {selectedTransit.destination}</small>
                                </article>
                                <article className="route-metric-card">
                                    <span>Total Distance</span>
                                    <strong>{selectedTransitRoute.distanceKm} km</strong>
                                    <small>Hub corridor road distance</small>
                                </article>
                                <article className="route-metric-card">
                                    <span>Estimated Transit</span>
                                    <strong>{formatDuration(selectedTransitRoute.durationMinutes)}</strong>
                                    <small>Base highway duration</small>
                                </article>
                                <article className="route-metric-card">
                                    <span>Fleet Assignment</span>
                                    <strong style={{ fontSize: 15 }}>
                                        {selectedTransitAssignment
                                            ? `${selectedTransitAssignment.vehicle} / ${selectedTransitAssignment.driver}`
                                            : selectedTransit.status}
                                    </strong>
                                    <small>{selectedTransit.cargoName || "Active shipment"}</small>
                                </article>
                            </div>

                            <TimeOptimizedRouteMap
                                fastest={selectedTransitRoute.fastest}
                                alternate={selectedTransitRoute.alternate}
                                timeSavedHours={selectedTransitRoute.timeSavedHours}
                                trackingNumber={selectedTransit.trackingNumber}
                            />
                        </div>
                    )}
                </section>

                <section className="route-panel">
                    <div className="route-panel-heading route-list-heading">
                        <div>
                            <h2>Transportation Register</h2>
                            <p>
                                {filteredPlans.length} route plan
                                {filteredPlans.length === 1 ? "" : "s"} displayed
                            </p>
                        </div>

                        <div className="route-filters">
                            <input
                                aria-label="Search route plans"
                                placeholder="Search shipment, location, driver..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                            <select
                                aria-label="Filter route plans by status"
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                            >
                                {STATUS_OPTIONS.map(item => (
                                    <option key={item} value={item}>{item}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="route-empty">Loading route plans...</div>
                    ) : (
                        <div className="route-table-wrap">
                            <table className="route-table">
                                <thead>
                                    <tr>
                                        <th>Shipment / Route</th>
                                        <th>Fleet assignment</th>
                                        <th>Distance</th>
                                        <th>Schedule</th>
                                        <th>Status</th>
                                        <th>Compliance</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredPlans.map(plan => {
                                        const warnings = plan.complianceWarnings || [];

                                        return (
                                            <tr key={plan.id}>
                                                <td>
                                                    <strong>{plan.trackingNumber || `Shipment #${plan.shipmentId}`}</strong>
                                                    <small>{plan.origin || "—"} → {plan.destination || "—"}</small>
                                                    <small>Plan #{plan.id}</small>
                                                </td>
                                                <td>
                                                    <strong>{plan.vehicleNumber || "Not assigned"}</strong>
                                                    <small>{plan.driverName || "No driver linked"}</small>
                                                </td>
                                                <td>
                                                    <strong>{Number(plan.plannedDistanceKm || 0).toLocaleString()} km</strong>
                                                    <small>{formatDuration(plan.estimatedDurationMinutes)}</small>
                                                </td>
                                                <td>
                                                    <strong>Depart: {formatDate(plan.plannedDepartureUtc)}</strong>
                                                    <small>ETA: {formatDate(plan.estimatedArrivalUtc)}</small>
                                                </td>
                                                <td>
                                                    <span className={`route-status ${statusClass(plan.status)}`}>
                                                        {plan.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    {warnings.length ? (
                                                        <div className="route-warning-list">
                                                            <strong>{warnings.length} warning(s)</strong>
                                                            {warnings.map((warning, index) => (
                                                                <small key={index}>{warning}</small>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="route-no-warning">No recorded warnings</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="route-actions">
                                                        {plan.status === "Planned" && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => changeStatus(plan, "Dispatched")}
                                                                >
                                                                    Dispatch
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="danger"
                                                                    onClick={() => changeStatus(plan, "Cancelled")}
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </>
                                                        )}
                                                        {plan.status === "Dispatched" && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => changeStatus(plan, "Completed")}
                                                                >
                                                                    Complete
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="danger"
                                                                    onClick={() => changeStatus(plan, "Cancelled")}
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </>
                                                        )}
                                                        {["Completed", "Cancelled"].includes(plan.status) && (
                                                            <span>—</span>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}

                                    {!filteredPlans.length && (
                                        <tr>
                                            <td colSpan="7" className="route-empty">
                                                No route plans match your filters.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
                </>
            )}

            <div className="route-disclaimer">
                <strong>Transportation and compliance notice</strong>
                <p>
                    Route distances and durations are manual operational estimates.
                    E-Way Bill warnings compare saved route estimates with recorded
                    bill information. They are not official government validation
                    or a substitute for checking applicable regulations.
                </p>
            </div>
            <ConfirmDialog
                open={Boolean(statusTarget)}
                title="Update Route Plan Status"
                message={statusTarget ? `Change route plan #${statusTarget.plan.id} from ${statusTarget.plan.status} to ${statusTarget.nextStatus}?` : ""}
                confirmLabel={statusTarget?.nextStatus === "Cancelled" ? "Cancel Route" : `Mark ${statusTarget?.nextStatus || ""}`}
                variant={statusTarget?.nextStatus === "Cancelled" ? "danger" : "primary"}
                busy={statusBusy}
                onConfirm={confirmChangeStatus}
                onCancel={() => setStatusTarget(null)}
            />
        </section>
    );
}

export default RoutePlanningPage;
