import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { bookingService } from "../services/bookingService";
import { dispatcherService } from "../services/dispatcherService";
import { useAuth } from "../context/AuthContext";
import { ConfirmDialog, useToast } from "../components/ui";
import { LOGISTICS_HUBS } from "../constants/hubs";
import "../styles/bookings.css";
import "../styles/dashboard.css";

const emptyForm = {
    customerId: "",
    origin: "",
    destination: "",
    cargoName: "",
    cargoCategory: "",
    packageCount: "1",
    totalWeightKg: "",
    lengthCm: "",
    widthCm: "",
    heightCm: "",
    isFragile: false,
    specialHandlingRequirements: "",
    priority: "Normal",
    pickupDate: "",
    expectedDeliveryDate: "",
    deliveryTimeWindow: "",
    additionalInstructions: "",
    status: "Confirmed"
};

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString();
}

function statusClass(status) {
    const normalized = (status || "").toLowerCase();

    if (normalized === "confirmed") return "booking-status-confirmed";
    if (normalized === "draft") return "booking-status-draft";

    return "booking-status-other";
}

function BookingsPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, hasRole, logout } = useAuth();

    const isBookingCustomer = hasRole("BookingCustomer");
    const canSelectCustomer =
        hasRole("Admin") || hasRole("OperationsDispatcher");
    const bookingBasePath = isBookingCustomer
        ? "/customer/bookings"
        : "/app/bookings";

    const [bookings, setBookings] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("All");
    const [loading, setLoading] = useState(true);
    const [customersLoading, setCustomersLoading] = useState(false);
    const [error, setError] = useState("");
    const [customerError, setCustomerError] = useState("");
    const [showForm, setShowForm] = useState(
        location.pathname.endsWith("/new")
    );
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");
    const [reloadToken, setReloadToken] = useState(0);
    const [pendingStatusChange, setPendingStatusChange] = useState(null);
    const [statusBusy, setStatusBusy] = useState(false);
    const toast = useToast();

    useEffect(() => {
        setShowForm(location.pathname.endsWith("/new"));
    }, [location.pathname]);

    useEffect(() => {
        if (!showForm) return;
        function onKeyDown(e) {
            if (e.key === "Escape" && !saving) {
                setShowForm(false);
                setFormError("");
                navigate(bookingBasePath, { replace: true });
            }
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [showForm, saving, navigate, bookingBasePath]);

    useEffect(() => {
        let cancelled = false;

        async function loadBookings() {
            setLoading(true);
            setError("");

            try {
                const result = await bookingService.getAll(search, status);

                if (!cancelled) {
                    setBookings(Array.isArray(result) ? result : []);
                }
            } catch (err) {
                if (!cancelled) {
                    setBookings([]);
                    setError(err.message || "Unable to load bookings.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadBookings();

        return () => {
            cancelled = true;
        };
    }, [search, status, reloadToken]);

    useEffect(() => {
        if (!showForm || !canSelectCustomer) {
            setCustomers([]);
            setCustomerError("");
            setCustomersLoading(false);
            return;
        }

        let cancelled = false;

        async function loadCustomers() {
            setCustomersLoading(true);
            setCustomerError("");

            try {
                const result = await bookingService.getCustomers();

                if (!cancelled) {
                    setCustomers(Array.isArray(result) ? result : []);
                }
            } catch (err) {
                if (!cancelled) {
                    setCustomers([]);
                    setCustomerError(
                        err.message || "Unable to load active customers."
                    );
                }
            } finally {
                if (!cancelled) setCustomersLoading(false);
            }
        }

        loadCustomers();

        return () => {
            cancelled = true;
        };
    }, [showForm, canSelectCustomer]);
    function updateBookingStatus(booking, targetStatus) {
        setPendingStatusChange({ booking, targetStatus });
    }

    async function confirmBookingStatusChange() {
        if (!pendingStatusChange) return;
        const { booking, targetStatus } = pendingStatusChange;

        setStatusBusy(true);
        setError("");
        setSuccess("");

        try {
            await dispatcherService.updateBookingStatus(booking.id, targetStatus);
            const msg = `${booking.bookingId} updated to ${targetStatus}.`;
            setSuccess(msg);
            toast.success(msg);
            setPendingStatusChange(null);
            setReloadToken((value) => value + 1);
        } catch (err) {
            const msg = err.message || "Unable to update booking status.";
            setError(msg);
            toast.error(msg);
        } finally {
            setStatusBusy(false);
        }
    }
    function openCreateForm() {
        setForm(emptyForm);
        setFormError("");
        setSuccess("");
        navigate(`${bookingBasePath}/new`);
    }

    function closeCreateForm() {
        if (saving) return;

        setShowForm(false);
        setForm(emptyForm);
        setFormError("");
        navigate(bookingBasePath);
    }

    function handleInputChange(event) {
        const { name, value, type, checked } = event.target;

        setForm((current) => ({
            ...current,
            [name]: type === "checkbox" ? checked : value
        }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setFormError("");
        setSuccess("");

        if (canSelectCustomer && !form.customerId) {
            setFormError("Please select an active customer.");
            return;
        }

        if (!form.pickupDate) {
            setFormError("Please select a pickup date.");
            return;
        }

        if (
            form.expectedDeliveryDate &&
            form.expectedDeliveryDate < form.pickupDate
        ) {
            setFormError(
                "Expected delivery date cannot be earlier than pickup date."
            );
            return;
        }

        const toUtc = (dateValue) => {
            if (!dateValue) return null;

            const date = new Date(`${dateValue}T12:00:00Z`);

            return Number.isNaN(date.getTime())
                ? null
                : date.toISOString();
        };

        const payload = {
            ...(canSelectCustomer
                ? { customerId: Number(form.customerId) }
                : {}),
            origin: form.origin.trim(),
            destination: form.destination.trim(),
            cargoName: form.cargoName.trim(),
            cargoCategory: form.cargoCategory.trim() || null,
            packageCount: Number(form.packageCount),
            totalWeightKg: Number(form.totalWeightKg),
            lengthCm: form.lengthCm ? Number(form.lengthCm) : null,
            widthCm: form.widthCm ? Number(form.widthCm) : null,
            heightCm: form.heightCm ? Number(form.heightCm) : null,
            isFragile: form.isFragile,
            specialHandlingRequirements:
                form.specialHandlingRequirements.trim() || null,
            priority: form.priority,
            pickupDateUtc: toUtc(form.pickupDate),
            expectedDeliveryUtc: toUtc(form.expectedDeliveryDate),
            deliveryTimeWindow: form.deliveryTimeWindow.trim() || null,
            additionalInstructions:
                form.additionalInstructions.trim() || null,
            status: form.status
        };

        if (
            !payload.origin ||
            !payload.destination ||
            !payload.cargoName ||
            !payload.packageCount ||
            !payload.totalWeightKg ||
            payload.packageCount < 1 ||
            payload.totalWeightKg <= 0
        ) {
            setFormError(
                "Complete all required fields with valid package and weight values."
            );
            return;
        }

        setSaving(true);

        try {
            const result = await bookingService.create(payload);

            setSuccess(
                `Booking created successfully. Tracking number: ${
                    result?.trackingNumber || "Created"
                }`
            );

            setForm(emptyForm);
            setShowForm(false);
            navigate(bookingBasePath);
            setReloadToken((value) => value + 1);
        } catch (err) {
            setFormError(
                err.message || "Unable to create the booking."
            );
        } finally {
            setSaving(false);
        }
    }

    if (isBookingCustomer) {
        return (
            <div className="qb-portal-shell">
                <header className="qb-portal-topbar">
                    <Link to="/customer" className="qb-portal-brand">
                        Qubriq <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.8 }}>Customer Portal</span>
                    </Link>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <Link to="/customer" className="qb-btn qb-btn-secondary">
                            ← Portal Home
                        </Link>
                        <span style={{ fontSize: 13 }}>{user?.fullName || "Customer"}</span>
                        <button
                            type="button"
                            className="qb-btn qb-btn-secondary"
                            onClick={() => {
                                logout();
                                navigate("/login", { replace: true });
                            }}
                        >
                            Sign out
                        </button>
                    </div>
                </header>
                <main className="qb-portal-main">
                    <section className="booking-page">
                        <div className="page-heading-row">
                            <div>
                                <h1>My Bookings</h1>
                                <p>Create and track your shipment bookings.</p>
                            </div>
                            <div className="page-actions">
                                <button
                                    type="button"
                                    className="qb-btn qb-btn-primary"
                                    onClick={openCreateForm}
                                >
                                    + Create Booking
                                </button>
                            </div>
                        </div>

                        {success && (
                            <div className="booking-success" role="status">
                                {success}
                            </div>
                        )}

                        <div className="dashboard-card booking-list-card">
                            <div className="booking-toolbar">
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search by tracking ID or location..."
                                    aria-label="Search bookings"
                                />
                                <select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    aria-label="Filter bookings by status"
                                >
                                    <option value="All">All Statuses</option>
                                    <option value="Draft">Draft</option>
                                    <option value="Confirmed">Confirmed</option>
                                    <option value="Assigned">Assigned</option>
                                    <option value="PickedUp">PickedUp</option>
                                    <option value="InTransit">InTransit</option>
                                    <option value="Delivered">Delivered</option>
                                    <option value="Rejected">Rejected</option>
                                </select>
                            </div>

                            {loading && <p className="booking-empty">Loading bookings...</p>}
                            {!loading && error && <div className="booking-error" role="alert">{error}</div>}
                            {!loading && !error && bookings.length === 0 && (
                                <p className="booking-empty">No bookings found. Click &ldquo;+ Create Booking&rdquo; to submit your first shipment.</p>
                            )}
                            {!loading && !error && bookings.length > 0 && (
                                <div className="qb-table-wrap">
                                    <table className="qb-table">
                                        <thead>
                                            <tr>
                                                <th>Tracking ID</th>
                                                <th>Route</th>
                                                <th>Cargo</th>
                                                <th>Weight</th>
                                                <th>Priority</th>
                                                <th>Pickup</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {bookings.map((b) => (
                                                <tr key={b.id}>
                                                    <td><strong>{b.bookingId || "—"}</strong></td>
                                                    <td>{b.pickupLocation || "—"} → {b.deliveryLocation || "—"}</td>
                                                    <td>{b.cargoName || b.cargoType || "—"}</td>
                                                    <td>{b.weight != null ? `${b.weight} kg` : "—"}</td>
                                                    <td>{b.priority || "—"}</td>
                                                    <td>{formatDate(b.pickupDate)}</td>
                                                    <td><span className={`booking-status-pill ${statusClass(b.status)}`}>{b.status}</span></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {showForm && (
                            <div className="booking-form-overlay" role="dialog" aria-modal="true" aria-labelledby="customer-booking-drawer-title">
                                <section className="booking-form-panel">
                                    <div className="booking-form-header">
                                        <div>
                                            <h2 id="customer-booking-drawer-title">Create Shipment Booking</h2>
                                            <p>Complete all 6 sections below. Providing package dimensions automatically registers an initial package for 3D load optimization.</p>
                                        </div>
                                        <button type="button" className="booking-close-button" aria-label="Close booking form" onClick={closeCreateForm} disabled={saving}>×</button>
                                    </div>
                                    <form onSubmit={handleSubmit}>
                                        <div className="booking-form-body">
                                            <div className="booking-form-section">
                                                <h3>1. Shipment locations</h3>
                                                <div className="booking-form-grid">
                                                    <label className="booking-field">
                                                        Pickup hub <span>*</span>
                                                        <select name="origin" value={form.origin} onChange={handleInputChange} required>
                                                            <option value="">Select pickup hub</option>
                                                            {LOGISTICS_HUBS.map(hub => (
                                                                <option key={hub.code} value={hub.name}>{hub.name} ({hub.code})</option>
                                                            ))}
                                                        </select>
                                                    </label>
                                                    <label className="booking-field">
                                                        Delivery hub <span>*</span>
                                                        <select name="destination" value={form.destination} onChange={handleInputChange} required>
                                                            <option value="">Select delivery hub</option>
                                                            {LOGISTICS_HUBS.filter(h => h.name !== form.origin).map(hub => (
                                                                <option key={hub.code} value={hub.name}>{hub.name} ({hub.code})</option>
                                                            ))}
                                                        </select>
                                                    </label>
                                                </div>
                                            </div>
                                            <div className="booking-form-section">
                                                <h3>2. Cargo information</h3>
                                                <div className="booking-form-grid">
                                                    <label className="booking-field">
                                                        Cargo name <span>*</span>
                                                        <input name="cargoName" value={form.cargoName} onChange={handleInputChange} maxLength={200} placeholder="e.g. Electronic equipment" required />
                                                    </label>
                                                    <label className="booking-field">
                                                        Cargo category
                                                        <input name="cargoCategory" value={form.cargoCategory} onChange={handleInputChange} maxLength={100} placeholder="e.g. Electronics" />
                                                    </label>
                                                </div>
                                            </div>
                                            <div className="booking-form-section">
                                                <h3>3. Package information</h3>
                                                <div className="booking-form-grid">
                                                    <label className="booking-field">
                                                        Package count <span>*</span>
                                                        <input type="number" name="packageCount" value={form.packageCount} onChange={handleInputChange} min="1" step="1" required />
                                                    </label>
                                                    <label className="booking-field">
                                                        Total weight (kg) <span>*</span>
                                                        <input type="number" name="totalWeightKg" value={form.totalWeightKg} onChange={handleInputChange} min="0.01" step="0.01" required />
                                                    </label>
                                                </div>
                                                <div className="booking-subsection-label">Dimensions (cm) — optional (recommended for automatic package creation)</div>
                                                <div className="booking-form-grid booking-dimensions-grid">
                                                    <label className="booking-field">Length<input type="number" name="lengthCm" value={form.lengthCm} onChange={handleInputChange} min="0.01" step="0.01" /></label>
                                                    <label className="booking-field">Width<input type="number" name="widthCm" value={form.widthCm} onChange={handleInputChange} min="0.01" step="0.01" /></label>
                                                    <label className="booking-field">Height<input type="number" name="heightCm" value={form.heightCm} onChange={handleInputChange} min="0.01" step="0.01" /></label>
                                                </div>
                                            </div>
                                            <div className="booking-form-section">
                                                <h3>4. Handling requirements</h3>
                                                <label className="booking-checkbox">
                                                    <input type="checkbox" name="isFragile" checked={form.isFragile} onChange={handleInputChange} />
                                                    Fragile cargo – special care required
                                                </label>
                                                <label className="booking-field booking-field-full">
                                                    Special handling requirements
                                                    <textarea name="specialHandlingRequirements" value={form.specialHandlingRequirements} onChange={handleInputChange} maxLength={500} rows={2} placeholder="Describe any special handling needs" />
                                                </label>
                                            </div>
                                            <div className="booking-form-section">
                                                <h3>5. Priority and delivery preferences</h3>
                                                <div className="booking-form-grid">
                                                    <label className="booking-field">Pickup date <span>*</span><input type="date" name="pickupDate" value={form.pickupDate} onChange={handleInputChange} required /></label>
                                                    <label className="booking-field">Expected delivery date<input type="date" name="expectedDeliveryDate" value={form.expectedDeliveryDate} onChange={handleInputChange} /></label>
                                                    <label className="booking-field">Delivery time window<input name="deliveryTimeWindow" value={form.deliveryTimeWindow} onChange={handleInputChange} maxLength={100} placeholder="e.g. 9 AM – 12 PM" /></label>
                                                    <label className="booking-field">
                                                        Priority <span>*</span>
                                                        <select name="priority" value={form.priority} onChange={handleInputChange} required>
                                                            <option value="Low">Low</option>
                                                            <option value="Normal">Normal</option>
                                                            <option value="High">High</option>
                                                            <option value="Urgent">Urgent</option>
                                                        </select>
                                                    </label>
                                                    <label className="booking-field">
                                                        Booking status <span>*</span>
                                                        <select name="status" value={form.status} onChange={handleInputChange} required>
                                                            <option value="Draft">Draft</option>
                                                            <option value="Confirmed">Confirmed</option>
                                                        </select>
                                                    </label>
                                                </div>
                                                <label className="booking-field booking-field-full">
                                                    Additional instructions
                                                    <textarea name="additionalInstructions" value={form.additionalInstructions} onChange={handleInputChange} maxLength={1000} rows={2} placeholder="Enter additional shipment instructions" />
                                                </label>
                                            </div>
                                            <div className="booking-form-section">
                                                <h3>6. Review and confirmation</h3>
                                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, padding: 12, background: "#f8fafc", borderRadius: 6, border: "1px solid #e2e8f0", fontSize: 13 }}>
                                                    <div><strong>Route:</strong> {form.origin || "—"} → {form.destination || "—"}</div>
                                                    <div><strong>Cargo:</strong> {form.cargoName || "—"} ({form.cargoCategory || "General"})</div>
                                                    <div><strong>Load:</strong> {form.packageCount || 1} pkg · {form.totalWeightKg || "0"} kg</div>
                                                    <div><strong>Handling:</strong> {form.isFragile ? "Fragile" : "Standard"} · {form.priority}</div>
                                                    <div><strong>Pickup:</strong> {form.pickupDate || "Not set"}</div>
                                                    <div><strong>Submission:</strong> {form.status}</div>
                                                </div>
                                            </div>
                                            {formError && <div className="booking-error" role="alert">{formError}</div>}
                                        </div>
                                        <div className="booking-form-actions">
                                            <button type="button" className="qb-btn qb-btn-secondary" onClick={closeCreateForm} disabled={saving}>Cancel</button>
                                            <button type="submit" className="qb-btn qb-btn-primary" disabled={saving}>{saving ? "Creating..." : "Create Booking"}</button>
                                        </div>
                                    </form>
                                </section>
                            </div>
                        )}
                    </section>
                </main>
            </div>
        );
    }

    return (
        <section className="module-page booking-page">
            <div className="page-heading-row">
                <div>
                    <h1>Booking Management</h1>
                    <p>
                        Create and manage customer shipment bookings.
                    </p>
                </div>

                <div className="page-actions">
                    <button
                        type="button"
                        className="button-primary"
                        onClick={openCreateForm}
                    >
                        + Create Booking
                    </button>
                </div>
            </div>

            {success && (
                <div className="booking-success" role="status">
                    {success}
                </div>
            )}

            <div className="dashboard-card booking-list-card">
                <div className="booking-toolbar">
                    <input
                        type="search"
                        placeholder="Search booking ID or customer..."
                        aria-label="Search bookings"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />

                    <select
                        aria-label="Filter bookings by status"
                        value={status}
                        onChange={(event) => setStatus(event.target.value)}
                    >
                        <option value="All">All statuses</option>
                        <option value="Draft">Draft</option>
                        <option value="Confirmed">Confirmed</option>
                    </select>
                </div>

                {error && (
                    <div className="booking-error" role="alert">
                        Unable to load bookings: {error}
                    </div>
                )}

                {loading && (
                    <div className="dashboard-empty">
                        Loading bookings...
                    </div>
                )}

                {!loading && !error && bookings.length === 0 && (
                    <div className="dashboard-empty booking-empty">
                        <div className="empty-symbol" aria-hidden="true">▤</div>
                        <strong>No bookings found</strong>
                        <span>
                            Create a booking to see shipment requests here.
                        </span>
                        <button
                            type="button"
                            className="button-primary"
                            onClick={openCreateForm}
                        >
                            Create your first booking
                        </button>
                    </div>
                )}

                {!loading && !error && bookings.length > 0 && (
                    <div className="booking-cards-grid">
                        {bookings.map((booking) => (
                            <article className="booking-box-card" key={booking.id}>
                                <div className="booking-box-top">
                                    <div>
                                        <span className="booking-box-id">{booking.bookingId || "—"}</span>
                                        <span className="booking-box-customer">{booking.customer || "Customer"}</span>
                                    </div>
                                    <span className={statusClass(booking.status)}>
                                        {booking.status || "Unknown"}
                                    </span>
                                </div>

                                <div className="booking-box-route">
                                    <span>{booking.pickupLocation || "—"}</span>
                                    <span className="booking-box-route-arrow" aria-hidden="true">→</span>
                                    <span style={{ textAlign: "right" }}>{booking.deliveryLocation || "—"}</span>
                                </div>

                                <div className="booking-box-meta">
                                    <div>
                                        <span>Cargo</span>
                                        <strong>{booking.cargoName || booking.cargoType || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Weight</span>
                                        <strong>{booking.weight != null ? `${booking.weight} kg` : "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Pickup Date</span>
                                        <strong>{formatDate(booking.pickupDate)}</strong>
                                    </div>
                                    <div>
                                        <span>Priority</span>
                                        <strong>{booking.priority || "Standard"}</strong>
                                    </div>
                                </div>

                                {canSelectCustomer && (booking.status === "Draft" || booking.status === "Confirmed") && (
                                    <div className="booking-box-footer">
                                        <div className="dispatcher-booking-actions">
                                            {booking.status === "Draft" && (
                                                <>
                                                    <button type="button" className="dispatcher-inline-button" onClick={() => updateBookingStatus(booking, "Confirmed")}>Confirm</button>
                                                    <button type="button" className="dispatcher-inline-button danger" onClick={() => updateBookingStatus(booking, "Rejected")}>Reject</button>
                                                </>
                                            )}
                                            {(booking.status === "Draft" || booking.status === "Confirmed") && (
                                                <button type="button" className="dispatcher-inline-button danger" onClick={() => updateBookingStatus(booking, "Cancelled")}>Cancel</button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                )}

                {!loading && !error && bookings.length > 0 && (
                    <div className="booking-list-footer">
                        Showing {bookings.length} booking(s)
                    </div>
                )}
            </div>

            {showForm && (
                <div className="booking-form-overlay">
                    <section
                        className="booking-form-panel"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-form-title"
                    >
                        <div className="booking-form-header">
                            <div>
                                <h2 id="booking-form-title">Create Booking</h2>
                                <p>
                                    Enter shipment, cargo and pickup details.
                                </p>
                            </div>

                            <button
                                type="button"
                                className="booking-close-button"
                                onClick={closeCreateForm}
                                disabled={saving}
                                aria-label="Close booking form"
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="booking-form-body">
                                <div className="booking-form-section">
                                    <h3>Customer and route</h3>

                                    <div className="booking-form-grid">
                                        {canSelectCustomer && (
                                            <label className="booking-field booking-field-full">
                                                Customer <span>*</span>
                                                <select
                                                    name="customerId"
                                                    value={form.customerId}
                                                    onChange={handleInputChange}
                                                    required
                                                    disabled={customersLoading}
                                                >
                                                    <option value="">
                                                        {customersLoading
                                                            ? "Loading customers..."
                                                            : "Select an active customer"}
                                                    </option>
                                                    {customers.map((customer) => (
                                                        <option
                                                            key={customer.id}
                                                            value={customer.id}
                                                        >
                                                            {customer.companyName}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}

                                        <label className="booking-field">
                                            Pickup hub <span>*</span>
                                            <select
                                                name="origin"
                                                value={form.origin}
                                                onChange={handleInputChange}
                                                required
                                            >
                                                <option value="">Select pickup hub</option>
                                                {LOGISTICS_HUBS.map(hub => (
                                                    <option key={hub.code} value={hub.name}>{hub.name} ({hub.code})</option>
                                                ))}
                                            </select>
                                        </label>

                                        <label className="booking-field">
                                            Delivery hub <span>*</span>
                                            <select
                                                name="destination"
                                                value={form.destination}
                                                onChange={handleInputChange}
                                                required
                                            >
                                                <option value="">Select delivery hub</option>
                                                {LOGISTICS_HUBS.filter(h => h.name !== form.origin).map(hub => (
                                                    <option key={hub.code} value={hub.name}>{hub.name} ({hub.code})</option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                </div>

                                <div className="booking-form-section">
                                    <h3>2. Cargo information</h3>

                                    <div className="booking-form-grid">
                                        <label className="booking-field">
                                            Cargo name <span>*</span>
                                            <input
                                                name="cargoName"
                                                value={form.cargoName}
                                                onChange={handleInputChange}
                                                maxLength={200}
                                                placeholder="e.g. Electronic equipment"
                                                required
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Cargo category
                                            <input
                                                name="cargoCategory"
                                                value={form.cargoCategory}
                                                onChange={handleInputChange}
                                                maxLength={100}
                                                placeholder="e.g. Electronics"
                                            />
                                        </label>
                                    </div>
                                </div>

                                <div className="booking-form-section">
                                    <h3>3. Package information</h3>

                                    <div className="booking-form-grid">
                                        <label className="booking-field">
                                            Package count <span>*</span>
                                            <input
                                                type="number"
                                                name="packageCount"
                                                value={form.packageCount}
                                                onChange={handleInputChange}
                                                min="1"
                                                step="1"
                                                required
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Total weight (kg) <span>*</span>
                                            <input
                                                type="number"
                                                name="totalWeightKg"
                                                value={form.totalWeightKg}
                                                onChange={handleInputChange}
                                                min="0.01"
                                                step="0.01"
                                                placeholder="Enter total weight"
                                                required
                                            />
                                        </label>
                                    </div>

                                    <div className="booking-subsection-label">
                                        Dimensions (cm) – optional
                                    </div>

                                    <div className="booking-form-grid booking-dimensions-grid">
                                        <label className="booking-field">
                                            Length
                                            <input
                                                type="number"
                                                name="lengthCm"
                                                value={form.lengthCm}
                                                onChange={handleInputChange}
                                                min="0.01"
                                                step="0.01"
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Width
                                            <input
                                                type="number"
                                                name="widthCm"
                                                value={form.widthCm}
                                                onChange={handleInputChange}
                                                min="0.01"
                                                step="0.01"
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Height
                                            <input
                                                type="number"
                                                name="heightCm"
                                                value={form.heightCm}
                                                onChange={handleInputChange}
                                                min="0.01"
                                                step="0.01"
                                            />
                                        </label>
                                    </div>
                                </div>

                                <div className="booking-form-section">
                                    <h3>4. Handling requirements</h3>

                                    <label className="booking-checkbox">
                                        <input
                                            type="checkbox"
                                            name="isFragile"
                                            checked={form.isFragile}
                                            onChange={handleInputChange}
                                        />
                                        Fragile cargo – special care required
                                    </label>

                                    <label className="booking-field booking-field-full">
                                        Special handling requirements
                                        <textarea
                                            name="specialHandlingRequirements"
                                            value={form.specialHandlingRequirements}
                                            onChange={handleInputChange}
                                            maxLength={500}
                                            rows={2}
                                            placeholder="Describe any special handling needs"
                                        />
                                    </label>
                                </div>

                                <div className="booking-form-section">
                                    <h3>5. Priority and delivery preferences</h3>

                                    <div className="booking-form-grid">
                                        <label className="booking-field">
                                            Pickup date <span>*</span>
                                            <input
                                                type="date"
                                                name="pickupDate"
                                                value={form.pickupDate}
                                                onChange={handleInputChange}
                                                required
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Expected delivery date
                                            <input
                                                type="date"
                                                name="expectedDeliveryDate"
                                                value={form.expectedDeliveryDate}
                                                onChange={handleInputChange}
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Delivery time window
                                            <input
                                                name="deliveryTimeWindow"
                                                value={form.deliveryTimeWindow}
                                                onChange={handleInputChange}
                                                maxLength={100}
                                                placeholder="e.g. 9 AM – 12 PM"
                                            />
                                        </label>

                                        <label className="booking-field">
                                            Priority <span>*</span>
                                            <select
                                                name="priority"
                                                value={form.priority}
                                                onChange={handleInputChange}
                                                required
                                            >
                                                <option value="Low">Low</option>
                                                <option value="Normal">Normal</option>
                                                <option value="High">High</option>
                                                <option value="Urgent">Urgent</option>
                                            </select>
                                        </label>

                                        <label className="booking-field">
                                            Booking status <span>*</span>
                                            <select
                                                name="status"
                                                value={form.status}
                                                onChange={handleInputChange}
                                                required
                                            >
                                                <option value="Draft">Draft</option>
                                                <option value="Confirmed">Confirmed</option>
                                            </select>
                                        </label>
                                    </div>

                                    <label className="booking-field booking-field-full">
                                        Additional instructions
                                        <textarea
                                            name="additionalInstructions"
                                            value={form.additionalInstructions}
                                            onChange={handleInputChange}
                                            maxLength={1000}
                                            rows={3}
                                            placeholder="Enter additional shipment instructions"
                                        />
                                    </label>
                                </div>

                                <div className="booking-form-section">
                                    <h3>6. Review and confirmation</h3>
                                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, padding: 12, background: "#f8fafc", borderRadius: 6, border: "1px solid #e2e8f0", fontSize: 13 }}>
                                        <div><strong>Route:</strong> {form.origin || "—"} → {form.destination || "—"}</div>
                                        <div><strong>Cargo:</strong> {form.cargoName || "—"} ({form.cargoCategory || "General"})</div>
                                        <div><strong>Load:</strong> {form.packageCount || 1} pkg · {form.totalWeightKg || "0"} kg</div>
                                        <div><strong>Handling:</strong> {form.isFragile ? "Fragile" : "Standard"} · {form.priority}</div>
                                        <div><strong>Pickup:</strong> {form.pickupDate || "Not set"}</div>
                                        <div><strong>Submission:</strong> {form.status}</div>
                                    </div>
                                </div>

                                {canSelectCustomer && customerError && (
                                    <div className="booking-error" role="alert">
                                        {customerError}
                                    </div>
                                )}

                                {canSelectCustomer && customers.length === 0 &&
                                    !customersLoading &&
                                    !customerError && (
                                        <div className="booking-error" role="alert">
                                            No active customers are available.
                                            Add or activate a customer before creating a booking.
                                        </div>
                                    )}

                                {formError && (
                                    <div className="booking-error" role="alert">
                                        {formError}
                                    </div>
                                )}
                            </div>

                            <div className="booking-form-actions">
                                <button
                                    type="button"
                                    className="customer-button-secondary"
                                    onClick={closeCreateForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="button-primary"
                                    disabled={
                                        saving ||
                                        (canSelectCustomer &&
                                            (customersLoading ||
                                             customers.length === 0 ||
                                             Boolean(customerError)))
                                    }
                                >
                                    {saving ? "Creating..." : "Create Booking"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
            <ConfirmDialog
                open={Boolean(pendingStatusChange)}
                title="Update Booking Status"
                message={pendingStatusChange ? `Change ${pendingStatusChange.booking.bookingId} to ${pendingStatusChange.targetStatus}?` : ""}
                confirmLabel={pendingStatusChange?.targetStatus === "Rejected" ? "Reject Booking" : "Confirm"}
                variant={pendingStatusChange?.targetStatus === "Rejected" ? "danger" : "primary"}
                busy={statusBusy}
                onConfirm={confirmBookingStatusChange}
                onCancel={() => setPendingStatusChange(null)}
            />
        </section>
    );
}

export default BookingsPage;

