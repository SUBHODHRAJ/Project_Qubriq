import { useCallback, useEffect, useMemo, useState } from "react";
import { networkDisruptionService } from "../services/networkDisruptionService";
import { ConfirmDialog, useToast } from "../components/ui";
import "../styles/dashboard.css";
import "../styles/network-disruptions.css";

const EMPTY_FORM = {
    title: "",
    disruptionType: "RoadClosure",
    location: "",
    severity: "Medium",
    description: "",
    startsAtUtc: "",
    endsAtUtc: ""
};

const TYPES = [
    ["RoadClosure", "Road closure"],
    ["Accident", "Accident"],
    ["Weather", "Weather"],
    ["Strike", "Strike"],
    ["Traffic", "Traffic congestion"],
    ["VehicleRestriction", "Vehicle restriction"],
    ["Other", "Other"]
];

const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const STATUSES = ["All", "Active", "Scheduled", "Resolved", "Expired"];

const statusClass = value =>
    String(value || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-");

const toLocalInput = value => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 16);
};

const formatDate = value => {
    if (!value) return "Not specified";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Not specified" : date.toLocaleString();
};

function NetworkDisruptionsPage() {
    const [items, setItems] = useState([]);
    const [summary, setSummary] = useState({
        total: 0, active: 0, scheduled: 0, resolved: 0, expired: 0
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [severityFilter, setSeverityFilter] = useState("All");
    const [tab, setTab] = useState("register");
    const [selected, setSelected] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [resolveTarget, setResolveTarget] = useState(null);
    const [resolving, setResolving] = useState(false);
    const toast = useToast();
    const [form, setForm] = useState(EMPTY_FORM);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const result = await networkDisruptionService.getAll();
            const records = Array.isArray(result) ? result : result?.items || [];

            setItems(records);
            setSummary({
                total: result?.total ?? records.length,
                active: result?.active ?? 0,
                scheduled: result?.scheduled ?? 0,
                resolved: result?.resolved ?? 0,
                expired: result?.expired ?? 0
            });
        } catch (err) {
            setError(err?.message || "Unable to load network disruptions.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const filteredItems = useMemo(() => {
        const term = search.trim().toLowerCase();

        return items.filter(item => {
            const matchesSearch = !term || [
                item.title,
                item.location,
                item.description,
                item.disruptionType
            ].some(value => String(value || "").toLowerCase().includes(term));

            const matchesStatus = statusFilter === "All" ||
                item.status?.toLowerCase() === statusFilter.toLowerCase();

            const matchesSeverity = severityFilter === "All" ||
                item.severity?.toLowerCase() === severityFilter.toLowerCase();

            return matchesSearch && matchesStatus && matchesSeverity;
        });
    }, [items, search, statusFilter, severityFilter]);

    function updateField(event) {
        const { name, value } = event.target;
        setForm(current => ({ ...current, [name]: value }));
    }

    function openCreate() {
        setError("");
        setMessage("");
        setEditingId(null);
        setSelected(null);

        setForm({
            ...EMPTY_FORM,
            startsAtUtc: toLocalInput(new Date().toISOString())
        });

        setTab("form");
    }

    function openEdit(item) {
        if (item.status === "Resolved") return;

        setError("");
        setMessage("");
        setSelected(null);
        setEditingId(item.id);

        setForm({
            title: item.title || "",
            disruptionType: item.disruptionType || "Other",
            location: item.location || "",
            severity: item.severity || "Medium",
            description: item.description || "",
            startsAtUtc: toLocalInput(item.startsAtUtc),
            endsAtUtc: toLocalInput(item.endsAtUtc)
        });

        setTab("form");
    }

    async function submitForm(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        if (!form.startsAtUtc) {
            setError("Select the disruption start date and time.");
            return;
        }

        if (form.endsAtUtc &&
            new Date(form.endsAtUtc) <= new Date(form.startsAtUtc)) {
            setError("End time must be later than start time.");
            return;
        }

        const payload = {
            ...form,
            startsAtUtc: new Date(form.startsAtUtc).toISOString(),
            endsAtUtc: form.endsAtUtc
                ? new Date(form.endsAtUtc).toISOString()
                : null
        };

        setSaving(true);

        try {
            if (editingId) {
                await networkDisruptionService.update(editingId, payload);
                setMessage("Disruption report updated successfully.");
            } else {
                await networkDisruptionService.create(payload);
                setMessage("Disruption reported successfully.");
            }

            setEditingId(null);
            setForm(EMPTY_FORM);
            setTab("register");
            await load();
        } catch (err) {
            setError(err?.message || "Unable to save disruption.");
        } finally {
            setSaving(false);
        }
    }

    function resolveItem(item) {
        setResolveTarget(item);
    }

    async function confirmResolveItem() {
        if (!resolveTarget) return;

        setResolving(true);
        setError("");
        setMessage("");

        try {
            await networkDisruptionService.resolve(resolveTarget.id);
            setSelected(null);
            setResolveTarget(null);
            setMessage("Disruption marked as resolved.");
            toast.success("Disruption marked as resolved.");
            await load();
        } catch (err) {
            const msg = err?.message || "Unable to resolve disruption.";
            setError(msg);
            toast.error(msg);
        } finally {
            setResolving(false);
        }
    }

    function openDetails(item) {
        setSelected(item);
        setTab("register");
    }

    return (
        <section className="network-page">
            <header className="network-header">
                <div>
                    <span className="network-eyebrow">NETWORK INTELLIGENCE</span>
                    <h1>Network Disruption Intelligence</h1>
                    <p>
                        Monitor reported logistics disruptions and identify
                        potentially affected shipments.
                    </p>
                </div>

                <button className="network-primary-btn" onClick={openCreate}>
                    + Report disruption
                </button>
            </header>

            {error && <div className="network-alert error">{error}</div>}
            {message && <div className="network-alert success">{message}</div>}

            <div className="network-metrics">
                <Metric label="Total reports" value={summary.total} />
                <Metric label="Active" value={summary.active} tone="active" />
                <Metric label="Scheduled" value={summary.scheduled} tone="scheduled" />
                <Metric label="Resolved" value={summary.resolved} tone="resolved" />
                <Metric label="Expired" value={summary.expired} tone="expired" />
            </div>

            <div className="network-tabs">
                <button
                    className={tab === "register" ? "selected" : ""}
                    onClick={() => {
                        setTab("register");
                        setEditingId(null);
                        setSelected(null);
                    }}
                >
                    Disruption register
                </button>
                <button
                    className={tab === "form" ? "selected" : ""}
                    onClick={openCreate}
                >
                    {editingId ? "Edit report" : "New report"}
                </button>
            </div>

            {tab === "form" ? (
                <form className="network-form" onSubmit={submitForm}>
                    <div className="network-form-heading">
                        <div>
                            <h2>{editingId ? "Update disruption" : "Report a disruption"}</h2>
                            <p>Record the incident details and expected time window.</p>
                        </div>
                        <button type="button" className="network-secondary-btn"
                            onClick={() => { setTab("register"); setEditingId(null); }}>
                            Cancel
                        </button>
                    </div>

                    <div className="network-form-grid">
                        <label>
                            Incident title *
                            <input name="title" value={form.title}
                                onChange={updateField} maxLength="200" required
                                placeholder="e.g. Highway closure near toll plaza" />
                        </label>

                        <label>
                            Disruption type *
                            <select name="disruptionType" value={form.disruptionType}
                                onChange={updateField}>
                                {TYPES.map(([value, label]) =>
                                    <option key={value} value={value}>{label}</option>
                                )}
                            </select>
                        </label>

                        <label>
                            Location *
                            <input name="location" value={form.location}
                                onChange={updateField} maxLength="250" required
                                placeholder="City, road, highway or region" />
                        </label>

                        <label>
                            Severity *
                            <select name="severity" value={form.severity}
                                onChange={updateField}>
                                {SEVERITIES.map(value =>
                                    <option key={value} value={value}>{value}</option>
                                )}
                            </select>
                        </label>

                        <label>
                            Starts at *
                            <input type="datetime-local" name="startsAtUtc"
                                value={form.startsAtUtc} onChange={updateField} required />
                        </label>

                        <label>
                            Expected end
                            <input type="datetime-local" name="endsAtUtc"
                                value={form.endsAtUtc} onChange={updateField} />
                        </label>

                        <label className="network-full">
                            Description *
                            <textarea name="description" value={form.description}
                                onChange={updateField} maxLength="2000" rows="4"
                                required placeholder="Describe the disruption and operational impact..." />
                        </label>
                    </div>

                    <div className="network-form-actions">
                        <button className="network-primary-btn" disabled={saving}>
                            {saving ? "Saving..." : editingId ? "Save changes" : "Create report"}
                        </button>
                        <span>All times are entered in your local time zone.</span>
                    </div>
                </form>
            ) : (
                <>
                    <div className="network-toolbar">
                        <input
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder="Search title, location or description..."
                        />

                        <select value={statusFilter}
                            onChange={event => setStatusFilter(event.target.value)}>
                            {STATUSES.map(value =>
                                <option key={value} value={value}>{value} status</option>
                            )}
                        </select>

                        <select value={severityFilter}
                            onChange={event => setSeverityFilter(event.target.value)}>
                            <option value="All">All severities</option>
                            {SEVERITIES.map(value =>
                                <option key={value} value={value}>{value}</option>
                            )}
                        </select>

                        <button className="network-secondary-btn" onClick={load}>
                            Refresh
                        </button>
                    </div>

                    <div className="network-register">
                        <div className="network-register-heading">
                            <div>
                                <h2>Disruption register</h2>
                                <p>{filteredItems.length} matching report(s)</p>
                            </div>
                        </div>

                        {loading ? (
                            <div className="network-empty">Loading disruption reports...</div>
                        ) : filteredItems.length === 0 ? (
                            <div className="network-empty">
                                <strong>No disruption reports found</strong>
                                <p>Create a report to start monitoring network incidents.</p>
                            </div>
                        ) : (
                            <div className="network-table-wrap">
                                <table className="network-table">
                                    <thead>
                                        <tr>
                                            <th>Disruption</th>
                                            <th>Location</th>
                                            <th>Severity</th>
                                            <th>Status</th>
                                            <th>Affected shipments</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredItems.map(item => (
                                            <tr key={item.id}>
                                                <td>
                                                    <strong>{item.title}</strong>
                                                    <small>{String(item.disruptionType || "").replace(/([A-Z])/g, " $1")}</small>
                                                </td>
                                                <td>{item.location}</td>
                                                <td>
                                                    <span className={`network-pill ${statusClass(item.severity)}`}>
                                                        {item.severity}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`network-pill ${statusClass(item.status)}`}>
                                                        {item.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    <strong>{item.affectedShipmentCount ?? 0}</strong>
                                                    <small>Potential matches</small>
                                                </td>
                                                <td>
                                                    <div className="network-row-actions">
                                                        <button onClick={() => openDetails(item)}>View</button>
                                                        {item.status !== "Resolved" && (
                                                            <button onClick={() => openEdit(item)}>Edit</button>
                                                        )}
                                                        {item.status !== "Resolved" &&
                                                            item.status !== "Expired" && (
                                                            <button className="resolve"
                                                                onClick={() => resolveItem(item)}>
                                                                Resolve
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {selected && (
                        <div className="network-detail">
                            <div className="network-detail-heading">
                                <div>
                                    <span className="network-eyebrow">DISRUPTION DETAILS</span>
                                    <h2>{selected.title}</h2>
                                </div>
                                <button className="network-secondary-btn"
                                    onClick={() => setSelected(null)}>Close</button>
                            </div>

                            <div className="network-detail-grid">
                                <Detail label="Location" value={selected.location} />
                                <Detail label="Type" value={selected.disruptionType} />
                                <Detail label="Severity" value={selected.severity} />
                                <Detail label="Status" value={selected.status} />
                                <Detail label="Starts" value={formatDate(selected.startsAtUtc)} />
                                <Detail label="Expected end" value={formatDate(selected.endsAtUtc)} />
                                <Detail label="Affected shipment matches"
                                    value={selected.affectedShipmentCount ?? 0} />
                            </div>

                            <p className="network-description">{selected.description}</p>

                            <div className="network-impact">
                                <h3>Potentially affected shipments</h3>
                                <p>
                                    Matches are based on text comparison between the
                                    reported location and shipment origin/destination.
                                    They are candidates for review, not confirmed route impacts.
                                </p>

                                {selected.affectedShipments?.length ? (
                                    <div className="network-impact-list">
                                        {selected.affectedShipments.map(shipment => (
                                            <div key={shipment.id}>
                                                <strong>{shipment.trackingNumber}</strong>
                                                <span>{shipment.origin} → {shipment.destination}</span>
                                                <small>{shipment.status}</small>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="network-empty compact">
                                        No shipment location matches found.
                                    </div>
                                )}
                            </div>

                            {selected.status !== "Resolved" &&
                                selected.status !== "Expired" && (
                                <button className="network-primary-btn"
                                    onClick={() => resolveItem(selected)}>
                                    Mark as resolved
                                </button>
                            )}
                        </div>
                    )}
                </>
            )}

            <div className="network-disclaimer">
                <strong>Operational data notice</strong>
                <span>
                    Disruptions are manually reported. Shipment impact is identified
                    using location-text matching. This module does not currently use
                    live traffic feeds, GPS data, weather services or automatic route recalculation.
                </span>
            </div>
            <ConfirmDialog
                open={Boolean(resolveTarget)}
                title="Resolve Disruption"
                message={resolveTarget ? `Mark disruption "${resolveTarget.title}" as resolved?` : ""}
                confirmLabel="Mark Resolved"
                variant="primary"
                busy={resolving}
                onConfirm={confirmResolveItem}
                onCancel={() => setResolveTarget(null)}
            />
        </section>
    );
}

function Metric({ label, value, tone }) {
    return (
        <div className="network-metric">
            <span>{label}</span>
            <strong className={tone || ""}>{value}</strong>
        </div>
    );
}

function Detail({ label, value }) {
    return (
        <div className="network-detail-item">
            <span>{label}</span>
            <strong>{value ?? "—"}</strong>
        </div>
    );
}

export default NetworkDisruptionsPage;
