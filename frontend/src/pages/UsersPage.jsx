import { useCallback, useEffect, useState } from "react";
import { adminUsersService } from "../services/adminUsersService";
import { useAuth } from "../context/AuthContext";
import "../styles/dashboard.css";
import "../styles/settings-workspace.css";

const ROLES = ["All", "Admin", "OperationsDispatcher", "BookingCustomer", "ShipmentRecipient"];

function UsersPage() {
    const { user: currentUser } = useAuth();
    const [tab, setTab] = useState("users");
    const [users, setUsers] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [roleFilter, setRoleFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [showCreate, setShowCreate] = useState(false);
    const [creating, setCreating] = useState(false);
    const [drivers, setDrivers] = useState([]);
    const [form, setForm] = useState({
        accountRole: "OperationsDispatcher",
        fullName: "",
        email: "",
        password: "",
        recipientType: "FinalRecipient",
        driverId: ""
    });

    const loadUsers = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await adminUsersService.getUsers({
                role: roleFilter,
                isActive: statusFilter,
                search
            });
            setUsers(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.message || "Unable to load users.");
        } finally {
            setLoading(false);
        }
    }, [roleFilter, statusFilter, search]);

    const loadAuditLogs = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await adminUsersService.getAuditLogs(60);
            setAuditLogs(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.message || "Unable to load audit logs.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (tab === "users") {
            loadUsers();
            adminUsersService.getDrivers()
                .then(d => setDrivers(Array.isArray(d) ? d : []))
                .catch(() => setDrivers([]));
        } else {
            loadAuditLogs();
        }
    }, [tab, loadUsers, loadAuditLogs]);

    async function handleToggleStatus(target) {
        setBusyId(target.id);
        setError("");
        setMessage("");
        try {
            await adminUsersService.updateUserStatus(target.id, !target.isActive);
            setMessage(
                `User ${target.fullName} ${!target.isActive ? "activated" : "deactivated"}.`
            );
            await loadUsers();
        } catch (err) {
            setError(err.message || "Unable to update user status.");
        } finally {
            setBusyId(null);
        }
    }

    async function handleCreateAccount(event) {
        event.preventDefault();
        setCreating(true);
        setError("");
        setMessage("");
        try {
            if (form.accountRole === "ShipmentRecipient") {
                await adminUsersService.createRecipient({
                    fullName: form.fullName,
                    email: form.email,
                    password: form.password,
                    recipientType: form.recipientType,
                    driverId: form.recipientType === "DeliveryPersonnel" && form.driverId ? Number(form.driverId) : null
                });
                setMessage(`${form.recipientType === "DeliveryPersonnel" ? "Delivery Personnel" : "Final Recipient"} account provisioned.`);
            } else {
                await adminUsersService.createDispatcher({
                    fullName: form.fullName,
                    email: form.email,
                    password: form.password
                });
                setMessage("Operations & Dispatcher account provisioned.");
            }
            setForm({
                accountRole: "OperationsDispatcher",
                fullName: "",
                email: "",
                password: "",
                recipientType: "FinalRecipient",
                driverId: ""
            });
            setShowCreate(false);
            await loadUsers();
        } catch (err) {
            setError(err.message || "Unable to provision account.");
        } finally {
            setCreating(false);
        }
    }

    return (
        <section className="module-page settings-workspace">
            <div className="page-heading-row settings-heading">
                <div>
                    <span className="settings-eyebrow">ADMINISTRATION / ACCESS</span>
                    <h1>Users, Roles & Audit Logs</h1>
                    <p>Manage platform accounts, role assignments, and security audit trails.</p>
                </div>
                {tab === "users" && (
                    <button
                        type="button"
                        className="button-primary"
                        onClick={() => setShowCreate(v => !v)}
                    >
                        {showCreate ? "Close Form" : "+ Create Account"}
                    </button>
                )}
            </div>

            <nav className="settings-tabs" aria-label="User management views">
                <button
                    type="button"
                    className={`settings-tab ${tab === "users" ? "active" : ""}`}
                    onClick={() => setTab("users")}
                >
                    Users & Roles ({users.length})
                </button>
                <button
                    type="button"
                    className={`settings-tab ${tab === "audit" ? "active" : ""}`}
                    onClick={() => setTab("audit")}
                >
                    Audit Logs
                </button>
            </nav>

            {error && <div className="dispatcher-error" role="alert">{error}</div>}
            {message && <div className="settings-success" role="status">{message}</div>}

            {tab === "users" && (
                <>
                    {showCreate && (
                        <form className="dashboard-card settings-card" onSubmit={handleCreateAccount} style={{ marginBottom: 16 }}>
                            <h2>Create Staff or Recipient Account</h2>
                            <div className="form-grid" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", marginTop: 12 }}>
                                <label>
                                    Account role *
                                    <select
                                        value={form.accountRole}
                                        onChange={e => setForm(f => ({ ...f, accountRole: e.target.value }))}
                                    >
                                        <option value="OperationsDispatcher">Operations & Dispatcher</option>
                                        <option value="ShipmentRecipient">Final Receiver / Delivery Personnel</option>
                                    </select>
                                </label>
                                <label>
                                    Full name *
                                    <input
                                        type="text"
                                        required
                                        maxLength={150}
                                        value={form.fullName}
                                        onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))}
                                        placeholder="e.g. Priya Sharma"
                                    />
                                </label>
                                <label>
                                    Email *
                                    <input
                                        type="email"
                                        required
                                        maxLength={254}
                                        value={form.email}
                                        onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                                        placeholder="user@company.com"
                                    />
                                </label>
                                <label>
                                    Initial password (min 12 chars) *
                                    <input
                                        type="password"
                                        required
                                        minLength={12}
                                        maxLength={128}
                                        value={form.password}
                                        onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                                        placeholder="Minimum 12 characters"
                                    />
                                </label>
                                {form.accountRole === "ShipmentRecipient" && (
                                    <>
                                        <label>
                                            Recipient type *
                                            <select
                                                value={form.recipientType}
                                                onChange={e => setForm(f => ({ ...f, recipientType: e.target.value }))}
                                            >
                                                <option value="FinalRecipient">Final Receiver (Customer Consignee)</option>
                                                <option value="DeliveryPersonnel">Delivery Personnel (Driver)</option>
                                            </select>
                                        </label>
                                        {form.recipientType === "DeliveryPersonnel" && (
                                            <label>
                                                Link to Driver (optional)
                                                <select
                                                    value={form.driverId}
                                                    onChange={e => setForm(f => ({ ...f, driverId: e.target.value }))}
                                                >
                                                    <option value="">No driver linked</option>
                                                    {drivers.map(d => (
                                                        <option key={d.id} value={d.id}>
                                                            {d.fullName} ({d.licenseNumber})
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}
                                    </>
                                )}
                            </div>
                            <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
                                <button type="submit" className="button-primary" disabled={creating}>
                                    {creating ? "Creating..." : form.accountRole === "ShipmentRecipient" ? "Create Receiver Account" : "Create Dispatcher Account"}
                                </button>
                                <button type="button" className="button-secondary" onClick={() => setShowCreate(false)}>
                                    Cancel
                                </button>
                            </div>
                        </form>
                    )}

                    <div className="dashboard-card settings-card">
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                            <input
                                type="search"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Search by name or email..."
                                aria-label="Search users"
                                style={{ flex: "1 1 220px", padding: "8px 12px" }}
                            />
                            <select
                                value={roleFilter}
                                onChange={e => setRoleFilter(e.target.value)}
                                aria-label="Filter by role"
                                style={{ padding: "8px 12px" }}
                            >
                                {ROLES.map(r => (
                                    <option key={r} value={r}>{r === "All" ? "All Roles" : r}</option>
                                ))}
                            </select>
                            <select
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                                aria-label="Filter by status"
                                style={{ padding: "8px 12px" }}
                            >
                                <option value="">All Statuses</option>
                                <option value="true">Active</option>
                                <option value="false">Inactive</option>
                            </select>
                        </div>

                        {loading ? (
                            <p>Loading user accounts...</p>
                        ) : users.length === 0 ? (
                            <p>No users match the selected filters.</p>
                        ) : (
                            <div className="settings-table-wrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Name</th>
                                            <th>Email</th>
                                            <th>Roles</th>
                                            <th>Subtype</th>
                                            <th>Status</th>
                                            <th>Created</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.map(u => {
                                            const isSelf = Number(currentUser?.id) === Number(u.id);
                                            return (
                                                <tr key={u.id}>
                                                    <td><strong>{u.fullName}</strong></td>
                                                    <td>{u.email}</td>
                                                    <td>{(u.roles || []).join(", ") || "—"}</td>
                                                    <td>{u.recipientType || "—"}</td>
                                                    <td>
                                                        <span className={`status-pill ${u.isActive ? "active" : "inactive"}`}>
                                                            {u.isActive ? "Active" : "Inactive"}
                                                        </span>
                                                    </td>
                                                    <td>{new Date(u.createdAtUtc).toLocaleDateString()}</td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="button-secondary"
                                                            disabled={busyId === u.id || (isSelf && u.isActive)}
                                                            title={isSelf && u.isActive ? "Cannot deactivate your own account" : ""}
                                                            onClick={() => handleToggleStatus(u)}
                                                        >
                                                            {busyId === u.id
                                                                ? "Updating..."
                                                                : u.isActive
                                                                    ? "Deactivate"
                                                                    : "Activate"}
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            {tab === "audit" && (
                <div className="dashboard-card settings-card">
                    <h2>Recent Security & Operational Audit Logs</h2>
                    {loading ? (
                        <p>Loading audit logs...</p>
                    ) : auditLogs.length === 0 ? (
                        <p>No audit events recorded yet.</p>
                    ) : (
                        <div className="settings-table-wrap">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Timestamp</th>
                                        <th>Action</th>
                                        <th>Entity</th>
                                        <th>Entity ID</th>
                                        <th>User ID</th>
                                        <th>Details</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {auditLogs.map(log => (
                                        <tr key={log.id}>
                                            <td>{new Date(log.createdAtUtc).toLocaleString()}</td>
                                            <td><code>{log.action}</code></td>
                                            <td>{log.entityType}</td>
                                            <td>{log.entityId}</td>
                                            <td>{log.userId ?? "System"}</td>
                                            <td>{log.details || "—"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export default UsersPage;
