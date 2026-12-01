import { useCallback, useEffect, useState } from "react";
import { supportService } from "../services/supportService";
import "../styles/dashboard.css";
import "../styles/support-connect.css";

const EMPTY_FORM = {
    contactName: "",
    phoneNumber: "",
    subject: "",
    channel: "Internal",
    customerId: "",
    shipmentId: ""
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
        if (selectedId) loadDetail(selectedId);
    }, [selectedId, loadDetail]);

    function updateForm(field, value) {
        setForm(previous => ({ ...previous, [field]: value }));
    }

    async function handleCreate(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        try {
            const payload = {
                ...form,
                customerId: form.customerId ? Number(form.customerId) : null,
                shipmentId: form.shipmentId ? Number(form.shipmentId) : null
            };

            const result = await supportService.create(payload);
            setForm(EMPTY_FORM);
            setShowCreate(false);
            setNotice("Conversation created successfully.");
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

                        <label>
                            Customer ID (optional)
                            <input type="number" min="1" value={form.customerId}
                                onChange={e => updateForm("customerId", e.target.value)} />
                        </label>

                        <label>
                            Shipment ID (optional)
                            <input type="number" min="1" value={form.shipmentId}
                                onChange={e => updateForm("shipmentId", e.target.value)} />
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
                            <div className="support-placeholder-icon">◉</div>
                            <h2>Select a conversation</h2>
                            <p>Choose a conversation from the inbox to view its history and manage replies.</p>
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
                                    <label htmlFor="support-assignee">Assign staff user ID</label>
                                    <input
                                        id="support-assignee"
                                        type="number"
                                        min="1"
                                        placeholder="User ID"
                                        value={assigneeId}
                                        onChange={e => setAssigneeId(e.target.value)}
                                    />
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
