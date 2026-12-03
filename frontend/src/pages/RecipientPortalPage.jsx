import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { recipientService } from "../services/recipientService";
import {
    Button,
    ConfirmDialog,
    DataTable,
    ErrorState,
    FormField,
    KpiCard,
    LoadingSkeleton,
    PageHeader,
    StatusBadge,
    useToast
} from "../components/ui";

function RecipientPortalPage() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const toast = useToast();

    const [shipments, setShipments] = useState([]);
    const [selected, setSelected] = useState(null);
    const [tracking, setTracking] = useState(null);
    const [proofs, setProofs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [confirmReceiptOpen, setConfirmReceiptOpen] = useState(false);
    const [showProofForm, setShowProofForm] = useState(false);
    const [proofForm, setProofForm] = useState({
        proofType: "Signature",
        fileReference: "",
        remarks: ""
    });

    const type = user?.recipientType;
    const isDriver = type === "DeliveryPersonnel";
    const isFinalRecipient = type === "FinalRecipient";

    const loadShipments = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const result = await recipientService.getShipments();
            setShipments(Array.isArray(result) ? result : []);
        } catch (err) {
            setError(err.message || "Unable to load shipments.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadShipments();
    }, [loadShipments]);

    async function openShipment(id) {
        setError("");
        setTracking(null);
        setShowProofForm(false);

        try {
            const [result, proofList, trackRes] = await Promise.all([
                recipientService.getShipment(id),
                recipientService.getProofs(id).catch(() => []),
                recipientService.getTracking(id).catch(() => null)
            ]);
            setSelected(result);
            setProofs(Array.isArray(proofList) ? proofList : []);
            setTracking(trackRes);
        } catch (err) {
            setError(err.message);
            toast.error(err.message || "Unable to load shipment details.");
        }
    }

    async function updateStatus(status) {
        if (!selected) return;

        setBusy(true);
        setError("");

        try {
            await recipientService.updateStatus(selected.id, status);
            toast.success(`Shipment updated to ${status}.`);
            await loadShipments();
            await openShipment(selected.id);
        } catch (err) {
            setError(err.message);
            toast.error(err.message || "Status update failed.");
        } finally {
            setBusy(false);
        }
    }

    async function submitProof(event) {
        event.preventDefault();
        if (!selected || !proofForm.proofType.trim()) return;

        setBusy(true);
        setError("");

        try {
            await recipientService.submitProof(selected.id, {
                proofType: proofForm.proofType.trim(),
                remarks: proofForm.remarks.trim() || null,
                fileReference: proofForm.fileReference.trim() || null
            });

            setShowProofForm(false);
            setProofForm({ proofType: "Signature", fileReference: "", remarks: "" });
            await openShipment(selected.id);
            toast.success("Proof of delivery submitted and saved.");
        } catch (err) {
            setError(err.message);
            toast.error(err.message || "Unable to submit proof.");
        } finally {
            setBusy(false);
        }
    }

    async function handleConfirmReceipt() {
        if (!selected) return;

        setBusy(true);
        setError("");

        try {
            await recipientService.confirmReceipt(selected.id);
            setConfirmReceiptOpen(false);
            toast.success("Receipt confirmed successfully.");
        } catch (err) {
            setError(err.message);
            toast.error(err.message || "Unable to confirm receipt.");
        } finally {
            setBusy(false);
        }
    }

    function handleLogout() {
        logout();
        navigate("/login", { replace: true });
    }

    const activeDeliveries = shipments.filter((s) =>
        ["Assigned", "PickedUp", "InTransit"].includes(s.status)
    ).length;
    const deliveredCount = shipments.filter((s) => s.status === "Delivered").length;

    const columns = [
        { key: "trackingNumber", header: "Tracking ID", render: (r) => <strong>{r.trackingNumber}</strong> },
        { key: "route", header: "Route", render: (r) => `${r.origin} → ${r.destination}` },
        { key: "cargoName", header: "Cargo", render: (r) => r.cargoName || r.cargoCategory || "—" },
        { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
        {
            key: "actions",
            header: "Actions",
            render: (r) => (
                <Button variant="secondary" onClick={() => openShipment(r.id)}>
                    Open
                </Button>
            )
        }
    ];

    return (
        <div className="qb-portal-shell">
            <header className="qb-portal-topbar">
                <Link to="/recipient" className="qb-portal-brand">
                    Qubriq <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.8 }}>Recipient & Delivery Portal</span>
                </Link>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 13 }}>{user?.fullName || "Recipient"}</span>
                    <Button variant="secondary" onClick={handleLogout}>
                        Sign out
                    </Button>
                </div>
            </header>

            <main className="qb-portal-main">
                <PageHeader
                    breadcrumbs={[{ label: "Recipient Portal" }, { label: "Deliveries" }]}
                    title={`Welcome, ${user?.fullName || "Recipient"}`}
                    subtitle={
                        isDriver
                            ? "View assigned shipments, update transit milestones, and submit proof of delivery."
                            : isFinalRecipient
                                ? "View incoming shipments, recorded tracking events, and confirm receipt."
                                : "Your recipient account subtype is not configured."
                    }
                    actions={
                        <Button variant="secondary" onClick={loadShipments} disabled={loading}>
                            ↻ Refresh
                        </Button>
                    }
                />

                <div className="qb-kpi-grid">
                    <KpiCard label="Assigned Shipments" value={shipments.length} note="Scoped to your account" />
                    <KpiCard label="Active Deliveries" value={activeDeliveries} note="Assigned, PickedUp, InTransit" />
                    <KpiCard label="Delivered" value={deliveredCount} note="Completed deliveries" />
                </div>

                {error && <ErrorState message={error} onRetry={loadShipments} />}

                {!isDriver && !isFinalRecipient && (
                    <div className="qb-card" style={{ marginBottom: 16 }}>
                        Contact your administrator to configure your recipient subtype (`DeliveryPersonnel` or `FinalRecipient`).
                    </div>
                )}

                <section className="qb-card">
                    <h2 className="qb-card-title">My Assigned Shipments</h2>
                    {loading ? (
                        <LoadingSkeleton rows={4} />
                    ) : (
                        <DataTable
                            columns={columns}
                            rows={shipments}
                            emptyTitle="No assigned shipments"
                            emptyDescription="Shipments assigned to your driver or recipient account will appear here."
                        />
                    )}
                </section>

                {selected && (
                    <section className="qb-card" style={{ marginTop: 18 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                            <div>
                                <h2 className="qb-card-title" style={{ margin: 0 }}>
                                    Shipment Details — {selected.trackingNumber}
                                </h2>
                                <small style={{ color: "#64748b" }}>
                                    {selected.origin} → {selected.destination}
                                </small>
                            </div>
                            <StatusBadge status={selected.status} />
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, padding: 12, background: "#f8fafc", borderRadius: 6, marginBottom: 14, fontSize: 13 }}>
                            <div><strong>Cargo:</strong> {selected.cargoName || "—"} ({selected.packageCount ?? 1} pkg)</div>
                            <div><strong>Weight:</strong> {selected.totalWeightKg ?? 0} kg</div>
                            <div><strong>Priority:</strong> {selected.priority || "Normal"}</div>
                            <div><strong>Expected Delivery:</strong> {selected.expectedDeliveryUtc ? new Date(selected.expectedDeliveryUtc).toLocaleString() : "Not specified"}</div>
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                            {isDriver && selected.status === "Assigned" && (
                                <Button variant="primary" disabled={busy} onClick={() => updateStatus("PickedUp")}>
                                    Mark Picked Up
                                </Button>
                            )}
                            {isDriver && selected.status === "PickedUp" && (
                                <Button variant="primary" disabled={busy} onClick={() => updateStatus("InTransit")}>
                                    Start Transit
                                </Button>
                            )}
                            {isDriver && selected.status === "InTransit" && (
                                <Button variant="primary" disabled={busy} onClick={() => updateStatus("Delivered")}>
                                    Mark Delivered
                                </Button>
                            )}
                            {isDriver && selected.status === "Delivered" && (
                                <Button variant="primary" disabled={busy} onClick={() => setShowProofForm((v) => !v)}>
                                    {showProofForm ? "Hide Proof Form" : "Submit Proof of Delivery"}
                                </Button>
                            )}
                            {isFinalRecipient && selected.status === "Delivered" && (
                                <Button variant="primary" disabled={busy} onClick={() => setConfirmReceiptOpen(true)}>
                                    Confirm Receipt
                                </Button>
                            )}
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    setSelected(null);
                                    setTracking(null);
                                    setProofs([]);
                                    setShowProofForm(false);
                                }}
                            >
                                Close
                            </Button>
                        </div>

                        {showProofForm && isDriver && selected.status === "Delivered" && (
                            <form onSubmit={submitProof} style={{ padding: 16, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, marginBottom: 16 }}>
                                <h3 style={{ marginTop: 0, fontSize: 15 }}>Proof of Delivery Form</h3>
                                <div style={{ display: "grid", gap: 12, maxWidth: 480 }}>
                                    <FormField label="Proof Type" required>
                                        <select
                                            className="qb-select"
                                            value={proofForm.proofType}
                                            onChange={(e) => setProofForm((p) => ({ ...p, proofType: e.target.value }))}
                                            required
                                        >
                                            <option value="Signature">Signature</option>
                                            <option value="Photo">Photo</option>
                                            <option value="OTP">OTP</option>
                                            <option value="SignedReceipt">Signed Receipt</option>
                                        </select>
                                    </FormField>
                                    <FormField label="Reference / Document ID" hint="Synthetic demo reference (optional)">
                                        <input
                                            type="text"
                                            className="qb-input"
                                            maxLength={500}
                                            value={proofForm.fileReference}
                                            onChange={(e) => setProofForm((p) => ({ ...p, fileReference: e.target.value }))}
                                            placeholder="e.g. POD-DEMO-1042"
                                        />
                                    </FormField>
                                    <FormField label="Remarks">
                                        <textarea
                                            rows={2}
                                            className="qb-textarea"
                                            maxLength={1000}
                                            value={proofForm.remarks}
                                            onChange={(e) => setProofForm((p) => ({ ...p, remarks: e.target.value }))}
                                            placeholder="Delivered intact at receiving bay"
                                        />
                                    </FormField>
                                    <div style={{ display: "flex", gap: 8 }}>
                                        <Button type="submit" variant="primary" disabled={busy}>
                                            {busy ? "Saving..." : "Save Proof"}
                                        </Button>
                                        <Button type="button" variant="secondary" onClick={() => setShowProofForm(false)}>
                                            Cancel
                                        </Button>
                                    </div>
                                </div>
                            </form>
                        )}

                        <div className="dispatcher-section-grid">
                            <div>
                                <h3 style={{ fontSize: 14, marginBottom: 8 }}>Tracking Timeline (Recorded Events)</h3>
                                {tracking?.history?.length ? (
                                    <div style={{ display: "grid", gap: 8 }}>
                                        {tracking.history.map((ev, idx) => (
                                            <div key={idx} style={{ padding: 10, background: "#f8fafc", borderRadius: 6, fontSize: 13 }}>
                                                <strong>{ev.details}</strong>
                                                <div style={{ fontSize: 11, color: "#64748b" }}>
                                                    {new Date(ev.createdAtUtc).toLocaleString()}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p style={{ fontSize: 13, color: "#64748b" }}>No recorded status transitions yet.</p>
                                )}
                            </div>

                            <div>
                                <h3 style={{ fontSize: 14, marginBottom: 8 }}>Proof of Delivery History</h3>
                                {proofs.length > 0 ? (
                                    <div style={{ display: "grid", gap: 8 }}>
                                        {proofs.map((p) => (
                                            <div key={p.id} style={{ padding: 10, background: "#ecfdf3", border: "1px solid #abefc6", borderRadius: 6, fontSize: 13 }}>
                                                <strong>{p.proofType}</strong> · {new Date(p.submittedAtUtc).toLocaleString()}
                                                {p.fileReference && <div style={{ fontSize: 12 }}>Ref: {p.fileReference}</div>}
                                                {p.remarks && <div style={{ fontSize: 12, color: "#475569" }}>{p.remarks}</div>}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p style={{ fontSize: 13, color: "#64748b" }}>No delivery proofs submitted yet.</p>
                                )}
                            </div>
                        </div>
                    </section>
                )}
            </main>

            <ConfirmDialog
                open={confirmReceiptOpen}
                title="Confirm Shipment Receipt"
                message="Confirm that you have received this shipment in full?"
                confirmLabel="Confirm Receipt"
                variant="primary"
                busy={busy}
                onConfirm={handleConfirmReceipt}
                onCancel={() => setConfirmReceiptOpen(false)}
            />
        </div>
    );
}

export default RecipientPortalPage;
