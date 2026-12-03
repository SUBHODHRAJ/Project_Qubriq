import { useCallback, useEffect, useMemo, useState } from "react";
import { complianceService } from "../services/complianceService";
import { routePlanningService } from "../services/routePlanningService";
import { ConfirmDialog, useToast } from "../components/ui";
import "../styles/dashboard.css";
import "../styles/compliance.css";

const EMPTY_FORM = {
    shipmentId: "",
    billNumber: "",
    documentNumber: "",
    documentDateUtc: "",
    validUntilUtc: "",
    distanceKm: "",
    transporterName: "",
    transporterId: "",
    vehicleNumber: "",
    notes: ""
};

const STATUS_OPTIONS = ["All", "Active", "Expiring Soon", "Expired", "Cancelled", "Draft"];

const statusClass = value =>
    String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

const formatDate = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
};

const formatDateTime = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const toLocalInput = value => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const getExpiryLabel = value => {
    if (!value) return "Not available";
    const remaining = new Date(value).getTime() - Date.now();
    if (remaining < 0) return "Expired";
    const hours = Math.ceil(remaining / 3600000);
    if (hours < 24) return `Expires in ${hours} hour${hours === 1 ? "" : "s"}`;
    const days = Math.ceil(hours / 24);
    return `Expires in ${days} day${days === 1 ? "" : "s"}`;
};

function CompliancePage() {
    const [bills, setBills] = useState([]);
    const [summary, setSummary] = useState({
        total: 0, active: 0, expiringSoon: 0,
        expired: 0, cancelled: 0, draft: 0
    });
    const [shipments, setShipments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [tab, setTab] = useState("records");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling, setCancelling] = useState(false);
    const toast = useToast();

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        const results = await Promise.allSettled([
            complianceService.getBills(),
            complianceService.getSummary(),
            routePlanningService.getShipments()
        ]);

        if (results[0].status === "fulfilled") {
            setBills(results[0].value || []);
        } else {
            setError(results[0].reason?.message || "Unable to load E-Way Bills.");
        }

        if (results[1].status === "fulfilled") {
            setSummary(results[1].value || {
                total: 0, active: 0, expiringSoon: 0,
                expired: 0, cancelled: 0, draft: 0
            });
        }

        if (results[2].status === "fulfilled") {
            const list = Array.isArray(results[2].value) ? results[2].value : [];
            setShipments(list.filter(s => !["Delivered", "Cancelled", "Rejected"].includes(s.status)));
        } else {
            setShipments([]);
        }

        setLoading(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const filteredBills = useMemo(() => {
        const term = search.trim().toLowerCase();

        return bills.filter(bill => {
            const matchesSearch = !term || [
                bill.billNumber,
                bill.documentNumber,
                bill.trackingNumber,
                bill.transporterName,
                bill.vehicleNumber
            ].some(value => String(value || "").toLowerCase().includes(term));

            const status = bill.status || "Unknown";
            const isExpiring = status === "Active" &&
                new Date(bill.validUntilUtc).getTime() >= Date.now() &&
                new Date(bill.validUntilUtc).getTime() <= Date.now() + 2 * 86400000;

            const matchesStatus =
                statusFilter === "All" ||
                (statusFilter === "Expiring Soon" && isExpiring) ||
                (statusFilter !== "Expiring Soon" && status === statusFilter);

            return matchesSearch && matchesStatus;
        });
    }, [bills, search, statusFilter]);

    function resetForm() {
        setForm(EMPTY_FORM);
        setEditingId(null);
        setTab("records");
    }

    function startCreate() {
        setError("");
        setMessage("");
        setEditingId(null);
        setForm({
            ...EMPTY_FORM,
            documentDateUtc: toLocalInput(new Date().toISOString()),
            validUntilUtc: toLocalInput(
                new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
            )
        });
        setTab("form");
    }

    function startEdit(bill) {
        setError("");
        setMessage("");
        setEditingId(bill.id);
        setForm({
            shipmentId: String(bill.shipmentId),
            billNumber: bill.billNumber || "",
            documentNumber: bill.documentNumber || "",
            documentDateUtc: toLocalInput(bill.documentDateUtc),
            validUntilUtc: toLocalInput(bill.validUntilUtc),
            distanceKm: bill.distanceKm ?? "",
            transporterName: bill.transporterName || "",
            transporterId: bill.transporterId || "",
            vehicleNumber: bill.vehicleNumber || "",
            notes: bill.notes || ""
        });
        setTab("form");
    }

    async function submitForm(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        if (!form.documentDateUtc || !form.validUntilUtc) {
            setError("Document date and validity date are required.");
            return;
        }

        const documentDate = new Date(form.documentDateUtc);
        const validUntil = new Date(form.validUntilUtc);

        if (validUntil <= documentDate) {
            setError("Validity date must be later than the document date.");
            return;
        }

        const payload = {
            shipmentId: Number(form.shipmentId),
            billNumber: form.billNumber.trim(),
            documentNumber: form.documentNumber.trim() || null,
            documentDateUtc: documentDate.toISOString(),
            validUntilUtc: validUntil.toISOString(),
            distanceKm: Number(form.distanceKm),
            transporterName: form.transporterName.trim() || null,
            transporterId: form.transporterId.trim() || null,
            vehicleNumber: form.vehicleNumber.trim() || null,
            notes: form.notes.trim() || null
        };

        setSaving(true);

        try {
            if (editingId) {
                await complianceService.updateBill(editingId, payload);
                setMessage("E-Way Bill updated successfully.");
            } else {
                await complianceService.createBill(payload);
                setMessage("E-Way Bill created successfully.");
            }

            setForm(EMPTY_FORM);
            setEditingId(null);
            setTab("records");
            await load();
        } catch (err) {
            setError(err.message || "Unable to save E-Way Bill.");
        } finally {
            setSaving(false);
        }
    }

    function cancelBill(bill) {
        setCancelTarget(bill);
    }

    async function confirmCancelBill() {
        if (!cancelTarget) return;

        setCancelling(true);
        setError("");
        setMessage("");

        try {
            await complianceService.cancelBill(cancelTarget.id);
            const msg = `E-Way Bill ${cancelTarget.billNumber} cancelled.`;
            setMessage(msg);
            toast.success(msg);
            setCancelTarget(null);
            await load();
        } catch (err) {
            const msg = err.message || "Unable to cancel E-Way Bill.";
            setError(msg);
            toast.error(msg);
        } finally {
            setCancelling(false);
        }
    }

    const metrics = [
        { label: "Total E-Way Bills", value: summary.total, note: "All recorded bills", icon: "▤", type: "total" },
        { label: "Active", value: summary.active, note: "Currently within validity", icon: "✓", type: "active" },
        { label: "Expiring Soon", value: summary.expiringSoon, note: "Within the next 48 hours", icon: "◷", type: "warning" },
        { label: "Expired", value: summary.expired, note: "Validity period ended", icon: "!", type: "expired" },
        { label: "Cancelled", value: summary.cancelled, note: "Cancelled records", icon: "×", type: "cancelled" }
    ];

    return (
        <section className="module-page compliance-page">
            <header className="compliance-header">
                <div>
                    <span className="compliance-eyebrow">OPERATIONS / REGULATORY DOCUMENTS</span>
                    <h1>Compliance & E-Way Bills</h1>
                    <p>Manage shipment E-Way Bill records, document validity, transporter details and expiry alerts.</p>
                </div>
                <div className="compliance-header-actions">
                    <button type="button" className="button-secondary" onClick={load} disabled={loading}>
                        ↻ Refresh
                    </button>
                    <button type="button" className="button-primary" onClick={startCreate}>
                        + Create E-Way Bill
                    </button>
                </div>
            </header>

            {error && <div className="dispatcher-error" role="alert">{error}</div>}
            {message && <div className="dispatcher-success" role="status">{message}</div>}

            <div className="compliance-metric-grid">
                {metrics.map(item => (
                    <article className="compliance-metric-card" key={item.type}>
                        <div className={`compliance-metric-icon ${item.type}`}>{item.icon}</div>
                        <div>
                            <span>{item.label}</span>
                            <strong>{item.value ?? 0}</strong>
                            <small>{item.note}</small>
                        </div>
                    </article>
                ))}
            </div>

            <nav className="compliance-tabs" aria-label="Compliance sections">
                <button type="button" className={tab === "records" ? "active" : ""} onClick={() => setTab("records")}>
                    E-Way Bill Records <span>{bills.length}</span>
                </button>
                <button type="button" className={tab === "form" ? "active" : ""} onClick={startCreate}>
                    Create E-Way Bill
                </button>
            </nav>

            {tab === "form" && (
                <section className="compliance-panel">
                    <div className="compliance-panel-heading">
                        <div>
                            <h2>{editingId ? "Edit E-Way Bill" : "Register E-Way Bill"}</h2>
                            <p>Enter the document details and link the record to a shipment.</p>
                        </div>
                        <button type="button" className="fleet-text-button" onClick={resetForm}>Cancel</button>
                    </div>

                    <form className="compliance-form" onSubmit={submitForm}>
                        <div className="compliance-form-grid">
                            <label className="compliance-field-wide">
                                Confirmed shipment *
                                <select required value={form.shipmentId}
                                    onChange={e => setForm({ ...form, shipmentId: e.target.value })}>
                                    <option value="">Select shipment</option>
                                    {shipments.map(item => (
                                        <option key={item.id} value={item.id}>
                                            {item.trackingNumber} — {item.customer || item.destination || "Shipment"}
                                        </option>
                                    ))}
                                    {editingId && form.shipmentId &&
                                        !shipments.some(x => String(x.id) === String(form.shipmentId)) && (
                                            <option value={form.shipmentId}>
                                                {bills.find(x => String(x.id) === String(editingId))?.trackingNumber || `Shipment #${form.shipmentId}`}
                                            </option>
                                        )}
                                </select>
                                <small>Only shipments returned by the dispatcher confirmed-shipment endpoint are available for new records.</small>
                            </label>

                            <label>
                                E-Way Bill number *
                                <input required maxLength="30" value={form.billNumber}
                                    placeholder="Enter bill number"
                                    onChange={e => setForm({ ...form, billNumber: e.target.value })} />
                            </label>

                            <label>
                                Document number
                                <input maxLength="100" value={form.documentNumber}
                                    placeholder="Invoice / document number"
                                    onChange={e => setForm({ ...form, documentNumber: e.target.value })} />
                            </label>

                            <label>
                                Document date *
                                <input required type="datetime-local" value={form.documentDateUtc}
                                    onChange={e => setForm({ ...form, documentDateUtc: e.target.value })} />
                            </label>

                            <label>
                                Valid until *
                                <input required type="datetime-local" value={form.validUntilUtc}
                                    onChange={e => setForm({ ...form, validUntilUtc: e.target.value })} />
                            </label>

                            <label>
                                Distance (km) *
                                <input required type="number" min="0.01" max="100000" step="0.01"
                                    value={form.distanceKm} placeholder="e.g. 250"
                                    onChange={e => setForm({ ...form, distanceKm: e.target.value })} />
                            </label>

                            <label>
                                Transporter name
                                <input maxLength="200" value={form.transporterName}
                                    placeholder="Transporter / logistics company"
                                    onChange={e => setForm({ ...form, transporterName: e.target.value })} />
                            </label>

                            <label>
                                Transporter ID
                                <input maxLength="50" value={form.transporterId}
                                    placeholder="Transporter ID"
                                    onChange={e => setForm({ ...form, transporterId: e.target.value })} />
                            </label>

                            <label>
                                Vehicle number
                                <input maxLength="30" value={form.vehicleNumber}
                                    placeholder="e.g. TN 01 AB 1234"
                                    onChange={e => setForm({ ...form, vehicleNumber: e.target.value })} />
                            </label>

                            <label className="compliance-field-wide">
                                Notes
                                <textarea maxLength="1000" rows="3" value={form.notes}
                                    placeholder="Additional compliance notes..."
                                    onChange={e => setForm({ ...form, notes: e.target.value })} />
                            </label>
                        </div>

                        <div className="compliance-form-footer">
                            <p>Validity is recorded in UTC by the backend. Check the document details before saving.</p>
                            <div>
                                <button type="button" className="button-secondary" onClick={resetForm}>Discard</button>
                                <button type="submit" className="button-primary" disabled={saving}>
                                    {saving ? "Saving..." : editingId ? "Save changes" : "Create E-Way Bill"}
                                </button>
                            </div>
                        </div>
                    </form>
                </section>
            )}

            {tab === "records" && (
                <section className="compliance-panel">
                    <div className="compliance-panel-heading compliance-list-heading">
                        <div>
                            <h2>E-Way Bill Register</h2>
                            <p>{filteredBills.length} record{filteredBills.length === 1 ? "" : "s"} displayed</p>
                        </div>
                        <div className="compliance-filters">
                            <input aria-label="Search E-Way Bills"
                                placeholder="Search bill, shipment, transporter..."
                                value={search} onChange={e => setSearch(e.target.value)} />
                            <select aria-label="Filter E-Way Bills by status"
                                value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                                {STATUS_OPTIONS.map(item => <option key={item}>{item}</option>)}
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="compliance-empty">Loading compliance records...</div>
                    ) : (
                        <div className="compliance-table-wrap">
                            <table className="compliance-table">
                                <thead>
                                    <tr>
                                        <th>E-Way Bill</th>
                                        <th>Shipment</th>
                                        <th>Transporter / Vehicle</th>
                                        <th>Distance</th>
                                        <th>Validity</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredBills.map(bill => {
                                        const expiring = bill.status === "Active" &&
                                            new Date(bill.validUntilUtc).getTime() >= Date.now() &&
                                            new Date(bill.validUntilUtc).getTime() <= Date.now() + 2 * 86400000;

                                        return (
                                            <tr key={bill.id}>
                                                <td>
                                                    <strong>{bill.billNumber}</strong>
                                                    <small>{bill.documentNumber || "No document number"}</small>
                                                </td>
                                                <td>
                                                    <strong>{bill.trackingNumber || `Shipment #${bill.shipmentId}`}</strong>
                                                    <small>{bill.origin || "—"} → {bill.destination || "—"}</small>
                                                </td>
                                                <td>
                                                    <strong>{bill.transporterName || "Not specified"}</strong>
                                                    <small>{bill.vehicleNumber || bill.transporterId || "No vehicle details"}</small>
                                                </td>
                                                <td>{Number(bill.distanceKm || 0).toLocaleString()} km</td>
                                                <td>
                                                    <strong>{formatDate(bill.validUntilUtc)}</strong>
                                                    <small className={expiring ? "compliance-expiry-warning" : ""}>
                                                        {getExpiryLabel(bill.validUntilUtc)}
                                                    </small>
                                                </td>
                                                <td>
                                                    <span className={`compliance-status ${statusClass(bill.status)}`}>
                                                        {bill.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="compliance-row-actions">
                                                        {bill.status !== "Cancelled" && (
                                                            <>
                                                                <button type="button" onClick={() => startEdit(bill)}>Edit</button>
                                                                <button type="button" className="danger"
                                                                    onClick={() => cancelBill(bill)}>Cancel</button>
                                                            </>
                                                        )}
                                                        {bill.status === "Cancelled" && <span>—</span>}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {!filteredBills.length && (
                                        <tr>
                                            <td colSpan="7" className="compliance-empty">
                                                No E-Way Bill records match your filters.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            <div className="compliance-disclaimer">
                <strong>Compliance data notice</strong>
                <p>Qubriq currently manages the E-Way Bill information entered into this platform and calculates expiry status from the recorded validity date. This screen does not verify bills against the government portal.</p>
            </div>
            <ConfirmDialog
                open={Boolean(cancelTarget)}
                title="Cancel E-Way Bill"
                message={cancelTarget ? `Cancel E-Way Bill ${cancelTarget.billNumber}? This action cannot be reversed from this screen.` : ""}
                confirmLabel="Cancel E-Way Bill"
                variant="danger"
                busy={cancelling}
                onConfirm={confirmCancelBill}
                onCancel={() => setCancelTarget(null)}
            />
        </section>
    );
}

export default CompliancePage;
