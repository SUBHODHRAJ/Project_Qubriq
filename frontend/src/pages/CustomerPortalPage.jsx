import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { bookingService } from "../services/bookingService";
import {
    Button,
    DataTable,
    ErrorState,
    KpiCard,
    LoadingSkeleton,
    Modal,
    PageHeader,
    SearchInput,
    StatusBadge
} from "../components/ui";

function CustomerPortalPage() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [bookings, setBookings] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selected, setSelected] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await bookingService.getAll("", "All");
            setBookings(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.message || "Unable to load your bookings.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    function handleLogout() {
        logout();
        navigate("/login", { replace: true });
    }

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        return bookings.filter((b) => {
            const matchStatus = statusFilter === "All" || b.status === statusFilter;
            const matchSearch = !term || [
                b.bookingId,
                b.pickupLocation,
                b.deliveryLocation,
                b.cargoName
            ].some((v) => String(v || "").toLowerCase().includes(term));
            return matchStatus && matchSearch;
        });
    }, [bookings, search, statusFilter]);

    const activeCount = bookings.filter((b) =>
        ["Confirmed", "Assigned", "PickedUp", "InTransit"].includes(b.status)
    ).length;
    const deliveredCount = bookings.filter((b) => b.status === "Delivered").length;

    const columns = [
        { key: "bookingId", header: "Tracking ID", render: (r) => <strong>{r.bookingId}</strong> },
        {
            key: "route",
            header: "Route",
            render: (r) => `${r.pickupLocation || "—"} → ${r.deliveryLocation || "—"}`
        },
        { key: "cargoName", header: "Cargo", render: (r) => r.cargoName || r.cargoType || "—" },
        {
            key: "weight",
            header: "Packages / Weight",
            render: (r) => `${r.packageCount ?? 1} pkg · ${r.weight ?? 0} kg`
        },
        { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
        {
            key: "actions",
            header: "Actions",
            render: (r) => (
                <Button variant="secondary" onClick={() => setSelected(r)}>
                    Track
                </Button>
            )
        }
    ];

    return (
        <div className="qb-portal-shell">
            <header className="qb-portal-topbar">
                <Link to="/customer" className="qb-portal-brand">
                    Qubriq <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.8 }}>Customer Portal</span>
                </Link>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 13 }}>{user?.fullName || "Customer"}</span>
                    <Button variant="secondary" onClick={handleLogout}>
                        Sign out
                    </Button>
                </div>
            </header>

            <main className="qb-portal-main">
                <PageHeader
                    breadcrumbs={[{ label: "Customer Portal" }, { label: "Overview" }]}
                    title={`Welcome, ${user?.fullName || "Customer"}`}
                    subtitle="Create shipment bookings, review cargo specifications, and track your active deliveries."
                    actions={
                        <>
                            <Link className="qb-btn qb-btn-secondary" to="/customer/bookings">
                                All Bookings
                            </Link>
                            <Link className="qb-btn qb-btn-primary" to="/customer/bookings/new">
                                + Create New Booking
                            </Link>
                        </>
                    }
                />

                <div className="qb-kpi-grid">
                    <KpiCard label="Total Bookings" value={bookings.length} note="Your organization's bookings" />
                    <KpiCard label="Active Shipments" value={activeCount} note="Confirmed, assigned, or in transit" />
                    <KpiCard label="Delivered Shipments" value={deliveredCount} note="Completed deliveries" />
                </div>

                <section className="qb-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                        <h2 className="qb-card-title" style={{ margin: 0 }}>My Recent Shipments</h2>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                            <div style={{ width: 240 }}>
                                <SearchInput
                                    value={search}
                                    onChange={setSearch}
                                    placeholder="Search tracking or route..."
                                    ariaLabel="Search customer shipments"
                                />
                            </div>
                            <select
                                className="qb-select"
                                style={{ width: 160 }}
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                aria-label="Filter by status"
                            >
                                <option value="All">All Statuses</option>
                                <option value="Draft">Draft</option>
                                <option value="Confirmed">Confirmed</option>
                                <option value="Assigned">Assigned</option>
                                <option value="PickedUp">PickedUp</option>
                                <option value="InTransit">InTransit</option>
                                <option value="Delivered">Delivered</option>
                            </select>
                        </div>
                    </div>

                    {loading && <LoadingSkeleton rows={4} />}
                    {!loading && error && <ErrorState message={error} onRetry={load} />}
                    {!loading && !error && (
                        <DataTable
                            columns={columns}
                            rows={filtered}
                            emptyTitle="No bookings found"
                            emptyDescription="Create your first shipment booking to start tracking deliveries."
                        />
                    )}
                </section>
            </main>

            <Modal
                open={Boolean(selected)}
                title={selected ? `Shipment ${selected.bookingId}` : "Shipment Details"}
                onClose={() => setSelected(null)}
                footer={
                    <Button variant="secondary" onClick={() => setSelected(null)}>
                        Close
                    </Button>
                }
            >
                {selected && (
                    <div style={{ display: "grid", gap: 10, fontSize: 13 }}>
                        <div><strong>Status:</strong> <StatusBadge status={selected.status} /></div>
                        <div><strong>Origin:</strong> {selected.pickupLocation}</div>
                        <div><strong>Destination:</strong> {selected.deliveryLocation}</div>
                        <div><strong>Cargo:</strong> {selected.cargoName || "—"} ({selected.cargoType || "General"})</div>
                        <div><strong>Weight & Packages:</strong> {selected.weight ?? 0} kg · {selected.packageCount ?? 1} package(s)</div>
                        <div><strong>Priority:</strong> {selected.priority || "Normal"}</div>
                        <div><strong>Pickup Date:</strong> {selected.pickupDate ? new Date(selected.pickupDate).toLocaleDateString() : "—"}</div>
                        <div><strong>Expected Delivery:</strong> {selected.expectedDeliveryDate ? new Date(selected.expectedDeliveryDate).toLocaleDateString() : "—"}</div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default CustomerPortalPage;
