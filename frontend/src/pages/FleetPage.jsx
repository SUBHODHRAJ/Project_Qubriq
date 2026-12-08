import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Boxes, CheckCircle2, RefreshCw, Truck } from "lucide-react";
import { fleetService } from "../services/fleetService";
import { ConfirmDialog, useToast } from "../components/ui";
import "../styles/dashboard.css";
import "../styles/dispatcher.css";
import "../styles/fleet-planning.css";

const EMPTY_VEHICLE = {
    registrationNumber: "", vehicleType: "", manufacturer: "", model: "", manufacturingYear: "",
    capacityKg: "", cargoLengthCm: "", cargoWidthCm: "", cargoHeightCm: ""
};

const EMPTY_DRIVER = { fullName: "", phone: "", licenseNumber: "", licenseExpiryDateUtc: "", assignedVehicleId: "" };
const EMPTY_MERGE = { sourceAssignmentId: "", targetVehicleId: "" };

const formatNumber = value => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 1 });
const vehicleVolume = vehicle => {
    const { cargoLengthCm: l, cargoWidthCm: w, cargoHeightCm: h } = vehicle;
    return l && w && h ? (Number(l) * Number(w) * Number(h)) / 1000000 : null;
};
const statusClass = status => String(status || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

function FleetPage() {
    const [vehicles, setVehicles] = useState([]);
    const [drivers, setDrivers] = useState([]);
    const [assignments, setAssignments] = useState([]);
    const [shipments, setShipments] = useState([]);
    const [tab, setTab] = useState("overview");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [releasingAssignmentId, setReleasingAssignmentId] = useState(null);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [editingVehicleId, setEditingVehicleId] = useState(null);
    const [editingDriverId, setEditingDriverId] = useState(null);
    const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
    const [driverForm, setDriverForm] = useState(EMPTY_DRIVER);
    const [mergeForm, setMergeForm] = useState(EMPTY_MERGE);
    const [vehicleSearch, setVehicleSearch] = useState("");
    const [vehicleStatus, setVehicleStatus] = useState("All");
    const [releaseTarget, setReleaseTarget] = useState(null);
    const toast = useToast();

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        const results = await Promise.allSettled([
            fleetService.getVehicles(), fleetService.getDrivers(),
            fleetService.getAssignments(), fleetService.getShipments()
        ]);
        if (results[0].status === "fulfilled") setVehicles(results[0].value || []);
        if (results[1].status === "fulfilled") setDrivers(results[1].value || []);
        if (results[2].status === "fulfilled") setAssignments(results[2].value || []);
        if (results[3].status === "fulfilled") setShipments(results[3].value || []);
        const failed = results.find(result => result.status === "rejected");
        if (failed) setError(failed.reason?.message || "Some fleet information could not be loaded.");
        setLoading(false);
    }, []);

    useEffect(() => { load(); }, [load]);

    const pendingAssignments = assignments.filter(item => item.status === "PendingApproval" && !item.releasedAtUtc);
    const openAssignments = assignments.filter(item => (item.status === "PendingApproval" || item.status === "Active") && !item.releasedAtUtc);
    const availableVehicles = vehicles.filter(item => item.status === "Available" && item.isActive !== false);
    const isLicenseExpired = d => d?.licenseExpiryDateUtc && new Date(d.licenseExpiryDateUtc) < new Date(new Date().toISOString().slice(0, 10));
    const availableDrivers = drivers.filter(item => item.isActive !== false && item.status === "Available" && !isLicenseExpired(item));
    const totalPayload = vehicles.reduce((sum, item) => sum + Number(item.capacityKg || 0), 0);
    const totalVolume = vehicles.reduce((sum, item) => sum + (vehicleVolume(item) || 0), 0);
    const activeAssignments = assignments.filter(item => item.status === "Active" && !item.releasedAtUtc);

    const vehicleLoadCount = useMemo(() => {
        const map = {};
        for (const a of openAssignments) {
            map[a.vehicleId] = (map[a.vehicleId] || 0) + 1;
        }
        return map;
    }, [openAssignments]);

    const mergeSource = openAssignments.find(a => String(a.id) === String(mergeForm.sourceAssignmentId)) || null;
    const mergeTargetVehicles = useMemo(() => {
        return vehicles
            .filter(v => v.isActive !== false && v.status !== "Maintenance" && v.status !== "Inactive")
            .filter(v => !mergeSource || String(v.id) !== String(mergeSource.vehicleId))
            .map(v => {
                const onVehicle = openAssignments.filter(a => String(a.vehicleId) === String(v.id));
                const usedKg = onVehicle.reduce((s, a) => s + Number(a.weightKg || 0), 0);
                const leftKg = Math.max(0, Number(v.capacityKg || 0) - usedKg);
                return { ...v, onVehicle, leftKg };
            });
    }, [vehicles, openAssignments, mergeSource]);
    const filteredVehicles = useMemo(() => vehicles.filter(item => {
        const term = vehicleSearch.trim().toLowerCase();
        const matchesSearch = !term || `${item.registrationNumber} ${item.vehicleType}`.toLowerCase().includes(term);
        return matchesSearch && (vehicleStatus === "All" || item.status === vehicleStatus);
    }), [vehicles, vehicleSearch, vehicleStatus]);

    async function submitVehicle(event) {
        event.preventDefault();
        setSaving(true); setError(""); setMessage("");
        try {
            const payload = {
                registrationNumber: vehicleForm.registrationNumber.trim(),
                vehicleType: vehicleForm.vehicleType.trim(),
                manufacturer: vehicleForm.manufacturer.trim() || null,
                model: vehicleForm.model.trim() || null,
                manufacturingYear: vehicleForm.manufacturingYear ? Number(vehicleForm.manufacturingYear) : null,
                capacityKg: Number(vehicleForm.capacityKg),
                cargoLengthCm: Number(vehicleForm.cargoLengthCm),
                cargoWidthCm: Number(vehicleForm.cargoWidthCm),
                cargoHeightCm: Number(vehicleForm.cargoHeightCm)
            };
            if (editingVehicleId) {
                await fleetService.updateVehicle(editingVehicleId, payload);
                setMessage("Vehicle details updated.");
            } else {
                await fleetService.addVehicle(payload);
                setMessage("Vehicle added to fleet.");
            }
            setVehicleForm(EMPTY_VEHICLE); setEditingVehicleId(null);
            await load();
        } catch (err) {
            setError(err.message || "Unable to save vehicle.");
        } finally { setSaving(false); }
    }

    function editVehicle(item) {
        setEditingVehicleId(item.id);
        setVehicleForm({
            registrationNumber: item.registrationNumber || "", vehicleType: item.vehicleType || "",
            manufacturer: item.manufacturer || "", model: item.model || "", manufacturingYear: item.manufacturingYear ?? "",
            capacityKg: item.capacityKg ?? "", cargoLengthCm: item.cargoLengthCm ?? "",
            cargoWidthCm: item.cargoWidthCm ?? "", cargoHeightCm: item.cargoHeightCm ?? ""
        });
        setTab("vehicles"); setError(""); setMessage("");
    }

    function cancelVehicleEdit() {
        setEditingVehicleId(null); setVehicleForm(EMPTY_VEHICLE);
    }

    async function submitDriver(event) {
        event.preventDefault(); setSaving(true); setError(""); setMessage("");
        try {
            const payload = {
                fullName: driverForm.fullName.trim(),
                phone: driverForm.phone?.trim() || null,
                licenseNumber: driverForm.licenseNumber.trim(),
                licenseExpiryDateUtc: driverForm.licenseExpiryDateUtc ? `${driverForm.licenseExpiryDateUtc}T00:00:00Z` : null,
                assignedVehicleId: driverForm.assignedVehicleId ? Number(driverForm.assignedVehicleId) : null
            };
            if (editingDriverId) {
                await fleetService.updateDriver(editingDriverId, payload);
                setMessage("Driver details updated.");
            } else {
                await fleetService.addDriver(payload);
                setMessage("Driver added to fleet.");
            }
            setDriverForm(EMPTY_DRIVER); setEditingDriverId(null);
            await load();
        } catch (err) { setError(err.message || "Unable to save driver."); }
        finally { setSaving(false); }
    }

    function editDriver(item) {
        setEditingDriverId(item.id);
        setDriverForm({
            fullName: item.fullName || "",
            phone: item.phone || "",
            licenseNumber: item.licenseNumber || "",
            licenseExpiryDateUtc: item.licenseExpiryDateUtc ? String(item.licenseExpiryDateUtc).slice(0, 10) : "",
            assignedVehicleId: item.assignedVehicleId ? String(item.assignedVehicleId) : ""
        });
        setTab("drivers"); setError(""); setMessage("");
    }

    function cancelDriverEdit() {
        setEditingDriverId(null); setDriverForm(EMPTY_DRIVER);
    }

    function releaseAssignment(item) {
        setReleaseTarget(item);
    }

    async function handleAutoAssignPending() {
        setSaving(true); setError(""); setMessage("");
        try {
            const res = await fleetService.autoAssignPending();
            const msg = res?.message || "Auto-assignment completed.";
            setMessage(msg);
            toast.success(msg);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to auto-assign bookings.";
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    }

    async function handleApproveAssignment(id) {
        setSaving(true); setError(""); setMessage("");
        try {
            const res = await fleetService.approveAssignment(id);
            const msg = res?.message || "Assignment approved.";
            setMessage(msg);
            toast.success(msg);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to approve assignment.";
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    }

    async function handleRejectAssignment(id) {
        setSaving(true); setError(""); setMessage("");
        try {
            const res = await fleetService.rejectAssignment(id);
            const msg = res?.message || "Pending assignment rejected.";
            setMessage(msg);
            toast.success(msg);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to reject assignment.";
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    }

    async function handleMergeCargo(event) {
        event.preventDefault();
        if (!mergeForm.sourceAssignmentId || !mergeForm.targetVehicleId) return;
        setSaving(true); setError(""); setMessage("");
        try {
            const res = await fleetService.mergeAssignment({
                sourceAssignmentId: Number(mergeForm.sourceAssignmentId),
                targetVehicleId: Number(mergeForm.targetVehicleId),
                approveAfterMerge: true
            });
            const msg = res?.message || "Cargo merged and approved.";
            setMessage(msg);
            toast.success(msg);
            setMergeForm(EMPTY_MERGE);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to merge cargo.";
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    }

    async function confirmReleaseAssignment() {
        if (!releaseTarget) return;
        const item = releaseTarget;

        setReleasingAssignmentId(item.id);
        setError("");
        setMessage("");

        try {
            await fleetService.releaseAssignment(item.id);
            const msg = `Assignment for ${item.trackingNumber} released successfully.`;
            setMessage(msg);
            toast.success(msg);
            setReleaseTarget(null);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to release assignment.";
            setError(msg);
            toast.error(msg);
        } finally {
            setReleasingAssignmentId(null);
        }
    }
    async function changeStatus(type, item, status) {
        setError(""); setMessage("");
        try {
            if (type === "vehicle") await fleetService.updateVehicleStatus(item.id, status);
            else await fleetService.updateDriverStatus(item.id, status);
            setMessage(`${type === "vehicle" ? item.registrationNumber : item.fullName} status updated.`);
            await load();
        } catch (err) { setError(err.message || "Unable to update status."); }
    }

    const tabs = [
        { id: "overview", label: "Overview" },
        { id: "vehicles", label: "Vehicles", count: vehicles.length },
        { id: "drivers", label: "Drivers", count: drivers.length },
        { id: "assignments", label: "Approvals & Merge", count: pendingAssignments.length }
    ];

    return (
        <section className="module-page fleet-planning-page">
            <header className="fleet-page-header">
                <div>
                    <span className="fleet-eyebrow">OPERATIONS / RESOURCE MANAGEMENT</span>
                    <h1>Fleet & Capacity Planning</h1>
                    <p>Track vehicle availability, understand carrying capacity and allocate resources to confirmed shipments.</p>
                </div>
                <div className="fleet-header-actions">
                    <button className="button-secondary" type="button" onClick={load} disabled={loading}>
                        <RefreshCw size={14} aria-hidden="true" /> Refresh
                    </button>
                    <button className="button-primary" type="button" onClick={() => { setTab("vehicles"); setEditingVehicleId(null); setVehicleForm(EMPTY_VEHICLE); }}>
                        + Add vehicle
                    </button>
                </div>
            </header>

            <nav className="fleet-tabs" aria-label="Fleet sections">
                {tabs.map(item => (
                    <button key={item.id} type="button" className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)}>
                        {item.label}{item.count !== undefined && <span>{item.count}</span>}
                    </button>
                ))}
            </nav>

            {error && <div className="dispatcher-error" role="alert">{error}</div>}
            {message && <div className="dispatcher-success" role="status">{message}</div>}

            {loading ? <div className="fleet-loading">Loading fleet information…</div> : (
                <>
                    {tab === "overview" && (
                        <section className="fleet-panel">
                            <div className="fleet-panel-heading">
                                <div>
                                    <h2>Assigned vehicles, drivers &amp; packages</h2>
                                    <p>Showing vehicles with their assigned driver and the packages/shipments loaded onto each vehicle.</p>
                                </div>
                                <button className="fleet-text-button" onClick={() => setTab("assignments")}>
                                    Approvals &amp; Merge ({pendingAssignments.length} pending) →
                                </button>
                            </div>
                            <div className="fleet-table-wrap">
                                <table className="fleet-table">
                                    <thead>
                                        <tr>
                                            <th>Vehicle</th>
                                            <th>Assigned Driver</th>
                                            <th>Assigned Packages / Shipments</th>
                                            <th>Route</th>
                                            <th>Weight</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {openAssignments.map(item => (
                                            <tr key={item.id}>
                                                <td>
                                                    <strong>{item.vehicle}</strong>
                                                    {(vehicleLoadCount[item.vehicleId] || 0) > 1 && (
                                                        <small>Consolidated ({vehicleLoadCount[item.vehicleId]} loads)</small>
                                                    )}
                                                </td>
                                                <td><strong>{item.driver}</strong></td>
                                                <td>
                                                    <strong>{item.trackingNumber}</strong>
                                                    <small>{item.cargoName || "Cargo shipment"}{item.customerName ? ` · ${item.customerName}` : ""}</small>
                                                </td>
                                                <td>{item.origin} → {item.destination}</td>
                                                <td>{formatNumber(item.weightKg)} kg</td>
                                                <td><span className={`fleet-status-pill ${statusClass(item.status)}`}>{item.status}</span></td>
                                            </tr>
                                        ))}
                                        {!openAssignments.length && (
                                            <tr>
                                                <td colSpan="6" className="fleet-empty-cell">
                                                    No drivers or packages are currently assigned to any vehicle.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {tab === "vehicles" && (
                        <>
                            <section className="fleet-panel fleet-form-panel">
                                <div className="fleet-panel-heading">
                                    <div><h2>{editingVehicleId ? "Update vehicle details" : "Register a vehicle"}</h2><p>Enter payload limit and internal cargo dimensions to make the vehicle usable for capacity planning.</p></div>
                                    {editingVehicleId && <button className="fleet-text-button" type="button" onClick={cancelVehicleEdit}>Cancel edit</button>}
                                </div>
                                <form onSubmit={submitVehicle} className="fleet-form">
                                    <div className="fleet-form-grid">
                                        <label>Registration number<input required maxLength="30" placeholder="e.g. TN-01-DM-1001" value={vehicleForm.registrationNumber} onChange={e => setVehicleForm({ ...vehicleForm, registrationNumber: e.target.value })} /></label>
                                        <label>Vehicle type<input required maxLength="80" placeholder="e.g. Mini Truck" value={vehicleForm.vehicleType} onChange={e => setVehicleForm({ ...vehicleForm, vehicleType: e.target.value })} /></label>
                                        <label>Manufacturer<input maxLength="80" placeholder="e.g. Tata Motors" value={vehicleForm.manufacturer} onChange={e => setVehicleForm({ ...vehicleForm, manufacturer: e.target.value })} /></label>
                                        <label>Model<input maxLength="80" placeholder="e.g. Ace Gold" value={vehicleForm.model} onChange={e => setVehicleForm({ ...vehicleForm, model: e.target.value })} /></label>
                                        <label>Year<input type="number" min="1990" max="2035" placeholder="e.g. 2024" value={vehicleForm.manufacturingYear} onChange={e => setVehicleForm({ ...vehicleForm, manufacturingYear: e.target.value })} /></label>
                                        <label>Maximum payload (kg)<input required type="number" min="0.01" step="0.01" placeholder="e.g. 5000" value={vehicleForm.capacityKg} onChange={e => setVehicleForm({ ...vehicleForm, capacityKg: e.target.value })} /></label>
                                        <label>Cargo length (cm)<input required type="number" min="0.01" step="0.01" placeholder="Length" value={vehicleForm.cargoLengthCm} onChange={e => setVehicleForm({ ...vehicleForm, cargoLengthCm: e.target.value })} /></label>
                                        <label>Cargo width (cm)<input required type="number" min="0.01" step="0.01" placeholder="Width" value={vehicleForm.cargoWidthCm} onChange={e => setVehicleForm({ ...vehicleForm, cargoWidthCm: e.target.value })} /></label>
                                        <label>Cargo height (cm)<input required type="number" min="0.01" step="0.01" placeholder="Height" value={vehicleForm.cargoHeightCm} onChange={e => setVehicleForm({ ...vehicleForm, cargoHeightCm: e.target.value })} /></label>
                                    </div>
                                    <div className="fleet-form-footer"><p>Internal cargo dimensions are used to estimate usable volume (m³).</p><button className="button-primary" disabled={saving}>{saving ? "Saving…" : editingVehicleId ? "Save changes" : "Add vehicle to fleet"}</button></div>
                                </form>
                            </section>

                            <section className="fleet-panel">
                                <div className="fleet-panel-heading fleet-list-heading"><div><h2>Vehicle inventory</h2><p>{vehicles.length} registered vehicle{vehicles.length === 1 ? "" : "s"}</p></div>
                                    <div className="fleet-filters"><input aria-label="Search vehicles" placeholder="Search registration or type…" value={vehicleSearch} onChange={e => setVehicleSearch(e.target.value)} /><select aria-label="Filter by status" value={vehicleStatus} onChange={e => setVehicleStatus(e.target.value)}><option>All</option><option>Available</option><option>OnTrip</option><option>Maintenance</option><option>Inactive</option></select></div>
                                </div>
                                <div className="fleet-table-wrap"><table className="fleet-table"><thead><tr><th>Vehicle</th><th>Payload limit</th><th>Cargo dimensions</th><th>Volume</th><th>Status</th><th>Actions</th></tr></thead>
                                    <tbody>{filteredVehicles.map(item => <tr key={item.id}>
                                        <td><strong>{item.registrationNumber}</strong><small>{item.vehicleType}{item.manufacturer || item.model ? ` · ${[item.manufacturer, item.model, item.manufacturingYear].filter(Boolean).join(" ")}` : ""}</small></td>
                                        <td>{formatNumber(item.capacityKg)} kg</td>
                                        <td>{item.cargoLengthCm && item.cargoWidthCm && item.cargoHeightCm ? `${item.cargoLengthCm} × ${item.cargoWidthCm} × ${item.cargoHeightCm} cm` : "Not configured"}</td>
                                        <td>{vehicleVolume(item) === null ? "—" : `${formatNumber(vehicleVolume(item))} m³`}</td>
                                        <td><span className={`fleet-status-pill ${statusClass(item.status)}`}>{item.status}</span></td>
                                        <td className="fleet-row-actions"><button type="button" onClick={() => editVehicle(item)}>Edit</button><select aria-label={`Change status for ${item.registrationNumber}`} value={item.status} onChange={e => changeStatus("vehicle", item, e.target.value)}><option>Available</option><option>Maintenance</option><option>Inactive</option></select></td>
                                    </tr>)}
                                    {!filteredVehicles.length && <tr><td colSpan="6" className="fleet-empty-cell">No vehicles match this filter.</td></tr>}</tbody>
                                </table></div>
                            </section>
                        </>
                    )}

                    {tab === "drivers" && (
                        <>
                            <section className="fleet-panel fleet-form-panel">
                                <div className="fleet-panel-heading"><div><h2>{editingDriverId ? "Update driver details" : "Add a driver"}</h2><p>Register drivers and keep their licence validity and availability current for shipment allocation.</p></div>{editingDriverId && <button className="fleet-text-button" type="button" onClick={cancelDriverEdit}>Cancel edit</button>}</div>
                                <form onSubmit={submitDriver} className="fleet-form">
                                    <div className="fleet-form-grid fleet-driver-form-grid">
                                        <label>Driver full name<input required maxLength="150" placeholder="Full name" value={driverForm.fullName} onChange={e => setDriverForm({ ...driverForm, fullName: e.target.value })} /></label>
                                        <label>Phone number<input maxLength="30" placeholder="Contact number" value={driverForm.phone} onChange={e => setDriverForm({ ...driverForm, phone: e.target.value })} /></label>
                                        <label>Driving licence number<input required maxLength="60" placeholder="Licence number" value={driverForm.licenseNumber} onChange={e => setDriverForm({ ...driverForm, licenseNumber: e.target.value })} /></label>
                                        <label>Licence expiry date<input type="date" value={driverForm.licenseExpiryDateUtc} onChange={e => setDriverForm({ ...driverForm, licenseExpiryDateUtc: e.target.value })} /></label>
                                        <label>Default vehicle (optional)<select value={driverForm.assignedVehicleId} onChange={e => setDriverForm({ ...driverForm, assignedVehicleId: e.target.value })}><option value="">None</option>{vehicles.map(v => <option key={v.id} value={v.id}>{v.registrationNumber} ({v.vehicleType})</option>)}</select></label>
                                    </div>
                                    <div className="fleet-form-footer"><p>Only active, available drivers with valid licences can be selected for a new assignment.</p><button className="button-primary" disabled={saving}>{saving ? "Saving…" : editingDriverId ? "Save changes" : "Add driver"}</button></div>
                                </form>
                            </section>
                            <section className="fleet-panel"><div className="fleet-panel-heading"><div><h2>Driver directory</h2><p>{availableDrivers.length} available of {drivers.length} registered drivers</p></div></div>
                                <div className="fleet-table-wrap"><table className="fleet-table"><thead><tr><th>Driver</th><th>Phone</th><th>Licence & Expiry</th><th>Default Vehicle</th><th>Status</th><th>Actions</th></tr></thead><tbody>
                                    {drivers.map(item => <tr key={item.id}><td><strong>{item.fullName}</strong></td><td>{item.phone || "—"}</td><td>{item.licenseNumber}{item.licenseExpiryDateUtc ? <small>Exp: {new Date(item.licenseExpiryDateUtc).toLocaleDateString()}</small> : null}</td><td>{item.assignedVehicleNumber || "—"}</td><td><span className={`fleet-status-pill ${statusClass(item.status)}`}>{item.status}</span></td><td className="fleet-row-actions"><button type="button" onClick={() => editDriver(item)}>Edit</button><select aria-label={`Change status for ${item.fullName}`} value={item.status} onChange={e => changeStatus("driver", item, e.target.value)}><option>Available</option><option>OnLeave</option><option>Inactive</option></select></td></tr>)}
                                    {!drivers.length && <tr><td colSpan="6" className="fleet-empty-cell">No drivers registered.</td></tr>}
                                </tbody></table></div>
                            </section>
                        </>
                    )}

                    {tab === "assignments" && (
                        <>
                            <section className="fleet-panel">
                                <div className="fleet-panel-heading">
                                    <div>
                                        <h2>Auto-assigned bookings awaiting approval</h2>
                                        <p>Bookings automatically receive a compatible vehicle and driver. Review, approve, or merge them onto shared cargo without manual assignment.</p>
                                    </div>
                                    <button type="button" className="button-secondary" disabled={saving || !shipments.length} onClick={handleAutoAssignPending}>
                                        Auto-assign unassigned ({shipments.length})
                                    </button>
                                </div>
                                <div className="fleet-table-wrap">
                                    <table className="fleet-table">
                                        <thead>
                                            <tr>
                                                <th>Shipment &amp; Cargo</th>
                                                <th>Customer</th>
                                                <th>Route</th>
                                                <th>Weight</th>
                                                <th>Auto-Assigned Vehicle / Driver</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pendingAssignments.map(item => (
                                                <tr key={item.id}>
                                                    <td>
                                                        <strong>{item.trackingNumber}</strong>
                                                        <small>{item.cargoName || "Cargo shipment"}</small>
                                                    </td>
                                                    <td>{item.customerName || "Customer"}</td>
                                                    <td>{item.origin} → {item.destination}</td>
                                                    <td>{formatNumber(item.weightKg)} kg</td>
                                                    <td>
                                                        <strong>{item.vehicle}</strong>
                                                        <small>Driver: {item.driver}</small>
                                                    </td>
                                                    <td className="fleet-row-actions">
                                                        <button type="button" className="button-primary" disabled={saving} onClick={() => handleApproveAssignment(item.id)}>
                                                            Approve
                                                        </button>
                                                        <button type="button" className="button-secondary" disabled={saving} onClick={() => { setMergeForm({ sourceAssignmentId: String(item.id), targetVehicleId: "" }); }}>
                                                            Merge
                                                        </button>
                                                        <button type="button" className="button-secondary" disabled={saving} onClick={() => handleRejectAssignment(item.id)}>
                                                            Reject
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                            {!pendingAssignments.length && (
                                                <tr>
                                                    <td colSpan="6" className="fleet-empty-cell">
                                                        All auto-assigned bookings have been reviewed. New bookings appear here automatically for approval.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <section className="fleet-panel fleet-form-panel">
                                <div className="fleet-panel-heading">
                                    <div>
                                        <h2>Merge cargo onto shared vehicle</h2>
                                        <p>Consolidate any pending or active shipment onto another vehicle's cargo load and approve it in one step.</p>
                                    </div>
                                </div>
                                <form onSubmit={handleMergeCargo} className="fleet-form">
                                    <div className="fleet-form-grid fleet-assignment-form-grid">
                                        <label>
                                            Cargo shipment to merge
                                            <select
                                                required
                                                value={mergeForm.sourceAssignmentId}
                                                onChange={e => setMergeForm({ ...mergeForm, sourceAssignmentId: e.target.value })}
                                            >
                                                <option value="">Select shipment assignment</option>
                                                {openAssignments.map(a => (
                                                    <option key={a.id} value={a.id}>
                                                        {a.trackingNumber} · {a.customerName || "Customer"} · {a.origin} → {a.destination} (on {a.vehicle} · {a.status})
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                        <label>
                                            Target cargo vehicle
                                            <select
                                                required
                                                value={mergeForm.targetVehicleId}
                                                onChange={e => setMergeForm({ ...mergeForm, targetVehicleId: e.target.value })}
                                                disabled={!mergeForm.sourceAssignmentId}
                                            >
                                                <option value="">Select target vehicle</option>
                                                {mergeTargetVehicles.map(v => (
                                                    <option key={v.id} value={v.id}>
                                                        {v.registrationNumber} ({v.vehicleType}) · {formatNumber(v.leftKg)} kg free
                                                        {v.onVehicle.length > 0 ? ` · Merging with ${v.onVehicle.map(x => x.trackingNumber).join(", ")}` : ""}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                    <div className="fleet-form-footer">
                                        <p>Merged shipments share the target vehicle and driver and appear together in 3D Cargo Optimization.</p>
                                        <button className="button-primary" disabled={saving || !mergeForm.sourceAssignmentId || !mergeForm.targetVehicleId}>
                                            {saving ? "Merging…" : "Merge & approve cargo"}
                                        </button>
                                    </div>
                                </form>
                            </section>

                            <section className="fleet-panel">
                                <div className="fleet-panel-heading">
                                    <div>
                                        <h2>All cargo assignments</h2>
                                        <p>{assignments.length} recorded assignment{assignments.length === 1 ? "" : "s"}</p>
                                    </div>
                                </div>
                                <div className="fleet-table-wrap">
                                    <table className="fleet-table">
                                        <thead>
                                            <tr>
                                                <th>Shipment</th>
                                                <th>Customer &amp; Route</th>
                                                <th>Driver</th>
                                                <th>Vehicle</th>
                                                <th>Assigned date</th>
                                                <th>Status</th>
                                                <th>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {assignments.map(item => (
                                                <tr key={item.id}>
                                                    <td>
                                                        <strong>{item.trackingNumber}</strong>
                                                        <small>{item.cargoName || "—"}</small>
                                                    </td>
                                                    <td>
                                                        <strong>{item.customerName || "Customer"}</strong>
                                                        <small>{item.origin} → {item.destination}</small>
                                                    </td>
                                                    <td>{item.driver}</td>
                                                    <td>
                                                        <strong>{item.vehicle}</strong>
                                                        {(vehicleLoadCount[item.vehicleId] || 0) > 1 && (
                                                            <small>Consolidated ({vehicleLoadCount[item.vehicleId]} loads)</small>
                                                        )}
                                                    </td>
                                                    <td>{item.assignedAtUtc ? new Date(item.assignedAtUtc).toLocaleString() : "—"}</td>
                                                    <td><span className={`fleet-status-pill ${statusClass(item.status)}`}>{item.status}</span></td>
                                                    <td className="fleet-row-actions">
                                                        {item.status === "PendingApproval" && !item.releasedAtUtc ? (
                                                            <button type="button" className="button-primary" disabled={saving} onClick={() => handleApproveAssignment(item.id)}>
                                                                Approve
                                                            </button>
                                                        ) : item.status === "Active" && !item.releasedAtUtc ? (
                                                            <button type="button" className="button-secondary" disabled={releasingAssignmentId === item.id} onClick={() => releaseAssignment(item)}>
                                                                {releasingAssignmentId === item.id ? "Releasing..." : "Release"}
                                                            </button>
                                                        ) : <span>—</span>}
                                                    </td>
                                                </tr>
                                            ))}
                                            {!assignments.length && <tr><td colSpan="7" className="fleet-empty-cell">No shipment assignments recorded.</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </>
                    )}
                </>
            )}
            <ConfirmDialog
                open={Boolean(releaseTarget)}
                title="Release Shipment Assignment"
                message={releaseTarget ? `Release assignment for shipment ${releaseTarget.trackingNumber}? The shipment will return to Confirmed status.` : ""}
                confirmLabel="Release Assignment"
                variant="danger"
                busy={Boolean(releasingAssignmentId)}
                onConfirm={confirmReleaseAssignment}
                onCancel={() => setReleaseTarget(null)}
            />
        </section>
    );
}

export default FleetPage;



