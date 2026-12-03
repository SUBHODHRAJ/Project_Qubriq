import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare } from "lucide-react";
import { supportService } from "../services/supportService";
import { bookingService } from "../services/bookingService";
import { routePlanningService } from "../services/routePlanningService";
import { SearchableSelect } from "../components/ui";
import "../styles/dashboard.css";
import "../styles/support-connect.css";

const EMPTY_FORM = {
    contactName: "",
    phoneNumber: "",
    subject: "",
    channel: "Internal",
    customerId: "",
    shipmentId: "",
    initialMessage: ""
};

const formatDate = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const statusClass = value =>
    String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

function SupportConnectPage() {
    const [items, setItems] = useState([]);
    const [summary, setSummary] = useState({
        total: 0, open: 0, pending: 0, resolved: 0
    });

    const [selectedId, setSelectedId] = useState(null);
    const [selected, setSelected] = useState(null);
    const [messages, setMessages] = useState([]);

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("All");
    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showCreate, setShowCreate] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [reply, setReply] = useState("");
    const [assigneeId, setAssigneeId] = useState("");
    const [customers, setCustomers] = useState([]);
    const [shipments, setShipments] = useState([]);
    const [staff, setStaff] = useState([]);

    const loadConversations = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const result = await supportService.getAll(status, search);
            setItems(result?.items || []);
            setSummary({
                total: result?.total || 0,
                open: result?.open || 0,
                pending: result?.pending || 0,
                resolved: result?.resolved || 0
            });

            if (selectedId && !(result?.items || []).some(x => x.id === selectedId)) {
                setSelectedId(null);
                setSelected(null);
                setMessages([]);
            }
        } catch (err) {
            setError(err.message || "Unable to load conversations.");
        } finally {
            setLoading(false);
        }
    }, [status, search, selectedId]);

    const loadDetail = useCallback(async id => {
        if (!id) return;

        setDetailLoading(true);
        try {
            const result = await supportService.getById(id);
            setSelected(result?.conversation || null);
            setMessages(result?.messages || []);
            setAssigneeId(
                result?.conversation?.assignedToUserId
                    ? String(result.conversation.assignedToUserId)
                    : ""
            );
        } catch (err) {
            setError(err.message || "Unable to load conversation.");
        } finally {
            setDetailLoading(false);
        }
    }, []);

    useEffect(() => {
        loadConversations();
    }, [loadConversations]);

    useEffect(() => {
        let active = true;
        Promise.allSettled([
            bookingService.getCustomers(),
            routePlanningService.getShipments(),
            supportService.getStaff()
        ]).then(([custRes, shipRes, staffRes]) => {
            if (!active) return;
            if (custRes.status === "fulfilled" && Array.isArray(custRes.value)) {
                setCustomers(custRes.value);
            }
            if (shipRes.status === "fulfilled" && Array.isArray(shipRes.value)) {
                setShipments(shipRes.value);
            }
            if (staffRes.status === "fulfilled" && Array.isArray(staffRes.value)) {
                setStaff(staffRes.value);
            }
        });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (selectedId) loadDetail(selectedId);
    }, [selectedId, loadDetail]);

    const customerOptions = useMemo(
        () => customers.map(c => ({
            value: String(c.id),
            label: c.companyName,
            sublabel: c.contactName || c.email || c.phone || ""
        })),
        [customers]
    );

    const shipmentOptions = useMemo(() => {
        const selectedCustomer = customers.find(c => String(c.id) === String(form.customerId));
        const filtered = selectedCustomer
            ? shipments.filter(s => s.customer === selectedCustomer.companyName)
            : shipments;

        return filtered.map(s => ({
            value: String(s.id),
            label: s.trackingNumber,
            sublabel: `${s.customer} · ${s.origin} → ${s.destination}`
        }));
    }, [shipments, customers, form.customerId]);

    function updateForm(field, value) {
        setForm(previous => ({ ...previous, [field]: value }));
    }

    function handleCustomerSelect(value) {
        const cust = customers.find(c => String(c.id) === String(value));
        setForm(previous => {
            const currentShipment = shipments.find(s => String(s.id) === String(previous.shipmentId));
            const keepShipment = !cust || (currentShipment && currentShipment.customer === cust.companyName);
            return {
                ...previous,
                customerId: value,
                shipmentId: keepShipment ? previous.shipmentId : "",
                contactName: !previous.contactName && cust?.contactName ? cust.contactName : previous.contactName,
                phoneNumber: !previous.phoneNumber && cust?.phone ? cust.phone : previous.phoneNumber
            };
        });
    }

    function handleShipmentSelect(value) {
        const ship = shipments.find(s => String(s.id) === String(value));
        const matchedCustomer = ship ? customers.find(c => c.companyName === ship.customer) : null;
        setForm(previous => ({
            ...previous,
            shipmentId: value,
            customerId: !previous.customerId && matchedCustomer ? String(matchedCustomer.id) : previous.customerId,
            contactName: !previous.contactName && matchedCustomer?.contactName ? matchedCustomer.contactName : previous.contactName,
            phoneNumber: !previous.phoneNumber && matchedCustomer?.phone ? matchedCustomer.phone : previous.phoneNumber
        }));
    }

    async function handleCreate(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        try {
            const payload = {
                contactName: form.contactName,
                phoneNumber: form.phoneNumber,
                subject: form.subject,
                channel: form.channel,
                customerId: form.customerId ? Number(form.customerId) : null,
                shipmentId: form.shipmentId ? Number(form.shipmentId) : null
            };

            const initialMsg = form.initialMessage.trim();
            const result = await supportService.create(payload);
            if (result?.id && initialMsg) {
                await supportService.addDraft(result.id, initialMsg);
            }
            setForm(EMPTY_FORM);
            setShowCreate(false);
            setNotice(initialMsg
                ? "Conversation created and initial draft saved."
                : "Conversation created successfully.");
            await loadConversations();

            if (result?.id) setSelectedId(result.id);
        } catch (err) {
            setError(err.message || "Unable to create conversation.");
        } finally {
            setSaving(false);
        }
    }

    async function handleReply(event) {
        event.preventDefault();
        if (!reply.trim() || !selectedId) return;

        setSaving(true);
        setError("");
        setNotice("");

        try {
            await supportService.addDraft(selectedId, reply.trim());
            setReply("");
            setNotice("Reply saved as a draft. It has not been sent.");
            await loadDetail(selectedId);
            await loadConversations();
        } catch (err) {
            setError(err.message || "Unable to save draft.");
        } finally {
            setSaving(false);
        }
    }

    async function handleStatusChange(nextStatus) {
        if (!selectedId) return;

        setSaving(true);
        setError("");

        try {
            await supportService.updateStatus(selectedId, nextStatus);
            setNotice(`Conversation marked ${nextStatus.toLowerCase()}.`);
            await loadDetail(selectedId);
            await loadConversations();
        } catch (err) {
            setError(err.message || "Unable to update status.");
        } finally {
            setSaving(false);
        }
    }

    async function handleAssign(event) {
        event.preventDefault();
        if (!selectedId) return;

        setSaving(true);
        setError("");

        try {
            await supportService.assign(
                selectedId,
                assigneeId.trim() ? Number(assigneeId) : null
            );
            setNotice("Conversation assignment updated.");
            await loadDetail(selectedId);
            await loadConversations();
        } catch (err) {
            setError(err.message || "Unable to assign conversation.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="support-page">
            <div className="support-heading">
                <div>
                    <span className="support-eyebrow">CUSTOMER COMMUNICATION</span>
                    <h1>Qubriq Connect</h1>
                    <p>Manage customer conversations and shipment-related support.</p>
                </div>

                <button
                    className="support-primary-button"
                    type="button"
                    onClick={() => setShowCreate(value => !value)}
                >
                    + New conversation
                </button>
            </div>

            {error && <div className="support-alert support-error">{error}</div>}
            {notice && <div className="support-alert support-success">{notice}</div>}

            <div className="support-metrics">
                <div className="support-metric">
                    <span>Total conversations</span>
                    <strong>{summary.total}</strong>
                </div>
                <div className="support-metric">
                    <span>Open</span>
                    <strong>{summary.open}</strong>
                </div>
                <div className="support-metric">
                    <span>Pending</span>
                    <strong>{summary.pending}</strong>
                </div>
                <div className="support-metric">
                    <span>Resolved</span>
                    <strong>{summary.resolved}</strong>
                </div>
            </div>

            {showCreate && (
                <form className="support-create-panel" onSubmit={handleCreate}>
                    <div className="support-panel-heading">
                        <div>
                            <h2>New conversation</h2>
                            <p>Create a customer support record.</p>
                        </div>
                        <button type="button" className="support-close" onClick={() => setShowCreate(false)}>
                            ×
                        </button>
                    </div>

                    <div className="support-form-grid">
                        <label>
                            Contact name *
                            <input required maxLength="150" value={form.contactName}
                                onChange={e => updateForm("contactName", e.target.value)} />
                        </label>

                        <label>
                            Phone number *
                            <input required maxLength="30" value={form.phoneNumber}
                                placeholder="+91..."
                                onChange={e => updateForm("phoneNumber", e.target.value)} />
                        </label>

                        <label>
                            Subject *
                            <input required maxLength="200" value={form.subject}
                                onChange={e => updateForm("subject", e.target.value)} />
                        </label>

                        <label>
                            Channel
                            <select value={form.channel}
                                onChange={e => updateForm("channel", e.target.value)}>
                                <option value="Internal">Internal</option>
                                <option value="WhatsApp">WhatsApp</option>
                            </select>
                        </label>

                        <div className="support-form-field">
                            <span>Customer (optional)</span>
                            <SearchableSelect
                                options={customerOptions}
                                value={form.customerId}
                                onChange={handleCustomerSelect}
                                placeholder="Search customer..."
                                emptyLabel="No customers available"
                                ariaLabel="Select customer"
                            />
                        </div>

                        <div className="support-form-field">
                            <span>Shipment (optional)</span>
                            <SearchableSelect
                                options={shipmentOptions}
                                value={form.shipmentId}
                                onChange={handleShipmentSelect}
                                placeholder="Search tracking or route..."
                                emptyLabel="No shipments available"
                                ariaLabel="Select shipment"
                            />
                        </div>

                        <label className="support-form-span">
                            Initial draft message (optional)
                            <textarea
                                rows="2"
                                maxLength="10000"
                                placeholder="Draft an opening operational update or support note..."
                                value={form.initialMessage}
                                onChange={e => updateForm("initialMessage", e.target.value)}
                            />
                        </label>
                    </div>

                    <div className="support-form-actions">
                        <button type="button" className="support-secondary-button"
                            onClick={() => setShowCreate(false)}>Cancel</button>
                        <button type="submit" className="support-primary-button" disabled={saving}>
                            {saving ? "Creating..." : "Create conversation"}
                        </button>
                    </div>
                </form>
            )}

            <div className="support-workspace">
                <section className="support-inbox">
                    <div className="support-inbox-heading">
                        <div>
                            <h2>Inbox</h2>
                            <span>{items.length} conversations</span>
                        </div>
                    </div>

                    <input
                        className="support-search"
                        type="search"
                        placeholder="Search contact, phone or tracking..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />

                    <div className="support-filters">
                        {["All", "Open", "Pending", "Resolved"].map(value => (
                            <button
                                type="button"
                                key={value}
                                className={status === value ? "active" : ""}
                                onClick={() => setStatus(value)}
                            >
                                {value}
                            </button>
                        ))}
                    </div>

                    <div className="support-conversation-list">
                        {loading && <p className="support-empty">Loading conversations...</p>}

                        {!loading && items.length === 0 && (
                            <p className="support-empty">No conversations found.</p>
                        )}

                        {!loading && items.map(item => (
                            <button
                                type="button"
                                key={item.id}
                                className={`support-conversation-item ${selectedId === item.id ? "selected" : ""}`}
                                onClick={() => setSelectedId(item.id)}
                            >
                                <div className="support-contact-row">
                                    <strong>{item.contactName}</strong>
                                    <span className={`support-status ${statusClass(item.status)}`}>
                                        {item.status}
                                    </span>
                                </div>
                                <span className="support-subject">{item.subject}</span>
                                <span className="support-contact-meta">
                                    {item.phoneNumber} · {item.channel}
                                </span>
                                <span className="support-contact-meta">
                                    {item.trackingNumber || "No shipment linked"}
                                </span>
                                <span className="support-contact-date">
                                    {formatDate(item.lastMessageAtUtc || item.createdAtUtc)}
                                </span>
                            </button>
                        ))}
                    </div>
                </section>

                <section className="support-conversation-detail">
                    {!selectedId && (
                        <div className="support-detail-placeholder">
                            <div className="support-placeholder-icon" aria-hidden="true">
                                <MessageSquare size={32} />
                            </div>
                            <h2>No conversation selected</h2>
                            <p>Select a conversation from the inbox on the left to inspect its message history, assign staff, or save an internal draft reply.</p>
                            <button
                                type="button"
                                className="qb-btn qb-btn-primary"
                                style={{ marginTop: 12 }}
                                onClick={() => setShowCreate(true)}
                            >
                                + Start New Conversation
                            </button>
                        </div>
                    )}

                    {selectedId && detailLoading && (
                        <p className="support-empty">Loading conversation...</p>
                    )}

                    {selected && !detailLoading && (
                        <>
                            <div className="support-detail-header">
                                <div>
                                    <span className="support-eyebrow">CONVERSATION #{selected.id}</span>
                                    <h2>{selected.contactName}</h2>
                                    <p>{selected.phoneNumber} · {selected.channel}</p>
                                </div>
                                <span className={`support-status ${statusClass(selected.status)}`}>
                                    {selected.status}
                                </span>
                            </div>

                            <div className="support-detail-info">
                                <div>
                                    <span>Subject</span>
                                    <strong>{selected.subject}</strong>
                                </div>
                                <div>
                                    <span>Customer</span>
                                    <strong>{selected.customerName || "Not linked"}</strong>
                                </div>
                                <div>
                                    <span>Shipment</span>
                                    <strong>{selected.trackingNumber || "Not linked"}</strong>
                                </div>
                            </div>

                            <div className="support-management-row">
                                <form onSubmit={handleAssign} className="support-assign-form">
                                    <label htmlFor="support-assignee">Assign staff member</label>
                                    <select
                                        id="support-assignee"
                                        value={assigneeId}
                                        onChange={e => setAssigneeId(e.target.value)}
                                    >
                                        <option value="">Unassigned</option>
                                        {staff.map(member => (
                                            <option key={member.id} value={String(member.id)}>
                                                {member.fullName} ({member.role})
                                            </option>
                                        ))}
                                    </select>
                                    <button className="support-secondary-button" disabled={saving}>
                                        Assign
                                    </button>
                                    <button type="button" className="support-text-button"
                                        onClick={() => setAssigneeId("")}>
                                        Clear
                                    </button>
                                </form>

                                <label className="support-status-control">
                                    Status
                                    <select
                                        value={selected.status}
                                        disabled={saving}
                                        onChange={e => handleStatusChange(e.target.value)}
                                    >
                                        <option value="Open">Open</option>
                                        <option value="Pending">Pending</option>
                                        <option value="Resolved">Resolved</option>
                                    </select>
                                </label>
                            </div>

                            <div className="support-message-heading">
                                <h3>Message history</h3>
                                <span>{messages.length} messages</span>
                            </div>

                            <div className="support-message-list">
                                {messages.length === 0 && (
                                    <p className="support-empty">No messages recorded yet.</p>
                                )}

                                {messages.map(message => (
                                    <article
                                        key={message.id}
                                        className={`support-message ${message.direction === "Incoming" ? "incoming" : "outgoing"}`}
                                    >
                                        <div className="support-message-meta">
                                            <strong>
                                                {message.direction === "Incoming"
                                                    ? selected.contactName
                                                    : message.createdBy || "Qubriq staff"}
                                            </strong>
                                            <span>{formatDate(message.createdAtUtc)}</span>
                                        </div>
                                        <p>{message.content}</p>
                                        <span className={`support-delivery ${statusClass(message.deliveryStatus)}`}>
                                            {message.deliveryStatus}
                                        </span>
                                    </article>
                                ))}
                            </div>

                            <form className="support-reply-form" onSubmit={handleReply}>
                                <label htmlFor="support-reply">Prepare a reply</label>
                                <textarea
                                    id="support-reply"
                                    rows="3"
                                    maxLength="10000"
                                    placeholder="Write a customer response..."
                                    value={reply}
                                    onChange={e => setReply(e.target.value)}
                                    disabled={selected.status === "Resolved"}
                                />
                                <div className="support-reply-footer">
                                    <span>Saved as draft only. No WhatsApp message will be sent.</span>
                                    <button type="submit" className="support-primary-button"
                                        disabled={saving || !reply.trim() || selected.status === "Resolved"}>
                                        {saving ? "Saving..." : "Save draft"}
                                    </button>
                                </div>
                            </form>
                        </>
                    )}
                </section>
                <aside className="support-inspector">
                    <h3>Conversation Inspector</h3>
                    {!selected ? (
                        <p className="support-empty">Select a conversation to inspect customer, shipment, staff assignment, and status details.</p>
                    ) : (
                        <>
                            <div className="support-inspector-card">
                                <span>Customer</span>
                                <strong>{selected.customerName || "Not linked"}</strong>
                                <span>Contact: {selected.contactName} ({selected.phoneNumber})</span>
                            </div>
                            <div className="support-inspector-card">
                                <span>Shipment</span>
                                <strong>{selected.trackingNumber || "Not linked"}</strong>
                                <span>Channel: {selected.channel}</span>
                            </div>
                            <div className="support-inspector-card">
                                <span>Assigned Staff</span>
                                <strong>{selected.assignedTo || "Unassigned"}</strong>
                            </div>
                            <div className="support-inspector-card">
                                <span>Status</span>
                                <strong>{selected.status}</strong>
                            </div>
                        </>
                    )}
                </aside>
            </div>

            <div className="support-integration-note">
                <strong>WhatsApp integration status: Not connected</strong>
                <span>
                    Conversation management and draft storage are active.
                    Meta WhatsApp Cloud API credentials and webhook setup are still required
                    for actual message delivery and incoming messages.
                </span>
            </div>
        </section>
    );
}

export default SupportConnectPage;
